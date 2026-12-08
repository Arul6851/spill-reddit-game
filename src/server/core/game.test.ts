// Server logic against an in-memory store. Run with `npm run test:unit`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPost, loadInit, loadMore, makeCommunityDesk, shareText, submitAttempt, keys } from './game.ts';
import type { Store } from './game.ts';
import { runDailyJob, signAfter } from './daily.ts';
import type { RedditApi } from './daily.ts';
import { deskForDay, longDesksForDay } from './desk.ts';

function memoryStore(): Store & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  const hash = (k: string): Record<string, string> => {
    if (!data.has(k)) data.set(k, {});
    return data.get(k) as Record<string, string>;
  };
  return {
    data,
    async get(k) {
      return data.get(k) as string | undefined;
    },
    async set(k, v) {
      data.set(k, v);
      return 'OK';
    },
    async hGet(k, f) {
      return (data.get(k) as Record<string, string> | undefined)?.[f];
    },
    async hGetAll(k) {
      return { ...((data.get(k) as Record<string, string> | undefined) ?? {}) };
    },
    async hSet(k, fv) {
      Object.assign(hash(k), fv);
      return Object.keys(fv).length;
    },
    async hSetNX(k, f, v) {
      const h = hash(k);
      if (f in h) return 0;
      h[f] = v;
      return 1;
    },
    async hIncrBy(k, f, n) {
      const h = hash(k);
      h[f] = String(Number(h[f] ?? 0) + n);
      return Number(h[f]);
    },
    // Sorted sets as Redis keeps them: lowest score first, ties by member.
    async zAdd(k, ...members) {
      if (!data.has(k)) data.set(k, new Map<string, number>());
      const z = data.get(k) as Map<string, number>;
      let added = 0;
      for (const m of members) {
        if (!z.has(m.member)) added++;
        z.set(m.member, m.score);
      }
      return added;
    },
    async zRank(k, member) {
      const z = data.get(k) as Map<string, number> | undefined;
      if (!z?.has(member)) return undefined;
      const order = [...z.entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      return order.findIndex(([m]) => m === member);
    },
  };
}

function fakeReddit() {
  const posts: string[] = [];
  const comments: { parent: string; text: string; pin: boolean }[] = [];
  const api: RedditApi = {
    async createPost(title) {
      posts.push(title);
      return `t3_p${posts.length}`;
    },
    async comment(parent, text, pin = false) {
      comments.push({ parent, text, pin });
      return `t1_c${comments.length}`;
    },
  };
  return { api, posts, comments };
}

const DAY1 = Date.UTC(2026, 11, 8, 10); // 8 Dec 2026, day 1
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const desk1 = deskForDay(1);

void test('a scored attempt is written once and counted once', async () => {
  const store = memoryStore();
  const first = await submitAttempt(store, { postId: 't3_a', userId: 't2_u1', napkins: desk1.bestLayout, now: DAY1, offset: 0 });
  assert.ok(!('error' in first));
  assert.equal(first.outcome.score, first.outcome.maxScore);
  const again = await submitAttempt(store, { postId: 't3_a', userId: 't2_u1', napkins: [], now: DAY1, offset: 0 });
  assert.ok(!('error' in again));
  assert.deepEqual(again.napkins, desk1.bestLayout, 'the second spill returns the first result unchanged');
  assert.equal(again.today.players, 1);
  assert.equal(again.record.plays, 1);
});

