import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { deleteLake, getEpoch, runDaily, scopeForPost } from '../core/game';

export const internal = new Hono();

const postUrl = (id: string) => `https://www.reddit.com/r/${context.subredditName}/comments/${id.slice(3)}/`;

internal.post('/cron/daily', async (c) => {
  try {
    const r = await runDaily();
    console.log(`[cron] day ${r.n} post ${r.postId} created=${r.created}`);
  } catch (e) {
    console.error('[cron] daily failed', e);
  }
  return c.json({ status: 'ok' });
});

internal.post('/triggers/install', async (c) => {
  try {
    await getEpoch();
    const r = await runDaily();
    console.log(`[install] day ${r.n} post ${r.postId}`);
  } catch (e) {
    console.error('[install] failed', e);
  }
  return c.json({ status: 'success' });
});

internal.post('/triggers/post-delete', async (c) => {
  const body = await c.req.json<{ postId?: string }>().catch((): { postId?: string } => ({}));
  const scope = await scopeForPost(body.postId);
  if (scope?.startsWith('l')) await deleteLake(scope);
  return c.json({ status: 'success' });
});

internal.post('/menu/post-today', async (c) => {
  try {
    const r = await runDaily();
    return c.json<UiResponse>(r.created ? { navigateTo: postUrl(r.postId) } : { showToast: `Lake #${r.n} is already posted.` });
  } catch (e) {
    console.error('[menu] post-today failed', e);
    return c.json<UiResponse>({ showToast: "Couldn't post today's lake. Check the logs." });
  }
});
