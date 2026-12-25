import { When, whenText } from '@/components/ui/When';
import { Archive, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Flame, Pencil, Plus, Trash2 } from 'lucide-react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import { Toggle } from '@/components/ui/Toggle';
import { KEY } from '@/features/reminders/data';
import { Times } from '@/features/reminders/RemindersPage';
import { supabase } from '@/lib/supabase';
import { PageHeader } from '@/components/layout/AppShell';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Sheet } from '@/components/ui/Sheet';
import { Empty } from '@/components/ui/States';
import { WeekdayPicker } from '@/components/ui/WeekdayPicker';
import { mine, useTable, useTableActions, useTableEveryone } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { useHabitToIslam } from '@/hooks/useIslamHabitSync';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { addDays, addMonths, monthLabel, toISODate, weekdayNarrow } from '@/lib/date';
import { t, tn } from '@/lib/i18n';
import { bestStreak, HABIT_EMOJI, habitDueOn, habitStreak } from '@/lib/life';
import { all, stampOf, uid } from '@/lib/localDb';
import { sendActivity } from '@/lib/activity';
import { useOtherPerson } from '@/lib/partner';
import { toast } from '@/stores/toastStore';
import type { Habit } from '@/types/db';

const ACCENT = 'var(--color-habit)';

function useHabits() {
  const { data: habits = [] } = useTable('habits');
  const { data: logs = [] } = useTable('habit_logs');
  const doneBy = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const l of logs) {
      if (!m.has(l.habit_id)) m.set(l.habit_id, new Set());
      m.get(l.habit_id)!.add(l.date);
    }
    return m;
  }, [logs]);
  const active = useMemo(() => habits.filter((h) => !h.archived).sort((a, b) => a.position - b.position), [habits]);
  return { habits, active, doneBy };
}

export function useToggleHabit() {
  const logs = useTableActions('habit_logs');
  const today = useToday();
  const toIslam = useHabitToIslam();
  return (h: Habit, date: string, done: boolean) => {
    tick();
    toIslam(h.id, date, !done);
    if (done) logs.remove(`${h.id}|${date}`);
    else {
      logs.put({ habit_id: h.id, date });
      if (date === today) {
        // Last one of the day? Let the partner know.
        const due = all('habits').filter((x) => habitDueOn(x, today));
        const logged = new Set(mine('habit_logs').filter((l) => l.date === today).map((l) => l.habit_id));
        if (due.length > 1 && due.every((x) => logged.has(x.id))) sendActivity('habits');
      }
    }
  };
}

