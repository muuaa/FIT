/** Home's bell: how many reminders are waiting, and the list to tick them off. */
import { Bell, Check, ChevronRight, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTabs } from '@/components/layout/BottomNav';
import { Sheet } from '@/components/ui/Sheet';
import { Spinner } from '@/components/ui/States';
import { formatTime } from '@/components/ui/TimePicker';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { usePartnerStore } from '@/lib/partner';
import { cloudEnabled } from '@/lib/supabase';
import { useTodayReminders, type TodayReminder } from './today';

/** Reminders are your own, so there's no bell on your partner's side. */
export function RemindersBell() {
  const viewing = usePartnerStore((s) => s.viewing);
  return viewing || !cloudEnabled ? null : <TheBell />;
}

function TheBell() {
  const { rows, loading, failed, none } = useTodayReminders();
  const tabs = useTabs().map((x) => x.to);
  const [params, setParams] = useSearchParams();
  const asked = params.has('reminders'); // opened from a reminder's notification
  const [open, setOpen] = useState(asked);
  useEffect(() => {
    if (!asked) return;
    setParams((p) => {
      p.delete('reminders');
      return p;
    }, { replace: true });
    setOpen(true);
  }, [asked, setParams]);
  const shown = rows.filter((r) => !r.tab || tabs.includes(r.tab));
  const due = shown.filter((r) => r.passed && !r.done);
  const later = shown.filter((r) => !r.passed && !r.done);
  const done = shown.filter((r) => r.done);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={due.length ? t('Reminders, {n} waiting', { n: due.length }) : t('Reminders')}
        className="press relative grid size-10 shrink-0 place-items-center rounded-full text-white"
      >
        <Bell size={21} />
        {due.length > 0 && (
          <span className="tabular absolute end-0 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-white px-1 text-[11px] font-bold leading-none text-[#1c1a33]">
            {due.length}
          </span>
        )}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('Today’s reminders')}
        footer={
          <Link to="/settings/reminders" className="press flex h-11 items-center justify-center gap-2 text-sm font-semibold text-ink-2">
            <Settings2 size={16} /> {none ? t('Set up reminders') : t('Choose your reminders')}
          </Link>
        }
      >
        {loading ? (
          <Spinner />
        ) : failed ? (
          <p className="py-4 text-sm text-ink-2">{t('Couldn’t load your reminders. Check your connection.')}</p>
        ) : !shown.length ? (
          <p className="py-4 text-sm text-ink-2">{none ? t('No reminders are on yet.') : t('No reminders today.')}</p>
        ) : (
          <div className="space-y-4">
            {!due.length && <p className="text-sm text-ink-2">{later.length ? t('Nothing is waiting right now.') : t('All done. Nice work!')}</p>}
            <Group title={t('Waiting')} rows={due} />
            <Group title={t('Later today')} rows={later} />
            <Group title={t('Done')} rows={done} />
          </div>
        )}
      </Sheet>
    </>
  );
}

function Group({ title, rows }: { title: string; rows: TodayReminder[] }) {
  if (!rows.length) return null;
  return (
    <section aria-label={title}>
      <h3 className="mb-1.5 text-[13px] font-semibold text-ink-2">{title}</h3>
      <ul className="space-y-2">
        {rows.map((r) => (
          <Row key={r.key} r={r} />
        ))}
      </ul>
    </section>
  );
}

function Row({ r }: { r: TodayReminder }) {
  return (
    <li className={cn('flex items-center rounded-2xl', r.done ? 'bg-white/[0.03]' : 'bg-white/[0.06]')}>
      <button
        type="button"
        role="checkbox"
        aria-checked={r.done}
        aria-label={`${r.title}, ${formatTime(r.time)}`}
        disabled={!r.toggle}
        onClick={() => {
          tick();
          r.toggle?.();
        }}
        className="press flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3.5 py-2 text-start"
      >
        <span className={cn('grid size-7 shrink-0 place-items-center rounded-full', r.done ? 'bg-life text-bg' : 'border-2 border-white/30')}>
          {r.done && <Check size={16} strokeWidth={3} className="animate-pop" />}
        </span>
        <span className="shrink-0 text-xl">{r.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-[16px] font-semibold', r.done && 'text-ink-2')}>{r.title}</span>
          <span className="tabular block truncate text-[13px] text-ink-2">
            {formatTime(r.time)}
            {r.sub && ` · ${r.sub}`}
          </span>
        </span>
      </button>
      {r.open && !r.done && (
        <Link to={r.open} aria-label={t('Open {name}', { name: r.title })} className="press grid size-12 shrink-0 place-items-center text-ink-2">
          <ChevronRight size={18} className="rtl:-scale-x-100" />
        </Link>
      )}
    </li>
  );
}
