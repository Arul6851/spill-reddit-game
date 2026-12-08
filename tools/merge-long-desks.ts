/**
 * Joins the files that several runs of generate-long-desks.ts wrote for the same kind of desk.
 *
 * Run from the repo root:  node tools/merge-long-desks.ts table 36 src/server/desks-table*.json
 * It keeps the friendliest desks, easiest first, checks each one again, makes the coffee come
 * from the top and the bottom in turn, and writes src/server/desks-<name>.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { W, simulate } from '../src/shared/engine.ts';
import type { Puzzle } from '../src/shared/engine.ts';

type Desk = Puzzle & { id: string; kind: string; best: number; total: number; hist: number[]; bestCount: number; bestLayout: number[]; ease: number };

const name = process.argv[2] ?? 'table';
const want = Number(process.argv[3] ?? 36);
const files = process.argv.slice(4);

const seen = new Set<string>();
const all: Desk[] = [];
for (const f of files) {
  for (const d of (JSON.parse(readFileSync(f, 'utf8')) as { desks: Desk[] }).desks) {
    // The same desk turned another way counts as the same desk.
    const key = [...d.grid].sort().join('') + d.total + ':' + d.bestCount + ':' + d.hist.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    all.push(d);
  }
}
all.sort((a, b) => b.ease - a.ease || a.bestCount - b.bestCount);
const rows = all[0].grid.length / W;

const out = all.slice(0, want).map((d, i) => {
  const top = d.grid.slice(0, W).includes('~');
  const wantTop = i % 2 === 0;
  const flip = (t: number): number => (rows - 1 - Math.floor(t / W)) * W + (t % W);
  const g: string[] = [...d.grid];
  let layout = d.bestLayout;
  if (top !== wantTop) {
    for (let t = 0; t < d.grid.length; t++) g[flip(t)] = d.grid[t];
    layout = d.bestLayout.map(flip).sort((a, b) => a - b);
  }
  const desk: Desk = { ...d, id: name + '-' + String(i + 1).padStart(3, '0'), grid: g.join(''), bestLayout: layout };
  if (simulate(desk, desk.bestLayout).score !== 11) throw new Error(desk.id + ': the stored layout does not save everything');
  if (simulate(desk, []).score !== 0) throw new Error(desk.id + ': something stays dry with no napkins');
  return desk;
});

writeFileSync(new URL(`../src/server/desks-${name}.json`, import.meta.url), JSON.stringify({ version: 1, width: W, height: rows, desks: out }, null, 1));
console.log(`${name}: kept ${out.length} of ${all.length}`);
for (const d of out) console.log(`${d.id}  perfect ${String(d.bestCount).padStart(3)} of ${d.total}  ease ${d.ease}  napkins ${d.napkins}  steps ${d.steps}`);
