// Calendar math in an IANA timezone, using Intl only.
export type Period = { from: Date; to: Date; label: string };

function offsetMs(utcMs: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(new Date(utcMs)).map((x) => [x.type, +x.value]),
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}

/** UTC instant of local midnight for y-m-d (month 1-based; overflow normalised). */
export function localMidnight(y: number, m: number, d: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d);
  let t = guess - offsetMs(guess, tz);
  t = guess - offsetMs(t, tz);
  return new Date(t);
}

export function localYmd(now: Date, tz: string): { y: number; m: number; d: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now).map((x) => [x.type, +x.value]),
  );
  return { y: p.year, m: p.month, d: p.day };
}

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
export const PRESETS = ["today", "yesterday", "last_7_days", "last_30_days", "this_month", "last_month"] as const;

/** Half-open [from, to) period. Spec: docs/ai-orchestration.md §2. */
export function resolvePeriod(spec: string, now: Date, tz: string): Period {
  const { y, m, d } = localYmd(now, tz);
  const mid = (yy: number, mm: number, dd: number) => localMidnight(yy, mm, dd, tz);
  switch (spec) {
    case "today": return { from: mid(y, m, d), to: mid(y, m, d + 1), label: `Today (${iso(y, m, d)})` };
    case "yesterday": return { from: mid(y, m, d - 1), to: mid(y, m, d), label: `Yesterday (${iso(y, m, d - 1)})` };
    case "last_7_days": return { from: mid(y, m, d - 6), to: mid(y, m, d + 1), label: `Last 7 days (${iso(y, m, d - 6)} to ${iso(y, m, d)})` };
    case "last_30_days": return { from: mid(y, m, d - 29), to: mid(y, m, d + 1), label: `Last 30 days (${iso(y, m, d - 29)} to ${iso(y, m, d)})` };
    case "this_month": return { from: mid(y, m, 1), to: mid(y, m + 1, 1), label: `This month (${iso(y, m, 1).slice(0, 7)})` };
    case "last_month": return { from: mid(y, m - 1, 1), to: mid(y, m, 1), label: `Last month (${iso(y, m - 1, 1).slice(0, 7)})` };
  }
  const r = /^(\d{4})-(\d{2})-(\d{2})\.\.(\d{4})-(\d{2})-(\d{2})$/.exec(spec);
  if (!r) throw new Error(`Unknown period "${spec}"`);
  const [a, b] = [Date.UTC(+r[1], +r[2] - 1, +r[3]), Date.UTC(+r[4], +r[5] - 1, +r[6])];
  if (isNaN(a) || isNaN(b) || b < a || (b - a) / 864e5 > 366) throw new Error(`Invalid date range "${spec}"`);
  return { from: mid(+r[1], +r[2], +r[3]), to: mid(+r[4], +r[5], +r[6] + 1), label: `${r[1]}-${r[2]}-${r[3]} to ${r[4]}-${r[5]}-${r[6]}` };
}
