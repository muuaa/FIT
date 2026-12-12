/** Islam tracking for both of you: prayers, azkar done, Quran memorization and pages read, tasbih. */
import { BookOpen, Check, ChevronRight, Minus, Plus, RotateCcw, Search, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/Progress';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { useSession } from '@/features/auth/session';
import { useProfile } from '@/hooks/useProfile';
import { usePeriodEnded } from '@/lib/cycleAuto';
import { onPeriodOn } from '@/lib/cycle';
import { useTable, useTableActions, useTableEveryone } from '@/hooks/useTable';
import { usePartnerOnPeriod } from '@/features/health/cycle';
import { usePrayerDay, useToday } from '@/hooks/useToday';
import { addDays, parseISODate, todayISO } from '@/lib/date';
import { sendActivity } from '@/lib/activity';
import { clock, NextPrayer, PrayerSettings, usePrayerTimes } from './PrayerTimes';
import { FridayCard, useFridayDate } from './FridayCard';
import { useGoesToJumuah } from './jumuah';
import { AZKAR_TEXTS, type ReadableSet } from '@/lib/azkarTexts';
import type { PrayerKey } from '@/lib/islam';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { When, whenText } from '@/components/ui/When';
import { stampOf } from '@/lib/localDb';
import { t } from '@/lib/i18n';
import { AZKAR, JUZ_AMMA_FROM, PRAYERS, SUNNAH, SURAHS, TOTAL_AYAHS, hijri } from '@/lib/islam';
import { usePartnerStore } from '@/lib/partner';
import { changedHabits } from '@/lib/islamHabits';
import { toast } from '@/stores/toastStore';
import type { IslamDay, QuranProgress, QuranStatus } from '@/types/db';
import { whose } from '@/lib/people';
import { WirdCard } from './WirdCard';

const ACCENT = 'var(--color-islam)';

/** How many azkar of a set are finished today (from the synced counts). */
function progressOf(counts: Record<string, number> | undefined, set: ReadableSet, prayer?: PrayerKey) {
  const list = AZKAR_TEXTS[set];
  const prefix = prayer ? `prayer-${prayer}` : set;
  return { done: list.filter((z) => (counts?.[`${prefix}.${z.id}`] ?? 0) >= z.count).length, of: list.length };
}

/** You and your partner, in screen order (your partner first while you're viewing their side). */
function usePeople() {
  const me = useSession((s) => s.user);
  const { partner, viewing, self } = usePartnerStore();
  const meP = me ? { id: me.id, name: viewing ? (self?.name ?? t('You')) : t('You') } : null;
  const left = viewing ? partner : meP;
  const right = viewing ? meP : partner;
  return { left, right, canWrite: !viewing };
}

const blank = (date: string): Omit<IslamDay, 'by'> => ({ date, prayers: {}, azkar: {}, counts: {}, pages: 0, tasbih: 0, updated_at: '' });

/** A day's worship for both of you, and a way to update yours. */
export function useIslamDay(date: string) {
  const { left, right, canWrite } = usePeople();
  const { data: rows = [] } = useTableEveryone('islam_days');
  const actions = useTableActions('islam_days');
  const habitLogs = useTableActions('habit_logs');
  const mine = rows.find((r) => r.date === date && r.by === left?.id);
  const theirs = rows.find((r) => r.date === date && r.by === right?.id);
  const update = (patch: Partial<Omit<IslamDay, 'by' | 'date'>>) => {
    if (!canWrite) return;
    const { by: _by, ...base } = mine ?? { ...blank(date), by: '' };
    void _by;
    const next = { ...base, ...patch, date, updated_at: new Date().toISOString() };
    actions.put(next);
    // Tell your partner (they choose which kinds they get). Only for today, not when fixing old days.
    if (date >= addDays(todayISO(), -1)) {
      const nowOn = Object.entries(next.prayers ?? {}).filter(([k, v]) => v && !mine?.prayers?.[k as PrayerKey]);
      for (const [k] of nowOn.slice(0, 1)) sendActivity('prayer', { prayer: PRAYERS.find((p) => p.key === k)?.label ?? k });
      for (const s of ['morning', 'evening'] as const) if (next.azkar?.[s] && !mine?.azkar?.[s]) sendActivity('azkar', { which: s });
      if ((next.pages ?? 0) > (mine?.pages ?? 0)) sendActivity('quran', { n: next.pages ?? 0 });
    }
    // The same ticks are habits too (Morning azkar, Duha…): keep them in step.
    for (const c of changedHabits(mine, next)) {
      if (c.on) habitLogs.put({ habit_id: c.id, date });
      else habitLogs.remove(`${c.id}|${date}`);
    }
  };
  return { mine, theirs, update, rows, left, right, canWrite };
}

/** Period days excuse you from praying (only for someone who tracks their cycle). */
export function usePeriodToday(today: string) {
  const { data: profile } = useProfile();
  const { data: rows = [] } = useTable('period_days');
  const { data: logs = [] } = useTable('cycle_days');
  const actions = useTableActions('period_days');
  const ended = usePeriodEnded();
  const viewing = usePartnerStore((s) => s.viewing);
  // Their own rows while viewing your partner, so they're excused on your screen too.
  const on = onPeriodOn(
    rows.map((r) => r.date),
    logs.filter((c) => c.ended).map((c) => c.date),
    today,
    profile?.period_len,
  );
  return {
    on,
    viewing,
    tracks: Boolean(profile?.track_cycle) || rows.length > 0,
    start: () => {
      tick();
      actions.put({ date: today, flow: 2, source: 'manual' });
    },
    end: () => ended(today),
  };
}

function Dots({ n, of, accent = ACCENT }: { n: number; of: number; accent?: string }) {
  return (
    <span className="flex gap-1">
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className="size-2 rounded-full" style={{ background: i < n ? accent : 'rgba(255,255,255,0.12)' }} />
      ))}
    </span>
  );
}

