import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { redis } from '@devvit/web/server';
import { runDailyJob } from '../core/daily';
import { dayOffset, redditApi } from '../core/platform';

export const scheduler = new Hono();

/**
 * Every hour at :05. The first run after 00:00 UTC closes yesterday, posts today and pins the
 * results comment. Later runs find that done, or finish what a failed run left, so a missed post
 * appears within the hour whatever time zone the scheduler keeps.
 */
scheduler.post('/daily', async (c) => {
  const now = Date.now();
  try {
    const offset = await dayOffset();
    const out = await runDailyJob(redis, redditApi(), now, offset);
    console.log(`[spill] daily job ran at ${new Date(now).toISOString()}: day ${out.day} (offset ${offset}), post ${out.postId}, created ${out.created}`);
  } catch (error) {
    console.error(`[spill] daily job failed at ${new Date(now).toISOString()}`, error);
  }
  return c.json<TaskResponse>({}, 200);
});
