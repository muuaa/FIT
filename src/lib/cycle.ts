/**
 * Cycle maths: periods from logged days, average cycle and period length, and estimates for the
 * coming months (period, fertile window, ovulation). Estimates only, never medical advice.
 */
import { addDays, parseISODate } from './date';

export const dayDiff = (a: string, b: string) => Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);

export const DEFAULT_CYCLE = 28;
export const DEFAULT_PERIOD = 5;

export interface Period {
  start: string;
  end: string;
  days: number;
}

export interface CycleStats {
  periods: Period[];
  /** First day of each period, oldest first. */
  starts: string[];
  /** Average cycle length (days). */
  cycleLen: number;
  /** Average period length (days). */
  periodLen: number;
  /** Recent cycle lengths, oldest first. */
  lengths: number[];
  /** Days between the shortest and longest recent cycle (lower = more regular). */
  variation: number;
  /** Enough cycles logged for the averages to be her own (otherwise her settings are used). */
  own: boolean;
}

/** Logged period days grouped into periods (days at most 2 apart are the same period). */
export function periodsOf(dates: string[], today: string): Period[] {
  const list = [...new Set(dates)].filter((d) => d <= today).sort();
  const out: Period[] = [];
  for (const d of list) {
    const last = out[out.length - 1];
    if (last && dayDiff(last.end, d) <= 2) {
      last.end = d;
      last.days = dayDiff(last.start, d) + 1;
    } else out.push({ start: d, end: d, days: 1 });
  }
  return out;
}

export function cycleStats(dates: string[], today: string, defaults: { cycle?: number; period?: number } = {}): CycleStats {
  const periods = periodsOf(dates, today);
  const starts = periods.map((p) => p.start);
  const lengths = starts
    .map((s, i) => (i ? dayDiff(starts[i - 1], s) : 0))
    .slice(1)
    .filter((g) => g >= 18 && g <= 45)
    .slice(-6);
  // A period still going on today isn't finished: don't count its length yet.
  const done = periods.filter((p) => dayDiff(p.end, today) > 1).map((p) => p.days).filter((n) => n >= 2 && n <= 10).slice(-6);
  const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  return {
    periods,
    starts,
    cycleLen: lengths.length ? avg(lengths) : (defaults.cycle ?? DEFAULT_CYCLE),
    periodLen: done.length ? avg(done) : (defaults.period ?? DEFAULT_PERIOD),
    lengths,
    variation: lengths.length >= 2 ? Math.max(...lengths) - Math.min(...lengths) : 0,
    own: lengths.length >= 1,
  };
}

export type Phase = 'menstrual' | 'follicular' | 'fertile' | 'ovulation' | 'luteal';

export interface Forecast {
  /** Expected period days (not yet logged). */
  period: Set<string>;
  fertile: Set<string>;
  ovulation: Set<string>;
  /** Start of the next period. */
  next: string | null;
  /** Days until it (negative = late). */
  inDays: number | null;
  /** Today's day of the cycle (1 = first period day). */
  day: number | null;
}

/** The coming months, from the last period onwards. */
export function forecast(stats: CycleStats, today: string, months = 4): Forecast {
  const period = new Set<string>();
  const fertile = new Set<string>();
  const ovulation = new Set<string>();
  const last = stats.starts[stats.starts.length - 1];
  if (!last) return { period, fertile, ovulation, next: null, inDays: null, day: null };
  const L = stats.cycleLen;
  const next = addDays(last, L);
  const inDays = dayDiff(today, next);
  const count = Math.ceil((months * 31) / L) + 1;
  for (let k = 0; k <= count; k++) {
    // If the period is late, expect it from today on.
    const start = k === 0 ? last : addDays(inDays < 0 ? today : next, (k - 1) * L);
    if (k > 0) for (let i = 0; i < stats.periodLen; i++) period.add(addDays(start, i));
    const ov = addDays(start, L - 14);
    if (ov > (k === 0 ? last : start)) {
      ovulation.add(ov);
      for (let i = -5; i <= 1; i++) if (i !== 0) fertile.add(addDays(ov, i));
    }
  }
  return { period, fertile, ovulation, next: inDays < 0 ? today : next, inDays, day: dayDiff(last, today) + 1 };
}

/** The phase on a date (null before anything is logged). */
export function phaseOn(date: string, logged: Set<string>, stats: CycleStats, fc: Forecast): Phase | null {
  if (!stats.starts.length) return null;
  if (logged.has(date) || fc.period.has(date)) return 'menstrual';
  if (fc.ovulation.has(date)) return 'ovulation';
  if (fc.fertile.has(date)) return 'fertile';
  // Before or after this cycle's ovulation.
  const start = [...stats.starts].reverse().find((s) => s <= date) ?? stats.starts[0];
  const n = dayDiff(start, date) + 1;
  return n < stats.cycleLen - 14 ? 'follicular' : 'luteal';
}

/**
 * The period still going on today, if any: it carries on by itself (like Huawei Health) until it's
 * marked ended, up to the usual length. `endedOn` are the days a period was marked ended.
 */
export function ongoingPeriod(dates: string[], endedOn: string[], today: string, len: number): (Period & { len: number; day: number }) | null {
  const last = periodsOf(dates, today).pop();
  if (!last) return null;
  const day = dayDiff(last.start, today) + 1;
  if (day > len) return null;
  if (dayDiff(last.end, today) > 3) return null; // left for days: don't guess
  if (endedOn.some((d) => d > last.start)) return null;
  return { ...last, len, day };
}

/**
 * On a period on `date` (so prayer, and everything that comes with it, is excused): a period day is
 * logged, or a period that started is still going (it continues on its own until marked ended or
 * the usual length is reached, but the next day is only saved once that person opens the app).
 */
export function onPeriodOn(dates: string[], endedOn: string[], date: string, periodLen?: number): boolean {
  if (dates.includes(date)) return true;
  const past = dates.filter((d) => d < date);
  if (!past.length) return false;
  return Boolean(ongoingPeriod(past, endedOn, date, periodLen ?? cycleStats(past, date).periodLen));
}
