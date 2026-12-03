import { assert, test } from 'vitest';
import { finalize, liveStreak, points, tierFor, titleFor, updateStreak } from './scoring';
import { dayNumber, dateOfDay, isoWeek, nextResetAt, prettyDate, weekdayOf } from './calendar';

test('points', () => {
  assert.deepEqual([1, 2, 3, 10].map(points), [100, 50, 33, 10]);
});
test('tiers at boundaries', () => {
  assert.equal(tierFor(1, 500), 'Trailblazer');
  assert.equal(tierFor(5, 100), 'Wayfinder');
  assert.equal(tierFor(6, 100), 'Scout');
  assert.equal(tierFor(25, 100), 'Scout');
  assert.equal(tierFor(26, 100), 'Wanderer');
});
test('titles', () => {
  assert.equal(titleFor(0, 0), 'Wanderer');
  assert.equal(titleFor(1, 2), 'Pathfinder');
  assert.equal(titleFor(5, 3), 'Trailblazer · 🔥3');
  assert.equal(titleFor(40, 0), 'Lakewalker');
});
test('streak transitions', () => {
  let s = { streak: 0, best: 0, lastDay: 0 };
  s = updateStreak(s, 5); assert.deepEqual(s, { streak: 1, best: 1, lastDay: 5 });
  s = updateStreak(s, 6); assert.equal(s.streak, 2);
  s = updateStreak(s, 6); assert.equal(s.streak, 2);
  s = updateStreak(s, 9); assert.deepEqual(s, { streak: 1, best: 2, lastDay: 9 });
  assert.equal(liveStreak(s, 10), 1);
  assert.equal(liveStreak(s, 11), 0);
});
test('finalize', () => {
  const f = finalize({ a: 'RD', b: 'RD', c: 'LU' });
  assert.deepEqual(f.find((x) => x.userId === 'c'), { userId: 'c', route: 'LU', footfall: 1, points: 100, blazed: true });
  assert.equal(f.find((x) => x.userId === 'a')!.points, 50);
});
test('calendar', () => {
  assert.equal(dayNumber(new Date('2026-12-03T00:00:00Z'), '2026-12-03'), 1);
  assert.equal(dayNumber(new Date('2026-12-04T23:59:59Z'), '2026-12-03'), 2);
  assert.equal(dateOfDay(8, '2026-12-03'), '2026-12-10');
  assert.equal(weekdayOf('2026-12-10'), 4);
  assert.equal(prettyDate('2026-12-10'), 'Thu Dec 10');
  assert.equal(nextResetAt(new Date('2026-12-10T13:00:00Z')), '2026-12-11T00:00:00.000Z');
  assert.equal(isoWeek('2026-12-10'), '2026-W50');
  assert.equal(isoWeek('2027-01-01'), '2026-W53');
});
