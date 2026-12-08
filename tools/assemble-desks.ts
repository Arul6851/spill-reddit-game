/**
 * Builds the three desk files the server reads from the lines generate-open-desks.ts wrote.
 *
 * Run from the repo root:  node tools/assemble-desks.ts <folder with the .jsonl files>
 * It expects plain.jsonl, two.jsonl and late.jsonl (7 by 7), big*.jsonl (7 by 9) and
 * table*.jsonl (7 by 11), and writes src/server/desks.json, desks-big.json and desks-table.json.
 *
 * - Day 1's 7 by 7 desk is kept exactly as it is in desks.json: its post is live.
 * - 7 by 7 desks run from easy to hard by `climb`, the number of single-napkin moves a learning
 *   player needs. Two-cup desks sit on days 3, 7, ... 23 and late-cup desks on days 5, 9, ... 25.
 * - Long desks run from easy to hard by the share of layouts that save everything.
 * - Each desk is turned or mirrored by its place in the list, so the coffee comes from a
 *   different side each day, and its stored perfect save is checked again afterwards.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { W, simulate } from '../src/shared/engine.ts';
import type { Puzzle } from '../src/shared/engine.ts';

type Desk = Puzzle & { id: string; kind: string; best: number; total: number; hist: number[]; bestCount: number; bestLayout: number[]; ease: number; climb?: number; save5?: number; seed?: number };

const dir = process.argv[2] ?? '.';
const DAYS = 36;

function load(pattern: RegExp): Desk[] {
  const seen = new Set<string>();
  const out: Desk[] = [];
  for (const f of readdirSync(dir).filter((n) => pattern.test(n)).sort()) {
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const d = JSON.parse(line) as Desk;
      if (seen.has(d.grid)) continue;
      seen.add(d.grid);
      out.push(d);
    }
  }
  return out;
}

/** Moves a desk's tiles by `f`, with its perfect save, and checks the save still works. */
function turned(d: Desk, id: string, f: (x: number, y: number) => [number, number]): Desk {
  const at = (t: number): number => {
    const [x, y] = f(t % W, Math.floor(t / W));
    return y * W + x;
  };
  const g: string[] = new Array(d.grid.length);
  for (let t = 0; t < d.grid.length; t++) g[at(t)] = d.grid[t];
  const { seed: _seed, save5: _save5, ...rest } = d;
  const out: Desk = { ...rest, id, grid: g.join(''), bestLayout: d.bestLayout.map(at).sort((a, b) => a - b) };
  if (simulate(out, out.bestLayout).score !== 11) throw new Error(id + ': the stored layout does not save everything');
  if (simulate(out, []).score !== 0) throw new Error(id + ': something stays dry with no napkins');
  return out;
}

const byClimb = (a: Desk, b: Desk) => (a.climb ?? 99) - (b.climb ?? 99) || b.bestCount - a.bestCount;
/** Long desks: the more of the layouts save everything, the easier the perfect save is to find. */
const byPerfectShare = (a: Desk, b: Desk) => b.bestCount / b.total - a.bestCount / a.total || b.ease - a.ease;

// ---------- the 7 by 7 desks ----------

const file = new URL('../src/server/desks.json', import.meta.url);
const dayOne = (JSON.parse(readFileSync(file, 'utf8')) as { desks: Desk[] }).desks[0];
const plain = load(/^plain\.jsonl$/).sort(byClimb);
const two = load(/^two\.jsonl$/).sort(byClimb);
const late = load(/^late\.jsonl$/).sort(byClimb);

// The plain days climb a ramp: every other desk of the easier three quarters of the list, skipping the very easiest.
const ramp: Desk[] = [];
for (let i = 1; ramp.length < DAYS && i < plain.length; i += 2) ramp.push(plain[i]);

const n = W - 1;
const SQUARE: ((x: number, y: number) => [number, number])[] = [
  (x, y) => [x, y], // coffee from the top
  (x, y) => [x, n - y], // from the bottom
  (x, y) => [n - y, x], // from the right
  (x, y) => [y, x], // from the left
  (x, y) => [n - x, y], // from the top, mirrored
  (x, y) => [n - x, n - y], // from the bottom, mirrored
  (x, y) => [n - y, n - x], // from the right, mirrored
  (x, y) => [y, n - x], // from the left, mirrored
];
const standard: Desk[] = [dayOne];
for (let day = 2; day <= DAYS; day++) {
  let next: Desk | undefined;
  if (day % 4 === 3 && day <= 23) next = two.shift();
  else if (day % 4 === 1 && day <= 25) next = late.shift();
  next = next ?? ramp.shift();
  if (!next) throw new Error('not enough 7 by 7 desks for day ' + day);
  standard.push(turned(next, 'desk-' + String(day).padStart(3, '0'), SQUARE[(day - 1) % SQUARE.length]));
}
writeFileSync(file, JSON.stringify({ version: 2, width: W, height: 7, desks: standard }, null, 1));

// ---------- the long desks ----------

function long(name: string, id: string, pattern: RegExp): Desk[] {
  const all = load(pattern).sort(byPerfectShare);
  if (all.length < DAYS) throw new Error(`only ${all.length} ${name} desks`);
  const rows = all[0].grid.length / W;
  const RECT: ((x: number, y: number) => [number, number])[] = [
    (x, y) => [x, y],
    (x, y) => [x, rows - 1 - y],
    (x, y) => [n - x, y],
    (x, y) => [n - x, rows - 1 - y],
  ];
  // Spread over the whole list, easiest first, so the last days are the hardest there are.
  const out: Desk[] = [];
  for (let i = 0; i < DAYS; i++) {
    const d = all[Math.round((i * (all.length - 1)) / (DAYS - 1))];
    out.push(turned(d, id + '-' + String(i + 1).padStart(3, '0'), RECT[i % RECT.length]));
  }
  writeFileSync(new URL(`../src/server/desks-${name}.json`, import.meta.url), JSON.stringify({ version: 2, width: W, height: rows, desks: out }, null, 1));
  return out;
}

const big = long('big', 'bigdesk', /^big\d*\.jsonl$/);
const table = long('table', 'boardroom', /^table\d*\.jsonl$/);

const show = (d: Desk) => `${d.id.padEnd(14)} ${d.kind.padEnd(9)} books ${String(d.grid.split('B').length - 1).padStart(2)}  perfect ${String(d.bestCount).padStart(4)} of ${String(d.total).padStart(7)}  ease ${d.ease.toFixed(4)}  climb ${d.climb ?? '-'}`;
for (const list of [standard, big, table]) {
  for (const d of list.slice(0, 12)) console.log(show(d));
  console.log(`... ${list.length} desks`);
}