void test('two players appear in each other\'s counts, ranks and heat', async () => {
  const store = memoryStore();
  await submitAttempt(store, { postId: 't3_a', userId: 't2_u1', napkins: desk1.bestLayout, now: DAY1, offset: 0 });
  const b = await submitAttempt(store, { postId: 't3_a', userId: 't2_u2', napkins: [], now: DAY1, offset: 0 });
  assert.ok(!('error' in b));
  assert.equal(b.today.players, 2);
  assert.equal(b.today.rank, 2);
  assert.equal(b.today.beatPercent, 0);
  assert.equal(b.today.laptopPercent, 50);
  const a = await loadInit(store, { postId: 't3_a', userId: 't2_u1', username: 'one', now: DAY1, offset: 0 });
  const mine = a.levels[0]!;
  assert.equal(mine.result?.today.rank, 1);
  assert.equal(mine.result?.today.beatPercent, 100);
  assert.equal(mine.players, 2);
  for (const t of desk1.bestLayout) assert.equal(mine.result?.heat[t], 1);
});

void test('bad layouts are rejected and nothing is stored', async () => {
  const store = memoryStore();
  const firstBook = desk1.grid.indexOf('B');
  for (const napkins of [[firstBook], [5, 5], [0, 1, 2, 3, 4], 'x', [-1]]) {
    const out = await submitAttempt(store, { postId: 't3_a', userId: 't2_u1', napkins, now: DAY1, offset: 0 });
    assert.ok('error' in out, `rejected ${JSON.stringify(napkins)}`);
  }
  assert.equal(store.data.get(keys.stats(desk1.id)), undefined);
});

void test('loading without an attempt never sends the answer', async () => {
  const store = memoryStore();
  const init = await loadInit(store, { postId: 't3_a', userId: 't2_u1', username: 'one', now: DAY1, offset: 0 });
  assert.ok(init.levels.every((l) => l.result === null));
  assert.equal(JSON.stringify(init).includes('bestLayout'), false);
  assert.equal(init.firstVisit, true);
  const anon = await loadInit(store, { postId: 't3_a', userId: undefined, username: null, now: DAY1, offset: 0 });
  assert.equal(anon.loggedIn, false);
  assert.ok(anon.levels.every((l) => l.result === null));
  assert.equal(JSON.stringify(anon).includes('bestLayout'), false);
});

void test('the sign rule', () => {
  assert.deepEqual(signAfter(12, 4, 2, 2).daysSince, 4);
  assert.equal(signAfter(12, 4, 31, 18).daysSince, 5);
  assert.equal(signAfter(12, 4, 31, 18).text, 'Day 12 is closed. 58% of 31 players saved the laptop. Days since the cat got the laptop: 5.');
  assert.equal(signAfter(12, 4, 4, 2).daysSince, 5);
  assert.equal(signAfter(12, 4, 27, 11).daysSince, 0);
  assert.equal(signAfter(12, 4, 27, 11).text, 'Day 12 is closed. Only 41% of 27 players saved the laptop, so the cat got it. The count is back to 0.');
});

