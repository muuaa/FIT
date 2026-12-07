/**
 * The app's own time picker: a bottom sheet with scroll wheels, instead of the phone's built-in
 * picker (which in the Android app is an old, out-of-place dialog). Values are "HH:MM" (24h).
 */
import { Clock } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { Button } from './Button';
import { Sheet } from './Sheet';

const ROW = 44;
const pad = (n: number) => String(n).padStart(2, '0');

/** Whether this phone shows times as 12-hour (with AM/PM). */
const uses12h = (() => {
  try {
    return Boolean(new Intl.DateTimeFormat([], { hour: 'numeric' }).resolvedOptions().hour12);
  } catch {
    return true;
  }
})();

const parse = (v: string | null | undefined): [number, number] => {
  const m = /^(\d{1,2}):(\d{2})/.exec(v ?? '');
  return m ? [Math.min(23, Number(m[1])), Math.min(59, Number(m[2]))] : [9, 0];
};

/** "22:30" → ["10:30", "PM"] (or ["22:30", ""] on a 24-hour phone), for compact layouts. */
export function timeParts(v: string): [string, string] {
  const [h, m] = parse(v);
  if (!uses12h) return [`${pad(h)}:${pad(m)}`, ''];
  return [`${h % 12 || 12}:${pad(m)}`, h < 12 ? t('AM') : t('PM')];
}

/** A time in a narrow column: the digits, with AM/PM small underneath. */
export function TimeStack({ value, className }: { value: string; className?: string }) {
  const [a, b] = timeParts(value);
  return (
    <span className={cn('tabular inline-flex flex-col items-start leading-none', className)}>
      <span>{a}</span>
      {b && <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide opacity-60">{b}</span>}
    </span>
  );
}

/** A Date as the phone shows times ("7:05 PM" or "19:05"). */
export const formatClockTime = (d: Date) => formatTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`);

/** "22:30" → "10:30 PM" (or "22:30" on a 24-hour phone). */
export function formatTime(v: string): string {
  const [h, m] = parse(v);
  if (!uses12h) return `${pad(h)}:${pad(m)}`;
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? t('AM') : t('PM')}`;
}

export function Wheel({ items, index, onChange, label }: { items: string[]; index: number; onChange: (i: number) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(0);
  const [shown, setShown] = useState(index);
  // Put the wheel on the current value when it opens or the value changes from outside.
  useEffect(() => {
    const el = ref.current;
    if (el && Math.round(el.scrollTop / ROW) !== index) el.scrollTop = index * ROW;
    setShown(index);
  }, [index]);
  const settle = () => {
    const el = ref.current;
    if (!el) return;
    const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW)));
    setShown(i);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => i !== index && onChange(i), 90);
  };
  const go = (i: number) => {
    const n = Math.max(0, Math.min(items.length - 1, i));
    ref.current?.scrollTo({ top: n * ROW, behavior: 'smooth' });
  };
  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      onScroll={settle}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') (e.preventDefault(), go(shown + 1));
        if (e.key === 'ArrowUp') (e.preventDefault(), go(shown - 1));
      }}
      className="no-scrollbar relative h-[220px] flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-white/20"
      style={{ maskImage: 'linear-gradient(to bottom, transparent, black 32%, black 68%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 32%, black 68%, transparent)' }}
    >
      <div style={{ height: ROW * 2 }} />
      {items.map((it, i) => (
        <button
          key={it}
          type="button"
          role="option"
          aria-selected={i === shown}
          tabIndex={-1}
          onClick={() => go(i)}
          className={cn(
            'tabular block w-full snap-center text-center transition-[color,transform,opacity] duration-150',
            i === shown ? 'scale-110 text-[26px] font-semibold text-ink' : 'text-[22px] text-ink-3 opacity-70',
          )}
          style={{ height: ROW }}
        >
          {it}
        </button>
      ))}
      <div style={{ height: ROW * 2 }} />
    </div>
  );
}

