/**
 * Builds the long desks: the big desk (7 by 9) and the boardroom table (7 by 11).
 *
 * Run from the repo root:
 *   node tools/generate-long-desks.ts big 9 5 9 36 1 900 0.08 0.85
 *   node tools/generate-long-desks.ts table 11 5 11 36 1 1500 0.04 0.92
 * The desks in the repo were made with those settings by several runs at once, each with its own
 * name (xb1, xb2, ...) and first seed, then joined with tools/merge-long-desks.ts.
 * Arguments: name, rows, napkins, steps, how many desks, the first seed, the most layouts that
 * may save everything, the least share of layouts that must save the laptop, and the greatest
 * share that may lose everything. It writes src/server/desks-<name>.json after every
 * desk it accepts, so it can be stopped early. Add "probe" as the last argument to count how
 * many candidates pass each check without writing anything.
 *
 * The checks are the ones generate-desks.ts uses for the standard desk: doing nothing loses
 * everything, the perfect save is rare but real, a sensible player still saves something, and
 * taking the best single napkin each time does not find the perfect save. One more: the napkins
 * cannot pen the coffee in next to the cup. Every layout is tried,
 * which is millions per desk here, so this takes minutes.
 */
import { writeFileSync } from 'node:fs';
import { MAX_SCORE, W, simulate, solve } from '../src/shared/engine.ts';
import type { Puzzle, Solution } from '../src/shared/engine.ts';

const name = process.argv[2] ?? 'big';
const ROWS = Number(process.argv[3] ?? 9);
const NAPKINS = Number(process.argv[4] ?? 5);
const STEPS = Number(process.argv[5] ?? 9);
const WANT = Number(process.argv[6] ?? 36);
const FIRST_SEED = Number(process.argv[7] ?? 1);
const MAX_BEST = Number(process.argv[8] ?? 400);
/** At least this share of all layouts must save the laptop, and at most this share may lose everything. */
const MIN_SAVE5 = Number(process.argv[9] ?? 0.1);
const MAX_LOSE_ALL = Number(process.argv[10] ?? 0.8);
const PROBE = process.argv.includes('probe');
const TILES = W * ROWS;

function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (x: number, y: number): number => y * W + x;

function makeDesk(seed: number): Puzzle | null {
  const r = rng(seed * 7919 + ROWS * 101 + NAPKINS);
  const ri = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
  const g: string[] = new Array(TILES).fill('.');
  const keep = new Set<number>();

  // The puddle: four tiles at the top edge, as a block or an L. Six or seven tiles touch it and
  // all of them stay empty, so five napkins can never simply box it in.
  const px = ri(1, 4);
  const shape = r() < 0.5 ? [at(px, 0), at(px + 1, 0), at(px, 1), at(px + 1, 1)] : [at(px, 0), at(px + 1, 0), at(px, 1), at(px, 2)];
  for (const c of shape) g[c] = '~';
  for (const c of shape) {
    const x = c % W;
    for (const n of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < TILES && g[n] !== '~') keep.add(n);
  }

  const free = (c: number): boolean => g[c] === '.' && !keep.has(c);
  // The laptop sits in the far half of the desk; the other things go anywhere past the puddle.
  let placed = false;
  for (let t = 0; t < 80 && !placed; t++) {
    const c = at(ri(0, W - 2), ri(Math.floor(ROWS / 2), ROWS - 1));
    if (free(c) && free(c + 1)) { g[c] = 'L'; g[c + 1] = 'L'; placed = true; }
  }
  if (!placed) return null;
  for (const ch of ['P', 'N', 'C']) {
    placed = false;
    for (let t = 0; t < 80 && !placed; t++) {
      const c = at(ri(0, W - 1), ri(2, ROWS - 1));
      if (free(c)) { g[c] = ch; placed = true; }
    }
    if (!placed) return null;
  }
  // About as crowded as the standard desk: 7 to 10 books on 49 tiles.
  const books = ri(Math.round(TILES * 0.15), Math.round(TILES * 0.21));
  for (let k = 0; k < books; k++) {
    for (let t = 0; t < 80; t++) {
      const c = at(ri(0, W - 1), ri(1, ROWS - 1));
      if (free(c)) { g[c] = 'B'; break; }
    }
  }
  return { grid: g.join(''), steps: STEPS, napkins: NAPKINS };
}

function greedyScore(p: Puzzle): number {
  const chosen: number[] = [];
  const candidates: number[] = [];
  for (let i = 0; i < TILES; i++) if (p.grid[i] === '.') candidates.push(i);
  for (let k = 0; k < p.napkins; k++) {
    let bestTile = -1;
    let bestScore = -1;
    for (const c of candidates) {
      if (chosen.indexOf(c) !== -1) continue;
      const s = simulate(p, chosen.concat(c)).score;
      if (s > bestScore) { bestScore = s; bestTile = c; }
    }
    chosen.push(bestTile);
  }
  return simulate(p, chosen).score;
}

/**
 * True if the napkins can pen the coffee in close to the cup. That would save everything without
 * a thought, so such a desk is thrown away. It tries every way to put all the napkins on the tiles
 * the coffee reaches in its first three steps.
 */
