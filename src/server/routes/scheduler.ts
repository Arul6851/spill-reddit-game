import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { redis } from '@devvit/web/server';
import { runDailyJob } from '../core/daily';
import { dayOffset, redditApi } from '../core/platform';

export const scheduler = new Hono();

/** 00:05 UTC every day: close yesterday, post today, pin the results comment. */
scheduler.post('/daily', async (c) => {
  const now = Date.now();
  try {
    const out = await runDailyJob(redis, redditApi(), now, await dayOffset());
    console.log(`[spill] daily job ran at ${new Date(now).toISOString()}: day ${out.day}, post ${out.postId}, created ${out.created}`);
  } catch (error) {
    console.error(`[spill] daily job failed at ${new Date(now).toISOString()}`, error);
  }
  return c.json<TaskResponse>({}, 200);
});
