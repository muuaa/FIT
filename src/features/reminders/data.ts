/** Your reminders as saved on the server (they're sent from there). */
import { useQuery } from '@tanstack/react-query';
import { t } from '@/lib/i18n';
import { cloudEnabled, supabase } from '@/lib/supabase';

export type IslamKind = 'prayer' | 'azkar' | 'friday';
export type Kind = 'water' | 'supplements' | 'weighin' | 'workout' | 'journal' | 'bedtime' | 'habits' | 'review' | 'custom' | 'habit' | IslamKind;

export interface Reminder {
  id: string;
  kind: Kind;
  /** Custom: its name. Habit: the habit's id. */
  title: string;
  times: string[];
  days: number[];
  enabled: boolean;
  smart: boolean;
  tz: string;
  opts?: Record<string, unknown> | null;
}

export const KEY = ['reminders'];
export const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export function db() {
  if (!supabase) throw new Error(t('Sign in to use reminders.'));
  return supabase;
}

async function fetchReminders(): Promise<Reminder[]> {
  const { data, error } = await db().from('reminders').select('id,kind,title,times,days,enabled,smart,tz,opts').order('created_at');
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Reminder[];
  // Keep reminders on the phone's current time zone (e.g. after travelling).
  const zone = tz();
  if (rows.some((r) => r.tz !== zone)) await db().from('reminders').update({ tz: zone }).neq('tz', zone);
  return rows;
}

export function useReminders({ staleTime = 5 * 60_000, enabled = true } = {}) {
  return useQuery({ queryKey: KEY, queryFn: fetchReminders, enabled: cloudEnabled && enabled, staleTime, retry: 1 });
}
