/** Settings › Appearance: how the app looks for you. Every tap shows at once, on this page and in the small phones. */
import { Check, ChevronRight, Dumbbell, HeartHandshake, House, Leaf, Moon, Palette, Plus, RotateCcw, Sparkles, Wallet, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { colorSky, lookScene } from '@/components/layout/ground';
import { Pattern } from '@/components/layout/Pattern';
import { Card } from '@/components/ui/Card';
import { gloss } from '@/components/ui/gloss';
import { Segmented } from '@/components/ui/Segmented';
import { skyAt } from '@/features/today/sky';
import { ordinaryDay } from '@/features/today/SkyHero';
import { useUpdateProfile } from '@/hooks/useProfile';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { cardLight, DEFAULT_LOOK, LOOK_COLORS, READY_LOOKS, sameLook, useLook, useTryLook, type FullLook } from '@/lib/look';
import { useOwnData } from '@/lib/partner';
import { usePrivacy } from '@/lib/privacy';
import type { LookColor, LookPattern } from '@/types/db';

const COLORS = ['sections', ...Object.keys(LOOK_COLORS)] as LookColor[];
const MIX = `conic-gradient(${['purple', 'sky', 'green', 'gold', 'red', 'pink', 'purple'].map((c) => LOOK_COLORS[c as keyof typeof LOOK_COLORS].accent).join(', ')})`;
const PATTERNS: { value: LookPattern; label: string }[] = [
  { value: 'none', label: 'Plain' },
  { value: 'stars', label: 'Stars' },
  { value: 'mosaic', label: 'Mosaic' },
  { value: 'waves', label: 'Waves' },
];

let saving: number | undefined;

/** Try a look at once, and save it once you stop changing it. */
function useWear() {
  const { mutateAsync } = useUpdateProfile();
  return (look: FullLook) => {
    useTryLook.setState({ trying: look });
    window.clearTimeout(saving);
    saving = window.setTimeout(() => {
      // Not mutate's own onSettled: that is skipped once you've left the page.
      const done = () => useTryLook.getState().trying === look && useTryLook.setState({ trying: null });
      mutateAsync({ look }).then(done, done);
    }, 350);
  };
}

export function AppearanceLink() {
  const look = useLook();
  const ready = READY_LOOKS.find((r) => sameLook(r.look, look));
  return (
    <Link to="/settings/appearance" className="press glass flex items-center gap-3 rounded-[26px] p-4">
      <span className="grid size-9 place-items-center rounded-xl" style={gloss('var(--color-accent)')}>
        <Palette size={18} strokeWidth={2.4} />
      </span>
      <span className="flex-1 text-[17px] font-semibold tracking-[-0.01em]">{t('Appearance')}</span>
      <span className="text-sm text-ink-3">{ready ? t(ready.name) : t('Your own')}</span>
      <ChevronRight size={18} className="text-ink-3 rtl:-scale-x-100" />
    </Link>
  );
}

export function AppearancePage() {
  useOwnData();
  const hiding = usePrivacy((s) => s.hidden); // Quick hide: nothing about a partner
  const look = useLook();
  const wear = useWear();
  const set = (patch: Partial<FullLook>) => {
    tick();
    wear({ ...look, ...patch });
  };
  return (
    <>
      <PageHeader title={t('Appearance')} back="/settings" />
      <div className="mb-5 flex justify-center gap-4" aria-hidden>
        <MiniHome look={look} />
        <MiniUs look={look} />
      </div>
      <div className="space-y-3">
        <section aria-label={t('Ready looks')}>
          <h2 className="mb-2.5 px-1 text-[17px] font-semibold tracking-[-0.01em]">{t('Ready looks')}</h2>
          <div role="radiogroup" aria-label={t('Ready looks')} className="grid grid-cols-4 gap-x-2.5 gap-y-3">
            {READY_LOOKS.map(({ name, look: l }) => {
              const on = sameLook(l, look);
              return (
                <button
                  key={name}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    tick();
                    wear(l);
                  }}
                  className="press flex min-w-0 flex-col items-center gap-1.5"
                >
                  <Swatch look={l} on={on} />
                  <span className={cn('max-w-full truncate text-[13.5px]', on ? 'font-semibold text-ink' : 'font-medium text-ink-2')}>{t(name)}</span>
                </button>
              );
            })}
          </div>
        </section>

        <Card className="!mt-5">
          <Row title={t('Brightness')} value={look.shade < 35 ? t('Darker') : look.shade > 65 ? t('Lighter') : t('Balanced')}>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={look.shade}
              onChange={(e) => wear({ ...look, shade: Number(e.target.value) })}
              aria-label={t('Brightness')}
              className="look-range w-full"
              style={{
                background: `linear-gradient(90deg, ${[0, 50, 100].map((shade) => lookScene('/life', { ...look, shade })[0]).join(', ')})`,
              }}
            />
          </Row>
          <Row title={t('Colour')} value={look.color === 'sections' ? t('Each section its own') : t(LOOK_COLORS[look.color].label)}>
            <div role="radiogroup" aria-label={t('Colour')} className="grid grid-cols-6 gap-y-1.5">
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
                    className="press grid h-12 place-items-center"
                  >
                    <span
                      className={cn('grid size-9 place-items-center rounded-full text-[#13141d]', on && 'outline-2 outline-offset-[3px] outline-white')}
                      style={{ background: c === 'sections' ? MIX : LOOK_COLORS[c].accent }}
                    >
                      {on && <Check size={18} strokeWidth={3.2} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </Row>
          <Row title={t('Background')}>
            <div role="radiogroup" aria-label={t('Background')} className="grid grid-cols-4 gap-2.5">
              {PATTERNS.map(({ value, label }) => {
                const on = look.pattern === value;
                const [top, ground] = lookScene('/life', look);
                return (
                  <button key={value} type="button" role="radio" aria-checked={on} onClick={() => set({ pattern: value })} className="press flex flex-col items-center gap-1.5">
                    <span
                      className={cn('relative block h-16 w-full overflow-hidden rounded-[16px]', on ? 'outline-2 outline-white' : 'outline-1 outline-white/15')}
                      style={{ background: `linear-gradient(180deg, ${top}, ${ground} 140%)` }}
                    >
                      <Pattern of={value} small />
                    </span>
                    <span className={cn('text-[13.5px]', on ? 'font-semibold text-ink' : 'font-medium text-ink-2')}>{t(label)}</span>
                  </button>
                );
              })}
            </div>
          </Row>
          <Row title={t('Icons')}>
            <Segmented
              value={look.icons}
              onChange={(icons) => set({ icons })}
              options={[
                { value: 'glossy', label: t('Glossy') },
                { value: 'soft', label: t('Soft') },
                { value: 'line', label: t('Outline') },
              ]}
            />
          </Row>
          <Row title={t('Home’s sky')} last>
            <Segmented
              value={look.sky}
              onChange={(sky) => set({ sky })}
              options={[
                { value: 'hour', label: t('Follows the day') },
                { value: 'color', label: t('Your colour') },
              ]}
            />
          </Row>
        </Card>
        <p className="px-1 text-center text-[13.5px] text-ink-3">{hiding ? t('Only you see this look.') : t('Only you see this look. Your partner picks their own.')}</p>
        {!sameLook(look, DEFAULT_LOOK) && (
          <button
            type="button"
            onClick={() => {
              tick();
              wear(DEFAULT_LOOK);
            }}
            className="press mx-auto flex h-11 items-center gap-2 px-4 text-[15px] font-semibold text-ink-2"
          >
            <RotateCcw size={16} /> {t('Back to how the app comes')}
          </button>
        )}
      </div>
    </>
  );
}

