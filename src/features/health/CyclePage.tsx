/**
 * Cycle tracker: the whole month, not just period days. A month calendar with logged and expected
 * periods, the fertile window and ovulation; a daily log (flow, spotting, symptoms, mood,
 * discharge, temperature, notes); the phase you're in with what helps; and your history.
 * Your partner sees it too (read-only), with ideas for how to be there for you.
 */
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, Droplet, History, Info, Lightbulb, Minus, Plus, Settings2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/layout/AppShell';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Sheet } from '@/components/ui/Sheet';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { useTable, useTableActions } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { cycleStats, dayDiff, forecast, ongoingPeriod, phaseOn, type Phase } from '@/lib/cycle';
import { usePeriodEnded } from '@/lib/cycleAuto';
import { addDays, addMonths, monthLabel, parseISODate, shortDate, weekdayShort } from '@/lib/date';
import { t } from '@/lib/i18n';
import { usePartnerStore } from '@/lib/partner';
import { supabase } from '@/lib/supabase';
import type { CycleDay, PeriodDay, Profile } from '@/types/db';
import { viewedName, whose as whoseLabel } from '@/lib/people';

export const PERIOD = '#ff8fa6';
const FERTILE = '#66e3d1';
const FOLLICULAR = '#62e0ad';
const LUTEAL = '#b9a4ff';

export const PHASES: Record<Phase, { emoji: string; name: string; color: string; about: string; support: string }> = {
  menstrual: {
    emoji: '🩸',
    name: 'Period',
    color: PERIOD,
    about: 'Rest when you need it. Warmth, water and iron-rich food (red meat, spinach, lentils, dates) help, and gentle movement like walking or stretching can ease cramps.',
    support: 'Be extra gentle: a hot drink, a heat pad, her favourite snack, and taking a chore off her plate go a long way.',
  },
  follicular: {
    emoji: '🌱',
    name: 'Follicular phase',
    color: FOLLICULAR,
    about: 'Energy usually rises after your period. A great time for harder workouts, new plans and seeing people.',
    support: 'Good days for plans together: a walk, a date or trying something new.',
  },
  fertile: {
    emoji: '🌿',
    name: 'Fertile window',
    color: FERTILE,
    about: 'The days you’re most likely to conceive. Energy, confidence and mood are often at their best.',
    support: 'She may feel her best around now: a nice time for plans together.',
  },
  ovulation: {
    emoji: '✨',
    name: 'Ovulation (estimated)',
    color: FERTILE,
    about: 'Your most fertile day. Some feel a twinge on one side, or notice clear, stretchy discharge and a small rise in temperature after it.',
    support: 'She may feel her best around now: a nice time for plans together.',
  },
  luteal: {
    emoji: '🌙',
    name: 'Luteal phase',
    color: LUTEAL,
    about: 'Energy can slowly dip. Regular meals, magnesium-rich food (nuts, dark chocolate, bananas) and good sleep help. In the last days PMS may show up: cravings, bloating, mood changes.',
    support: 'Patience and kindness: PMS can bring tiredness and mood swings. Comfort food and quiet time help.',
  },
};

