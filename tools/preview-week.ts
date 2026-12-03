// Usage: npx tsx tools/preview-week.ts <epoch YYYY-MM-DD> <fromDay> <count>
import { generateDaily, WEEK } from '../src/shared/generator';
import { dateOfDay, prettyDate, weekdayOf } from '../src/shared/calendar';
import { routeCells, shortestPath } from '../src/shared/engine';

const [epoch = new Date().toISOString().slice(0, 10), from = '1', count = '14'] = process.argv.slice(2);
for (let n = Number(from); n < Number(from) + Number(count); n++) {
  const date = dateOfDay(n, epoch);
  const t = performance.now();
  const { puzzle: p, solutions } = generateDaily(n, weekdayOf(date));
  const ms = (performance.now() - t).toFixed(0);
  console.log(`\n#${n} ${prettyDate(date)} · ${WEEK[weekdayOf(date)]!.label} · ${p.w}x${p.h} K=${p.k} · ${solutions.length} routes · shortest ${shortestPath(p)} · ${ms}ms`);
  for (let y = 0; y < p.h; y++) {
    let row = '  ';
    for (let x = 0; x < p.w; x++) {
      const i = y * p.w + x;
      row += i === p.start ? 'S ' : i === p.goal ? 'G ' : p.grid[i] === '#' ? '█ ' : p.grid[i] === '*' ? '* ' : '· ';
    }
    console.log(row);
  }
  const dist = (r: string) => {
    const c = routeCells(p, r);
    let d = 0;
    for (let i = 1; i < c.length; i++) d += Math.abs((c[i]! % p.w) - (c[i - 1]! % p.w)) + Math.abs(Math.floor(c[i]! / p.w) - Math.floor(c[i - 1]! / p.w));
    return d;
  };
  const firsts = new Map<string, number>();
  for (const s of solutions) firsts.set(s[0]!, (firsts.get(s[0]!) ?? 0) + 1);
  console.log(`  obvious: ${[...solutions].sort((a, b) => dist(a) - dist(b)).slice(0, 3).join(' ')} · first moves ${[...firsts].map(([d, c]) => `${d}:${c}`).join(' ')}`);
}
