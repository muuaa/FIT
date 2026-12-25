/**
 * "{name}'s day": everything the other person did on a day, each with its time, newest first.
 * Built from the time stamps saved on every check (row.at) — prayers, habits, water, meals, workouts,
 * supplements, routines, chores, spending, pics… Rows saved before stamps existed fall back to the
 * time the server last saved them.
 */
import { useQuery } from '@tanstack/react-query';
import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { formatTime } from '@/components/ui/TimePicker';
import { whenText } from '@/components/ui/When';
import { MOOD } from '@/features/life/checkin';
import { useTable, useTableEveryone } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { addDays } from '@/lib/date';
import { t } from '@/lib/i18n';
import { SURAHS } from '@/lib/islam';
import { categoryOf, money } from '@/lib/life';
import type { Stamps } from '@/lib/localDb';
import { useOtherPerson } from '@/lib/partner';
import { usePrivacy } from '@/lib/privacy';
import { supabase } from '@/lib/supabase';

type Raw = { tbl: string; data: Record<string, unknown>; updated_at: string; updated_by?: string | null };
export type Event = { iso: string; text: string; approx?: boolean };

const PRAYER: Record<string, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const ISLAM: Record<string, string> = {
  duha: 'Prayed Duha',
  qiyam: 'Prayed Qiyam',
  witr: 'Prayed Witr',
  ishaSunnah: 'Isha sunnah',
  wird: 'Daily wird',
  quranToday: 'Read Quran',
  kahf: 'Read Al-Kahf',
};
const AZKAR: Record<string, string> = { morning: 'Morning azkar', evening: 'Evening azkar', sleep: 'Sleep azkar', wakeup: 'Waking-up azkar', duha: 'Azkar after Duha', qiyam: 'Azkar after Qiyam & Witr' };
const humanize = (s: string) => s.replace(/[_.]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, (c) => c.toUpperCase());
const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00`).toISOString();

interface Names {
  habits: Map<string, string>;
  supplements: Map<string, string>;
  routines: Map<string, { name: string; steps: string[] }>;
  todos: Map<string, string>;
  currency: string;
}

/** Turn one saved row into the moments it records. */
function eventsOf(r: Raw, date: string, n: Names): Event[] {
  const d = r.data;
  const stamps = (d.at ?? {}) as Stamps;
  const out: Event[] = [];
  const push = (iso: string | null | undefined, text: string, approx = false) => {
    if (iso && !Number.isNaN(new Date(iso).getTime())) out.push({ iso, text, approx });
  };
  const has = Object.keys(stamps).length > 0;
  const created = (stamps._ as string | undefined) ?? (has ? undefined : r.updated_at);
  const approx = !has;

  switch (r.tbl) {
    case 'islam_days': {
      for (const [path, iso] of Object.entries(stamps)) {
        if (typeof iso !== 'string' || path === '_') continue;
        const [group, key] = path.split('.');
        if (group === 'prayers') push(iso, t('Prayed {p}', { p: PRAYER[key] ?? key }));
        else if (group === 'sunnah') push(iso, t('{p} sunnah', { p: PRAYER[key] ?? key }));
        else if (group === 'afterAzkar') push(iso, t('Azkar after {p}', { p: PRAYER[key] ?? key }));
        else if (group === 'azkar') push(iso, t(AZKAR[key] ?? `${humanize(key)} azkar`));
        else if (ISLAM[group]) push(iso, t(ISLAM[group]));
        else if (!path.endsWith('~')) push(iso, humanize(group));
      }
      for (const [iso, p] of (stamps['pages~'] as [string, number][] | undefined) ?? []) if (p > 0) push(iso, t('Read {n} pages of Quran', { n: p }));
      for (const [iso, c] of (stamps['tasbih~'] as [string, number][] | undefined) ?? []) if (c > 0) push(iso, t('Tasbih +{n}', { n: c }));
      if (!has) {
        const prayed = Object.entries((d.prayers ?? {}) as Record<string, boolean>).filter(([, v]) => v).map(([k]) => PRAYER[k] ?? k);
        if (prayed.length) push(r.updated_at, t('Prayers: {list}', { list: prayed.join(', ') }), true);
      }
      break;
    }
    case 'habit_logs':
      push(created, n.habits.get(String(d.habit_id)) ?? t('Habit done'), approx);
      break;
    case 'water_days': {
      const log = (stamps['ml~'] as [string, number][] | undefined) ?? [];
      for (const [iso, ml] of log) push(iso, ml > 0 ? t('Drank {n} ml water', { n: ml }) : t('Took back {n} ml water', { n: -ml }));
      if (!log.length && Number(d.ml) > 0) push((stamps.ml as string | undefined) ?? r.updated_at, t('Water: {n} ml so far', { n: Number(d.ml) }), !stamps.ml);
      break;
    }
    case 'supplement_logs':
      push((d.taken_at as string) ?? created, t('Took {name}', { name: n.supplements.get(String(d.supplement_id)) ?? t('a supplement') }));
      break;
    case 'food_entries':
      push(created ?? (d.created_at as string), `${t('Ate {name}', { name: String(d.name || t('something')) })}${d.kcal ? ` · ${Math.round(Number(d.kcal))} kcal` : ''}`);
      break;
    case 'checkins': {
      const mood = Number(d.mood);
      push(created, `${t('Checked in')}${mood ? ` ${MOOD[mood - 1] ?? ''}` : ''}`, approx);
      break;
    }
    case 'bodyweight_logs':
      push(created, t('Weighed in: {kg} kg', { kg: Number(d.weight_kg) }), approx);
      break;
    case 'workout_sessions':
      push(d.started_at as string, t('Started a workout'));
      if (d.ended_at) push(d.ended_at as string, t('Finished the workout'));
      break;
    case 'cardio_logs':
      push((d.created_at as string) ?? created, t('Cardio: {kind}', { kind: humanize(String(d.kind ?? '')) }));
      break;
    case 'sleep_logs':
      if (d.bed && d.wake) {
        const bed = String(d.bed);
        // Bedtime before midnight belongs to the evening before the wake-up date.
        push(at(bed > String(d.wake) ? addDays(date, -1) : date, bed), t('Fell asleep'));
        push(at(date, String(d.wake)), t('Woke up'));
      }
      break;
    case 'routine_logs': {
      const rt = n.routines.get(String(d.routine_id));
      for (const [path, iso] of Object.entries(stamps)) {
        const m = /^done\[\](\d+)$/.exec(path);
        if (m && typeof iso === 'string') push(iso, `${rt?.name ?? t('Routine')}: ${rt?.steps[Number(m[1])] ?? t('step {n}', { n: Number(m[1]) + 1 })}`);
      }
      if (!has && Array.isArray(d.done) && d.done.length) push(r.updated_at, t('{name}: {n} steps', { name: rt?.name ?? t('Routine'), n: d.done.length }), true);
      break;
    }
    case 'journal':
      push(created, t('Wrote in the journal'), approx);
      break;
    case 'quran':
      push(created, t('Quran memorization'), approx);
      if (d.reviewed === date) push(stamps.reviewed as string | undefined, t('Revised {name}', { name: SURAHS[Number(d.surah) - 1]?.[1] ?? '' }));
      break;
    case 'answers':
      push(created, t('Answered the question of the day'), approx);
      break;
    case 'expenses':
      push(created ?? (d.created_at as string), t('Spent {amount}{on}', { amount: money(Number(d.amount) || 0, n.currency), on: d.category ? ` · ${t(categoryOf(String(d.category)))}` : '' }), approx && !d.created_at);
      break;
    case 'pics':
      push((d.created_at as string) ?? created, t('Sent you a pic'));
      break;
    case 'chores':
      push((stamps.last_done as string | undefined) ?? r.updated_at, `${String(d.emoji ?? '')} ${t('Did {name}', { name: String(d.name) })}`.trim(), !stamps.last_done);
      break;
    case 'todos':
      if (d.done_at) push(d.done_at as string, t('Done: {title}', { title: String(d.title) }));
      break;
    case 'todo_done':
      push(created, t('Done: {title}', { title: n.todos.get(String(d.todo_id)) ?? t('a to-do') }), approx);
      break;
  }
  // Dated rows keep only moments on their day (or the evening before, for sleep); undated rows: moments on this day.
  const dated = typeof d.date === 'string' && r.tbl !== 'chores' && r.tbl !== 'todos';
  return out.filter((e) => (dated ? d.date === date : localDay(e.iso) === date));
}

const PERSONAL = ['islam_days', 'water_days', 'supplement_logs', 'food_entries', 'checkins', 'bodyweight_logs', 'workout_sessions', 'cardio_logs', 'sleep_logs', 'routine_logs'];
const JOINT_BY = ['habit_logs', 'islam_days', 'journal', 'quran', 'answers', 'expenses', 'pics', 'todo_done'];

/** The other person's moments for a day (their personal rows from the server, joint rows they made). */
export function useActivity(date: string, enabled = true) {
  // The other person relative to the day on screen: your partner, or you while viewing their day
  // (their Us page, as they see it).
  const who = useOtherPerson();
  const hidden = usePrivacy((s) => s.hidden);
  const habits = useTableEveryone('habits').data;
  const todos = useTableEveryone('todos').data;
  const home = useTable('home_settings').data;
  const q = useQuery({
    queryKey: ['other', 'activity', who?.id, date],
    enabled: enabled && Boolean(who && supabase),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const id = who!.id;
      const since = new Date(`${addDays(date, -1)}T00:00:00`).toISOString();
      const [personal, base, joint] = await Promise.all([
        supabase!.from('records').select('tbl,data,updated_at').eq('user_id', id).eq('deleted', false).in('tbl', PERSONAL).eq('data->>date', date),
        supabase!.from('records').select('tbl,data,updated_at').eq('user_id', id).eq('deleted', false).in('tbl', ['supplements', 'routines']),
        supabase!.from('household_records').select('tbl,data,updated_at,updated_by').eq('deleted', false).gte('updated_at', since).limit(2000),
      ]);
      for (const res of [personal, base, joint]) if (res.error) throw new Error(res.error.message);
      return { personal: (personal.data ?? []) as Raw[], base: (base.data ?? []) as Raw[], joint: (joint.data ?? []) as Raw[] };
    },
  });
  const events = useMemo(() => {
    if (!q.data || !who) return [] as Event[];
    const names: Names = {
      habits: new Map((habits ?? []).map((h) => [h.id, `${h.emoji ?? ''} ${h.name}`.trim()])),
      todos: new Map((todos ?? []).map((x) => [x.id, x.title])),
      supplements: new Map(q.data.base.filter((r) => r.tbl === 'supplements').map((r) => [String(r.data.id), String(r.data.name)])),
      routines: new Map(
        q.data.base.filter((r) => r.tbl === 'routines').map((r) => [String(r.data.id), { name: `${String(r.data.emoji ?? '')} ${String(r.data.name)}`.trim(), steps: (r.data.steps as string[]) ?? [] }]),
      ),
      currency: home?.[0]?.currency ?? 'USD',
    };
    const theirs = (r: Raw) => {
      if (r.tbl === 'expenses' && hidden) return false; // Quick hide: no partner spending.
      if (JOINT_BY.includes(r.tbl)) return r.data.by === who.id || (!r.data.by && r.updated_by === who.id);
      if (r.tbl === 'chores') return r.data.last_by === who.id;
      if (r.tbl === 'todos') return r.updated_by === who.id;
      return false;
    };
    const rows = [...q.data.personal, ...q.data.joint.filter(theirs)];
    return rows.flatMap((r) => eventsOf(r, date, names)).sort((a, b) => b.iso.localeCompare(a.iso));
  }, [q.data, who, habits, todos, home, hidden, date]);
  return { who, events, isLoading: q.isLoading, isError: q.isError };
}

export function ActivityCard() {
  const today = useToday();
  const [day, setDay] = useState<'today' | 'yesterday'>('today');
  const date = day === 'today' ? today : addDays(today, -1);
  const { who, events, isLoading, isError } = useActivity(date);
  const [open, setOpen] = useState(false);
  if (!who) return null;
  const shown = open ? events : events.slice(0, 8);
  return (
    <Card
      title={t('{name}’s day', { name: who.name })}
      icon={Activity}
      accent="var(--color-us)"
      action={
        <div className="flex gap-1">
          {(['today', 'yesterday'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={day === v}
              onClick={() => {
                setDay(v);
                setOpen(false);
              }}
              className={`press rounded-full px-2.5 py-1 text-[11px] font-semibold ${day === v ? 'bg-ink text-bg' : 'bg-white/[0.05] text-ink-3'}`}
            >
              {v === 'today' ? t('Today') : t('Yesterday')}
            </button>
          ))}
        </div>
      }
    >
      {isLoading ? (
        <p className="text-sm text-ink-3">{t('Loading…')}</p>
      ) : isError ? (
        <p className="text-sm text-ink-3">{t('Couldn’t load. Check your connection.')}</p>
      ) : events.length === 0 ? (
        <p className="text-sm text-ink-3">{t('Nothing from {name} yet {when}.', { name: who.name, when: day === 'today' ? t('today') : t('yesterday') })}</p>
      ) : (
        <>
          <ol className="relative space-y-0.5 border-s border-white/[0.08] ps-3">
            {shown.map((e, i) => (
              <li key={`${e.iso}${e.text}${i}`} className="relative flex items-baseline gap-3 py-1">
                <span className="absolute -start-[15.5px] top-[11px] size-1.5 rounded-full bg-us" />
                <span className="tabular w-[68px] shrink-0 text-xs font-semibold text-ink-2">
                  {e.approx && localDay(e.iso) !== date
                    ? '—' // only know when it last synced, and that was another day
                    : `${e.approx ? '~' : ''}${localDay(e.iso) === date ? formatTime(new Date(e.iso).toTimeString().slice(0, 5)) : whenText(e.iso, date)}`}
                </span>
                <span className="min-w-0 flex-1 text-sm">{e.text}</span>
              </li>
            ))}
          </ol>
          {events.length > 8 && (
            <button type="button" onClick={() => setOpen(!open)} className="press tap mt-2 flex w-full items-center justify-center gap-1 text-xs font-semibold text-ink-3">
              {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {open ? t('Show less') : t('Show all {n}', { n: events.length })}
            </button>
          )}
          {events.some((e) => e.approx) && <p className="mt-2 text-[10px] text-ink-3">{t('~ or — : saved before times were recorded, so that’s when it last synced (or no time).')}</p>}
        </>
      )}
    </Card>
  );
}
