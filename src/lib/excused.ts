/**
 * On period days prayer isn't required: prayer habits (Duha) aren't due, so they never count as
 * missed and streaks carry on. Uses the period days of whoever is on screen.
 */
import { setExcusedCheck } from './life';
import { all } from './localDb';

/** Habits that are prayers (the Islam tab's Duha). */
export const PRAYER_HABIT_IDS = new Set(['notion-habit-duha']);

export function onPeriod(date: string): boolean {
  return all('period_days').some((r) => r.date === date);
}

setExcusedCheck((h, date) => PRAYER_HABIT_IDS.has(h.id) && onPeriod(date));
