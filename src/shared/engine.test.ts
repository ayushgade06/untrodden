import { assert, test } from 'vitest';
import { applyRoute, enumerateSolutions, isSolution, legalMoves, shortestPath, slide, validShape, type Puzzle } from './engine';

// Build from rows; S = start, G = goal (both ice).
function mk(rows: string[], k: number): Puzzle {
  const w = rows[0]!.length;
  const flat = rows.join('');
  return { v: 1, w, h: rows.length, grid: flat.replace(/[SG]/g, '.'), start: flat.indexOf('S'), goal: flat.indexOf('G'), k };
}

test('slide stops before rock', () => {
  const p = mk(['S..#.', '.....', '....G'], 2);
  assert.deepEqual(slide(p, p.start, 'R'), [1, 2]);
});
test('slide stops at edge', () => {
  const p = mk(['S....', '.....', '....G'], 2);
  assert.deepEqual(slide(p, p.start, 'D'), [5, 10]);
});
test('slide stops on snow', () => {
  const p = mk(['S.*..', '.....', '....G'], 2);
  assert.deepEqual(slide(p, p.start, 'R'), [1, 2]);
});
test('no movement when blocked', () => {
  const p = mk(['S#...', '.....', '....G'], 2);
  assert.deepEqual(slide(p, p.start, 'R'), []);
  assert.deepEqual(slide(p, p.start, 'U'), []);
});
test('passing over the goal does not stop', () => {
  const p = mk(['SG...', '.....', '.....'], 1);
  assert.deepEqual(slide(p, p.start, 'R'), [1, 2, 3, 4]);
  assert.equal(isSolution(p, 'R'), false);
});
test('blocked move reported', () => {
  const p = mk(['S#...', '.....', '....G'], 2);
  assert.deepEqual(applyRoute(p, 'R'), { ok: false, at: 0, reason: 'blocked' });
});
test('revisit ban (including start)', () => {
  const p = mk(['S....', '.....', '....G'], 3);
  const r = applyRoute(p, 'RL');
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.reason, 'revisit');
});
test('early goal', () => {
  const p = mk(['S...#', '.....', '...G#'], 3);
  // R → (3,0); D → (3,2) = goal in 2 < 3
  const r = applyRoute(p, 'RD');
  assert.equal(!r.ok && r.reason, 'early');
});
test('moves after goal are "ended"', () => {
  const p = mk(['S...#', '.....', '...G#'], 3);
  const r = applyRoute(p, 'RDL');
  assert.equal(!r.ok && r.reason, 'ended');
});
test('exact K solution', () => {
  const p = mk(['S...#', '.....', '...G#'], 2);
  assert.equal(isSolution(p, 'RD'), true);
  assert.equal(isSolution(p, 'R'), false);
});
test('syntax rejects junk', () => {
  const p = mk(['S...#', '.....', '...G#'], 2);
  assert.equal(!applyRoute(p, 'RX').ok, true);
});
test('legal moves exclude revisits and stop at goal', () => {
  const p = mk(['S...#', '.....', '...G#'], 2);
  const m = legalMoves(p, [p.start]).map((x) => x.dir).sort();
  assert.deepEqual(m, ['D', 'R']);
  assert.deepEqual(legalMoves(p, [p.start, 3, p.goal]), []);
});
test('enumeration is exhaustive and all solutions verify', () => {
  const p = mk(['S...#', '.....', '...G#'], 2);
  assert.deepEqual(enumerateSolutions(p).sort(), ['DR', 'RD']);
  const q = mk(['S....', '..#..', '.....', '#...G', '.....'], 4);
  const sols = enumerateSolutions(q);
  for (const s of sols) assert.equal(isSolution(q, s), true);
  // brute force cross-check
  const all: string[] = [];
  const rec = (s: string) => { if (s.length === 4) { if (isSolution(q, s)) all.push(s); return; } for (const d of 'UDLR') rec(s + d); };
  rec('');
  assert.deepEqual([...sols].sort(), all.sort());
});
test('shortest path', () => {
  const p = mk(['S...#', '.....', '...G#'], 5);
  assert.equal(shortestPath(p), 2);
});
test('validShape', () => {
  const p = mk(['S...#', '.....', '...G#', '.....'], 3);
  assert.equal(validShape(p), true);
  assert.equal(validShape({ ...p, grid: p.grid.replace('.', 'x') }), false);
  assert.equal(validShape({ ...p, goal: p.start }), false);
  assert.equal(validShape({ ...p, k: 12 }), false);
});
test('enumerating a 7x9 K=8 board is fast', () => {
  const p: Puzzle = { v: 1, w: 7, h: 9, grid: '.'.repeat(63).split('').map((c, i) => (i % 11 === 5 ? '#' : i % 17 === 3 ? '*' : c)).join(''), start: 0, goal: 62, k: 8 };
  const t = performance.now();
  enumerateSolutions(p, 100000);
  assert.ok(performance.now() - t < 200);
});
