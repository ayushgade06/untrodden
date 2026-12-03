import { Hono, type Context as HonoCtx } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type { T1, T3 } from '@devvit/web/shared';
import { enumerateSolutions, isSolution, shortestPath, validShape } from '../../shared/engine';
import { dateOfDay, nextResetAt, weekdayOf } from '../../shared/calendar';
import { tierFor, updateStreak } from '../../shared/scoring';
import { WEEK } from '../../shared/generator';
import {
  LAKE_ADJ,
  LAKE_NOUN,
  toPayload,
  type ApiError,
  type ApiErrorCode,
  type ArchiveDay,
  type ArchiveResponse,
  type FlairResponse,
  type LakeRequest,
  type LakeResponse,
  type LeaderboardResponse,
  type LockResponse,
  type PeekResponse,
  type ShareResponse,
  type StateResponse,
} from '../../shared/api';
import { broadcast, getEpoch, getMe, K, load, meta, results, scopeForPost, summary, today } from '../core/game';
import { isoWeek } from '../../shared/calendar';

export const api = new Hono();

const STATUS: Record<ApiErrorCode, 400 | 401 | 403 | 404 | 409 | 410 | 429 | 500> = {
  BAD_REQUEST: 400,
  BAD_ROUTE: 400,
  UNAUTH: 401,
  NOT_LOCKED: 403,
  NOT_FOUND: 404,
  ALREADY: 409,
  CLOSED: 410,
  RATE: 429,
  INTERNAL: 500,
};
const fail = (c: HonoCtx, code: ApiErrorCode, message: string) => c.json<ApiError>({ error: { code, message } }, STATUS[code]);

api.onError((err, c) => {
  console.error(`[api] ${c.req.path}`, err);
  return fail(c, 'INTERNAL', 'Something cracked on our side. Try again in a moment.');
});

/** The post's scope comes only from the server-side post mapping, never from the client. */
async function current() {
  const scope = await scopeForPost(context.postId);
  if (!scope) return null;
  const s = await load(scope);
  return s ? { scope, s } : null;
}

async function todayPostId(): Promise<string | undefined> {
  return (await load(`d${await today()}`))?.postId;
}

api.get('/state', async (c) => {
  const cur = await current();
  if (!cur) return fail(c, 'NOT_FOUND', 'This post has no lake.');
  const { scope, s } = cur;
  const [m, me, sum] = await Promise.all([meta(scope, s), getMe(), summary(scope, s)]);
  const locked = context.userId ? !!(await redis.hGet(K.locks(scope), context.userId)) : false;
  const isAuthor = !!context.userId && context.userId === s.authorId;
  const body: StateResponse = { puzzle: s.puzzle, meta: m, me, summary: sum, nextResetAt: nextResetAt(new Date()) };
  if (locked || m.closed || isAuthor) body.results = await results(scope, s, context.userId, m.closed);
  if (isAuthor) body.authorView = true;
  if (m.kind === 'daily' && m.closed) {
    const t = await todayPostId();
    if (t) body.todayPostId = t;
  }
  return c.json(body);
});

api.post('/lock', async (c) => {
  const userId = context.userId;
  if (!userId) return fail(c, 'UNAUTH', 'Log in to lock in your trail.');
  const cur = await current();
  if (!cur) return fail(c, 'NOT_FOUND', 'This post has no lake.');
  const { scope, s } = cur;
  const body = await c.req.json<{ route?: unknown }>().catch(() => ({ route: undefined }));
  const route = typeof body.route === 'string' ? body.route : '';
  if (!/^[UDLR]{1,8}$/.test(route) || !isSolution(s.puzzle, route)) return fail(c, 'BAD_ROUTE', "That trail doesn't reach the lantern in the right number of slides.");
  const m = await meta(scope, s);
  if (m.closed) return fail(c, 'CLOSED', 'This lake froze over at midnight.');

  const isNew = await redis.hSetNX(K.locks(scope), userId, `${route}|${Date.now()}`);
  if (!isNew) {
    return c.json<LockResponse>({ results: await results(scope, s, userId, false), me: await getMe() }, 409);
  }
  const count = await redis.zIncrBy(K.routes(scope), route, 1);
  const username = context.username ?? (await reddit.getCurrentUsername());
  const u = await redis.hGetAll(K.user(userId));
  const patch: Record<string, string> = { played: String(Number(u.played ?? 0) + 1) };
  if (username) patch.name = username;
  if (m.kind === 'daily') {
    const st = updateStreak({ streak: Number(u.streak ?? 0), best: Number(u.best ?? 0), lastDay: Number(u.lastDay ?? 0) }, m.n!);
    patch.streak = String(st.streak);
    patch.best = String(st.best);
    patch.lastDay = String(st.lastDay);
  }
  await redis.hSet(K.user(userId), patch);
  await broadcast(scope, route, count);
  return c.json<LockResponse>({ results: await results(scope, s, userId, false), me: await getMe() });
});

const ARROW: Record<string, string> = { U: '⬆️', D: '⬇️', L: '⬅️', R: '➡️' };

