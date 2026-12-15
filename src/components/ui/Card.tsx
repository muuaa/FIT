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
    <section
      className={cn('animate-page rounded-[26px] border p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_18px_40px_-24px_rgb(0_0_0/0.8)]', className)}
      style={{
        // Each card carries its module's colour: a soft wash from the top corner and a tinted edge.
        background: `radial-gradient(120% 90% at 0% 0%, color-mix(in oklab, ${accent} 13%, transparent), transparent 60%), color-mix(in oklab, var(--color-surface) 92%, transparent)`,
        borderColor: `color-mix(in oklab, ${accent} 16%, rgb(255 255 255 / 0.05))`,
      }}
    >
      {(title || action) && (
        <header className="mb-3.5 flex min-h-9 items-center gap-3">
          {Icon && (
            <span
              className="grid size-9 shrink-0 place-items-center rounded-xl text-bg"
              style={{ background: `linear-gradient(145deg, color-mix(in oklab, ${accent} 80%, white), ${accent})`, boxShadow: `0 6px 16px -8px ${accent}` }}
            >
              <Icon size={18} strokeWidth={2.4} />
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
