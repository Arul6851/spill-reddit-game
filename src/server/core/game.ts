import { betterThanPercent, checkPlayerDesk, isValidLayout, MAX_SCORE, simulate } from '../../shared/engine.ts';
import { ITEM_ORDER, LEVEL_NAMES, MAX_SPILLS } from '../../shared/api.ts';
import { POINTS_FOR_PLAYING, pointsForSpotless } from '../../shared/career.ts';
import type {
  Hunt,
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
  zAdd(key: string, ...members: { member: string; score: number }[]): Promise<number>;
  /** The member's place in the set, lowest score first, counted from 0. Undefined if it is not there. */
  zRank(key: string, member: string): Promise<number | undefined>;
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
  /** How the hunts on a desk ended: s1 to s6 for the spill that solved it, x for never. */
  hunt: (deskId: string) => `hunt:${deskId}`,
  /** Players who left a desk spotless on spill `spills` (2 to 6), scored by the milliseconds since their first spill. */
  huntTime: (deskId: string, spills: number) => `hunttime:${deskId}:${spills}`,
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
    spotless: num(u.spotless),
    points: num(u.points),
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

/** A player's attempt on a desk: the first spill, and the hash that also holds the hunt's later spills. */
type Mine = { attempt: Attempt; shared: boolean; raw: Record<string, string> };

async function readAttempt(store: Store, deskId: string, userId: string): Promise<Mine | null> {
  const h = await store.hGetAll(keys.attempt(deskId, userId));
  if (!h || !h.data) return null;
  return { attempt: JSON.parse(h.data) as Attempt, shared: h.shared === '1', raw: h };
}

/** The letters of what a spill saved, in the order of the result squares. */
const rowOf = (saved: string[]): string => ITEM_ORDER.filter((ch) => saved.includes(ch)).join('');

/**
 * Where a player's hunt stands. An attempt from before the hunt existed has no spill count:
 * it is one spill, solved if that spill saved everything.
 */
function huntState(mine: Mine, firstRow: string, firstPerfect: boolean): Pick<Hunt, 'spills' | 'solvedAt' | 'done' | 'rows' | 'ms'> {
  const spills = Math.max(1, num(mine.raw.spills));
  let rows: string[] = [];
  try {
    const parsed: unknown = mine.raw.rows ? JSON.parse(mine.raw.rows) : [];
    if (Array.isArray(parsed)) rows = parsed.filter((r): r is string => typeof r === 'string');
  } catch {
    rows = [];
  }
  if (rows.length === 0) rows = [firstRow];
  const solvedAt = mine.raw.solvedAt ? num(mine.raw.solvedAt) : firstPerfect ? 1 : null;
  return { spills, solvedAt, done: solvedAt !== null || spills >= MAX_SPILLS, rows, ms: solvedAt === null ? null : num(mine.raw.ms) };
}

/**
 * The napkins of the player's latest spill on a desk. Attempts from before it was kept, and
 * anything that does not read back as a valid layout, give the first spill's.
 */
function lastLayout(desk: Desk, mine: Mine): number[] {
  try {
    const parsed: unknown = mine.raw.last ? JSON.parse(mine.raw.last) : null;
    if (parsed !== null && isValidLayout(desk, parsed)) return parsed;
  } catch {
    // fall through to the first spill
  }
  return mine.attempt.napkins;
}

/**
 * A finished hunt's place among all finished hunts on the desk: fewer spills is better, then less time
 * from the first spill to the one that left it spotless. Spotless on the first spill ties for first,
 * and hunts the cat won tie for last. `faster` is how many players were spotless on the same spill sooner.
 */
function huntRank(stats: Record<string, string> | undefined, solvedAt: number | null, faster: number): Pick<Hunt, 'finished' | 'rank' | 'beatPercent'> {
  const s = stats ?? {};
  const mine = solvedAt ?? MAX_SPILLS + 1;
  const timed = solvedAt !== null && solvedAt > 1;
  let finished = 0;
  let better = 0;
  let worse = 0;
  for (let n = 1; n <= MAX_SPILLS + 1; n++) {
    const count = num(n > MAX_SPILLS ? s.x : s['s' + n]);
    finished += count;
    if (n < mine) better += count;
    else if (n > mine) worse += count;
    else if (timed) {
      better += faster;
      worse += Math.max(0, count - 1 - faster);
    }
  }
  return { finished, rank: 1 + better, beatPercent: finished > 1 ? Math.round((100 * worse) / (finished - 1)) : 0 };
}

/**
 * How many players left the desk spotless on the same spill as this player, and sooner. Hunts finished
 * before times were ranked are added to the order here, the next time their player opens the post.
 */
async function fasterOnSameSpill(store: Store, deskId: string, userId: string, solvedAt: number | null, ms: number | null): Promise<number> {
  if (solvedAt === null || solvedAt < 2) return 0;
  const key = keys.huntTime(deskId, solvedAt);
  let place = await store.zRank(key, userId);
  if (place === undefined) {
    await store.zAdd(key, { member: userId, score: ms ?? 0 });
    place = await store.zRank(key, userId);
  }
  return place ?? 0;
}

/** What a caller has already read, so a post with three desks does not read it three times. */
type Known = { stats?: Record<string, string>; sign?: Sign; user?: Record<string, string> | undefined };

async function buildResult(store: Store, desk: Desk, mine: Mine, userId: string, today: number, known: Known = {}, gained = 0): Promise<ResultPayload> {
  const { attempt, shared } = mine;
  const outcome = simulate(desk, attempt.napkins);
  const state = huntState(mine, rowOf(outcome.saved), outcome.score === outcome.maxScore);
  // Where everyone put napkins and the perfect save are hints, so they wait until the hunt is over.
  const [stats, heatHash, sign, user, huntStats] = await Promise.all([
    known.stats ?? store.hGetAll(keys.stats(desk.id)),
    state.done ? store.hGetAll(keys.heat(desk.id)) : Promise.resolve(undefined),
    known.sign ?? readSign(store),
    known.user ?? store.hGetAll(keys.user(userId)),
    state.done ? store.hGetAll(keys.hunt(desk.id)) : Promise.resolve(undefined),
  ]);
  const heat: number[] = [];
  if (state.done) for (let t = 0; t < desk.grid.length; t++) heat.push(num(heatHash?.[String(t)]));
  const place = state.done
    ? huntRank(huntStats, state.solvedAt, await fasterOnSameSpill(store, desk.id, userId, state.solvedAt, state.ms))
    : { finished: 0, rank: 0, beatPercent: 0 };
  return {
    outcome,
    napkins: attempt.napkins,
    lastNapkins: lastLayout(desk, mine),
    rarity: { betterThan: attempt.betterThan, bestCount: desk.bestCount, total: desk.total },
    today: todayStats(stats, outcome.score),
    hunt: { ...state, ...place },
    gained,
    heat,
    bestLayout: state.done ? desk.bestLayout : [],
    hist: desk.hist,
    sign,
    record: toRecord(user, today) ?? { plays: 0, laptopsSaved: 0, perfects: 0, streak: 0, bestStreak: 0, avgBetterThan: 0, spotless: 0, points: 0 },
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
        result: mine && userId ? await buildResult(store, desk, mine, userId, today, { stats, sign, user }) : null,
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
  const attemptKey = keys.attempt(desk.id, input.userId);
  const perfect = outcome.score === outcome.maxScore;
  // Career points come from daily desks only, so a player cannot farm them on desks made to be easy.
  const daily = post.kind === 'daily';
  const userKey = keys.user(input.userId);
  const won = await store.hSetNX(attemptKey, 'data', JSON.stringify(attempt));
  if (!won) {
    // Not the first spill: it is one more try at the perfect save. Only the hunt changes.
    const mine = await readAttempt(store, desk.id, input.userId);
    if (mine) {
      const first = simulate(desk, mine.attempt.napkins);
      const state = huntState(mine, rowOf(first.saved), first.score === first.maxScore);
      if (state.done) return buildResult(store, desk, mine, input.userId, today);
      await store.hSetNX(attemptKey, 'spills', '1');
      const spills = await store.hIncrBy(attemptKey, 'spills', 1);
      // Two requests at once can both pass the check above. The count settles which is one too many.
      if (spills <= MAX_SPILLS) {
        const update: Record<string, string> = { rows: JSON.stringify([...state.rows, rowOf(outcome.saved)]), last: JSON.stringify(napkins) };
        const ms = Math.max(0, input.now - mine.attempt.time);
        if (perfect) {
          update.solvedAt = String(spills);
          update.ms = String(ms);
        }
        await store.hSet(attemptKey, update);
        let gained = 0;
        if (perfect) {
          gained = daily ? pointsForSpotless(spills) : 0;
          await Promise.all([
            store.hIncrBy(keys.hunt(desk.id), 's' + spills, 1),
            store.zAdd(keys.huntTime(desk.id, spills), { member: input.userId, score: ms }),
            store.hIncrBy(userKey, 'spotless', 1),
            gained > 0 ? store.hIncrBy(userKey, 'points', gained) : Promise.resolve(0),
          ]);
        } else if (spills === MAX_SPILLS) await store.hIncrBy(keys.hunt(desk.id), 'x', 1);
        const after = await readAttempt(store, desk.id, input.userId);
        return buildResult(store, desk, after ?? mine, input.userId, today, {}, gained);
      }
      const after = await readAttempt(store, desk.id, input.userId);
      return buildResult(store, desk, after ?? mine, input.userId, today);
    }
  }

  // The first spill: the scored one.
  const firstSpill: Record<string, string> = { spills: '1', rows: JSON.stringify([rowOf(outcome.saved)]) };
  if (perfect) {
    firstSpill.solvedAt = '1';
    firstSpill.ms = '0';
  }
  const statsKey = keys.stats(desk.id);
  const writes: Promise<unknown>[] = [
    store.hSet(attemptKey, firstSpill),
    store.hIncrBy(statsKey, 'played', 1),
    store.hIncrBy(statsKey, 's' + outcome.score, 1),
  ];
  const gained = daily ? POINTS_FOR_PLAYING + (perfect ? pointsForSpotless(1) : 0) : 0;
  if (gained > 0) writes.push(store.hIncrBy(userKey, 'points', gained));
  if (perfect) writes.push(store.hIncrBy(keys.hunt(desk.id), 's1', 1), store.hIncrBy(userKey, 'spotless', 1));
  if (outcome.laptopSaved) writes.push(store.hIncrBy(statsKey, 'laptopSaved', 1));
  if (perfect) writes.push(store.hIncrBy(statsKey, 'perfect', 1));
  for (const t of napkins) writes.push(store.hIncrBy(keys.heat(desk.id), String(t), 1));
  // Only today's 7 by 7 daily desk moves the streak. The longer desks and player desks count as plays.
  writes.push(updateRecord(store, input.userId, attempt, perfect, post.kind === 'daily' && post.day === today && level === 0 ? today : null));
  await Promise.all(writes);

  return buildResult(store, desk, { attempt, shared: false, raw: { ...firstSpill, data: '' } }, input.userId, today, {}, gained);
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
 * The share reply for one desk of a post, written once its hunt is over: a line of words, then a
 * row of squares per spill, filled for each thing that stayed dry (laptop, phone, notebook,
 * cookie). It never says where the napkins went. `results` holds the player's result on every
 * desk of the post, null where there is none yet.
 */
export function shareText(post: PostInfo, level: number, results: (ResultPayload | null)[]): string {
  const r = results[level];
  if (!r) return '';
  const h = r.hunt;
  const where = level > 0 ? `${postLabel(post)}, ${LEVEL_NAMES[level] ?? 'another desk'}` : postLabel(post);
  const first = `First spill: ${r.outcome.score} of ${r.outcome.maxScore}, better than ${r.rarity.betterThan}% of layouts.`;
  let line: string;
  if (h.solvedAt === 1) line = `${where}: spotless on the first spill. ${r.rarity.bestCount === 1 ? 'The only layout' : `One of only ${r.rarity.bestCount} layouts`} that ${r.rarity.bestCount === 1 ? 'saves' : 'save'} everything.`;
  else if (h.solvedAt) line = `${where}: spotless in ${h.solvedAt} of ${MAX_SPILLS} spills. ${first}`;
  else line = `${where}: ${h.spills} spills, and the cat still won. ${first}`;
  const finished = results.filter((x) => x?.hunt.done).length;
  const solved = results.filter((x) => x?.hunt.solvedAt).length;
  const day = finished > 1 ? ` Desks left spotless: ${solved} of ${results.length}.` : '';
  const squares = h.rows.map((row) => '    ' + ITEM_ORDER.map((ch) => (row.includes(ch) ? '■' : '□')).join('')).join('\n');
  return `${line}${day}\n\n${squares}`;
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
