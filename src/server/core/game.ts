import { betterThanPercent, isValidLayout, MAX_SCORE, simulate, TILES } from '../../shared/engine.ts';
import type {
  InitResponse,
  PlayerRecord,
  ResultPayload,
  Sign,
  TodayStats,
} from '../../shared/api.ts';
import { dayNumber, dayTitle, deskById, deskForDay, toPublicDesk } from './desk.ts';
import type { Desk } from './desk.ts';

/** The Redis calls Spill uses. The real `redis` from `@devvit/web/server` fits this. */
export type Store = {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<unknown>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
};

export type PostInfo = {
  deskId: string;
  day: number;
  kind: 'daily' | 'community';
  pinnedCommentId?: string;
};

type Attempt = {
  napkins: number[];
  score: number;
  laptopSaved: boolean;
  betterThan: number;
  time: number;
};

export const keys = {
  post: (postId: string) => `post:${postId}`,
  attempt: (deskId: string, userId: string) => `attempt:${deskId}:${userId}`,
  stats: (deskId: string) => `stats:${deskId}`,
  heat: (deskId: string) => `heat:${deskId}`,
  user: (userId: string) => `user:${userId}`,
  office: 'office',
  dailyPost: (day: number) => `daily:day:${day}`,
  current: 'daily:current',
  locks: 'locks',
  closed: 'closed',
};

const num = (v: string | undefined): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** The post's desk. Posts made before Spill stored anything get today's desk the first time they load. */
export async function getPost(store: Store, postId: string, today: number): Promise<PostInfo> {
  const h = await store.hGetAll(keys.post(postId));
  if (h && h.deskId) {
    const info: PostInfo = { deskId: h.deskId, day: num(h.day), kind: h.kind === 'community' ? 'community' : 'daily' };
    if (h.pinnedCommentId) info.pinnedCommentId = h.pinnedCommentId;
    return info;
  }
  const desk = deskForDay(today);
  await store.hSet(keys.post(postId), { deskId: desk.id, day: String(today), kind: 'daily' });
  return { deskId: desk.id, day: today, kind: 'daily' };
}

export function deskOf(post: PostInfo): Desk {
  return deskById(post.deskId) ?? deskForDay(post.day);
}

export async function readSign(store: Store): Promise<Sign> {
  const o = await store.hGetAll(keys.office);
  return { daysSince: num(o?.daysSince) };
}

function toRecord(u: Record<string, string> | undefined, today: number): PlayerRecord | null {
  if (!u || !u.plays) return null;
  const plays = num(u.plays);
  // A streak only counts while it is alive: the player scored yesterday's or today's daily desk.
  const alive = num(u.lastDay) >= today - 1;
  return {
    plays,
    laptopsSaved: num(u.laptopsSaved),
    perfects: num(u.perfects),
    streak: alive ? num(u.streak) : 0,
    bestStreak: num(u.bestStreak),
    avgBetterThan: plays ? Math.round(num(u.betterThanSum) / plays) : 0,
  };
}

export function todayStats(stats: Record<string, string> | undefined, score: number): TodayStats {
  const s = stats ?? {};
  const players = num(s.played);
  let higher = 0;
  let lower = 0;
  for (let i = 0; i <= MAX_SCORE; i++) {
    const n = num(s['s' + i]);
    if (i > score) higher += n;
    else if (i < score) lower += n;
  }
  return {
    players,
    rank: 1 + higher,
    beatPercent: players > 1 ? Math.round((100 * lower) / (players - 1)) : 0,
    laptopPercent: players ? Math.round((100 * num(s.laptopSaved)) / players) : 0,
  };
}

async function readAttempt(store: Store, deskId: string, userId: string): Promise<{ attempt: Attempt; shared: boolean } | null> {
  const h = await store.hGetAll(keys.attempt(deskId, userId));
  if (!h || !h.data) return null;
  return { attempt: JSON.parse(h.data) as Attempt, shared: h.shared === '1' };
}

async function buildResult(store: Store, desk: Desk, attempt: Attempt, shared: boolean, userId: string, today: number): Promise<ResultPayload> {
  const outcome = simulate(desk, attempt.napkins);
  const [stats, heatHash, sign, user] = await Promise.all([
    store.hGetAll(keys.stats(desk.id)),
    store.hGetAll(keys.heat(desk.id)),
    readSign(store),
    store.hGetAll(keys.user(userId)),
  ]);
  const heat: number[] = [];
  for (let t = 0; t < TILES; t++) heat.push(num(heatHash?.[String(t)]));
  return {
    outcome,
    napkins: attempt.napkins,
    rarity: { betterThan: attempt.betterThan, bestCount: desk.bestCount, total: desk.total },
    today: todayStats(stats, outcome.score),
    heat,
    bestLayout: desk.bestLayout,
    hist: desk.hist,
    sign,
    record: toRecord(user, today) ?? { plays: 0, laptopsSaved: 0, perfects: 0, streak: 0, bestStreak: 0, avgBetterThan: 0 },
    shared,
  };
}

