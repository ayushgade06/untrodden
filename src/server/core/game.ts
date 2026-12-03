import { context, reddit, redis, realtime } from '@devvit/web/server';
import type { T3 } from '@devvit/web/shared';
import type { Puzzle } from '../../shared/engine';
import { generateDaily, WEEK } from '../../shared/generator';
import { dateOfDay, dayNumber, isoDate, isoWeek, prettyDate, weekdayOf } from '../../shared/calendar';
import { finalize, liveStreak, tierFor, titleFor } from '../../shared/scoring';
import { toPayload, type LiveMsg, type Me, type PuzzleMeta, type Results, type Summary } from '../../shared/api';

const DAY_S = 86_400;
const LOCK_TTL_S = 60 * DAY_S;

export const K = {
  cfg: 'cfg',
  pz: (s: string) => `pz:${s}`,
  routes: (s: string) => `pz:${s}:routes`,
  locks: (s: string) => `pz:${s}:locks`,
  shared: (s: string) => `pz:${s}:shared`,
  post: (id: string) => `post:${id}`,
  user: (id: string) => `user:${id}`,
  lbWeek: (w: string) => `lb:w:${w}`,
  lbAll: 'lb:all',
};

export type Stored = {
  puzzle: Puzzle;
  total: number;
  solutions: string[];
  kind: 'daily' | 'lake';
  n?: number;
  postId?: string;
  sticky?: string;
  closed: boolean;
  name?: string;
  author?: string;
  authorId?: string;
};

export async function getEpoch(): Promise<string> {
  const e = await redis.hGet(K.cfg, 'epoch');
  if (e) return e;
  const today = isoDate(new Date());
  await redis.hSetNX(K.cfg, 'epoch', today);
  return (await redis.hGet(K.cfg, 'epoch')) ?? today;
}

export const today = async () => dayNumber(new Date(), await getEpoch());

export async function load(scope: string): Promise<Stored | null> {
  const h = await redis.hGetAll(K.pz(scope));
  if (!h.puzzle) return null;
  return {
    puzzle: JSON.parse(h.puzzle),
    total: Number(h.total),
    solutions: JSON.parse(h.solutions ?? '[]'),
    kind: h.kind === 'lake' ? 'lake' : 'daily',
    ...(h.n ? { n: Number(h.n) } : {}),
    ...(h.postId ? { postId: h.postId } : {}),
    ...(h.sticky ? { sticky: h.sticky } : {}),
    closed: h.closed === '1',
    ...(h.name ? { name: h.name } : {}),
    ...(h.author ? { author: h.author } : {}),
    ...(h.authorId ? { authorId: h.authorId } : {}),
  };
}

/** Daily puzzles are generated once and stored forever, so generator changes never rewrite history. */
export async function getOrCreateDaily(n: number): Promise<Stored> {
  const scope = `d${n}`;
  const existing = await load(scope);
  if (existing) return existing;
  const date = dateOfDay(n, await getEpoch());
  const { puzzle, solutions } = generateDaily(n, weekdayOf(date));
  await redis.hSet(K.pz(scope), {
    puzzle: JSON.stringify(puzzle),
    total: String(solutions.length),
    solutions: JSON.stringify(solutions),
    kind: 'daily',
    n: String(n),
    closed: '0',
    createdAt: new Date().toISOString(),
  });
  return (await load(scope))!;
}

export async function meta(scope: string, s: Stored): Promise<PuzzleMeta> {
  if (s.kind === 'lake') {
    return { scope, kind: 'lake', total: s.total, closed: false, ...(s.name ? { name: s.name } : {}), ...(s.author ? { author: s.author } : {}) };
  }
  const n = s.n!;
  const date = dateOfDay(n, await getEpoch());
  return { scope, kind: 'daily', n, date, label: WEEK[weekdayOf(date)]!.label, total: s.total, closed: n < (await today()) };
}

async function stickyThread(postId: T3, text: string): Promise<string> {
  const c = await reddit.submitComment({ id: postId, text, runAs: 'APP' });
  try {
    await c.distinguish(true);
  } catch (e) {
    console.error('[sticky] distinguish failed', e);
  }
  return c.id;
}

