import { betterThanPercent, checkPlayerDesk, isValidLayout, MAX_SCORE, simulate } from '../../shared/engine.ts';
import { LEVEL_NAMES } from '../../shared/api.ts';
import type {
  InitResponse,
  LevelInit,
  MoreResponse,
  PlayerRecord,
  ResultPayload,
  Sign,
  TodayStats,
} from '../../shared/api.ts';
import { dayNumber, dayTitle, deskById, deskForDay, longDesksForDay, toPublicDesk } from './desk.ts';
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
  /** Who made a community desk. */
  author?: string;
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
  /** A player-made desk, answer included. */
  communityDesk: (id: string) => `cdesk:${id}`,
  /** Day number to the post id of the desk a player made that day. */
  made: (userId: string) => `made:${userId}`,
  /** Every player-made desk: post id to its author, day and desk id, for the list of desks to play. */
  communityList: 'cdesks',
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
    if (h.author) info.author = h.author;
    if (h.pinnedCommentId) info.pinnedCommentId = h.pinnedCommentId;
    return info;
  }
  const desk = deskForDay(today);
  await store.hSet(keys.post(postId), { deskId: desk.id, day: String(today), kind: 'daily' });
  return { deskId: desk.id, day: today, kind: 'daily' };
}

/** The desk a post owns: one of the 36 daily desks, or a player-made one kept in Redis. */
export async function loadDesk(store: Store, post: PostInfo): Promise<Desk> {
  if (post.kind === 'community') {
    const raw = await store.get(keys.communityDesk(post.deskId));
    if (raw) return JSON.parse(raw) as Desk;
  }
  return deskById(post.deskId) ?? deskForDay(post.day);
}

/**
 * Every desk a post holds, in play order. A daily post has its own 7 by 7 desk, then the big desk
 * and the boardroom table for the same day. A player's desk post has that one desk.
 */
export async function postDesks(store: Store, post: PostInfo): Promise<Desk[]> {
  const first = await loadDesk(store, post);
  return post.kind === 'community' ? [first] : [first, ...longDesksForDay(post.day)];
}

/** How a post names itself: "Day 12" or "u/name's desk". */
export function postLabel(post: PostInfo): string {
  return post.kind === 'community' ? `u/${post.author ?? 'someone'}'s desk` : `Day ${post.day}`;
}

