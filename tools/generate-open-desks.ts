/**
 * Finds open desks: desks with only a few books, where the napkins cannot seal the coffee in.
 * They can only send it the long way round, so that it runs out of steps before it reaches
 * something. Many layouts do some good, few do it all, and players end up with different answers.
 *
 * Run from the repo root, several at once on different first seeds:
 *   node tools/generate-open-desks.ts <out.jsonl> <kind> <rows> <napkins> <steps> <count> <firstSeed> [key=value ...]
 * kind is plain, two-cups or late-cup. Options, with their defaults:
 *   books=1-4        how many books
 *   maxBest=60       the most layouts that may save everything
 *   minSave5=0       at least this share of all layouts saves the laptop
 *   maxLoseAll=1     at most this share loses everything
 *   minEase=0 maxEase=1   the share of layouts that save 8 or more must lie between these
 *   probe            print every solved candidate and write nothing
 * Each accepted desk is appended to <out.jsonl> as one line, as it was made (coffee from the top).
 * tools/assemble-desks.ts turns the lines into the three files the server reads.
 *
 * A desk is kept only if: doing nothing loses everything, nothing is within three steps of the
 * cup, the napkins cannot pen the coffee in by the cup, a perfect save exists and is rare, and
 * taking the best single napkin each time does not find it. Every layout is tried, which is up
 * to eight million on the longest desk.
 */
import { appendFileSync } from 'node:fs';
import { MAX_SCORE, W, simulate, solve } from '../src/shared/engine.ts';
import type { Puzzle, Solution } from '../src/shared/engine.ts';

type Kind = 'plain' | 'two-cups' | 'late-cup';

const OUT = process.argv[2] ?? 'open.jsonl';
const KIND = (process.argv[3] ?? 'plain') as Kind;
const ROWS = Number(process.argv[4] ?? 7);
const NAPKINS = Number(process.argv[5] ?? 4);
const STEPS = Number(process.argv[6] ?? 6);
const WANT = Number(process.argv[7] ?? 10);
const FIRST_SEED = Number(process.argv[8] ?? 1);
const opt = (name: string, fallback: string): string => process.argv.find((a) => a.startsWith(name + '='))?.slice(name.length + 1) ?? fallback;
const [MIN_BOOKS, MAX_BOOKS] = opt('books', '1-4').split('-').map(Number);
const MAX_BEST = Number(opt('maxBest', '60'));
const MIN_SAVE5 = Number(opt('minSave5', '0'));
const MAX_LOSE_ALL = Number(opt('maxLoseAll', '1'));
const MIN_EASE = Number(opt('minEase', '0'));
const MAX_EASE = Number(opt('maxEase', '1'));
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
  const r = rng(seed * 7919 + ROWS * 101 + NAPKINS * 13 + (KIND === 'plain' ? 1 : KIND === 'two-cups' ? 2 : 3));
  const ri = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
  const g: string[] = new Array(TILES).fill('.');
  const keep = new Set<number>();
  const guard = (tiles: number[], ch: string) => {
    for (const c of tiles) g[c] = ch;
    for (const c of tiles) {
      const x = c % W;
      for (const n of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < TILES && g[n] === '.') keep.add(n);
    }
  };

  // The puddle sits at the top edge. It has one more tile than there are napkins to spare, and
  // every tile that touches it stays empty, so the napkins can never simply box it in.
  const px = ri(1, 4);
  const three = [at(px, 0), at(px + 1, 0), at(px, 1)];
  const four = r() < 0.5 ? [...three, at(px + 1, 1)] : [...three, at(px, 2)];
  guard(NAPKINS >= 5 ? four : three, '~');

  if (KIND !== 'plain') {
    // The second cup: two tiles on the left or right edge, further down the desk.
    const x = r() < 0.5 ? 0 : W - 1;
    const y = ri(Math.floor(ROWS / 2), ROWS - 3);
    guard([at(x, y), at(x, y + 1)], '2');
  }

  const free = (c: number): boolean => g[c] === '.' && !keep.has(c);
  // The four things go anywhere from the third row down. Whether the coffee reaches them, and
  // whether they can all be saved, is for the checks to say.
  let placed = false;
  for (let t = 0; t < 80 && !placed; t++) {
    const c = at(ri(0, W - 2), ri(2, ROWS - 1));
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
  const books = ri(MIN_BOOKS, MAX_BOOKS);
  for (let k = 0; k < books; k++) {
    for (let t = 0; t < 80; t++) {
      const c = at(ri(0, W - 1), ri(1, ROWS - 1));
      if (free(c)) { g[c] = 'B'; break; }
    }
  }
  const p: Puzzle = { grid: g.join(''), steps: STEPS, napkins: NAPKINS };
  if (KIND === 'two-cups') p.cup2Start = 0;
  if (KIND === 'late-cup') p.cup2Start = 3;
  return p;
}

