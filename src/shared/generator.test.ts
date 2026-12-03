import { assert, test } from 'vitest';
import { generateDaily, WEEK } from './generator';
import { enumerateSolutions, shortestPath } from './engine';

test('365 days meet their weekday constraints, deterministically', () => {
  let max = 0;
  for (let n = 1; n <= 365; n++) {
    const wd = n % 7;
    const t = performance.now();
    const { puzzle, solutions } = generateDaily(n, wd);
    max = Math.max(max, performance.now() - t);
    const cfg = WEEK[wd]!;
    assert.equal(puzzle.k, cfg.k);
    assert.equal(puzzle.w * puzzle.h, cfg.w * cfg.h);
    assert.ok(solutions.length >= cfg.sol[0] && solutions.length <= cfg.sol[1], `day ${n}: ${solutions.length}`);
    assert.ok(shortestPath(puzzle) >= cfg.minShortest);
    assert.ok(new Set(solutions.map((s) => s[0])).size >= 2);
    assert.deepEqual(enumerateSolutions(puzzle).sort(), [...solutions].sort());
  }
  assert.deepEqual(generateDaily(42, 3), generateDaily(42, 3));
  assert.ok(max < 1500, `max gen ${max}ms`);
});
