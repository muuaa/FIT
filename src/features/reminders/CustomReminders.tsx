/**
 * Your own reminders: a name, an emoji and a note, repeating once / every N days / on chosen
 * weekdays every N weeks / on days of the month / yearly, at set times or every N minutes
 * through the day, from a start date until an optional end date.
 */
import { Bell, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DateField, formatDate } from '@/components/ui/DatePicker';
import { Field } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { formatTime, TimeButton, TimeField } from '@/components/ui/TimePicker';
import { Toggle } from '@/components/ui/Toggle';
import { cn } from '@/lib/cn';
import { addDays, calendarToday, parseISODate, weekdayShort } from '@/lib/date';
import { t } from '@/lib/i18n';
import { toast } from '@/stores/toastStore';
import { PinToWidget } from './PinToWidget';
import { timesOn, upcoming, type CustomOpts, type Repeat } from '../../../supabase/functions/send-reminders/schedule';

export interface CustomRow {
  id: string;
  kind: string;
  title: string;
  times: string[];
  days: number[];
  enabled: boolean;
  opts?: Record<string, unknown> | null;
}
type Save = (patch: Record<string, unknown> & { kind: 'custom' }, id?: string) => Promise<boolean>;

const ACCENT = 'var(--color-life)';
const EMOJIS = ['🔔', '💊', '💧', '📞', '🧾', '🏠', '🛒', '🧘', '📚', '🚗', '🎂', '🐾', '🌱', '💪', '🕌', '❤️'];
const WEEK = [6, 0, 1, 2, 3, 4, 5]; // Saturday first, like the rest of the app
const INTERVALS = [15, 30, 60, 90, 120, 180, 240];
const TEMPLATES: { emoji: string; title: string; opts: CustomOpts; times: string[]; days?: number[] }[] = [
  { emoji: '💊', title: 'Take medicine', opts: { repeat: 'daily', every: 1 }, times: ['09:00', '21:00'] },
  { emoji: '💧', title: 'Drink a glass of water', opts: { repeat: 'daily', every: 1, interval: { mins: 60, from: '09:00', to: '21:00' } }, times: [] },
  { emoji: '🧾', title: 'Pay rent', opts: { repeat: 'monthly', every: 1, monthDays: [1] }, times: ['10:00'] },
  { emoji: '📞', title: 'Call family', opts: { repeat: 'weekly', every: 1 }, times: ['19:00'], days: [5] },
];

