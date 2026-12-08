/**
 * Spill engine.
 *
 * Pure functions with no platform imports. The client, the server and the desk
 * generator all use this one file, so a layout always scores the same everywhere.
 * Keep it free of Devvit, DOM and Node imports.
 */

export const W = 7;
/** Rows and tiles of the standard desk. The longer desks have more rows: see `rowsOf`. */
export const H = 7;
export const TILES = W * H;
/** The longest desk there is. */
export const MAX_ROWS = 11;

/** How many rows a grid has. Every desk is W tiles wide. */
export const rowsOf = (grid: string): number => grid.length / W;

/** Points per item. An item is lost if any tile it covers gets wet. */
export const POINTS: Record<string, number> = { L: 5, P: 3, N: 2, C: 1 };
export const MAX_SCORE = 11;

/**
 * grid: W characters per row, row by row from the top-left corner. 7 rows on the standard desk, up to MAX_ROWS.
 *   '.' empty desk        'B' books (coffee cannot pass)
 *   'L' laptop (2 tiles)  'P' phone   'N' notebook   'C' cookie
 *   '~' the first puddle, wet at step 0
 *   '2' the second cup, wet from step `cup2Start`
 */
export type Puzzle = {
  grid: string;
  /** How many steps the coffee spreads. */
  steps: number;
  /** How many napkins the player gets. */
  napkins: number;
  /** Step at which the second cup tips. 0 means together with the first. Only used when the grid has '2' tiles. */
  cup2Start?: number;
};

export type Outcome = {
  /** Step at which each tile gets wet, or -1 if it stays dry. Drives the spill animation. */
  wetAt: number[];
  score: number;
  /** Highest score this desk allows if nothing gets wet. */
  maxScore: number;
  laptopSaved: boolean;
  /** Item letters that stayed dry, and those that did not. */
  saved: string[];
  lost: string[];
};

export type Solution = {
  /** Best score any layout can reach. */
  best: number;
  /** Number of layouts that use every napkin. */
  total: number;
  /** hist[s] = number of layouts that score exactly s, for s = 0..MAX_SCORE. */
  hist: number[];
  /** Number of layouts that reach `best`. */
  bestCount: number;
  /** Up to 8 example layouts that reach `best`. */
  bestLayouts: number[][];
  /** Score with no napkins at all. */
  noNapkins: number;
};

type Prep = {
  blockedBase: Uint8Array;
  src0: number[];
  src2: number[];
  start2: number;
  items: { ch: string; tiles: number[]; pts: number }[];
  free: number[];
  maxScore: number;
};

function prepare(p: Puzzle): Prep {
  const tiles = p.grid.length;
  if (tiles % W !== 0 || tiles < W || tiles > W * MAX_ROWS) throw new Error('grid must have 1 to ' + MAX_ROWS + ' rows of ' + W + ' tiles');
  const blockedBase = new Uint8Array(tiles);
  const src0: number[] = [];
  const src2: number[] = [];
  const free: number[] = [];
  const byItem: Record<string, number[]> = {};
  for (let i = 0; i < tiles; i++) {
    const ch = p.grid[i];
    if (ch === 'B') blockedBase[i] = 1;
    else if (ch === '~') src0.push(i);
    else if (ch === '2') src2.push(i);
    else if (ch === '.') free.push(i);
    else if (ch in POINTS) (byItem[ch] = byItem[ch] || []).push(i);
    else throw new Error('unknown tile "' + ch + '" at ' + i);
  }
  const items = Object.keys(byItem).map((ch) => ({ ch, tiles: byItem[ch], pts: POINTS[ch] }));
  let maxScore = 0;
  for (const it of items) maxScore += it.pts;
  const start2 = src2.length ? (p.cup2Start ?? 0) : -1;
  return { blockedBase, src0, src2, start2, items, free, maxScore };
}