void test('the daily job is safe to run twice, closes yesterday and moves the sign', async () => {
  const store = memoryStore();
  const r = fakeReddit();
  const d1 = await runDailyJob(store, r.api, DAY1, 0);
  const d1again = await runDailyJob(store, r.api, DAY1 + HOUR, 0);
  assert.equal(r.posts.length, 1);
  assert.equal(r.posts[0], 'Spill, day 1: Deadline day');
  assert.equal(d1.postId, d1again.postId);
  assert.equal(r.comments.filter((c) => c.pin).length, 1);
  assert.equal(r.comments[0]?.text, 'Results for day 1. Share yours below.');

  // Three players on day 1, two save the laptop.
  const postId = d1.postId!;
  await submitAttempt(store, { postId, userId: 't2_a', napkins: desk1.bestLayout, now: DAY1, offset: 0 });
  await submitAttempt(store, { postId, userId: 't2_b', napkins: desk1.bestLayout, now: DAY1, offset: 0 });
  await submitAttempt(store, { postId, userId: 't2_c', napkins: [], now: DAY1, offset: 0 });

  const d2 = await runDailyJob(store, r.api, DAY1 + DAY, 0);
  await runDailyJob(store, r.api, DAY1 + DAY + HOUR, 0);
  assert.equal(d2.day, 2);
  assert.equal(r.posts.length, 2);
  assert.equal(r.posts[1], 'Spill, day 2: The 3 pm slump');
  const closing = r.comments.filter((c) => c.text.startsWith('Day 1 is closed'));
  assert.equal(closing.length, 1);
  assert.equal(closing[0]?.text, 'Day 1 is closed. 67% of 3 players saved the laptop. Days since the cat got the laptop: 1.');
  assert.equal(closing[0]?.parent, 't1_c1');

  // Yesterday's post keeps its own desk.
  const old = await loadInit(store, { postId, userId: 't2_a', username: 'a', now: DAY1 + DAY, offset: 0 });
  assert.equal(old.levels[0]?.desk.id, desk1.id);
  assert.equal(old.day, 1);
  assert.equal(old.sign.daysSince, 1);
  const fresh = await loadInit(store, { postId: d2.postId!, userId: 't2_a', username: 'a', now: DAY1 + DAY, offset: 0 });
  assert.equal(fresh.levels[0]?.desk.id, deskForDay(2).id);
  assert.deepEqual(fresh.levels.slice(1).map((l) => l.desk.id), longDesksForDay(2).map((d) => d.id));

  // Day 2: nobody saves the laptop, so the cat gets it on day 3.
  const desk2 = deskForDay(2);
  for (const u of ['t2_a', 't2_b', 't2_c']) {
    await submitAttempt(store, { postId: d2.postId!, userId: u, napkins: [], now: DAY1 + DAY, offset: 0 });
  }
  await runDailyJob(store, r.api, DAY1 + 2 * DAY, 0);
  const office = await store.hGetAll(keys.office);
  assert.equal(office.daysSince, '0');
  assert.equal(office.lastClosedDay, '2');
  assert.ok(desk2.id !== desk1.id);
});

void test('the next hourly run finishes what a failed run left', async () => {
  const store = memoryStore();
  const r = fakeReddit();
  const create = r.api.createPost;
  r.api.createPost = () => Promise.reject(new Error('Reddit is down'));
  await assert.rejects(runDailyJob(store, r.api, DAY1, 0));
  r.api.createPost = create;
  const later = await runDailyJob(store, r.api, DAY1 + HOUR, 0);
  assert.equal(later.created, true);
  assert.equal(r.posts.length, 1);
  assert.equal(r.comments.filter((c) => c.pin).length, 1);

  // A failed pinned comment is added by the next run too.
  const comment = r.api.comment;
  r.api.comment = () => Promise.reject(new Error('Reddit is down'));
  await assert.rejects(runDailyJob(store, r.api, DAY1 + DAY, 0));
  r.api.comment = comment;
  await runDailyJob(store, r.api, DAY1 + DAY + HOUR, 0);
  assert.equal(r.posts.length, 2);
  assert.equal(r.comments.filter((c) => c.pin).length, 2);
});

void test('streaks count consecutive daily desks', async () => {
  const store = memoryStore();
  const r = fakeReddit();
  let last = null;
  for (let d = 0; d < 3; d++) {
    const job = await runDailyJob(store, r.api, DAY1 + d * DAY, 0);
    last = await submitAttempt(store, { postId: job.postId!, userId: 't2_s', napkins: [], now: DAY1 + d * DAY, offset: 0 });
  }
  assert.ok(last && !('error' in last));
  assert.equal(last.record.streak, 3);
  assert.equal(last.record.bestStreak, 3);
  // Skip a day: the streak shows 0 until the next play, then restarts at 1.
  const job5 = await runDailyJob(store, r.api, DAY1 + 4 * DAY, 0);
  const later = await loadInit(store, { postId: job5.postId!, userId: 't2_s', username: 's', now: DAY1 + 4 * DAY, offset: 0 });
  assert.equal(later.record?.streak, 0);
  const played = await submitAttempt(store, { postId: job5.postId!, userId: 't2_s', napkins: [], now: DAY1 + 4 * DAY, offset: 0 });
  assert.ok(!('error' in played));
  assert.equal(played.record.streak, 1);
  assert.equal(played.record.bestStreak, 3);
});

