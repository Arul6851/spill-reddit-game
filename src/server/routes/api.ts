import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type { ErrorResponse, InitResponse, ShareResponse, SubmitResponse } from '../../shared/api';
import { deskOf, getPost, loadInit, markShared, shareText, submitAttempt } from '../core/game';
import { ensurePinnedComment } from '../core/daily';
import { dayNumber } from '../core/desk';
import { dayOffset, redditApi } from '../core/platform';

export const api = new Hono();

api.get('/init', async (c) => {
  const { postId, userId } = context;
  if (!postId) return c.json<ErrorResponse>({ type: 'error', message: 'This only works inside a Spill post.' }, 400);
  try {
    const username = userId ? (context.username ?? (await reddit.getCurrentUsername()) ?? null) : null;
    const data = await loadInit(redis, { postId, userId, username, now: Date.now(), offset: await dayOffset() });
    return c.json<InitResponse>(data);
  } catch (error) {
    console.error(`[spill] init failed for ${postId}`, error);
    return c.json<ErrorResponse>({ type: 'error', message: 'Could not load the desk. Try again.' }, 500);
  }
});

api.post('/submit', async (c) => {
  const { postId, userId } = context;
  if (!postId) return c.json<SubmitResponse>({ type: 'error', message: 'This only works inside a Spill post.' }, 400);
  if (!userId) return c.json<SubmitResponse>({ type: 'error', message: 'Log in to make it count.' }, 401);
  let body: { napkins?: unknown };
  try {
    body = await c.req.json<{ napkins?: unknown }>();
  } catch {
    return c.json<SubmitResponse>({ type: 'error', message: 'That layout is not allowed.' }, 400);
  }
  try {
    const out = await submitAttempt(redis, { postId, userId, napkins: body.napkins, now: Date.now(), offset: await dayOffset() });
    if ('error' in out) return c.json<SubmitResponse>({ type: 'error', message: out.error }, 400);
    return c.json<SubmitResponse>({ type: 'result', result: out });
  } catch (error) {
    console.error(`[spill] submit failed for ${postId}`, error);
    return c.json<SubmitResponse>({ type: 'error', message: 'Could not save your spill. Try again.' }, 500);
  }
});

api.post('/share', async (c) => {
  const { postId, userId } = context;
  if (!postId || !userId) return c.json<ShareResponse>({ type: 'error', message: 'Log in to share.' }, 401);
  try {
    const offset = await dayOffset();
    const today = dayNumber(Date.now(), offset);
    const post = await getPost(redis, postId, today);
    const init = await loadInit(redis, { postId, userId, username: null, now: Date.now(), offset });
    if (!init.result) return c.json<ShareResponse>({ type: 'error', message: 'Spill first, then share.' }, 400);
    if (init.result.shared) return c.json<ShareResponse>({ type: 'shared' });
    const api = redditApi();
    const pinned = await ensurePinnedComment(redis, api, postId, post.day);
    await reddit.submitComment({
      id: pinned as `t1_${string}`,
      text: shareText(post.day, init.result),
      runAs: 'USER',
    });
    await markShared(redis, deskOf(post).id, userId);
    return c.json<ShareResponse>({ type: 'shared' });
  } catch (error) {
    console.error(`[spill] share failed for ${postId}`, error);
    return c.json<ShareResponse>({ type: 'error', message: 'Could not post your result. Try again.' }, 500);
  }
});