function spread(p: Puzzle, prep: Prep, napkins: number[], wet: Int8Array, blocked: Uint8Array, queue: Int16Array): void {
  blocked.set(prep.blockedBase);
  for (let i = 0; i < napkins.length; i++) blocked[napkins[i]] = 1;
  wet.fill(-1);
  const lastRow = wet.length - W;
  let qh = 0;
  let qt = 0;
  for (const s of prep.src0) { wet[s] = 0; queue[qt++] = s; }
  if (prep.start2 === 0) for (const s of prep.src2) { if (wet[s] === -1) { wet[s] = 0; queue[qt++] = s; } }
  for (let t = 0; t < p.steps; t++) {
    const end = qt;
    while (qh < end) {
      const c = queue[qh++];
      const x = c % W;
      if (x > 0) { const n = c - 1; if (!blocked[n] && wet[n] === -1) { wet[n] = t + 1; queue[qt++] = n; } }
      if (x < W - 1) { const n = c + 1; if (!blocked[n] && wet[n] === -1) { wet[n] = t + 1; queue[qt++] = n; } }
      if (c >= W) { const n = c - W; if (!blocked[n] && wet[n] === -1) { wet[n] = t + 1; queue[qt++] = n; } }
      if (c < lastRow) { const n = c + W; if (!blocked[n] && wet[n] === -1) { wet[n] = t + 1; queue[qt++] = n; } }
    }
    if (prep.start2 === t + 1) for (const s of prep.src2) { if (wet[s] === -1) { wet[s] = t + 1; queue[qt++] = s; } }
  }
}

function scoreOf(prep: Prep, wet: Int8Array): number {
  let s = 0;
  for (const it of prep.items) {
    let dry = true;
    for (const t of it.tiles) if (wet[t] !== -1) { dry = false; break; }
    if (dry) s += it.pts;
  }
  return s;
}

/** Tiles a napkin may go on. */
export function freeTiles(p: Puzzle): number[] {
  return prepare(p).free;
}

/** True if the layout uses at most `p.napkins` distinct empty tiles. Always check this on the server. */
export function isValidLayout(p: Puzzle, napkins: unknown): napkins is number[] {
  if (!Array.isArray(napkins) || napkins.length > p.napkins) return false;
  const free = new Set(prepare(p).free);
  const seen = new Set<number>();
  for (const n of napkins) {
    if (!Number.isInteger(n) || !free.has(n) || seen.has(n)) return false;
    seen.add(n);
  }
  return true;
}

/** Run one spill. `napkins` are tile indexes; validate them first with isValidLayout. */
export function simulate(p: Puzzle, napkins: number[]): Outcome {
  const prep = prepare(p);
  const tiles = p.grid.length;
  const wet = new Int8Array(tiles);
  spread(p, prep, napkins, wet, new Uint8Array(tiles), new Int16Array(tiles));
  const saved: string[] = [];
  const lost: string[] = [];
  let score = 0;
  for (const it of prep.items) {
    let dry = true;
    for (const t of it.tiles) if (wet[t] !== -1) { dry = false; break; }
    if (dry) { saved.push(it.ch); score += it.pts; } else lost.push(it.ch);
  }
  return { wetAt: Array.from(wet), score, maxScore: prep.maxScore, laptopSaved: saved.indexOf('L') !== -1, saved, lost };
}

/**
 * Try every layout that uses all the napkins. About 40,000 layouts for a standard desk and millions
 * for the long ones, so run those offline only. Never per frame.
 */
