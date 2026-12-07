// UI copy from section 6 of the brief, plus the small helpers that fill it in.
import type { Outcome } from '../shared/engine';
import type { TodayStats } from '../shared/api';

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

export const HINT = "Tap tiles to drop napkins. Coffee can't cross napkins or books.";
export const PITCH = 'The cat knocked the cup over. You have four napkins.';
export const signLine = (n: number) => `Days since the cat got the laptop: ${n}`;