export const FLOWS = [
  { value: 0, label: 'None', drops: '' },
  { value: -1, label: 'Spotting', drops: '·' },
  { value: 1, label: 'Light', drops: '💧' },
  { value: 2, label: 'Medium', drops: '💧💧' },
  { value: 3, label: 'Heavy', drops: '💧💧💧' },
];
export const SYMPTOMS = [
  { id: 'cramps', emoji: '😣', label: 'Cramps' },
  { id: 'headache', emoji: '🤕', label: 'Headache' },
  { id: 'backache', emoji: '🦴', label: 'Back pain' },
  { id: 'bloating', emoji: '🎈', label: 'Bloating' },
  { id: 'breasts', emoji: '💗', label: 'Tender breasts' },
  { id: 'acne', emoji: '🔴', label: 'Acne' },
  { id: 'tired', emoji: '😴', label: 'Tired' },
  { id: 'nausea', emoji: '🤢', label: 'Nausea' },
  { id: 'cravings', emoji: '🍫', label: 'Cravings' },
  { id: 'insomnia', emoji: '🌙', label: 'Poor sleep' },
  { id: 'dizzy', emoji: '💫', label: 'Dizzy' },
  { id: 'stomach', emoji: '🫃', label: 'Upset stomach' },
];
export const MOODS = [
  { id: 'happy', emoji: '😊', label: 'Happy' },
  { id: 'calm', emoji: '😌', label: 'Calm' },
  { id: 'energetic', emoji: '⚡', label: 'Energetic' },
  { id: 'sensitive', emoji: '🥺', label: 'Sensitive' },
  { id: 'irritable', emoji: '😤', label: 'Irritable' },
  { id: 'anxious', emoji: '😟', label: 'Anxious' },
  { id: 'sad', emoji: '😢', label: 'Sad' },
  { id: 'swings', emoji: '🎢', label: 'Mood swings' },
];
const DISCHARGE = [
  { id: 'dry', label: 'Dry' },
  { id: 'sticky', label: 'Sticky' },
  { id: 'creamy', label: 'Creamy' },
  { id: 'watery', label: 'Watery' },
  { id: 'eggwhite', label: 'Egg white' },
];
const labelOf = (list: { id: string; emoji?: string; label: string }[], id: string) => {
  const x = list.find((i) => i.id === id);
  return x ? `${x.emoji ? `${x.emoji} ` : ''}${t(x.label)}` : id;
};

// ---------------------------------------------------------------- data

interface CycleData {
  /** Whose cycle: yours, or your partner's (read-only). */
  mode: 'own' | 'partner';
  name: string | null;
  periods: PeriodDay[];
  logs: CycleDay[];
  defaults: { cycle?: number; period?: number };
  canEdit: boolean;
}

/** Your partner's cycle (their own records, which you can read). */
function usePartnerCycleData(enabled: boolean) {
  const partner = usePartnerStore((s) => s.partner);
  return useQuery({
    queryKey: ['partner-cycle', partner?.id],
    enabled: Boolean(enabled && partner && supabase),
    staleTime: 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
      const [days, prof] = await Promise.all([
        supabase!.from('records').select('tbl,data').eq('user_id', partner!.id).eq('deleted', false).in('tbl', ['period_days', 'cycle_days']).gte('data->>date', since),
        supabase!.from('records').select('data').eq('user_id', partner!.id).eq('tbl', 'profile').eq('deleted', false).maybeSingle(),
      ]);
      if (days.error) throw new Error(days.error.message);
      const rows = days.data ?? [];
      const p = (prof.data?.data ?? {}) as Partial<Profile>;
      return {
        periods: rows.filter((r) => r.tbl === 'period_days').map((r) => r.data as PeriodDay),
        logs: rows.filter((r) => r.tbl === 'cycle_days').map((r) => r.data as CycleDay),
        defaults: { cycle: p.cycle_len, period: p.period_len },
        tracks: Boolean(p.track_cycle) || rows.some((r) => r.tbl === 'period_days'),
      };
    },
  });
}

export function useCycleData(): CycleData | null {
  const { data: profile } = useProfile();
  const { data: periods = [] } = useTable('period_days');
  const { data: logs = [] } = useTable('cycle_days');
  const { partner, viewing } = usePartnerStore();
  const mineOn = Boolean(profile?.track_cycle) || periods.length > 0;
  const theirs = usePartnerCycleData(!mineOn && !viewing);
  // Only someone who tracks a cycle has one: viewing a partner who doesn't shows nothing.
  if (mineOn)
    return {
      mode: viewing ? 'partner' : 'own',
      name: viewing ? (partner?.name ?? null) : null,
      periods,
      logs,
      defaults: { cycle: profile?.cycle_len, period: profile?.period_len },
      canEdit: !viewing,
    };
  if (viewing) return null;
  if (theirs.data?.tracks && partner) return { mode: 'partner', name: partner.name, periods: theirs.data.periods, logs: theirs.data.logs, defaults: theirs.data.defaults, canEdit: false };
  return null;
}

