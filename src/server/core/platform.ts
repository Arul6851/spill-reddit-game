import { context, reddit, settings } from '@devvit/web/server';
import type { RedditApi } from './daily';

/** Testing only: shifts the day number. Must be 0 in the final upload. */
export async function dayOffset(): Promise<number> {
  try {
    const v = Number(await settings.get<number>('dayOffset'));
    return Number.isFinite(v) ? Math.trunc(v) : 0;
  } catch {
    return 0;
  }
}

/** Shows the current player's job title and daily streak as their flair in the subreddit. Best effort: a failure only logs. */
export async function setStreakFlair(streak: number, title: string): Promise<void> {
  let username: string | undefined;
  try {
    username = context.username ?? (await reddit.getCurrentUsername());
    if (!username) return;
    await reddit.setUserFlair({
      subredditName: context.subredditName,
      username,
      text: `${title}, ${streak}-day streak`,
      backgroundColor: '#D9B48A',
      textColor: 'dark',
    });
  } catch (error) {
    console.error(`[spill] could not set the flair for u/${username ?? '?'}`, error);
  }
}

export function redditApi(): RedditApi {
  return {
    async createPost(title) {
      const post = await reddit.submitCustomPost({
        subredditName: context.subredditName,
        title,
        textFallback: {
          text: 'Spill is a daily puzzle: the cat knocked the cup over and you have four napkins. Open this post in the Reddit app or on reddit.com to play.',
        },
      });
      return post.id;
    },
    async comment(parentId, text, pin = false) {
      const comment = await reddit.submitComment({ id: parentId as `t1_${string}` | `t3_${string}`, text });
      if (pin) await comment.distinguish(true);
      return comment.id;
    },
  };
}
