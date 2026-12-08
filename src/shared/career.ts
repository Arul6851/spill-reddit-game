/**
 * The office ladder. Daily desks earn points, and points earn promotions.
 * Pure data and functions, shared by the server (flair, points) and the client (the ladder).
 */

/** The titles, lowest first, and the points each one takes. */
export const RANKS: { at: number; title: string }[] = [
  { at: 0, title: 'Unpaid intern' },
  { at: 3, title: 'Intern' },
  { at: 8, title: 'Junior napkin associate' },
  { at: 16, title: 'Napkin associate' },
  { at: 28, title: 'Senior napkin associate' },
  { at: 44, title: 'Spill response lead' },
  { at: 64, title: 'Head of dry surfaces' },
  { at: 90, title: 'Director of absorbency' },
  { at: 125, title: 'Vice president of laptops' },
  { at: 170, title: 'Chief napkin officer' },
];

/** One point for playing a daily desk at all. */
export const POINTS_FOR_PLAYING = 1;

/** Points for leaving a desk spotless on spill `n`: six on the first spill, one on the sixth. */
export const pointsForSpotless = (n: number): number => Math.max(0, 7 - n);

export type Career = {
  /** Place on the ladder, 0 for the lowest rung. */
  rung: number;
  title: string;
  /** Points this title started at. */
  from: number;
  /** The next title and the points it takes, or null at the top. */
  next: { at: number; title: string } | null;
};

export function careerOf(points: number): Career {
  let rung = 0;
  for (let i = 0; i < RANKS.length; i++) if (points >= RANKS[i]!.at) rung = i;
  const here = RANKS[rung]!;
  return { rung, title: here.title, from: here.at, next: RANKS[rung + 1] ?? null };
}
