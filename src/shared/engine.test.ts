// The expectations from section 4 of SPILL_BRIEF.md. Run with `npm run test:unit`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { betterThanPercent, isValidLayout, simulate, solve } from './engine.ts';
import type { Puzzle } from './engine.ts';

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