void test('finished hunts rank by spills to spotless, then by time', async () => {
  const store = memoryStore();
  const at = { postId: 't3_a', offset: 0 };
  const hunt = async (userId: string, spills: number, seconds: number, solve: boolean) => {
    for (let i = 1; i <= spills; i++) {
      const last = i === spills;
      const napkins = last && solve ? desk1.bestLayout : [];
      const now = DAY1 + (last ? seconds * 1000 : 0);
      const out = await submitAttempt(store, { ...at, userId, napkins, now });
      assert.ok(!('error' in out));
    }
  };
  await hunt('t2_slow', 2, 60, true);
  await hunt('t2_fast', 2, 20, true);
  await hunt('t2_first', 1, 0, true);
  await hunt('t2_first2', 1, 0, true);
  await hunt('t2_three', 3, 5, true);
  await hunt('t2_never', 6, 0, false);
  const place = async (userId: string) => {
    const h = (await loadInit(store, { ...at, userId, username: userId, now: DAY1 + DAY })).levels[0]?.result?.hunt;
    return [h?.rank, h?.finished, h?.beatPercent];
  };
  // Spotless on the first spill ties for first; on the same spill, the faster player is ahead.
  assert.deepEqual(await place('t2_first'), [1, 6, 80]);
  assert.deepEqual(await place('t2_first2'), [1, 6, 80]);
  assert.deepEqual(await place('t2_fast'), [3, 6, 60]);
  assert.deepEqual(await place('t2_slow'), [4, 6, 40]);
  assert.deepEqual(await place('t2_three'), [5, 6, 20]);
  assert.deepEqual(await place('t2_never'), [6, 6, 0]);

  // Hunts finished before times were ranked join the order when their player next opens the post.
  store.data.delete(keys.huntTime(desk1.id, 2));
  assert.deepEqual(await place('t2_slow'), [3, 6, 60], 'alone in the order for now: ahead of nobody it knows about');
  assert.deepEqual(await place('t2_fast'), [3, 6, 60]);
  assert.deepEqual(await place('t2_slow'), [4, 6, 40]);
});

void test('a player desk is checked, posted once a day and plays like any other', async () => {
  const store = memoryStore();
  const r = fakeReddit();
  const grid = '...~~..B..~...N.....C..BB...PB.....BB..LLB.....B.';
  const bad = await makeCommunityDesk(store, r.api, { userId: 't2_maker', username: 'maker', grid: grid.replace('C', '.'), now: DAY1, offset: 0 });
  assert.deepEqual(bad, { error: 'Place the cookie.' });

  const made = await makeCommunityDesk(store, r.api, { userId: 't2_maker', username: 'maker', grid, now: DAY1, offset: 0 });
  assert.ok('postId' in made && !('error' in made));
  const postId = made.postId;
  assert.equal(r.posts.at(-1), "Spill: u/maker's desk");
  assert.equal(r.comments.at(-1)?.text, "Results for u/maker's desk. Share yours below.");

  const again = await makeCommunityDesk(store, r.api, { userId: 't2_maker', username: 'maker', grid, now: DAY1 + HOUR, offset: 0 });
  assert.equal('error' in again && again.error, 'You already made a desk today. Make another tomorrow.');
  const tomorrow = await makeCommunityDesk(store, r.api, { userId: 't2_maker', username: 'maker', grid, now: DAY1 + DAY, offset: 0 });
  assert.ok('postId' in tomorrow && !('error' in tomorrow));

  const init = await loadInit(store, { postId, userId: 't2_player', username: 'player', now: DAY1, offset: 0 });
  assert.equal(init.kind, 'community');
  assert.equal(init.author, 'maker');
  assert.equal(init.levels.length, 1, 'a player desk post has one desk');
  assert.equal(init.levels[0]?.desk.grid, grid);
  assert.equal(JSON.stringify(init).includes('bestLayout'), false);
  const noSecond = await submitAttempt(store, { postId, userId: 't2_player', napkins: [], level: 1, now: DAY1, offset: 0 });
  assert.deepEqual(noSecond, { error: 'That desk is not in this post.' });
  const res = await submitAttempt(store, { postId, userId: 't2_player', napkins: [5, 11, 15, 17], now: DAY1, offset: 0 });
  assert.ok(!('error' in res));
  assert.equal(res.outcome.score, 11);
  assert.equal(res.rarity.bestCount, 7);
  assert.equal(res.rarity.total, 40920);
  // A player desk never moves the streak, and earns no career points.
  assert.equal(res.record.streak, 0);
  assert.deepEqual([res.gained, res.record.points, res.record.spotless], [0, 0, 1]);
});

