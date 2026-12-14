import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Square-ish module tile with an icon, a name and a live value. */
export function Tile({ to, icon: Icon, label, value, accent }: { to: string; icon: LucideIcon; label: string; value: string; accent: string }) {
  return (
    <Link
      to={to}
      className="press animate-page relative flex flex-col gap-3 overflow-hidden rounded-[22px] border p-3.5"
      style={{
        background: `linear-gradient(155deg, color-mix(in oklab, ${accent} 24%, var(--color-surface)) 0%, color-mix(in oklab, ${accent} 6%, var(--color-surface)) 70%)`,
        borderColor: `color-mix(in oklab, ${accent} 26%, transparent)`,
      }}
    >
      <span
        className="grid size-10 place-items-center rounded-[14px] text-bg"
        style={{ background: `linear-gradient(145deg, color-mix(in oklab, ${accent} 80%, white), ${accent})`, boxShadow: `0 8px 18px -8px ${accent}` }}
      >
        <Icon size={19} strokeWidth={2.2} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[12.5px] font-semibold text-ink/75">{label}</span>
        <span className="tabular mt-0.5 block truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">{value}</span>
      </span>
    </Link>
  );
}
