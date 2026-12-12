/**
 * Religious habits are the same thing as the Islam tab's ticks: ticking one ticks the other, so
 * nothing is tracked twice. Each linked habit maps to a field of the day's IslamDay.
 */
import type { IslamDay } from '@/types/db';
import { wirdAll } from './wird';

type Day = Omit<IslamDay, 'by'>;

export interface IslamHabit {
  id: string;
  name: string;
  emoji: string;
  get: (d: Day | undefined) => boolean;
  set: (d: Day, on: boolean) => Partial<Day>;
}

export const ISLAM_HABITS: IslamHabit[] = [
  {
    id: 'notion-habit-morning',
    name: 'Wake up & morning azkar',
    emoji: '🌅',
    get: (d) => Boolean(d?.azkar.morning),
    set: (d, on) => ({ azkar: { ...d.azkar, morning: on, wakeup: on } }),
  },
  { id: 'notion-habit-duha', name: 'Duha', emoji: '☀️', get: (d) => Boolean(d?.duha), set: (_, on) => ({ duha: on }) },
  { id: 'notion-habit-evening', name: 'Evening azkar', emoji: '🌇', get: (d) => Boolean(d?.azkar.evening), set: (d, on) => ({ azkar: { ...d.azkar, evening: on } }) },
  { id: 'notion-habit-sleep', name: 'Before sleep azkar', emoji: '🌙', get: (d) => Boolean(d?.azkar.sleep), set: (d, on) => ({ azkar: { ...d.azkar, sleep: on } }) },
  { id: 'notion-habit-quran', name: 'Quran memorizing', emoji: '📖', get: (d) => Boolean(d?.quranToday), set: (_, on) => ({ quranToday: on }) },
  { id: 'notion-habit-wird', name: 'Wird & duaa', emoji: '📿', get: (d) => Boolean(d?.wird), set: (_, on) => wirdAll(on) },
];

export const islamHabit = (habitId: string) => ISLAM_HABITS.find((h) => h.id === habitId);

export const blankDay = (date: string): Day => ({ date, prayers: {}, azkar: {}, counts: {}, pages: 0, tasbih: 0, updated_at: '' });

/** The linked habits whose done-ness changed between two versions of a day. */
export function changedHabits(before: Day | undefined, after: Day): { id: string; on: boolean }[] {
  return ISLAM_HABITS.filter((h) => h.get(before) !== h.get(after)).map((h) => ({ id: h.id, on: h.get(after) }));
}