api.post('/share', async (c) => {
  const userId = context.userId;
  if (!userId) return fail(c, 'UNAUTH', 'Log in to share.');
  const cur = await current();
  if (!cur) return fail(c, 'NOT_FOUND', 'This post has no lake.');
  const { scope, s } = cur;
  const lock = await redis.hGet(K.locks(scope), userId);
  if (!lock) return fail(c, 'NOT_LOCKED', 'Lock in a trail first.');
  const permalink = (id: string) => `https://www.reddit.com/r/${context.subredditName}/comments/${s.postId?.slice(3)}/_/${id.slice(3)}/`;
  const prior = await redis.hGet(K.shared(scope), userId);
  if (prior) return c.json<ShareResponse>({ url: permalink(prior) });
  if (!s.sticky || !s.postId) return fail(c, 'NOT_FOUND', 'The share thread is missing on this post.');

  const r = await results(scope, s, userId, false);
  const mine = r.mine!;
  const me = await getMe();
  const head = s.kind === 'daily' ? `Untrodden #${s.n} · ${s.puzzle.k} slides` : `${s.name} · ${s.puzzle.k} slides`;
  const route = [...mine.route].map((d) => ARROW[d]).join('');
  const streak = me.streak >= 2 ? ` · 🔥${me.streak}` : '';
  const text = `**${head}** · u/${me.username ?? 'traveller'}\n\n>!${route}!<\n\nWalked by ${mine.footfall} of ${r.travellers} so far · ${mine.tier}${streak}`;
  // Posts as the player once the app is approved; until then the platform posts it from the app account (hence the u/ line).
  const comment = await reddit.submitComment({ id: s.sticky as T1, text, runAs: 'USER' });
  await redis.hSet(K.shared(scope), { [userId]: comment.id });
  return c.json<ShareResponse>({ url: permalink(comment.id) });
});

api.post('/subscribe', async (c) => {
  const userId = context.userId;
  if (!userId) return fail(c, 'UNAUTH', 'Log in to join.');
  await reddit.subscribeToCurrentSubreddit();
  await redis.hSet(K.user(userId), { joined: '1' });
  return c.json({ ok: true });
});

api.post('/flair', async (c) => {
  const userId = context.userId;
  const username = context.username ?? (await reddit.getCurrentUsername());
  if (!userId || !username) return fail(c, 'UNAUTH', 'Log in to wear a title.');
  const { on } = await c.req.json<{ on?: unknown }>().catch(() => ({ on: false }));
  const subredditName = context.subredditName;
  const u = await redis.hGetAll(K.user(userId));
  if (on === true) {
    if (u.flair !== '1') {
      const user = await reddit.getUserByUsername(username);
      const prev = user ? await user.getUserFlairBySubreddit(subredditName) : undefined;
      await redis.hSet(K.user(userId), { prevFlair: prev?.flairText ?? '' });
    }
    const me = await getMe();
    await reddit.setUserFlair({ subredditName, username, text: me.title, backgroundColor: '#1D3350', textColor: 'light' });
    await redis.hSet(K.user(userId), { flair: '1' });
    return c.json<FlairResponse>({ flair: me.title });
  }
  const prev = u.prevFlair ?? '';
  if (prev) await reddit.setUserFlair({ subredditName, username, text: prev });
  else await reddit.removeUserFlair(subredditName, username);
  await redis.hSet(K.user(userId), { flair: '0' });
  return c.json<FlairResponse>({ flair: null });
});

async function avatarFor(userId: string, name: string): Promise<string | undefined> {
  const u = await redis.hMGet(K.user(userId), ['avatar', 'avatarAt']);
  if (u[1] && Date.now() - Number(u[1]) < 86_400_000) return u[0] || undefined;
  const url = await reddit.getSnoovatarUrl(name).catch(() => undefined);
  await redis.hSet(K.user(userId), { avatar: url ?? '', avatarAt: String(Date.now()) });
  return url;
}

api.get('/leaderboard', async (c) => {
  const range = c.req.query('range') === 'all' ? 'all' : 'week';
  const key = range === 'all' ? K.lbAll : K.lbWeek(isoWeek(dateOfDay(await today(), await getEpoch())));
  const top = await redis.zRange(key, 0, 19, { by: 'rank', reverse: true });
  const rows = await Promise.all(
    top.map(async (t, i) => {
      const name = (await redis.hGet(K.user(t.member), 'name')) ?? 'traveller';
      const avatar = i < 10 ? await avatarFor(t.member, name) : undefined;
      return { rank: i + 1, username: name, points: t.score, ...(avatar ? { avatar } : {}) };
    })
  );
  const body: LeaderboardResponse = { rows };
  if (context.userId) {
    const [score, rank, card] = await Promise.all([redis.zScore(key, context.userId), redis.zRank(key, context.userId), redis.zCard(key)]);
    if (score !== undefined && rank !== undefined) body.me = { rank: card - rank, points: score };
  }
  return c.json(body);
});

