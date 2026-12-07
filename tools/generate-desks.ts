/**
 * Builds desks.json: a playlist of desks that have been checked by trying every layout.
 *
 * Run from the repo root:  node tools/generate-desks.ts [plainCount] [twoCupsCount] [lateCupCount]
 * It overwrites src/server/desks.json.
 * (Recent Node 22 runs .ts files directly. On older versions add
 * --experimental-strip-types, or compile it first. Fix the import paths if you move the files.)
 *
 * A desk is kept only if:
 *   - doing nothing loses everything,
 *   - the best layout is rare but real,
 *   - a sensible player still saves something,
 *   - placing napkins one at a time, each time taking the best single move, does not find the best layout.
 * Then each desk is turned or mirrored, so the coffee comes from a different side each day.
 */
import { writeFileSync } from 'node:fs';
import { W, TILES, simulate, solve } from '../src/shared/engine.ts';
import type { Puzzle, Solution } from '../src/shared/engine.ts';

type Kind = 'plain' | 'two-cups' | 'late-cup';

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

function makeDesk(seed: number, kind: Kind): Puzzle | null {
  const r = rng(seed * 7919 + (kind === 'plain' ? 1 : kind === 'two-cups' ? 2 : 3));
  const ri = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
  const g: string[] = new Array(TILES).fill('.');
  const keep = new Set<number>();

  // First puddle: three tiles on the top edge. Its five neighbours stay empty,
  // so four napkins can never simply box it in.
  const px = ri(1, 4);
  for (const c of [at(px, 0), at(px + 1, 0), at(px, 1)]) g[c] = '~';
  for (const c of [at(px - 1, 0), at(px + 2, 0), at(px + 1, 1), at(px - 1, 1), at(px, 2)]) keep.add(c);

  if (kind !== 'plain') {
    // Second cup: two tiles on the left or right edge, with its neighbours kept empty.
    const x = r() < 0.5 ? 0 : W - 1;
    const inner = x === 0 ? 1 : W - 2;
    const y = ri(3, 4);
    g[at(x, y)] = '2';
    g[at(x, y + 1)] = '2';
    for (const c of [at(inner, y), at(inner, y + 1), at(x, y - 1), at(x, y + 2)]) keep.add(c);
  }

  const free = (c: number): boolean => g[c] === '.' && !keep.has(c);
  let placed = false;
  for (let t = 0; t < 80 && !placed; t++) {
    const c = at(ri(0, W - 2), ri(3, 6));
    if (free(c) && free(c + 1)) { g[c] = 'L'; g[c + 1] = 'L'; placed = true; }
  }
  if (!placed) return null;
  for (const ch of ['P', 'N', 'C']) {
    placed = false;
    for (let t = 0; t < 80 && !placed; t++) {
      const c = at(ri(0, W - 1), ri(2, 6));
      if (free(c)) { g[c] = ch; placed = true; }
    }
    if (!placed) return null;
  }
  const books = kind === 'plain' ? ri(7, 10) : ri(6, 9);
  for (let k = 0; k < books; k++) {
    for (let t = 0; t < 80; t++) {
      const c = at(ri(0, W - 1), ri(1, 6));
      if (free(c)) { g[c] = 'B'; break; }
    }
  }
  const p: Puzzle = { grid: g.join(''), steps: kind === 'two-cups' ? 5 : 6, napkins: 4 };
  if (kind === 'two-cups') p.cup2Start = 0;
  if (kind === 'late-cup') p.cup2Start = 3;
  return p;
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

function check(p: Puzzle, kind: Kind): { sol: Solution; ease: number } | null {
  const base = simulate(p, []);
  if (base.score !== 0) return null;
  for (let i = 0; i < TILES; i++) {
    if ('LPNC'.indexOf(p.grid[i]) !== -1 && base.wetAt[i] !== -1 && base.wetAt[i] < 3) return null;
  }
  const sol = solve(p);
  const share = (from: number): number => {
    let n = 0;
    for (let s = from; s < sol.hist.length; s++) n += sol.hist[s];
    return n / sol.total;
  };
  if (sol.best < 11) return null;
  if (sol.bestCount > 25) return null;
  if (share(5) < (kind === 'plain' ? 0.15 : 0.12)) return null;
  if (sol.hist[0] / sol.total > (kind === 'plain' ? 0.7 : 0.78)) return null;
  if (kind !== 'plain' && share(8) > 0.3) return null;
  if (greedyScore(p) >= sol.best) return null;
  return { sol, ease: share(8) };
}

type Desk = Puzzle & {
  id: string;
  kind: Kind;
  best: number;
  total: number;
  hist: number[];
  bestCount: number;
  bestLayout: number[];
  ease: number;
};

function collect(kind: Kind, want: number, maxSeeds: number): Desk[] {
  const out: Desk[] = [];
  const seenGrids = new Set<string>();
  for (let seed = 1; seed <= maxSeeds && out.length < want; seed++) {
    const p = makeDesk(seed, kind);
    if (!p || seenGrids.has(p.grid)) continue;
    const q = check(p, kind);
    if (!q) continue;
    seenGrids.add(p.grid);
    out.push({ ...p, id: '', kind, best: q.sol.best, total: q.sol.total, hist: q.sol.hist, bestCount: q.sol.bestCount, bestLayout: q.sol.bestLayouts[0], ease: Math.round(q.ease * 10000) / 10000 });
  }
  return out;
}

const wantPlain = Number(process.argv[2] ?? 24);
const wantTwo = Number(process.argv[3] ?? 6);
const wantLate = Number(process.argv[4] ?? 6);
const t0 = Date.now();
const plain = collect('plain', wantPlain, 60000).sort((a, b) => b.ease - a.ease);
const two = collect('two-cups', wantTwo, 60000).sort((a, b) => b.ease - a.ease);
const late = collect('late-cup', wantLate, 60000).sort((a, b) => b.ease - a.ease);

// Playlist: day 1 is the easiest plain desk. Every fourth day from day 3 is a two-cups desk,
// every fourth day from day 5 is a late-cup desk, and plain desks fill the rest.
const playlist: Desk[] = [];
let day = 1;
while (plain.length || two.length || late.length) {
  let next: Desk | undefined;
  if (day % 4 === 3 && two.length) next = two.shift();
  else if (day % 4 === 1 && day > 1 && late.length) next = late.shift();
  else if (plain.length) next = plain.shift();
  else next = two.shift() ?? late.shift();
  if (!next) break;
  next.id = 'desk-' + String(day).padStart(3, '0');
  playlist.push(next);
  day++;
}

// The coffee comes from a different side of the desk each day: the desks are turned and mirrored in turn.
// The spread rule is the same from every side, so a turned desk keeps every count and its best layout.
// Day 1 keeps its desk as made (its post was already live when this step was added).
const n = W - 1;
const TURNS: ((x: number, y: number) => [number, number])[] = [
  (x, y) => [x, y], // coffee from the top
  (x, y) => [x, n - y], // from the bottom
  (x, y) => [n - y, x], // from the right
  (x, y) => [y, x], // from the left
  (x, y) => [n - x, y], // from the top, mirrored
  (x, y) => [n - x, n - y], // from the bottom, mirrored
  (x, y) => [n - y, n - x], // from the right, mirrored
  (x, y) => [y, n - x], // from the left, mirrored
];
playlist.forEach((d, i) => {
  const f = (t: number): number => {
    const [x, y] = TURNS[i % TURNS.length](t % W, Math.floor(t / W));
    return y * W + x;
  };
  const g: string[] = new Array(TILES);
  for (let t = 0; t < TILES; t++) g[f(t)] = d.grid[t];
  d.grid = g.join('');
  d.bestLayout = d.bestLayout.map(f).sort((a, b) => a - b);
  if (simulate(d, d.bestLayout).score !== d.best) throw new Error(d.id + ': turning it changed the best score');
});

writeFileSync(new URL('../src/server/desks.json', import.meta.url), JSON.stringify({ version: 1, width: W, height: TILES / W, desks: playlist }, null, 1));
console.log('desks: ' + playlist.length + '  seconds: ' + ((Date.now() - t0) / 1000).toFixed(1));
for (const d of playlist) console.log(d.id + '  ' + d.kind.padEnd(9) + ' best ' + d.best + '  best layouts ' + String(d.bestCount).padStart(2) + ' of ' + d.total + '  ease ' + d.ease);
