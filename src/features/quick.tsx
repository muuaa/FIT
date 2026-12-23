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
import { useSession } from '@/features/auth/session';
import { useHomeSettings } from '@/hooks/useHome';
import { categoryEmoji, categoryOf, cycleOf, money, sleptMin, todosFor } from '@/lib/life';
import { eventsOn } from '@/lib/plan';
import { addDays, weekdayShort } from '@/lib/date';
import { useWidgetPins } from '@/lib/widgetPins';
import type { IslamDay } from '@/types/db';
import { WIRD_KEYS, WIRD_TIMES, WIRD_ZIKR, wirdCountKey, wirdDoneCount, wirdSet } from '@/lib/wird';
import { sendActivity } from '@/lib/activity';
import { remove, uid, upsert } from '@/lib/localDb';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { daysUntil, weekOf } from '@/lib/plan';
import { fetchWeekSnapshot } from '@/lib/partner';
import { fetchLists, setItemDone } from '@/lib/sharedLists';
import { cloudEnabled } from '@/lib/supabase';
import { dayLabel, dayOf } from '@/lib/split';
import { useProfile as useOwnProfile } from '@/hooks/useProfile';
import { addItem, createList } from '@/lib/sharedLists';
import { EXPENSE_CATEGORIES } from '@/lib/life';
import { sendNudge } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { upcoming, type CustomOpts } from '../../supabase/functions/send-reminders/schedule';
import { usePayBill } from './admin/bills';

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
  const everyday = useEveryday(today);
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
      habitList: due.map((h) => ({ id: h.id, emoji: h.emoji || '✅', name: h.name, done: isDone(h.id) })),
      next: pt.next ? `${pt.next.label} ${clock(pt.next.at)}` : '',
      azkar,
      azkarDone: Boolean(islam.mine?.azkar?.[azkar]),
      mood: checkins.find((c) => c.date === today)?.mood ?? 0,
      tasbih: islam.mine?.tasbih ?? 0,
      wird: Object.fromEntries(
        WIRD_ZIKR.flatMap((z) => {
          const done = wirdDoneCount(islam.mine) === WIRD_KEYS.length || Boolean(islam.mine?.wirdItems?.[z.key]);
          return [
            [z.key, done ? WIRD_TIMES : Math.min(WIRD_TIMES, islam.mine?.counts?.[wirdCountKey(z.key)] ?? 0)],
            [`${z.key}Done`, done],
          ];
        }),
      ),
      partner:
        partner && !hidden
          ? {
              initial: partner.name.slice(0, 1).toUpperCase(),
              last: latest?.text ?? '',
              at: latest ? formatTime(new Date(latest.iso).toTimeString().slice(0, 5)) : '',
              count: act.events.length,
            }
          : null,
      ...everyday,
    },
  };
}

/** A spend to add again with one tap (the widget sends it back as it was given). */
export type Spend = { a: number; c: string; n: string };
const hm = (m: number) => `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`;

