/** The time something was ticked or done, e.g. "8:32 AM" (or "Tue 8:32 AM" when it was on another day). */
import { formatClockTime } from '@/components/ui/TimePicker';
import { cn } from '@/lib/cn';
import { locale } from '@/lib/i18n';
import { stampOf } from '@/lib/localDb';

export function whenText(iso: string | null | undefined, date?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const time = formatClockTime(d);
  if (!date || local === date) return time;
  return `${d.toLocaleDateString(locale(), { weekday: 'short' })} ${time}`;
}

/** Small time label; renders nothing when the time isn't known (older entries). */
export function When({ iso, row, path, date, className }: { iso?: string | null; row?: unknown; path?: string; date?: string; className?: string }) {
  const text = whenText(iso ?? (row ? stampOf(row, path) : null), date);
  if (!text) return null;
  return <span className={cn('tabular text-[11px] font-medium text-ink-3', className)}>{text}</span>;
}
