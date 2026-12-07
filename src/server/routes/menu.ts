import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, redis } from '@devvit/web/server';
import { ensureDailyPost } from '../core/daily';
import { dayNumber } from '../core/desk';
import { dayOffset, redditApi } from '../core/platform';

export const menu = new Hono();

/** Moderator action: steps 2 to 4 of the daily job, by hand. Safe to run twice. */
menu.post('/create-today', async (c) => {
  try {
    const day = dayNumber(Date.now(), await dayOffset());
    const post = await ensureDailyPost(redis, redditApi(), day, Date.now());
    if (!post) return c.json<UiResponse>({ showToast: "Today's post is being created. Try again in a minute." }, 200);
    return c.json<UiResponse>(
      { navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.postId.replace(/^t3_/, '')}` },
      200
    );
  } catch (error) {
    console.error('[spill] create-today failed', error);
    return c.json<UiResponse>({ showToast: "Could not create today's post." }, 400);
  }
});