/** Money, supplements, to-dos, the next event and last night's sleep, for the everyday widgets. */
function useEveryday(today: string) {
  const me = useSession((s) => s.user?.id);
  const home = useHomeSettings();
  const { data: expenses = [] } = useTable('expenses'); // only yours while quick hide is on
  const { data: supps = [] } = useTable('supplements');
  const { data: suppLogs = [] } = useTable('supplement_logs');
  const { data: todos = [] } = useTable('todos');
  const { data: todoDone = [] } = useTable('todo_done');
  const { data: events = [] } = useTable('events');
  const { data: sleeps = [] } = useTable('sleep_logs');
  const hidden = usePrivacy((st) => st.hidden);
  const cur = home.currency;
  const mStart = home.month_start;
  const month = cycleOf(today, mStart);
  const sum = (xs: { amount: number }[]) => xs.reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const monthTotal = sum(expenses.filter((e) => cycleOf(e.date, mStart) === month));
  // Your usual spends, most often first: one tap adds the same again.
  const since = addDays(today, -60);
  const counts = new Map<string, { s: Spend; n: number; last: string }>();
  for (const e of expenses) {
    if (e.date < since || (e.by && e.by !== me)) continue;
    const s: Spend = { a: Number(e.amount), c: categoryOf(e.category), n: e.note.trim() };
    const k = JSON.stringify(s);
    const c = counts.get(k) ?? { s, n: 0, last: '' };
    c.n++;
    if (e.created_at > c.last) c.last = e.created_at;
    counts.set(k, c);
  }
  const usual = [...counts.values()].sort((x, y) => y.n - x.n || y.last.localeCompare(x.last)).slice(0, 3);

  const active = supps.filter((x) => x.active).sort((a, b) => a.position - b.position);
  const taken = new Set(suppLogs.filter((l) => l.date === today).map((l) => l.supplement_id));
  const nextSupp = active.find((x) => !taken.has(x.id));

  const doneKeys = new Set(todoDone.map((d) => `${d.todo_id}|${d.date}`));
  const items = todosFor(todos, doneKeys, today, today);
  const open = items.filter((i) => !i.done);

  const mine = events.filter((e) => e.who === 'both' || e.who === me || (!hidden && e.who !== me));
  const nowHm = new Date().toTimeString().slice(0, 5);
  const todayLeft = eventsOn(mine, today).filter((e) => !e.time || e.time >= nowHm);
  const tomorrow = eventsOn(mine, addDays(today, 1));
  const ev = todayLeft[0] ?? tomorrow[0];
  const night = sleeps.find((x) => x.date === today) ?? sleeps.find((x) => x.date === addDays(today, -1));

  // Bills: the next one due.
  const { data: bills = [] } = useTable('bills');
  const bill = [...bills].sort((a, b) => a.next_due.localeCompare(b.next_due))[0];
  const billIn = bill ? daysUntil(bill.next_due, today) : 0;

  // Workout: today's day in your split, done or not.
  const { data: profile } = useOwnProfile();
  const { data: sessions = [] } = useTable('workout_sessions');
  const doneToday = sessions.find((x) => x.date === today && x.ended_at);
  const planned = me ? dayOf(profile, me, new Date(`${today}T12:00:00`)) : null;
  const weekDone = sessions.filter((x) => x.ended_at && x.date >= weekOf(today)[0] && x.date <= today).length;

  // Grocery list (the shared one called Groceries / Shopping, else the first list): what's still to get.
  const widgets = hasWidget();
  const lists = useQuery({ queryKey: ['sharedLists'], queryFn: fetchLists, enabled: widgets && cloudEnabled, staleTime: 60_000, retry: 0 });
  const list = lists.data?.lists.find((l) => /grocer|shopping|بقال|تسوق/i.test(l.name)) ?? lists.data?.lists[0];
  const toGet = list ? (lists.data?.items ?? []).filter((i) => i.list_id === list.id && !i.done) : [];

  // Reminders: what's still to come today (else the next few), presets and your own.
  const reminders = useQuery({
    queryKey: ['reminders'],
    enabled: widgets && cloudEnabled,
    staleTime: 10 * 60_000,
    retry: 0,
    queryFn: async () => {
      const { data, error } = await supabase!.from('reminders').select('id,kind,title,times,days,enabled,opts').eq('enabled', true);
      if (error) throw new Error(error.message);
      return (data ?? []) as { id: string; kind: string; title: string; times: string[]; days: number[]; enabled: boolean; opts: CustomOpts | null }[];
    },
  });
  const PRESET: Record<string, string> = { water: '💧 Drink water', supplements: '💊 Supplements', weighin: '⚖️ Weigh-in', workout: '🏋️ Workout', habits: '🎯 Habits', journal: '📓 Journal', bedtime: '😴 Bedtime', review: '🔄 Weekly review' };
  const wd = new Date(`${today}T12:00:00`).getDay();
  // Only today's reminders: the ones still to come, then the ones already gone by (dimmed).
  const remind: { title: string; time: string }[] = [];
  for (const r of reminders.data ?? []) {
    if (r.kind === 'custom') {
      for (const u of upcoming(r.opts, r.days ?? [], r.times ?? [], today, '', 48)) if (u.date === today) remind.push({ title: `${r.opts?.emoji ?? '🔔'} ${r.title}`, time: u.time });
    } else if (PRESET[r.kind] && (!r.days?.length || r.days.includes(wd))) {
      for (const tm of r.times ?? []) remind.push({ title: t(PRESET[r.kind]), time: tm });
    }
  }
  remind.sort((a, b) => Number(a.time < nowHm) - Number(b.time < nowHm) || a.time.localeCompare(b.time));
  // "My reminders" widget: the ones you pinned, or else all your custom ones, each with when it's next.
  const pins = useWidgetPins();
  const pinned = (reminders.data ?? []).filter((r) => pins.includes(r.id));
  const mineSrc = pinned.length ? pinned : (reminders.data ?? []).filter((r) => r.kind === 'custom');
  const tomorrowDay = addDays(today, 1);
  const myReminders = mineSrc
    .map((r) => {
      const custom = r.kind === 'custom';
      const next = custom
        ? upcoming(r.opts, r.days ?? [], r.times ?? [], today, nowHm, 1)[0]
        : upcoming(null, r.days ?? [], r.times ?? [], today, nowHm, 1)[0];
      const title = custom ? `${r.opts?.emoji ?? '🔔'} ${r.title}` : t(PRESET[r.kind] ?? r.kind);
      if (!next) return { title, when: t('Done'), key: '9', later: true };
      const day = next.date === today ? '' : next.date === tomorrowDay ? `${t('Tomorrow')} ` : `${weekdayShort(new Date(`${next.date}T12:00:00`).getDay())} `;
      return { title, when: `${day}${formatTime(next.time)}`, key: next.date + next.time, later: next.date !== today };
    })
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(0, 30)
    .map(({ title, when, later }) => ({ title, when, later }));
  const reminderList = remind.slice(0, 30).map((r) => ({ title: r.title, when: formatTime(r.time), past: r.time < nowHm }));

  // This week for both of you (only you while quick hide is on).
  const partner = usePartnerStore((st) => st.partner);
  const days = weekOf(today).filter((d) => d <= today);
  const weekOpts = { staleTime: 30 * 60_000, retry: 0, enabled: widgets && Boolean(me) } as const;
  const myWeek = useQuery({ queryKey: ['widget-week', me, days.length, today], queryFn: () => fetchWeekSnapshot(me!, days), ...weekOpts });
  const theirWeek = useQuery({
    queryKey: ['widget-week', partner?.id, days.length, today],
    queryFn: () => fetchWeekSnapshot(partner!.id, days),
    ...weekOpts,
    enabled: weekOpts.enabled && Boolean(partner) && !hidden,
  });
  const weekLine = (w: typeof myWeek.data) =>
    w
      ? {
          habits: w.habitsDue ? `${Math.round((w.habitsDone / w.habitsDue) * 100)}%` : '—',
          water: `${w.waterDays}/${days.length}`,
          workouts: String(w.workouts),
          sleep: w.sleepMin !== null ? hm(w.sleepMin) : '—',
        }
      : null;

  return {
    money: {
      today: money(sum(expenses.filter((e) => e.date === today)), cur),
      month: money(monthTotal, cur),
      budget: home.monthly_budget > 0 ? money(home.monthly_budget, cur) : '',
      left: home.monthly_budget > 0 ? money(Math.max(0, home.monthly_budget - monthTotal), cur) : '',
      usual: usual.map((u) => ({ label: `${categoryEmoji(u.s.c)} ${u.s.n || t(u.s.c)}`, amount: money(u.s.a, cur), arg: JSON.stringify(u.s) })),
    },
    supp: { next: nextSupp ? { id: nextSupp.id, name: nextSupp.name } : null, taken: active.filter((x) => taken.has(x.id)).length, of: active.length },
    todo: { next: open[0] ? { id: open[0].todo.id, title: open[0].todo.title, overdue: open[0].overdue } : null, left: open.length, of: items.length },
    event: ev
      ? { title: `${ev.emoji ?? ''} ${ev.title}`.trim(), when: `${todayLeft[0] ? t('Today') : t('Tomorrow')}${ev.time ? ` · ${formatTime(ev.time)}` : ''}` }
      : null,
    sleep: night ? { total: hm(sleptMin(night)), range: `${formatTime(night.bed)} → ${formatTime(night.wake)}`, date: night.date } : null,
    bill: bill
      ? {
          title: `${bill.emoji ?? ''} ${bill.name}`.trim(),
          amount: bill.amount > 0 ? money(bill.amount, cur) : '',
          when: billIn < 0 ? t('{n} days late', { n: -billIn }) : billIn === 0 ? t('Due today') : billIn === 1 ? t('Due tomorrow') : t('In {n} days', { n: billIn }),
          late: billIn <= 0,
        }
      : null,
    workout: {
      today: doneToday ? `✓ ${dayLabel(doneToday.day_type)}` : planned ? dayLabel(planned) : t('Rest day'),
      done: Boolean(doneToday),
      week: weekDone,
    },
    grocery: list ? { id: list.id, name: list.name, left: toGet.length, items: toGet.slice(0, 30).map((i) => ({ id: i.id, text: i.text })) } : null,
    suppList: active.map((x) => ({ id: x.id, name: x.name, taken: taken.has(x.id) })),
    todoList: items.filter((i) => !i.overdue).slice(0, 30).map((i) => ({ id: i.todo.id, title: i.todo.title, done: i.done, overdue: i.overdue })),
    eventList: [
      ...eventsOn(mine, today).map((e) => ({ title: `${e.emoji ?? ''} ${e.title}`.trim(), when: e.time ? formatTime(e.time) : t('All day'), past: Boolean(e.time && e.time < nowHm) })),
    ].slice(0, 30),
    reminders: reminderList,
    myReminders,
    myRemindersPinned: pinned.length > 0,
    billId: bill?.id ?? '',
    categories: EXPENSE_CATEGORIES.map((c) => ({ id: c.id, label: `${c.emoji} ${t(c.id)}` })),
    currency: cur,
    nudges: partner && !hidden ? ['❤️ Thinking of you', '💧 Drink some water!', '🏋️ Time to train. You’ve got this!', '😴 Bedtime. Come sleep!', '🤲 Don’t forget to pray', '🍽️ Have you eaten?'].map((x) => t(x)) : [],
    week: { me: weekLine(myWeek.data), partner: hidden ? null : weekLine(theirWeek.data), initial: hidden ? '' : (partner?.name.slice(0, 1).toUpperCase() ?? '') },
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
  const expenses = useTableActions('expenses');
  const todoDone = useTableActions('todo_done');
  const todoRows = useTableActions('todos');
  const me = useSession((s) => s.user?.id);
  const qc = useQueryClient();
  const home = useHomeSettings();
  const payBill = usePayBill();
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
    const online = taps.length ? apply(taps) : [];
    // Unseen: once it's saved and sent (and the widgets have the new numbers), the phone closes us.
    void Promise.allSettled(online)
      .then(() => (online.length ? qc.invalidateQueries({ queryKey: ['sharedLists'] }) : undefined))
      .then(() => (taps.length || BACKGROUND ? syncNow() : true))
      .finally(() => {
      window.setTimeout(() => {
        busy.current = false;
        if ((n.quickCount?.() ?? 0) > 0) setPoke((x) => x + 1); // more taps came in meanwhile
        else if (BACKGROUND) n.quickDone?.();
      }, BACKGROUND ? 4000 : 300);
    });
  }, [poke, q.loaded, viewing]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Does the taps; returns what's still being sent (shared-list ticks go straight to the server). */
  function apply(taps: Tap[]): Promise<unknown>[] {
    const online: Promise<unknown>[] = [];
    let ml = q.ml;
    let tasbih = q.islam.mine?.tasbih ?? 0;
    const prayers = { ...(q.islam.mine?.prayers ?? {}) };
    let islamChanged = false;
    let azkar = q.islam.mine?.azkar;
    // Istighfar / salawat taps from their widgets: counted here, saved with the rest in one go.
    let counts = q.islam.mine?.counts;
    let wird: Partial<IslamDay> = {};
    for (const t0 of taps) {
      const tap = { ...t0, arg: t0.arg ?? '' };
      if (tap.what === 'water') ml += Number(tap.arg) || q.summary.waterStep;
      else if (tap.what === 'prayer' && !q.summary.excused && q.islam.canWrite) {
        const key = (PRAYERS.some((p) => p.key === tap.arg) ? tap.arg : q.prayer) as PrayerKey;
        if (!prayers[key]) {
          prayers[key] = true;
          islamChanged = true;
        }
      } else if (tap.what === 'wird' && (tap.arg === 'istighfar' || tap.arg === 'salawat') && q.islam.canWrite) {
        const day = { ...q.islam.mine, ...wird, counts } as IslamDay;
        if (!(day.wirdItems?.[tap.arg] || (day.wird && !day.wirdItems))) {
          const n = Math.min(WIRD_TIMES, (counts?.[wirdCountKey(tap.arg)] ?? 0) + 1);
          counts = { ...(counts ?? {}), [wirdCountKey(tap.arg)]: n };
          if (n >= WIRD_TIMES) wird = { ...wird, ...wirdSet(day, tap.arg, true) };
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
      } else if (tap.what === 'expense' && tap.arg) {
        try {
          const sp = JSON.parse(tap.arg) as Spend;
          if (sp.a > 0 && sp.a < 1_000_000) {
            expenses.insert({ id: uid(), date: q.today, amount: sp.a, category: categoryOf(sp.c), note: sp.n || '', by: me, created_at: new Date().toISOString() });
            sendActivity('expense', { amount: money(sp.a, home.currency), what: sp.n || categoryOf(sp.c) });
          }
        } catch {
          /* not a spend */
        }
      } else if (tap.what === 'supp' && tap.arg) {
        const match = (l: { supplement_id: string; date: string }) => l.supplement_id === tap.arg && l.date === q.today;
        if (!all('supplement_logs').some(match)) upsert('supplement_logs', { supplement_id: tap.arg, date: q.today, taken_at: new Date().toISOString() }, match);
        void qc.invalidateQueries();
      } else if (tap.what === 'todo' && tap.arg) {
        const td = all('todos').find((x) => x.id === tap.arg);
        if (td && td.repeat === 'none') {
          if (!td.done_at) todoRows.patch(td.id, { done_at: new Date().toISOString() });
        } else if (td && !all('todo_done').some((d) => d.todo_id === td.id && d.date === q.today)) todoDone.put({ todo_id: td.id, date: q.today });
      } else if (tap.what === 'item' && tap.arg) {
        online.push(setItemDone(tap.arg, true));
      } else if (tap.what === 'habit-toggle' && tap.arg) {
        const h = all('habits').find((x) => x.id === tap.arg);
        const on = all('habit_logs').some((l) => l.habit_id === tap.arg && l.date === q.today);
        if (h) toggleHabit(h, q.today, on);
      } else if (tap.what === 'supp-toggle' && tap.arg) {
        const match = (l: { supplement_id: string; date: string }) => l.supplement_id === tap.arg && l.date === q.today;
        if (all('supplement_logs').some(match)) remove('supplement_logs', match);
        else upsert('supplement_logs', { supplement_id: tap.arg, date: q.today, taken_at: new Date().toISOString() }, match);
        void qc.invalidateQueries();
      } else if (tap.what === 'todo-toggle' && tap.arg) {
        const td = all('todos').find((x) => x.id === tap.arg);
        if (td?.repeat === 'none') todoRows.patch(td.id, { done_at: td.done_at ? null : new Date().toISOString() });
        else if (td) {
          if (all('todo_done').some((d) => d.todo_id === td.id && d.date === q.today)) todoDone.remove(`${td.id}|${q.today}`);
          else todoDone.put({ todo_id: td.id, date: q.today });
        }
      } else if (tap.what === 'addtodo' && tap.arg.trim()) {
        todoRows.insert({ id: uid(), title: tap.arg.trim(), date: q.today, repeat: 'none', done_at: null, note: '', created_at: new Date().toISOString() });
        sendActivity('todo', { title: tap.arg.trim() });
      } else if (tap.what === 'additem' && tap.arg.trim()) {
        const text = tap.arg.trim();
        const listId = q.summary.grocery?.id;
        online.push((listId ? addItem(listId, text) : createList(t('Groceries')).then((l) => addItem(l.id, text))).then(() => sendActivity('list', { item: text, list: q.summary.grocery?.name ?? t('Groceries') })));
      } else if (tap.what === 'addreminder' && tap.arg && supabase) {
        try {
          const r = JSON.parse(tap.arg) as { title: string; time: string; daily?: boolean; date?: string };
          if (r.title?.trim() && /^\d\d:\d\d$/.test(r.time)) {
            const start = r.date && r.date >= q.today ? r.date : q.today;
            const opts: CustomOpts = { repeat: r.daily ? 'daily' : 'once', every: 1, start, emoji: '🔔' };
            const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
            online.push(
              Promise.resolve(
                supabase
                  .from('reminders')
                  .upsert({ kind: 'custom', title: r.title.trim(), times: [r.time], days: [], enabled: true, smart: false, tz: tzName, opts, updated_at: new Date().toISOString() }, { onConflict: 'user_id,kind,title' }),
              ).then(() => qc.invalidateQueries({ queryKey: ['reminders'] })),
            );
          }
        } catch {
          /* not a reminder */
        }
      } else if (tap.what === 'paybill' && tap.arg) {
        const b = all('bills').find((x) => x.id === tap.arg);
        if (b) payBill(b);
      } else if (tap.what === 'nudge' && tap.arg.trim()) {
        online.push(sendNudge(tap.arg.trim()));
      } else if (tap.what === 'azkar-done' && q.islam.canWrite) {
        const which = tap.arg === 'evening' ? 'evening' : 'morning';
        if (!azkar?.[which]) {
          azkar = { ...(azkar ?? {}), [which]: true };
          islamChanged = true;
        }
      }
    }
    if (ml !== q.ml) q.setWater.mutate(ml);
    if (islamChanged) q.islam.update({ prayers, tasbih, ...(azkar ? { azkar } : {}), ...(counts ? { counts } : {}), ...wird });
    return online;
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
      money: '/life/money?add=1',
      supp: '/fuel',
      todo: '/plan',
      event: '/plan',
      sleep: '/life/sleep',
      bill: '/life/bills',
      workout: '/train',
      grocery: '/life/lists',
      week: '/us/review',
      reminders: '/settings/reminders',
      myreminders: '/settings/reminders',
      tasbih: '/islam',
      istighfar: '/islam',
      salawat: '/islam',
      azkar: `/islam/azkar/${q.summary.azkar}`,
      partner: '/us',
    };
    navigate(to[what ?? ''] ?? '/', { replace: true });
  }, [q, what, navigate]);
  return null;
}
