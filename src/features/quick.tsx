/**
 * The Android home-screen widget: tiles for water, the current prayer and habits.
 * - Tapping a tile opens /quick/<what>: the action is done here, in the app, so it's saved, synced,
 *   shared and time-stamped like any other tap; then the matching page opens.
 * - useWidgetSync hands the phone what the tiles show whenever it changes.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '@/hooks/useProfile';
import { useTable } from '@/hooks/useTable';
import { usePrayerDay, useToday } from '@/hooks/useToday';
import { useSetWater, useWater } from '@/hooks/useWater';
import { t } from '@/lib/i18n';
import { PRAYERS, type PrayerKey } from '@/lib/islam';
import { habitDueOn } from '@/lib/life';
import { isViewingPartner } from '@/lib/localDb';
import { toast } from '@/stores/toastStore';
import { useIslamDay, usePeriodToday } from './islam/IslamPage';
import { clock, usePrayerTimes } from './islam/PrayerTimes';
import { useActivity } from './us/activity';
import { usePartnerStore } from '@/lib/partner';
import { usePrivacy } from '@/lib/privacy';
import { formatTime } from '@/components/ui/TimePicker';

/** The prayer whose time has come most recently (falls back to the hour when no place is set). */
function currentPrayerOf(times: Record<string, Date> | null): PrayerKey {
  const now = new Date();
  const hit = times ? [...PRAYERS].reverse().find((p) => times[p.key] <= now)?.key : null;
  if (hit) return hit as PrayerKey;
  const h = now.getHours();
  return (h < 12 ? 'fajr' : h < 15 ? 'dhuhr' : h < 17 ? 'asr' : h < 19 ? 'maghrib' : 'isha') as PrayerKey;
}

/** What the widget shows, and the pieces the quick actions need. */
const hasWidget = () => Boolean((window as Native).BTNative?.widgetUpdate);

/** Morning azkar until Asr, evening after (by the clock when no place is set). */
function azkarNow(times: Record<string, Date> | null): 'morning' | 'evening' {
  const now = new Date();
  if (times?.asr) return now < times.asr ? 'morning' : 'evening';
  return now.getHours() < 15 ? 'morning' : 'evening';
}

function useQuick() {
  const today = useToday();
  const prayerDay = usePrayerDay();
  const { data: profile } = useProfile();
  const water = useWater(today);
  const ml = water.data ?? 0;
  const setWater = useSetWater(today);
  const pt = usePrayerTimes(prayerDay);
  const islam = useIslamDay(prayerDay);
  const period = usePeriodToday(prayerDay);
  const { data: habits = [] } = useTable('habits');
  const { data: logs = [] } = useTable('habit_logs');
  const prayer = currentPrayerOf(pt.times as Record<string, Date> | null);
  const due = habits.filter((h) => !h.archived && habitDueOn(h, today));
  const done = due.filter((h) => logs.some((l) => l.habit_id === h.id && l.date === today)).length;
  const target = profile?.water_target_ml || 3000;
  const azkar = azkarNow(pt.times as Record<string, Date> | null);
  // The partner widget: their latest moment today (nothing while quick hide is on).
  const partner = usePartnerStore((st) => st.partner);
  const hidden = usePrivacy((st) => st.hidden);
  const act = useActivity(today, hasWidget() && !hidden);
  const latest = act.events.find((e) => !e.approx);
  return {
    profile,
    loaded: Boolean(profile) && water.isSuccess,
    ml,
    setWater,
    islam,
    prayer,
    summary: {
      water: `${(ml / 1000).toFixed(1)} / ${(target / 1000).toFixed(1)} L`,
      waterStep: profile?.water_step_ml ?? 250,
      prayer: PRAYERS.find((p) => p.key === prayer)?.label ?? '',
      prayerDone: Boolean(islam.mine?.prayers?.[prayer]),
      excused: period.on,
      habits: `${done}/${due.length}`,
      next: pt.next ? `${pt.next.label} ${clock(pt.next.at)}` : '',
      azkar,
      azkarDone: Boolean(islam.mine?.azkar?.[azkar]),
      partner:
        partner && !hidden
          ? {
              initial: partner.name.slice(0, 1).toUpperCase(),
              last: latest?.text ?? '',
              at: latest ? formatTime(new Date(latest.iso).toTimeString().slice(0, 5)) : '',
              count: act.events.length,
            }
          : null,
    },
  };
}

type Native = { BTNative?: { widgetUpdate?: (json: string) => void } };

/** Keep the home-screen widget up to date (only in the Android app versions that have one). */
export function useWidgetSync(): void {
  const { summary } = useQuick();
  const json = useMemo(() => JSON.stringify(summary), [summary]);
  useEffect(() => {
    const native = (window as Native).BTNative;
    if (native?.widgetUpdate && !isViewingPartner()) native.widgetUpdate(json);
  }, [json]);
}

/** /quick/water, /quick/prayer, /quick/habits: what a widget tile does. */
export function QuickAction() {
  const { what } = useParams();
  const navigate = useNavigate();
  const q = useQuick();
  const ran = useRef(false);
  useEffect(() => {
    // Wait for today's water to be read, or a tap would start the day's count again from zero.
    if (!q.loaded || ran.current) return;
    ran.current = true;
    if (!isViewingPartner()) {
      if (what === 'water') {
        q.setWater.mutate(q.ml + q.summary.waterStep);
        toast.success(t('+{n} ml water', { n: q.summary.waterStep }));
      } else if (what === 'prayer' && !q.summary.excused && !q.summary.prayerDone && q.islam.canWrite) {
        q.islam.update({ prayers: { ...(q.islam.mine?.prayers ?? {}), [q.prayer]: true } });
        toast.success(t('{prayer} prayed ✓', { prayer: q.summary.prayer }));
      }
    }
    const to: Record<string, string> = { water: '/fuel', prayer: '/islam', habits: '/life/habits', azkar: `/islam/azkar/${q.summary.azkar}`, partner: '/us' };
    navigate(to[what ?? ''] ?? '/', { replace: true });
  }, [q, what, navigate]);
  return null;
}
