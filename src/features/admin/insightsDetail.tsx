/** Insights, in detail: one card per area for the chosen period, with the usual times you do things. */
import { BedDouble, Droplets, Dumbbell, Flame, Moon, Smile, Utensils, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { formatClockTime } from '@/components/ui/TimePicker';
import { useHomeSettings } from '@/hooks/useHome';
import { useProfile } from '@/hooks/useProfile';
import { useTable } from '@/hooks/useTable';
import { cn } from '@/lib/cn';
import { addDays, parseISODate } from '@/lib/date';
import { round1 } from '@/lib/format';
import { locale, t } from '@/lib/i18n';
import { PRAYERS } from '@/lib/islam';
import { categoryOf, fixStages, habitDueOn, hm, money, sleptMin } from '@/lib/life';
import { stampLog, stampOf } from '@/lib/localDb';
import { dayLabel } from '@/lib/split';

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
export const daysBack = (end: string, n: number) => Array.from({ length: n }, (_, i) => addDays(end, -i));

/** Minutes after midnight of a timestamp, in local time. */
const minOfDay = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.getHours() * 60 + d.getMinutes();
};
/** "HH:MM" → minutes, counted from noon so a 23:30 and a 00:30 bedtime average to midnight. */
const fromNoon = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return ((h + 12) % 24) * 60 + m;
};
const clockOf = (min: number | null, noonBased = false) => {
  if (min === null) return '—';
  const m = Math.round(noonBased ? (min + 12 * 60) % (24 * 60) : min);
  const d = new Date(2000, 0, 1, Math.floor(m / 60), m % 60);
  return formatClockTime(d);
};
/** The typical time: the median, which ignores one odd late day. */
const usual = (mins: (number | null)[]) => {
  const xs = mins.filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (!xs.length) return null;
  return xs[Math.floor(xs.length / 2)];
};
const spread = (xs: number[]) => {
  const m = avg(xs);
  if (m === null || xs.length < 3) return null;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length);
};
const weekday = (iso: string) => parseISODate(iso).toLocaleDateString(locale(), { weekday: 'long' });

// ------------------------------------------------------------------ building blocks

function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] px-3 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-3">{label}</div>
      <div className={cn('tabular mt-0.5 text-lg font-bold leading-tight', tone === 'good' && 'text-fuel', tone === 'bad' && 'text-danger')}>{value}</div>
      {sub && <div className="tabular text-[11px] text-ink-3">{sub}</div>}
    </div>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">{children}</div>;
}