/** How many wet tiles a layout leaves, and its score: what a player sees after a spill. */
function look(p: Puzzle, napkins: number[]): { score: number; wet: number } {
  const o = simulate(p, napkins);
  let wet = 0;
  for (let i = 0; i < TILES; i++) if (o.wetAt[i] >= 0) wet++;
  return { score: o.score, wet };
}

/**
 * A stand-in for a player who learns from each spill: start from the greedy layout, then move one
 * napkin at a time to wherever helps most (a better score, or the same score with less coffee).
 * Returns how many moves it takes to save everything, or 99 if it gets stuck or needs more than 8.
 * Desks it solves in a few moves suit the first days; the ones that stick it are for later.
 */
function climb(p: Puzzle, start: number[]): number {
  const free: number[] = [];
  for (let i = 0; i < TILES; i++) if (p.grid[i] === '.') free.push(i);
  let cur = start.slice();
  let now = look(p, cur);
  if (now.score >= MAX_SCORE) return 0;
  for (let step = 1; step <= 8; step++) {
    let best = now;
    let bestLayout: number[] | null = null;
    for (let i = 0; i < cur.length; i++) {
      for (const c of free) {
        if (cur.indexOf(c) !== -1) continue;
        const cand = cur.slice();
        cand[i] = c;
        const got = look(p, cand);
        if (got.score > best.score || (got.score === best.score && got.wet < best.wet)) { best = got; bestLayout = cand; }
      }
    }
    if (!bestLayout) return 99;
    cur = bestLayout;
    now = best;
    if (now.score >= MAX_SCORE) return step;
  }
  return 99;
}

function greedyLayout(p: Puzzle): number[] {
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
  return chosen;
}

/**
 * True if the napkins can pen the coffee in close to a cup. That would save everything without
 * a thought. It tries every way to put all the napkins on the tiles the coffee reaches in its
 * first three steps.
 */
function canPenIn(p: Puzzle): boolean {
  const base = simulate(p, []);
  const near: number[] = [];
  let puddle = 0;
  for (let i = 0; i < TILES; i++) {
    if (p.grid[i] === '~' || p.grid[i] === '2') puddle++;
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

function check(p: Puzzle): { sol: Solution; ease: number; save5: number; climb: number } | null {
  const base = simulate(p, []);
  if (base.score !== 0) return fail('coffee never reaches something');
  for (let i = 0; i < TILES; i++) {
    if ('LPNC'.indexOf(p.grid[i]) !== -1 && base.wetAt[i] !== -1 && base.wetAt[i] < 3) return fail('a thing is too close to the cup');
  }
  // The cheap checks first: the full solve can take seconds.
  if (canPenIn(p)) return fail('the coffee can be penned in by the cup');
  const greedy = greedyLayout(p);
  if (simulate(p, greedy).score >= MAX_SCORE) return fail('greedy finds the perfect save');
  const sol = solve(p);
  const share = (from: number): number => {
    let n = 0;
    for (let s = from; s < sol.hist.length; s++) n += sol.hist[s];
    return n / sol.total;
  };
  if (PROBE) console.log(`  best ${sol.best}  perfect ${sol.bestCount} of ${sol.total}  save 5+ ${(share(5) * 100).toFixed(1)}%  save 8+ ${(share(8) * 100).toFixed(2)}%  lose all ${((100 * sol.hist[0]) / sol.total).toFixed(0)}%`);
  if (sol.best < MAX_SCORE) return fail('no perfect save');
  if (sol.bestCount > MAX_BEST) return fail('too many perfect saves');
  if (share(5) < MIN_SAVE5) return fail('too hard to save the laptop');
  if (sol.hist[0] / sol.total > MAX_LOSE_ALL) return fail('too many layouts lose everything');
  if (share(8) < MIN_EASE) return fail('too hard to save most of it');
  if (share(8) > MAX_EASE) return fail('too easy to save most of it');
  return { sol, ease: share(8), save5: share(5), climb: climb(p, greedy) };
}

const t0 = Date.now();
const seen = new Set<string>();
let found = 0;
let tried = 0;
for (let seed = FIRST_SEED; found < WANT && seed < FIRST_SEED + 2000000; seed++) {
  const p = makeDesk(seed);
  if (!p || seen.has(p.grid)) continue;
  seen.add(p.grid);
  tried++;
  if (PROBE && tried > WANT) break;
  const q = check(p);
  if (!q) continue;
  found++;
  const desk = { ...p, kind: KIND, seed, best: q.sol.best, total: q.sol.total, hist: q.sol.hist, bestCount: q.sol.bestCount, bestLayout: q.sol.bestLayouts[0], ease: Math.round(q.ease * 10000) / 10000, save5: Math.round(q.save5 * 10000) / 10000, climb: q.climb };
  if (!PROBE) appendFileSync(OUT, JSON.stringify(desk) + '\n');
  console.log(`${found}/${WANT}  seed ${seed}  tried ${tried}  perfect ${q.sol.bestCount} of ${q.sol.total}  ease ${q.ease.toFixed(4)}  climb ${q.climb}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
console.log(`${KIND} ${ROWS} rows: ${found} desks from ${tried} candidates in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(fails);
