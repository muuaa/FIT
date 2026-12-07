/**
 * The app's own dropdown: a button that opens a bottom sheet of options, instead of the phone's
 * built-in list (which in the Android app is an old-looking dialog).
 */
import { Check, ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/cn';
import { Sheet } from './Sheet';

export interface SelectOption<T> {
  value: T;
  label: string;
  hint?: string;
  group?: string;
}

export function Select<T extends string | number>({
  value,
  onChange,
  options,
  label,
  showLabel = false,
  accent = 'var(--color-accent)',
  className,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: SelectOption<T>[];
  /** Names the control (and titles the sheet). */
  label: string;
  /** Show the label above the button, like a form field. */
  showLabel?: boolean;
  accent?: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = options.find((o) => o.value === value);
  const groups: { name: string | undefined; items: SelectOption<T>[] }[] = [];
  for (const o of options) {
    const g = groups.find((x) => x.name === o.group);
    if (g) g.items.push(o);
    else groups.push({ name: o.group, items: [o] });
  }
  return (
    <div className={cn('min-w-0', className)}>
      {showLabel && (
        <span id={id} className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-3">
          {label}
        </span>
      )}
      <button
        type="button"
        aria-haspopup="dialog"
        {...(showLabel ? { 'aria-labelledby': id } : { 'aria-label': label })}
        onClick={() => setOpen(true)}
        className={cn(
          'press flex w-full items-center gap-2 border border-white/[0.07] bg-white/[0.04] text-start text-ink',
          size === 'sm' ? 'h-9 rounded-xl px-3 text-sm' : 'h-12 rounded-2xl px-3.5',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{current?.label ?? '—'}</span>
        <ChevronDown size={size === 'sm' ? 14 : 16} className="shrink-0 text-ink-3" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <div className="space-y-3 pb-2">
          {groups.map((g) => (
            <div key={g.name ?? ''}>
              {g.name && <div className="mb-1.5 px-1 text-xs font-medium uppercase tracking-wider text-ink-3">{g.name}</div>}
              <ul className="overflow-hidden rounded-2xl bg-white/[0.035]" role="listbox" aria-label={g.name ?? label}>
                {g.items.map((o) => {
                  const sel = o.value === value;
                  return (
                    <li key={String(o.value)} className="border-b border-white/[0.04] last:border-0">
                      <button
                        type="button"
                        role="option"
                        aria-selected={sel}
                        onClick={() => {
                          onChange(o.value);
                          setOpen(false);
                        }}
                        className="press flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-start"
                      >
                        <span className="min-w-0 flex-1">
                          <span className={cn('block', sel && 'font-semibold')} style={sel ? { color: accent } : undefined}>
                            {o.label}
                          </span>
                          {o.hint && <span className="block text-xs text-ink-3">{o.hint}</span>}
                        </span>
                        {sel && <Check size={18} style={{ color: accent }} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
