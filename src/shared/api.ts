import type { Outcome, Puzzle } from './engine.ts';

export type DeskKind = 'plain' | 'two-cups' | 'late-cup';

/** The puzzle a player may see before a scored attempt. Never holds the answer. */
export type PublicDesk = Puzzle & { id: string; kind: DeskKind };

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

/** Everything the result card needs. Only sent after a scored attempt. */
export type ResultPayload = {
  outcome: Outcome;
  napkins: number[];
  rarity: {
    /** Percent of all layouts this score beats. */
    betterThan: number;
    /** Number of layouts that save everything. */
    bestCount: number;
    /** Number of ways to place every napkin. */
    total: number;
  };
  today: TodayStats;
  /** heat[tile] = napkins placed on that tile by every player. */
  heat: number[];
  /** One layout that saves everything. */
  bestLayout: number[];
  hist: number[];
  sign: Sign;
  record: PlayerRecord;
  /** True once the player has shared this result under the pinned comment. */
  shared: boolean;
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
  desk: PublicDesk;
  /** Players on this desk so far and how many saved the laptop, for the feed card. */
  players: number;
  laptopPercent: number;
  loggedIn: boolean;
  username: string | null;
  /** True the first time this player opens any Spill post. */
  firstVisit: boolean;
  sign: Sign;
  record: PlayerRecord | null;
  /** Present when the player already has a scored attempt on this desk. */
  result: ResultPayload | null;
  /** Link to the desk this player made today, if any. */
  madeToday: string | null;
  /** Link to today's daily post, when this post is another one and today's exists. */
  todayPost: string | null;
};

export type SubmitRequest = { napkins: number[] };

export type SubmitResponse =
  | { type: 'result'; result: ResultPayload }
  | { type: 'error'; message: string };

export type ShareResponse = { type: 'shared' } | { type: 'error'; message: string };

export type ErrorResponse = { type: 'error'; message: string };

export type MakeDeskRequest = { grid: string };

export type MakeDeskResponse =
  | { type: 'made'; postId: string; url: string }
  | { type: 'error'; message: string; url?: string };
