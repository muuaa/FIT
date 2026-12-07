/**
 * A period keeps going on its own, like in Samsung Health: once it has started, each new day is
 * logged as a period day until you mark it ended (or your usual period length is reached).
 */
import { useEffect } from 'react';
import { useTableActions } from '@/hooks/useTable';
import { tick } from './alerts';
import { addDays, todayISO } from './date';
import { cycleStats, ongoingPeriod } from './cycle';
import { all, getProfile, isViewingPartner, upsert } from './localDb';
import { queryClient } from './queryClient';

/** Your usual period length: your setting, else your average. */
export function periodLenOf(dates: string[], today: string, setting?: number) {
  return setting ?? cycleStats(dates, today).periodLen;
}

export function myOngoingPeriod(today = todayISO()) {
  const dates = all('period_days').map((p) => p.date);
  const ended = all('cycle_days').filter((c) => c.ended).map((c) => c.date);
  return ongoingPeriod(dates, ended, today, periodLenOf(dates, today, getProfile().period_len));
}

export function continuePeriod(): void {
  if (isViewingPartner()) return;
  const today = todayISO();
  const on = myOngoingPeriod(today);
  if (!on || on.end >= today) return;
  const flow = all('period_days').find((p) => p.date === on.end)?.flow ?? 2;
  for (let d = addDays(on.end, 1); d <= today; d = addDays(d, 1)) upsert('period_days', { date: d, flow, source: 'auto' }, (r) => r.date === d);
  void queryClient.invalidateQueries({ queryKey: ['t', 'period_days'] });
}

/** Run when the app opens, comes back, and every half hour (for midnight). */
export function useAutoPeriod(): void {
  useEffect(() => {
    const run = () => continuePeriod();
    const first = window.setTimeout(run, 6000); // after this account's data has loaded
    const tick = window.setInterval(run, 30 * 60_000);
    window.addEventListener('btresume', run);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(tick);
      window.removeEventListener('btresume', run);
    };
  }, []);
}

/** "My period ended": today isn't a period day any more, and it stops continuing. */
export function usePeriodEnded() {
  const periods = useTableActions('period_days');
  const logs = useTableActions('cycle_days');
  return (today: string) => {
    tick();
    periods.remove(today);
    const log = all('cycle_days').find((c) => c.date === today);
    logs.put({ symptoms: [], moods: [], ...log, date: today, ended: true });
  };
}