function Row({ title, value, last, children }: { title: string; value?: string; last?: boolean; children: ReactNode }) {
  return (
    <div className={last ? '' : 'mb-4 border-b border-white/[0.08] pb-4'}>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <span className="text-[16px] font-semibold tracking-[-0.01em]">{title}</span>
        {value && <span className="truncate text-[14px] text-ink-2">{value}</span>}
      </div>
      {children}
    </div>
  );
}

/** A ready look, as a corner of a page wearing it. */
function Swatch({ look, on }: { look: FullLook; on: boolean }) {
  const [top, ground] = lookScene('/life', look);
  const dots = look.color === 'sections' ? ['purple', 'green', 'pink'] : [look.color, look.color, look.color];
  return (
    <span
      aria-hidden
      className={cn('relative flex h-[84px] w-full flex-col justify-end overflow-hidden rounded-[20px] p-2', on ? 'outline-2 outline-offset-2 outline-white' : 'outline-1 outline-white/15')}
      style={{ background: look.color === 'sections' ? `linear-gradient(135deg, ${lookScene('/us', look)[0]}, ${lookScene('/plan', look)[0]} 50%, ${lookScene('/health', look)[0]})` : `linear-gradient(180deg, ${top}, ${ground})` }}
    >
      <Pattern of={look.pattern} small />
      <span className="relative flex justify-between rounded-[11px] bg-white/[0.14] p-1.5">
        {dots.map((c, i) => (
          <span key={i} className="size-3 rounded-full" style={{ background: LOOK_COLORS[c as keyof typeof LOOK_COLORS].accent, opacity: look.color === 'sections' ? 1 : 1 - i * 0.28 }} />
        ))}
      </span>
    </span>
  );
}

