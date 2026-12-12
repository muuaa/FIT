/**
 * The daily wird & duaa: Astaghfirullah and salawat on the Prophet ﷺ 100 times each, four daily duas, and a
 * part of the Quran (listened to, read or memorized). When all four are done, "Wird & duaa" is done; ticking "Wird & duaa" itself (as a habit)
 * ticks all four.
 */
import type { IslamDay, WirdKey, WirdQuran } from '@/types/db';

type Day = Pick<IslamDay, 'wird' | 'wirdItems' | 'wirdQuran' | 'wirdDuas' | 'counts'>;

export const WIRD_TIMES = 100;

export const WIRD_ZIKR: { key: 'istighfar' | 'salawat'; ar: string; title: string; emoji: string }[] = [
  { key: 'istighfar', ar: 'أستغفر الله', title: 'Astaghfirullah', emoji: '🤲' },
  { key: 'salawat', ar: 'اللهم صلِّ وسلم على نبينا محمد', title: 'Salawat on the Prophet ﷺ', emoji: '🕊️' },
];

/** The daily duas: the Duaa part is done once all are said. */
export const WIRD_DUAS: { id: string; ar: string }[] = [
  { id: 'rizq', ar: 'اللهم وسّع لي في رزقي، وبارك لي في أهلي ومالي' },
  { id: 'halal', ar: 'اللهم اغنني بحلالك عن حرامك، وبفضلك عمّن سواك' },
  { id: 'salihin', ar: 'اللهم اجعلني من عبادك الصالحين، ووفقني لما تحب وترضى' },
  { id: 'khatima', ar: 'اللهم ارزقني حسن الخاتمة، واجعلني من الذين لا خوف عليهم ولا هم يحزنون' },
];

/** Tick or untick one dua; the Duaa part follows. */
export function wirdDua(d: Day | undefined, id: string, on: boolean): Partial<Day> {
  const wirdDuas = { ...(d?.wirdDuas ?? {}), [id]: on };
  return { ...wirdSet(d, 'duaa', WIRD_DUAS.every((x) => wirdDuas[x.id])), wirdDuas };
}

export const WIRD_QURAN: { key: WirdQuran; title: string; ar: string; emoji: string }[] = [
  { key: 'listen', title: 'Listen', ar: 'استماع', emoji: '🎧' },
  { key: 'read', title: 'Read', ar: 'قراءة', emoji: '📖' },
  { key: 'memorize', title: 'Memorize', ar: 'حفظ', emoji: '🧠' },
];

export const WIRD_KEYS: WirdKey[] = ['istighfar', 'salawat', 'duaa', 'quran'];

export const wirdCountKey = (k: WirdKey) => `wird.${k}`;

/** How many of the four are done. */
export function wirdDoneCount(d: Day | undefined): number {
  if (!d) return 0;
  // An old day ticked as a whole (before the four existed) counts as all done.
  if (d.wird && !d.wirdItems) return WIRD_KEYS.length;
  return WIRD_KEYS.filter((k) => d.wirdItems?.[k]).length;
}

/** Tick or untick one of the four; "Wird & duaa" follows (done once all four are). */
export function wirdSet(d: Day | undefined, key: WirdKey, on: boolean, extra: Partial<Day> = {}): Partial<Day> {
  const base = d?.wird && !d.wirdItems ? Object.fromEntries(WIRD_KEYS.map((k) => [k, true])) : (d?.wirdItems ?? {});
  const wirdItems = { ...base, [key]: on };
  return { ...extra, wirdItems, wird: WIRD_KEYS.every((k) => wirdItems[k]) };
}

/** Tick or untick all four at once (the "Wird & duaa" habit). */
export function wirdAll(on: boolean): Partial<Day> {
  return { wird: on, wirdItems: Object.fromEntries(WIRD_KEYS.map((k) => [k, on])), wirdDuas: Object.fromEntries(WIRD_DUAS.map((x) => [x.id, on])) };
}
