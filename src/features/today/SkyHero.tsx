/**
 * The top of Home: the real sky of this moment over today's prayers. The sun (or the moon) sits where
 * it is now on the day's path, and each prayer is a point on it: Dhuhr at the top, Maghrib on the horizon.
 */
import { Check, ChevronRight, MapPin } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useTabs } from '@/components/layout/BottomNav';
import { colorSky, paintTop } from '@/components/layout/ground';
import { Pattern } from '@/components/layout/Pattern';
import { useIslamDay, usePeriodToday } from '@/features/islam/IslamPage';
import { useGoesToJumuah } from '@/features/islam/jumuah';
import { clock, inText, usePrayerTimes } from '@/features/islam/PrayerTimes';
import { usePrayerDay } from '@/hooks/useToday';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { useLook } from '@/lib/look';
import { calendarToday, parseISODate } from '@/lib/date';
import { locale, t } from '@/lib/i18n';
import { PRAYERS, type PrayerKey } from '@/lib/islam';
import type { Times } from '@/lib/prayerTimes';

import { AfterPrayerSheet, prayerExtras } from './AfterPrayer';
import { skyAt, sunHeight } from './sky';

/** Height of the sun's path, and where the horizon crosses it (shared by the backdrop and the points). */
const ARC = 'clamp(140px, calc(var(--free) * 0.24 - 12px), 216px)';
const HORIZON = 0.66;
/** Header (56px) + headline (76px) above the path. */
const ABOVE = 132;
const vars = { '--arc': ARC } as CSSProperties;

/** Without a prayer place the sky follows an ordinary day. */
export function ordinaryDay(): Times {
  const at = (h: number, m: number) => {
    const d = parseISODate(calendarToday());
    d.setHours(h, m);
    return d;
  };
  return { fajr: at(5, 0), sunrise: at(6, 30), dhuhr: at(12, 15), asr: at(15, 20), maghrib: at(18, 0), isha: at(19, 20) };
}

/** 0 = the top of the path, 1 = the bottom of the strip. Below the horizon the path flattens out. */
const yOf = (v: number) => (v >= 0 ? HORIZON - v * (HORIZON - 0.08) : HORIZON + 0.22 * Math.tanh(-v * 2.6));

// A fixed scatter of stars: [x%, y%, size].
const STARS = [
  [6, 30, 2], [14, 12, 1.5], [23, 44, 1.5], [31, 20, 2], [39, 8, 1.5], [46, 34, 1.5], [55, 16, 2.5],
  [63, 40, 1.5], [70, 24, 1.5], [77, 52, 2], [86, 34, 1.5], [93, 18, 2], [11, 60, 1.5], [90, 62, 1.5], [36, 62, 1.5],
];

