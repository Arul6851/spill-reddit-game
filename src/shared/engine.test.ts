// The expectations from section 4 of SPILL_BRIEF.md. Run with `npm run test:unit`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { betterThanPercent, checkPlayerDesk, isValidLayout, rowsOf, simulate, solve } from './engine.ts';
import type { Puzzle } from './engine.ts';
import { SAMPLE_DESKS } from './samples.ts';

const puzzle: Puzzle = {
  grid: '...~~..B..~...N.....C..BB...PB.....BB..LLB.....B.',
  steps: 6,
  napkins: 4,
};

void test('solve tries every layout', () => {
  const s = solve(puzzle);
  assert.equal(s.total, 40920);
  assert.equal(s.best, 11);
  assert.equal(s.bestCount, 7);
  assert.equal(s.noNapkins, 0);
  assert.deepEqual(s.hist, [26945, 56, 0, 4811, 2, 8368, 197, 0, 265, 8, 261, 7]);
});

void test('simulate scores layouts', () => {
  const a = simulate(puzzle, [5, 11, 15, 17]);
  assert.equal(a.score, 11);
  assert.equal(a.laptopSaved, true);
  assert.equal(simulate(puzzle, [13, 15, 18, 19]).score, 11);
  assert.equal(simulate(puzzle, []).score, 0);
});

void test('betterThanPercent', () => {
  const { hist } = solve(puzzle);
  assert.equal(betterThanPercent(hist, 40920, 5), 77);
  assert.equal(betterThanPercent(hist, 40920, 11), 99);
});

void test('isValidLayout rejects books and duplicates', () => {
  assert.equal(isValidLayout(puzzle, [7]), false);
  assert.equal(isValidLayout(puzzle, [5, 5]), false);
});

void test('checkPlayerDesk accepts a fair desk and explains a bad one', () => {
  const ok = checkPlayerDesk(puzzle.grid);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.solution.best, 11);
    assert.equal(ok.solution.bestCount, 7);
  }
  const reason = (g: unknown) => {
    const r = checkPlayerDesk(g);
    return r.ok ? 'ok' : r.reason;
  };
  assert.equal(reason('x'), 'That desk is not 7 by 7.');
  assert.equal(reason(puzzle.grid.replace(/~/g, '.')), 'Place the cup.');
  assert.equal(reason(puzzle.grid.replace('C', '.')), 'Place the cookie.');
  // Split the puddle: tile 10 moves to 12.
  assert.equal(reason(puzzle.grid.slice(0, 10) + '..~' + puzzle.grid.slice(13)), 'Keep the coffee in one puddle.');
  // A laptop that wraps round the edge of the desk.
  const wrap = puzzle.grid.replace('LL', '..').split('');
  wrap[6] = 'L';
  wrap[7] = 'L';
  assert.equal(reason(wrap.join('')), 'The laptop takes two tiles side by side.');
  // Wall the cookie off with books: it stays dry with no napkins.
  const walled = puzzle.grid.split('');
  for (const t of [13, 19, 27]) walled[t] = 'B';
  assert.match(reason(walled.join('')), /never gets to the cookie/);
  // The cookie next to the cup is wet on the first step whatever the napkins do, so the desk can never be spotless.
  const close = puzzle.grid.split('');
  close[20] = '.';
  close[2] = 'C';
  const unwinnable = checkPlayerDesk(close.join(''));
  assert.equal(unwinnable.ok, false);
  if (!unwinnable.ok) {
    assert.equal(unwinnable.stage, 'best');
    assert.ok((unwinnable.best ?? 11) < 11);
  }
});

void test('a longer desk plays by the same rules', () => {
  // Nine rows: the puzzle above with two empty rows under it, and one more step.
  const long: Puzzle = { grid: puzzle.grid + '.'.repeat(14), steps: 7, napkins: 4 };
  assert.equal(rowsOf(long.grid), 9);
  const o = simulate(long, [5, 11, 15, 17]);
  assert.equal(o.wetAt.length, 63);
  assert.equal(o.score, 11);
  // With no napkins the coffee runs on into the eighth row at step 7, and stops short of the ninth.
  const wet = simulate(long, []).wetAt;
  assert.equal(wet[46], 6);
  assert.equal(wet[53], 7);
  assert.equal(wet[60], -1);
  assert.equal(isValidLayout(long, [62]), true);
  assert.equal(isValidLayout(long, [63]), false);
  assert.throws(() => simulate({ grid: puzzle.grid + '.', steps: 6, napkins: 4 }, []));
  // The editor still takes the standard desk only.
  assert.equal(checkPlayerDesk(long.grid).ok, false);
});

void test('the sample desks pass the player desk check, with a spotless save', () => {
  assert.equal(SAMPLE_DESKS.length, 3);
  for (const grid of SAMPLE_DESKS) {
    const check = checkPlayerDesk(grid);
    assert.ok(check.ok, grid);
    if (check.ok) assert.equal(check.solution.best, 11, grid);
  }
  // A failed check names the rule it broke, so the editor can tick off the ones before it.
  const empty = checkPlayerDesk('.'.repeat(49));
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.stage, 'cup');
});
