const DAY = 86_400_000;

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const parse = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);

/** Day #1 is the epoch date (UTC). */
export const dayNumber = (now: Date, epoch: string) => Math.floor((now.getTime() - parse(epoch)) / DAY) + 1;
export const dateOfDay = (n: number, epoch: string) => isoDate(new Date(parse(epoch) + (n - 1) * DAY));
export const weekdayOf = (ymd: string) => new Date(parse(ymd)).getUTCDay();
export const nextResetAt = (now: Date) => new Date(Math.floor(now.getTime() / DAY) * DAY + DAY).toISOString();

/** "Thu Dec 10" */
export function prettyDate(ymd: string): string {
  const d = new Date(parse(ymd));
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  const mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  return `${wd} ${mo} ${d.getUTCDate()}`;
}

/** ISO week key, e.g. "2026-W50". */
export function isoWeek(ymd: string): string {
  const d = new Date(parse(ymd));
  const wd = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - wd);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const wk = Math.ceil(((d.getTime() - yearStart) / DAY + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}
