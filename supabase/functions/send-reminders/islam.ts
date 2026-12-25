/**
 * What the Islam reminders (prayer times, azkar, Friday) send on a day. Shared by the reminder server
 * and the app (Home's reminders list), so both agree. Pure, no imports: runs in the browser and in Deno.
 */

export type IslamKind = 'prayer' | 'azkar' | 'friday';

/** The ticks of a day that say one of these is done. */
export interface IslamTicks {
  prayers?: Record<string, boolean | undefined>;
  azkar?: Record<string, boolean | undefined>;
  kahf?: boolean;
  friday?: Record<string, boolean | undefined>;
}

export interface IslamEvent {
  /** Unique in a day; the notification's tag is `islam-<key>`. */
  key: string;
  /** When it goes off, "HH:MM". */
  time: string;
  title: string;
  body: string;
  url: string;
  done: (day: IslamTicks) => boolean;
}

export const PRAYER_NAMES: Record<string, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (min: number) => `${pad(Math.floor((((min % 1440) + 1440) % 1440) / 60))}:${pad((((min % 1440) + 1440) % 1440) % 60)}`;
const ampm = (min: number) => {
  const h = Math.floor(min / 60) % 24;
  return `${h % 12 || 12}:${pad(min % 60)} ${h < 12 ? 'AM' : 'PM'}`;
};
const isTime = (x: unknown): x is string => typeof x === 'string' && /^\d\d:\d\d$/.test(x);

/** `t`: that day's prayer times in minutes after midnight. `jumuah`: goes to Jumu'ah (see islam/jumuah). */
export function islamEvents(
  kind: string,
  opts: Record<string, unknown> | null | undefined,
  t: Record<'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', number>,
  wd: number,
  jumuah: boolean,
): IslamEvent[] {
  const o = opts ?? {};
  const out: IslamEvent[] = [];
  if (kind === 'prayer') {
    const before = Math.max(0, Math.min(60, Number(o.before ?? 0) || 0));
    const list = Array.isArray(o.prayers) ? (o.prayers as string[]) : Object.keys(PRAYER_NAMES);
    for (const k of list) {
      const at = t[k as keyof typeof t];
      if (at === undefined || !PRAYER_NAMES[k]) continue;
      const name = wd === 5 && k === 'dhuhr' && jumuah ? 'Jumu’ah' : PRAYER_NAMES[k];
      out.push({
        key: `p-${k}`,
        time: hhmm(at - before),
        title: before ? `🕌 ${name} in ${before} min` : `🕌 ${name} · ${ampm(at)}`,
        body: before ? `${name} is at ${ampm(at)}.` : `It’s time for ${name}.`,
        url: '/FIT/islam',
        done: (d) => Boolean(d.prayers?.[k]),
      });
    }
  }
  if (kind === 'azkar') {
    if (o.morning !== false)
      out.push({ key: 'a-morning', time: hhmm(Math.min(t.fajr + 30, t.sunrise - 10)), title: '🌅 Morning azkar', body: 'Start your day with the morning remembrance.', url: '/FIT/islam/azkar/morning', done: (d) => Boolean(d.azkar?.morning) });
    if (o.evening !== false)
      out.push({ key: 'a-evening', time: hhmm(t.asr + 30), title: '🌇 Evening azkar', body: 'The evening remembrance, before Maghrib.', url: '/FIT/islam/azkar/evening', done: (d) => Boolean(d.azkar?.evening) });
    if (isTime(o.sleep))
      out.push({ key: 'a-sleep', time: o.sleep, title: '🌙 Before sleep', body: 'Ayat al-Kursi, the last verses of al-Baqarah and the sleep azkar.', url: '/FIT/islam/azkar/sleep', done: (d) => Boolean(d.azkar?.sleep) });
  }
  if (kind === 'friday' && wd === 5) {
    if (o.jumuah !== false && jumuah)
      out.push({ key: 'f-jumuah', time: hhmm(t.dhuhr - 75), title: '🕌 Jumu’ah today', body: `Ghusl, best clothes and go early. Khutbah around ${ampm(t.dhuhr)}.`, url: '/FIT/islam', done: (d) => Boolean(d.friday?.early) });
    if (o.kahf !== false)
      out.push({ key: 'f-kahf', time: isTime(o.kahf) ? o.kahf : '10:00', title: '📖 Surah Al-Kahf', body: 'It’s Friday: read Surah Al-Kahf and send lots of salawat on the Prophet ﷺ.', url: '/FIT/islam', done: (d) => Boolean(d.kahf) });
    if (o.dua !== false)
      out.push({ key: 'f-dua', time: hhmm(t.maghrib - 60), title: '🤲 The last hour of Friday', body: `Until Maghrib at ${ampm(t.maghrib)}: make du’a, it’s the hour that’s answered.`, url: '/FIT/islam', done: (d) => Boolean(d.friday?.dua) });
  }
  return out;
}
