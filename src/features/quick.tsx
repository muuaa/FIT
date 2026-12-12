/**
 * The Android home-screen widgets.
 * - Tiles that do something (water, prayer, next habit, mood, tasbih) don't open the app: the phone
 *   queues the tap, shows it on the widget straight away, and hands it to the app, which is running
 *   unseen if it isn't open (see lib/background.ts). QuickRunner below does the taps here, through the
 *   same code as a tap in the app, so they're saved, synced, shared and time-stamped like any other.
 * - Tiles that need the screen (azkar reader, your partner's day) open /quick/<what>.
 * - useWidgetSync hands the phone what the widgets show whenever it changes.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '@/hooks/useProfile';
import { useTable, useTableActions } from '@/hooks/useTable';
import { usePrayerDay, useToday } from '@/hooks/useToday';
import { useSetWater, useWater } from '@/hooks/useWater';
import { BACKGROUND } from '@/lib/background';
import { t } from '@/lib/i18n';
import { PRAYERS, type PrayerKey } from '@/lib/islam';
import { habitDueOn } from '@/lib/life';
import { all, isViewingPartner } from '@/lib/localDb';
import { syncNow } from '@/lib/sync';
import { toast } from '@/stores/toastStore';
import { useIslamDay, usePeriodToday } from './islam/IslamPage';
import { clock, usePrayerTimes } from './islam/PrayerTimes';
import { useToggleHabit } from './life/habits';
import { useActivity } from './us/activity';
import { usePartnerStore, viewMe } from '@/lib/partner';
import { usePrivacy } from '@/lib/privacy';
import { formatTime } from '@/components/ui/TimePicker';
import { PRAYER_HABIT_IDS } from '@/lib/excused';

/** The prayer whose time has come most recently (falls back to the hour when no place is set). */
function currentPrayerOf(times: Record<string, Date> | null): PrayerKey {
  const now = new Date();
  const hit = times ? [...PRAYERS].reverse().find((p) => times[p.key] <= now)?.key : null;
  if (hit) return hit as PrayerKey;
  const h = now.getHours();
  return (h < 12 ? 'fajr' : h < 15 ? 'dhuhr' : h < 17 ? 'asr' : h < 19 ? 'maghrib' : 'isha') as PrayerKey;
}