export function SkyHero() {
  const look = useLook();
  const day = usePrayerDay();
  const pt = usePrayerTimes(day);
  const { mine, update, canWrite } = useIslamDay(day);
  const period = usePeriodToday(day);
  const islamShown = useTabs().some((x) => x.to === '/islam');
  const jumuah = useGoesToJumuah() && parseISODate(day).getDay() === 5;
  const now = new Date();
  const times = pt.times ?? ordinaryDay();
  const prayers = Boolean(pt.times) && islamShown && !period.on;
  const sky = skyAt(now, times, look.shade);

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
  const pathTo = (upTo: number) =>
    Array.from({ length: 61 }, (_, i) => {
      const at = from + (span * upTo * i) / 60;
      return `${i ? 'L' : 'M'}${x(at).toFixed(2)} ${(yOf(sunHeight(at, times)) * 100).toFixed(2)}`;
    }).join('');
  const nowMs = now.getTime();
  const sun = { v: sunHeight(nowMs, times), x: x(nowMs) };
  const onPath = nowMs >= from && nowMs <= from + span;
  const elapsed = Math.min(1, Math.max(0, (nowMs - from) / span));

  const date = parseISODate(calendarToday());
  const headline = next ? label(next.key as PrayerKey) : date.toLocaleDateString(locale(), { weekday: 'long' });
  const line = next
    ? t('in {in}, at {time}', { in: inText(next.inMin), time: clock(next.at) })
    : date.toLocaleDateString(locale(), { day: 'numeric', month: 'long' });

  return (
    <section aria-label={t('Your sky')} className="relative" style={vars}>
      <Link to={islamShown ? '/islam' : '/plan'} aria-label={`${headline}, ${line}`} className="absolute inset-0 z-[1] rounded-3xl" />
      <div className="pointer-events-none relative z-[2] h-[76px]">
        <div className="flex h-[46px] items-start justify-between gap-3">
          <h1 className="animate-page min-w-0 truncate pb-1.5 text-[42px] font-bold leading-[1.05] tracking-[-0.03em] text-white">{headline}</h1>
          {due && (
            <button
              type="button"
              data-write
              onClick={() => {
                tick();
                update({ prayers: { ...(mine?.prayers ?? {}), [due]: true } });
                if (prayerExtras(due, mine, jumuah).some((e) => !e.on)) ask(due);
              }}
              className="press animate-pop pointer-events-auto flex h-11 shrink-0 items-center gap-2 rounded-full bg-white ps-2 pe-4 text-[15px] font-bold text-[#1c1a33]"
            >
              <span className="size-6 rounded-full border-2 border-[#1c1a33]/35" />
              {t('Prayed {prayer}', { prayer: label(due) })}
            </button>
          )}
          {current && extrasDone < extras.length && (
            <button
              type="button"
              data-write
              onClick={() => ask(current)}
              className="press animate-pop pointer-events-auto flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#1c1a33]/55 px-4 text-[14px] font-semibold text-white ring-1 ring-white/35"
            >
              {extras.some((e) => e.id === 'sunnah') ? t('Sunnah & azkar') : t('Azkar')}
              <span className="tabular text-white/80">
                {extrasDone}/{extras.length}
              </span>
            </button>
          )}
        </div>
        <p className="animate-page tabular truncate text-[15.5px] font-semibold text-white">{line}</p>
      </div>
      <div className="pointer-events-none relative z-[2] -mx-4 md:mx-0" dir="ltr" style={{ height: 'var(--arc)' }}>
        {(pt.place || !islamShown) && <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" fill="none" strokeLinecap="round">
          <path d={pathTo(1)} stroke="#fff" strokeOpacity={0.4} strokeWidth={2} strokeDasharray="1 6" vectorEffect="non-scaling-stroke" />
          {elapsed > 0 && <path d={pathTo(elapsed)} stroke="#fff" strokeWidth={2.5} vectorEffect="non-scaling-stroke" className="sky-draw" />}
        </svg>}
        {/* The sun, clipped by the horizon as it rises and sets */}
        {sun.v > -0.12 && (
          <div className="absolute inset-x-0 -top-24 overflow-hidden" style={{ height: `calc(var(--arc) * ${HORIZON} + 96px)` }}>
            <span
              className="sky-rise absolute size-[180px]"
              style={{
                left: `calc(${sun.x}% - 90px)`,
                top: `calc(var(--arc) * ${yOf(sun.v)} + 96px - 90px)`,
                background: `radial-gradient(circle, ${sky.sun} 0 13px, color-mix(in srgb, ${sky.sun} 55%, transparent) 14px, color-mix(in srgb, ${sky.sun} 22%, transparent) 40px, transparent 88px)`,
              }}
            />
          </div>
        )}
        {onPath && pt.place && sun.v <= -0.12 && (
          <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_5px_rgb(255_255_255/0.25)]" style={{ left: `${sun.x}%`, top: `${yOf(sun.v) * 100}%` }} />
        )}
        {prayers &&
          PRAYERS.map((p) => {
            const at = times[p.key].getTime();
            const v = sunHeight(at, times);
            const on = Boolean(mine?.prayers?.[p.key]);
            const isNext = next?.at.getTime() === at;
            const side = p.key === 'asr' ? 'start-full ms-1.5 -top-2.5' : p.key === 'maghrib' ? 'end-full me-1.5 top-1.5' : 'left-1/2 -translate-x-1/2 top-full mt-1';
            return (
              <span key={p.key} className="absolute" style={{ left: `${x(at)}%`, top: `${yOf(v) * 100}%` }}>
                <span
                  className={cn(
                    'absolute grid size-[18px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white',
                    on ? 'bg-white text-[#2b2458]' : 'bg-[#241f45]',
                    isNext && 'shadow-[0_0_0_5px_rgb(255_255_255/0.28)]',
                  )}
                >
                  {on && <Check size={11} strokeWidth={4} className="animate-pop" />}
                </span>
                <span className="absolute size-[18px] -translate-x-1/2 -translate-y-1/2">
                  <span className={cn('sky-label absolute whitespace-nowrap text-[13px] font-semibold text-white', side)}>{label(p.key)}</span>
                </span>
              </span>
            );
          })}
        {!pt.place && islamShown && canWrite && !period.on && (
          <Link
            to="/islam#prayer-settings"
            className="press pointer-events-auto absolute bottom-0 left-4 flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-white md:left-0"
          >
            <MapPin size={16} /> {t('Set your city to see prayer times')} <ChevronRight size={15} />
          </Link>
        )}
      </div>
      {asking && <AfterPrayerSheet {...asking} onClose={() => setAsking(null)} />}
    </section>
  );
}

/** The sky itself, behind the header and the hero. Rendered at the top of the page, edge to edge. */
export function SkyBackdrop() {
  const look = useLook();
  const day = usePrayerDay();
  const pt = usePrayerTimes(day);
  const now = new Date();
  const times = pt.times ?? ordinaryDay();
  const hour = skyAt(now, times, look.shade);
  const sky = look.sky === 'color' ? { ...hour, ...colorSky(look) } : hour;
  useEffect(() => {
    document.documentElement.style.setProperty('--home-ground', sky.near);
    paintTop(sky.top, `linear-gradient(180deg, ${sky.top}, ${sky.mid} 60%)`);
  }, [sky.near, sky.top, sky.mid]);
  const top = `(var(--safe-top) + ${ABOVE}px + var(--arc) * ${HORIZON})`;
  return (
    <>
      {/* The ground the whole page stands on: the land of this hour, a little darker towards the bottom. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 lg:start-64" style={{ background: `linear-gradient(180deg, ${sky.near} 45%, color-mix(in oklab, ${sky.near} 94%, var(--color-bg)))` }} />
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden lg:start-64"
      style={{ ...vars, height: `calc(var(--safe-top) + ${ABOVE}px + var(--arc) + 24px)` }}
    >
      <div className="absolute inset-x-0 top-0" style={{ height: `calc(${top} + 1px)`, background: `linear-gradient(180deg, ${sky.top} 0%, ${sky.mid} 58%, ${sky.low} 100%)` }}>
        <Pattern of={look.pattern} strength={look.strength} />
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
        <div className="absolute inset-0" style={{ background: sky.land }} />
        <svg viewBox="0 0 360 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <path d="M0 26C50 4 108 20 168 30S292 8 360 22V100H0Z" fill={sky.near} />
        </svg>
      </div>
    </div>
    </>
  );
}
