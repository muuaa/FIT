/**
 * Cycle maths: average cycle and period length, and estimates for the coming months (period, fertile
 * window, ovulation). Estimates only, never medical advice. What the reminder server needs too is in its period.ts.
 */
import { addDays } from './date';
import { dayDiff, type CycleStats } from '../../supabase/functions/send-reminders/period';

export * from '../../supabase/functions/send-reminders/period';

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
