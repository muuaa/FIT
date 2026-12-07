/**
 * When a custom reminder is due. Shared by the reminder server and the app (for the
 * "next reminders" preview), so both agree. Pure: dates are "YYYY-MM-DD", times "HH:MM".
 */

export type Repeat = 'once' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface CustomOpts {
  repeat?: Repeat;
  /** Every N days / weeks / months / years (1 = every). */
  every?: number;
  /** First day (and the day for "once" and "yearly"). */
  start?: string;
  /** Last day, or null for no end. */
  until?: string | null;
  /** Days of the month for "monthly"; -1 = the last day. */
  monthDays?: number[];
  /** Repeat through the day: every `mins` minutes from `from` to `to`, instead of fixed times. */
  interval?: { mins: number; from: string; to: string } | null;
  emoji?: string;
  note?: string;
}

const DAY = 86_400_000;
const ms = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
const lastOfMonth = (d: string) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();
const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const toHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Saturday-based week number, so "every 2 weeks" lines up with the app's weeks. */
const weekIndex = (d: string) => Math.floor((ms(d) / DAY + 5) / 7); // 1970-01-03 was a Saturday

/** Whether the reminder is on for this date (wd: 0 = Sunday). `days` is the weekly weekday list. */
export function dueOn(o: CustomOpts | null | undefined, days: number[], date: string, wd: number): boolean {
  const opts = o ?? {};
  // Older reminders: weekdays only (none = every day).
  if (!opts.repeat) return !days.length || days.includes(wd);
  const start = opts.start ?? date;
  if (date < start) return false;
  if (opts.until && date > opts.until) return false;
  const every = Math.max(1, Math.floor(opts.every ?? 1));
  switch (opts.repeat) {
    case 'once':
      return date === start;
    case 'daily':
      return daysBetween(start, date) % every === 0;
    case 'weekly':
      if (days.length && !days.includes(wd)) return false;
      if (!days.length && wd !== new Date(ms(start)).getUTCDay()) return false;
      return (weekIndex(date) - weekIndex(start)) % every === 0;
    case 'monthly': {
      const md = opts.monthDays?.length ? opts.monthDays : [+start.slice(8, 10)];
      const dom = +date.slice(8, 10);
      const last = lastOfMonth(date);
      // A day past the month's end (e.g. the 31st in April) falls on its last day.
      const hit = md.some((x) => (x === -1 ? dom === last : x === dom || (x > last && dom === last)));
      const months = (+date.slice(0, 4) - +start.slice(0, 4)) * 12 + (+date.slice(5, 7) - +start.slice(5, 7));
      return hit && months % every === 0;
    }
    case 'yearly': {
      const sameDay = date.slice(5) === start.slice(5) || (start.slice(5) === '02-29' && date.slice(5) === '02-28' && lastOfMonth(date) === 28);
      return sameDay && (+date.slice(0, 4) - +start.slice(0, 4)) % every === 0;
    }
  }
  return false;
}

/** The times it goes off on a day it's due. */
export function timesOn(o: CustomOpts | null | undefined, times: string[]): string[] {
  const iv = o?.interval;
  if (!iv || !(iv.mins > 0)) return [...times].sort();
  const out: string[] = [];
  const from = toMin(iv.from);
  let to = toMin(iv.to);
  if (to < from) to = from;
  for (let m = from; m <= to && out.length < 96; m += Math.max(5, iv.mins)) out.push(toHHMM(m));
  return out;
}

const addDay = (d: string, n: number) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);

/** The next few times it will go off, from `date`/`time` on (local). */
export function upcoming(o: CustomOpts | null | undefined, days: number[], times: string[], date: string, time: string, n = 3): { date: string; time: string }[] {
  const out: { date: string; time: string }[] = [];
  const list = timesOn(o, times);
  if (!list.length) return out;
  for (let i = 0; i < 800 && out.length < n; i++) {
    const d = addDay(date, i);
    if (o?.until && d > o.until) break;
    if (!dueOn(o, days, d, new Date(ms(d)).getUTCDay())) continue;
    for (const t of list) if ((i > 0 || t > time) && out.length < n) out.push({ date: d, time: t });
  }
  return out;
}
