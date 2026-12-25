/**
 * The top of Home: the next prayer in large type, the real sky of this moment, and today's five prayers in
 * one even row under it. When a prayer is due, one wide button ticks it.
 */
import { Check, ChevronRight, MapPin } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useTabs } from '@/components/layout/BottomNav';
import { paintStatusBar } from '@/components/layout/ground';
import { useIslamDay, usePeriodToday } from '@/features/islam/IslamPage';
import { useGoesToJumuah } from '@/features/islam/jumuah';
import { clock, inText, usePrayerTimes } from '@/features/islam/PrayerTimes';
import { usePrayerDay } from '@/hooks/useToday';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { calendarToday, parseISODate } from '@/lib/date';
import { locale, t } from '@/lib/i18n';
import { PRAYERS, type PrayerKey } from '@/lib/islam';
import type { Times } from '@/lib/prayerTimes';

import { AfterPrayerSheet, prayerExtras } from './AfterPrayer';
import { skyAt, sunHeight } from './sky';

/** Height of the strip of sky the sun crosses, and where the horizon is in it (shared with the backdrop). */
const ARC = 'clamp(72px, 12svh, 150px)';
const HORIZON = 0.86;
/** Header (56px) + headline (84px) above the strip. */
const ABOVE = 140;
const vars = { '--arc': ARC } as CSSProperties;

/** Without a prayer place the sky follows an ordinary day. */
function ordinaryDay(): Times {
  const at = (h: number, m: number) => {
    const d = parseISODate(calendarToday());
    d.setHours(h, m);
    return d;
  };
  return { fajr: at(5, 0), sunrise: at(6, 30), dhuhr: at(12, 15), asr: at(15, 20), maghrib: at(18, 0), isha: at(19, 20) };
}

/** 0 = the top of the strip, 1 = its bottom. At midday the sun still stays clear of the text above it. */
const yOf = (v: number) => (v >= 0 ? HORIZON - v * (HORIZON - 0.4) : HORIZON + 0.22 * Math.tanh(-v * 2.6));

// A fixed scatter of stars: [x%, y%, size].
const STARS = [
  [6, 30, 2], [14, 12, 1.5], [23, 44, 1.5], [31, 20, 2], [39, 8, 1.5], [46, 34, 1.5], [55, 16, 2.5],
  [63, 40, 1.5], [70, 24, 1.5], [77, 52, 2], [86, 34, 1.5], [93, 18, 2], [11, 60, 1.5], [90, 62, 1.5], [36, 62, 1.5],
];

