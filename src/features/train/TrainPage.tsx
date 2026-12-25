import { ArrowLeftRight, CalendarClock, ListChecks, Play, Plus, Trash2 } from 'lucide-react';
import { t , tn} from '@/lib/i18n';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/AppShell';
import { Button, IconButton } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Field } from '@/components/ui/Field';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/States';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { exercisesFor, useExercises, useStartWorkout } from '@/hooks/useWorkouts';
import { cn } from '@/lib/cn';
import { uid } from '@/lib/localDb';
import { dayLabel, dayTypeForDate, splitOf } from '@/lib/split';
import { weekdayShort } from '@/lib/date';
import { useActiveWorkout } from '@/stores/workoutStore';
import type { DayType, Split } from '@/types/db';
import { ActiveWorkout } from './ActiveWorkout';
import { ExerciseEditor } from './ExerciseEditor';
import { OtherTrain } from '@/features/us/OtherPerson';
import { useToday } from '@/hooks/useToday';
import { parseISODate, todayISO } from '@/lib/date';
import { WorkoutHistory } from './WorkoutHistory';
import { viewedName, whose } from '@/lib/people';

const SUGGESTED = ['Full body', 'Upper', 'Lower', 'Glutes', 'Legs', 'Push', 'Pull', 'Arms', 'Core', 'Cardio'];
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Saturday first

/** Your own split: your workout days and which weekday each one is on. */
export function SplitEditor() {
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false);
  if (!profile) return null;
  const split = splitOf(profile);
  const save = (next: Split) => update.mutate({ split: next });
  const add = (raw: string) => {
    const n = raw.trim().slice(0, 30);
    if (!n || split.days.some((d) => d.name.toLowerCase() === n.toLowerCase())) return;
    save({ ...split, days: [...split.days, { id: uid(), name: n }] });
    setName('');
    setEditing(true);
  };
  const rename = (id: string, n: string) => save({ ...split, days: split.days.map((d) => (d.id === id ? { ...d, name: n.slice(0, 30) } : d)) });
  const removeDay = (id: string) => save({ days: split.days.filter((d) => d.id !== id), week: split.week.map((w) => (w === id ? null : w)) });
  const setWeekday = (wd: number, id: string | null) => save({ ...split, week: split.week.map((w, i) => (i === wd ? id : w)) });
  const today = parseISODate(todayISO()).getDay();
  const empty = split.days.length === 0;
  const trainingDays = split.week.filter((w) => w && split.days.some((d) => d.id === w)).length;

  return (
    <Card
      title={whose('Your split','{name}’s split')}
      icon={ArrowLeftRight}
      accent="var(--color-lift-2)"
      action={
        !empty && !viewedName() && (
          <button type="button" onClick={() => setEditing((v) => !v)} className="press tap text-xs font-semibold text-lift-2">
            {editing ? t('Done') : t('Edit')}
          </button>
        )
      }
    >
      {empty && viewedName() ? (
        <p className="text-sm text-ink-3">{t('{name} hasn’t set up a split yet.', { name: viewedName()! })}</p>
      ) : empty || editing ? (
        <div className="space-y-3">
          {empty && <p className="text-sm text-ink-3">{t('Make it yours: add your workout days, then pick which weekday each one is on.')}</p>}
          {split.days.length > 0 && (
            <ul className="space-y-1.5">
              {split.days.map((d) => (
                <li key={d.id} className="flex items-center gap-2">
                  <input
                    aria-label={t('Workout day name')}
                    defaultValue={d.name}
                    onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== d.name && rename(d.id, e.target.value.trim())}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 text-sm font-semibold text-ink outline-none focus:border-lift-2/60"
                  />
                  <IconButton label={t('Delete {name}', { name: d.name })} className="size-10" onClick={() => removeDay(d.id)}>
                    <Trash2 size={15} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add(name);
            }}
          >
            <Field className="min-w-0 flex-1" label={t('Add a workout day')} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Glutes, Upper, Full body')} />
            <Button type="submit" variant="secondary" accent="var(--color-lift-2)" disabled={!name.trim()} className="h-12 shrink-0 px-3.5">
              <Plus size={16} /> {t('Add')}
            </Button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED.filter((n) => !split.days.some((d) => d.name.toLowerCase() === t(n).toLowerCase())).map((n) => (
              <button key={n} type="button" onClick={() => add(t(n))} className="press h-8 rounded-full bg-surface-2 px-3 text-xs font-medium text-ink-2">
                + {t(n)}
              </button>
            ))}
          </div>
          {split.days.length > 0 && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-ink-3">{whose('Your week','{name}’s week')}</span>
              <ul className="space-y-1.5">
                {WEEK_ORDER.map((wd) => (
                  <li key={wd} className="flex items-center gap-2">
                    <span className={cn('w-12 text-sm font-semibold', wd === today ? 'text-lift-2' : 'text-ink-2')}>{weekdayShort(wd)}</span>
                    <Select
                      size="sm"
                      className="flex-1"
                      label={weekdayShort(wd)}
                      value={split.week[wd] ?? ''}
                      accent="var(--color-lift)"
                      onChange={(v) => setWeekday(wd, v || null)}
                      options={[{ value: '', label: t('Rest') }, ...split.days.map((d) => ({ value: d.id, label: d.name }))]}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <>
          <ol className="grid grid-cols-7 gap-1">
            {WEEK_ORDER.map((wd) => {
              const id = split.week[wd];
              const day = split.days.find((d) => d.id === id);
              return (
                <li
                  key={wd}
                  className={cn('flex min-w-0 flex-col items-center rounded-xl px-0.5 py-2', wd === today ? 'bg-lift-2/18 ring-1 ring-lift-2/50' : 'bg-surface-2')}
                >
                  <span className="text-[10px] font-medium text-ink-3">{weekdayShort(wd)}</span>
                  <span className={cn('w-full truncate text-center text-[11px] font-semibold', !day && 'text-ink-3')}>{day ? dayLabel(day.id) : '·'}</span>
                </li>
              );
            })}
          </ol>
          {trainingDays === 0 && <p className="mt-2 text-center text-[11px] text-ink-3">{t('Tap Edit to put your workout days on the week.')}</p>}
        </>
      )}
    </Card>
  );
}

function StartCard() {
  const { data: profile } = useProfile();
  const { data: exercises } = useExercises();
  const start = useStartWorkout();
  const today = useToday();
  const split = splitOf(profile);
  const scheduled = profile ? dayTypeForDate(profile, parseISODate(today)) : null;
  const [pick, setPick] = useState<DayType | null>(null);
  const chosen = (pick && split.days.some((d) => d.id === pick) ? pick : null) ?? scheduled ?? split.days[0]?.id ?? null;
  if (!chosen) return null;
  const count = exercisesFor(exercises, chosen).length;

  return (
    <section className="glass rounded-[28px] bg-gradient-to-br from-lift/16 via-transparent to-transparent p-4">
      <div className="text-xs font-medium text-lift">
        {scheduled ? t("Today's session") : t('Rest day · optional session')}
      </div>
      <div className="mt-1 text-3xl font-bold tracking-tight">{dayLabel(chosen)}</div>
      <div className="text-sm text-ink-3">{count ? tn(count, '{n} exercise', '{n} exercises') : t('No exercises yet — add them once you start')}</div>
      {split.days.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {split.days.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setPick(d.id)}
              className={cn('h-8 rounded-full px-3 text-xs font-semibold transition active:scale-95', d.id === chosen ? 'bg-lift text-bg' : 'bg-surface-2 text-ink-2')}
            >
              {dayLabel(d.id)}
              {d.id === scheduled && ' •'}
            </button>
          ))}
        </div>
      )}
      <Button
        variant="primary"
        accent="var(--color-lift)"
        size="lg"
        block
        className="mt-4"
        disabled={start.isPending}
        onClick={() => start.mutate(chosen)}
      >
        <Play size={18} fill="currentColor" /> {t('Start {day} workout', { day: dayLabel(chosen) })}
      </Button>
    </section>
  );
}

