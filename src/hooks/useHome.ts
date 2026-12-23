import { useProfile } from './useProfile';
import { useTable, useTableActions } from './useTable';
import { personId, type HomeSettings } from '@/lib/localDb';
import { clampStart } from '@/lib/life';
import { usePartnerStore } from '@/lib/partner';

type HomeState = HomeSettings & {
  /** The money month start of the person on screen. */
  month_start: number;
  /** Your partner's money month start. */
  partner_month_start: number;
  save: (patch: Partial<Omit<HomeSettings, 'id'>>) => void;
  /** Set a person's money month start (yours or your partner's). */
  saveMonthStart: (person: string, day: number) => void;
};

/** Joint settings (monthly budget, currency, when each money month starts) shared by both of you. */
export function useHomeSettings(): HomeState {
  const { data: rows = [] } = useTable('home_settings');
  const { data: profile } = useProfile();
  const partner = usePartnerStore((s) => s.partner);
  const actions = useTableActions('home_settings');
  // Until someone saves joint settings, fall back to this person's old per-person values.
  const cur: HomeSettings = rows.find((r) => r.id === 'main') ?? {
    id: 'main',
    monthly_budget: profile?.monthly_budget ?? 0,
    currency: profile?.currency ?? 'USD',
  };
  const save: HomeState['save'] = (patch) => actions.put({ ...cur, ...patch, id: 'main' });
  // The money month is each person's own (paydays differ): missing = the calendar month.
  const startOf = (id: string | undefined, old: number | undefined) => clampStart((id && cur.month_starts?.[id]) || old || 1);
  return {
    ...cur,
    month_start: startOf(personId(), profile?.month_start),
    partner_month_start: startOf(partner?.id, partner?.month_start),
    save,
    saveMonthStart: (person, day) => save({ month_starts: { ...cur.month_starts, [person]: day } }),
  };
}
