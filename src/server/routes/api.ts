import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type { ErrorResponse, InitResponse, MakeDeskResponse, MoreResponse, ShareResponse, SubmitResponse } from '../../shared/api';
import { getPost, loadInit, loadMore, makeCommunityDesk, markShared, resultsCommentText, shareText, submitAttempt } from '../core/game';
import { ensurePinnedComment } from '../core/daily';
import { dayNumber } from '../core/desk';
import { dayOffset, redditApi, setStreakFlair } from '../core/platform';
import { careerOf } from '../../shared/career';

export const api = new Hono();

const postUrl = (postId: string) => `https://www.reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}/`;

api.get('/init', async (c) => {
  const { postId, userId } = context;
  if (!postId) return c.json<ErrorResponse>({ type: 'error', message: 'This only works inside a Spill post.' }, 400);
  try {
    const username = userId ? (context.username ?? (await reddit.getCurrentUsername()) ?? null) : null;
    const data = await loadInit(redis, { postId, userId, username, now: Date.now(), offset: await dayOffset() });
    if (data.madeToday) data.madeToday = postUrl(data.madeToday);
    if (data.todayPost) data.todayPost = postUrl(data.todayPost);
    return c.json<InitResponse>(data);
  } catch (error) {
    console.error(`[spill] init failed for ${postId}`, error);
    return c.json<ErrorResponse>({ type: 'error', message: 'Could not load the desk. Try again.' }, 500);
  }
});

/** Other posts to play: earlier days and desks made by players. */
api.get('/more', async (c) => {
  const { postId } = context;
  if (!postId) return c.json<ErrorResponse>({ type: 'error', message: 'This only works inside a Spill post.' }, 400);
  try {
    const data = await loadMore(redis, { postId, now: Date.now(), offset: await dayOffset() });
    for (const d of data.days) d.link = postUrl(d.link);
    for (const m of data.made) m.link = postUrl(m.link);
    return c.json<MoreResponse>(data);
  } catch (error) {
    console.error(`[spill] the list of desks failed for ${postId}`, error);
    return c.json<ErrorResponse>({ type: 'error', message: 'Could not load the desks. Try again.' }, 500);
  }
});

api.post('/submit', async (c) => {
  const { postId, userId } = context;
  if (!postId) return c.json<SubmitResponse>({ type: 'error', message: 'This only works inside a Spill post.' }, 400);
  if (!userId) return c.json<SubmitResponse>({ type: 'error', message: 'Log in to make it count.' }, 401);
  let body: { napkins?: unknown; level?: unknown };
  try {
    body = await c.req.json<{ napkins?: unknown; level?: unknown }>();
  } catch {
    return c.json<SubmitResponse>({ type: 'error', message: 'That layout is not allowed.' }, 400);
  }
  try {
    const out = await submitAttempt(redis, { postId, userId, napkins: body.napkins, level: body.level, now: Date.now(), offset: await dayOffset() });
    if ('error' in out) return c.json<SubmitResponse>({ type: 'error', message: out.error }, 400);
    // A spill that earned points may have changed the streak or the job title, and both are in the flair.
    // The card waits for this response, so the flair gets 1.5 s at most.
    if (out.gained > 0 && out.record.streak >= 1) {
      await Promise.race([setStreakFlair(out.record.streak, careerOf(out.record.points).title), new Promise((r) => setTimeout(r, 1500))]);
    }
    return c.json<SubmitResponse>({ type: 'result', result: out });
  } catch (error) {
    console.error(`[spill] submit failed for ${postId}`, error);
    return c.json<SubmitResponse>({ type: 'error', message: 'Could not save your spill. Try again.' }, 500);
  }
});

api.post('/share', async (c) => {
  const { postId, userId } = context;
  if (!postId || !userId) return c.json<ShareResponse>({ type: 'error', message: 'Log in to share.' }, 401);
  // Which of the post's desks to share. No body means the first.
  let level = 0;
  try {
    const body = await c.req.json<{ level?: unknown }>();
    if (typeof body.level === 'number' && Number.isInteger(body.level)) level = body.level;
  } catch {
    // An empty body is fine.
  }
  try {
    const offset = await dayOffset();
    const today = dayNumber(Date.now(), offset);
    const post = await getPost(redis, postId, today);
    const init = await loadInit(redis, { postId, userId, username: null, now: Date.now(), offset });
    const mine = init.levels[level];
    if (!mine?.result) return c.json<ShareResponse>({ type: 'error', message: 'Spill first, then share.' }, 400);
    if (!mine.result.hunt.done) return c.json<ShareResponse>({ type: 'error', message: 'Finish this desk first, then share.' }, 400);
    if (mine.result.shared) return c.json<ShareResponse>({ type: 'shared' });
    const api = redditApi();
    const pinned = await ensurePinnedComment(redis, api, postId, resultsCommentText(post));
    await reddit.submitComment({
      id: pinned as `t1_${string}`,
      text: shareText(post, level, init.levels.map((l) => l.result)),
      runAs: 'USER',
    });
    await markShared(redis, mine.desk.id, userId);
    return c.json<ShareResponse>({ type: 'shared' });
  } catch (error) {
    console.error(`[spill] share failed for ${postId}`, error);
    return c.json<ShareResponse>({ type: 'error', message: 'Could not post your result. Try again.' }, 500);
  }
});


/** A player's own desk. The server checks and solves it before anything is posted. */
api.post('/desk', async (c) => {
  const { userId } = context;
  if (!userId) return c.json<MakeDeskResponse>({ type: 'error', message: 'Log in to make a desk.' }, 401);
  let body: { grid?: unknown };
  try {
    body = await c.req.json<{ grid?: unknown }>();
  } catch {
    return c.json<MakeDeskResponse>({ type: 'error', message: 'That desk is not 7 by 7.' }, 400);
  }
  try {
    const username = context.username ?? (await reddit.getCurrentUsername());
    if (!username) return c.json<MakeDeskResponse>({ type: 'error', message: 'Log in to make a desk.' }, 401);
    const out = await makeCommunityDesk(redis, redditApi(), { userId, username, grid: body.grid, now: Date.now(), offset: await dayOffset() });
    if ('error' in out) {
      const res: MakeDeskResponse = { type: 'error', message: out.error };
      if (out.postId) res.url = postUrl(out.postId);
      return c.json<MakeDeskResponse>(res, 400);
    }
    console.log(`[spill] u/${username} made a desk: ${out.postId}`);
    return c.json<MakeDeskResponse>({ type: 'made', postId: out.postId, url: postUrl(out.postId) });
  } catch (error) {
    console.error('[spill] making a desk failed', error);
    return c.json<MakeDeskResponse>({ type: 'error', message: 'Could not post your desk. Try again.' }, 500);
  }
});