/** Everything worked out from the data. */
export function useCycleModel(d: CycleData | null, today: string) {
  return useMemo(() => {
    if (!d) return null;
    const dates = d.periods.map((p) => p.date);
    const logged = new Set(dates);
    const stats = cycleStats(dates, today, d.defaults);
    const fc = forecast(stats, today, 6);
    // A period going on now carries on until it's marked ended: expect the rest of it.
    const ongoing = ongoingPeriod(dates, d.logs.filter((l) => l.ended).map((l) => l.date), today, d.defaults.period ?? stats.periodLen);
    if (ongoing) for (let i = ongoing.day; i < ongoing.len; i++) fc.period.add(addDays(ongoing.start, i));
    const phase = phaseOn(today, logged, stats, fc);
    const logs = new Map(d.logs.map((l) => [l.date, l]));
    const flows = new Map(d.periods.map((p) => [p.date, p.flow]));
    return { stats, fc, phase, logged, logs, flows, ongoing: ongoing && logged.has(today) ? ongoing : null };
  }, [d, today]);
}

// ---------------------------------------------------------------- page

export function CyclePage() {
  const today = useToday();
  const data = useCycleData();
  const model = useCycleModel(data, today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [open, setOpen] = useState<string | null>(null);
  const { data: profile } = useProfile();
  const update = useUpdateProfile();

  if (!data || !model)
    return (
      <>
        <PageHeader title={t('Cycle')} back="/health" />
        <Card title={t('Cycle')} icon={Droplet} accent={PERIOD}>
          {viewedName() ? (
            <p className="text-sm text-ink-2">{t('{name} doesn’t track a cycle.', { name: viewedName()! })}</p>
          ) : (
          <>
          <p className="text-sm text-ink-2">{t('Track your period, symptoms, mood and the whole month in between, with predictions for what’s next.')}</p>
          <Button variant="primary" accent={PERIOD} block className="mt-3" onClick={() => update.mutate({ track_cycle: true })}>
            {t('Track my cycle')}
          </Button>
          </>
          )}
        </Card>
      </>
    );

  const { stats, phase } = model;
  const whose = data.mode === 'partner' ? data.name : null;
  return (
    <>
      <PageHeader title={whose ? t('{name}’s cycle', { name: whose }) : t('Cycle')} back="/health" />
      <div className="space-y-3">
        <CycleHero model={model} today={today} />
        {data.canEdit && <TodayLog model={model} today={today} onOpen={() => setOpen(today)} />}
        {!data.canEdit && <TheirToday model={model} today={today} name={whose} />}

        <Card
          title={monthLabel(month)}
          icon={CalendarDays}
          accent={PERIOD}
          action={
            <span className="flex gap-1">
              <IconButton label={t('Previous month')} className="size-8" onClick={() => setMonth(addMonths(month, -1))}>
                <ChevronLeft size={18} className="rtl:-scale-x-100" />
              </IconButton>
              <IconButton label={t('Next month')} className="size-8" onClick={() => setMonth(addMonths(month, 1))}>
                <ChevronRight size={18} className="rtl:-scale-x-100" />
              </IconButton>
            </span>
          }
        >
          <MonthGrid month={month} today={today} model={model} onPick={(d) => setOpen(d)} />
          <Legend />
        </Card>

        {phase && <PhaseCard phase={phase} partner={Boolean(whose)} name={whose} />}
        <Insights model={model} today={today} />
        {data.canEdit && (
          <Card title={whoseLabel('Your cycle settings','{name}’s cycle settings')} icon={Settings2} accent={PERIOD}>
            <p className="mb-3 text-xs text-ink-3">
              {stats.own
                ? t('Predictions use your own logged cycles. These are only used until then.')
                : t('Until you’ve logged two periods, predictions use these.')}
            </p>
            <Stepper label={t('Usual cycle length')} value={profile?.cycle_len ?? 28} min={20} max={45} onChange={(v) => update.mutate({ cycle_len: v })} />
            <Stepper label={t('Usual period length')} value={profile?.period_len ?? 5} min={2} max={10} onChange={(v) => update.mutate({ period_len: v })} />
          </Card>
        )}
        <p className="flex gap-2 px-1 text-[11px] leading-snug text-ink-3">
          <Info size={13} className="mt-px shrink-0" />
          {t('Predictions are estimates from logged periods. They are not medical advice and not a method of birth control.')}
        </p>
      </div>
      <DaySheet date={open} model={model} canEdit={data.canEdit} onClose={() => setOpen(null)} today={today} />
    </>
  );
}

type Model = NonNullable<ReturnType<typeof useCycleModel>>;

function phaseSummary(m: Model, today: string): string {
  const { fc, logged } = m;
  if (!m.stats.starts.length) return t('Log your period to start predictions');
  if (logged.has(today)) return t('Period · day {n}', { n: (m.stats.periods[m.stats.periods.length - 1]?.days ?? 1) });
  if (fc.inDays !== null && fc.inDays < 0) return t('Period {d} day(s) late', { d: -fc.inDays });
  if (fc.inDays === 0) return t('Period expected today');
  if (fc.inDays === 1) return t('Period expected tomorrow');
  return t('Next period in {d} days', { d: fc.inDays ?? 0 });
}

/** The cycle as a ring: each day coloured by phase, today marked. */
function CycleHero({ model, today }: { model: Model; today: string }) {
  const { stats, fc, phase } = model;
  const L = stats.cycleLen;
  const last = stats.starts[stats.starts.length - 1];
  const day = fc.day;
  const size = 196;
  const r = 84;
  const segs = Array.from({ length: Math.max(L, day ?? 0) }, (_, i) => {
    const d = last ? addDays(last, i) : '';
    const ph = last ? phaseOn(d, model.logged, stats, fc) : null;
    return { i, color: ph ? PHASES[ph].color : 'rgba(255,255,255,0.1)' };
  });
  const n = segs.length || 28;
  const gap = 1.2;
  const arc = (i: number) => {
    const a0 = ((i / n) * 360 + gap / 2 - 90) * (Math.PI / 180);
    const a1 = (((i + 1) / n) * 360 - gap / 2 - 90) * (Math.PI / 180);
    const c = size / 2;
    return `M ${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)}`;
  };
  const marker = day ? (((day - 0.5) / n) * 360 - 90) * (Math.PI / 180) : null;
  const info = phase ? PHASES[phase] : null;
  return (
    <section className="glass rounded-[28px] p-4">
      <div className="mx-auto w-fit">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={info ? t(info.name) : t('Cycle')}>
          {segs.map((s) => (
            <path key={s.i} d={arc(s.i)} stroke={s.color} strokeWidth={14} strokeLinecap="butt" fill="none" opacity={day && s.i + 1 > day ? 0.45 : 1} />
          ))}
          {marker !== null && <circle cx={size / 2 + r * Math.cos(marker)} cy={size / 2 + r * Math.sin(marker)} r={10} fill="var(--color-bg)" stroke="var(--color-ink)" strokeWidth={3} />}
          <foreignObject x={30} y={44} width={size - 60} height={size - 88}>
            <div className="flex h-full flex-col items-center justify-center text-center">
              {day ? (
                <>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-3">{t('Cycle day')}</div>
                  <div className="tabular text-5xl font-bold leading-none">{day}</div>
                  <div className="mt-1 text-xs text-ink-3">{t('of ~{n}', { n: L })}</div>
                </>
              ) : (
                <div className="text-3xl">🌸</div>
              )}
            </div>
          </foreignObject>
        </svg>
      </div>
      <div className="mt-2 text-center">
        {info && (
          <div className="text-lg font-bold" style={{ color: info.color }}>
            {info.emoji} {t(info.name)}
          </div>
        )}
        <div className="text-sm text-ink-2">{phaseSummary(model, today)}</div>
        {fc.next && (fc.inDays ?? 0) >= 0 && <div className="mt-0.5 text-xs text-ink-3">{t('Expected around {date}', { date: shortDate(fc.next) })}</div>}
        {fertileLine(model, today) && <div className="mt-0.5 text-xs" style={{ color: FERTILE }}>{fertileLine(model, today)}</div>}
      </div>
    </section>
  );
}

function fertileLine(m: Model, today: string): string | null {
  const ov = [...m.fc.ovulation].sort().find((d) => d >= today);
  if (!ov) return null;
  const d = dayDiff(today, ov);
  if (d === 0) return t('Ovulation expected today');
  if (m.fc.fertile.has(today)) return t('Fertile window · ovulation in {d} day(s)', { d });
  if (d <= 12) return t('Fertile window starts in {d} day(s)', { d: Math.max(0, d - 5) });
  return null;
}

function Chips({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((x) => (
        <span key={x} className="rounded-full bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-ink-2">
          {x}
        </span>
      ))}
    </div>
  );
}