/** Today's due habits as big tap targets. Used on Today, the Life hub and the Habits page. */
export function HabitsToday({ onAdd }: { onAdd?: () => void }) {
  const today = useToday();
  const { active, doneBy } = useHabits();
  const toggle = useToggleHabit();
  const other = useOtherPerson();
  const { data: everyone = [] } = useTableEveryone('habit_logs');
  const otherLogs = useMemo(
    () => new Map(other ? everyone.filter((l) => l.by === other.id && l.date === today).map((l) => [l.habit_id, l]) : []),
    [everyone, other, today],
  );
  const otherDone = useMemo(() => new Set(otherLogs.keys()), [otherLogs]);
  const { data: myLogs = [] } = useTable('habit_logs');
  const myLog = useMemo(() => new Map(myLogs.filter((l) => l.date === today).map((l) => [l.habit_id, l])), [myLogs, today]);
  const due = active.filter((h) => habitDueOn(h, today));
  if (!active.length)
    return (
      <button type="button" className="block w-full" onClick={onAdd}>
        <Empty icon={Flame} title={t('No habits yet')}>
          {t('Add the small things you want to do every day and build streaks.')}
        </Empty>
      </button>
    );
  if (!due.length) return <p className="text-sm text-ink-3">{t('No habits due today. Enjoy the day off.')}</p>;
  const doneCount = due.filter((h) => doneBy.get(h.id)?.has(today)).length;
  return (
    <div>
      <div className="mb-2 text-xs text-ink-3">{t('{done} of {total} done', { done: doneCount, total: due.length })}</div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {due.map((h) => {
          const set = doneBy.get(h.id) ?? new Set<string>();
          const done = set.has(today);
          const streak = habitStreak(h, set, today);
          return (
            <li key={h.id}>
              <button
                type="button"
                aria-pressed={done}
                onClick={() => toggle(h, today, done)}
                className={cn(
                  'flex min-h-14 w-full items-center gap-2.5 rounded-2xl border px-3 py-2 text-start transition active:scale-[0.97]',
                  done ? 'border-habit/40 bg-habit/12' : 'border-line bg-surface-2',
                )}
              >
                <span className="text-xl">{h.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn('line-clamp-2 block text-sm font-medium leading-tight', done && 'text-ink-2')}>{h.name}</span>
                  {(streak > 0 || done) && (
                    <span className="tabular flex items-center gap-1.5 text-[11px] text-mood">
                      {streak > 0 && (
                        <span className="flex items-center gap-0.5">
                          <Flame size={11} /> {tn(streak, '{n} day', '{n} days')}
                        </span>
                      )}
                      {done && <When row={myLog.get(h.id)} date={today} />}
                    </span>
                  )}
                  {other && otherDone.has(h.id) && whenText(stampOf(otherLogs.get(h.id)), today) && (
                    <span className="tabular block text-[11px] text-us">
                      {t('{name} at {time}', { name: other.name, time: whenText(stampOf(otherLogs.get(h.id)), today) })}
                    </span>
                  )}
                </span>
                {other && otherDone.has(h.id) && (
                  <span
                    title={t('{name} did it today', { name: other.name })}
                    aria-label={t('{name} did it today', { name: other.name })}
                    className="grid size-6 shrink-0 place-items-center rounded-full bg-us/25 text-[11px] font-bold text-white"
                  >
                    {other.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span
                  className={cn(
                    'grid size-6 shrink-0 place-items-center rounded-full border-2',
                    done ? 'border-habit bg-habit text-bg' : 'border-ink-3',
                  )}
                >
                  {done && <Check size={14} strokeWidth={3} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- habit reminders

interface HabitReminder {
  on: boolean;
  times: string[];
  repeat: 'daily' | 'weekly' | 'custom';
  days: number[];
}
const NO_REMINDER: HabitReminder = { on: false, times: ['09:00'], repeat: 'daily', days: [] };

/** Your own reminder for a habit (each of you sets your own, even though habits are shared). */
function useHabitReminder(habitId: string | null) {
  return useQuery({
    queryKey: ['habit-reminder', habitId],
    enabled: Boolean(habitId && supabase),
    queryFn: async (): Promise<HabitReminder> => {
      const { data } = await supabase!.from('reminders').select('times,days,enabled').eq('kind', 'habit').eq('title', habitId!).maybeSingle();
      if (!data) return NO_REMINDER;
      const days = (data.days as number[]) ?? [];
      return { on: Boolean(data.enabled), times: (data.times as string[])?.length ? (data.times as string[]) : ['09:00'], repeat: !days.length ? 'daily' : days.length === 1 ? 'weekly' : 'custom', days };
    },
  });
}

async function saveHabitReminder(habitId: string, r: HabitReminder) {
  if (!supabase) return;
  if (!r.on) {
    const { error } = await supabase.from('reminders').delete().eq('kind', 'habit').eq('title', habitId);
    if (error) throw error;
    return;
  }
  const days = r.repeat === 'daily' ? [] : r.days;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const { error } = await supabase
    .from('reminders')
    .upsert({ kind: 'habit', title: habitId, times: r.times, days, enabled: true, smart: true, tz }, { onConflict: 'user_id,kind,title' });
  if (error) throw error;
}

/** This habit's reminder, and the list behind Home's bell and the Reminders page. */
function refreshReminders(qc: QueryClient, habitId: string) {
  void qc.invalidateQueries({ queryKey: ['habit-reminder', habitId] });
  void qc.invalidateQueries({ queryKey: KEY });
}

function ReminderEditor({ value, onChange }: { value: HabitReminder; onChange: (r: HabitReminder) => void }) {
  const set = (p: Partial<HabitReminder>) => onChange({ ...value, ...p });
  if (!supabase) return null;
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{t('Remind me')}</div>
          <div className="text-xs text-ink-3">{t('Skipped on days you’ve already done it')}</div>
        </div>
        <Toggle checked={value.on} label={t('Remind me')} accent={ACCENT} onChange={(on) => set({ on })} />
      </div>
      {value.on && (
        <div className="mt-3 space-y-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-3">{t('Times')}</span>
            <Times times={value.times} accent={ACCENT} onChange={(times) => set({ times })} />
          </div>
          <Segmented
            value={value.repeat}
            accent={ACCENT}
            onChange={(repeat) =>
              set({ repeat, days: repeat === 'weekly' ? [value.days[0] ?? new Date().getDay()] : repeat === 'custom' && !value.days.length ? [0, 1, 2, 3, 4] : value.days })
            }
            options={[
              { value: 'daily', label: t('Daily') },
              { value: 'weekly', label: t('Weekly') },
              { value: 'custom', label: t('Pick days') },
            ]}
          />
          {value.repeat === 'weekly' && (
            <WeekdayPicker value={value.days} accent={ACCENT} onChange={(d) => set({ days: [d.find((x) => !value.days.includes(x)) ?? value.days[0] ?? 0] })} />
          )}
          {value.repeat === 'custom' && <WeekdayPicker value={value.days} accent={ACCENT} onChange={(days) => set({ days })} />}
        </div>
      )}
    </div>
  );
}

function HabitSheet({ habit, open, onClose }: { habit: Habit | null; open: boolean; onClose: () => void }) {
  const actions = useTableActions('habits');
  const qc = useQueryClient();
  const { habits } = useHabits();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🎯');
  const [custom, setCustom] = useState('');
  const [days, setDays] = useState<number[]>([]);
  // null = not touched, so saving the habit leaves its reminder alone (it may not have loaded yet).
  const [reminder, setReminder] = useState<HabitReminder | null>(null);
  const saved = useHabitReminder(open ? (habit?.id ?? null) : null);
  const [seeded, setSeeded] = useState<string | null>(null);
  const key = open ? (habit?.id ?? 'new') : null;
  if (key !== seeded) {
    setSeeded(key);
    if (open) {
      setName(habit?.name ?? '');
      setEmoji(habit?.emoji ?? '🎯');
      setCustom('');
      setDays(habit?.days ?? []);
      setReminder(null);
    }
  }
  const save = () => {
    if (!name.trim()) return;
    const id = habit?.id ?? uid();
    if (reminder)
      void saveHabitReminder(id, reminder)
        .catch(() => toast.error(t('Couldn’t save the reminder. Check your connection and try again.')))
        .then(() => refreshReminders(qc, id));
    if (habit) actions.patch(habit.id, { name: name.trim(), emoji, days });
    else
      actions.insert({
        id,
        name: name.trim(),
        emoji,
        days,
        position: habits.reduce((m, h) => Math.max(m, h.position), -1) + 1,
        archived: false,
        created_at: new Date().toISOString(),
      });
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={habit ? t('Edit habit') : t('New habit')}
      footer={
        <Button variant="primary" accent={ACCENT} size="lg" block disabled={!name.trim()} onClick={save}>
          {habit ? t('Save') : t('Add habit')}
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label={t('Habit')} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Read 10 pages')} maxLength={60} />
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-3">{t('Icon')}</span>
          <div className="-m-0.5 grid max-h-48 grid-cols-10 gap-1 overflow-y-auto p-0.5">
            {[...(HABIT_EMOJI.includes(emoji) ? [] : [emoji]), ...HABIT_EMOJI].map((e) => (
              <button
                key={e}
                type="button"
                aria-pressed={emoji === e}
                onClick={() => setEmoji(e)}
                className={cn('grid h-9 place-items-center rounded-xl text-lg', emoji === e ? 'bg-habit/25 ring-2 ring-habit' : 'bg-surface-2')}
              >
                {e}
              </button>
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm text-ink-2">
            <span>{t('Or type any emoji')}</span>
            <input
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value);
                // Keep just the first emoji/character (emoji can be several code units long).
                const first = [...new Intl.Segmenter().segment(e.target.value.trim())][0]?.segment;
                if (first) setEmoji(first);
              }}
              placeholder="😀"
              aria-label={t('Or type any emoji')}
              className="h-10 w-16 rounded-xl border border-line bg-surface-2 text-center text-lg outline-none focus:border-habit"
            />
          </label>
        </div>
        <WeekdayPicker value={days} onChange={setDays} accent={ACCENT} />
        <ReminderEditor value={reminder ?? saved.data ?? NO_REMINDER} onChange={setReminder} />
      </div>
    </Sheet>
  );
}

function MonthGrid({ habit, done }: { habit: Habit; done: Set<string> }) {
  const today = useToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 1) % 7; // weeks start Saturday
  const toggle = useToggleHabit();
  const count = [...done].filter((d) => d.startsWith(month)).length;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <IconButton label={t('Previous month')} onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft size={18} className="rtl:-scale-x-100" />
        </IconButton>
        <div className="text-center">
          <div className="text-sm font-semibold">{monthLabel(month)}</div>
          <div className="tabular text-xs text-ink-3">{tn(count, '{n} day done', '{n} days done')}</div>
        </div>
        <IconButton label={t('Next month')} disabled={month >= today.slice(0, 7)} onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight size={18} className="rtl:-scale-x-100" />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {[6, 0, 1, 2, 3, 4, 5].map((wd) => (
          <div key={wd} className="text-[10px] font-medium text-ink-3">
            {weekdayNarrow(wd)}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`l${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = toISODate(new Date(y, m - 1, i + 1));
          const isDone = done.has(d);
          const due = habitDueOn(habit, d);
          const future = d > today;
          return (
            <button
              key={d}
              type="button"
              disabled={future}
              aria-label={`${d} ${isDone ? t('done') : ''}`}
              onClick={() => toggle(habit, d, isDone)}
              className={cn(
                'tabular grid aspect-square place-items-center rounded-lg text-xs font-medium',
                isDone ? 'bg-habit text-bg' : due && !future ? 'bg-surface-3 text-ink-2' : 'bg-surface-2 text-ink-3/60',
                d === today && 'ring-2 ring-ink/60',
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-[11px] text-ink-3">{t('Tap a past day to fix it.')}</p>
    </div>
  );
}

function HabitDetail({ habit, onClose, onEdit }: { habit: Habit | null; onClose: () => void; onEdit: () => void }) {
  const today = useToday();
  const { doneBy } = useHabits();
  const actions = useTableActions('habits');
  const logs = useTableActions('habit_logs');
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const done = (habit && doneBy.get(habit.id)) || new Set<string>();
  return (
    <Sheet
      open={habit !== null}
      onClose={() => {
        setConfirm(false);
        onClose();
      }}
      title={habit ? `${habit.emoji} ${habit.name}` : ''}
      footer={
        habit &&
        (confirm ? (
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => setConfirm(false)}>
              {t('Keep')}
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                actions.remove(habit.id);
                logs.removeWhere((l) => l.habit_id === habit.id);
                void saveHabitReminder(habit.id, NO_REMINDER)
                  .catch(() => {}) // offline: a reminder for a habit that's gone isn't sent anyway
                  .then(() => refreshReminders(qc, habit.id));
                setConfirm(false);
                onClose();
              }}
            >
              {t('Delete with history')}
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={onEdit}>
              <Pencil size={16} /> {t('Edit')}
            </Button>
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => {
                actions.patch(habit.id, { archived: !habit.archived });
                onClose();
              }}
            >
              <Archive size={16} /> {habit.archived ? t('Restore') : t('Archive')}
            </Button>
            <IconButton label={t('Delete')} onClick={() => setConfirm(true)} className="bg-danger/12 text-danger">
              <Trash2 size={16} />
            </IconButton>
          </div>
        ))
      }
    >
      {habit && (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl bg-surface-2 p-3 text-center">
            <div>
              <div className="tabular text-xl font-bold text-mood">{habitStreak(habit, done, today)}</div>
              <div className="text-[11px] text-ink-3">{t('Current streak')}</div>
            </div>
            <div>
              <div className="tabular text-xl font-bold">{bestStreak(habit, done, today)}</div>
              <div className="text-[11px] text-ink-3">{t('Best streak')}</div>
            </div>
            <div>
              <div className="tabular text-xl font-bold">{done.size}</div>
              <div className="text-[11px] text-ink-3">{t('Total')}</div>
            </div>
          </div>
          <MonthGrid habit={habit} done={done} />
        </>
      )}
    </Sheet>
  );
}

export function HabitsPage() {
  const today = useToday();
  const { habits, active, doneBy } = useHabits();
  const [sheet, setSheet] = useState<{ habit: Habit | null } | null>(null);
  const [detail, setDetail] = useState<Habit | null>(null);
  const archived = habits.filter((h) => h.archived);
  const habitsActions = useTableActions('habits');
  // Swap with the neighbour and number them all 0, 1, 2… (habits that shared a position, e.g. after
  // an import, wouldn't move with a plain swap).
  const moveHabit = (i: number, d: -1 | 1) => {
    const order = [...active];
    [order[i], order[i + d]] = [order[i + d], order[i]];
    order.forEach((h, n) => h.position !== n && habitsActions.patch(h.id, { position: n }));
  };

  // Last 7 days strip for each habit.
  const week = Array.from({ length: 7 }, (_, i) => {
    return addDays(today, i - 6);
  });

  return (
    <>
      <PageHeader
        title={t('Habits')}
        back="/life"
        right={
          <IconButton label={t('New habit')} onClick={() => setSheet({ habit: null })}>
            <Plus size={22} />
          </IconButton>
        }
      />
      <div className="space-y-3">
        <Card title={t('Today')} icon={Flame} accent={ACCENT}>
          <HabitsToday onAdd={() => setSheet({ habit: null })} />
        </Card>

        {active.length > 0 && (
          <Card title={t('All habits')} icon={Check} accent={ACCENT}>
            <ul className="-mx-1 space-y-1">
              {active.map((h, i) => {
                const set = doneBy.get(h.id) ?? new Set<string>();
                return (
                  <li key={h.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDetail(h)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 py-2 text-start active:bg-surface-2"
                    >
                      <span className="text-lg">{h.emoji}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{h.name}</span>
                        <span className="tabular flex items-center gap-1 text-[11px] text-ink-3">
                          <Flame size={11} className="text-mood" /> {habitStreak(h, set, today)} ·{' '}
                          {h.days.length ? h.days.map((d) => weekdayNarrow(d)).join(' ') : t('Every day')}
                        </span>
                      </span>
                      <span className="flex gap-0.5" aria-hidden>
                        {week.map((d) => (
                          <span
                            key={d}
                            className={cn(
                              'size-3 rounded-[4px]',
                              set.has(d) ? 'bg-habit' : habitDueOn(h, d) ? 'bg-surface-3' : 'bg-surface-2',
                            )}
                          />
                        ))}
                      </span>
                    </button>
                    <div className="flex flex-col">
                      <button
                        type="button"
                        aria-label={t('Move up')}
                        disabled={i === 0}
                        className="grid h-6 w-8 place-items-center text-ink-3 disabled:opacity-20"
                        onClick={() => {
                          moveHabit(i, -1);
                        }}
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={t('Move down')}
                        disabled={i === active.length - 1}
                        className="grid h-6 w-8 place-items-center text-ink-3 disabled:opacity-20"
                        onClick={() => {
                          moveHabit(i, 1);
                        }}
                      >
                        <ChevronDown size={16} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] text-ink-3">{t('Tap a habit for its calendar, streaks and settings.')}</p>
          </Card>
        )}

        <Button data-write block variant="secondary" onClick={() => setSheet({ habit: null })}>
          <Plus size={16} /> {t('New habit')}
        </Button>

        {archived.length > 0 && (
          <details className="glass rounded-[28px] p-4">
            <summary className="cursor-pointer text-sm font-medium text-ink-2">{t('Archived ({n})', { n: archived.length })}</summary>
            <ul className="mt-2 space-y-1">
              {archived.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => setDetail(h)} className="w-full py-1.5 text-start text-sm text-ink-2">
                    {h.emoji} {h.name}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <HabitSheet open={sheet !== null} habit={sheet?.habit ?? null} onClose={() => setSheet(null)} />
      <HabitDetail
        habit={detail ? (habits.find((h) => h.id === detail.id) ?? null) : null}
        onClose={() => setDetail(null)}
        onEdit={() => {
          setSheet({ habit: detail });
          setDetail(null);
        }}
      />
    </>
  );
}

/** Small summary for the Life hub tile. */
/** Habits due today: how many, how many are done, and how many you keep at all. */
export function useHabitsCount() {
  const today = useToday();
  const { active, doneBy } = useHabits();
  const due = active.filter((h) => habitDueOn(h, today));
  return { active: active.length, due: due.length, done: due.filter((h) => doneBy.get(h.id)?.has(today)).length };
}

export function useHabitsSummary(): string {
  const { active, due, done } = useHabitsCount();
  if (!due) return active ? t('Nothing due') : t('Set up');
  return `${done}/${due}`;
}
