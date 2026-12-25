import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { gloss } from './gloss';

/** Glossy module box, like the ones on Home: an icon, a name and a live value. */
export function Tile({ to, icon: Icon, label, value, accent }: { to: string; icon: LucideIcon; label: string; value: string; accent: string }) {
  return (
    <Link
      to={to}
      className="press animate-page flex h-[112px] min-w-0 flex-col items-center justify-center rounded-[24px] px-0.5 text-center"
      style={gloss(accent, '0 12px 20px -13px')}
    >
      <Icon size={28} strokeWidth={2} className="mb-2 shrink-0" />
      <span className="max-w-full truncate text-[clamp(12px,3.8vw,15px)] font-bold leading-[1.25] tracking-[-0.02em]">{label}</span>
      <span className="tabular max-w-full truncate text-[clamp(12px,3.5vw,13px)] font-medium leading-[1.35] text-[#13141d]/80">{value}</span>
    </Link>
  );
}
