import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Square-ish module tile with an icon, a name and a live value. */
export function Tile({ to, icon: Icon, label, value, accent }: { to: string; icon: LucideIcon; label: string; value: string; accent: string }) {
  return (
    <Link to={to} className="glass press animate-page flex flex-col gap-3 rounded-[22px] p-3.5">
      <span
        className="grid size-10 place-items-center rounded-[14px]"
        style={{ background: `color-mix(in oklab, ${accent} 16%, transparent)`, color: accent }}
      >
        <Icon size={19} strokeWidth={2.2} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[12.5px] font-semibold text-ink-2">{label}</span>
        <span className="tabular mt-0.5 block truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">{value}</span>
      </span>
    </Link>
  );
}
