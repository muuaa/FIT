/**
 * The app's own date picker: a bottom sheet with a month calendar, instead of the phone's
 * built-in picker. Values are "YYYY-MM-DD". Weeks start on Saturday, like the rest of the app.
 */
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { addDays, addMonths, calendarToday, monthLabel, parseISODate, weekdayNarrow } from '@/lib/date';
import { t } from '@/lib/i18n';
import { Button, IconButton } from './Button';
import { Sheet } from './Sheet';

const WEEK_START = 6; // Saturday

/** "2026-12-07" → "Mon, Dec 7" (with the year when it isn't this year). */
export function formatDate(v: string): string {
  if (!v) return '';
  const d = parseISODate(v);
  const sameYear = v.slice(0, 4) === calendarToday().slice(0, 4);
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function DateSheet({
  open,
  value,
  title,
  accent = 'var(--color-accent)',
  onClose,
  onSet,
  onClear,
  min,
  max,
}: {
  open: boolean;
  value: string;
  title: string;
  accent?: string;
  onClose: () => void;
  onSet: (v: string) => void;
  onClear?: () => void;
  min?: string;
  max?: string;
}) {
  const today = calendarToday();
  const [month, setMonth] = useState((value || today).slice(0, 7));
  useEffect(() => {
    if (open) setMonth((value || today).slice(0, 7));
  }, [open, value, today]);
  const first = `${month}-01`;
  const lead = (parseISODate(first).getDay() - WEEK_START + 7) % 7;
  const start = addDays(first, -lead);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const rows = days[35].slice(0, 7) === month ? 6 : 5;
  const pick = (d: string) => {
    onSet(d);
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex gap-2">
          {onClear && (
            <Button
              variant="ghost"
              onClick={() => {
                onClear();
                onClose();
              }}
            >
              {t('Clear')}
            </Button>
          )}
          <Button variant="secondary" className="flex-1" onClick={() => pick(today)} disabled={Boolean(min && today < min)}>
            {t('Today')}
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => pick(addDays(today, 1))} disabled={Boolean(max && addDays(today, 1) > max)}>
            {t('Tomorrow')}
          </Button>
        </div>
      }
    >
      <div className="mb-2 flex items-center gap-1">
        <IconButton label={t('Previous month')} onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft size={20} className="rtl:-scale-x-100" />
        </IconButton>
        <button type="button" className="flex-1 text-center text-base font-semibold" onClick={() => setMonth(today.slice(0, 7))}>
          {monthLabel(month)}
        </button>
        <IconButton label={t('Next month')} onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight size={20} className="rtl:-scale-x-100" />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="pb-1 text-[11px] font-semibold text-ink-3">
            {weekdayNarrow((WEEK_START + i) % 7)}
          </span>
        ))}
        {days.slice(0, rows * 7).map((d) => {
          const inMonth = d.slice(0, 7) === month;
          const sel = d === value;
          const off = Boolean((min && d < min) || (max && d > max));
          return (
            <button
              key={d}
              type="button"
              disabled={off}
              aria-label={parseISODate(d).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              aria-pressed={sel}
              onClick={() => pick(d)}
              className={cn(
                'tabular relative mx-auto grid size-11 place-items-center rounded-full text-[15px] transition-colors disabled:opacity-25',
                sel ? 'font-semibold text-bg' : inMonth ? 'text-ink' : 'text-ink-3/50',
                !sel && 'active:bg-white/[0.08]',
              )}
              style={sel ? { background: accent } : undefined}
            >
              {Number(d.slice(8))}
              {d === today && !sel && <span className="absolute bottom-1.5 size-1 rounded-full" style={{ background: accent }} />}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

/** A form field (label above, like Field) that opens the calendar. */
export function DateField({
  label,
  value,
  onChange,
  accent,
  className,
  onClear,
  placeholder,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  accent?: string;
  className?: string;
  onClear?: () => void;
  placeholder?: string;
  min?: string;
  max?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={cn('block', className)}>
      <span id={id} className="mb-1.5 block text-xs font-medium text-ink-3">
        {label}
      </span>
      <button
        type="button"
        aria-labelledby={id}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="press flex h-12 w-full items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.04] px-3.5 text-start"
      >
        <span className={cn('min-w-0 flex-1 truncate', value ? 'text-ink' : 'text-ink-3')}>{value ? formatDate(value) : (placeholder ?? '—')}</span>
        <CalendarDays size={16} className="shrink-0 text-ink-3" />
      </button>
      <DateSheet open={open} value={value} title={label} accent={accent} min={min} max={max} onClose={() => setOpen(false)} onSet={onChange} onClear={onClear} />
    </div>
  );
}

/** A compact pill that opens the calendar. */
export function DateButton({
  label,
  value,
  onChange,
  accent,
  className,
  children,
  onClear,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  accent?: string;
  className?: string;
  children?: ReactNode;
  onClear?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={label} aria-haspopup="dialog" onClick={() => setOpen(true)} className={cn('press flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold', className)}>
        {children ?? (
          <>
            <CalendarDays size={14} />
            {value ? formatDate(value) : label}
          </>
        )}
      </button>
      <DateSheet open={open} value={value} title={label} accent={accent} onClose={() => setOpen(false)} onSet={onChange} onClear={onClear} />
    </>
  );
}
