/**
 * The daily wird & duaa: Astaghfirullah and salawat on the Prophet ﷺ 100 times each, the daily duas, and a
 * part of the Quran (listened to, read or memorized). When all four are done, "Wird & duaa" is done; ticking "Wird & duaa" itself (as a habit)
 * ticks all four.
 */
import type { IslamDay, QuranAmount, QuranUnit, WirdKey, WirdQuran } from '@/types/db';

type Day = Pick<IslamDay, 'wird' | 'wirdItems' | 'wirdQuran' | 'wirdQuranLog' | 'wirdDuas' | 'counts' | 'quranToday'>;

export const WIRD_TIMES = 100;

export const WIRD_ZIKR: { key: 'istighfar' | 'salawat'; ar: string; title: string; emoji: string }[] = [
  { key: 'istighfar', ar: 'أَسْتَغْفِرُ اللَّهَ', title: 'Astaghfirullah', emoji: '🤲' },
  { key: 'salawat', ar: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', title: 'Salawat on the Prophet ﷺ', emoji: '🕊️' },
];

/** The daily duas (fully voweled), with what each means and where it's from. The Duaa part is done once all are said. */
export const WIRD_DUAS: { id: string; ar: string; meaning: string; source?: string }[] = [
  {
    id: 'rizq',
    ar: 'اللَّهُمَّ وَسِّعْ لِي فِي رِزْقِي، وَبَارِكْ لِي فِي أَهْلِي وَمَالِي',
    meaning: 'O Allah, widen my provision, and bless me in my family and my wealth.',
  },
  {
    id: 'halal',
    ar: 'اللَّهُمَّ اكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ، وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ',
    meaning: 'O Allah, let what You made lawful suffice me over what You forbade, and by Your grace make me need no one but You.',
    source: 'Tirmidhi',
  },
  {
    id: 'salihin',
    ar: 'اللَّهُمَّ اجْعَلْنِي مِنْ عِبَادِكَ الصَّالِحِينَ، وَوَفِّقْنِي لِمَا تُحِبُّ وَتَرْضَى',
    meaning: 'O Allah, make me one of Your righteous servants, and guide me to what You love and are pleased with.',
  },
  {
    id: 'khatima',
    ar: 'اللَّهُمَّ ارْزُقْنِي حُسْنَ الْخَاتِمَةِ، وَاجْعَلْنِي مِنَ الَّذِينَ لَا خَوْفٌ عَلَيْهِمْ وَلَا هُمْ يَحْزَنُونَ',
    meaning: 'O Allah, grant me a good ending, and make me of those who have no fear and do not grieve.',
  },
  {
    id: 'dunya',
    ar: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
    meaning: 'Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.',
    source: 'Al-Baqarah 2:201',
  },
  {
    id: 'afw',
    ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ',
    meaning: 'O Allah, I ask You for pardon and well-being in this world and the Hereafter.',
    source: 'Ibn Majah',
  },
  {
    id: 'thabbit',
    ar: 'يَا مُقَلِّبَ الْقُلُوبِ، ثَبِّتْ قَلْبِي عَلَى دِينِكَ',
    meaning: 'O Turner of hearts, keep my heart firm upon Your religion.',
    source: 'Tirmidhi',
  },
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

/**
 * How the Quran is measured, by the Madani Mushaf: 604 pages, 30 juz, 60 hizb (two per juz), 240 quarters (rubʿ,
 * four per hizb), 6,236 verses. `pages` is about how many pages one unit is.
 */
export const QURAN_UNITS: { key: QuranUnit; one: string; many: string; ar: string; pages: number }[] = [
  { key: 'ayah', one: 'verse', many: 'verses', ar: 'آية', pages: 604 / 6236 },
  { key: 'half', one: 'half page', many: 'half pages', ar: 'نصف صفحة', pages: 0.5 },
  { key: 'page', one: 'page', many: 'pages', ar: 'صفحة', pages: 1 },
  { key: 'rub', one: 'quarter hizb', many: 'quarter hizbs', ar: 'ربع حزب', pages: 2.5 },
  { key: 'hizb', one: 'hizb', many: 'hizbs', ar: 'حزب', pages: 10 },
  { key: 'juz', one: 'juz', many: 'juz', ar: 'جزء', pages: 20 },
];

export const quranUnit = (k: QuranUnit) => QURAN_UNITS.find((u) => u.key === k)!;

/** "2 pages", "1 hizb", "½ page"… */
export function amountText(a: QuranAmount): string {
  const u = quranUnit(a.unit);
  if (a.unit === 'half' && a.n === 1) return '½ page';
  if (a.unit === 'half' && a.n % 2 === 0) return `${a.n / 2} ${a.n === 2 ? 'page' : 'pages'}`;
  if (a.unit === 'half') return `${Math.floor(a.n / 2)}½ pages`;
  return `${a.n} ${a.n === 1 ? u.one : u.many}`;
}

/** "2 pages · Al-Kahf · p. 293–294" */
export function amountLine(a: QuranAmount, surahName?: (n: number) => string): string {
  const parts = [amountText(a)];
  if (a.surah && surahName) parts.push(surahName(a.surah));
  if (a.page) {
    const last = a.unit === 'page' && a.n > 1 ? Math.min(604, a.page + a.n - 1) : a.unit === 'half' && a.n > 2 ? Math.min(604, a.page + Math.ceil(a.n / 2) - 1) : null;
    parts.push(last && last > a.page ? `p. ${a.page}–${last}` : `p. ${a.page}`);
  }
  return parts.join(' · ');
}

/** About how many pages (for "≈ 10 pages" next to a hizb). */
export const amountPages = (a: QuranAmount) => a.n * quranUnit(a.unit).pages;

/** About how many verses (for the memorization tracker): verses as they are, the rest by pages (6,236 ÷ 604 a page). */
export const amountAyahs = (a: QuranAmount | undefined) => (!a || a.n <= 0 ? 0 : a.unit === 'ayah' ? a.n : Math.round(amountPages(a) * (6236 / 604)));

/** The unit each way starts on. */
export const DEFAULT_UNIT: Record<WirdQuran, QuranUnit> = { listen: 'page', read: 'page', memorize: 'ayah' };

/**
 * Log how much you listened to, read or memorized today (n = 0 clears it). The Quran part is done once anything
 * is logged; memorizing also ticks "Quran memorizing".
 */
export function wirdQuranSet(d: Day | undefined, how: WirdQuran, amount: QuranAmount): Partial<Day> {
  const log = { ...(d?.wirdQuranLog ?? {}) };
  if (amount.n > 0) log[how] = amount;
  else delete log[how];
  const any = Object.values(log).some((a) => a && a.n > 0);
  const latest = amount.n > 0 ? how : (['memorize', 'read', 'listen'] as const).find((k) => log[k]);
  return {
    ...wirdSet(d, 'quran', any),
    wirdQuranLog: log,
    wirdQuran: latest,
    ...(how === 'memorize' ? { quranToday: amount.n > 0 } : {}),
  };
}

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