const SHARE_THREAD =
  '**Share your trail here.** Tap *Share my trail* on the result card and your route lands in this thread, spoiler-tagged so nobody gets a free path.\n\n' +
  'Fair warning: a route copied from here gets *more* crowded, so the copier scores less.';

/** Idempotent: one post per day number, guarded by an NX lock + the stored postId. */
export async function createDailyPost(n: number): Promise<{ postId: string; created: boolean }> {
  const s = await getOrCreateDaily(n);
  if (s.postId) return { postId: s.postId, created: false };
  const got = await redis.set(`daily:lock:${n}`, '1', { nx: true, expiration: new Date(Date.now() + 120_000) });
  if (!got) throw new Error(`daily ${n} is being created`);
  try {
    const again = await load(`d${n}`);
    if (again?.postId) return { postId: again.postId, created: false };
    const scope = `d${n}`;
    const date = dateOfDay(n, await getEpoch());
    const label = WEEK[weekdayOf(date)]!.label;
    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName,
      title: `Untrodden #${n} · ${prettyDate(date)} · ${s.puzzle.k} slides`,
      entry: 'default',
      postData: toPayload(s.puzzle, { scope, n, date, label }),
      textFallback: { text: `Untrodden #${n}: reach the lantern in exactly ${s.puzzle.k} slides. The rarest route wins. Open on new Reddit or the app to play.` },
    });
    await redis.set(K.post(post.id), scope);
    await redis.hSet(K.pz(scope), { postId: post.id });
    const sticky = await stickyThread(post.id, SHARE_THREAD);
    await redis.hSet(K.pz(scope), { sticky });
    try {
      const prev = await load(`d${n - 1}`);
      if (prev?.postId) await (await reddit.getPostById(prev.postId as T3)).unsticky();
      await post.sticky(1);
    } catch (e) {
      console.error('[daily] sticky post failed', e);
    }
    return { postId: post.id, created: true };
  } finally {
    await redis.del(`daily:lock:${n}`);
  }
}

export async function results(scope: string, s: Stored, userId: string | undefined, closed: boolean): Promise<Results> {
  const [travellers, ranked, mineRaw, sharedId] = await Promise.all([
    redis.hLen(K.locks(scope)),
    redis.zRange(K.routes(scope), 0, -1, { by: 'rank', reverse: true }),
    userId ? redis.hGet(K.locks(scope), userId) : Promise.resolve(undefined),
    userId ? redis.hGet(K.shared(scope), userId) : Promise.resolve(undefined),
  ]);
  const routes = ranked.map((r) => ({ route: r.member, count: r.score }));
  const out: Results = { travellers, discovered: routes.length, total: s.total, routes };
  if (mineRaw) {
    const route = mineRaw.split('|')[0]!;
    const footfall = routes.find((r) => r.route === route)?.count ?? 1;
    out.mine = { route, footfall, tier: tierFor(footfall, travellers), shared: !!sharedId };
  }
  if (closed) {
    const found = new Set(routes.map((r) => r.route));
    out.untrodden = s.solutions.filter((r) => !found.has(r));
  }
  return out;
}

export async function summary(scope: string, s: Stored): Promise<Summary> {
  const [travellers, discovered] = await Promise.all([redis.hLen(K.locks(scope)), redis.zCard(K.routes(scope))]);
  return { travellers, discovered, total: s.total };
}

export async function getMe(): Promise<Me> {
  const userId = context.userId;
  if (!userId) return { loggedIn: false, streak: 0, best: 0, trailblazes: 0, points: 0, joined: false, flair: false, title: titleFor(0, 0) };
  const [u, t] = await Promise.all([redis.hGetAll(K.user(userId)), today()]);
  const streak = liveStreak({ streak: Number(u.streak ?? 0), best: Number(u.best ?? 0), lastDay: Number(u.lastDay ?? 0) }, t);
  const trailblazes = Number(u.trailblazes ?? 0);
  const username = context.username ?? u.name ?? (await reddit.getCurrentUsername());
  return {
    loggedIn: true,
    ...(username ? { username } : {}),
    streak,
    best: Number(u.best ?? 0),
    trailblazes,
    points: Number(u.points ?? 0),
    joined: u.joined === '1',
    flair: u.flair === '1',
    title: titleFor(trailblazes, streak),
  };
}