void test('a daily post holds three desks that open in order', async () => {
  const store = memoryStore();
  // A post from before the longer desks existed stored only its first desk.
  await store.hSet(keys.post('t3_old'), { deskId: desk1.id, day: '1', kind: 'daily' });
  const [big, table] = longDesksForDay(1) as [ReturnType<typeof deskForDay>, ReturnType<typeof deskForDay>];
  const at = { postId: 't3_old', userId: 't2_u1', now: DAY1, offset: 0 };
  const init = await loadInit(store, { ...at, username: 'one' });
  assert.deepEqual(init.levels.map((l) => l.desk.id), [desk1.id, big.id, table.id]);
  assert.deepEqual(init.levels.map((l) => l.desk.grid.length), [49, 63, 77]);
  assert.deepEqual(init.levels.map((l) => l.odds.total), [desk1.total, big.total, table.total]);

  // The big desk stays shut until the first desk has a scored attempt, and nothing is written.
  const shut = await submitAttempt(store, { ...at, level: 1, napkins: big.bestLayout });
  assert.deepEqual(shut, { error: 'Finish the desk before this one first.' });
  assert.equal(store.data.get(keys.stats(big.id)), undefined);
  for (const level of [3, -1, 1.5, '1', null]) {
    const out = await submitAttempt(store, { ...at, level, napkins: [] });
    assert.deepEqual(out, { error: 'That desk is not in this post.' }, `level ${JSON.stringify(level)}`);
  }

  const first = await submitAttempt(store, { ...at, level: 0, napkins: [] });
  assert.ok(!('error' in first));
  assert.equal(first.record.streak, 1);
  // Tile 62 is on the big desk, not on the 7 by 7 one.
  const wrongDesk = await submitAttempt(store, { ...at, userId: 't2_u2', level: 0, napkins: [62] });
  assert.deepEqual(wrongDesk, { error: 'That layout is not allowed.' });
  const second = await submitAttempt(store, { ...at, level: 1, napkins: big.bestLayout });
  assert.ok(!('error' in second));
  assert.equal(second.outcome.score, 11);
  assert.equal(second.heat.length, 63);
  assert.equal(second.rarity.total, big.total);
  assert.equal(second.record.plays, 2);
  assert.equal(second.record.streak, 1, 'only the first desk moves the streak');
  const third = await submitAttempt(store, { ...at, level: 2, napkins: [] });
  assert.ok(!('error' in third));
  assert.equal(third.outcome.wetAt.length, 77);
  assert.equal(third.record.streak, 1);
  // The sign counts the first desk only.
  assert.equal((await store.hGetAll(keys.stats(desk1.id))).played, '1');

  const after = await loadInit(store, { ...at, username: 'one' });
  const results = after.levels.map((l) => l.result);
  assert.deepEqual(results.map((r) => r?.outcome.score), [0, 11, 0]);
  const post = await getPost(store, 't3_old', 1);
  // The big desk was solved on its first spill, so its hunt is over and it can be shared.
  assert.equal(shareText(post, 1, results), `Day 1, the big desk: spotless on the first spill. One of only ${big.bestCount} layouts that save everything.\n\n    ■■■■`);
});

