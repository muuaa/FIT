/**
 * One night in full: when you slept, how long you were actually asleep, the sleep stages through
 * the night (from a watch, via Health Connect), heart rate, times woken, and how it compares.
 * Browse back night by night.
 */
import { ChevronLeft, ChevronRight, HeartPulse, Moon, Pencil, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { addDays, parseISODate, relativeDay } from '@/lib/date';
import { fromHealth, HEALTH_NOTE } from '@/lib/health';
import { locale, t } from '@/lib/i18n';
import { fixStages, hm, sleepMinutes, sleptMin, stageSleep } from '@/lib/life';
import type { SleepLog } from '@/types/db';
import { formatTime } from '@/components/ui/TimePicker';
import { viewedName, whose } from '@/lib/people';

const ACCENT = 'var(--color-sleep)';

/** "Last night", "The night before last", or "Night of Thu, 3 Dec" (the evening it began). */
export function nightTitle(date: string, today: string): string {
  if (date === today) return t('Last night');
  if (date === addDays(today, -1)) return t('The night before last');
  return t('Night of {day}', { day: relativeDay(addDays(date, -1)) });
}
/** The two days a night spans, e.g. "Mon 8 → Tue 9" (the date is the morning you woke up). */
export function nightRange(date: string): string {
  const f = (iso: string) => parseISODate(iso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric' });
  return `${f(addDays(date, -1))} → ${f(date)}`;
}
export const MOONS = ['😩', '😪', '😐', '🙂', '😴'];

type Kind = 'awake' | 'rem' | 'light' | 'deep';
export const STAGES: Record<Kind, { label: string; color: string; row: number; typical?: [number, number] }> = {
  awake: { label: 'Awake', color: '#ffb86b', row: 0 },
  rem: { label: 'REM', color: '#c08bff', row: 1, typical: [20, 25] },
  light: { label: 'Light', color: '#7fb2ff', row: 2, typical: [45, 60] },
  deep: { label: 'Deep', color: '#4c63ff', row: 3, typical: [13, 23] },
};
/** Health Connect stage type → kind (2 "asleep" and 0 "unknown" count as light). */
const kindOf = (type: number): Kind => (type === 1 || type === 3 || type === 7 ? 'awake' : type === 6 ? 'rem' : type === 5 ? 'deep' : 'light');

export function stageTotals(l: SleepLog) {
  const tot: Record<Kind, number> = { awake: 0, rem: 0, light: 0, deep: 0 };
  for (const [type, , len] of fixStages(l.stages)) tot[kindOf(type)] += len;
  // Only "asleep" without real stages: no breakdown to show.
  const real = (l.stages ?? []).some(([type]) => type === 4 || type === 5 || type === 6);
  if (!real && l.stage_min) {
    const { deep, rem, light } = l.stage_min;
    return { tot: { deep, rem, light, awake: l.awake_min ?? Math.max(0, sleepMinutes(l.bed, l.wake) - deep - rem - light) }, real: true };
  }
  // Awake = all the time in bed not asleep (waking in the night, gaps the watch didn't stage, falling asleep).
  if (real) tot.awake = Math.max(0, sleepMinutes(l.bed, l.wake) - (tot.rem + tot.light + tot.deep));
  return { tot, real };
}

/** The night's stages as a chart across the night. */
function Hypnogram({ l }: { l: SleepLog }) {
  const total = sleepMinutes(l.bed, l.wake);
  const W = 320;
  const ROW = 22;
  const H = ROW * 4;
  const x = (m: number) => (Math.max(0, Math.min(total, m)) / total) * W;
  const [bh, bm] = l.bed.split(':').map(Number);
  const bedMin = bh * 60 + bm;
  // Hour marks inside the night.
  const ticks: { at: number; label: string }[] = [];
  for (let m = 60 - (bedMin % 60); m < total; m += 60) {
    const hr = Math.floor((bedMin + m) / 60) % 24;
    if (m > total * 0.1 && m < total * 0.9) ticks.push({ at: m, label: formatTime(`${String(hr).padStart(2, '0')}:00`).replace(':00', '') });
  }
  const kinds = Object.entries(STAGES) as [Kind, (typeof STAGES)[Kind]][];
  return (
    <div>
      <div className="flex gap-2">
        <div className="flex shrink-0 flex-col text-[10px] text-ink-3" style={{ height: H }}>
          {kinds.map(([k, s]) => (
            <span key={k} className="flex items-center" style={{ height: ROW }}>
              {t(s.label)}
            </span>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="min-w-0 flex-1" style={{ height: H }} role="img" aria-label={t('Sleep stages through the night')}>
          {kinds.map(([k, s]) => (
            <rect key={k} x={0} y={s.row * ROW + ROW / 2 - 0.5} width={W} height={1} fill="rgba(255,255,255,0.06)" />
          ))}
          {ticks.map((tk) => (
            <rect key={tk.at} x={x(tk.at)} y={0} width={0.6} height={H} fill="rgba(255,255,255,0.07)" />
          ))}
          {fixStages(l.stages).map(([type, from, len], i) => {
            const s = STAGES[kindOf(type)];
            return <rect key={i} x={x(from)} y={s.row * ROW + 3} width={Math.max(1, x(from + len) - x(from))} height={ROW - 6} rx={3} fill={s.color} />;
          })}
        </svg>
      </div>
      <div className="relative ms-[42px] mt-1 h-4 text-[10px] text-ink-3 tabular">
        <span className="absolute start-0">{formatTime(l.bed)}</span>
        {ticks
          // Keep hour labels clear of the bed and wake times at each end.
          .filter((tk, i) => tk.at > total * 0.24 && tk.at < total * 0.76 && (ticks.length < 6 || i % 2 === 1))
          .map((tk) => (
            <span key={tk.at} className="absolute -translate-x-1/2 rtl:translate-x-1/2" style={{ insetInlineStart: `${(tk.at / total) * 100}%` }}>
              {tk.label}
            </span>
          ))}
        <span className="absolute end-0">{formatTime(l.wake)}</span>
      </div>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white/[0.035] px-3 py-2.5">
      <div className="text-[11px] font-medium uppercase tracking-wider text-ink-3">{label}</div>
      <div className="tabular truncate text-lg font-semibold">{value}</div>
      {sub && <div className="truncate text-xs text-ink-3">{sub}</div>}
    </div>
  );
}

const minOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return ((h + 12) % 24) * 60 + m; // noon-based, so 23:30 < 00:30
};

/** A few plain observations about the night. */
function notesFor(l: SleepLog, others: SleepLog[], target: number): string[] {
  const out: string[] = [];
  const slept = sleptMin(l);
  if (slept >= target) out.push(whose('You reached your sleep goal.', '{name} reached their sleep goal.'));
  else out.push(viewedName() ? t('{h} short of {name}’s {goal} goal.', { h: hm(target - slept), goal: hm(target), name: viewedName()! }) : t('{h} short of your {goal} goal.', { h: hm(target - slept), goal: hm(target) }));
  const { tot, real } = stageTotals(l);
  const asleep = tot.rem + tot.light + tot.deep;
  if (real && asleep > 0) {
    const deep = (tot.deep / asleep) * 100;
    const rem = (tot.rem / asleep) * 100;
    if (deep < 13) out.push(t('Less deep sleep than usual. A cool, dark room, no caffeine after midday and a steady bedtime help.'));
    else if (deep >= 13) out.push(t('Good amount of deep sleep: that’s the most restoring part.'));
    if (rem < 15) out.push(t('Little REM sleep. Late meals, screens and short nights cut it down.'));
  }
  if ((l.wakeups ?? 0) >= 3) out.push(t('You woke up {n} times.', { n: l.wakeups ?? 0 }));
  if (others.length >= 3) {
    const avgBed = others.reduce((a, o) => a + minOf(o.bed), 0) / others.length;
    const diff = minOf(l.bed) - avgBed;
    if (diff > 45) out.push(t('Went to bed {h} later than usual.', { h: hm(diff) }));
    else if (diff < -45) out.push(t('Went to bed {h} earlier than usual.', { h: hm(-diff) }));
  }
  return out;
}

/** The night before `date` in full, with arrows to go back and forward. */
export function NightCard({
  date,
  today,
  logs,
  target,
  onDate,
  onEdit,
  readOnly,
}: {
  date: string;
  today: string;
  logs: SleepLog[];
  target: number;
  onDate: (d: string) => void;
  onEdit?: () => void;
  readOnly?: boolean;
}) {
  const l = logs.find((x) => x.date === date);
  const title = `${nightTitle(date, today)} · ${nightRange(date)}`;
  const nav = (
    <span className="flex gap-1">
      <IconButton label={t('Earlier night')} className="size-8" onClick={() => onDate(addDays(date, -1))}>
        <ChevronLeft size={18} className="rtl:-scale-x-100" />
      </IconButton>
      <IconButton label={t('Later night')} className="size-8" disabled={date >= today} onClick={() => onDate(addDays(date, 1))}>
        <ChevronRight size={18} className="rtl:-scale-x-100" />
      </IconButton>
    </span>
  );
  if (!l)
    return (
      <Card title={title} icon={Moon} accent={ACCENT} action={nav}>
        <p className="text-sm text-ink-3">{t('Nothing logged for this night.')}</p>
        {!readOnly && !viewedName() && onEdit && (
          <Button variant="secondary" block className="mt-3" onClick={onEdit}>
            {t('Log this night')}
          </Button>
        )}
      </Card>
    );

  const slept = sleptMin(l);
  const inBed = sleepMinutes(l.bed, l.wake);
  const watch = Boolean(l.asleep_min) || Boolean(stageSleep(l));
  const { tot, real } = stageTotals(l);
  const asleepStaged = tot.rem + tot.light + tot.deep;
  const others = logs.filter((o) => o.date !== date && o.date < date && o.date >= addDays(date, -14));
  const avg = others.length ? others.reduce((a, o) => a + sleptMin(o), 0) / others.length : null;
  const diff = avg !== null ? slept - avg : null;
  const pct = Math.round((slept / target) * 100);
  const notes = notesFor(l, others, target);
  const note = l.note && l.note !== HEALTH_NOTE ? l.note : '';

  return (
    <Card title={title} icon={Moon} accent={ACCENT} action={nav}>
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-ink-3">{watch ? t('Asleep') : t('Slept')}</div>
          <div className="tabular text-3xl font-bold">{hm(slept)}</div>
          <div className="tabular text-xs text-ink-3">
            {formatTime(l.bed)} → {formatTime(l.wake)}
            {watch && ` · ${t('in bed {h}', { h: hm(inBed) })}`}
          </div>
        </div>
        {l.quality > 0 && <span className="text-3xl">{MOONS[l.quality - 1]}</span>}
        <span className={`tabular text-sm font-semibold ${pct >= 100 ? 'text-fuel' : 'text-ink-3'}`}>{pct}%</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: ACCENT }} />
      </div>

      {l.stages?.length ? (
        <div className="mt-4">
          <Hypnogram l={l} />
        </div>
      ) : null}

      {real && asleepStaged > 0 && (
        <ul className="mt-3 space-y-1.5">
          {(['deep', 'light', 'rem', 'awake'] as Kind[]).map((k) => {
            const s = STAGES[k];
            const share = k === 'awake' ? null : Math.round((tot[k] / asleepStaged) * 100);
            return (
              <li key={k} className="flex items-center gap-2 text-sm">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="min-w-0 flex-1">{t(s.label)}</span>
                <span className="tabular font-semibold">{hm(tot[k])}</span>
                <span className="tabular w-24 text-end text-xs text-ink-3">
                  {share !== null ? `${share}%` : ''}
                  {s.typical && ` · ${s.typical[0]}–${s.typical[1]}%`}
                </span>
              </li>
            );
          })}
          <li className="text-end text-[10px] text-ink-3">{t('% of sleep · usual range for adults')}</li>
        </ul>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        {watch && <Tile label={t('Efficiency')} value={`${Math.round((slept / inBed) * 100)}%`} sub={t('asleep while in bed')} />}
        {l.wakeups !== undefined && <Tile label={t('Times woken')} value={l.wakeups} sub={watch ? t('awake {h}', { h: hm(Math.max(0, inBed - slept)) }) : undefined} />}
        {l.hr && (
          <Tile
            label={t('Heart rate')}
            value={
              <span className="inline-flex items-center gap-1">
                <HeartPulse size={15} className="text-cardio" /> {l.hr.avg}
              </span>
            }
            sub={t('{min}–{max} bpm', { min: l.hr.min, max: l.hr.max })}
          />
        )}
        {diff !== null && <Tile label={whose('Vs your average','Vs {name}’s average')} value={`${diff >= 0 ? '+' : '−'}${hm(Math.abs(diff))}`} sub={t('avg {h}', { h: hm(avg!) })} />}
        {l.nap_min > 0 && <Tile label={t('Nap')} value={hm(l.nap_min)} />}
      </div>

      {notes.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-2xl bg-white/[0.035] px-3 py-2.5">
          {notes.map((n) => (
            <li key={n} className="flex gap-2 text-xs text-ink-2">
              <Sparkles size={12} className="mt-0.5 shrink-0 text-ink-3" />
              {n}
            </li>
          ))}
        </ul>
      )}
      {note && <p className="mt-2 text-sm text-ink-2">“{note}”</p>}
      <div className="mt-3 flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[11px] text-ink-3">{fromHealth(l) ? t('From {app}', { app: l.app || 'Health Connect' }) : t('Logged by hand')}</span>
        {!readOnly && !viewedName() && onEdit && (
          <Button variant="secondary" size="sm" onClick={onEdit}>
            <Pencil size={14} /> {t('Edit')}
          </Button>
        )}
      </div>
    </Card>
  );
}
