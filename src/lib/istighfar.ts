/**
 * The istighfar said with every prayer, counted for each prayer on its own (Home's after-prayer list and the
 * Islam page share it). The wording is Mustafa's choice: the narrated one (Abu Dawud 1517, at-Tirmidhi 3577,
 * sahih) is without "al-ʿAzim", which al-Albani took to be a copyist's addition. Saying it 15 times after the
 * prayer isn't narrated either, so it's shown as your own count and stays out of the after-prayer azkar.
 */
import type { IslamDay } from '@/types/db';
import type { PrayerKey } from './islam';

type Day = { counts?: IslamDay['counts'] } | undefined;

export const ISTIGHFAR = 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَٰهَ إِلَّا هُوَ الْحَيَّ الْقَيُّومَ وَأَتُوبُ إِلَيْهِ';
export const ISTIGHFAR_TIMES = 15;

const keyOf = (prayer: PrayerKey) => `istighfar-${prayer}`;

export const istighfarSaid = (day: Day, prayer: PrayerKey) => Math.min(ISTIGHFAR_TIMES, day?.counts?.[keyOf(prayer)] ?? 0);
export const istighfarDone = (day: Day, prayer: PrayerKey) => istighfarSaid(day, prayer) >= ISTIGHFAR_TIMES;

/** The change that sets how many were said with a prayer. */
export const setIstighfar = (day: Day, prayer: PrayerKey, n: number): Pick<IslamDay, 'counts'> => ({
  counts: { ...(day?.counts ?? {}), [keyOf(prayer)]: Math.max(0, Math.min(ISTIGHFAR_TIMES, n)) },
});
