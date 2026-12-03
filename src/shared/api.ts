import type { Puzzle } from './engine';
import type { Tier } from './scoring';

export type { Puzzle, Tier };

export type PuzzleMeta = {
  scope: string;
  kind: 'daily' | 'lake';
  n?: number;
  date?: string;
  label?: string;
  name?: string;
  author?: string;
  total: number;
  closed: boolean;
};

export type Me = {
  loggedIn: boolean;
  username?: string;
  streak: number;
  best: number;
  trailblazes: number;
  points: number;
  joined: boolean;
  flair: boolean;
  title: string;
};

export type RouteCount = { route: string; count: number };

export type Results = {
  travellers: number;
  discovered: number;
  total: number;
  routes: RouteCount[];
  mine?: { route: string; footfall: number; tier: Tier; shared: boolean };
  untrodden?: string[];
};

export type Summary = { travellers: number; discovered: number; total: number };

export type StateResponse = {
  puzzle: Puzzle;
  meta: PuzzleMeta;
  me: Me;
  summary: Summary;
  results?: Results;
  nextResetAt: string;
  todayPostId?: string;
  authorView?: boolean;
};

export type LockResponse = { results: Results; me: Me };
export type ShareResponse = { url: string };
export type FlairResponse = { flair: string | null };

export type LeaderRow = { rank: number; username: string; avatar?: string; points: number };
export type LeaderboardResponse = { rows: LeaderRow[]; me?: { rank: number; points: number } };

export type ArchiveDay = {
  scope: string;
  n: number;
  date: string;
  label: string;
  puzzle: Puzzle;
  travellers: number;
  discovered: number;
  total: number;
  mine?: { route: string; footfall: number; tier: Tier };
};
export type ArchiveResponse = { days: ArchiveDay[] };

/** Peek a closed lake: the final map, with your hypothetical route counted as-is (footfall 0 = nobody walked it). */
export type PeekResponse = { results: Results };

export type LakeRequest = { puzzle: Puzzle; adj: string; noun: string };
export type LakeResponse = { url: string };

/** Realtime message on channel `pz_<scope>`. */
export type LiveMsg = { travellers: number; discovered: number; route: string; count: number };

export type ApiErrorCode = 'UNAUTH' | 'BAD_ROUTE' | 'ALREADY' | 'CLOSED' | 'NOT_FOUND' | 'NOT_LOCKED' | 'RATE' | 'BAD_REQUEST' | 'INTERNAL';
export type ApiError = { error: { code: ApiErrorCode; message: string } };

/** Compact post data (< 2 KB) so the inline view paints with no network. */
export type PostPayload = {
  scope: string;
  n?: number;
  date?: string;
  label?: string;
  name?: string;
  author?: string;
  k: number;
  w: number;
  h: number;
  g: string;
  s: number;
  t: number;
};

export const LAKE_ADJ = ['Moonlit', 'Silent', 'Frosted', 'Hidden', 'Glass', 'Hollow', 'Amber', 'Northern', 'Quiet', 'Pale', 'Drifting', 'Starlit', 'Lonely', 'Crooked', 'Sleeping', 'Blue', 'Winter', 'Ember', 'Misty', 'Ancient', 'Gentle', 'Silver', 'Wandering', 'Lantern', 'Copper', 'Velvet', 'Distant', 'Whispering', 'Cold', 'Bright', 'Shadow', 'Wild', 'Still', 'Lost', 'Golden', 'Hushed', 'Pine', 'Twilight', 'Crystal', 'Dusky'] as const;
export const LAKE_NOUN = ['Cove', 'Hollow', 'Mere', 'Basin', 'Tarn', 'Fjord', 'Inlet', 'Pond', 'Reach', 'Shoal', 'Bay', 'Narrows', 'Crossing', 'Shelf', 'Rink', 'Glade', 'Pass', 'Harbor', 'Lagoon', 'Sound', 'Bend', 'Flats', 'Run', 'Drift', 'Ridge', 'Loch', 'Haven', 'Sheet', 'Pool', 'Field', 'Waters', 'Strait', 'Sanctum', 'Mirror', 'Expanse', 'Trail', 'Isle', 'Landing', 'Vale', 'Hearth'] as const;

export const toPayload = (p: Puzzle, extra: Omit<PostPayload, 'k' | 'w' | 'h' | 'g' | 's' | 't'>): PostPayload => ({
  ...extra,
  k: p.k,
  w: p.w,
  h: p.h,
  g: p.grid,
  s: p.start,
  t: p.goal,
});

export const fromPayload = (d: PostPayload): Puzzle => ({ v: 1, w: d.w, h: d.h, grid: d.g, start: d.s, goal: d.t, k: d.k });