/** The text of the comment the app pins under a post for shared results. */
export function resultsCommentText(post: PostInfo): string {
  return post.kind === 'community' ? `Results for ${postLabel(post)}. Share yours below.` : `Results for day ${post.day}. Share yours below.`;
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

/** What a caller has already read, so a post with three desks does not read it three times. */
type Known = { stats?: Record<string, string>; sign?: Sign; user?: Record<string, string> | undefined };

async function buildResult(store: Store, desk: Desk, attempt: Attempt, shared: boolean, userId: string, today: number, known: Known = {}): Promise<ResultPayload> {
  const outcome = simulate(desk, attempt.napkins);
  const [stats, heatHash, sign, user] = await Promise.all([
    known.stats ?? store.hGetAll(keys.stats(desk.id)),
    store.hGetAll(keys.heat(desk.id)),
    known.sign ?? readSign(store),
    known.user ?? store.hGetAll(keys.user(userId)),
  ]);
  const heat: number[] = [];
  for (let t = 0; t < desk.grid.length; t++) heat.push(num(heatHash?.[String(t)]));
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
  const desks = await postDesks(store, post);
  const userId = input.userId;
  const [sign, user, made, todayPost, perDesk] = await Promise.all([
    readSign(store),
    userId ? store.hGetAll(keys.user(userId)) : Promise.resolve(undefined),
    userId ? store.hGet(keys.made(userId), String(today)) : Promise.resolve(undefined),
    store.get(keys.dailyPost(today)),
    Promise.all(
      desks.map(async (desk) => {
        const [stats, mine] = await Promise.all([store.hGetAll(keys.stats(desk.id)), userId ? readAttempt(store, desk.id, userId) : Promise.resolve(null)]);
        return { desk, stats, mine };
      })
    ),
  ]);
  // Player desks made before the list existed join it the first time someone opens them.
  if (post.kind === 'community') await store.hSetNX(keys.communityList, input.postId, listEntry(post.author ?? 'someone', post.day, post.deskId));
  const record = toRecord(user, today);
  const levels: LevelInit[] = await Promise.all(
    perDesk.map(async ({ desk, stats, mine }) => {
      const general = todayStats(stats, 0);
      return {
        desk: toPublicDesk(desk),
        odds: { hist: desk.hist, total: desk.total, bestCount: desk.bestCount },
        players: general.players,
        laptopPercent: general.laptopPercent,
        result: mine && userId ? await buildResult(store, desk, mine.attempt, mine.shared, userId, today, { stats, sign, user }) : null,
      };
    })
  );
  return {
    type: 'init',
    postId: input.postId,
    kind: post.kind,
    author: post.kind === 'community' ? (post.author ?? null) : null,
    day: post.day,
    today,
    dayTitle: dayTitle(post.day),
    levels,
    loggedIn: Boolean(input.userId),
    username: input.username,
    firstVisit: !record,
    sign,
    record,
    madeToday: made && made.startsWith('t3_') ? made : null,
    todayPost: todayPost && todayPost !== input.postId ? todayPost : null,
  };
}

export type SubmitInput = {
  postId: string;
  userId: string;
  napkins: unknown;
  /** Which of the post's desks, counted from 0. Left out means the first. */
  level?: unknown;
  now: number;
  offset: number;
};

export async function submitAttempt(store: Store, input: SubmitInput): Promise<ResultPayload | { error: string }> {
  const today = dayNumber(input.now, input.offset);
  const post = await getPost(store, input.postId, today);
  const desks = await postDesks(store, post);
  const level = input.level === undefined ? 0 : input.level;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level >= desks.length) return { error: 'That desk is not in this post.' };
  const desk = desks[level]!;
  if (!isValidLayout(desk, input.napkins)) return { error: 'That layout is not allowed.' };
  // Desks open in order: a longer desk needs a scored attempt on the one before it.
  if (level > 0 && !(await readAttempt(store, desks[level - 1]!.id, input.userId))) return { error: 'Finish the desk before this one first.' };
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
  // Only today's 7 by 7 daily desk moves the streak. The longer desks and player desks count as plays.
  writes.push(updateRecord(store, input.userId, attempt, perfect, post.kind === 'daily' && post.day === today && level === 0 ? today : null));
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

const listEntry = (author: string, day: number, deskId: string) => JSON.stringify({ a: author, d: day, id: deskId });

/** How many earlier days and player desks the list shows. */
const MORE_DAYS = 7;
const MORE_MADE = 8;

/**
 * Other posts to play from this one: the daily posts of the last week and the newest desks made
 * by players, each with how many have played its first desk. `link` holds a post id here; the
 * route turns it into a URL.
 */
export async function loadMore(store: Store, input: { postId: string; now: number; offset: number }): Promise<MoreResponse> {
  const today = dayNumber(input.now, input.offset);
  const played = async (deskId: string) => num((await store.hGetAll(keys.stats(deskId)))?.played);
  const dayNumbers: number[] = [];
  for (let d = today; d >= Math.max(1, today - MORE_DAYS); d--) dayNumbers.push(d);
  const [days, listed] = await Promise.all([
    Promise.all(
      dayNumbers.map(async (d) => {
        const postId = await store.get(keys.dailyPost(d));
        if (!postId || postId === input.postId) return null;
        const deskId = (await store.hGet(keys.post(postId), 'deskId')) ?? deskForDay(d).id;
        return { day: d, title: dayTitle(d), link: postId, players: await played(deskId) };
      })
    ),
    store.hGetAll(keys.communityList),
  ]);
  const newest = Object.entries(listed ?? {})
    .flatMap(([postId, raw]) => {
      if (postId === input.postId) return [];
      try {
        const v = JSON.parse(raw) as { a?: unknown; d?: unknown; id?: unknown };
        return typeof v.a === 'string' && typeof v.d === 'number' && typeof v.id === 'string' ? [{ postId, author: v.a, day: v.d, deskId: v.id }] : [];
      } catch {
        return [];
      }
    })
    .sort((x, y) => y.day - x.day || (x.postId < y.postId ? 1 : -1))
    .slice(0, MORE_MADE);
  const made = await Promise.all(newest.map(async (m) => ({ author: m.author, day: m.day, link: m.postId, players: await played(m.deskId) })));
  return { type: 'more', days: days.filter((d) => d !== null), made };
}

/**
 * The share line for one desk of a post. It never says where the napkins went.
 * `results` holds the player's result on every desk of the post, null where there is none yet.
 * With more than one desk done it ends with the day total.
 */
export function shareText(post: PostInfo, level: number, results: (ResultPayload | null)[]): string {
  const r = results[level];
  if (!r) return '';
  const laptop = r.outcome.laptopSaved ? 'Laptop survived.' : 'The cat got the laptop.';
  const where = level > 0 ? `${postLabel(post)}, ${LEVEL_NAMES[level] ?? 'another desk'}` : postLabel(post);
  const done = results.filter((x): x is ResultPayload => x !== null);
  const sum = (f: (x: ResultPayload) => number) => done.reduce((n, x) => n + f(x), 0);
  const total = done.length > 1 ? ` Day total: ${sum((x) => x.outcome.score)} of ${sum((x) => x.outcome.maxScore)}.` : '';
  return `${where}: saved ${r.outcome.score} of ${r.outcome.maxScore}, better than ${r.rarity.betterThan}% of layouts. ${laptop}${total}`;
}

/** Records that the player shared this result, after the reply was posted. */
export async function markShared(store: Store, deskId: string, userId: string): Promise<void> {
  await store.hSet(keys.attempt(deskId, userId), { shared: '1' });
}

export type MakeDeskInput = {
  userId: string;
  username: string;
  grid: unknown;
  now: number;
  offset: number;
};

/** How long a half-made desk blocks the same player from trying again. */
const MAKE_LOCK_MS = 2 * 60 * 1000;

/**
 * A player's own desk: checked and solved on the server, one per player per day,
 * posted as "Spill: u/name's desk" with its own pinned results comment.
 */
export async function makeCommunityDesk(
  store: Store,
  api: { createPost(title: string): Promise<string>; comment(parentId: string, text: string, pin?: boolean): Promise<string> },
  input: MakeDeskInput
): Promise<{ postId: string } | { error: string; postId?: string }> {
  const check = checkPlayerDesk(input.grid);
  if (!check.ok) return { error: check.reason };
  const today = dayNumber(input.now, input.offset);
  const madeKey = keys.made(input.userId);
  const field = String(today);
  if (!(await store.hSetNX(madeKey, field, `pending:${input.now}`))) {
    const was = (await store.hGet(madeKey, field)) ?? '';
    if (was.startsWith('t3_')) return { error: 'You already made a desk today. Make another tomorrow.', postId: was };
    const since = Number(was.split(':')[1] ?? 0);
    if (was.startsWith('pending:') && input.now - since < MAKE_LOCK_MS) return { error: 'Your desk is still being posted.' };
    await store.hSet(madeKey, { [field]: `pending:${input.now}` });
  }
  const id = `c${today}-${input.userId.replace(/^t2_/, '')}`;
  const { puzzle, solution } = check;
  const desk: Desk = {
    ...puzzle,
    id,
    kind: 'plain',
    best: solution.best,
    total: solution.total,
    hist: solution.hist,
    bestCount: solution.bestCount,
    bestLayout: solution.bestLayouts[0] ?? [],
  };
  await store.set(keys.communityDesk(id), JSON.stringify(desk));
  let postId: string;
  try {
    postId = await api.createPost(`Spill: u/${input.username}'s desk`);
  } catch (error) {
    await store.hSet(madeKey, { [field]: 'failed' });
    throw error;
  }
  const post: PostInfo = { deskId: id, day: today, kind: 'community', author: input.username };
  await store.hSet(keys.post(postId), { deskId: id, day: field, kind: 'community', author: input.username });
  await store.hSet(madeKey, { [field]: postId });
  await store.hSet(keys.communityList, { [postId]: listEntry(input.username, today, id) });
  try {
    const commentId = await api.comment(postId, resultsCommentText(post), true);
    await store.hSet(keys.post(postId), { pinnedCommentId: commentId });
  } catch (error) {
    // The share button pins it later if this failed.
    console.error('[spill] could not pin the results comment on a player desk', error);
  }
  return { postId };
}
