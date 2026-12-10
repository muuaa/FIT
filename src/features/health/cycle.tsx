/** Health tab card for the cycle: where you are today, at a glance. The full tracker is CyclePage. */
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Droplet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { useToday } from '@/hooks/useToday';
import { shortDate } from '@/lib/date';
import { t } from '@/lib/i18n';
import { usePartnerStore } from '@/lib/partner';
import { supabase } from '@/lib/supabase';
import { onPeriodOn } from '@/lib/cycle';
import type { CycleDay, PeriodDay, Profile } from '@/types/db';
import { PERIOD, PHASES, useCycleData, useCycleModel } from './CyclePage';

/** The partner's period days, ended marks and usual length (their own records; you can read them). */
function usePartnerCycle() {
  const partner = usePartnerStore((s) => s.partner);
  return useQuery({
    queryKey: ['partner-period', partner?.id],
    enabled: Boolean(partner && supabase),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 200 * 86_400_000).toISOString().slice(0, 10);
      const [days, prof] = await Promise.all([
        supabase!.from('records').select('tbl,data').eq('user_id', partner!.id).eq('deleted', false).in('tbl', ['period_days', 'cycle_days']).gte('data->>date', since),
        supabase!.from('records').select('data').eq('user_id', partner!.id).eq('tbl', 'profile').eq('deleted', false).maybeSingle(),
      ]);
      if (days.error) throw new Error(days.error.message);
      const rows = days.data ?? [];
      return {
        periods: rows.filter((r) => r.tbl === 'period_days').map((r) => (r.data as PeriodDay).date),
        ended: rows.filter((r) => r.tbl === 'cycle_days' && (r.data as CycleDay).ended).map((r) => (r.data as CycleDay).date),
        periodLen: ((prof.data?.data ?? {}) as Partial<Profile>).period_len,
      };
    },
  });
}

/** Your partner is on their period on `date` (so their prayers are excused), even before their app saved today. */
export function usePartnerOnPeriod(date: string): boolean {
  const { data } = usePartnerCycle();
  return Boolean(data && onPeriodOn(data.periods, data.ended, date, data.periodLen));
}

export function CycleCard() {
  const today = useToday();
  const data = useCycleData();
  const model = useCycleModel(data, today);
  if (!data || !model) return null;
  const { fc, phase, logged } = model;
  const info = phase ? PHASES[phase] : null;
  const whose = data.mode === 'partner' ? data.name : null;
  const line = !model.stats.starts.length
    ? t('Log your period to start predictions')
    : logged.has(today)
      ? t('On period today')
      : fc.inDays !== null && fc.inDays < 0
        ? t('Period {d} day(s) late', { d: -fc.inDays })
        : t('Next period in {d} days', { d: fc.inDays ?? 0 });
  return (
    <Link to="/health/cycle" className="block">
      <Card
        title={whose ? t('{name}’s cycle', { name: whose }) : t('Cycle')}
        icon={Droplet}
        accent={PERIOD}
        action={<ChevronRight size={18} className="text-ink-3 rtl:-scale-x-100" />}
      >
        <div className="flex items-center gap-3">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${info?.color ?? PERIOD} 18%, transparent)` }}>
            <div className="text-center leading-none">
              <div className="tabular text-xl font-bold">{fc.day ?? '—'}</div>
              <div className="mt-0.5 text-[9px] uppercase tracking-wider text-ink-3">{t('day')}</div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            {info && (
              <div className="text-[15px] font-semibold" style={{ color: info.color }}>
                {info.emoji} {t(info.name)}
              </div>
            )}
            <div className="text-sm text-ink-2">{line}</div>
            {fc.next && (fc.inDays ?? 0) > 0 && <div className="text-xs text-ink-3">{t('Expected around {date}', { date: shortDate(fc.next) })}</div>}
          </div>
        </div>
        {whose && info && <p className="mt-3 rounded-2xl bg-white/[0.04] px-3 py-2 text-xs text-ink-2">💡 {t(info.support)}</p>}
      </Card>
    </Link>
  );
}
