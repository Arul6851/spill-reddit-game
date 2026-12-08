import type { Outcome, Puzzle } from './engine.ts';

export type DeskKind = 'plain' | 'two-cups' | 'late-cup';

/** The puzzle a player may see before a scored attempt. Never holds the answer. */
export type PublicDesk = Puzzle & { id: string; kind: DeskKind };

/** A daily post's three desks, in play order. Each is longer than the one before. */
export const LEVEL_NAMES = ['your desk', 'the big desk', 'the boardroom table'] as const;

export type Sign = {
  /** Days since the cat got the laptop. */
  daysSince: number;
};

export type PlayerRecord = {
  plays: number;
  laptopsSaved: number;
  perfects: number;
  streak: number;
  bestStreak: number;
  /** Average "better than" percent over every scored attempt. */
  avgBetterThan: number;
  /** Desks left spotless, on any spill. */
  spotless: number;
  /** Career points from daily desks: see shared/career.ts. */
  points: number;
};

export type TodayStats = {
  /** Scored attempts on this desk, the player's included. */
  players: number;
  /** 1 + the number of players with a higher score. */
  rank: number;
  /** Percent of the other players with a lower score. */
  beatPercent: number;
  /** Percent of players who saved the laptop. */
  laptopPercent: number;
};

/** A desk gives this many spills to find the layout that saves everything. */
export const MAX_SPILLS = 6;

/** The order of the four things in a row of result squares: laptop, phone, notebook, cookie. */
export const ITEM_ORDER = ['L', 'P', 'N', 'C'] as const;

/**
 * The hunt for the perfect save on one desk. The first spill is the scored one: it counts for the
 * sign, the streak and the ranks. The player may then spill again, up to MAX_SPILLS in all.
 */
export type Hunt = {
  /** Spills used so far, the first included. */
  spills: number;
  /** The number of the spill that saved everything, or null if none has yet. */
  solvedAt: number | null;
  /** True once the desk is solved or the spills are used up. Only then is the answer sent. */
  done: boolean;
  /** One entry per spill: the letters of what stayed dry, in ITEM_ORDER. */
  rows: string[];
  /** Milliseconds from the first spill to the one that saved everything. */
  ms: number | null;
  /** Players who have finished this desk's hunt, the player's place among them and the percent of the others beaten. Zero until done. */
  finished: number;
  rank: number;
  beatPercent: number;
};

/** Everything the result card needs. Only sent after a scored attempt. */
export type ResultPayload = {
  outcome: Outcome;
  napkins: number[];
  /** The napkins of the latest spill on this desk: once the hunt is over, the layout the finished card draws. */
  lastNapkins: number[];
  rarity: {
    /** Percent of all layouts this score beats. */
    betterThan: number;
    /** Number of layouts that save everything. */
    bestCount: number;
    /** Number of ways to place every napkin. */
    total: number;
  };
  today: TodayStats;
  hunt: Hunt;
  /** Career points the spill behind this payload earned. Zero when the result is only being loaded. */
  gained: number;
  /** heat[tile] = napkins placed on that tile by every player's first spill. Empty until the hunt is done. */
  heat: number[];
  /** One layout that saves everything. Empty until the hunt is done. */
  bestLayout: number[];
  hist: number[];
  sign: Sign;
  record: PlayerRecord;
  /** True once the player has shared this result under the pinned comment. */
  shared: boolean;
};

/** One desk of a post. A daily post has three, a player's desk post has one. */
export type LevelInit = {
  desk: PublicDesk;
  /** How every layout on this desk scores. It is not the answer: it feeds the rarity line of a practice round. */
  odds: { hist: number[]; total: number; bestCount: number };
  /** Players on this desk so far and how many saved the laptop. */
  players: number;
  laptopPercent: number;
  /** Present when the player already has a scored attempt on this desk. */
  result: ResultPayload | null;
};

export type InitResponse = {
  type: 'init';
  postId: string;
  /** A daily desk, or one a player made. */
  kind: 'daily' | 'community';
  /** Username of the player who made a community desk. */
  author: string | null;
  day: number;
  /** The day number now. A daily post with a smaller `day` is an old one. */
  today: number;
  /** For example "Deadline day". */
  dayTitle: string;
  /** The post's desks in play order. A desk opens once the one before it has a scored attempt. */
  levels: LevelInit[];
  loggedIn: boolean;
  username: string | null;
  /** True the first time this player opens any Spill post. */
  firstVisit: boolean;
  sign: Sign;
  record: PlayerRecord | null;
  /** Link to the desk this player made today, if any. */
  madeToday: string | null;
  /** Link to today's daily post, when this post is another one and today's exists. */
  todayPost: string | null;
};

/** `level` is the desk's place in `InitResponse.levels`. */
export type SubmitRequest = { napkins: number[]; level: number };

export type ShareRequest = { level: number };

export type SubmitResponse =
  | { type: 'result'; result: ResultPayload }
  | { type: 'error'; message: string };

export type ShareResponse = { type: 'shared' } | { type: 'error'; message: string };

export type ErrorResponse = { type: 'error'; message: string };

/** Other posts to play, newest first. `link` opens the post. */
export type MoreResponse = {
  type: 'more';
  /** Earlier daily posts, up to a week back. */
  days: { day: number; title: string; link: string; players: number }[];
  /** Desks made by players. */
  made: { author: string; day: number; link: string; players: number }[];
};

export type MakeDeskRequest = { grid: string };

export type MakeDeskResponse =
  | { type: 'made'; postId: string; url: string }
  | { type: 'error'; message: string; url?: string };
