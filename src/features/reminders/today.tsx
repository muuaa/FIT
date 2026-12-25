/**
 * Today's reminders as a checklist (Home's bell). Things the app already knows about (prayers, azkar,
 * habits, supplements, water) are ticked for real; for anything else a tick means "done, stop
 * reminding me", saved in `reminder_ticks`, which the reminder server checks before sending.
 */
import { useEffect } from 'react';
import { useIslamDay, usePeriodToday } from '@/features/islam/IslamPage';
import { useGoesToJumuah } from '@/features/islam/jumuah';
import { useToggleHabit } from '@/features/life/habits';
import { useProfile } from '@/hooks/useProfile';
import { useSupplementLogs, useSupplements, useToggleSupplementTaken } from '@/hooks/useSupplements';
import { useTable, useTableActions } from '@/hooks/useTable';
import { usePrayerDay, useToday } from '@/hooks/useToday';
import { useNow } from '@/hooks/useNow';
import { useSetWater, useWater } from '@/hooks/useWater';
import { useTodaySessions } from '@/hooks/useWorkouts';
import { addDays, dayStart, parseISODate, toISODate } from '@/lib/date';
import { t } from '@/lib/i18n';
import { habitDueOn } from '@/lib/life';
import { usePartnerStore } from '@/lib/partner';
import { weekOf } from '@/lib/plan';
import { DEFAULT_METHOD } from '@/lib/prayerTimes';
import { clearNotifications } from '@/lib/push';
import type { IslamDay } from '@/types/db';
import { prayerMinutes } from '../../../supabase/functions/send-reminders/prayer';
import { islamEvents } from '../../../supabase/functions/send-reminders/islam';
import { dueOn, timesOn, type CustomOpts } from '../../../supabase/functions/send-reminders/schedule';
import { useReminders, type Kind, type Reminder } from './data';

export interface TodayReminder {
  key: string;
  emoji: string;
  title: string;
  /** "HH:MM" it goes off (or went off last). */
  time: string;
  /** Date and time, to sort by. */
  at: string;
  sub?: string;
  passed: boolean;
  done: boolean;
  /** The notifications it shows on the phone. */
  tags: string[];
  /** Tick or untick; missing when it's done by itself (e.g. a finished workout). */
  toggle?: () => void;
  /** Where it's done in the app. */
  open?: string;
  /** The tab it belongs to: gone from the list when that tab is hidden. */
  tab?: string;
}

const PRESET: Partial<Record<Kind, { emoji: string; title: string; open?: string; tab?: string }>> = {
  water: { emoji: '💧', title: 'Drink water', open: '/fuel', tab: '/health' },
  supplements: { emoji: '💊', title: 'Supplements', open: '/fuel', tab: '/health' },
  weighin: { emoji: '⚖️', title: 'Morning weigh-in', open: '/progress', tab: '/health' },
  workout: { emoji: '🏋️', title: 'Workout', open: '/train', tab: '/health' },
  habits: { emoji: '🎯', title: 'Habits', open: '/life/habits', tab: '/life' },
  journal: { emoji: '📓', title: 'Journal', open: '/life/journal', tab: '/life' },
  bedtime: { emoji: '😴', title: 'Bedtime' },
  review: { emoji: '🔄', title: 'Weekly review', open: '/us/review', tab: '/us' },
};
/** Without days of its own, the workout reminder goes off on these (as on the server). */
const TRAINING = [4, 5, 6, 1, 2];
const wdOf = (date: string) => parseISODate(date).getDay();
const splitEmoji = (s: string): [string, string] => {
  const i = s.indexOf(' ');
  return [s.slice(0, i), s.slice(i + 1)];
};

