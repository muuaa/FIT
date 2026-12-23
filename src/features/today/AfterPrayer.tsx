/**
 * What goes with a prayer you've just ticked on Home: its sunnah, the azkar after it, and the azkar or
 * Witr that belong to that time. The ticks are the same ones as on the Islam page.
 */
import { BookOpen, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { useIslamDay } from '@/features/islam/IslamPage';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { PRAYERS, type PrayerKey } from '@/lib/islam';
import { ISTIGHFAR, ISTIGHFAR_TIMES, istighfarDone, istighfarSaid, setIstighfar } from '@/lib/istighfar';
import type { IslamDay } from '@/types/db';

type Patch = Partial<Omit<IslamDay, 'by' | 'date'>>;

export interface PrayerExtra {
  id: string;
  title: string;
  sub: string;
  on: boolean;
  /** Where to read it in the app. */
  read?: string;
  /** Said a number of times: tapping the row counts one (`set` ticks them all at once). */
  count?: { ar: string; n: number; of: number; add: (day: Patch | undefined) => Patch };
  /** The change that ticks (or unticks) it, on top of the day as it is. */
  set: (day: Patch | undefined, on: boolean) => Patch;
}

/** The regular sunnah of each prayer: twelve rak'ahs a day (at-Tirmidhi 415, sahih). Asr has none. */
const RAKAHS: Partial<Record<PrayerKey, string>> = {
  fajr: '2 rak’ahs before it',
  dhuhr: '4 rak’ahs before it, 2 after',
  maghrib: '2 rak’ahs after it',
  isha: '2 rak’ahs after it',
};
/** After Jumu'ah: four (Muslim 881), or two at home (al-Bukhari 937). */
const JUMUAH_RAKAHS = '4 rak’ahs after it, or 2 at home';

/** The things to ask about after a prayer, in the order they're done. */
export function prayerExtras(prayer: PrayerKey, day: IslamDay | undefined, jumuah: boolean): PrayerExtra[] {
  const out: PrayerExtra[] = [];
  const azkarSet = (set: 'morning' | 'evening', title: string, sub: string) =>
    out.push({
      id: set,
      title: t(title),
      sub: t(sub),
      on: Boolean(day?.azkar?.[set]),
      read: `/islam/azkar/${set}`,
      // One tick covers waking up and the morning azkar together, as on the Islam page.
      set: (d, on) => ({ azkar: { ...(d?.azkar ?? {}), [set]: on, ...(set === 'morning' ? { wakeup: on } : {}) } }),
    });

  const rakahs = jumuah && prayer === 'dhuhr' ? JUMUAH_RAKAHS : RAKAHS[prayer];
  if (rakahs)
    out.push({
      id: 'sunnah',
      title: t('Sunnah prayer'),
      sub: t(rakahs),
      on: Boolean(day?.sunnah?.[prayer]),
      set: (d, on) => ({ sunnah: { ...(d?.sunnah ?? {}), [prayer]: on } }),
    });
  out.push({
    id: 'azkar',
    title: t('Azkar after prayer'),
    sub: t('Right after the salam'),
    on: Boolean(day?.afterAzkar?.[prayer]),
    read: `/islam/azkar/prayer?p=${prayer}`,
    set: (d, on) => ({ afterAzkar: { ...(d?.afterAzkar ?? {}), [prayer]: on } }),
  });
  out.push({
    id: 'istighfar',
    title: t('Istighfar'),
    sub: t('Your own count · tap to count'),
    on: istighfarDone(day, prayer),
    count: { ar: ISTIGHFAR, n: istighfarSaid(day, prayer), of: ISTIGHFAR_TIMES, add: (d) => setIstighfar(d, prayer, istighfarSaid(d, prayer) + 1) },
    set: (d, on) => setIstighfar(d, prayer, on ? ISTIGHFAR_TIMES : 0),
  });
  if (prayer === 'fajr') azkarSet('morning', 'Morning azkar', 'With the wake up azkar');
  // Between Asr and Maghrib is their preferred time; Maghrib shows them again in case they weren't said.
  if (prayer === 'asr') azkarSet('evening', 'Evening azkar', 'Best before Maghrib');
  if (prayer === 'maghrib') azkarSet('evening', 'Evening azkar', 'If not said after Asr');
  if (prayer === 'isha')
    out.push({ id: 'witr', title: t('Witr'), sub: t('Any time from Isha until Fajr'), on: Boolean(day?.witr), set: (_, on) => ({ witr: on }) });
  return out;
}

/** `date` and `prayer` stay the ones that were ticked, even if the next prayer comes in meanwhile. */
export function AfterPrayerSheet({ date, prayer, jumuah, onClose }: { date: string; prayer: PrayerKey; jumuah: boolean; onClose: () => void }) {
  const { mine, update } = useIslamDay(date);
  const items = prayerExtras(prayer, mine, jumuah);
  const left = items.filter((x) => !x.on);
  const name = jumuah && prayer === 'dhuhr' ? t('Jumu’ah') : t(PRAYERS.find((p) => p.key === prayer)!.label);
  return (
    <Sheet
      open
      onClose={onClose}
      title={t('With your {prayer}', { prayer: name })}
      footer={
        <div className="flex gap-2">
          {left.length > 1 && (
            <Button
              size="lg"
              className="flex-1"
              onClick={() => {
                tick();
                update(left.reduce<Patch>((patch, x) => ({ ...patch, ...x.set({ ...mine, ...patch }, true) }), {}));
              }}
            >
              {t('Did them all')}
            </Button>
          )}
          <Button size="lg" variant="primary" accent="var(--color-islam)" className="flex-1" onClick={onClose}>
            {t('Done')}
          </Button>
        </div>
      }
    >
      <p className="mb-3 text-sm text-ink-2">{left.length ? t('Tick what you did, or come back later.') : t('May Allah accept it from you.')}</p>
      <ul className="space-y-2">
        {items.map((x) => x.count ? (
          <li key={x.id} className={cn('flex items-stretch rounded-2xl', x.on ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.06]')}>
            <button
              type="button"
              aria-pressed={x.on}
              aria-label={x.title}
              onClick={() => {
                tick();
                update(x.set(mine, !x.on));
              }}
              className="press grid shrink-0 place-items-center ps-3.5 pe-3"
            >
              <span className={cn('grid size-7 place-items-center rounded-full', x.on ? 'bg-islam text-bg' : 'border-2 border-white/30')}>
                {x.on && <Check size={16} strokeWidth={3} className="animate-pop" />}
              </span>
            </button>
            <button
              type="button"
              disabled={x.on}
              aria-label={t('Count {name}: {n} of {of}', { name: x.title, n: x.count.n, of: x.count.of })}
              onClick={() => {
                tick();
                update(x.count!.add(mine));
              }}
              className="press flex min-w-0 flex-1 items-center gap-3 py-2.5 pe-3.5 text-start"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-quran text-[17px] leading-[1.75]" lang="ar" dir="rtl">
                  {x.count.ar}
                </span>
                <span className="block text-[13px] text-ink-2">{x.sub}</span>
              </span>
              <span className={cn('tabular grid h-11 min-w-14 shrink-0 place-items-center rounded-full px-2.5 text-sm font-semibold text-islam', !x.on && 'bg-white/[0.08]')}>
                {x.count.n}/{x.count.of}
              </span>
            </button>
          </li>
        ) : (
          <li key={x.id} className={cn('flex items-center rounded-2xl', x.on ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.06]')}>
            <button
              type="button"
              aria-pressed={x.on}
              onClick={() => {
                tick();
                update(x.set(mine, !x.on));
              }}
              className="press flex min-h-16 min-w-0 flex-1 items-center gap-3 px-3.5 py-2.5 text-start"
            >
              <span className={cn('grid size-7 shrink-0 place-items-center rounded-full', x.on ? 'bg-islam text-bg' : 'border-2 border-white/30')}>
                {x.on && <Check size={16} strokeWidth={3} className="animate-pop" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold">{x.title}</span>
                <span className="block text-[13px] text-ink-2">{x.sub}</span>
              </span>
            </button>
            {x.read && !x.on && (
              <Link
                to={x.read}
                aria-label={t('Read {set}', { set: x.title })}
                className="press me-2 flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-sm font-semibold text-islam"
              >
                <BookOpen size={16} /> {t('Read')}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
