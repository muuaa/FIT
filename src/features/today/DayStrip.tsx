import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { sendActivity } from '@/lib/activity';
import { useMemo, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { useUpdateProfile } from '@/hooks/useProfile';
import type { DayItemKind } from '@/types/db';
import { useNavigate } from 'react-router-dom';
import { Ring } from '@/components/ui/Progress';
import { useProfile } from '@/hooks/useProfile';
import { useSupplementLogs, useSupplements } from '@/hooks/useSupplements';
import { useTable, useTableActions } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { useHabitToIslam } from '@/hooks/useIslamHabitSync';
import { useSetWater, useWater } from '@/hooks/useWater';
import { useTodaySessions } from '@/hooks/useWorkouts';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { habitDueOn } from '@/lib/life';
import { dayLabel, dayTypeForDate } from '@/lib/split';
import { choreStatus, daysUntil } from '@/lib/plan';
import { usePartnerStore } from '@/lib/partner';
import { useSession } from '@/features/auth/session';
import { whose } from '@/lib/people';

interface Item {
  kind: DayItemKind;
  key: string;
  label: string;
  done: boolean;
  accent: string;
  act: () => void;
}

/** Everything that makes up "today", for the progress ring and the next-up list. */
function useDayItems(): Item[] {
  const today = useToday();
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { data: habits = [] } = useTable('habits');
  const { data: habitLogs = [] } = useTable('habit_logs');
  const { data: routines = [] } = useTable('routines');
  const { data: routineLogs = [] } = useTable('routine_logs');
  const { data: ml = 0 } = useWater(today);
  const setWater = useSetWater(today);
  const { data: supps = [] } = useSupplements();
  const { data: taken = [] } = useSupplementLogs(today);
  const { data: sessions = [] } = useTodaySessions();
  const { data: bills = [] } = useTable('bills');
  const { data: chores = [] } = useTable('chores');
  const choreActions = useTableActions('chores');
  const me = useSession((st) => st.user);
  const partner = usePartnerStore((st) => st.partner);
  const habitActions = useTableActions('habit_logs');
  const toIslam = useHabitToIslam();

  return useMemo(() => {
    const out: Item[] = [];
    const scheduled = profile ? dayTypeForDate(profile, new Date()) : null;
    if (scheduled)
      out.push({
        kind: 'workout',
        key: 'workout',
        label: t('{day} workout', { day: dayLabel(scheduled) }),
        done: sessions.length > 0,
        accent: 'var(--color-lift)',
        act: () => navigate('/train'),
      });
    const target = profile?.water_target_ml ?? 4000;
    out.push({
      kind: 'water',
      key: 'water',
      label: ml >= target ? t('Water goal reached') : t('Drink {l} L more', { l: ((target - ml) / 1000).toFixed(1) }),
      done: ml >= target,
      accent: 'var(--color-water)',
      act: () => setWater.mutate(ml + (profile?.water_step_ml ?? 250)),
    });
    const active = supps.filter((s) => s.active);
    if (active.length)
      out.push({
        kind: 'supplements',
        key: 'supps',
        label: t('Supplements ({done}/{total})', { done: active.filter((s) => taken.includes(s.id)).length, total: active.length }),
        done: active.every((s) => taken.includes(s.id)),
        accent: 'var(--color-supp)',
        act: () => navigate('/fuel'),
      });
    const logged = new Set(habitLogs.filter((l) => l.date === today).map((l) => l.habit_id));
    for (const h of habits.filter((x) => habitDueOn(x, today)).sort((a, b) => a.position - b.position))
      out.push({
        kind: 'habits',
        key: `h-${h.id}`,
        label: `${h.emoji} ${h.name}`,
        done: logged.has(h.id),
        accent: 'var(--color-habit)',
        act: () => {
          toIslam(h.id, today, !logged.has(h.id));
          if (logged.has(h.id)) habitActions.remove(`${h.id}|${today}`);
          else habitActions.put({ habit_id: h.id, date: today });
        },
      });
    for (const r of [...routines].sort((a, b) => a.position - b.position)) {
      const doneSteps = routineLogs.find((l) => l.routine_id === r.id && l.date === today)?.done.length ?? 0;
      out.push({
        kind: 'routines',
        key: `r-${r.id}`,
        label: `${r.emoji} ${r.name} (${doneSteps}/${r.steps.length})`,
        done: r.steps.length > 0 && doneSteps >= r.steps.length,
        accent: 'var(--color-sleep)',
        act: () => navigate('/plan'),
      });
    }
    for (const b of bills.filter((x) => daysUntil(x.next_due, today) <= 0))
      out.push({ kind: 'bills', key: `b-${b.id}`, label: t('Pay {name}', { name: `${b.emoji} ${b.name}` }), done: false, accent: 'var(--color-money)', act: () => navigate('/life/bills') });
    const meId = me?.id ?? 'me';
    for (const c of chores) {
      const st = choreStatus(c, today, meId, partner?.id ?? null);
      const doneToday = c.last_done === today;
      if ((st.days <= 0 && (st.turn === null || st.turn === meId)) || (doneToday && c.last_by === meId))
        out.push({
          kind: 'chores',
          key: `c-${c.id}`,
          label: `${c.emoji} ${c.name}`,
          done: doneToday,
          accent: 'var(--color-steps)',
          act: () => {
            if (doneToday) return;
            choreActions.put({ ...c, last_done: today, last_by: meId });
            sendActivity('chore', { title: c.name });
          },
        });
    }
    const pick = profile?.day_items;
    return pick ? out.filter((i) => pick.includes(i.kind)) : out;
  }, [bills, chores, choreActions, me, partner, profile, sessions, ml, supps, taken, habits, habitLogs, routines, routineLogs, today, navigate, setWater, habitActions, toIslam]);
}

const KINDS: { kind: DayItemKind; label: string; hint: string }[] = [
  { kind: 'habits', label: 'Habits', hint: 'Each habit due today' },
  { kind: 'routines', label: 'Routines', hint: 'Morning and evening routines' },
  { kind: 'water', label: 'Water', hint: 'Reaching your daily water goal' },
  { kind: 'workout', label: 'Workout', hint: 'On your training days' },
  { kind: 'supplements', label: 'Supplements', hint: 'Taking everything on your shelf' },
  { kind: 'chores', label: 'Chores', hint: 'Chores due today (your turn)' },
  { kind: 'bills', label: 'Bills', hint: 'Bills due today' },
];
const ALL_KINDS = KINDS.map((k) => k.kind);

/** What the "Your day" ring is, and which things count towards it. */
function DayHeroSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const on = profile?.day_items ?? ALL_KINDS;
  const set = (k: DayItemKind, v: boolean) => update.mutate({ day_items: v ? [...on, k] : on.filter((x) => x !== k) });
  return (
    <Sheet open={open} onClose={onClose} title={whose('Your day','{name}’s day')}>
      <p className="text-sm leading-relaxed text-ink-2">
        {t(
          'This is your day at a glance. The ring shows how much of today’s list you’ve finished, and “Next up” shows what’s left, so you can tick things off right here. Choose what counts:',
        )}
      </p>
      <ul className="mt-4 space-y-1.5">
        {KINDS.map((k) => (
          <li key={k.kind} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{t(k.label)}</div>
              <div className="text-xs text-ink-3">{t(k.hint)}</div>
            </div>
            <Toggle checked={on.includes(k.kind)} label={t(k.label)} onChange={(v) => set(k.kind, v)} />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-3">{t('To-dos live in the Plan tab.')}</p>
    </Sheet>
  );
}

/** Today's list in one line under the sky: how much is done and what's next. Tap to open the rest. */
export function DayStrip() {
  const items = useDayItems();
  const [settings, setSettings] = useState(false);
  const [open, setOpen] = useState(false);
  const done = items.filter((i) => i.done).length;
  const left = items.filter((i) => !i.done);
  const row = (i: Item) => (
    <button
      key={i.key}
      type="button"
      onClick={() => {
        tick();
        i.act();
      }}
      className="press flex min-h-11 w-full min-w-0 items-center gap-3 text-start"
    >
      <span className="size-6 shrink-0 rounded-full border-2" style={{ borderColor: i.accent }} />
      <span className="min-w-0 flex-1 truncate text-[16px] font-medium">{i.label}</span>
    </button>
  );
  return (
    <section aria-label={t('Next up')}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          {left.length ? (
            row(left[0])
          ) : (
            <p className="flex min-h-11 items-center gap-3 text-[16px] font-medium">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-bg">
                <Check size={14} strokeWidth={3} />
              </span>
              <span className="truncate">{items.length ? t('All done. Nice work!') : t('Nothing on today’s list')}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-label={t('{done} of {total} done', { done, total: items.length })}
          onClick={() => setOpen(!open)}
          className="press flex h-11 shrink-0 items-center gap-1.5 ps-2 text-ink-2"
        >
          <Ring value={done} max={Math.max(1, items.length)} accent="var(--color-accent)" size={36} stroke={4}>
            <span className="tabular text-[12px] font-bold leading-none text-ink">{left.length}</span>
          </Ring>
          <ChevronDown size={18} className={cn('transition-transform duration-200', open && 'rotate-180')} />
        </button>
      </div>
      {open && (
        <div className="animate-page pb-2">
          {left.slice(1).map(row)}
          <button
            type="button"
            aria-label={t('Customize your day')}
            onClick={() => setSettings(true)}
            className="press flex min-h-11 items-center gap-3 text-[14px] font-semibold text-accent"
          >
            <SlidersHorizontal size={17} className="mx-[3.5px]" /> {t('Choose what counts')}
          </button>
        </div>
      )}
      <DayHeroSettings open={settings} onClose={() => setSettings(false)} />
    </section>
  );
}
