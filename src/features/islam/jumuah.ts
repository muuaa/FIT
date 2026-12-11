/**
 * Jumu'ah prayer at the mosque is required of men, not women: "Jumu'ah is a duty on every Muslim
 * in congregation, except four: a slave, a woman, a child or someone ill" (Abu Dawud 1067, sahih).
 * A woman prays Dhuhr at home (she may attend, but needn't), so the app doesn't ask her to go early
 * to the khutbah, do Friday ghusl (it is for whoever comes to Jumu'ah, Muslim 844) or remind her of it. Someone who tracks a cycle is taken to be a woman.
 */
import { useQuery } from '@tanstack/react-query';
import { useProfile } from '@/hooks/useProfile';
import { useTable } from '@/hooks/useTable';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/db';

/** Whether the person on screen (you, or your partner while viewing them) goes to Jumu'ah. */
export function useGoesToJumuah(): boolean {
  const { data: profile } = useProfile();
  const { data: periods = [] } = useTable('period_days');
  return !(Boolean(profile?.track_cycle) || periods.length > 0);
}

/** The same for someone else (the other person in a two-person view), from their own records. */
export function useGoesToJumuahFor(userId: string | undefined): boolean {
  const { data } = useQuery({
    queryKey: ['tracks-cycle', userId],
    enabled: Boolean(userId && supabase),
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const [prof, days] = await Promise.all([
        supabase!.from('records').select('data').eq('user_id', userId!).eq('tbl', 'profile').eq('deleted', false).maybeSingle(),
        supabase!.from('records').select('row_id').eq('user_id', userId!).eq('tbl', 'period_days').eq('deleted', false).limit(1),
      ]);
      return Boolean(((prof.data?.data ?? {}) as Partial<Profile>).track_cycle) || (days.data ?? []).length > 0;
    },
  });
  return !data;
}