export function SkyHero() {
  const day = usePrayerDay();
  const pt = usePrayerTimes(day);
  const { mine, update, canWrite } = useIslamDay(day);
  const period = usePeriodToday(day);
  const islamShown = useTabs().some((x) => x.to === '/islam');
  const jumuah = useGoesToJumuah() && parseISODate(day).getDay() === 5;
  const now = new Date();
  const times = pt.times ?? ordinaryDay();
  const prayers = Boolean(pt.times) && islamShown && !period.on;
  const sky = skyAt(now, times);

  const label = (k: PrayerKey) => (jumuah && k === 'dhuhr' ? t('Jumu’ah') : t(PRAYERS.find((p) => p.key === k)!.label));
  const next = prayers ? pt.next : null;
  const current = prayers ? [...PRAYERS].reverse().find((p) => times[p.key] <= now)?.key : undefined;
  const due = current && canWrite && !mine?.prayers?.[current] ? current : undefined;
  // Once it's ticked: its sunnah and azkar. They open by themselves, and wait here until they're done.
  const [asking, setAsking] = useState<{ date: string; prayer: PrayerKey; jumuah: boolean } | null>(null);
  const extras = current && canWrite && !due ? prayerExtras(current, mine, jumuah) : [];
  const extrasDone = extras.filter((e) => e.on).length;
  const ask = (prayer: PrayerKey) => setAsking({ date: day, prayer, jumuah });

  const from = times.fajr.getTime();
  const span = times.isha.getTime() - from;
  const x = (at: number) => 8 + ((at - from) / span) * 84;
  const nowMs = now.getTime();
  const sun = { v: sunHeight(nowMs, times), x: x(nowMs) };

  const date = parseISODate(calendarToday());
  const headline = next ? label(next.key as PrayerKey) : date.toLocaleDateString(locale(), { weekday: 'long' });
  const line = next
    ? t('in {in}, at {time}', { in: inText(next.inMin), time: clock(next.at) })
    : date.toLocaleDateString(locale(), { day: 'numeric', month: 'long' });

  return (
    <section aria-label={t('Your sky')} className="relative" style={vars}>
      <Link to={islamShown ? '/islam' : '/plan'} aria-label={`${headline}, ${line}`} className="absolute inset-0 z-[1] rounded-3xl" />
      <div className="pointer-events-none relative z-[2] h-[84px]">
        <h1 className="animate-page truncate pb-1 text-[50px] font-bold leading-[1.05] tracking-[-0.035em] text-white">{headline}</h1>
        <p className="animate-page tabular truncate text-[18px] font-semibold text-white">{line}</p>
      </div>
      <div className="pointer-events-none relative z-[2] -mx-4 md:mx-0" dir="ltr" style={{ height: 'var(--arc)' }}>
        {/* The sun, clipped by the horizon as it rises and sets */}
        {sun.v > -0.12 && (
          <div className="absolute inset-x-0 -top-24 overflow-hidden" style={{ height: `calc(var(--arc) * ${HORIZON} + 96px)` }}>
            <span
              className="sky-rise absolute size-[180px]"
              style={{
                left: `calc(${sun.x}% - 90px)`,
                top: `calc(var(--arc) * ${yOf(sun.v)} + 96px - 90px)`,
                background: `radial-gradient(circle, ${sky.sun} 0 15px, color-mix(in srgb, ${sky.sun} 55%, transparent) 16px, color-mix(in srgb, ${sky.sun} 22%, transparent) 42px, transparent 88px)`,
              }}
            />
          </div>
        )}
      </div>
      {prayers && (
        <ol aria-label={t('Prayers today')} className="pointer-events-none relative z-[2] grid grid-cols-5 pt-3">
          {PRAYERS.map((p) => {
            const on = Boolean(mine?.prayers?.[p.key]);
            const isNext = next?.key === p.key && next.at.getTime() === times[p.key].getTime();
            return (
              <li key={p.key} className="flex min-w-0 flex-col items-center gap-1.5">
                <span
                  className={cn(
                    'grid size-8 place-items-center rounded-full',
                    on ? 'bg-white text-[#2b2458]' : 'border-2 border-white/45',
                    isNext && 'border-white shadow-[0_0_0_4px_rgb(255_255_255/0.2)]',
                  )}
                >
                  {on && <Check size={18} strokeWidth={3.5} className="animate-pop" />}
                </span>
                <span className={cn('max-w-full truncate text-[14px]', isNext ? 'font-bold text-white' : 'font-medium text-white/85')}>{label(p.key)}</span>
              </li>
            );
          })}
        </ol>
      )}
      {due && (
        <button
          type="button"
          data-write
          onClick={() => {
            tick();
            update({ prayers: { ...(mine?.prayers ?? {}), [due]: true } });
            if (prayerExtras(due, mine, jumuah).some((e) => !e.on)) ask(due);
          }}
          className="press animate-pop relative z-[2] mt-4 flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[20px] bg-white text-[18px] font-bold text-[#1c1a33]"
        >
          <Check size={21} strokeWidth={3} />
          {t('Prayed {prayer}', { prayer: label(due) })}
        </button>
      )}
      {current && extrasDone < extras.length && (
        <button
          type="button"
          data-write
          onClick={() => ask(current)}
          className="press animate-pop relative z-[2] mt-4 flex h-[50px] w-full items-center justify-between rounded-[20px] bg-white/[0.12] ps-4 pe-3 text-[16.5px] font-semibold text-white"
        >
          {extras.some((e) => e.id === 'sunnah') ? t('Sunnah & azkar') : t('Azkar')}
          <span className="tabular flex items-center gap-1 font-medium text-white/85">
            {extrasDone}/{extras.length}
            <ChevronRight size={18} className="rtl:-scale-x-100" />
          </span>
        </button>
      )}
      {!pt.place && islamShown && canWrite && !period.on && (
        <Link to="/islam#prayer-settings" className="press relative z-[2] mt-2 flex min-h-11 items-center gap-2 text-[16px] font-semibold text-white">
          <MapPin size={18} /> {t('Set your city to see prayer times')} <ChevronRight size={17} />
        </Link>
      )}
      {asking && <AfterPrayerSheet {...asking} onClose={() => setAsking(null)} />}
    </section>
  );
}

/** The sky itself, behind the header and the hero. Rendered at the top of the page, edge to edge. */
export function SkyBackdrop() {
  const day = usePrayerDay();
  const pt = usePrayerTimes(day);
  const now = new Date();
  const times = pt.times ?? ordinaryDay();
  const sky = skyAt(now, times);
  // The header takes the same colour once you scroll.
  useEffect(() => {
    document.documentElement.style.setProperty('--home-ground', sky.near);
    paintStatusBar(sky.top);
  }, [sky.near, sky.top]);
  const top = `(env(safe-area-inset-top) + ${ABOVE}px + var(--arc) * ${HORIZON})`;
  return (
    <>
      {/* The ground the whole page stands on: the land of this hour, a little darker towards the bottom. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 lg:start-64" style={{ background: `linear-gradient(180deg, ${sky.near} 45%, color-mix(in oklab, ${sky.near} 55%, var(--color-bg)))` }} />
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden lg:start-64"
      style={{ ...vars, height: `calc(env(safe-area-inset-top) + ${ABOVE}px + var(--arc) + 24px)` }}
    >
      <div className="absolute inset-x-0 top-0" style={{ height: `calc(${top} + 1px)`, background: `linear-gradient(180deg, ${sky.top} 0%, ${sky.mid} 58%, ${sky.low} 100%)` }}>
        {sky.night > 0.02 && (
          <div className="absolute inset-0" style={{ opacity: sky.night }}>
            {STARS.map(([l, y, s]) => (
              <span key={`${l}-${y}`} className="absolute rounded-full bg-white/80" style={{ left: `${l}%`, top: `${y}%`, width: s, height: s }} />
            ))}
            <svg viewBox="0 0 24 24" className="absolute end-[4%] bottom-[22%] size-9" fill="#f4efff">
              <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
            </svg>
          </div>
        )}
      </div>
      <div className="absolute inset-x-0 bottom-0" style={{ top: `calc${top}` }}>
        <div className="absolute inset-x-0 bottom-2 top-0" style={{ background: sky.land }} />
        <svg viewBox="0 0 360 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <path d="M0 26C50 4 108 20 168 30S292 8 360 22V100H0Z" fill={sky.near} />
        </svg>
      </div>
    </div>
    </>
  );
}
