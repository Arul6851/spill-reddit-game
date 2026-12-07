import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { redis } from '@devvit/web/server';
import { runDailyJob } from '../core/daily';
import { dayOffset, redditApi } from '../core/platform';

export const triggers = new Hono();

/** Install and every upgrade make sure today's post exists, so a fresh install is playable at once. */
async function ensureToday(): Promise<string> {
  const offset = await dayOffset();
  const out = await runDailyJob(redis, redditApi(), Date.now(), offset);
  const message = `day ${out.day} (offset ${offset}): post ${out.postId ?? 'pending'}${out.created ? ' (created)' : ''}`;
  console.log(`[spill] trigger at ${new Date().toISOString()}: ${message}`);
  return message;
}

triggers.post('/on-app-install', async (c) => {
  try {
    return c.json<TriggerResponse>({ status: 'success', message: await ensureToday() }, 200);
  } catch (error) {
    console.error('[spill] install trigger failed', error);
    return c.json<TriggerResponse>({ status: 'error', message: "Failed to create today's post" }, 400);
  }
});

triggers.post('/on-app-upgrade', async (c) => {
  try {
    return c.json<TriggerResponse>({ status: 'success', message: await ensureToday() }, 200);
  } catch (error) {
    console.error('[spill] upgrade trigger failed', error);
    return c.json<TriggerResponse>({ status: 'error', message: "Failed to create today's post" }, 400);
  }
});
