import { BedDouble, Moon, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { HealthLink, SleepSyncLine } from './HealthLink';
import { PageHeader } from '@/components/layout/AppShell';
import { Bars } from '@/components/ui/Bars';
import { formatTime, TimeField } from '@/components/ui/TimePicker';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Rating } from '@/components/ui/Rating';
import { Sheet } from '@/components/ui/Sheet';
import { Empty, Stat } from '@/components/ui/States';
import { useProfile } from '@/hooks/useProfile';
import { useTable, useTableActions } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { addDays, weekdayNarrow, parseISODate } from '@/lib/date';
import { t } from '@/lib/i18n';
import { fromHealth, HEALTH_NOTE } from '@/lib/health';
import { hm, sleepMinutes, sleptMin } from '@/lib/life';
import { MOONS, NightCard, nightRange, nightTitle } from './night';
import type { SleepLog } from '@/types/db';
import { toast } from '@/stores/toastStore';
import { OtherSleep } from '@/features/us/OtherPerson';

const ACCENT = 'var(--color-sleep)';

export function SleepSheet({ open, onClose, date }: { open: boolean; onClose: () => void; date: string }) {
  const today = useToday();
  const { data: logs = [] } = useTable('sleep_logs');
  const actions = useTableActions('sleep_logs');
  const existing = logs.find((l) => l.date === date);
  const last = [...logs].sort((a, b) => b.date.localeCompare(a.date))[0];
  const [bed, setBed] = useState('23:00');
  const [wake, setWake] = useState('07:00');
  const [quality, setQuality] = useState<number | null>(null);
  const [nap, setNap] = useState('');
  const [note, setNote] = useState('');
  const [seeded, setSeeded] = useState<string | null>(null);
  const key = open ? date : null;
  if (key !== seeded) {
    setSeeded(key);
    if (open) {
      const src = existing ?? last;
      setBed(src?.bed ?? '23:00');
      setWake(src?.wake ?? '07:00');
      setQuality(existing?.quality ?? null);
      setNap(existing?.nap_min ? String(existing.nap_min) : '');
      setNote(existing?.note && existing.note !== HEALTH_NOTE ? existing.note : '');
    }
  }
  const mins = sleepMinutes(bed, wake);
  const save = () => {
    // Keep the watch's details (stages, heart rate) unless you changed the times yourself.
    const keep = existing && fromHealth(existing) && existing.bed === bed && existing.wake === wake ? existing : null;
    const base = keep ? { ...keep, source: 'health' as const } : {};
    actions.put({ ...base, date, bed, wake, quality: quality ?? 0, nap_min: Math.max(0, Math.round(Number(nap) || 0)), note: note.trim() === HEALTH_NOTE ? '' : note.trim() });
    toast.success(t('Sleep saved · {h}', { h: hm(mins) }));
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={nightTitle(date, today)}
      footer={
        <Button variant="primary" accent={ACCENT} size="lg" block onClick={save} disabled={!bed || !wake}>
          <Moon size={18} /> {t('Save · {h}', { h: hm(mins) })}
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <TimeField label={t('Went to bed')} value={bed} accent={ACCENT} onChange={setBed} />
          <TimeField label={t('Woke up')} value={wake} accent={ACCENT} onChange={setWake} />
        </div>
        <Rating label={t('How did you sleep?')} value={quality} onChange={setQuality} symbols={MOONS} accent={ACCENT} />
        <Field label={t('Nap')} inputMode="numeric" value={nap} onChange={(e) => setNap(e.target.value.replace(/\D/g, ''))} suffix={t('min')} placeholder="0" />
        <Field label={t('Note')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Optional, e.g. woke up at 3am')} />
      </div>
    </Sheet>
  );
}

export function SleepToday() {
  const today = useToday();
  const { data: logs = [] } = useTable('sleep_logs');
  const { data: profile } = useProfile();
  const [open, setOpen] = useState(false);
  const last = logs.find((l) => l.date === today);
  const target = (profile?.sleep_target_h ?? 8) * 60;
  return (
    <>
      {last ? (
        <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 text-start">
          <div className="min-w-0 flex-1">
            <div className="tabular text-2xl font-bold">{hm(sleptMin(last))}</div>
            <div className="tabular text-xs text-ink-3">
              {formatTime(last.bed)} → {formatTime(last.wake)}
              {last.nap_min ? ` · ${t('nap {n} min', { n: last.nap_min })}` : ''}
            </div>
          </div>
          {last.quality > 0 && <span className="text-3xl">{MOONS[last.quality - 1]}</span>}
          <span className={`tabular text-xs font-semibold ${sleptMin(last) >= target ? 'text-fuel' : 'text-ink-3'}`}>
            {Math.round((sleptMin(last) / target) * 100)}%
          </span>
        </button>
      ) : (
        <Button block variant="secondary" onClick={() => setOpen(true)}>
          <BedDouble size={16} /> {t('How did you sleep last night?')}
        </Button>
      )}
      <SleepSheet open={open} onClose={() => setOpen(false)} date={today} />
    </>
  );
}

export function SleepPage() {
  const today = useToday();
  const { data: logs = [] } = useTable('sleep_logs');
  const { data: profile } = useProfile();
  const actions = useTableActions('sleep_logs');
  const [edit, setEdit] = useState<string | null>(null);
  const [night, setNight] = useState(today);
  const byDate = useMemo(() => new Map(logs.map((l) => [l.date, l])), [logs]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weekMins = week.map((d) => (byDate.get(d) ? sleptMin(byDate.get(d)!) : null));
  const logged = weekMins.filter((m): m is number => m !== null);
  const avg = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : null;
  const target = (profile?.sleep_target_h ?? 8) * 60;
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date));
  const qualities = week.map((d) => byDate.get(d)?.quality ?? 0).filter(Boolean);

  return (
    <>
      <PageHeader title={t('Sleep')} back="/health" />
      <div className="space-y-3">
        <HealthLink hasRecent={logs.some((l) => l.date >= addDays(today, -3))} />
        {logs.some((l) => l.date >= addDays(today, -3)) && <SleepSyncLine logs={logs} today={today} />}
        <NightCard date={night > today ? today : night} today={today} logs={logs} target={target} onDate={setNight} onEdit={() => setEdit(night > today ? today : night)} />
        <OtherSleep date={night > today ? today : night} />
        <Card title={t('This week')} icon={BedDouble} accent={ACCENT}>
          <div className="mb-3 grid grid-cols-3 gap-2">
            <Stat label={t('Average')} value={avg !== null ? hm(avg) : '—'} />
            <Stat label={t('Goal')} value={hm(target)} />
            <Stat label={t('Quality')} value={qualities.length ? MOONS[Math.round(qualities.reduce((a, b) => a + b, 0) / qualities.length) - 1] : '—'} />
          </div>
          <Bars
            label={t('Hours slept, last 7 nights (by the evening each began)')}
            color={ACCENT}
            goal={target / 60}
            data={week.map((d, i) => ({
              label: weekdayNarrow(parseISODate(addDays(d, -1)).getDay()), // the evening the night began
              value: weekMins[i] !== null ? Math.round((weekMins[i]! / 60) * 10) / 10 : null,
              highlight: d === today,
            }))}
            format={(v) => `${v}`}
          />
          <p className="mt-1 text-center text-[11px] text-ink-3">{t('Hours per night · dashed line is your goal')}</p>
        </Card>
        <Card title={t('History')} icon={Moon} accent={ACCENT}>
          {sorted.length === 0 ? (
            <Empty icon={Moon} title={t('No nights logged yet')} />
          ) : (
            <ul className="divide-y divide-line/60">
              {sorted.slice(0, 30).map((l: SleepLog) => (
                <li key={l.date} className="flex items-center gap-2 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNight(l.date);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-start">
                    <span className="w-6 text-lg">{l.quality ? MOONS[l.quality - 1] : '·'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {nightTitle(l.date, today)} <span className="text-xs font-normal text-ink-3">· {nightRange(l.date)}</span>
                      </span>
                      <span className="tabular block truncate text-xs text-ink-3">
                        {formatTime(l.bed)} → {formatTime(l.wake)}
                        {fromHealth(l) ? ` · ${l.app || t('watch')}` : ''}
                        {l.note && l.note !== HEALTH_NOTE ? ` · ${l.note}` : ''}
                      </span>
                    </span>
                    <span className="tabular text-sm font-semibold">{hm(sleptMin(l))}</span>
                  </button>
                  <IconButton label={t('Delete')} onClick={() => actions.remove(l.date, t('Night deleted'))} className="size-9">
                    <Trash2 size={14} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
          <Button data-write block variant="ghost" className="mt-2" onClick={() => setEdit(addDays(today, -1))}>
            {t('Log an earlier night')}
          </Button>
        </Card>
      </div>
      <SleepSheet open={edit !== null} date={edit ?? today} onClose={() => setEdit(null)} />
    </>
  );
}

export function useSleepSummary(): string {
  const today = useToday();
  const { data: logs = [] } = useTable('sleep_logs');
  const l = logs.find((x) => x.date === today);
  return l ? hm(sleptMin(l)) : t('Log');
}
