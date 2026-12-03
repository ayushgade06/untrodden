import { enumerateSolutions, shortestPath, type Puzzle } from './engine';
import { CURATED } from './curated';

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export type DayConfig = {
  label: string;
  w: number;
  h: number;
  k: number;
  rock: [number, number];
  snow: [number, number];
  sol: [number, number];
  minShortest: number;
};

// Index = UTC weekday (0 = Sunday). Plan §14.5, tuned with tools/preview-week.ts.
export const WEEK: readonly DayConfig[] = [
  { label: 'The Long Walk', w: 7, h: 9, k: 8, rock: [0.13, 0.17], snow: [0.04, 0.06], sol: [12, 60], minShortest: 4 },
  { label: 'First Ice', w: 6, h: 7, k: 4, rock: [0.16, 0.2], snow: [0, 0], sol: [4, 10], minShortest: 2 },
  { label: 'Thin Ice', w: 6, h: 7, k: 5, rock: [0.16, 0.2], snow: [0, 0.03], sol: [5, 14], minShortest: 3 },
  { label: 'Midweek Drift', w: 7, h: 8, k: 5, rock: [0.15, 0.19], snow: [0.03, 0.05], sol: [6, 18], minShortest: 3 },
  { label: 'Snowbound', w: 7, h: 8, k: 6, rock: [0.15, 0.19], snow: [0.03, 0.05], sol: [8, 24], minShortest: 3 },
  { label: 'Whiteout', w: 7, h: 9, k: 6, rock: [0.14, 0.18], snow: [0.03, 0.06], sol: [8, 30], minShortest: 4 },
  { label: 'Deep Winter', w: 7, h: 9, k: 7, rock: [0.14, 0.18], snow: [0.04, 0.06], sol: [10, 40], minShortest: 4 },
];

export type Generated = { puzzle: Puzzle; solutions: string[] };

function attempt(cfg: DayConfig, rnd: () => number): Generated | null {
  const n = cfg.w * cfg.h;
  const rockP = cfg.rock[0] + rnd() * (cfg.rock[1] - cfg.rock[0]);
  const snowP = cfg.snow[0] + rnd() * (cfg.snow[1] - cfg.snow[0]);
  const g: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = rnd();
    g.push(r < rockP ? '#' : r < rockP + snowP ? '*' : '.');
  }
  const ice = g.flatMap((t, i) => (t === '.' ? [i] : []));
  if (ice.length < 2) return null;
  const start = ice[Math.floor(rnd() * ice.length)]!;
  const goal = ice[Math.floor(rnd() * ice.length)]!;
  if (start === goal) return null;
  const puzzle: Puzzle = { v: 1, w: cfg.w, h: cfg.h, grid: g.join(''), start, goal, k: cfg.k };
  const sp = shortestPath(puzzle);
  if (sp < cfg.minShortest) return null;
  const solutions = enumerateSolutions(puzzle, cfg.sol[1] + 1);
  if (solutions.length < cfg.sol[0] || solutions.length > cfg.sol[1]) return null;
  if (new Set(solutions.map((s) => s[0])).size < 2) return null;
  return { puzzle, solutions };
}

export function generateWith(cfg: DayConfig, seedKey: string): Generated {
  for (let salt = 0; salt < 50; salt++) {
    const rnd = mulberry32(hash32(`${seedKey}:${salt}`));
    for (let i = 0; i < 5000; i++) {
      const r = attempt(cfg, rnd);
      if (r) return r;
    }
  }
  throw new Error(`generator exhausted for ${seedKey}`);
}

/** Deterministic daily puzzle. `weekday` = UTC weekday of the puzzle date. */
export function generateDaily(dayNumber: number, weekday: number): Generated {
  const cfg = WEEK[weekday]!;
  return generateWith(cfg, CURATED[dayNumber] ?? `untrodden:v1:${dayNumber}`);
}