function dayItems(m: Model, date: string): string[] {
  const flow = m.flows.get(date);
  const log = m.logs.get(date);
  const out: string[] = [];
  if (flow) out.push(`${FLOWS.find((f) => f.value === flow)?.drops ?? '💧'} ${t(FLOWS.find((f) => f.value === flow)?.label ?? 'Period')}`);
  if (log?.spotting) out.push(`· ${t('Spotting')}`);
  for (const s of log?.symptoms ?? []) out.push(labelOf(SYMPTOMS, s));
  for (const s of log?.moods ?? []) out.push(labelOf(MOODS, s));
  if (log?.discharge) out.push(`${t('Discharge')}: ${t(DISCHARGE.find((x) => x.id === log.discharge)?.label ?? log.discharge)}`);
  if (log?.temp) out.push(`🌡️ ${log.temp.toFixed(2)}°`);
  return out;
}

function TodayLog({ model, today, onOpen }: { model: Model; today: string; onOpen: () => void }) {
  const items = dayItems(model, today);
  const note = model.logs.get(today)?.note;
  const ended = usePeriodEnded();
  const on = model.ongoing;
  return (
    <Card title={t('Today')} icon={Droplet} accent={PERIOD}>
      {on && (
        <div className="mb-3 rounded-xl p-3" style={{ background: `${PERIOD}1f` }}>
          <p className="text-sm font-semibold" style={{ color: PERIOD }}>
            🩸 {t('Period · day {n} of ~{len}', { n: on.day, len: on.len })}
          </p>
          <p className="mt-1 text-xs text-ink-2">{t('It continues by itself each day until you tap “Period ended”.')}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => ended(today)}>
            {t('Period ended')}
          </Button>
        </div>
      )}
      {items.length ? <Chips items={items} /> : <p className="text-sm text-ink-3">{t('How are you feeling today? Log your flow, symptoms and mood.')}</p>}
      {note && <p className="mt-2 text-sm text-ink-2">“{note}”</p>}
      <Button variant="primary" accent={PERIOD} block className="mt-3" onClick={onOpen}>
        {items.length || note ? t('Edit today') : t('Log today')}
      </Button>
    </Card>
  );
}