const nth = (n: number) => (n === -1 ? t('last day') : t('{n}th', { n }).replace(/^(\d*1)th$/, '$1st').replace(/^(\d*2)th$/, '$1nd').replace(/^(\d*3)th$/, '$1rd').replace(/^1([123])(st|nd|rd)$/, '1$1th'));
const joinList = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} & ${xs[xs.length - 1]}`);
const plural = (n: number, one: string, many: string) => (n === 1 ? t(one) : t(many, { n }));

function intervalLabel(m: number) {
  return m < 60 ? t('{n} min', { n: m }) : m % 60 ? t('{h}h {m}m', { h: Math.floor(m / 60), m: m % 60 }) : plural(m / 60, '1 hour', '{n} hours');
}

/** "Every 2 weeks on Sat & Mon · 9:00 AM" */
export function describe(o: CustomOpts, days: number[], times: string[]): string {
  const every = Math.max(1, o.every ?? 1);
  const start = o.start ?? calendarToday();
  let when: string;
  switch (o.repeat ?? (days.length ? 'weekly' : 'daily')) {
    case 'once':
      when = formatDate(start);
      break;
    case 'daily':
      when = every === 1 ? t('Every day') : t('Every {n} days', { n: every });
      break;
    case 'weekly': {
      const ds = joinList(WEEK.filter((d) => (days.length ? days : [parseISODate(start).getDay()]).includes(d)).map(weekdayShort));
      when = every === 1 ? t('Every {days}', { days: ds }) : t('Every {n} weeks on {days}', { n: every, days: ds });
      break;
    }
    case 'monthly': {
      const md = o.monthDays?.length ? o.monthDays : [Number(start.slice(8))];
      const ds = joinList([...md].sort((a, b) => (a === -1 ? 99 : a) - (b === -1 ? 99 : b)).map(nth));
      when = every === 1 ? t('Monthly on the {days}', { days: ds }) : t('Every {n} months on the {days}', { n: every, days: ds });
      break;
    }
    case 'yearly':
      when = t('Every year on {date}', { date: parseISODate(start).toLocaleDateString([], { month: 'long', day: 'numeric' }) });
      break;
  }
  const at = o.interval?.mins
    ? t('every {every}, {from}–{to}', { every: intervalLabel(o.interval.mins), from: formatTime(o.interval.from), to: formatTime(o.interval.to) })
    : joinList(timesOn(o, times).map(formatTime));
  return `${when} · ${at}`;
}

function nowLocal() {
  const d = new Date();
  return { date: calendarToday(), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
}

function nextText(o: CustomOpts, days: number[], times: string[]): string {
  const n = nowLocal();
  const [next] = upcoming(o, days, times, n.date, n.time, 1);
  if (!next) return t('No more reminders');
  const day = next.date === n.date ? t('Today') : next.date === addDays(n.date, 1) ? t('Tomorrow') : formatDate(next.date);
  return t('Next: {day}, {time}', { day, time: formatTime(next.time) });
}

function Chip({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn('press tabular h-9 rounded-full px-3 text-sm font-semibold transition-colors', on ? 'text-bg' : 'bg-white/[0.05] text-ink-2', className)}
      style={on ? { background: ACCENT } : undefined}
    >
      {children}
    </button>
  );
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-medium text-ink-3">{title}</span>
        {action}
      </div>
      {children}
    </div>
  );
}

function EveryStepper({ value, onChange, unit, units }: { value: number; onChange: (n: number) => void; unit: string; units: string }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white/[0.035] p-1.5">
      <span className="ps-2 text-sm text-ink-2">{t('Every')}</span>
      <button type="button" aria-label={t('Fewer')} disabled={value <= 1} onClick={() => onChange(value - 1)} className="press grid size-9 place-items-center rounded-xl bg-white/[0.06] text-lg disabled:opacity-30">
        −
      </button>
      <span className="tabular w-8 text-center text-lg font-semibold">{value}</span>
      <button type="button" aria-label={t('More')} disabled={value >= 30} onClick={() => onChange(value + 1)} className="press grid size-9 place-items-center rounded-xl bg-white/[0.06] text-lg disabled:opacity-30">
        +
      </button>
      <span className="text-sm text-ink-2">{value === 1 ? t(unit) : t(units)}</span>
    </div>
  );
}

interface Draft {
  emoji: string;
  title: string;
  note: string;
  repeat: Repeat;
  every: number;
  start: string;
  until: string | null;
  days: number[];
  monthDays: number[];
  mode: 'times' | 'interval';
  times: string[];
  interval: { mins: number; from: string; to: string };
}

function toDraft(r: CustomRow | null): Draft {
  const o = (r?.opts ?? {}) as CustomOpts;
  const today = calendarToday();
  return {
    emoji: o.emoji ?? '🔔',
    title: r?.title ?? '',
    note: o.note ?? '',
    repeat: o.repeat ?? (r?.days.length ? 'weekly' : 'daily'),
    every: o.every ?? 1,
    start: o.start ?? today,
    until: o.until ?? null,
    days: r?.days.length ? r.days : [parseISODate(o.start ?? today).getDay()],
    monthDays: o.monthDays?.length ? o.monthDays : [Number((o.start ?? today).slice(8))],
    mode: o.interval?.mins ? 'interval' : 'times',
    times: r?.times.length ? r.times : ['09:00'],
    interval: o.interval?.mins ? o.interval : { mins: 60, from: '09:00', to: '21:00' },
  };
}

function fromDraft(d: Draft): { title: string; times: string[]; days: number[]; opts: CustomOpts } {
  const opts: CustomOpts = {
    repeat: d.repeat,
    every: d.repeat === 'once' ? 1 : d.every,
    start: d.start,
    until: d.repeat === 'once' ? null : d.until,
    emoji: d.emoji,
    note: d.note.trim().slice(0, 200),
    ...(d.repeat === 'monthly' ? { monthDays: d.monthDays } : {}),
    interval: d.mode === 'interval' ? d.interval : null,
  };
  return { title: d.title.trim().slice(0, 80), times: d.mode === 'times' ? [...d.times].sort() : [], days: d.repeat === 'weekly' ? d.days : [], opts };
}

function Editor({ open, row, rows, onClose, save, remove }: { open: boolean; row: CustomRow | null; rows: CustomRow[]; onClose: () => void; save: Save; remove: (id: string) => Promise<boolean> }) {
  const [d, setD] = useState<Draft>(() => toDraft(row));
  useEffect(() => {
    if (open) setD(toDraft(row));
  }, [open, row]);
  const up = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const out = fromDraft(d);
  const n = nowLocal();
  const preview = upcoming(out.opts, out.days, out.times, n.date, n.time, 3);
  const dup = rows.some((r) => r.id !== row?.id && r.title.toLowerCase() === out.title.toLowerCase());
  const bad = !out.title || dup || (d.mode === 'times' && !d.times.length) || (d.repeat === 'weekly' && !d.days.length) || (d.repeat === 'monthly' && !d.monthDays.length) || (d.until !== null && d.until < d.start);
  const submit = async () => {
    if (dup) return void toast.error(t('You already have a reminder with that name.'));
    if (bad) return;
    // Not saved (no connection): stay open, so nothing you set is lost.
    const ok = await save({ kind: 'custom', ...out, ...(row ? {} : { enabled: true, smart: false }) }, row?.id);
    if (!ok) return;
    toast.success(row ? t('Reminder saved') : t('Reminder added'));
    onClose();
  };
  const unit = { daily: ['day', 'days'], weekly: ['week', 'weeks'], monthly: ['month', 'months'], yearly: ['year', 'years'], once: ['', ''] }[d.repeat];
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={row ? t('Edit reminder') : t('New reminder')}
      footer={
        <div className="flex gap-2">
          {row && (
            <Button
              variant="ghost"
              aria-label={t('Delete')}
              onClick={async () => {
                if (await remove(row.id)) onClose();
              }}
            >
              <Trash2 size={16} />
            </Button>
          )}
          <Button variant="primary" accent={ACCENT} size="lg" className="flex-1" disabled={bad} onClick={() => void submit()}>
            {row ? t('Save') : t('Add reminder')}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {!row && !d.title && (
          <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
            {TEMPLATES.map((tp) => (
              <button
                key={tp.title}
                type="button"
                onClick={() => setD({ ...toDraft({ id: '', kind: 'custom', title: t(tp.title), times: tp.times, days: tp.days ?? [], enabled: true, opts: { ...tp.opts, emoji: tp.emoji } }) })}
                className="press h-9 shrink-0 rounded-full bg-white/[0.05] px-3 text-sm text-ink-2"
              >
                {tp.emoji} {t(tp.title)}
              </button>
            ))}
          </div>
        )}
        <div className="space-y-3">
          <Field label={t('Remind me to')} value={d.title} onChange={(e) => up({ title: e.target.value })} placeholder={t('e.g. Take vitamins')} maxLength={80} hint={dup ? t('You already have a reminder with that name.') : undefined} />
          <div className="no-scrollbar -mx-5 -my-0.5 flex gap-1 overflow-x-auto px-5 py-0.5">
            {EMOJIS.map((e) => (
              <button key={e} type="button" aria-pressed={d.emoji === e} onClick={() => up({ emoji: e })} className={cn('press grid size-10 shrink-0 place-items-center rounded-xl text-lg', d.emoji === e ? 'bg-life/25 ring-2 ring-life' : 'bg-white/[0.05]')}>
                {e}
              </button>
            ))}
          </div>
          <Field label={t('Note (optional)')} value={d.note} onChange={(e) => up({ note: e.target.value })} placeholder={t('Shown in the notification')} maxLength={200} />
        </div>

        <Section title={t('Repeat')}>
          <Segmented<Repeat>
            size="sm"
            value={d.repeat}
            accent={ACCENT}
            onChange={(repeat) => up({ repeat })}
            options={[
              { value: 'once', label: t('Once') },
              { value: 'daily', label: t('Daily') },
              { value: 'weekly', label: t('Weekly') },
              { value: 'monthly', label: t('Monthly') },
              { value: 'yearly', label: t('Yearly') },
            ]}
          />
          <div className="mt-3 space-y-3">
            {d.repeat !== 'once' && <EveryStepper value={d.every} onChange={(every) => up({ every })} unit={unit[0]} units={unit[1]} />}
            {d.repeat === 'weekly' && (
              <div className="grid grid-cols-7 gap-1">
                {WEEK.map((wd) => {
                  const on = d.days.includes(wd);
                  return (
                    <button
                      key={wd}
                      type="button"
                      aria-pressed={on}
                      onClick={() => up({ days: on ? d.days.filter((x) => x !== wd) : [...d.days, wd] })}
                      className={cn('press h-11 rounded-xl text-sm font-semibold', on ? 'text-bg' : 'bg-white/[0.05] text-ink-3')}
                      style={on ? { background: ACCENT } : undefined}
                    >
                      {weekdayShort(wd)}
                    </button>
                  );
                })}
              </div>
            )}
            {d.repeat === 'monthly' && (
              <div>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
                    const on = d.monthDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={on}
                        aria-label={t('Day {n}', { n: day })}
                        onClick={() => up({ monthDays: on ? d.monthDays.filter((x) => x !== day) : [...d.monthDays, day] })}
                        className={cn('press tabular h-10 rounded-xl text-sm font-semibold', on ? 'text-bg' : 'bg-white/[0.05] text-ink-2')}
                        style={on ? { background: ACCENT } : undefined}
                      >
                        {day}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={d.monthDays.includes(-1)}
                    onClick={() => up({ monthDays: d.monthDays.includes(-1) ? d.monthDays.filter((x) => x !== -1) : [...d.monthDays, -1] })}
                    className={cn('press col-span-4 h-10 rounded-xl text-sm font-semibold', d.monthDays.includes(-1) ? 'text-bg' : 'bg-white/[0.05] text-ink-2')}
                    style={d.monthDays.includes(-1) ? { background: ACCENT } : undefined}
                  >
                    {t('Last day')}
                  </button>
                </div>
                {d.monthDays.some((x) => x > 28) && <p className="mt-1.5 text-xs text-ink-3">{t('In shorter months it comes on the last day.')}</p>}
              </div>
            )}
          </div>
        </Section>

        <Section title={t('Time')}>
          <Segmented<'times' | 'interval'>
            size="sm"
            value={d.mode}
            accent={ACCENT}
            onChange={(mode) => up({ mode })}
            options={[
              { value: 'times', label: t('At set times') },
              { value: 'interval', label: t('Every few hours') },
            ]}
          />
          <div className="mt-3">
            {d.mode === 'times' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {[...d.times].sort().map((tm) => (
                  <span key={tm} className="tabular flex h-9 items-center gap-1 rounded-full ps-1 pe-1 text-sm font-semibold" style={{ background: 'color-mix(in oklab, var(--color-life) 18%, transparent)' }}>
                    <TimeButton label={t('Change {time}', { time: formatTime(tm) })} value={tm} accent={ACCENT} className="h-7 rounded-full px-2 text-ink" onChange={(v) => up({ times: [...new Set(d.times.map((x) => (x === tm ? v : x)))] })}>
                      {formatTime(tm)}
                    </TimeButton>
                    <button type="button" aria-label={t('Remove {time}', { time: formatTime(tm) })} disabled={d.times.length === 1} onClick={() => up({ times: d.times.filter((x) => x !== tm) })} className="grid size-7 place-items-center rounded-full text-ink-2 disabled:opacity-30">
                      <X size={13} />
                    </button>
                  </span>
                ))}
                <TimeButton
                  label={t('Add a time')}
                  value={d.times.length ? `${String((Number([...d.times].sort().at(-1)!.slice(0, 2)) + 1) % 24).padStart(2, '0')}:00` : '09:00'}
                  accent={ACCENT}
                  className="h-9 rounded-full bg-white/[0.05] px-3 font-medium text-ink-2"
                  onChange={(v) => !d.times.includes(v) && up({ times: [...d.times, v] })}
                >
                  <Plus size={14} /> {t('Add a time')}
                </TimeButton>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {INTERVALS.map((m) => (
                    <Chip key={m} on={d.interval.mins === m} onClick={() => up({ interval: { ...d.interval, mins: m } })}>
                      {intervalLabel(m)}
                    </Chip>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <TimeField label={t('From')} value={d.interval.from} accent={ACCENT} onChange={(from) => up({ interval: { ...d.interval, from } })} />
                  <TimeField label={t('Until')} value={d.interval.to} accent={ACCENT} onChange={(to) => up({ interval: { ...d.interval, to } })} />
                </div>
                <p className="text-xs text-ink-3">{t('{n} reminders a day', { n: timesOn(out.opts, []).length })}</p>
              </div>
            )}
          </div>
        </Section>

        <div>
          <div className="grid grid-cols-2 gap-2">
            <DateField label={d.repeat === 'once' ? t('On') : t('Starts')} value={d.start} accent={ACCENT} onChange={(start) => up({ start, ...(d.repeat === 'monthly' && d.monthDays.length === 1 && !row ? { monthDays: [Number(start.slice(8))] } : {}), ...(d.repeat === 'weekly' && d.days.length === 1 && !row ? { days: [parseISODate(start).getDay()] } : {}) })} />
            {d.repeat !== 'once' && (
              <DateField label={t('Ends')} value={d.until ?? ''} placeholder={t('Never')} accent={ACCENT} onChange={(until) => up({ until })} onClear={() => up({ until: null })} />
            )}
          </div>
          {d.until !== null && d.until < d.start && <p className="mt-1.5 text-xs text-danger">{t('The end is before the start.')}</p>}
        </div>

        <div className="rounded-2xl bg-white/[0.035] p-3">
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-ink-3">
            <Bell size={13} /> {t('Coming up')}
          </div>
          <p className="mb-1.5 text-sm text-ink-2">{describe(out.opts, out.days, out.times)}</p>
          {preview.length ? (
            <ul className="space-y-0.5 text-sm">
              {preview.map((p) => (
                <li key={`${p.date}${p.time}`} className="tabular flex justify-between">
                  <span>{p.date === n.date ? t('Today') : p.date === addDays(n.date, 1) ? t('Tomorrow') : formatDate(p.date)}</span>
                  <span className="font-semibold">{formatTime(p.time)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-3">{t('No more reminders')}</p>
          )}
        </div>
      </div>
    </Sheet>
  );
}

export function CustomReminders({ rows, save, remove }: { rows: CustomRow[]; save: Save; remove: (id: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState<CustomRow | 'new' | null>(null);
  return (
    <div className="space-y-2">
      {rows.length === 0 && <p className="text-sm text-ink-3">{t('Anything you want: once, daily, weekly, monthly or yearly, at set times or every few hours.')}</p>}
      {rows.map((r) => {
        const o = (r.opts ?? {}) as CustomOpts;
        return (
          <div key={r.id} className="flex items-center gap-3 rounded-2xl bg-surface-2 py-3 ps-3 pe-2">
            <button type="button" onClick={() => setEditing(r)} className="press flex min-w-0 flex-1 items-center gap-3 text-start">
              <span className="text-2xl">{o.emoji ?? '🔔'}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.title}</span>
                <span className="block truncate text-xs text-ink-3">{describe(o, r.days, r.times)}</span>
                {r.enabled && <span className="block truncate text-xs font-medium text-life">{nextText(o, r.days, r.times)}</span>}
              </span>
              <ChevronRight size={16} className="shrink-0 text-ink-3 rtl:rotate-180" />
            </button>
            <PinToWidget id={r.id} label={r.title} />
            <Toggle checked={r.enabled} label={r.title} accent={ACCENT} onChange={(v) => void save({ kind: 'custom', enabled: v }, r.id)} />
          </div>
        );
      })}
      <Button block variant="secondary" onClick={() => setEditing('new')}>
        <Plus size={16} /> {t('New reminder')}
      </Button>
      <Editor open={editing !== null} row={editing === 'new' ? null : editing} rows={rows} onClose={() => setEditing(null)} save={save} remove={remove} />
    </div>
  );
}