function Phone({ background, children, look }: { background: string; children: ReactNode; look: FullLook }) {
  const accent = look.color === 'sections' ? '#a89bff' : LOOK_COLORS[look.color].accent;
  const [, ground] = lookScene('/life', look);
  return (
    <div className="relative h-[262px] w-[134px] overflow-hidden rounded-[24px] shadow-[0_18px_30px_-16px_rgb(0_0_0/0.7)] outline-1 outline-white/25" style={{ background }}>
      {children}
      <div className="absolute inset-x-2 bottom-2 flex h-[27px] items-center justify-around rounded-[13px]" style={{ background: `color-mix(in oklab, ${ground} 88%, white)` }}>
        <House size={11} style={{ color: accent }} />
        <Moon size={11} className="text-white/60" />
        <span className="grid size-[19px] place-items-center rounded-[7px] text-[#13141d]" style={{ background: accent }}>
          <Plus size={12} strokeWidth={3} />
        </span>
        <Leaf size={11} className="text-white/60" />
        <Sparkles size={11} className="text-white/60" />
      </div>
    </div>
  );
}

const MiniBox = ({ icon: Icon, color }: { icon: LucideIcon; color: string }) => (
  <span className="grid h-[42px] place-items-center rounded-[11px]" style={{ background: `color-mix(in oklab, ${color} 13%, transparent)` }}>
    <span className="grid size-[23px] place-items-center rounded-[8px]" style={gloss(color, '0 3px 5px -4px')}>
      <Icon size={12} strokeWidth={2.3} />
    </span>
  </span>
);

function MiniHome({ look }: { look: FullLook }) {
  const hour = skyAt(new Date(), ordinaryDay(), look.shade);
  const sky = look.sky === 'color' ? { ...hour, ...colorSky(look) } : hour;
  return (
    <Phone look={look} background={sky.near}>
      <div className="absolute inset-x-0 top-0 h-[86px]" style={{ background: `linear-gradient(180deg, ${sky.top}, ${sky.mid} 58%, ${sky.low})` }}>
        <Pattern of={look.pattern} small />
      </div>
      <svg viewBox="0 0 134 60" className="absolute inset-x-0 top-[78px] w-full">
        <path d="M0 9C22 1 44 7 68 11S112 3 134 8V60H0Z" fill={sky.near} />
      </svg>
      <div className="relative px-3 pt-3">
        <div className="text-[17px] font-bold leading-none tracking-[-0.03em] text-white">{t('Fajr')}</div>
        <div className="mt-1 text-[7.5px] font-semibold text-white/90">{t('Next prayer')}</div>
      </div>
      <svg viewBox="0 0 134 60" className="absolute inset-x-0 top-9 w-full" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round">
        <path d="M13 53C34 46 44 14 67 14S102 40 121 50" />
        <circle cx="67" cy="14" r="3.4" fill="#fff" stroke="none" />
        <circle cx="13" cy="53" r="3.4" fill="#fff" stroke="none" />
        <circle cx="121" cy="50" r="3" fill={sky.near} />
      </svg>
      <div className="absolute inset-x-2.5 top-[104px] h-[23px] rounded-[9px] bg-white/[0.11]" />
      <div className="absolute inset-x-2.5 top-[133px] grid grid-cols-3 gap-1.5">
        <MiniBox icon={Leaf} color="#7ee0b5" />
        <MiniBox icon={HeartHandshake} color="#ff9eb5" />
        <MiniBox icon={Moon} color="#7ad9c0" />
        <MiniBox icon={Sparkles} color="#c9a2ff" />
        <MiniBox icon={Wallet} color="#ffd86e" />
        <MiniBox icon={Dumbbell} color="#f7b46a" />
      </div>
    </Phone>
  );
}

function MiniUs({ look }: { look: FullLook }) {
  const [top, ground] = lookScene('/us', look);
  return (
    <Phone look={look} background={ground}>
      <div className="absolute inset-x-0 top-0 h-[110px]" style={{ background: `linear-gradient(180deg, ${top}, ${ground})` }}>
        <Pattern of={look.pattern} small />
      </div>
      <div className="relative px-2.5 pt-3">
        <div className="mb-2 px-0.5 text-[17px] font-bold leading-none tracking-[-0.03em] text-white">{t('Us')}</div>
        <div className="mb-1.5 grid h-[66px] place-items-center rounded-[14px]" style={{ background: cardLight('#64365a', '#3b2f62', look) }}>
          <span className="flex items-center gap-1.5">
            <span className="size-6 rounded-full bg-[#b9a4ff]" />
            <HeartHandshake size={12} className="text-us" />
            <span className="size-6 rounded-full bg-us" />
          </span>
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="mb-1.5 flex h-[46px] items-center gap-2 rounded-[13px] bg-white/[0.09] px-2">
            <span className="grid size-[23px] shrink-0 place-items-center rounded-[8px]" style={gloss(i ? '#ffd86e' : '#ff9eb5', '0 3px 5px -4px')}>
              {i ? <Wallet size={12} /> : <HeartHandshake size={12} />}
            </span>
            <span className="flex-1 space-y-1">
              <span className="block h-1.5 w-3/4 rounded-full bg-white/80" />
              <span className="block h-1.5 w-1/2 rounded-full bg-white/35" />
            </span>
          </div>
        ))}
      </div>
    </Phone>
  );
}