void test('the list of other desks: earlier days and player desks, newest first', async () => {
  const store = memoryStore();
  const r = fakeReddit();
  const d1 = await runDailyJob(store, r.api, DAY1, 0);
  await submitAttempt(store, { postId: d1.postId!, userId: 't2_a', napkins: [], now: DAY1, offset: 0 });
  const grid = '...~~..B..~...N.....C..BB...PB.....BB..LLB.....B.';
  const made = await makeCommunityDesk(store, r.api, { userId: 't2_maker', username: 'maker', grid, now: DAY1, offset: 0 });
  assert.ok('postId' in made && !('error' in made));
  await submitAttempt(store, { postId: made.postId, userId: 't2_a', napkins: [], now: DAY1, offset: 0 });
  await submitAttempt(store, { postId: made.postId, userId: 't2_b', napkins: [], now: DAY1, offset: 0 });
  const d2 = await runDailyJob(store, r.api, DAY1 + DAY, 0);

  // From today's post: yesterday and the player's desk. Today's own post is left out.
  const more = await loadMore(store, { postId: d2.postId!, now: DAY1 + DAY, offset: 0 });
  assert.deepEqual(more.days, [{ day: 1, title: 'Deadline day', link: d1.postId, players: 1 }]);
  assert.deepEqual(more.made, [{ author: 'maker', day: 1, link: made.postId, players: 2 }]);
  // From the player's desk: both daily posts, and not itself.
  const fromDesk = await loadMore(store, { postId: made.postId, now: DAY1 + DAY, offset: 0 });
  assert.deepEqual(fromDesk.days.map((d) => d.day), [2, 1]);
  assert.deepEqual(fromDesk.made, []);

  // A player desk from before the list existed joins it when someone opens it.
  await store.hSet(keys.post('t3_older'), { deskId: 'c1-old', day: '1', kind: 'community', author: 'early' });
  await store.set(keys.communityDesk('c1-old'), (await store.get(keys.communityDesk('c1-maker')))!);
  await loadInit(store, { postId: 't3_older', userId: undefined, username: null, now: DAY1 + DAY, offset: 0 });
  const after = await loadMore(store, { postId: d2.postId!, now: DAY1 + DAY, offset: 0 });
  assert.deepEqual(after.made.map((m) => m.author).sort(), ['early', 'maker']);
});

