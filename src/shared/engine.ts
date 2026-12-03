// Canonical rules (plan §14.4). Pure, no Devvit imports.
export type Dir = 'U' | 'D' | 'L' | 'R';
export const DIRS: readonly Dir[] = ['U', 'R', 'D', 'L'];

/** grid: row-major string of '.', '#' (rock), '*' (snowdrift). */
export type Puzzle = {
  v: 1;
  w: number;
  h: number;
  grid: string;
  start: number;
  goal: number;
  k: number;
};

export type Move = { dir: Dir; to: number; path: number[] };

const DX: Record<Dir, number> = { U: 0, D: 0, L: -1, R: 1 };
const DY: Record<Dir, number> = { U: -1, D: 1, L: 0, R: 0 };

/** Cells visited after leaving `pos` (excludes pos, includes the resting cell). Empty if the stone can't move. */
export function slide(p: Puzzle, pos: number, dir: Dir): number[] {
  let x = pos % p.w;
  let y = Math.floor(pos / p.w);
  const path: number[] = [];
  for (;;) {
    const nx = x + DX[dir];
    const ny = y + DY[dir];
    if (nx < 0 || ny < 0 || nx >= p.w || ny >= p.h) break;
    const i = ny * p.w + nx;
    const t = p.grid[i];
    if (t === '#') break;
    path.push(i);
    x = nx;
    y = ny;
    if (t === '*') break;
  }
  return path;
}

/** Legal moves from the last rest in `rests` (rests[0] = start). */
export function legalMoves(p: Puzzle, rests: readonly number[]): Move[] {
  const pos = rests[rests.length - 1];
  if (pos === undefined || pos === p.goal || rests.length > p.k) return [];
  const out: Move[] = [];
  for (const dir of DIRS) {
    const path = slide(p, pos, dir);
    const to = path[path.length - 1];
    if (to === undefined || rests.includes(to)) continue;
    out.push({ dir, to, path });
  }
  return out;
}

export type RouteFail = 'blocked' | 'revisit' | 'ended' | 'early' | 'short' | 'syntax';
export type RouteResult =
  | { ok: true; rests: number[]; paths: number[][] }
  | { ok: false; at: number; reason: RouteFail };

/** Replays a route. ok only when it's a full solution (rests on the goal after exactly k slides). */
export function applyRoute(p: Puzzle, route: string): RouteResult {
  if (!/^[UDLR]*$/.test(route)) return { ok: false, at: 0, reason: 'syntax' };
  const rests = [p.start];
  const paths: number[][] = [];
  for (let i = 0; i < route.length; i++) {
    const pos = rests[rests.length - 1]!;
    if (pos === p.goal) return { ok: false, at: i, reason: 'ended' };
    const path = slide(p, pos, route[i] as Dir);
    const to = path[path.length - 1];
    if (to === undefined) return { ok: false, at: i, reason: 'blocked' };
    if (rests.includes(to)) return { ok: false, at: i, reason: 'revisit' };
    rests.push(to);
    paths.push(path);
  }
  const last = rests[rests.length - 1];
  if (last === p.goal && route.length < p.k) return { ok: false, at: route.length, reason: 'early' };
  if (last !== p.goal || route.length !== p.k) return { ok: false, at: route.length, reason: 'short' };
  return { ok: true, rests, paths };
}

export const isSolution = (p: Puzzle, route: string) => applyRoute(p, route).ok;

/** All solution routes (DFS, depth k). Stops early at `cap`. */
export function enumerateSolutions(p: Puzzle, cap = 1000): string[] {
  const out: string[] = [];
  const rests = [p.start];
  const dirs: Dir[] = [];
  const dfs = () => {
    if (out.length >= cap) return;
    const pos = rests[rests.length - 1]!;
    if (pos === p.goal) {
      if (dirs.length === p.k) out.push(dirs.join(''));
      return;
    }
    if (dirs.length === p.k) return;
    for (const dir of DIRS) {
      const path = slide(p, pos, dir);
      const to = path[path.length - 1];
      if (to === undefined || rests.includes(to)) continue;
      rests.push(to);
      dirs.push(dir);
      dfs();
      rests.pop();
      dirs.pop();
    }
  };
  dfs();
  return out;
}

/** Fewest slides to rest on the goal at any length (BFS over resting cells, revisit rule ignored). -1 if unreachable. */
export function shortestPath(p: Puzzle): number {
  const dist = new Map<number, number>([[p.start, 0]]);
  const q = [p.start];
  while (q.length) {
    const pos = q.shift()!;
    if (pos === p.goal) return dist.get(pos)!;
    for (const dir of DIRS) {
      const path = slide(p, pos, dir);
      const to = path[path.length - 1];
      if (to === undefined || dist.has(to)) continue;
      dist.set(to, dist.get(pos)! + 1);
      q.push(to);
    }
  }
  return -1;
}

/** Cells of the full route, start first: used for trail polylines. */
export function routeCells(p: Puzzle, route: string): number[] {
  const cells = [p.start];
  let pos = p.start;
  for (const d of route) {
    const path = slide(p, pos, d as Dir);
    if (!path.length) break;
    pos = path[path.length - 1]!;
    cells.push(pos);
  }
  return cells;
}

/** Structural validity for untrusted puzzles (lakes). */
export function validShape(p: Puzzle): boolean {
  return (
    p.v === 1 &&
    Number.isInteger(p.w) &&
    Number.isInteger(p.h) &&
    p.w >= 4 &&
    p.h >= 4 &&
    p.w <= 9 &&
    p.h <= 10 &&
    typeof p.grid === 'string' &&
    p.grid.length === p.w * p.h &&
    /^[.#*]+$/.test(p.grid) &&
    Number.isInteger(p.start) &&
    Number.isInteger(p.goal) &&
    p.start !== p.goal &&
    p.start >= 0 &&
    p.goal >= 0 &&
    p.start < p.grid.length &&
    p.goal < p.grid.length &&
    p.grid[p.start] === '.' &&
    p.grid[p.goal] === '.' &&
    Number.isInteger(p.k) &&
    p.k >= 3 &&
    p.k <= 8
  );
}