// ================================================================ the tab

export function IslamPage() {
  // The prayer day runs Fajr to Fajr: after midnight it's still the day before until Fajr.
  const today = usePrayerDay();
  const pt = usePrayerTimes(today);
  const friday = useFridayDate(today);
  // Friday's Dhuhr is Jumu'ah for those who attend it; women pray Dhuhr.
  const goesToJumuah = useGoesToJumuah();
  const jumuahToday = parseISODate(today).getDay() === 5 && goesToJumuah;
  // The prayer whose time has come most recently (for the after-prayer azkar).
  const currentPrayer = (pt.times ? [...PRAYERS].reverse().find((p) => pt.times![p.key] <= new Date())?.key : null) ?? (new Date().getHours() < 12 ? 'fajr' : new Date().getHours() < 15 ? 'dhuhr' : new Date().getHours() < 17 ? 'asr' : new Date().getHours() < 19 ? 'maghrib' : 'isha');
  const { mine, theirs, update, right, canWrite } = useIslamDay(today);
  const prayed = (d?: IslamDay) => PRAYERS.filter((p) => d?.prayers[p.key]).length;
  const period = usePeriodToday(today);
  const theirExcused = usePartnerOnPeriod(today) && !period.viewing;
  return (
    <>
      <PageHeader title={t('Islam')} subtitle={hijri()} />
      <div className="space-y-3">
        {/* prayers */}
        <Card
          title={t('Prayers today')}
          icon={Sparkles}
          accent={ACCENT}
          action={<span className="tabular text-xs font-semibold text-ink-3">{period.on ? t('Excused') : `${prayed(mine)}/5`}</span>}
        >
          {period.on ? (
            <div className="rounded-2xl bg-[color-mix(in_oklab,var(--color-cardio)_14%,transparent)] p-4 text-center">
              <div className="text-3xl">🌸</div>
              <div className="mt-1 text-[15px] font-semibold">{whose('You’re on your period','{name}’s period days')}</div>
              <p className="mt-1 text-sm text-ink-2">{whose('Prayers are excused for now: you’re not required to pray, and nothing here counts as missed.','Prayers are excused for now, and nothing here counts as missed.')}</p>
              {canWrite && (
                <Button variant="secondary" size="sm" className="mt-3" onClick={period.end}>
                  {t('My period ended')}
                </Button>
              )}
            </div>
          ) : (
          <>
          <div className="grid grid-cols-5 gap-1.5">
            {PRAYERS.map((p) => {
              const on = Boolean(mine?.prayers[p.key]);
              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={!canWrite}
                  aria-pressed={on}
                  onClick={() => {
                    tick();
                    update({ prayers: { ...(mine?.prayers ?? {}), [p.key]: !on } });
                  }}
                  className={cn('press flex flex-col items-center gap-1 rounded-2xl py-2.5', on ? 'bg-islam/20 text-ink ring-1 ring-islam/60' : 'bg-white/[0.04] text-ink-2')}
                >
                  <span className={cn('grid size-7 place-items-center rounded-full', on ? 'bg-islam text-bg' : 'border border-white/20')}>{on && <Check size={15} strokeWidth={3} />}</span>
                  <span className="text-[11.5px] font-semibold">{jumuahToday && p.key === 'dhuhr' ? t('Jumu’ah') : t(p.label)}</span>
                  <span className="text-[10px] text-ink-3" lang="ar">
                    {p.ar}
                  </span>
                  {pt.times && <span className={cn('tabular text-[10px]', pt.next?.at.getTime() === pt.times[p.key].getTime() ? 'font-semibold text-islam' : 'text-ink-3')}>{clock(pt.times[p.key])}</span>}
                  {on && <When row={mine} path={`prayers.${p.key}`} date={today} className="text-[9.5px] text-islam" />}
                </button>
              );
            })}
          </div>
          {/* sunnah with each prayer */}
          <div className="mt-1.5 grid grid-cols-5 gap-1.5">
            {PRAYERS.map((p) => {
              const on = Boolean(mine?.sunnah?.[p.key]);
              // Asr has none; Isha's sunnah sits with Witr, beside Qiyam.
              if (!p.sunnah || p.key === 'isha') return <span key={p.key} />;
              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={!canWrite}
                  aria-pressed={on}
                  aria-label={t('{prayer} sunnah', { prayer: t(p.label) })}
                  onClick={() => {
                    tick();
                    update({ sunnah: { ...(mine?.sunnah ?? {}), [p.key]: !on } });
                  }}
                  className={cn('press flex flex-col items-center gap-0.5 rounded-xl py-1.5', on ? 'bg-islam/12 text-ink ring-1 ring-islam/40' : 'bg-white/[0.03] text-ink-3')}
                >
                  <span className="flex items-center gap-1 text-[10.5px] font-semibold">
                    <span className={cn('grid size-3.5 place-items-center rounded-full', on ? 'bg-islam text-bg' : 'border border-white/25')}>{on && <Check size={9} strokeWidth={3.5} />}</span>
                    {t('Sunnah')}
                  </span>
                  {on && whenText(stampOf(mine, `sunnah.${p.key}`), today) ? (
                    <When row={mine} path={`sunnah.${p.key}`} date={today} className="text-[9.5px] text-islam" />
                  ) : (
                    <span className="text-[9.5px] text-ink-3">{t(p.sunnah ?? '')}</span>
                  )}
                </button>
              );
            })}
          </div>
          {/* after-prayer azkar with each prayer */}
          <div className="mt-1.5 grid grid-cols-5 gap-1.5">
            {PRAYERS.map((p) => {
              const on = Boolean(mine?.afterAzkar?.[p.key]);
              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={!canWrite}
                  aria-pressed={on}
                  aria-label={t('{prayer} azkar', { prayer: t(p.label) })}
                  onClick={() => {
                    tick();
                    update({ afterAzkar: { ...(mine?.afterAzkar ?? {}), [p.key]: !on } });
                  }}
                  className={cn('press flex flex-col items-center gap-0.5 rounded-xl py-1.5', on ? 'bg-islam/12 text-ink ring-1 ring-islam/40' : 'bg-white/[0.03] text-ink-3')}
                >
                  <span className="flex items-center gap-1 text-[10.5px] font-semibold">
                    <span className={cn('grid size-3.5 place-items-center rounded-full', on ? 'bg-islam text-bg' : 'border border-white/25')}>{on && <Check size={9} strokeWidth={3.5} />}</span>
                    {t('Azkar')}
                  </span>
                  {on && whenText(stampOf(mine, `afterAzkar.${p.key}`), today) ? (
                    <When row={mine} path={`afterAzkar.${p.key}`} date={today} className="text-[9.5px] text-islam" />
                  ) : (
                    <span className="text-[9.5px] text-ink-3" lang="ar">
                      بعد الصلاة
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {/* Duha */}
          <button
            type="button"
            disabled={!canWrite}
            aria-pressed={Boolean(mine?.duha)}
            onClick={() => {
              tick();
              update({ duha: !mine?.duha });
            }}
            className={cn('press mt-2 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-start', mine?.duha ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}
          >
            <span className="text-lg">☀️</span>
            <span className="min-w-0 flex-1 text-sm font-semibold">
              {t('Duha')} <span className="ms-1 text-xs font-normal text-ink-3" lang="ar">صلاة الضحى</span>
            </span>
            {mine?.duha && <When row={mine} path="duha" date={today} className="text-islam" />}
            <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', mine?.duha ? 'bg-islam text-bg' : 'border border-white/20')}>{mine?.duha && <Check size={14} strokeWidth={3} />}</span>
          </button>
          {/* night prayer: Qiyam, and Isha's sunnah with Witr */}
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!canWrite}
              aria-pressed={Boolean(mine?.qiyam)}
              onClick={() => {
                tick();
                update({ qiyam: !mine?.qiyam });
              }}
              className={cn('press flex items-center gap-2 rounded-2xl px-3 py-2.5 text-start', mine?.qiyam ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}
            >
              <span className="text-lg">🌌</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{t('Qiyam')}</span>
                {mine?.qiyam && whenText(stampOf(mine, 'qiyam'), today) ? (
                  <When row={mine} path="qiyam" date={today} className="block text-islam" />
                ) : (
                  <span className="block text-xs text-ink-3" lang="ar">
                    قيام الليل
                  </span>
                )}
              </span>
              <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', mine?.qiyam ? 'bg-islam text-bg' : 'border border-white/20')}>
                {mine?.qiyam && <Check size={14} strokeWidth={3} />}
              </span>
            </button>
            <div className={cn('rounded-2xl px-2 py-1.5', mine?.sunnah?.isha && mine?.witr ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}>
              {(
                [
                  { k: 'isha', label: 'Isha sunnah', ar: 'سنة العشاء', on: Boolean(mine?.sunnah?.isha), set: () => update({ sunnah: { ...(mine?.sunnah ?? {}), isha: !mine?.sunnah?.isha } }) },
                  { k: 'witr', label: 'Witr', ar: 'الوتر', on: Boolean(mine?.witr), set: () => update({ witr: !mine?.witr }) },
                ] as const
              ).map((x) => (
                <button
                  key={x.k}
                  type="button"
                  disabled={!canWrite}
                  aria-pressed={x.on}
                  aria-label={t(x.label)}
                  onClick={() => {
                    tick();
                    x.set();
                  }}
                  className="press flex w-full items-center gap-2 rounded-xl px-1 py-1 text-start"
                >
                  <span className={cn('grid size-5 shrink-0 place-items-center rounded-full', x.on ? 'bg-islam text-bg' : 'border border-white/25')}>{x.on && <Check size={12} strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{t(x.label)}</span>
                  {x.on && <When row={mine} path={x.k === 'isha' ? 'sunnah.isha' : 'witr'} date={today} className="text-[10px] text-islam" />}
                </button>
              ))}
            </div>
          </div>
          <NextPrayer day={today} />
          {period.tracks && canWrite && (
            <button type="button" onClick={period.start} className="press mt-2 flex w-full items-center justify-center gap-1.5 rounded-2xl bg-white/[0.03] py-2 text-xs font-semibold text-ink-3">
              🌸 {t('I’m on my period')}
            </button>
          )}
          </>
          )}
          {right && (
            <div className="mt-3 space-y-1 rounded-2xl bg-white/[0.035] px-3 py-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-ink-2">{right.name}</span>
                {theirExcused ? (
                  <span className="text-xs font-semibold text-ink-3">🌸 {t('Excused')}</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Dots n={prayed(theirs)} of={5} accent="var(--color-us)" />
                    <span className="tabular text-xs text-ink-3">{prayed(theirs)}/5</span>
                  </span>
                )}
              </div>
              {!theirExcused && PRAYERS.some((p) => theirs?.prayers?.[p.key] && stampOf(theirs, `prayers.${p.key}`)) && (
                <div className="tabular text-xs text-us">
                  {PRAYERS.filter((p) => theirs?.prayers?.[p.key] && stampOf(theirs, `prayers.${p.key}`))
                    .map((p) => `${t(p.label)} ${whenText(stampOf(theirs, `prayers.${p.key}`), today)}`)
                    .join(' · ')}
                </div>
              )}
              {!theirExcused && (
              <div className="tabular text-xs text-ink-3">
                {t('Sunnah {n}/{of}', { n: SUNNAH.filter((p) => theirs?.sunnah?.[p.key]).length, of: SUNNAH.length })} · {t('Azkar {n}/5', { n: PRAYERS.filter((p) => theirs?.afterAzkar?.[p.key]).length })} · {t('Duha')} {theirs?.duha ? <span className="text-us">✓</span> : '—'} · {t('Qiyam')} {theirs?.qiyam ? <span className="text-us">✓</span> : '—'} · {t('Witr')}{' '}
                {theirs?.witr ? <span className="text-us">✓</span> : '—'}
              </div>
              )}
            </div>
          )}
        </Card>

        {friday && <FridayCard friday={friday} />}

        {/* azkar: open to read and count; the circle ticks it off quickly */}
        <Card title={t('Azkar')} icon={Sparkles} accent={ACCENT}>
          <div className="grid grid-cols-2 gap-2">
            {/* after-prayer azkar (and after Duha and Qiyam) follow the prayers, so they're excused on period days too */}
            {(['morning', 'evening', 'prayer', 'sleep', 'duha', 'qiyam'] as const).filter((s) => !((s === 'prayer' || s === 'duha' || s === 'qiyam') && period.on)).map((s) => {
              const a = AZKAR[s];
              const forPrayer = s === 'prayer' ? currentPrayer : undefined;
              const on = s === 'prayer' ? Boolean(mine?.afterAzkar?.[currentPrayer]) : Boolean(mine?.azkar[s]);
              const theirsOn = s === 'prayer' ? Boolean(theirs?.afterAzkar?.[currentPrayer]) : Boolean(theirs?.azkar[s]);
              const prog = progressOf(mine?.counts, s, forPrayer);
              const stampPath = s === 'prayer' ? `afterAzkar.${currentPrayer}` : `azkar.${s}`;
              return (
                <Link
                  key={s}
                  to={`/islam/azkar/${s}${forPrayer ? `?p=${forPrayer}` : ''}`}
                  className={cn('press relative rounded-2xl p-3 text-start', on ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}
                >
                  <div className="flex items-start justify-between">
                    <span className="text-2xl">{a.emoji}</span>
                    <button
                      type="button"
                      disabled={!canWrite}
                      aria-pressed={on}
                      aria-label={t('Mark {set} done', { set: t(a.title) })}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        tick();
                        if (s === 'prayer') update({ afterAzkar: { ...(mine?.afterAzkar ?? {}), [currentPrayer]: !on } });
                        else update({ azkar: { ...(mine?.azkar ?? {}), [s]: !on, ...(s === 'morning' ? { wakeup: !on } : {}) } });
                      }}
                      className={cn('grid size-7 place-items-center rounded-full', on ? 'bg-islam text-bg' : 'border border-white/20')}
                    >
                      {on && <Check size={14} strokeWidth={3} />}
                    </button>
                  </div>
                  <div className="mt-1 text-sm font-semibold">{s === 'prayer' ? t('After {prayer}', { prayer: t(PRAYERS.find((p) => p.key === currentPrayer)!.label) }) : t(a.title)}</div>
                  <div className="text-xs text-ink-3" lang="ar">
                    {a.ar}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px]">
                    <span className={on ? 'font-semibold text-islam' : 'text-ink-3'}>{on ? (whenText(stampOf(mine, stampPath), today) ? `${t('Done')} · ${whenText(stampOf(mine, stampPath), today)}` : t('Done')) : prog.done ? t('{n} of {of}', { n: prog.done, of: prog.of }) : t('Read · {n}', { n: prog.of })}</span>
                    {right && <span className={theirsOn ? 'text-us' : 'text-ink-3'}>{right.name} {theirsOn ? whenText(stampOf(theirs, stampPath), today) || '✓' : theirExcused && (s === 'prayer' || s === 'duha' || s === 'qiyam') ? '🌸' : '…'}</span>}
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>

        {/* daily */}
        <Card title={t('Daily')} icon={Sparkles} accent={ACCENT}>
          <div className="grid grid-cols-2 gap-2">
            <WirdCard mine={mine} theirs={theirs} update={update} canWrite={canWrite} partnerName={right?.name} />
            {(
              [
                { k: 'quranToday', title: 'Quran memorizing', ar: 'حفظ القرآن', emoji: '📖' },
              ] as const
            ).map((x) => {
              const on = Boolean(mine?.[x.k]);
              return (
                <button
                  key={x.k}
                  type="button"
                  disabled={!canWrite}
                  aria-pressed={on}
                  onClick={() => {
                    tick();
                    update({ [x.k]: !on });
                  }}
                  className={cn('press col-span-2 rounded-2xl p-3 text-start', on ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}
                >
                  <div className="flex items-start justify-between">
                    <span className="text-2xl">{x.emoji}</span>
                    <span className={cn('grid size-6 place-items-center rounded-full', on ? 'bg-islam text-bg' : 'border border-white/20')}>{on && <Check size={14} strokeWidth={3} />}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold">{t(x.title)}</div>
                  <div className="text-xs text-ink-3" lang="ar">
                    {x.ar}
                  </div>
                  {on && <When row={mine} path={x.k} date={today} className="mt-1 block text-islam" />}
                  {right && (
                    <div className={cn('mt-1.5 text-[11px]', theirs?.[x.k] ? 'text-us' : 'text-ink-3')}>
                      {right.name} {theirs?.[x.k] ? whenText(stampOf(theirs, x.k), today) || '✓' : '…'}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        <QuranCard />
        {canWrite && <PrayerSettings />}

      </div>
    </>
  );
}

// ================================================================ Quran memorization

function memorizedAyahs(rows: QuranProgress[], id?: string) {
  return rows
    .filter((r) => r.by === id)
    .reduce((a, r) => a + (r.status === 'memorized' ? SURAHS[r.surah - 1][2] : Math.min(r.ayahs, SURAHS[r.surah - 1][2])), 0);
}

function QuranCard() {
  const { left, right } = usePeople();
  const { data: rows = [] } = useTableEveryone('quran');
  const person = (p: { id: string; name: string } | null, color: string) => {
    if (!p) return null;
    const ay = memorizedAyahs(rows, p.id);
    const surahs = rows.filter((r) => r.by === p.id && r.status === 'memorized').length;
    return (
      <div key={p.id}>
        <div className="mb-1 flex items-center justify-between text-sm">
          <span className="font-medium">{p.name}</span>
          <span className="tabular text-xs text-ink-3">{t('{s} surahs · {a} ayahs', { s: surahs, a: ay.toLocaleString() })}</span>
        </div>
        <ProgressBar value={ay} max={TOTAL_AYAHS} accent={color} className="h-2" />
      </div>
    );
  };
  return (
    <Card
      title={t('Quran memorization')}
      icon={BookOpen}
      accent={ACCENT}
      action={
        <Link to="/islam/quran" className="text-xs font-semibold text-islam">
          {t('Open')}
        </Link>
      }
    >
      <div className="space-y-3">
        {person(left, ACCENT)}
        {person(right, 'var(--color-us)')}
      </div>
      <Link to="/islam/quran" className="press mt-3 flex h-11 items-center justify-center gap-1 rounded-2xl bg-islam/15 text-sm font-semibold text-islam">
        {t('Track a surah')} <ChevronRight size={16} className="rtl:-scale-x-100" />
      </Link>
    </Card>
  );
}

type Filter = 'amma' | 'all' | 'learning' | 'memorized';

export function QuranPage() {
  const { left, right } = usePeople();
  const { data: rows = [] } = useTableEveryone('quran');
  const [filter, setFilter] = useState<Filter>('amma');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const of = (surah: number, id?: string) => rows.find((r) => r.surah === surah && r.by === id);
  const list = useMemo(() => {
    const all = SURAHS.map((s, i) => ({ n: i + 1, ar: s[0], en: s[1], ayahs: s[2] }));
    const term = q.trim().toLowerCase();
    return all.filter((s) => {
      if (term) return s.en.toLowerCase().includes(term) || s.ar.includes(term) || String(s.n) === term;
      const mine = of(s.n, left?.id);
      if (filter === 'amma') return s.n >= JUZ_AMMA_FROM;
      if (filter === 'learning') return mine?.status === 'learning';
      if (filter === 'memorized') return mine?.status === 'memorized';
      return true;
    });
  }, [rows, filter, q, left?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const badge = (p?: QuranProgress, ayahs = 0, color = ACCENT) =>
    !p ? (
      <span className="text-[11px] text-ink-3">—</span>
    ) : p.status === 'memorized' ? (
      <span className="grid size-6 place-items-center rounded-full text-bg" style={{ background: color }}>
        <Check size={13} strokeWidth={3} />
      </span>
    ) : (
      <span className="tabular text-[11px] font-semibold" style={{ color }}>
        {Math.min(p.ayahs, ayahs)}/{ayahs}
      </span>
    );
  return (
    <>
      <PageHeader title={t('Quran memorization')} subtitle={t('{a} of {b} ayahs memorized', { a: memorizedAyahs(rows, left?.id).toLocaleString(), b: TOTAL_AYAHS.toLocaleString() })} />
      <div className="mb-2 flex h-11 items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.04] px-3">
        <Search size={16} className="text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search a surah')} className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-3" />
      </div>
      {!q && (
        <Segmented
          size="sm"
          className="mb-3"
          value={filter}
          accent={ACCENT}
          onChange={setFilter}
          options={[
            { value: 'amma', label: t('Juz’ Amma') },
            { value: 'all', label: t('All') },
            { value: 'learning', label: t('Learning') },
            { value: 'memorized', label: t('Memorized') },
          ]}
        />
      )}
      <div className="glass overflow-hidden rounded-[24px]">
        <div className="grid grid-cols-[1fr_3.2rem_3.2rem] items-center gap-2 border-b border-white/[0.06] px-3 py-2 text-[11px] font-semibold text-ink-3">
          <span>{t('Surah')}</span>
          <span className="truncate text-center text-islam">{left?.name}</span>
          <span className="truncate text-center text-us">{right?.name ?? ''}</span>
        </div>
        {list.length === 0 && <p className="p-4 text-sm text-ink-3">{filter === 'learning' ? t('Nothing in progress yet.') : t('Nothing here yet.')}</p>}
        <ul className="divide-y divide-white/[0.05]">
          {list.map((s) => (
            <li key={s.n}>
              <button type="button" onClick={() => setOpen(s.n)} className="press grid w-full grid-cols-[1fr_3.2rem_3.2rem] items-center gap-2 px-3 py-2.5 text-start">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="tabular grid size-7 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-[11px] font-semibold text-ink-3">{s.n}</span>
                  <span className="min-w-0">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-[15px] font-medium">{s.en}</span>
                      <span className="text-sm text-ink-2" lang="ar">
                        {s.ar}
                      </span>
                    </span>
                    <span className="block text-[11px] text-ink-3">{t('{n} ayahs', { n: s.ayahs })}</span>
                  </span>
                </span>
                <span className="grid place-items-center">{badge(of(s.n, left?.id), s.ayahs)}</span>
                <span className="grid place-items-center">{right ? badge(of(s.n, right.id), s.ayahs, 'var(--color-us)') : null}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <SurahSheet surah={open} onClose={() => setOpen(null)} />
    </>
  );
}

function SurahSheet({ surah, onClose }: { surah: number | null; onClose: () => void }) {
  const today = useToday();
  const { left, right, canWrite } = usePeople();
  const { data: rows = [] } = useTableEveryone('quran');
  const actions = useTableActions('quran');
  const s = surah ? SURAHS[surah - 1] : null;
  const mine = rows.find((r) => r.surah === surah && r.by === left?.id);
  const theirs = rows.find((r) => r.surah === surah && r.by === right?.id);
  const [status, setStatus] = useState<QuranStatus | 'none'>('none');
  const [ayahs, setAyahs] = useState(0);
  const [seeded, setSeeded] = useState<number | null>(null);
  if (surah !== seeded) {
    setSeeded(surah);
    setStatus(mine?.status ?? 'none');
    setAyahs(mine?.ayahs ?? 0);
  }
  if (!s || !surah) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const total = s[2];
  const save = (reviewed = false) => {
    if (status === 'none') {
      if (mine) actions.remove(String(surah));
    } else {
      actions.put({
        surah,
        status,
        ayahs: status === 'memorized' ? total : Math.min(ayahs, total),
        reviewed: reviewed ? today : (mine?.reviewed ?? null),
        updated_at: new Date().toISOString(),
      });
      if (status === 'memorized' && mine?.status !== 'memorized') toast.success(t('{name} memorized. ما شاء الله 🤍', { name: s[1] }));
      else if (reviewed) toast.success(t('Revised today'));
    }
    onClose();
  };
  return (
    <Sheet
      open={surah !== null}
      onClose={onClose}
      title={`${surah}. ${s[1]} · ${s[0]}`}
      footer={
        canWrite ? (
          <div className="flex gap-2">
            {status !== 'none' && (
              <Button variant="secondary" size="lg" onClick={() => save(true)}>
                <RotateCcw size={16} /> {t('Revised today')}
              </Button>
            )}
            <Button variant="primary" accent={ACCENT} size="lg" className="flex-1" onClick={() => save()}>
              {t('Save')}
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-2">{t('{n} ayahs', { n: total })}</p>
        <Segmented
          value={status}
          accent={ACCENT}
          onChange={(v) => {
            setStatus(v);
            if (v === 'learning' && !ayahs) setAyahs(1);
          }}
          options={[
            { value: 'none', label: t('Not started') },
            { value: 'learning', label: t('Learning') },
            { value: 'memorized', label: t('Memorized') },
          ]}
        />
        {status === 'learning' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="text-ink-2">{t('Ayahs memorized')}</span>
              <span className="tabular font-semibold">
                {ayahs}/{total}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <IconButton label={t('One less')} className="size-10 bg-white/[0.05]" onClick={() => setAyahs((a) => Math.max(0, a - 1))}>
                <Minus size={16} />
              </IconButton>
              <input
                type="range"
                min={0}
                max={total}
                value={ayahs}
                onChange={(e) => setAyahs(Number(e.target.value))}
                className="h-2 flex-1 accent-[var(--color-islam)]"
                aria-label={t('Ayahs memorized')}
              />
              <IconButton label={t('One more')} className="size-10 bg-islam/20 text-islam" onClick={() => setAyahs((a) => Math.min(total, a + 1))}>
                <Plus size={16} />
              </IconButton>
            </div>
          </div>
        )}
        {mine?.reviewed && <p className="text-xs text-ink-3">{t('Last revised {date}', { date: mine.reviewed })}</p>}
        {right && (
          <div className="rounded-2xl bg-white/[0.035] px-3 py-2.5 text-sm">
            <span className="text-ink-2">{right.name}: </span>
            <span className="font-medium text-us">
              {!theirs ? t('Not started') : theirs.status === 'memorized' ? t('Memorized') : t('Learning · {a}/{b}', { a: Math.min(theirs.ayahs, total), b: total })}
            </span>
          </div>
        )}
      </div>
    </Sheet>
  );
}
