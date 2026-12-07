/**
 * Prayer times on this phone, from a place and a calculation method (the maths is shared with the
 * reminders server). Times can differ by a minute or two from your local mosque's timetable.
 */
import { addDays, calendarToday, parseISODate } from './date';
import { DEFAULT_METHOD, METHODS, prayerMinutes, type PrayerPlace, type TimeKey } from '../../supabase/functions/send-reminders/prayer';

export { DEFAULT_METHOD, METHODS, type PrayerPlace, type TimeKey };
export type Times = Record<TimeKey, Date>;

/** Prayer times on a date (YYYY-MM-DD) at a place, in this phone's time zone. */
export function prayerTimes(date: string, place: PrayerPlace, methodKey = DEFAULT_METHOD, hanafi = false): Times {
  const [y, m, d] = date.split('-').map(Number);
  const tz = -new Date(y, m - 1, d, 12).getTimezoneOffset() / 60;
  const mins = prayerMinutes(date, place, tz, methodKey, hanafi);
  const base = parseISODate(date).getTime();
  const out = {} as Times;
  for (const k of Object.keys(mins) as TimeKey[]) out[k] = new Date(base + mins[k] * 60_000);
  return out;
}

/** Until Fajr it's still the previous day's prayers; this is the fallback time with no place set. */
const FALLBACK_FAJR_H = 5;

/**
 * The prayer day: from Fajr to the next Fajr, so prayers prayed after midnight (a late Isha,
 * Qiyam, Witr) count for the day you're still in.
 */
export function prayerDay(now: Date, place: PrayerPlace | null | undefined, method?: string, hanafi?: boolean): string {
  const real = calendarToday();
  const fajr = place ? prayerTimes(real, place, method, hanafi).fajr : new Date(parseISODate(real).getTime() + FALLBACK_FAJR_H * 3_600_000);
  return now < fajr ? addDays(real, -1) : real;
}