export type LoadInput = {
  postId: string;
  userId: string | undefined;
  username: string | null;
  now: number;
  offset: number;
};

export async function loadInit(store: Store, input: LoadInput): Promise<InitResponse> {
  const today = dayNumber(input.now, input.offset);
  const post = await getPost(store, input.postId, today);
  const desk = deskOf(post);
  const [sign, stats, user, mine] = await Promise.all([
    readSign(store),
    store.hGetAll(keys.stats(desk.id)),
    input.userId ? store.hGetAll(keys.user(input.userId)) : Promise.resolve(undefined),
    input.userId ? readAttempt(store, desk.id, input.userId) : Promise.resolve(null),
  ]);
  const record = toRecord(user, today);
  const result = mine && input.userId ? await buildResult(store, desk, mine.attempt, mine.shared, input.userId, today) : null;
  const general = todayStats(stats, 0);
  return {
    type: 'init',
    postId: input.postId,
    day: post.day,
    dayTitle: dayTitle(post.day),
    desk: toPublicDesk(desk),
    players: general.players,
    laptopPercent: general.laptopPercent,
    loggedIn: Boolean(input.userId),
    username: input.username,
    firstVisit: !record,
    sign,
    record,
    result,
  };
}

export type SubmitInput = {
  postId: string;
  userId: string;
  napkins: unknown;
  now: number;
  offset: number;
};

export async function submitAttempt(store: Store, input: SubmitInput): Promise<ResultPayload | { error: string }> {
  const today = dayNumber(input.now, input.offset);
  const post = await getPost(store, input.postId, today);
  const desk = deskOf(post);
  if (!isValidLayout(desk, input.napkins)) return { error: 'That layout is not allowed.' };
  const napkins = input.napkins;

  const outcome = simulate(desk, napkins);
  const attempt: Attempt = {
    napkins,
    score: outcome.score,
    laptopSaved: outcome.laptopSaved,
    betterThan: betterThanPercent(desk.hist, desk.total, outcome.score),
    time: input.now,
  };
  const won = await store.hSetNX(keys.attempt(desk.id, input.userId), 'data', JSON.stringify(attempt));
  if (!won) {
    const mine = await readAttempt(store, desk.id, input.userId);
    if (mine) return buildResult(store, desk, mine.attempt, mine.shared, input.userId, today);
  }

  const perfect = outcome.score === outcome.maxScore;
  const statsKey = keys.stats(desk.id);
  const writes: Promise<unknown>[] = [
    store.hIncrBy(statsKey, 'played', 1),
    store.hIncrBy(statsKey, 's' + outcome.score, 1),
  ];
  if (outcome.laptopSaved) writes.push(store.hIncrBy(statsKey, 'laptopSaved', 1));
  if (perfect) writes.push(store.hIncrBy(statsKey, 'perfect', 1));
  for (const t of napkins) writes.push(store.hIncrBy(keys.heat(desk.id), String(t), 1));
  writes.push(updateRecord(store, input.userId, attempt, perfect, post.kind === 'daily' && post.day === today ? today : null));
  await Promise.all(writes);

  return buildResult(store, desk, attempt, false, input.userId, today);
}

async function updateRecord(store: Store, userId: string, a: Attempt, perfect: boolean, dailyDay: number | null): Promise<void> {
  const u = (await store.hGetAll(keys.user(userId))) ?? {};
  const next: Record<string, string> = {
    plays: String(num(u.plays) + 1),
    laptopsSaved: String(num(u.laptopsSaved) + (a.laptopSaved ? 1 : 0)),
    perfects: String(num(u.perfects) + (perfect ? 1 : 0)),
    betterThanSum: String(num(u.betterThanSum) + a.betterThan),
  };
  if (dailyDay !== null) {
    const lastDay = num(u.lastDay);
    const streak = lastDay === dailyDay - 1 ? num(u.streak) + 1 : lastDay === dailyDay ? num(u.streak) : 1;
    next.streak = String(streak);
    next.bestStreak = String(Math.max(streak, num(u.bestStreak)));
    next.lastDay = String(dailyDay);
  }
  await store.hSet(keys.user(userId), next);
}

/** The share line. It never says where the napkins went. */
export function shareText(day: number, r: ResultPayload): string {
  const laptop = r.outcome.laptopSaved ? 'Laptop survived.' : 'The cat got the laptop.';
  return `Day ${day}: saved ${r.outcome.score} of ${r.outcome.maxScore}, better than ${r.rarity.betterThan}% of layouts. ${laptop}`;
}

/** Records that the player shared this result, after the reply was posted. */
export async function markShared(store: Store, deskId: string, userId: string): Promise<void> {
  await store.hSet(keys.attempt(deskId, userId), { shared: '1' });
}
