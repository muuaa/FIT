/** Settings: how the app looks for you. Every tap shows at once, on this page too. */
import { Check, Palette } from 'lucide-react';
import { lookScene } from '@/components/layout/ground';
import { Card } from '@/components/ui/Card';
import { useUpdateProfile } from '@/hooks/useProfile';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { LOOK_COLORS, useLook } from '@/lib/look';
import type { Look, LookColor, LookShade } from '@/types/db';

const SHADES: { value: LookShade; label: string }[] = [
  { value: 'dark', label: 'Darker' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'light', label: 'Lighter' },
];
const COLORS = ['sections', ...Object.keys(LOOK_COLORS)] as LookColor[];
const MIX = `conic-gradient(${[...Object.values(LOOK_COLORS), LOOK_COLORS.purple].map((c) => c.accent).join(', ')})`;

export function LookCard() {
  const look = useLook();
  const update = useUpdateProfile();
  const set = (patch: Look) => {
    tick();
    update.mutate({ look: { ...look, ...patch } });
  };
  return (
    <Card title={t('Appearance')} icon={Palette} accent="var(--color-accent)">
      <div role="radiogroup" aria-label={t('How dark')} className="grid grid-cols-3 gap-2.5">
        {SHADES.map(({ value, label }) => {
          const on = look.shade === value;
          const [top, ground] = lookScene('/life', { ...look, shade: value });
          return (
            <button key={value} type="button" role="radio" aria-checked={on} onClick={() => set({ shade: value })} className="press flex flex-col items-center gap-2">
              {/* A small page in this shade. */}
              <span
                aria-hidden
                className={cn('flex h-[104px] w-full flex-col gap-1.5 rounded-[18px] border p-2.5', on ? 'border-white ring-1 ring-white' : 'border-white/15')}
                style={{ background: `linear-gradient(180deg, ${top}, ${ground} 70%)` }}
              >
                <span className="mb-1 h-2 w-1/2 rounded-full bg-white/90" />
                <span className="h-6 rounded-lg bg-white/[0.12]" />
                <span className="grid flex-1 grid-cols-2 gap-1.5">
                  <span className="rounded-lg bg-white/[0.12]" />
                  <span className="rounded-lg bg-white/[0.12]" />
                </span>
              </span>
              <span className={cn('text-[14px]', on ? 'font-semibold text-ink' : 'font-medium text-ink-2')}>{t(label)}</span>
            </button>
          );
        })}
      </div>
      <div className="mb-2.5 mt-5 text-[14px] font-medium text-ink-2">
        {t('Colour')}: <span className="font-semibold text-ink">{look.color === 'sections' ? t('Each section its own') : t(LOOK_COLORS[look.color].label)}</span>
      </div>
      <div role="radiogroup" aria-label={t('Colour')} className="grid grid-cols-7">
        {COLORS.map((c) => {
          const on = look.color === c;
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={c === 'sections' ? t('Each section its own') : t(LOOK_COLORS[c].label)}
              onClick={() => set({ color: c })}
              className="press grid h-11 place-items-center"
            >
              <span
                className={cn('grid size-8 place-items-center rounded-full text-[#13141d]', on && 'ring-2 ring-white ring-offset-2 ring-offset-(--ground)')}
                style={{ background: c === 'sections' ? MIX : LOOK_COLORS[c].accent }}
              >
                {on && <Check size={17} strokeWidth={3.2} />}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
