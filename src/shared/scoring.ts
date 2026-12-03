export type Tier = 'Trailblazer' | 'Wayfinder' | 'Scout' | 'Wanderer';

export const points = (footfall: number) => Math.round(100 / Math.max(1, footfall));

export function tierFor(footfall: number, travellers: number): Tier {
  if (footfall <= 1) return 'Trailblazer';
  const share = footfall / Math.max(1, travellers);
  if (share <= 0.05) return 'Wayfinder';
  if (share <= 0.25) return 'Scout';
  return 'Wanderer';
}

const TITLES: [number, string][] = [
  [40, 'Lakewalker'],
  [15, 'Cartographer'],
  [5, 'Trailblazer'],
  [1, 'Pathfinder'],
  [0, 'Wanderer'],
];

/** Lifetime flair title from trailblaze count + streak. */
export function titleFor(trailblazes: number, streak: number): string {
  const t = TITLES.find(([min]) => trailblazes >= min)![1];
  return streak >= 3 ? `${t} · 🔥${streak}` : t;
}

export type Streak = { streak: number; best: number; lastDay: number };

export function updateStreak(s: Streak, day: number): Streak {
  let streak = s.streak;
  if (s.lastDay === day) return s;
  streak = s.lastDay === day - 1 ? streak + 1 : 1;
  return { streak, best: Math.max(s.best, streak), lastDay: day };
}

/** What the streak looks like today (broken if the last play was before yesterday). */
export const liveStreak = (s: Streak, today: number) => (s.lastDay >= today - 1 ? s.streak : 0);

/** Per-user points for a closed day. locks: userId -> route. */
export function finalize(locks: Record<string, string>) {
  const counts = new Map<string, number>();
  for (const r of Object.values(locks)) counts.set(r, (counts.get(r) ?? 0) + 1);
  return Object.entries(locks).map(([userId, route]) => {
    const footfall = counts.get(route)!;
    return { userId, route, footfall, points: points(footfall), blazed: footfall === 1 };
  });
}
