import { dayNumber, deskForDay, postTitle } from './desk.ts';
import { keys, resultsCommentText } from './game.ts';
import type { Store } from './game.ts';

/** The Reddit calls the daily job needs, wrapped so the job can be tested without Reddit. */
export type RedditApi = {
  /** Creates today's Spill post and returns its id. */
  createPost(title: string): Promise<string>;
  /** Replies to a post or comment as the app and returns the new comment's id. Pins it when asked. */
  comment(parentId: string, text: string, pin?: boolean): Promise<string>;
};

const num = (v: string | undefined): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** How long a half-finished post creation blocks another attempt. */
const LOCK_MS = 2 * 60 * 1000;

/** Pins the results comment under the post, once. */
export async function ensurePinnedComment(store: Store, api: RedditApi, postId: string, text: string): Promise<string> {
  const existing = await store.hGet(keys.post(postId), 'pinnedCommentId');
  if (existing) return existing;
  const commentId = await api.comment(postId, text, true);
  await store.hSet(keys.post(postId), { pinnedCommentId: commentId });
  return commentId;
}

/** Creates the post for `day` unless it exists. Safe to run twice. Returns the post id, or null if another run is creating it right now. */
export async function ensureDailyPost(store: Store, api: RedditApi, day: number, now: number): Promise<{ postId: string; created: boolean } | null> {
  const existing = await store.get(keys.dailyPost(day));
  if (existing) {
    await ensurePinnedComment(store, api, existing, resultsCommentText({ deskId: '', day, kind: 'daily' }));
    return { postId: existing, created: false };
  }
  const lockField = `post:${day}`;
  if (!(await store.hSetNX(keys.locks, lockField, String(now)))) {
    const since = num(await store.hGet(keys.locks, lockField));
    if (now - since < LOCK_MS) return null;
    await store.hSet(keys.locks, { [lockField]: String(now) });
  }
  const desk = deskForDay(day);
  const postId = await api.createPost(postTitle(day));
  await store.hSet(keys.post(postId), { deskId: desk.id, day: String(day), kind: 'daily' });
  await store.set(keys.dailyPost(day), postId);
  await store.hSet(keys.current, { day: String(day), postId, deskId: desk.id });
  await ensurePinnedComment(store, api, postId, resultsCommentText({ deskId: desk.id, day, kind: 'daily' }));
  return { postId, created: true };
}

/** The sign rule from section 7 of the brief, and the reply text. */
export function signAfter(day: number, daysSince: number, players: number, laptopSaved: number): { daysSince: number; text: string } {
  const pct = players ? Math.round((100 * laptopSaved) / players) : 0;
  if (players < 3) {
    return { daysSince, text: `Day ${day} is closed. Fewer than 3 players, so the sign stays at ${daysSince}.` };
  }
  if (laptopSaved * 2 >= players) {
    const next = daysSince + 1;
    return { daysSince: next, text: `Day ${day} is closed. ${pct}% of ${players} players saved the laptop. Days since the cat got the laptop: ${next}.` };
  }
  return { daysSince: 0, text: `Day ${day} is closed. Only ${pct}% of ${players} players saved the laptop, so the cat got it. The count is back to 0.` };
}

/** Applies the sign rule for one finished day and replies under that day's pinned comment. Runs once per day. */
export async function closeDay(store: Store, api: RedditApi, day: number, now: number): Promise<void> {
  if (!(await store.hSetNX(keys.closed, String(day), String(now)))) return;
  const postId = await store.get(keys.dailyPost(day));
  if (!postId) {
    await store.hSet(keys.office, { lastClosedDay: String(day) });
    return;
  }
  const post = await store.hGetAll(keys.post(postId));
  const stats = await store.hGetAll(keys.stats(post?.deskId ?? ''));
  const office = await store.hGetAll(keys.office);
  const next = signAfter(day, num(office?.daysSince), num(stats?.played), num(stats?.laptopSaved));
  await store.hSet(keys.office, { daysSince: String(next.daysSince), lastClosedDay: String(day) });
  console.log(`[spill] ${next.text}`);
  if (post?.pinnedCommentId) {
    try {
      await api.comment(post.pinnedCommentId, next.text);
    } catch (e) {
      console.error(`[spill] could not post the closing reply for day ${day}`, e);
    }
  }
}

/** The daily job: close every finished day, then make sure today's post exists. */
export async function runDailyJob(store: Store, api: RedditApi, now: number, offset: number): Promise<{ day: number; postId: string | null; created: boolean }> {
  const today = dayNumber(now, offset);
  const office = await store.hGetAll(keys.office);
  const lastClosed = num(office?.lastClosedDay);
  // Close at most the last 7 unclosed days, so a fresh install does not walk back to day 1.
  for (let d = Math.max(lastClosed + 1, today - 7, 1); d < today; d++) {
    await closeDay(store, api, d, now);
  }
  const post = await ensureDailyPost(store, api, today, now);
  return { day: today, postId: post?.postId ?? null, created: post?.created ?? false };
}