api.get('/archive', async (c) => {
  const t = await today();
  const epoch = await getEpoch();
  const days: ArchiveDay[] = [];
  for (let n = t - 1; n >= Math.max(1, t - 30); n--) {
    const scope = `d${n}`;
    const s = await load(scope);
    if (!s) continue;
    const date = dateOfDay(n, epoch);
    const [sum, lock] = await Promise.all([summary(scope, s), context.userId ? redis.hGet(K.locks(scope), context.userId) : Promise.resolve(undefined)]);
    const day: ArchiveDay = { scope, n, date, label: WEEK[weekdayOf(date)]!.label, puzzle: s.puzzle, ...sum };
    if (lock) {
      const route = lock.split('|')[0]!;
      const footfall = (await redis.zScore(K.routes(scope), route)) ?? 1;
      day.mine = { route, footfall, tier: tierFor(footfall, sum.travellers) };
    }
    days.push(day);
  }
  return c.json<ArchiveResponse>({ days });
});

api.post('/peek', async (c) => {
  const { scope, route } = await c.req.json<{ scope?: unknown; route?: unknown }>().catch(() => ({ scope: undefined, route: undefined }));
  if (typeof scope !== 'string' || !/^d\d{1,5}$/.test(scope) || typeof route !== 'string') return fail(c, 'BAD_REQUEST', 'Bad request.');
  const n = Number(scope.slice(1));
  if (n >= (await today())) return fail(c, 'NOT_LOCKED', 'That lake is still open.');
  const s = await load(scope);
  if (!s) return fail(c, 'NOT_FOUND', 'No such lake.');
  if (!isSolution(s.puzzle, route)) return fail(c, 'BAD_ROUTE', "That trail isn't a solution.");
  const r = await results(scope, s, undefined, true);
  const footfall = r.routes.find((x) => x.route === route)?.count ?? 0;
  r.mine = { route, footfall, tier: tierFor(Math.max(1, footfall), r.travellers), shared: true };
  return c.json<PeekResponse>({ results: r });
});

api.post('/lakes', async (c) => {
  const userId = context.userId;
  const username = context.username ?? (await reddit.getCurrentUsername());
  if (!userId || !username) return fail(c, 'UNAUTH', 'Log in to publish a lake.');
  const body = await c.req.json<Partial<LakeRequest>>().catch((): Partial<LakeRequest> => ({}));
  const p = body.puzzle;
  if (!p || typeof p !== 'object') return fail(c, 'BAD_REQUEST', 'Missing lake.');
  const puzzle = { v: 1 as const, w: p.w, h: p.h, grid: p.grid, start: p.start, goal: p.goal, k: p.k };
  const sizes = ['6x7', '7x8', '7x9'];
  if (!validShape(puzzle) || !sizes.includes(`${puzzle.w}x${puzzle.h}`)) return fail(c, 'BAD_REQUEST', 'That lake has an invalid shape.');
  const adj = LAKE_ADJ.find((a) => a === body.adj);
  const noun = LAKE_NOUN.find((a) => a === body.noun);
  if (!adj || !noun) return fail(c, 'BAD_REQUEST', 'Pick a name from the lists.');
  const solutions = enumerateSolutions(puzzle, 81);
  if (solutions.length < 3 || solutions.length > 80 || shortestPath(puzzle) < 2) return fail(c, 'BAD_ROUTE', 'A lake needs 3 to 80 routes and no one-slide shortcut.');

  const rl = await redis.set(`rl:lake:${userId}`, '1', { nx: true, expiration: new Date(Date.now() + 600_000) });
  if (!rl) return fail(c, 'RATE', 'One lake every 10 minutes. The ice needs to settle.');

  const id = (await redis.incrBy('cfg:lakeSeq', 1)).toString(36);
  const scope = `l${id}`;
  const name = `${adj} ${noun}`;
  const title = `${name}: a lake by u/${username} (${puzzle.k} slides)`;
  const opts = {
    subredditName: context.subredditName,
    title,
    entry: 'default',
    postData: toPayload(puzzle, { scope, name, author: username }),
    textFallback: { text: `${name}, a community lake on Untrodden. Reach the lantern in exactly ${puzzle.k} slides.` },
  };
  let post;
  try {
    post = await reddit.submitCustomPost({ ...opts, runAs: 'USER', userGeneratedContent: { text: title } });
  } catch (e) {
    console.error('[lakes] runAs USER failed, posting as app', e);
    post = await reddit.submitCustomPost(opts);
  }
  await redis.hSet(K.pz(scope), {
    puzzle: JSON.stringify(puzzle),
    total: String(solutions.length),
    solutions: JSON.stringify(solutions),
    kind: 'lake',
    closed: '0',
    postId: post.id,
    name,
    author: username,
    authorId: userId,
    createdAt: new Date().toISOString(),
  });
  await redis.set(K.post(post.id), scope);
  try {
    const cm = await reddit.submitComment({ id: post.id as T3, text: `**Share your trail on ${name} here.** Spoiler tags keep the route hidden.`, runAs: 'APP' });
    await cm.distinguish(true);
    await redis.hSet(K.pz(scope), { sticky: cm.id });
  } catch (e) {
    console.error('[lakes] sticky failed', e);
  }
  return c.json<LakeResponse>({ url: `https://www.reddit.com/r/${context.subredditName}/comments/${post.id.slice(3)}/` });
});