void test('the hunt: six spills at most to find the perfect save, and the answer only at the end', async () => {
  const store = memoryStore();
  const at = { postId: 't3_a', userId: 't2_u1', offset: 0 };
  const first = await submitAttempt(store, { ...at, napkins: [], now: DAY1 });
  assert.ok(!('error' in first));
  assert.deepEqual({ ...first.hunt }, { spills: 1, solvedAt: null, done: false, rows: [''], ms: null, finished: 0, rank: 0, beatPercent: 0 });
  // One career point for playing a daily desk.
  assert.deepEqual([first.gained, first.record.points, first.record.spotless], [1, 1, 0]);
  // No hints while the hunt is on: not the perfect save, not where everyone put napkins.
  assert.deepEqual(first.bestLayout, []);
  assert.deepEqual(first.heat, []);
  // The napkins of the latest spill, which the finished card draws: here the first.
  assert.deepEqual(first.lastNapkins, []);
  const mid = await loadInit(store, { ...at, username: 'one', now: DAY1 });
  assert.equal(JSON.stringify(mid).includes(JSON.stringify(desk1.bestLayout)), false);

  // A second spill is a try at the perfect save. The scored attempt, the counts and the record stay.
  const laptopOnly = desk1.bestLayout.slice(0, 3);
  const second = await submitAttempt(store, { ...at, napkins: laptopOnly, now: DAY1 + 30_000 });
  assert.ok(!('error' in second));
  assert.equal(second.hunt.spills, 2);
  assert.equal(second.hunt.rows.length, 2);
  assert.deepEqual(second.napkins, []);
  assert.equal(second.outcome.score, 0);
  assert.equal(second.today.players, 1);
  assert.equal(second.record.plays, 1);
  assert.deepEqual([second.gained, second.record.points], [0, 1]);
  assert.deepEqual(second.lastNapkins, laptopOnly);

  const third = await submitAttempt(store, { ...at, napkins: desk1.bestLayout, now: DAY1 + 90_000 });
  assert.ok(!('error' in third));
  assert.deepEqual({ ...third.hunt, rows: third.hunt.rows.slice(-1) }, { spills: 3, solvedAt: 3, done: true, rows: ['LPNC'], ms: 90_000, finished: 1, rank: 1, beatPercent: 0 });
  assert.deepEqual(third.bestLayout, desk1.bestLayout);
  assert.deepEqual(third.lastNapkins, desk1.bestLayout);
  assert.equal(third.heat.length, 49);
  // Spotless on the third spill is worth four more points.
  assert.deepEqual([third.gained, third.record.points, third.record.spotless], [4, 5, 1]);
  // Once it is solved, more spills change nothing.
  const fourth = await submitAttempt(store, { ...at, napkins: [], now: DAY1 + 99_000 });
  assert.ok(!('error' in fourth));
  assert.equal(fourth.hunt.spills, 3);
  assert.deepEqual([fourth.gained, fourth.record.points], [0, 5]);
  // The spill that saved everything stays the one drawn.
  assert.deepEqual(fourth.lastNapkins, desk1.bestLayout);

  // Another player uses all six without finding it.
  let last = null;
  for (let i = 0; i < 7; i++) last = await submitAttempt(store, { ...at, userId: 't2_u2', napkins: [], now: DAY1 + i * 1000 });
  assert.ok(last && !('error' in last));
  assert.deepEqual({ ...last.hunt, rows: [] }, { spills: 6, solvedAt: null, done: true, rows: [], ms: null, finished: 2, rank: 2, beatPercent: 0 });
  assert.equal(last.hunt.rows.length, 6);
  assert.deepEqual(last.bestLayout, desk1.bestLayout);
  const mine = await loadInit(store, { ...at, username: 'one', now: DAY1 + DAY });
  assert.equal(mine.levels[0]?.result?.hunt.beatPercent, 100);
  assert.deepEqual(mine.levels[0]?.result?.lastNapkins, desk1.bestLayout);

  const post = await getPost(store, 't3_a', 1);
  const results = [mine.levels[0]!.result, null, null];
  assert.equal(shareText(post, 0, results).split('\n')[0], 'Day 1: spotless in 3 of 6 spills. First spill: 0 of 11, better than 0% of layouts.');
  assert.deepEqual(shareText(post, 0, results).split('\n').slice(2).map((l) => l.trim()).slice(0, 1).concat(shareText(post, 0, results).split('\n').slice(-1).map((l) => l.trim())), ['□□□□', '■■■■']);
  assert.equal(shareText(post, 0, [last, null, null]).split('\n')[0], 'Day 1: 6 spills, and the cat still won. First spill: 0 of 11, better than 0% of layouts.');

  // An attempt from before the hunt existed is one spill, with five left.
  await store.hSet(keys.attempt(desk1.id, 't2_old'), { data: JSON.stringify({ napkins: [], score: 0, laptopSaved: false, betterThan: 0, time: DAY1 }) });
  const old = await submitAttempt(store, { ...at, userId: 't2_old', napkins: [], now: DAY1 + 5000 });
  assert.ok(!('error' in old));
  assert.equal(old.hunt.spills, 2);
  assert.equal(old.hunt.rows.length, 2);
});