function canPenIn(p: Puzzle): boolean {
  const base = simulate(p, []);
  const near: number[] = [];
  let puddle = 0;
  for (let i = 0; i < TILES; i++) {
    if (base.wetAt[i] === 0) puddle++;
    else if (p.grid[i] === '.' && base.wetAt[i] >= 1 && base.wetAt[i] <= 3) near.push(i);
  }
  const k = p.napkins;
  if (near.length < k) return false;
  const idx: number[] = [];
  for (let i = 0; i < k; i++) idx.push(i);
  for (;;) {
    const wet = simulate(p, idx.map((i) => near[i])).wetAt;
    let n = 0;
    for (let i = 0; i < TILES; i++) if (wet[i] >= 0) n++;
    if (n <= puddle + 8) return true;
    let i = k - 1;
    while (i >= 0 && idx[i] === near.length - k + i) i--;
    if (i < 0) return false;
    idx[i]++;
    for (let j = i + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
  }
}

const fails: Record<string, number> = {};
const fail = (why: string): null => {
  fails[why] = (fails[why] ?? 0) + 1;
  return null;
};

function check(p: Puzzle): { sol: Solution; ease: number } | null {
  const base = simulate(p, []);
  if (base.score !== 0) return fail('coffee never reaches something');
  for (let i = 0; i < TILES; i++) {
    if ('LPNC'.indexOf(p.grid[i]) !== -1 && base.wetAt[i] !== -1 && base.wetAt[i] < 3) return fail('a thing is too close to the cup');
  }
  // The cheap checks first: the full solve takes a second or more.
  if (canPenIn(p)) return fail('the coffee can be penned in by the cup');
  if (greedyScore(p) >= MAX_SCORE) return fail('greedy finds the perfect save');
  const sol = solve(p);
  const share = (from: number): number => {
    let n = 0;
    for (let s = from; s < sol.hist.length; s++) n += sol.hist[s];
    return n / sol.total;
  };
  if (PROBE) console.log(`  best ${sol.best}  perfect ${sol.bestCount} of ${sol.total}  save 5+ ${(share(5) * 100).toFixed(0)}%  save 8+ ${(share(8) * 100).toFixed(0)}%  lose all ${((100 * sol.hist[0]) / sol.total).toFixed(0)}%`);
  if (sol.best < MAX_SCORE) return fail('no perfect save');
  if (sol.bestCount > MAX_BEST) return fail('too many perfect saves');
  if (share(5) < MIN_SAVE5) return fail('too hard to save the laptop');
  if (sol.hist[0] / sol.total > MAX_LOSE_ALL) return fail('too many layouts lose everything');
  return { sol, ease: share(8) };
}

type Desk = Puzzle & {
  id: string;
  kind: 'plain';
  best: number;
  total: number;
  hist: number[];
  bestCount: number;
  bestLayout: number[];
  ease: number;
};

// The coffee comes from the top, the bottom, and each of those mirrored, in turn.
const TURNS: ((x: number, y: number) => [number, number])[] = [
  (x, y) => [x, y],
  (x, y) => [x, ROWS - 1 - y],
  (x, y) => [W - 1 - x, y],
  (x, y) => [W - 1 - x, ROWS - 1 - y],
];

/** Easiest first, each one turned, with ids. Starts again from the raw desks every time. */
function playlist(raw: Desk[]): Desk[] {
  return [...raw]
    .sort((a, b) => b.ease - a.ease)
    .map((d, i) => {
      const f = (t: number): number => {
        const [x, y] = TURNS[i % TURNS.length](t % W, Math.floor(t / W));
        return y * W + x;
      };
      const g: string[] = new Array(TILES);
      for (let t = 0; t < TILES; t++) g[f(t)] = d.grid[t];
      const out: Desk = { ...d, id: name + '-' + String(i + 1).padStart(3, '0'), grid: g.join(''), bestLayout: d.bestLayout.map(f).sort((a, b) => a - b) };
      if (simulate(out, out.bestLayout).score !== out.best) throw new Error(out.id + ': turning it changed the best score');
      return out;
    });
}

const t0 = Date.now();
const raw: Desk[] = [];
const seen = new Set<string>();
let tried = 0;
for (let seed = FIRST_SEED; raw.length < WANT && seed < FIRST_SEED + 200000; seed++) {
  const p = makeDesk(seed);
  if (!p || seen.has(p.grid)) continue;
  tried++;
  const q = check(p);
  if (PROBE && tried >= WANT) break;
  if (!q) continue;
  seen.add(p.grid);
  raw.push({ ...p, id: '', kind: 'plain', best: q.sol.best, total: q.sol.total, hist: q.sol.hist, bestCount: q.sol.bestCount, bestLayout: q.sol.bestLayouts[0], ease: Math.round(q.ease * 10000) / 10000 });
  console.log(`${name} ${raw.length}/${WANT}  seed ${seed}  tried ${tried}  best layouts ${q.sol.bestCount} of ${q.sol.total}  ease ${q.ease.toFixed(3)}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (!PROBE) writeFileSync(new URL(`../src/server/desks-${name}.json`, import.meta.url), JSON.stringify({ version: 1, width: W, height: ROWS, desks: playlist(raw) }, null, 1));
}
console.log(`${name}: ${raw.length} desks from ${tried} candidates in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(fails);