/** `tags`: notifications about things that are done, to take away from the phone. */
export function useTodayReminders(): { rows: TodayReminder[]; tags: string[]; loading: boolean; failed: boolean; none: boolean } {
  const today = useToday();
  const prayerDay = usePrayerDay();
  const now = new Date(useNow(true, 30_000));
  const q = useReminders();
  const { data: profile } = useProfile();
  const { data: ticks = [] } = useTable('reminder_ticks');
  const tickActions = useTableActions('reminder_ticks');
  const islam = useIslamDay(prayerDay);
  const period = usePeriodToday(prayerDay);
  const jumuah = useGoesToJumuah();
  const { data: habits = [] } = useTable('habits');
  const { data: habitLogs = [] } = useTable('habit_logs');
  const toggleHabit = useToggleHabit();
  const { data: ml = 0 } = useWater(today);
  const setWater = useSetWater(today);
  const { data: supps = [] } = useSupplements();
  const { data: taken = [] } = useSupplementLogs(today);
  const takeSupp = useToggleSupplementTaken(today);
  const { data: sessions = [] } = useTodaySessions();
  const { data: weights = [] } = useTable('bodyweight_logs');
  const { data: journal = [] } = useTable('journal');
  const { data: reviews = [] } = useTable('reviews');

  const nowAt = `${toISODate(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  // Your day can start after midnight: until then it's still yesterday, and a 1 AM reminder is part of it.
  const startsAt = `${String(dayStart()).padStart(2, '0')}:00`;
  const dates = dayStart() ? [today, addDays(today, 1)] : [today];
  const inDay = (date: string, time: string) => (date === today ? time >= startsAt : time < startsAt);

  const ticksOf = (id: string, date: string) => ticks.find((x) => x.reminder_id === id && x.date === date)?.times ?? [];
  const isTicked = (id: string, date: string, time: string) => ticksOf(id, date).some((x) => x === '*' || x === time);
  const setTick = (id: string, date: string, times: string[], on: boolean) => {
    const rest = ticksOf(id, date).filter((x) => !times.includes(x));
    tickActions.put({ reminder_id: id, date, times: on ? [...rest, ...times] : rest });
  };

  const rows: TodayReminder[] = [];
  const cleared: string[] = [];

  const islamRows = (r: Reminder) => {
    const place = profile?.prayer_place;
    if (!place) return;
    const tz = -new Date(`${prayerDay}T12:00:00`).getTimezoneOffset() / 60;
    const times = prayerMinutes(prayerDay, place, tz, profile?.prayer_method ?? DEFAULT_METHOD, Boolean(profile?.asr_hanafi));
    const day = islam.mine;
    for (const e of islamEvents(r.kind, r.opts, times, wdOf(prayerDay), jumuah)) {
      const tag = `islam-${e.key}`;
      const [group, k] = e.key.split('-');
      if (group === 'p' && period.on) {
        cleared.push(tag);
        continue;
      }
      const done = e.done(day ?? {});
      const patch = (on: boolean): Partial<Omit<IslamDay, 'by' | 'date'>> => {
        if (group === 'p') return { prayers: { ...(day?.prayers ?? {}), [k]: on } };
        // One tick covers waking up and the morning azkar together, as on the Islam page.
        if (group === 'a') return { azkar: { ...(day?.azkar ?? {}), [k]: on, ...(k === 'morning' ? { wakeup: on } : {}) } };
        if (k === 'kahf') return { kahf: on };
        return { friday: { ...(day?.friday ?? {}), [k === 'jumuah' ? 'early' : k]: on } };
      };
      const [emoji, title] = splitEmoji(e.title);
      // A before-sleep time after midnight belongs to the night of this prayer day.
      const date = k === 'sleep' && e.time < '05:00' ? addDays(prayerDay, 1) : prayerDay;
      const at = `${date} ${e.time}`;
      rows.push({
        key: `${r.id}-${e.key}`,
        emoji,
        // The time has its own place in the list.
        title: group === 'p' ? title.replace(/ (·|in \d).*$/, '') : title,
        time: e.time,
        at,
        passed: at <= nowAt,
        done,
        tags: [tag],
        toggle: () => islam.update(patch(!done)),
        open: group === 'p' ? undefined : e.url.replace(/^\/FIT/, ''),
        tab: '/islam',
      });
    }
  };

  /** The time this reminder is at now: the last one gone by, else the first to come. */
  const current = (slots: { date: string; time: string }[]) => [...slots].reverse().find((s) => `${s.date} ${s.time}` <= nowAt) ?? slots[0];

  const customRows = (r: Reminder) => {
    const o = (r.opts ?? {}) as CustomOpts;
    const slots = dates.flatMap((date) => (dueOn(o, r.days, date, wdOf(date)) ? timesOn(o, r.times).filter((time) => inDay(date, time)).map((time) => ({ date, time })) : []));
    if (!slots.length) return;
    const every = Boolean(o.interval?.mins);
    // Every few hours is one row that comes back each time; set times are a row each.
    for (const s of every ? [current(slots)] : slots) {
      const at = `${s.date} ${s.time}`;
      const done = isTicked(r.id, s.date, s.time);
      // Ticking the 4 o'clock one also settles the ones missed before it.
      const before = every ? slots.filter((x) => x.date === s.date && x.time <= s.time).map((x) => x.time) : [s.time];
      rows.push({
        key: `${r.id}-${at}`,
        emoji: o.emoji || '🔔',
        title: r.title || t('Reminder'),
        time: s.time,
        at,
        sub: o.note || undefined,
        passed: at <= nowAt,
        done,
        tags: [...(every ? [`custom-${r.id}`] : []), ...before.map((x) => `custom-${r.id}-${x}`)],
        toggle: () => setTick(r.id, s.date, before, !done),
      });
    }
  };

  const presetRow = (r: Reminder) => {
    const days = r.kind === 'workout' && !r.days.length ? TRAINING : r.days;
    const slots = dates.flatMap((date) => (!days.length || days.includes(wdOf(date)) ? [...r.times].sort().filter((time) => inDay(date, time)).map((time) => ({ date, time })) : []));
    if (!slots.length) return;
    const s = current(slots);
    const at = `${s.date} ${s.time}`;
    const ticked = isTicked(r.id, s.date, s.time);
    const row = { key: r.id, time: s.time, at, passed: at <= nowAt, tags: [`replete-${r.kind}`] };

    if (r.kind === 'habit') {
      const h = habits.find((x) => x.id === r.title);
      if (!h || h.archived) return;
      const on = habitLogs.some((l) => l.habit_id === h.id && l.date === today);
      rows.push({ ...row, emoji: h.emoji || '🎯', title: h.name, done: on, tags: [`habit-${h.id}`], toggle: () => toggleHabit(h, today, on), tab: '/life' });
      return;
    }
    const p = PRESET[r.kind];
    if (!p) return;
    const base = { ...row, emoji: p.emoji, title: t(p.title), open: p.open, tab: p.tab };

    if (r.kind === 'water') {
      const target = profile?.water_target_ml ?? 4000;
      const step = profile?.water_step_ml ?? 250;
      const full = ml >= target;
      const times = slots.filter((x) => x.date === s.date && x.time <= s.time).map((x) => x.time);
      rows.push({
        ...base,
        sub: t('{ml} of {target} L · a tick adds {step} ml', { ml: (ml / 1000).toFixed(1), target: (target / 1000).toFixed(1), step }),
        done: full || ticked,
        // Reached the goal without ticking this one: nothing to take back.
        toggle: full && !ticked ? undefined : () => {
          setTick(r.id, s.date, times, !ticked);
          setWater.mutate(ml + (ticked ? -step : step));
        },
      });
      return;
    }
    if (r.kind === 'supplements') {
      const active = supps.filter((x) => x.active);
      if (!active.length) return;
      const left = active.filter((x) => !taken.includes(x.id));
      const done = !left.length;
      rows.push({
        ...base,
        sub: (done ? active : left).map((x) => x.name).join(', '),
        done,
        toggle: () => (done ? active : left).forEach((x) => takeSupp.mutate({ id: x.id, taken: !done })),
      });
      return;
    }
    const due = habits.filter((h) => habitDueOn(h, today));
    const habitsLeft = due.filter((h) => !habitLogs.some((l) => l.habit_id === h.id && l.date === today)).length;
    const review = reviews.find((x) => x.week === weekOf(today)[0]);
    const real =
      r.kind === 'weighin' ? weights.some((w) => w.date === today)
      : r.kind === 'workout' ? sessions.length > 0
      : r.kind === 'journal' ? journal.some((j) => j.date === today)
      : r.kind === 'habits' ? due.length > 0 && !habitsLeft
      : r.kind === 'review' ? Boolean(review && [review.wins, review.hard, review.proud, review.focus].some((x) => x?.trim()))
      : false;
    rows.push({
      ...base,
      sub: r.kind === 'habits' && habitsLeft ? t('{n} left today', { n: habitsLeft }) : undefined,
      done: real || ticked,
      // A tick settles it for the whole day.
      toggle: real ? undefined : () => setTick(r.id, s.date, ['*'], !ticked),
    });
  };

  const on = (q.data ?? []).filter((r) => r.enabled);
  for (const r of on) {
    if (r.kind === 'prayer' || r.kind === 'azkar' || r.kind === 'friday') islamRows(r);
    else if (r.kind === 'custom') customRows(r);
    else presetRow(r);
  }
  rows.sort((a, b) => a.at.localeCompare(b.at));
  for (const r of rows) if (r.done) cleared.push(...r.tags);
  return { rows, tags: cleared, loading: q.isPending && q.fetchStatus !== 'idle', failed: q.isError && !q.data, none: !on.length };
}

/** Whatever is done in the app, by any route (a widget too), leaves the phone's notifications. */
export function ClearDoneNotifications() {
  // While you look at your partner's side the data is theirs, and the notifications are yours.
  return usePartnerStore((s) => s.viewing) ? null : <ClearDone />;
}
function ClearDone() {
  const tags = JSON.stringify(useTodayReminders().tags);
  useEffect(() => {
    const clear = () => void clearNotifications(JSON.parse(tags) as string[]).catch(() => undefined);
    clear();
    // One can arrive after it was ticked (the tick hadn't reached the server yet).
    const back = () => document.visibilityState === 'visible' && clear();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('btresume', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('btresume', back);
    };
  }, [tags]);
  return null;
}