const HOURS12 = Array.from({ length: 12 }, (_, i) => String(i + 1));
const HOURS24 = Array.from({ length: 24 }, (_, i) => pad(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad(i));

/** The picker sheet on its own, for callers with their own trigger. */
export function TimeSheet({
  open,
  value,
  title,
  accent = 'var(--color-accent)',
  onClose,
  onSet,
  onClear,
}: {
  open: boolean;
  value: string;
  title: string;
  accent?: string;
  onClose: () => void;
  onSet: (v: string) => void;
  onClear?: () => void;
}) {
  const [h, setH] = useState(9);
  const [m, setM] = useState(0);
  useEffect(() => {
    if (!open) return;
    const [a, b] = parse(value);
    setH(a);
    setM(b);
  }, [open, value]);
  const pm = h >= 12;
  const v = `${pad(h)}:${pad(m)}`;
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
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button
            variant="primary"
            accent={accent}
            className="flex-1"
            onClick={() => {
              onSet(v);
              onClose();
            }}
          >
            {t('Done')}
          </Button>
        </div>
      }
    >
      <div className="tabular pb-3 pt-1 text-center text-5xl font-semibold tracking-tight" style={{ color: accent }} aria-live="polite">
        {formatTime(v)}
      </div>
      <div className="relative flex items-center gap-1 rounded-3xl bg-white/[0.035] px-2" dir="ltr">
        <div className={cn("pointer-events-none absolute start-2 top-1/2 h-11 -translate-y-1/2 rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.06]", uses12h ? "end-[4.5rem]" : "end-2")} />
        {uses12h ? (
          <Wheel label={t('Hour')} items={HOURS12} index={(h % 12 || 12) - 1} onChange={(i) => setH(((i + 1) % 12) + (pm ? 12 : 0))} />
        ) : (
          <Wheel label={t('Hour')} items={HOURS24} index={h} onChange={setH} />
        )}
        <span className="text-2xl font-semibold text-ink-3">:</span>
        <Wheel label={t('Minute')} items={MINUTES} index={m} onChange={setM} />
        {uses12h && (
          <div className="relative z-10 ms-1 flex flex-col gap-1.5 py-2 pe-1" role="radiogroup" aria-label={t('AM or PM')}>
            {[false, true].map((isPm) => (
              <button
                key={String(isPm)}
                type="button"
                role="radio"
                aria-checked={pm === isPm}
                onClick={() => setH((h % 12) + (isPm ? 12 : 0))}
                className={cn('h-11 w-14 rounded-xl text-sm font-semibold transition-colors', pm === isPm ? 'text-bg' : 'bg-white/[0.05] text-ink-3')}
                style={pm === isPm ? { background: accent } : undefined}
              >
                {isPm ? t('PM') : t('AM')}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {[0, 15, 30, 45].map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setM(q)}
            className={cn('tabular h-8 rounded-full px-3 text-xs font-semibold', m === q ? 'bg-white/[0.12] text-ink' : 'bg-white/[0.04] text-ink-3')}
          >
            :{pad(q)}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** A form field (label above, like Field) that opens the picker. */
export function TimeField({
  label,
  value,
  onChange,
  accent,
  className,
  onClear,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  accent?: string;
  className?: string;
  onClear?: () => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={cn('block', className)}>
      <span id={id} className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-3">
        {label}
      </span>
      <button
        type="button"
        aria-labelledby={id}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="press flex h-12 w-full items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.04] px-3.5 text-start"
      >
        <span className={cn('tabular min-w-0 flex-1 truncate', value ? 'text-ink' : 'text-ink-3')}>{value ? formatTime(value) : (placeholder ?? '—')}</span>
        <Clock size={16} className="shrink-0 text-ink-3" />
      </button>
      <TimeSheet open={open} value={value} title={label} accent={accent} onClose={() => setOpen(false)} onSet={onChange} onClear={onClear} />
    </div>
  );
}

/** A compact pill that opens the picker (for rows and settings). */
export function TimeButton({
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
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cn('press tabular flex items-center gap-1.5 text-sm font-semibold', className ?? 'h-9 rounded-xl bg-surface-3 px-3 text-ink')}
      >
        {children ?? (
          <>
            <Clock size={13} className="text-ink-3" />
            {formatTime(value)}
          </>
        )}
      </button>
      <TimeSheet open={open} value={value} title={label} accent={accent} onClose={() => setOpen(false)} onSet={onChange} onClear={onClear} />
    </>
  );
}
