// UI copy from section 6 of the brief, plus the small helpers that fill it in.
import type { Outcome } from '../shared/engine';
import { LEVEL_NAMES } from '../shared/api';
import type { Hunt, TodayStats } from '../shared/api';

const NAMES: Record<string, string> = { L: 'laptop', P: 'phone', N: 'notebook', C: 'cookie' };
const ORDER = ['L', 'P', 'N', 'C'];

function list(chs: string[]): string {
  const names = [...chs].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map((c) => `the ${NAMES[c] ?? 'item'}`);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function headline(o: Outcome): string {
  if (o.lost.length === 0) return 'Spotless. The cat is furious.';
  if (o.saved.length === 0) return 'Total loss. The cat is very pleased.';
  if (o.laptopSaved) {
    const lost = o.lost.filter((c) => c !== 'L');
    return `Laptop saved. ${cap(list(lost))} didn't make it.`;
  }
  return `The cat got the laptop. You saved ${list(o.saved)}.`;
}

export const fmt = (n: number) => n.toLocaleString('en-US');

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const word = (n: number) => WORDS[n] ?? String(n);

export function rarityLine(score: number, max: number, betterThan: number, total: number, bestCount: number, napkins: number): string {
  if (score === max) return bestCount === 1 ? 'The only layout that saves everything.' : `One of only ${fmt(bestCount)} layouts that save everything.`;
  return `That beats ${betterThan}% of all ${fmt(total)} ways to place ${word(napkins)} napkins.`;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]!);
}

/** `today` is false on a player's desk or an old daily desk, where "today" would be wrong. */
export function playersLine(t: TodayStats, today: boolean): string {
  const when = today ? ' today' : '';
  if (t.players <= 1) return 'First to play this desk';
  if (t.players < 10) return `${ordinal(t.rank)} of ${t.players} players${when}`;
  return `Better than ${t.beatPercent}% of ${fmt(t.players)} players${when}`;
}

/** "Day 12: Deadline day" or "u/name's desk". */
export function deskTitle(d: { kind: 'daily' | 'community'; author: string | null; day: number; dayTitle: string }): string {
  return d.kind === 'community' ? `u/${d.author ?? 'someone'}'s desk` : `Day ${d.day}: ${d.dayTitle}`;
}

/** The header over one desk of a daily post: the first keeps the day's title, the longer ones are named. */
export function levelTitle(d: { kind: 'daily' | 'community'; author: string | null; day: number; dayTitle: string }, level: number): string {
  return level > 0 && d.kind === 'daily' ? `Day ${d.day}: ${LEVEL_NAMES[level] ?? 'another desk'}` : deskTitle(d);
}

/** The three desks as tabs. */
export const TAB_NAMES = ['Your desk', 'Big desk', 'Boardroom'];

/** The headline once a desk's hunt for the perfect save is over. */
export function huntHeadline(h: Hunt): string {
  if (h.solvedAt === 1) return 'Spotless on the first spill. The cat is furious.';
  if (h.solvedAt) return `Spotless in ${word(h.solvedAt)} spills. The cat is furious.`;
  return `${cap(word(h.spills))} spills, and the cat still won.`;
}

/** "2 min 5 s": the time between the first spill and the one that saved everything. */
export function took(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** Where a finished hunt stands among the players who have finished the same desk. Fewer spills is better. */
export function huntLine(h: Hunt, today: boolean): string {
  const when = today ? ' today' : '';
  if (h.finished <= 1) return 'First to finish this desk';
  if (h.finished < 10) return `${ordinal(h.rank)} of ${h.finished} players${when}`;
  return `Fewer spills than ${h.beatPercent}% of ${fmt(h.finished)} players${when}`;
}

/** "Spotless on two of three desks, in 9 spills." Null until a second desk is finished. */
export function dayLine(results: ({ hunt: Hunt } | null)[]): string | null {
  const done = results.flatMap((r) => (r && r.hunt.done ? [r.hunt] : []));
  if (done.length < 2) return null;
  const solved = done.filter((h) => h.solvedAt).length;
  const spills = done.reduce((n, h) => n + h.spills, 0);
  if (done.length < results.length) return `So far: spotless on ${word(solved)} of ${word(done.length)} desks, in ${spills} spills.`;
  if (solved === done.length) return `A spotless day: all ${word(solved)} desks, in ${spills} spills.`;
  return `The day: spotless on ${word(solved)} of ${word(done.length)} desks, in ${spills} spills.`;
}

export const HINT = "Tap tiles to drop napkins. Coffee can't cross napkins or books. Save everything in six spills or fewer.";
export const PITCH = 'The cat knocked the cup over. You have four napkins.';
export const signLine = (n: number) => `Days since the cat got the laptop: ${n}`;
