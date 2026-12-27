import type { LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { gloss } from './gloss';

interface TileProps {
  to: string;
  icon: LucideIcon;
  label: string;
  value: string;
  accent: string;
  className?: string;
  style?: CSSProperties;
}

/** A box that opens a page (here and on Home): a dark pane with a hint of its colour, a glossy icon, a name and a live value. */
export function Tile({ to, icon: Icon, label, value, accent, className = 'h-[116px] animate-page', style }: TileProps) {
  return (
    <Link
      to={to}
      className={cn('box-tile press flex min-w-0 flex-col items-center justify-center rounded-[24px] border px-0.5 text-center', className)}
      style={{
        ['--tile' as string]: accent,
        background: `linear-gradient(160deg, color-mix(in oklab, ${accent} 17%, transparent), color-mix(in oklab, ${accent} 6%, transparent))`,
        borderColor: `color-mix(in oklab, ${accent} 20%, transparent)`,
        ...style,
      }}
    >
      <span className="mb-2 grid size-11 shrink-0 place-items-center rounded-[14px]" style={gloss(accent)}>
        <Icon size={22} strokeWidth={2.1} />
      </span>
      <span className="max-w-full truncate text-[clamp(12px,3.8vw,15px)] font-semibold leading-[1.25] tracking-[-0.02em] text-ink">{label}</span>
      <span className="tabular max-w-full truncate text-[clamp(12px,3.5vw,13px)] font-medium leading-[1.35] text-ink-2">{value}</span>
    </Link>
  );
}
