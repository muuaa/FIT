/** Cycle tracker: period days (logged here or from Health Connect), cycle day and the next period. */
import { useQuery } from '@tanstack/react-query';
import { Droplet } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { useSession } from '@/features/auth/session';
import { useProfile } from '@/hooks/useProfile';
import { useTable, useTableActions } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { addDays, parseISODate, shortDate } from '@/lib/date';
import { t } from '@/lib/i18n';
import { usePartnerStore } from '@/lib/partner';
import { supabase } from '@/lib/supabase';
import type { PeriodDay } from '@/types/db';

const ACCENT = 'var(--color-cardio)';
const DEFAULT_CYCLE = 28;
const dayDiff = (a: string, b: string) => Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);

export interface CycleInfo {
  /** First day of each period, oldest first. */
  starts: string[];
  /** Today is a period day. */
  onPeriod: boolean;
  /** Day of the current cycle (1 = first period day). */
  day: number | null;
  /** Average cycle length (days). */
  length: number;
  /** Expected start of the next period. */
  next: string | null;
  /** Days until then (negative = late). */
  inDays: number | null;
}

/** Work out cycles from period days (days within 2 of each other are the same period). */
export function cycleInfo(days: Pick<PeriodDay, 'date'>[], today: string): CycleInfo {
  const dates = [...new Set(days.map((d) => d.date))].filter((d) => d <= today).sort();
  const starts: string[] = [];
  let prev: string | null = null;
  for (const d of dates) {
    if (!prev || dayDiff(prev, d) > 2) starts.push(d);
    prev = d;
  }
  const gaps = starts
    .slice(-7)
    .map((s, i, arr) => (i ? dayDiff(arr[i - 1], s) : 0))
    .slice(1)
    .filter((g) => g >= 18 && g <= 45);
  const length = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : DEFAULT_CYCLE;
  const last = starts[starts.length - 1] ?? null;
  const next = last ? addDays(last, length) : null;
  return {
    starts,
    onPeriod: dates.includes(today),
    day: last ? dayDiff(last, today) + 1 : null,
    length,
    next,
    inDays: next ? dayDiff(today, next) : null,
  };
}

function summary(c: CycleInfo): string {
  if (!c.day) return t('No period logged yet');
  if (c.onPeriod) return t('Period · day {n}', { n: c.day });
  if (c.inDays !== null && c.inDays < 0) return t('Day {n} · period {d} day(s) late', { n: c.day, d: -c.inDays });
  if (c.inDays === 0) return t('Day {n} · period expected today', { n: c.day });
  return t('Day {n} · next period in ~{d} days', { n: c.day, d: c.inDays ?? 0 });
}

/** The partner's period days (their own records; you can read them). */
function usePartnerCycle() {
  const partner = usePartnerStore((s) => s.partner);
  return useQuery({
    queryKey: ['partner-period', partner?.id],
    enabled: Boolean(partner && supabase),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 200 * 86_400_000).toISOString().slice(0, 10);
      const { data, error } = await supabase!
        .from('records')
        .select('data')
        .eq('user_id', partner!.id)
        .eq('tbl', 'period_days')
        .eq('deleted', false)
        .gte('data->>date', since);
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => r.data as PeriodDay);
    },
  });
}

/** Your partner has a period day logged on `date` (so their prayers are excused). */
export function usePartnerOnPeriod(date: string): boolean {
  const { data } = usePartnerCycle();
  return Boolean(data?.some((d) => d.date === date));
}

/** Health tab card: your cycle (if you track it) and your partner's. */
export function CycleCard() {
  const today = useToday();
  const me = useSession((s) => s.user);
  const partner = usePartnerStore((s) => s.partner);
  const viewing = usePartnerStore((s) => s.viewing);
  const { data: profile } = useProfile();
  const { data: rows = [] } = useTable('period_days');
  const actions = useTableActions('period_days');
  const theirs = usePartnerCycle();
  const mineOn = Boolean(profile?.track_cycle) || rows.length > 0;
  const partnerInfo = theirs.data && theirs.data.length ? cycleInfo(theirs.data, today) : null;
  if (!me || (!mineOn && !partnerInfo)) return null;
  const c = cycleInfo(rows, today);
  const todayRow = rows.find((r) => r.date === today);
  const setToday = (flow: number) => {
    tick();
    if (todayRow && todayRow.flow === flow) actions.remove(today);
    else actions.put({ date: today, flow, source: 'manual' });
  };
  // The last 5 weeks as a strip of dots.
  const strip = Array.from({ length: 35 }, (_, i) => addDays(today, i - 34));
  const periodSet = new Set(rows.map((r) => r.date));
  return (
    <Card title={t('Cycle')} icon={Droplet} accent={ACCENT}>
      {mineOn && (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold">{summary(c)}</span>
            {c.next && <span className="text-xs text-ink-3">{t('~{date}', { date: shortDate(c.next) })}</span>}
          </div>
          <div className="mt-3 grid grid-cols-[repeat(35,minmax(0,1fr))] gap-[3px]" aria-hidden>
            {strip.map((d) => (
              <span
                key={d}
                className={cn('h-5 rounded-[3px]', periodSet.has(d) ? 'bg-cardio' : c.next && d === c.next ? 'bg-cardio/30' : 'bg-white/[0.06]', d === today && 'ring-1 ring-ink/60')}
              />
            ))}
          </div>
          {!viewing && (
            <div className="mt-3">
              <div className="mb-1.5 text-xs text-ink-3">{t('Today')}</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { flow: 1, label: t('Light') },
                  { flow: 2, label: t('Medium') },
                  { flow: 3, label: t('Heavy') },
                ].map((f) => (
                  <button
                    key={f.flow}
                    type="button"
                    aria-pressed={todayRow?.flow === f.flow}
                    onClick={() => setToday(f.flow)}
                    className={cn('press h-10 rounded-xl text-sm font-semibold', todayRow?.flow === f.flow ? 'bg-cardio text-bg' : 'bg-white/[0.05] text-ink-2')}
                  >
                    {'💧'.repeat(f.flow)} {f.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-ink-3">
                {t('Tap on period days. Average cycle: {n} days.', { n: c.length })} {c.starts.length < 2 && t('It gets more accurate after two periods.')}
              </p>
            </div>
          )}
        </>
      )}
      {partnerInfo && partner && (
        <div className={cn('rounded-2xl bg-white/[0.035] px-3 py-2.5', mineOn && 'mt-3')}>
          <div className="text-xs font-semibold text-us">{partner.name}</div>
          <div className="text-sm">
            {summary(partnerInfo)}
            {partnerInfo.next && <span className="ms-1 text-xs text-ink-3">· {shortDate(partnerInfo.next)}</span>}
          </div>
        </div>
      )}
    </Card>
  );
}