export async function broadcast(scope: string, route: string, count: number) {
  try {
    const [travellers, discovered] = await Promise.all([redis.hLen(K.locks(scope)), redis.zCard(K.routes(scope))]);
    await realtime.send<LiveMsg>(`pz_${scope}`, { travellers, discovered, route, count });
  } catch (e) {
    console.error('[realtime] send failed', e);
  }
}

/**
 * Finalizes a daily: points into the week + all-time boards, trailblaze counts, a summary comment.
 * ponytail: hGetAll on the locks hash, fine to ~10k players/day; switch to hScan batches beyond that.
 */
export async function closeDay(n: number): Promise<boolean> {
  const scope = `d${n}`;
  const s = await load(scope);
  if (!s || s.closed) return false;
  if (!(await redis.hSetNX(K.pz(scope), 'closing', '1'))) return false;
  const locks = await redis.hGetAll(K.locks(scope));
  const byUser: Record<string, string> = {};
  for (const [uid, v] of Object.entries(locks)) byUser[uid] = v.split('|')[0]!;
  const fin = finalize(byUser);
  const week = isoWeek(dateOfDay(n, await getEpoch()));
  for (const f of fin) {
    await redis.zIncrBy(K.lbWeek(week), f.userId, f.points);
    await redis.zIncrBy(K.lbAll, f.userId, f.points);
    await redis.hIncrBy(K.user(f.userId), 'points', f.points);
    if (f.blazed) await redis.hIncrBy(K.user(f.userId), 'trailblazes', 1);
  }
  await redis.hSet(K.pz(scope), { closed: '1' });
  await redis.expire(K.locks(scope), LOCK_TTL_S);

  if (s.postId) {
    try {
      const discovered = await redis.zCard(K.routes(scope));
      const blazers = fin.filter((f) => f.blazed).slice(0, 5);
      const names = (await Promise.all(blazers.map((b) => redis.hGet(K.user(b.userId), 'name')))).filter(Boolean);
      const untrodden = s.total - discovered;
      const lines = [
        `**Lake #${n} has frozen over.** ${fin.length} traveller${fin.length === 1 ? '' : 's'} found ${discovered} of ${s.total} routes.`,
        untrodden > 0 ? `${untrodden} route${untrodden === 1 ? '' : 's'} stayed untrodden. They're now drawn on the map as faint dashed lines.` : 'Every route was walked. The community mapped the whole lake.',
        names.length ? `Trailblazers (walked a route alone): ${names.map((x) => `u/${x}`).join(', ')}.` : '',
        `Today's lake is up on r/${context.subredditName}.`,
      ].filter(Boolean);
      await reddit.submitComment({ id: s.postId as T3, text: lines.join('\n\n'), runAs: 'APP' });
    } catch (e) {
      console.error('[close] summary comment failed', e);
    }
  }
  return true;
}

/** Cron + install + menu all route through here. Closes any open past days, then posts today's lake. */
export async function runDaily(): Promise<{ n: number; postId: string; created: boolean }> {
  const n = await today();
  for (let d = Math.max(1, n - 7); d < n; d++) {
    try {
      await closeDay(d);
    } catch (e) {
      console.error(`[close] day ${d} failed`, e);
    }
  }
  const r = await createDailyPost(n);
  return { n, ...r };
}

export async function scopeForPost(postId: string | undefined): Promise<string | null> {
  if (!postId) return null;
  return (await redis.get(K.post(postId))) ?? null;
}

export async function deleteLake(scope: string) {
  const s = await load(scope);
  await redis.del(K.pz(scope), K.routes(scope), K.locks(scope), K.shared(scope));
  if (s?.postId) await redis.del(K.post(s.postId));
}