export function solve(p: Puzzle): Solution {
  const prep = prepare(p);
  const free = prep.free;
  const k = Math.min(p.napkins, free.length);
  const tiles = p.grid.length;
  const wet = new Int8Array(tiles);
  const blocked = new Uint8Array(tiles);
  const queue = new Int16Array(tiles);
  const hist: number[] = new Array(MAX_SCORE + 1).fill(0);
  const bestLayouts: number[][] = [];
  let best = -1;
  let bestCount = 0;
  let total = 0;
  const idx: number[] = [];
  for (let i = 0; i < k; i++) idx.push(i);
  const layout: number[] = new Array(k).fill(0);
  for (;;) {
    for (let i = 0; i < k; i++) layout[i] = free[idx[i]];
    spread(p, prep, layout, wet, blocked, queue);
    const s = scoreOf(prep, wet);
    hist[s]++;
    total++;
    if (s > best) { best = s; bestCount = 1; bestLayouts.length = 0; bestLayouts.push(layout.slice()); }
    else if (s === best) { bestCount++; if (bestLayouts.length < 8) bestLayouts.push(layout.slice()); }
    let i = k - 1;
    while (i >= 0 && idx[i] === free.length - k + i) i--;
    if (i < 0) break;
    idx[i]++;
    for (let j = i + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
  }
  spread(p, prep, [], wet, blocked, queue);
  return { best, total, hist, bestCount, bestLayouts, noNapkins: scoreOf(prep, wet) };
}

/** Share of all layouts that score strictly less than `score`, as a whole percent rounded down. */
export function betterThanPercent(hist: number[], total: number, score: number): number {
  let lower = 0;
  for (let s = 0; s < score && s < hist.length; s++) lower += hist[s];
  return total > 0 ? Math.floor((100 * lower) / total) : 0;
}

/** Number of layouts that score at least `score`. */
export function atLeastCount(hist: number[], score: number): number {
  let n = 0;
  for (let s = Math.max(0, score); s < hist.length; s++) n += hist[s];
  return n;
}

// ---------------------------------------------------------------------------
// Player-made desks

/** What the desk editor may place, and the bar a desk must clear before it is posted. */
// minBest is the whole 11: a player desk must have a spotless save, or its six-spill hunt could never be won.
export const PLAYER_DESK = { steps: 6, napkins: 4, minBest: 11, maxPuddle: 3, maxBooks: 14 } as const;

const ITEM_WORDS: Record<string, string> = { L: 'laptop', P: 'phone', N: 'notebook', C: 'cookie' };

function joinWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

export type DeskCheck =
  | { ok: true; puzzle: Puzzle; solution: Solution }
  | { ok: false; reason: string; best?: number; stage: DeskStage };

/** The rules a player desk passes in order, so the editor can tick off each one: the cup, the four things, the coffee reaching them, the best save. */
export type DeskStage = 'cup' | 'items' | 'reach' | 'best';

/**
 * Checks a player-made grid: the pieces are all there once, the coffee reaches
 * everything when no napkins are down, and the best four napkins save at least
 * `PLAYER_DESK.minBest`. Runs `solve`, so call it after edits settle, not per frame.
 */
export function checkPlayerDesk(grid: unknown): DeskCheck {
  if (typeof grid !== 'string' || grid.length !== TILES) return { ok: false, reason: 'That desk is not 7 by 7.', stage: 'cup' };
  if (!/^[.BLPNC~]+$/.test(grid)) return { ok: false, reason: 'Only books, the cup and the four things go on the desk.', stage: 'cup' };
  const count = (ch: string) => grid.split(ch).length - 1;

  const puddle: number[] = [];
  for (let t = 0; t < TILES; t++) if (grid[t] === '~') puddle.push(t);
  if (puddle.length === 0) return { ok: false, reason: 'Place the cup.', stage: 'cup' };
  if (puddle.length > PLAYER_DESK.maxPuddle) return { ok: false, reason: `One cup spills on ${PLAYER_DESK.maxPuddle} tiles at most.`, stage: 'cup' };
  // The puddle is one piece: every coffee tile touches another one.
  const seen = new Set<number>([puddle[0]]);
  const todo = [puddle[0]];
  while (todo.length) {
    const t = todo.pop()!;
    const c = t % W;
    for (const n of [c > 0 ? t - 1 : -1, c < W - 1 ? t + 1 : -1, t - W, t + W]) {
      if (n >= 0 && n < TILES && grid[n] === '~' && !seen.has(n)) {
        seen.add(n);
        todo.push(n);
      }
    }
  }
  if (seen.size !== puddle.length) return { ok: false, reason: 'Keep the coffee in one puddle.', stage: 'cup' };

  const missing = ['L', 'P', 'N', 'C'].filter((ch) => count(ch) === 0).map((ch) => `the ${ITEM_WORDS[ch]}`);
  if (missing.length) return { ok: false, reason: `Place ${joinWords(missing)}.`, stage: 'items' };
  const l = grid.indexOf('L');
  if (count('L') !== 2 || grid[l + 1] !== 'L' || l % W === W - 1) return { ok: false, reason: 'The laptop takes two tiles side by side.', stage: 'items' };
  if (count('P') !== 1 || count('N') !== 1 || count('C') !== 1) return { ok: false, reason: 'One phone, one notebook and one cookie.', stage: 'items' };
  if (count('B') > PLAYER_DESK.maxBooks) return { ok: false, reason: `${PLAYER_DESK.maxBooks} books at most.`, stage: 'items' };

  const puzzle: Puzzle = { grid, steps: PLAYER_DESK.steps, napkins: PLAYER_DESK.napkins };
  if (freeTiles(puzzle).length < PLAYER_DESK.napkins) return { ok: false, reason: 'Leave room for four napkins.', stage: 'items' };
  const dry = simulate(puzzle, []).saved;
  if (dry.length) {
    return { ok: false, reason: `With no napkins, the coffee must reach everything in six steps. It never gets to ${joinWords(dry.map((ch) => `the ${ITEM_WORDS[ch]}`))}.`, stage: 'reach' };
  }
  const solution = solve(puzzle);
  if (solution.best < PLAYER_DESK.minBest) {
    return { ok: false, reason: `The best four napkins save ${solution.best} of ${MAX_SCORE}, so it can never be spotless. Move things further from the cup, or add books.`, best: solution.best, stage: 'best' };
  }
  return { ok: true, puzzle, solution };
}
