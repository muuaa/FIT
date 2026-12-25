import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { cardLight, useLook } from '@/lib/look';

/**
 * The coloured card at the top of a tab (like the prayers card on Islam): a deep gradient in the
 * tab's colours with a soft glow in the corner, so each tab reads as its own place.
 */
export function Hero({ from, to, glow, className, children }: { from: string; to: string; glow: string; className?: string; children: ReactNode }) {
  const look = useLook();
  return (
    <section
      className={cn('animate-page relative overflow-hidden rounded-[28px] p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_18px_40px_-26px_rgb(0_0_0/0.7)]', className)}
      style={{ background: cardLight(from, to, look) }}
    >
      <span aria-hidden className="pointer-events-none absolute -end-12 -top-16 size-52 rounded-full" style={{ background: `radial-gradient(circle, ${glow}, transparent 70%)` }} />
      <div className="relative">{children}</div>
    </section>
  );
}

/** Concentric progress rings (outermost first), like an activity summary. */
export function Rings({ rings, size = 120 }: { rings: { value: number; max: number; color: string }[]; size?: number }) {
  const stroke = 11;
  const gap = 3;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90" aria-hidden>
      {rings.map((r, i) => {
        const radius = size / 2 - stroke / 2 - i * (stroke + gap);
        const c = 2 * Math.PI * radius;
        const pct = r.max > 0 ? Math.min(1, r.value / r.max) : 0;
        return (
          <g key={i}>
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={`color-mix(in oklab, ${r.color} 18%, transparent)`} strokeWidth={stroke} />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={r.color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - pct)}
              style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </g>
        );
      })}
    </svg>
  );
}
