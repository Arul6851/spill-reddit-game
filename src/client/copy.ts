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

/** The headline in a few words, for the cards: the desk itself shows what got wet. */
export function shortHeadline(o: Outcome): string {
  if (o.lost.length === 0) return 'Spotless.';
  if (o.saved.length === 0) return 'Total loss.';
  return o.laptopSaved ? 'Laptop saved.' : 'The cat got the laptop.';
}

export const fmt = (n: number) => n.toLocaleString('en-US');

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const word = (n: number) => WORDS[n] ?? String(n);


/** How rare a score is, in a few words. */
export function rarityShort(score: number, max: number, betterThan: number, bestCount: number): string {
  if (score === max) return bestCount === 1 ? 'The only perfect layout' : `1 of ${fmt(bestCount)} perfect layouts`;
  return `Beat ${betterThan}% of layouts`;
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

/** A desk's name, the same on the home screen and over the desk: "Your desk", "The big desk", "u/name's desk". The home screen gives the day. */
export function deskName(d: { kind: 'daily' | 'community'; author: string | null }, level: number): string {
  return d.kind === 'community' ? `u/${d.author ?? 'someone'}'s desk` : cap(LEVEL_NAMES[level] ?? 'another desk');
}

/** The headline once a desk's hunt for the perfect save is over. */
export function huntHeadline(h: Hunt): string {
  if (h.solvedAt === 1) return 'Spotless on the first spill. The cat is furious.';
  if (h.solvedAt) return `Spotless in ${word(h.solvedAt)} spills. The cat is furious.`;
  return `${cap(word(h.spills))} spills, and the cat wins.`;
}

/** "Took 2 min 5 s": the time between the first spill and the one that saved everything. */
export function took(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `Took ${s} s` : `Took ${Math.floor(s / 60)} min ${s % 60} s`;
}

/**
 * Where a finished hunt stands among the players who have finished the same desk. Fewer spills is better.
 * `today` is false on a player's desk or an old daily desk, where "today" would be wrong.
 */
export function huntLine(h: Hunt, today: boolean): string {
  if (h.finished <= 1) return 'First to finish';
  return `${ordinal(h.rank)} of ${fmt(h.finished)} ${today ? 'today' : 'players'}`;
}

/** A spotless desk: how many layouts save everything. */
export const perfectSaves = (bestCount: number): string => (bestCount === 1 ? 'The only perfect save' : `1 of ${fmt(bestCount)} perfect saves`);

/** A desk the cat won: the most any one spill saved. */
export const bestSpill = (score: number, max: number): string => `Best spill saved ${score} of ${max}`;

/** "So far: 2 of 3 spotless". Null until a second desk is finished. */
export function dayLine(results: ({ hunt: Hunt } | null)[]): string | null {
  const done = results.flatMap((r) => (r && r.hunt.done ? [r.hunt] : []));
  if (done.length < 2) return null;
  const solved = done.filter((h) => h.solvedAt).length;
  const spills = done.reduce((n, h) => n + h.spills, 0);
  if (solved === results.length) return `A spotless day, in ${spills} spills`;
  return `${done.length < results.length ? 'So far' : 'The day'}: ${solved} of ${results.length} spotless`;
}

export const HINT = "Tap tiles to drop napkins. Coffee can't cross napkins or books. Save everything in six spills or fewer.";
export const PITCH = 'The cat knocked the cup over. You have four napkins.';
/** The pitch's four napkins are the 7 by 7 desk's. The bigger desks say their own count where they come up. */
export const nextDesk = (name: string, napkins: number | undefined) => (napkins ? `Next: ${name}, with ${word(napkins)} napkins.` : `Next: ${name}.`);
export const napkinsHere = (napkins: number) => `${word(napkins).replace(/^./, (c) => c.toUpperCase())} napkins on this desk.`;
export const signLine = (n: number) => `Days since the cat got the laptop: ${n}`;

/** Time left until the next daily desk at 00:05 UTC, as "5 h" or "40 min". */
export function untilNext(now = Date.now()): string {
  const d = new Date(now);
  let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 5);
  if (next <= now) next += 24 * 3600 * 1000;
  const mins = Math.ceil((next - now) / 60000);
  return mins >= 60 ? `${Math.round(mins / 60)} h` : `${mins} min`;
}
