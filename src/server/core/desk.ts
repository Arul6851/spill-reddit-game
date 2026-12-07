import deskFile from '../desks.json' with { type: 'json' };
import type { Puzzle } from '../../shared/engine.ts';
import type { DeskKind, PublicDesk } from '../../shared/api.ts';

/** Section 5 of the brief. Two-cup and late-cup desks join the rotation when true. Leave false until M7 is done. */
export const TRICKS_ENABLED = false;

/** Day 1 is Tuesday 8 December 2026 (UTC). */
const DAY_ONE_UTC = Date.UTC(2026, 11, 8);
const DAY_MS = 24 * 60 * 60 * 1000;

const DAY_TITLES = [
  'Deadline day',
  'The 3 pm slump',
  'Budget review',
  'Inbox zero',
  'Late for a call',
  'Quiet Friday',
  'Sunday reset',
  'Monday stand-up',
  'Quarter end',
  'Out of office',
];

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

const allDesks = deskFile.desks as Desk[];
const playable = TRICKS_ENABLED ? allDesks : allDesks.filter((d) => d.kind === 'plain');

/** Day number for a moment in time. `offset` shifts it, for testing only. */
export function dayNumber(now: number = Date.now(), offset = 0): number {
  return Math.max(1, Math.floor((now - DAY_ONE_UTC) / DAY_MS) + 1 + offset);
}

export function dayTitle(day: number): string {
  return DAY_TITLES[(day - 1) % DAY_TITLES.length]!;
}

export function postTitle(day: number): string {
  return `Spill, day ${day}: ${dayTitle(day)}`;
}

export function deskForDay(day: number): Desk {
  return playable[(day - 1) % playable.length]!;
}

export function deskById(id: string): Desk | undefined {
  return allDesks.find((d) => d.id === id);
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