function TemplatesCard() {
  const { data: profile } = useProfile();
  const today = useToday();
  const split = splitOf(profile);
  const scheduled = profile ? dayTypeForDate(profile, parseISODate(today)) : null;
  const [pick, setPick] = useState<DayType | null>(null);
  const day = (pick && split.days.some((d) => d.id === pick) ? pick : null) ?? scheduled ?? split.days[0]?.id;
  if (!day) return null;
  return (
    <Card title={t('Exercises per day')} icon={ListChecks} accent="var(--color-lift)">
      {split.days.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {split.days.map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={d.id === day}
              onClick={() => setPick(d.id)}
              className={cn('h-8 rounded-full px-3 text-xs font-semibold transition active:scale-95', d.id === day ? 'bg-lift text-bg' : 'bg-surface-2 text-ink-2')}
            >
              {dayLabel(d.id)}
            </button>
          ))}
        </div>
      )}
      <ExerciseEditor dayType={day} />
    </Card>
  );
}

export function TrainPage() {
  const active = useActiveWorkout();
  const { data: profile } = useProfile();
  return (
    <>
      <PageHeader title={t('Training')} back="/health" />
      {!profile ? (
        <Spinner />
      ) : active ? (
        <ActiveWorkout active={active} />
      ) : (
        <div className="space-y-3">
          <StartCard />
          <OtherTrain date={todayISO()} />
          <SplitEditor />
          <TemplatesCard />
          <Card title={t('Recent workouts')} icon={CalendarClock} accent="var(--color-lift)">
            <WorkoutHistory />
          </Card>
        </div>
      )}
    </>
  );
}
