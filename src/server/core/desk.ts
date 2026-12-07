import deskFile from '../desks.json';
import type { Puzzle } from '../../shared/engine';

/** Section 5 of the brief. Leave false until step M7 is finished. */
const TRICKS_ENABLED = false;

/** Day 1 is Tuesday 8 December 2026 (UTC). */
const DAY_ONE_UTC = Date.UTC(2026, 11, 8);
const DAY_MS = 24 * 60 * 60 * 1000;

export type DeskKind = 'plain' | 'two-cups' | 'late-cup';

/** A desk as stored in desks.json, answer included. Server only. */
export type Desk = Puzzle & {
  id: string;
  kind: DeskKind;
  best: number;
  total: number;
  hist: number[];
  bestCount: number;
  bestLayout: number[];
};

/** What a player may see before a scored attempt: the puzzle, never the answer. */
export type PublicDesk = Puzzle & { id: string; kind: DeskKind };

const allDesks = deskFile.desks as Desk[];
const playable = TRICKS_ENABLED ? allDesks : allDesks.filter((d) => d.kind === 'plain');

export function dayNumber(now: number = Date.now()): number {
  return Math.max(1, Math.floor((now - DAY_ONE_UTC) / DAY_MS) + 1);
}

export function deskForDay(day: number): Desk {
  return playable[(day - 1) % playable.length]!;
}

export function toPublicDesk(d: Desk): PublicDesk {
  const pub: PublicDesk = { id: d.id, kind: d.kind, grid: d.grid, steps: d.steps, napkins: d.napkins };
  if (d.cup2Start !== undefined) pub.cup2Start = d.cup2Start;
  return pub;
}

/** Today's desk without its answer. */
export function todaysDesk(now: number = Date.now()): { day: number; desk: PublicDesk } {
  const day = dayNumber(now);
  return { day, desk: toPublicDesk(deskForDay(day)) };
}
