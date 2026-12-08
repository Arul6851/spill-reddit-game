// Desktop preview: serves dist/client and answers /api with the real server core on an
// in-memory store, seeded with a few players. Not part of the app.
// Usage, from the repo root after `npm run build`:
//   node tools/preview/server.mjs . 5199
// Env: PREVIEW_NOW (ISO time), PREVIEW_OFFSET (days), PREVIEW_PLAYERS, PREVIEW_SIGN.
// Pages take ?user=t2_x (or anon) and ?post=t3_x, e.g. /game.html?user=t2_me
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = (await import('node:path')).resolve(process.argv[2] ?? '.');
const port = Number(process.argv[3] ?? 5199);
const core = (p) => import(pathToFileURL(join(repo, p)).href);
const game = await core('src/server/core/game.ts');
const daily = await core('src/server/core/daily.ts');
const deskMod = await core('src/server/core/desk.ts');
const engine = await core('src/shared/engine.ts');

function memoryStore() {
  const data = new Map();
  const hash = (k) => {
    if (!data.has(k)) data.set(k, {});
    return data.get(k);
  };
  return {
    data,
    async get(k) { return data.get(k); },
    async set(k, v) { data.set(k, v); return 'OK'; },
    async hGet(k, f) { return data.get(k)?.[f]; },
    async hGetAll(k) { return { ...(data.get(k) ?? {}) }; },
    async hSet(k, fv) { Object.assign(hash(k), fv); return Object.keys(fv).length; },
    async hSetNX(k, f, v) { const h = hash(k); if (f in h) return 0; h[f] = v; return 1; },
    async hIncrBy(k, f, n) { const h = hash(k); h[f] = String(Number(h[f] ?? 0) + n); return Number(h[f]); },
    async zAdd(k, ...ms) { if (!data.has(k)) data.set(k, new Map()); const z = data.get(k); let a = 0; for (const m of ms) { if (!z.has(m.member)) a++; z.set(m.member, m.score); } return a; },
    async zRank(k, member) { const z = data.get(k); if (!z?.has(member)) return undefined; return [...z.entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).findIndex(([m]) => m === member); },
  };
}

const store = memoryStore();
let postCount = 0;
const api = {
  async createPost(title) { postCount++; const id = postCount === 1 ? 't3_demo' : `t3_p${postCount}`; console.log('[post]', id, title); return id; },
  async comment(parent, text) { console.log('[comment]', parent, text); return 't1_pinned'; },
};
const NOW = Date.parse(process.env.PREVIEW_NOW ?? '2026-12-08T10:00:00Z');
const offset = Number(process.env.PREVIEW_OFFSET ?? 0);
await daily.runDailyJob(store, api, NOW, offset);
await store.hSet('office', { daysSince: process.env.PREVIEW_SIGN ?? '4' });

// Seed other players so ranks and the heatmap have something to show.
const seedPlayers = Number(process.env.PREVIEW_PLAYERS ?? 8);
const day = deskMod.dayNumber(NOW, offset);
const desk = deskMod.deskForDay(day);
const free = engine.freeTiles(desk);
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (let i = 0; i < seedPlayers; i++) {
  let napkins;
  if (i % 4 === 0) napkins = desk.bestLayout;
  else {
    const pool = [...free];
    napkins = [];
    while (napkins.length < 4) napkins.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  }
  await game.submitAttempt(store, { postId: 't3_demo', userId: `t2_seed${i}`, napkins, now: NOW, offset });
}

// Every desk gets a post of its own, t3_day1 to t3_day36, for a quick look at each one.
for (let d = 1; d <= 36; d++) {
  const dk = deskMod.deskForDay(d);
  await store.hSet(game.keys.post(`t3_day${d}`), { deskId: dk.id, day: String(d), kind: 'daily' });
}

// Earlier days point at those posts, so the list of more desks has something to show.
for (let d = 1; d < day; d++) await store.set(game.keys.dailyPost(d), `t3_day${d}`);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };

function postFrom(req) {
  try {
    return new URL(req.headers.referer ?? 'http://x/').searchParams.get('post') ?? 't3_demo';
  } catch {
    return 't3_demo';
  }
}

function userFrom(req) {
  try {
    const ref = new URL(req.headers.referer ?? 'http://x/');
    const u = ref.searchParams.get('user');
    return u === 'anon' ? undefined : (u ?? 't2_me');
  } catch {
    return 't2_me';
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        const userId = userFrom(req);
        const postId = postFrom(req);
        const link = (id) => `http://localhost:${port}/game.html?post=${id}&user=${userId}`;
        let body = {};
        if (req.method === 'POST') {
          const chunks = [];
          for await (const c of req) chunks.push(c);
          body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString() || '{}') : {};
        }
        let out;
        if (url.pathname === '/api/init') {
          out = await game.loadInit(store, { postId, userId, username: userId ? 'preview_user' : null, now: NOW, offset });
          if (out.madeToday) out.madeToday = link(out.madeToday);
          if (out.todayPost) out.todayPost = link(out.todayPost);
        } else if (url.pathname === '/api/more') {
          out = await game.loadMore(store, { postId, now: NOW, offset });
          for (const d of out.days) d.link = link(d.link);
          for (const m of out.made) m.link = link(m.link);
        } else if (url.pathname === '/api/desk') {
          const r = await game.makeCommunityDesk(store, api, { userId, username: (userId ?? 'x').replace('t2_', ''), grid: body.grid, now: NOW, offset });
          out = 'error' in r ? { type: 'error', message: r.error, ...(r.postId ? { url: link(r.postId) } : {}) } : { type: 'made', postId: r.postId, url: link(r.postId) };
        }
        else if (url.pathname === '/api/submit') {
          const r = await game.submitAttempt(store, { postId, userId, napkins: body.napkins, level: body.level, now: NOW, offset });
          out = 'error' in r ? { type: 'error', message: r.error } : { type: 'result', result: r };
        } else if (url.pathname === '/api/share') {
          const post = await game.getPost(store, postId, day);
          const init = await game.loadInit(store, { postId, userId, username: 'preview_user', now: NOW, offset });
          const level = Number.isInteger(body.level) ? body.level : 0;
          console.log('[share]', game.shareText(post, level, init.levels.map((l) => l.result)));
          await game.markShared(store, init.levels[level].desk.id, userId);
          out = { type: 'shared' };
        } else out = { type: 'error', message: 'not found' };
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(out));
        return;
      }
      if (url.pathname === '/gallery.html') {
        // A wall of desks: /gallery.html?from=1&to=18
        const from = Number(url.searchParams.get('from') ?? 1);
        const to = Number(url.searchParams.get('to') ?? 18);
        let cells = '';
        for (let d = from; d <= to; d++) {
          cells += `<div class="c"><iframe src="/game.html?post=t3_day${d}&user=t2_gallery"></iframe><b>${d}</b></div>`;
        }
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(`<!doctype html><style>body{margin:0;display:grid;grid-template-columns:repeat(6,180px);background:#ccc}.c{position:relative;width:180px;height:300px;overflow:hidden}iframe{width:360px;height:600px;border:0;transform:scale(.5);transform-origin:0 0}b{position:absolute;right:4px;top:2px;font:16px sans-serif;background:#fff;padding:0 4px}</style>${cells}`);
        return;
      }
      const file = join(repo, 'dist/client', url.pathname === '/' ? 'game.html' : url.pathname);
      const buf = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
      res.end(buf);
    } catch (e) {
      res.writeHead(404);
      res.end(String(e));
    }
  })
  .listen(port, () => console.log(`preview on http://localhost:${port} day ${day} desk ${desk.id}`));