/** A tap the phone queued: what, and for which day (taps from another day are dropped). */
type Tap = { what: string; arg?: string; day?: string };
type Bridge = {
  widgetUpdate?: (json: string) => void;
  quickTake?: () => string;
  quickCount?: () => number;
  quickDone?: () => void;
};
const native = (): Bridge | undefined => (window as { BTNative?: Bridge }).BTNative;
const hasWidget = () => Boolean(native()?.widgetUpdate);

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
  const { data: checkins = [] } = useTable('checkins');
  const prayer = currentPrayerOf(pt.times as Record<string, Date> | null);
  const due = habits
    .filter((h) => !h.archived && habitDueOn(h, today) && !(period.on && PRAYER_HABIT_IDS.has(h.id)))
    .sort((a, b) => a.position - b.position);
  const isDone = (id: string) => logs.some((l) => l.habit_id === id && l.date === today);
  const done = due.filter((h) => isDone(h.id)).length;
  const nextHabit = due.find((h) => !isDone(h.id));
  const target = profile?.water_target_ml || 3000;
  const azkar = azkarNow(pt.times as Record<string, Date> | null);
  // The partner widget: their latest moment today (nothing while quick hide is on).
  const partner = usePartnerStore((st) => st.partner);
  const hidden = usePrivacy((st) => st.hidden);
  const act = useActivity(today, hasWidget() && !hidden);
  const latest = act.events.find((e) => !e.approx);
  return {
    today,
    loaded: Boolean(profile) && water.isSuccess,
    ml,
    setWater,
    islam,
    prayer,
    summary: {
      water: `${(ml / 1000).toFixed(1)} / ${(target / 1000).toFixed(1)} L`,
      ml,
      target,
      waterStep: profile?.water_step_ml ?? 250,
      prayer: PRAYERS.find((p) => p.key === prayer)?.label ?? '',
      prayerKey: prayer,
      prayerDone: Boolean(islam.mine?.prayers?.[prayer]),
      prayersDone: PRAYERS.filter((p) => islam.mine?.prayers?.[p.key]).length,
      excused: period.on,
      habits: `${done}/${due.length}`,
      habitsDone: done,
      habitsDue: due.length,
      nextHabit: nextHabit ? { id: nextHabit.id, emoji: nextHabit.emoji || '✅', name: nextHabit.name } : null,
      next: pt.next ? `${pt.next.label} ${clock(pt.next.at)}` : '',
      azkar,
      azkarDone: Boolean(islam.mine?.azkar?.[azkar]),
      mood: checkins.find((c) => c.date === today)?.mood ?? 0,
      tasbih: islam.mine?.tasbih ?? 0,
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

/** Keep the home-screen widgets up to date (only in the Android app versions that have them). */
export function useWidgetSync(): void {
  const { summary } = useQuick();
  const json = useMemo(() => JSON.stringify(summary), [summary]);
  useEffect(() => {
    const n = native();
    if (n?.widgetUpdate && !isViewingPartner()) n.widgetUpdate(json);
  }, [json]);
}

/** Does the taps the widgets queued: when the app opens, when the phone says there are new ones, and unseen. */
export function QuickRunner() {
  const q = useQuick();
  const toggleHabit = useToggleHabit();
  const checkins = useTableActions('checkins');
  const viewing = usePartnerStore((s) => s.viewing);
  const [poke, setPoke] = useState(0);
  const busy = useRef(false);
  useEffect(() => {
    const on = () => setPoke((n) => n + 1);
    window.addEventListener('btquick', on);
    return () => window.removeEventListener('btquick', on);
  }, []);
  useEffect(() => {
    const n = native();
    if (!n?.quickTake || busy.current) return;
    const waiting = n.quickCount?.() ?? 0;
    // Taps are always yours: if you were looking at your partner's day, come back to your own first.
    if (waiting && viewing) return viewMe();
    if (!q.loaded) return;
    busy.current = true;
    let taps: Tap[] = [];
    try {
      taps = waiting ? (JSON.parse(n.quickTake() || '[]') as Tap[]).filter((x) => !x.day || x.day === q.today) : [];
    } catch {
      taps = [];
    }
    if (taps.length) apply(taps);
    // Unseen: once it's saved and sent (and the widgets have the new numbers), the phone closes us.
    void (taps.length || BACKGROUND ? syncNow() : Promise.resolve(true)).finally(() => {
      window.setTimeout(() => {
        busy.current = false;
        if ((n.quickCount?.() ?? 0) > 0) setPoke((x) => x + 1); // more taps came in meanwhile
        else if (BACKGROUND) n.quickDone?.();
      }, BACKGROUND ? 4000 : 300);
    });
  }, [poke, q.loaded, viewing]); // eslint-disable-line react-hooks/exhaustive-deps

  function apply(taps: Tap[]) {
    let ml = q.ml;
    let tasbih = q.islam.mine?.tasbih ?? 0;
    const prayers = { ...(q.islam.mine?.prayers ?? {}) };
    let islamChanged = false;
    for (const tap of taps) {
      if (tap.what === 'water') ml += Number(tap.arg) || q.summary.waterStep;
      else if (tap.what === 'prayer' && !q.summary.excused && q.islam.canWrite) {
        const key = (PRAYERS.some((p) => p.key === tap.arg) ? tap.arg : q.prayer) as PrayerKey;
        if (!prayers[key]) {
          prayers[key] = true;
          islamChanged = true;
        }
      } else if (tap.what === 'tasbih' && q.islam.canWrite) {
        tasbih += Math.max(1, Number(tap.arg) || 1);
        islamChanged = true;
      } else if (tap.what === 'habit' && tap.arg) {
        const h = all('habits').find((x) => x.id === tap.arg);
        const doneAlready = all('habit_logs').some((l) => l.habit_id === tap.arg && l.date === q.today);
        if (h && !doneAlready) toggleHabit(h, q.today, false);
      } else if (tap.what === 'mood') {
        const mood = Math.max(1, Math.min(5, Number(tap.arg) || 0));
        const cur = all('checkins').find((c) => c.date === q.today);
        checkins.put({ ...{ date: q.today, mood: 0, energy: 0, stress: 0, note: '' }, ...cur, mood });
      }
    }
    if (ml !== q.ml) q.setWater.mutate(ml);
    if (islamChanged) q.islam.update({ prayers, tasbih });
  }
  return null;
}

/** /quick/azkar, /quick/partner…: a widget tile that opens a page (older widgets also did water and prayer here). */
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
    const to: Record<string, string> = {
      water: '/fuel',
      prayer: '/islam',
      habits: '/life/habits',
      mood: '/life/mood',
      tasbih: '/islam',
      azkar: `/islam/azkar/${q.summary.azkar}`,
      partner: '/us',
    };
    navigate(to[what ?? ''] ?? '/', { replace: true });
  }, [q, what, navigate]);
  return null;
}