/** A labelled bar (0–100%) with a value and an optional note on the right. */
function Meter({ label, value, note, color }: { label: ReactNode; value: number | null; note?: ReactNode; color: string }) {
  return (
    <div className="py-1.5">
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">{label}</span>
        <span className="tabular shrink-0 text-xs text-ink-3">
          {note && <span className="me-1.5">{note}</span>}
          <span className="font-semibold text-ink">{value === null ? '—' : `${value}%`}</span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="h-full rounded-full" style={{ width: `${value ?? 0}%`, background: color }} />
      </div>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mt-2 rounded-2xl bg-white/[0.035] px-3 py-2 text-xs leading-relaxed text-ink-2">{children}</p>;
}

const Empty = ({ text }: { text: string }) => <p className="text-sm text-ink-3">{text}</p>;

// ------------------------------------------------------------------ sleep

export function SleepDetail({ days }: { days: string[] }) {
  const { data: logs = [] } = useTable('sleep_logs');
  const { data: profile } = useProfile();
  const set = new Set(days);
  const nights = logs.filter((l) => set.has(l.date));
  const target = (profile?.sleep_target_h ?? 8) * 60;
  if (!nights.length)
    return (
      <Card title={t('Sleep')} icon={BedDouble} accent="var(--color-sleep)">
        <Empty text={t('No nights in this period yet.')} />
      </Card>
    );
  const mins = nights.map((n) => sleptMin(n));
  const beds = nights.map((n) => fromNoon(n.bed));
  const wakes = nights.map((n) => fromNoon(n.wake));
  const sorted = [...nights].sort((a, b) => sleptMin(b) - sleptMin(a));
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const atGoal = nights.filter((n) => sleptMin(n) >= target).length;
  const bedSpread = spread(beds);
  const staged = nights.filter((n) => n.stages?.length || n.stage_min);
  const share = (type: number) => {
    const xs = staged.map((n) => {
      if (!n.stages?.length && n.stage_min) {
        const { deep, rem, light } = n.stage_min;
        const asleep = deep + rem + light;
        return asleep ? ((type === 5 ? deep : type === 6 ? rem : light) / asleep) * 100 : 0;
      }
      const st = fixStages(n.stages);
      const asleep = st.filter(([ty]) => [2, 4, 5, 6].includes(ty)).reduce((a, [, , m]) => a + m, 0);
      const part = st.filter(([ty]) => ty === type).reduce((a, [, , m]) => a + m, 0);
      return asleep ? (part / asleep) * 100 : 0;
    });
    return avg(xs);
  };
  const hr = avg(nights.filter((n) => n.hr?.avg).map((n) => n.hr!.avg));
  const late = nights.filter((n) => fromNoon(n.bed) >= 13 * 60).length; // after 1 AM
  const weekend = avg(nights.filter((n) => [5, 6].includes(parseISODate(n.date).getDay())).map((n) => sleptMin(n)));
  const weekdays = avg(nights.filter((n) => ![5, 6].includes(parseISODate(n.date).getDay())).map((n) => sleptMin(n)));
  return (
    <Card title={t('Sleep')} icon={BedDouble} accent="var(--color-sleep)" action={<span className="tabular text-[11px] text-ink-3">{t('{n} nights', { n: nights.length })}</span>}>
      <Grid>
        <Stat label={t('Average asleep')} value={hm(avg(mins)!)} sub={t('goal {h}', { h: hm(target) })} tone={avg(mins)! >= target ? 'good' : undefined} />
        <Stat label={t('Usual bedtime')} value={clockOf(avg(beds), true)} sub={bedSpread !== null && bedSpread >= 5 ? t('± {m} most nights', { m: hm(Math.round(bedSpread)) }) : undefined} />
        <Stat label={t('Usual wake-up')} value={clockOf(avg(wakes), true)} />
        <Stat label={t('Nights at goal')} value={`${atGoal}/${nights.length}`} sub={`${pct(atGoal, nights.length)}%`} />
        <Stat label={t('Longest')} value={hm(sleptMin(best))} sub={parseISODate(best.date).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })} />
        <Stat label={t('Shortest')} value={hm(sleptMin(worst))} sub={parseISODate(worst.date).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })} />
        {staged.length > 0 && <Stat label={t('Deep sleep')} value={`${Math.round(share(5) ?? 0)}%`} sub={t('of sleep · ideal 13–23%')} />}
        {staged.length > 0 && <Stat label={t('REM sleep')} value={`${Math.round(share(6) ?? 0)}%`} sub={t('of sleep · ideal 20–25%')} />}
        {hr !== null && <Stat label={t('Heart rate asleep')} value={`${Math.round(hr)} bpm`} />}
      </Grid>
      {bedSpread !== null && bedSpread > 60 && <Note>⏰ {t('Your bedtime moves by more than an hour from night to night. A steadier bedtime usually means better sleep.')}</Note>}
      {late >= Math.max(2, nights.length / 3) && <Note>🌙 {t('{n} of {m} nights started after 1 AM.', { n: late, m: nights.length })}</Note>}
      {weekend !== null && weekdays !== null && Math.abs(weekend - weekdays) >= 45 && (
        <Note>📅 {weekend > weekdays ? t('You sleep {d} more on weekends: a sign of catching up on sleep.', { d: hm(Math.round(weekend - weekdays)) }) : t('You sleep {d} less on weekends.', { d: hm(Math.round(weekdays - weekend)) })}</Note>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ habits

export function HabitsDetail({ days, today }: { days: string[]; today: string }) {
  const { data: habits = [] } = useTable('habits');
  const { data: logs = [] } = useTable('habit_logs');
  const active = habits.filter((h) => !h.archived);
  if (!active.length)
    return (
      <Card title={t('Habits')} icon={Flame} accent="var(--color-habit)">
        <Empty text={t('No habits yet.')} />
      </Card>
    );
  const rows = active
    .map((h) => {
      const mine = logs.filter((l) => l.habit_id === h.id);
      const done = new Set(mine.map((l) => l.date));
      const due = days.filter((d) => habitDueOn(h, d) && d >= String(h.created_at ?? '').slice(0, 10));
      const hit = due.filter((d) => done.has(d)).length;
      let cur = 0;
      for (let d = done.has(today) ? today : addDays(today, -1); done.has(d) || !habitDueOn(h, d); d = addDays(d, -1)) {
        if (done.has(d)) cur++;
        if (cur > 400 || d < '2020') break;
      }
      let best = 0;
      let run = 0;
      for (const d of [...done].sort()) {
        run = done.has(addDays(d, -1)) ? run + 1 : 1;
        best = Math.max(best, run);
      }
      const when = usual(mine.filter((l) => days.includes(l.date)).map((l) => minOfDay(stampOf(l))));
      return { h, due: due.length, hit, rate: pct(hit, due.length), cur, best, when };
    })
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
  const due = rows.reduce((a, r) => a + r.due, 0);
  const hit = rows.reduce((a, r) => a + r.hit, 0);
  const top = rows.find((r) => r.due >= 3);
  const low = [...rows].reverse().find((r) => r.due >= 3);
  return (
    <Card title={t('Habits')} icon={Flame} accent="var(--color-habit)" action={<span className="tabular text-xs font-semibold text-habit">{pct(hit, due) ?? '—'}%</span>}>
      <div className="divide-y divide-white/[0.05]">
        {rows.map((r) => (
          <Meter
            key={r.h.id}
            label={`${r.h.emoji} ${r.h.name}`}
            value={r.rate}
            color="var(--color-habit)"
            note={
              <>
                {r.hit}/{r.due}
                {r.cur > 0 && ` · 🔥${r.cur}`}
                {r.best > r.cur && ` · ${t('best {n}', { n: r.best })}`}
                {r.when !== null && ` · ~${clockOf(r.when)}`}
              </>
            }
          />
        ))}
      </div>
      {top && low && top !== low && (
        <Note>
          {t('Strongest: {a} ({p}%). Needs attention: {b} ({q}%).', { a: top.h.name, p: top.rate ?? 0, b: low.h.name, q: low.rate ?? 0 })}
        </Note>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ prayers

export function PrayersDetail({ days }: { days: string[] }) {
  const { data: rows = [] } = useTable('islam_days');
  const { data: periods = [] } = useTable('period_days');
  const excused = new Set(periods.map((p) => p.date));
  const set = new Set(days);
  const counted = days.filter((d) => !excused.has(d));
  const byDate = new Map(rows.filter((r) => set.has(r.date)).map((r) => [r.date, r]));
  if (!byDate.size)
    return (
      <Card title={t('Prayers & azkar')} icon={Moon} accent="var(--color-islam)">
        <Empty text={t('Nothing ticked in this period yet.')} />
      </Card>
    );
  const of = (f: (r: NonNullable<ReturnType<typeof byDate.get>>) => boolean) => counted.filter((d) => byDate.get(d) && f(byDate.get(d)!)).length;
  const all5 = of((r) => PRAYERS.every((p) => r.prayers?.[p.key]));
  const pages = [...byDate.values()].reduce((a, r) => a + (r.pages || 0), 0);
  const tasbih = [...byDate.values()].reduce((a, r) => a + (r.tasbih || 0), 0);
  const morning = of((r) => Boolean(r.azkar?.morning));
  const evening = of((r) => Boolean(r.azkar?.evening));
  const sleep = of((r) => Boolean(r.azkar?.sleep));
  const qiyam = of((r) => Boolean(r.qiyam));
  const witr = of((r) => Boolean(r.witr));
  const duha = of((r) => Boolean(r.duha));
  const n = counted.length;
  const missed = PRAYERS.map((p) => ({ p, rate: pct(of((r) => Boolean(r.prayers?.[p.key])), n) ?? 0 })).sort((a, b) => a.rate - b.rate)[0];
  return (
    <Card title={t('Prayers & azkar')} icon={Moon} accent="var(--color-islam)" action={<span className="tabular text-[11px] text-ink-3">{t('all 5 on {n} of {m} days', { n: all5, m: n })}</span>}>
      <div className="divide-y divide-white/[0.05]">
        {PRAYERS.map((p) => {
          const hit = of((r) => Boolean(r.prayers?.[p.key]));
          const when = usual(counted.map((d) => (byDate.get(d)?.prayers?.[p.key] ? minOfDay(stampOf(byDate.get(d), `prayers.${p.key}`)) : null)));
          const sunnah = p.sunnah ? of((r) => Boolean(r.sunnah?.[p.key])) : null;
          const azkar = of((r) => Boolean(r.afterAzkar?.[p.key]));
          return (
            <Meter
              key={p.key}
              label={t(p.label)}
              value={pct(hit, n)}
              color="var(--color-islam)"
              note={
                <>
                  {when !== null && `${t('usually {time}', { time: clockOf(when) })} · `}
                  {sunnah !== null && `${t('sunnah {p}%', { p: pct(sunnah, n) ?? 0 })} · `}
                  {t('azkar {p}%', { p: pct(azkar, n) ?? 0 })}
                </>
              }
            />
          );
        })}
      </div>
      <div className="mt-2">
        <Grid>
          <Stat label={t('Morning azkar')} value={`${pct(morning, n) ?? 0}%`} sub={usual(counted.map((d) => minOfDay(stampOf(byDate.get(d), 'azkar.morning')))) !== null ? t('usually {time}', { time: clockOf(usual(counted.map((d) => minOfDay(stampOf(byDate.get(d), 'azkar.morning'))))) }) : `${morning}/${n}`} />
          <Stat label={t('Evening azkar')} value={`${pct(evening, n) ?? 0}%`} sub={usual(counted.map((d) => minOfDay(stampOf(byDate.get(d), 'azkar.evening')))) !== null ? t('usually {time}', { time: clockOf(usual(counted.map((d) => minOfDay(stampOf(byDate.get(d), 'azkar.evening'))))) }) : `${evening}/${n}`} />
          <Stat label={t('Before sleep')} value={`${pct(sleep, n) ?? 0}%`} sub={`${sleep}/${n}`} />
          <Stat label={t('Duha')} value={`${duha}`} sub={t('days')} />
          <Stat label={t('Qiyam · Witr')} value={`${qiyam} · ${witr}`} sub={t('days')} />
          <Stat label={t('Quran pages')} value={pages.toLocaleString()} sub={tasbih ? t('tasbih {n}', { n: tasbih.toLocaleString() }) : undefined} />
        </Grid>
      </div>
      {days.length - n > 0 && <Note>🌸 {t('{n} day(s) excused (period) are left out of these numbers.', { n: days.length - n })}</Note>}
      {missed && missed.rate < 80 && n >= 3 && <Note>🕌 {t('{prayer} is the one missed most ({p}% prayed).', { prayer: t(missed.p.label), p: missed.rate })}</Note>}
    </Card>
  );
}

// ------------------------------------------------------------------ mood

export function MoodDetail({ days }: { days: string[] }) {
  const { data: rows = [] } = useTable('checkins');
  const set = new Set(days);
  const list = rows.filter((r) => set.has(r.date) && (r.mood || r.energy || r.stress));
  if (!list.length)
    return (
      <Card title={t('Mood & energy')} icon={Smile} accent="var(--color-mood)">
        <Empty text={t('No check-ins in this period yet.')} />
      </Card>
    );
  const a = (k: 'mood' | 'energy' | 'stress') => avg(list.filter((r) => r[k]).map((r) => r[k]));
  const byDay = new Map<number, number[]>();
  for (const r of list.filter((x) => x.mood)) {
    const wd = parseISODate(r.date).getDay();
    byDay.set(wd, [...(byDay.get(wd) ?? []), r.mood]);
  }
  const ranked = [...byDay.entries()].filter(([, xs]) => xs.length >= 1).map(([wd, xs]) => ({ wd, m: avg(xs)! })).sort((x, y) => y.m - x.m);
  const name = (wd: number) => weekday(addDays('2024-01-07', wd)); // 2024-01-07 is a Sunday
  const when = usual(list.map((r) => minOfDay(stampOf(r))));
  const best = [...list].filter((r) => r.mood).sort((x, y) => y.mood - x.mood)[0];
  return (
    <Card title={t('Mood & energy')} icon={Smile} accent="var(--color-mood)" action={<span className="tabular text-[11px] text-ink-3">{t('{n} check-ins', { n: list.length })}</span>}>
      <Grid>
        <Stat label={t('Mood')} value={a('mood') !== null ? `${round1(a('mood')!)}/5` : '—'} />
        <Stat label={t('Energy')} value={a('energy') !== null ? `${round1(a('energy')!)}/5` : '—'} />
        <Stat label={t('Stress')} value={a('stress') !== null ? `${round1(a('stress')!)}/5` : '—'} tone={a('stress') !== null && a('stress')! >= 3.5 ? 'bad' : undefined} />
        {ranked.length >= 2 && <Stat label={t('Best day')} value={name(ranked[0].wd)} sub={`${round1(ranked[0].m)}/5`} />}
        {ranked.length >= 2 && <Stat label={t('Hardest day')} value={name(ranked[ranked.length - 1].wd)} sub={`${round1(ranked[ranked.length - 1].m)}/5`} />}
        {when !== null && <Stat label={t('Usual check-in')} value={clockOf(when)} />}
      </Grid>
      {best?.note && <Note>😊 {t('Best day note: “{note}”', { note: best.note })}</Note>}
    </Card>
  );
}

// ------------------------------------------------------------------ water & food

export function FuelDetail({ days }: { days: string[] }) {
  const { data: water = [] } = useTable('water_days');
  const { data: food = [] } = useTable('food_entries');
  const { data: profile } = useProfile();
  const set = new Set(days);
  const w = water.filter((x) => set.has(x.date) && x.ml > 0);
  const f = food.filter((x) => set.has(x.date));
  const target = profile?.water_target_ml ?? 3000;
  if (!w.length && !f.length)
    return (
      <Card title={t('Water & food')} icon={Droplets} accent="var(--color-water)">
        <Empty text={t('Nothing logged in this period yet.')} />
      </Card>
    );
  const first = usual(w.map((x) => minOfDay(stampLog(x, 'ml').find(([, d]) => d > 0)?.[0])));
  const last = usual(w.map((x) => minOfDay(stampLog(x, 'ml').filter(([, d]) => d > 0).pop()?.[0])));
  const foodDays = [...new Set(f.map((x) => x.date))];
  const kcal = avg(foodDays.map((d) => f.filter((x) => x.date === d).reduce((a, x) => a + (x.kcal || 0), 0)));
  const protein = avg(foodDays.map((d) => f.filter((x) => x.date === d).reduce((a, x) => a + (x.protein_g || 0), 0)));
  const meals = [...f].map((x) => minOfDay(x.created_at)).filter((x): x is number => x !== null);
  const top = Object.entries(f.reduce<Record<string, number>>((m, x) => ({ ...m, [x.name]: (m[x.name] ?? 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  return (
    <Card title={t('Water & food')} icon={Utensils} accent="var(--color-water)">
      <Grid>
        {w.length > 0 && <Stat label={t('Water per day')} value={`${round1(avg(w.map((x) => x.ml))! / 1000)} L`} sub={t('goal {l} L', { l: round1(target / 1000) })} />}
        {w.length > 0 && <Stat label={t('Days at goal')} value={`${w.filter((x) => x.ml >= target).length}/${days.length}`} />}
        {first !== null && <Stat label={t('First glass')} value={clockOf(first)} sub={last !== null ? t('last ~{time}', { time: clockOf(last) }) : undefined} />}
        {kcal !== null && <Stat label={t('Calories / day')} value={Math.round(kcal).toLocaleString()} sub={profile?.kcal_target ? t('target {n}', { n: profile.kcal_target.toLocaleString() }) : undefined} />}
        {protein !== null && <Stat label={t('Protein / day')} value={`${Math.round(protein)} g`} sub={profile?.protein_target_g ? t('target {n} g', { n: profile.protein_target_g }) : undefined} />}
        {meals.length > 0 && <Stat label={t('Meals logged')} value={f.length} sub={t('first ~{a} · last ~{b}', { a: clockOf(Math.min(...meals)), b: clockOf(Math.max(...meals)) })} />}
      </Grid>
      {top.length > 0 && <Note>🍽️ {t('Most logged: {list}', { list: top.map(([n, c]) => `${n} ×${c}`).join(', ') })}</Note>}
    </Card>
  );
}

// ------------------------------------------------------------------ training

export function TrainingDetail({ days }: { days: string[] }) {
  const { data: sessions = [] } = useTable('workout_sessions');
  const { data: cardio = [] } = useTable('cardio_logs');
  const { data: weights = [] } = useTable('bodyweight_logs');
  const set = new Set(days);
  const s = sessions.filter((x) => set.has(x.date) && x.ended_at);
  const c = cardio.filter((x) => set.has(x.date));
  const wts = weights.filter((x) => set.has(x.date)).sort((a, b) => a.date.localeCompare(b.date));
  if (!s.length && !c.length && !wts.length)
    return (
      <Card title={t('Training & body')} icon={Dumbbell} accent="var(--color-lift)">
        <Empty text={t('No workouts, cardio or weigh-ins in this period yet.')} />
      </Card>
    );
  const minutes = s.reduce((a, x) => a + (x.duration_seconds ?? 0), 0) / 60;
  const cardioMin = c.reduce((a, x) => a + x.duration_seconds, 0) / 60;
  const km = c.reduce((a, x) => a + (x.distance_km ?? 0), 0);
  const types = Object.entries(s.reduce<Record<string, number>>((m, x) => ({ ...m, [x.day_type]: (m[x.day_type] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const start = usual(s.map((x) => minOfDay(x.started_at)));
  const change = wts.length >= 2 ? round1(wts[wts.length - 1].weight_kg - wts[0].weight_kg) : null;
  return (
    <Card title={t('Training & body')} icon={Dumbbell} accent="var(--color-lift)">
      <Grid>
        <Stat label={t('Workouts')} value={s.length} sub={t('{n} per week', { n: round1((s.length / days.length) * 7) })} />
        {s.length > 0 && <Stat label={t('Time lifting')} value={hm(Math.round(minutes))} sub={t('~{m} min each', { m: Math.round(minutes / s.length) })} />}
        {start !== null && <Stat label={t('Usual start')} value={clockOf(start)} />}
        {c.length > 0 && <Stat label={t('Cardio')} value={hm(Math.round(cardioMin))} sub={`${c.length}×${km ? ` · ${round1(km)} km` : ''}`} />}
        {wts.length > 0 && <Stat label={t('Weight')} value={`${round1(wts[wts.length - 1].weight_kg)} kg`} sub={change !== null ? `${change > 0 ? '+' : ''}${change} kg` : undefined} />}
        {wts.length > 0 && <Stat label={t('Weigh-ins')} value={wts.length} />}
      </Grid>
      {types.length > 0 && <Note>🏋️ {types.map(([k, n]) => `${dayLabel(k)} ×${n}`).join(' · ')}</Note>}
    </Card>
  );
}

// ------------------------------------------------------------------ money

export function MoneyDetail({ days }: { days: string[] }) {
  const { data: expenses = [] } = useTable('expenses');
  const home = useHomeSettings();
  const set = new Set(days);
  const list = expenses.filter((e) => set.has(e.date));
  if (!list.length)
    return (
      <Card title={t('Money')} icon={Wallet} accent="var(--color-money)">
        <Empty text={t('No spending in this period.')} />
      </Card>
    );
  const total = list.reduce((a, e) => a + e.amount, 0);
  const cats = Object.entries(list.reduce<Record<string, number>>((m, e) => ({ ...m, [categoryOf(e.category)]: (m[categoryOf(e.category)] ?? 0) + e.amount }), {})).sort((a, b) => b[1] - a[1]);
  const biggest = [...list].sort((a, b) => b.amount - a.amount)[0];
  const byDay = new Map<string, number>();
  for (const e of list) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.amount);
  const topDay = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0];
  const fmt = (v: number) => money(Math.round(v), home.currency);
  return (
    <Card title={t('Money')} icon={Wallet} accent="var(--color-money)" action={<span className="tabular text-xs font-semibold">{fmt(total)}</span>}>
      <Grid>
        <Stat label={t('Per day')} value={fmt(total / days.length)} />
        <Stat label={t('Biggest')} value={fmt(biggest.amount)} sub={biggest.note || t(categoryOf(biggest.category))} />
        <Stat label={t('Biggest day')} value={fmt(topDay[1])} sub={parseISODate(topDay[0]).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })} />
      </Grid>
      <div className="mt-2 divide-y divide-white/[0.05]">
        {cats.slice(0, 6).map(([c, v]) => (
          <Meter key={c} label={t(c)} value={pct(v, total)} note={fmt(v)} color="var(--color-money)" />
        ))}
      </div>
    </Card>
  );
}

