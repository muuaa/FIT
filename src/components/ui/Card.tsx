import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface CardProps {
  title?: string;
  icon?: LucideIcon;
  /** CSS color (e.g. var(--color-fuel)) used for the icon chip. */
  accent?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Card({ title, icon: Icon, accent = 'var(--color-ink-2)', action, className, children }: CardProps) {
  return (
    <section className={cn('glass animate-page rounded-[26px] p-4', className)}>
      {(title || action) && (
        <header className="mb-3.5 flex min-h-9 items-center gap-3">
          {Icon && (
            <span
              className="grid size-9 shrink-0 place-items-center rounded-xl"
              style={{ background: `color-mix(in oklab, ${accent} 16%, transparent)`, color: accent }}
            >
              <Icon size={18} strokeWidth={2.2} />
            </span>
          )}
          {title && <h2 className="min-w-0 flex-1 truncate text-[16.5px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