function TheirToday({ model, today, name }: { model: Model; today: string; name: string | null }) {
  const items = dayItems(model, today);
  const note = model.logs.get(today)?.note;
  return (
    <Card title={t('{name} today', { name: name ?? '' })} icon={Droplet} accent={PERIOD}>
      {items.length ? <Chips items={items} /> : <p className="text-sm text-ink-3">{t('Nothing logged today yet.')}</p>}
      {note && <p className="mt-2 text-sm text-ink-2">“{note}”</p>}
    </Card>
  );
}

const WEEK = [6, 0, 1, 2, 3, 4, 5]; // Saturday first

function MonthGrid({ month, today, model, onPick }: { month: string; today: string; model: Model; onPick: (d: string) => void }) {
  const first = `${month}-01`;
  const lead = WEEK.indexOf(parseISODate(first).getDay());
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(first, i))];
  return (
    <div>
      <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium uppercase text-ink-3">
        {WEEK.map((wd) => (
          <span key={wd}>{weekdayShort(wd)}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const logged = model.logged.has(d);
          const predicted = !logged && model.fc.period.has(d) && d >= today;
          const ov = model.fc.ovulation.has(d);
          const fertile = model.fc.fertile.has(d);
          const log = model.logs.get(d);
          const has = Boolean(log && (log.symptoms.length || log.moods.length || log.note || log.discharge || log.temp || log.spotting));
          return (
            <button
              key={d}
              type="button"
              onClick={() => onPick(d)}
              aria-label={shortDate(d)}
              className={cn('press relative grid aspect-square place-items-center rounded-xl text-sm tabular', d === today && 'ring-2 ring-ink/70')}
              style={
                logged
                  ? { background: PERIOD, color: '#1a0a10', fontWeight: 700 }
                  : predicted
                    ? { boxShadow: `inset 0 0 0 1.5px ${PERIOD}`, color: PERIOD, borderStyle: 'dashed' }
                    : ov
                      ? { background: FERTILE, color: '#06201b', fontWeight: 700 }
                      : fertile
                        ? { background: `color-mix(in oklab, ${FERTILE} 22%, transparent)`, color: FERTILE }
                        : { background: 'rgba(255,255,255,0.035)' }
              }
            >
              {Number(d.slice(8))}
              {log?.spotting && !logged && <span className="absolute top-1 size-1.5 rounded-full" style={{ background: PERIOD }} />}
              {has && <span className="absolute bottom-1 size-1 rounded-full bg-current opacity-80" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Legend() {
  const items = [
    { label: 'Period', style: { background: PERIOD } },
    { label: 'Expected', style: { boxShadow: `inset 0 0 0 1.5px ${PERIOD}` } },
    { label: 'Fertile', style: { background: `color-mix(in oklab, ${FERTILE} 30%, transparent)` } },
    { label: 'Ovulation', style: { background: FERTILE } },
  ];
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-3">
      {items.map((x) => (
        <span key={x.label} className="flex items-center gap-1.5">
          <span className="size-3 rounded" style={x.style} />
          {t(x.label)}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-ink-2" />
        {t('Logged')}
      </span>
    </div>
  );
}

function PhaseCard({ phase, partner, name }: { phase: Phase; partner: boolean; name: string | null }) {
  const p = PHASES[phase];
  return (
    <Card title={`${p.emoji} ${t(p.name)}`} icon={Lightbulb} accent={p.color}>
      <p className="text-sm leading-relaxed text-ink-2">{t(p.about)}</p>
      {partner && (
        <div className="mt-3 rounded-2xl bg-white/[0.04] px-3 py-2.5 text-sm">
          <div className="mb-0.5 text-xs font-semibold text-us">{t('How to be there for {name}', { name: name ?? '' })}</div>
          {t(p.support)}
        </div>
      )}
    </Card>
  );
}

function Insights({ model, today }: { model: Model; today: string }) {
  const { stats } = model;
  const recent = stats.periods.slice(-7);
  const rows = recent
    .map((p, i) => ({ p, len: i < recent.length - 1 ? dayDiff(p.start, recent[i + 1].start) : null }))
    .reverse()
    .slice(0, 6);
  const since = addDays(today, -90);
  const counts = new Map<string, number>();
  for (const l of model.logs.values()) if (l.date >= since) for (const s of [...l.symptoms, ...l.moods]) counts.set(s, (counts.get(s) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const regular = stats.lengths.length < 2 ? null : stats.variation <= 7;
  return (
    <Card title={t('History & patterns')} icon={History} accent={PERIOD}>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat value={`${stats.cycleLen}`} unit={t('days')} label={t('Avg cycle')} />
        <Stat value={`${stats.periodLen}`} unit={t('days')} label={t('Avg period')} />
        <Stat value={regular === null ? '—' : regular ? t('Regular') : t('Irregular')} label={stats.lengths.length >= 2 ? t('±{n} days', { n: Math.ceil(stats.variation / 2) }) : t('Needs 3 periods')} />
      </div>
      {rows.length > 0 && (
        <ul className="mt-4 space-y-2">
          {rows.map(({ p, len }) => (
            <li key={p.start}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-ink-2">{shortDate(p.start)}</span>
                <span className="tabular text-ink-3">
                  {t('Period {n} days', { n: p.days })}
                  {len ? ` · ${t('cycle {n} days', { n: len })}` : ` · ${t('current')}`}
                </span>
              </div>
              <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]">
                <span style={{ width: `${(p.days / 40) * 100}%`, background: PERIOD }} />
                <span style={{ width: `${(((len ?? dayDiff(p.start, today) + 1) - p.days) / 40) * 100}%`, background: 'rgba(185,164,255,0.45)' }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {top.length > 0 && (
        <div className="mt-4">
          <div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-ink-3">{t('Most logged (90 days)')}</div>
          <Chips items={top.map(([id, n]) => `${SYMPTOMS.some((s) => s.id === id) ? labelOf(SYMPTOMS, id) : labelOf(MOODS, id)} ×${n}`)} />
        </div>
      )}
    </Card>
  );
}

function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] px-2 py-2.5">
      <div className="tabular text-lg font-bold leading-tight">
        {value}
        {unit && <span className="ms-1 text-xs font-medium text-ink-3">{unit}</span>}
      </div>
      <div className="mt-0.5 text-[11px] text-ink-3">{label}</div>
    </div>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-ink-2">{label}</span>
      <span className="flex items-center gap-2">
        <IconButton label={t('Less')} className="size-9" disabled={value <= min} onClick={() => onChange(value - 1)}>
          <Minus size={16} />
        </IconButton>
        <span className="tabular w-16 text-center text-sm font-semibold">{t('{n} days', { n: value })}</span>
        <IconButton label={t('More')} className="size-9" disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Plus size={16} />
        </IconButton>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- one day

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn('press h-9 rounded-full px-3 text-sm', on ? 'font-semibold text-ink' : 'bg-white/[0.05] text-ink-2')}
      style={on ? { background: `color-mix(in oklab, ${PERIOD} 22%, transparent)`, boxShadow: `inset 0 0 0 1.5px ${PERIOD}` } : undefined}
    >
      {children}
    </button>
  );
}

function DaySheet({ date, model, canEdit, onClose, today }: { date: string | null; model: Model; canEdit: boolean; onClose: () => void; today: string }) {
  const periods = useTableActions('period_days');
  const logs = useTableActions('cycle_days');
  const [flow, setFlow] = useState(0);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [discharge, setDischarge] = useState<string | undefined>();
  const [temp, setTemp] = useState('');
  const [note, setNote] = useState('');
  const [seeded, setSeeded] = useState<string | null>(null);
  if (date !== seeded) {
    setSeeded(date);
    if (date) {
      const log = model.logs.get(date);
      setFlow(model.flows.get(date) ?? (log?.spotting ? -1 : 0));
      setSymptoms(log?.symptoms ?? []);
      setMoods(log?.moods ?? []);
      setDischarge(log?.discharge);
      setTemp(log?.temp ? String(log.temp) : '');
      setNote(log?.note ?? '');
    }
  }
  const future = Boolean(date && date > today);
  const editable = canEdit && !future;
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const tempN = Number(temp.replace(',', '.'));
  const tempOk = !temp.trim() || (tempN >= 34 && tempN <= 42);

  const save = () => {
    if (!date || !tempOk) return;
    tick();
    const prev = model.flows.get(date);
    if (flow > 0 && flow !== prev) periods.put({ date, flow, source: 'manual' });
    else if (flow <= 0 && prev) periods.remove(date);
    // Turning off the last day of a period ends it (so it stops continuing by itself).
    const ended = flow > 0 ? undefined : model.logs.get(date)?.ended || (Boolean(prev) && !model.logged.has(addDays(date, 1))) || undefined;
    const row: CycleDay = { date, spotting: flow === -1 || undefined, symptoms, moods, discharge, temp: temp.trim() ? Math.round(tempN * 100) / 100 : undefined, note: note.trim() || undefined, ended };
    const empty = !row.spotting && !symptoms.length && !moods.length && !discharge && row.temp === undefined && !row.note && !ended;
    if (empty) {
      if (model.logs.has(date)) logs.remove(date);
    } else logs.put(row);
    onClose();
  };

  const phase = date ? phaseOn(date, model.logged, model.stats, model.fc) : null;
  const items = date ? dayItems(model, date) : [];
  return (
    <Sheet
      open={date !== null}
      onClose={onClose}
      title={date ? `${shortDate(date)}${date === today ? ` · ${t('Today')}` : ''}` : ''}
      footer={
        editable ? (
          <Button variant="primary" accent={PERIOD} size="lg" block disabled={!tempOk} onClick={save}>
            {t('Save')}
          </Button>
        ) : undefined
      }
    >
      {date && (
        <div className="space-y-4">
          {phase && (
            <div className="flex items-center gap-2 text-sm" style={{ color: PHASES[phase].color }}>
              <span>{PHASES[phase].emoji}</span>
              <span className="font-semibold">{t(PHASES[phase].name)}</span>
              {model.fc.period.has(date) && !model.logged.has(date) && <span className="text-xs text-ink-3">· {t('expected')}</span>}
            </div>
          )}
          {!editable ? (
            future ? (
              <p className="text-sm text-ink-3">{t('This day is in the future: you can log it when it comes.')}</p>
            ) : items.length ? (
              <>
                <Chips items={items} />
                {model.logs.get(date)?.note && <p className="text-sm text-ink-2">“{model.logs.get(date)?.note}”</p>}
              </>
            ) : (
              <p className="text-sm text-ink-3">{t('Nothing logged this day.')}</p>
            )
          ) : (
            <>
              <section>
                <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wider text-ink-3">{t('Flow')}</h3>
                <div className="grid grid-cols-5 gap-1.5">
                  {FLOWS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={flow === f.value}
                      onClick={() => setFlow(f.value)}
                      className={cn('press flex h-14 flex-col items-center justify-center rounded-2xl text-[11px] font-semibold', flow === f.value ? 'text-bg' : 'bg-white/[0.05] text-ink-2')}
                      style={flow === f.value ? { background: PERIOD } : undefined}
                    >
                      <span className="text-xs leading-none">{f.drops || '—'}</span>
                      <span className="mt-1">{t(f.label)}</span>
                    </button>
                  ))}
                </div>
              </section>
              <section>
                <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wider text-ink-3">{t('Symptoms')}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {SYMPTOMS.map((s) => (
                    <Toggle key={s.id} on={symptoms.includes(s.id)} onClick={() => setSymptoms(toggle(symptoms, s.id))}>
                      {s.emoji} {t(s.label)}
                    </Toggle>
                  ))}
                </div>
              </section>
              <section>
                <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wider text-ink-3">{t('Mood')}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {MOODS.map((s) => (
                    <Toggle key={s.id} on={moods.includes(s.id)} onClick={() => setMoods(toggle(moods, s.id))}>
                      {s.emoji} {t(s.label)}
                    </Toggle>
                  ))}
                </div>
              </section>
              <section>
                <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wider text-ink-3">{t('Discharge')}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {DISCHARGE.map((s) => (
                    <Toggle key={s.id} on={discharge === s.id} onClick={() => setDischarge(discharge === s.id ? undefined : s.id)}>
                      {t(s.label)}
                    </Toggle>
                  ))}
                </div>
              </section>
              <div className="space-y-3">
                <Field className="w-40" label={t('Temperature')} inputMode="decimal" value={temp} onChange={(e) => setTemp(e.target.value.replace(/[^\d.,]/g, ''))} suffix="°C" placeholder="36.5" hint={tempOk ? undefined : t('34–42 °C')} />
                <Field label={t('Note')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Optional')} maxLength={300} />
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
