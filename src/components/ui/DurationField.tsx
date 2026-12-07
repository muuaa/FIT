import { useId } from 'react';
import { t } from '@/lib/i18n';
import { Wheel } from './TimePicker';

const range = (n: number) => Array.from({ length: n }, (_, i) => String(i));
const SECS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

/**
 * Minutes + seconds, picked on two scroll wheels (like a phone's timer) instead of typed.
 * Values stay strings so callers can keep "" for "not set".
 */
export function DurationField({
  label,
  minutes,
  seconds,
  onChange,
  hint,
  maxMinutes = 180,
  accent = 'var(--color-accent)',
}: {
  label: string;
  minutes: string;
  seconds: string;
  onChange: (minutes: string, seconds: string) => void;
  hint?: string;
  autoFocus?: boolean;
  maxMinutes?: number;
  accent?: string;
}) {
  const id = useId();
  const m = Math.min(maxMinutes, Number(minutes) || 0);
  const sec = Math.min(59, Number(seconds) || 0);
  return (
    <div role="group" aria-labelledby={`${id}-l`}>
      <span id={`${id}-l`} className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-3">
        {label}
      </span>
      <div className="relative flex items-center gap-1 rounded-3xl bg-white/[0.035] px-3" dir="ltr">
        <div className="pointer-events-none absolute inset-x-3 top-1/2 h-11 -translate-y-1/2 rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.06]" />
        <Wheel label={t('Minutes')} items={range(maxMinutes + 1)} index={m} onChange={(i) => onChange(String(i), String(sec).padStart(2, '0'))} />
        <span className="relative w-10 text-sm font-semibold" style={{ color: accent }}>
          {t('min')}
        </span>
        <Wheel label={t('Seconds')} items={SECS} index={sec} onChange={(i) => onChange(String(m), String(i).padStart(2, '0'))} />
        <span className="relative w-10 text-sm font-semibold" style={{ color: accent }}>
          {t('sec')}
        </span>
      </div>
      {hint && <span className="mt-1.5 block text-xs text-ink-3">{hint}</span>}
    </div>
  );
}

/** Total seconds from the two boxes, or null if empty / invalid (seconds must be 0–59). */
export function durationSeconds(minutes: string, seconds: string): number | null {
  if (!minutes && !seconds) return null;
  const m = minutes ? Number(minutes) : 0;
  const s = seconds ? Number(seconds) : 0;
  if (!Number.isFinite(m) || !Number.isFinite(s) || s > 59) return null;
  return m * 60 + s;
}
