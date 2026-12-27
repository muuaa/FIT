/** Settings › Appearance: how the app looks for you. Every tap shows at once, on this page and in the small phones. */
import { Bookmark, BookmarkX, Check, ChevronRight, Dices, Dumbbell, HeartHandshake, House, Leaf, Moon, Palette, Plus, RotateCcw, Sparkles, Undo2, Wallet, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { colorSky, lookScene } from '@/components/layout/ground';
import { Pattern } from '@/components/layout/Pattern';
import { Card } from '@/components/ui/Card';
import { gloss } from '@/components/ui/gloss';
import { Segmented } from '@/components/ui/Segmented';
import { skyAt } from '@/features/today/sky';
import { ordinaryDay } from '@/features/today/SkyHero';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { accentOf, cardLight, colorName, DEFAULT_LOOK, fullLook, LOOK_COLORS, ownColor, READY_LOOKS, sameLook, useLook, useTryLook, type FullLook, type NamedColor } from '@/lib/look';
import { useOwnData } from '@/lib/partner';
import { usePrivacy } from '@/lib/privacy';
import type { LookIcons, LookPattern } from '@/types/db';

const COLORS = ['sections', ...Object.keys(LOOK_COLORS)] as ('sections' | NamedColor)[];
const MIX = `conic-gradient(${(['purple', 'sky', 'green', 'gold', 'red', 'pink', 'purple'] as const).map((c) => LOOK_COLORS[c].accent).join(', ')})`;
const WHEEL = `linear-gradient(90deg, ${Array.from({ length: 13 }, (_, i) => ownColor(i * 30).accent).join(', ')})`;
const PATTERNS: { value: LookPattern; label: string }[] = [
  { value: 'none', label: 'Plain' },
  { value: 'stars', label: 'Stars' },
  { value: 'moons', label: 'Moons' },
  { value: 'mosaic', label: 'Mosaic' },
  { value: 'tatreez', label: 'Tatreez' },
  { value: 'leaves', label: 'Leaves' },
  { value: 'hearts', label: 'Hearts' },
  { value: 'waves', label: 'Waves' },
];
const TABS = [
  { value: 'looks', label: 'Looks' },
  { value: 'colour', label: 'Colour' },
  { value: 'pattern', label: 'Pattern' },
  { value: 'style', label: 'Style' },
] as const;
const MAX_KEPT = 8;

const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
/** A look put together by chance, from choices that go well with each other. */
const surprise = (): FullLook => ({
  shade: any([40, 45, 50, 55, 60]),
  color: 'own',
  hue: Math.floor(Math.random() * 72) * 5,
  pattern: any(PATTERNS).value,
  strength: 'faint',
  icons: any(['glossy', 'glossy', 'soft', 'line']),
  boxes: any(['glass', 'glass', 'solid', 'line']),
  font: any(['standard', 'standard', 'rounded', 'classic']),
  sky: any(['hour', 'color']),
});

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
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('looks');
  const [before] = useState(look); // what you had when you came in
  const pick = (l: FullLook) => {
    tick();
    wear(l);
  };
  const set = (patch: Partial<FullLook>) => pick(fullLook({ ...look, ...patch }));
  return (
    <>
      <PageHeader title={t('Appearance')} back="/settings" />
      <div className="mb-4 flex justify-center gap-4 [zoom:0.86]" aria-hidden>
        <MiniHome look={look} />
        <MiniUs look={look} />
      </div>
      <Segmented value={tab} onChange={setTab} options={TABS.map((x) => ({ ...x, label: t(x.label) }))} className="mb-4" />
      <div className="space-y-3">
        {tab === 'looks' && <Looks look={look} pick={pick} />}
        {tab === 'colour' && (
          <Card>
            <Row title={t('Colour')} value={t(colorName(look))}>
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
              <div className="mb-2 mt-3 text-[14px] text-ink-2">{t('Or slide to any colour')}</div>
              <input
                type="range"
                min={0}
                max={355}
                step={5}
                value={look.hue}
                onChange={(e) => wear({ ...look, color: 'own', hue: Number(e.target.value) })}
                aria-label={t('Any colour')}
                className="look-range w-full"
                style={{ background: WHEEL, ['--thumb' as string]: look.color === 'own' ? accentOf(look) : 'transparent' }}
              />
            </Row>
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
        )}
        {tab === 'pattern' && (
          <Card>
            <Row title={t('Behind the top of each page')} last={look.pattern === 'none'}>
              <Choices
                label={t('Pattern')}
                value={look.pattern}
                onChange={(pattern) => set({ pattern })}
                columns="grid-cols-4"
                options={PATTERNS.map(({ value, label }) => ({ value, label: t(label), sample: <Pattern of={value} strength={look.strength} small /> }))}
                look={look}
              />
            </Row>
            {look.pattern !== 'none' && (
              <Row title={t('How clear')} last>
                <Segmented
                  value={look.strength}
                  onChange={(strength) => set({ strength })}
                  options={[
                    { value: 'faint', label: t('Faint') },
                    { value: 'clear', label: t('Clear') },
                  ]}
                />
              </Row>
            )}
          </Card>
        )}
        {tab === 'style' && (
          <Card>
            <Row title={t('Icons')}>
              <Choices
                label={t('Icons')}
                value={look.icons}
                onChange={(icons) => set({ icons })}
                look={look}
                options={[
                  { value: 'glossy', label: t('Glossy'), sample: <IconSample of="glossy" look={look} /> },
                  { value: 'soft', label: t('Soft'), sample: <IconSample of="soft" look={look} /> },
                  { value: 'line', label: t('Outline'), sample: <IconSample of="line" look={look} /> },
                ]}
              />
            </Row>
            <Row title={t('Boxes')}>
              <Choices
                label={t('Boxes')}
                value={look.boxes}
                onChange={(boxes) => set({ boxes })}
                look={look}
                options={[
                  { value: 'glass', label: t('Glass'), sample: <BoxSample className="bg-white/[0.12]" /> },
                  { value: 'solid', label: t('Solid'), sample: <BoxSample color={`color-mix(in oklab, ${lookScene('/life', look)[1]} 80%, white)`} className="shadow-[0_6px_10px_-6px_rgb(0_0_0/0.8)]" /> },
                  { value: 'line', label: t('Outline'), sample: <BoxSample className="border-[1.5px] border-white/40" /> },
                ]}
              />
            </Row>
            <Row title={t('Lettering')} last>
              <Choices
                label={t('Lettering')}
                value={look.font}
                onChange={(font) => set({ font })}
                look={look}
                options={(
                  [
                    ['standard', 'Standard', 'font-standard'],
                    ['rounded', 'Rounded', 'font-rounded'],
                    ['classic', 'Classic', 'font-classic'],
                  ] as const
                ).map(([value, label, font]) => ({ value, label: t(label), sample: <span className={cn('absolute inset-0 grid place-items-center text-[26px] font-bold text-white', font)}>Aa</span> }))}
              />
            </Row>
          </Card>
        )}
        <p className="px-1 text-center text-[13.5px] text-ink-3">{hiding ? t('Only you see this look.') : t('Only you see this look. Your partner picks their own.')}</p>
        <div className="flex flex-wrap justify-center">
          {!sameLook(look, before) && !sameLook(before, DEFAULT_LOOK) && (
            <button type="button" onClick={() => pick(before)} className="press flex h-11 items-center gap-2 px-4 text-[15px] font-semibold text-ink-2">
              <Undo2 size={16} /> {t('Back to what I had')}
            </button>
          )}
          {!sameLook(look, DEFAULT_LOOK) && (
            <button type="button" onClick={() => pick(DEFAULT_LOOK)} className="press flex h-11 items-center gap-2 px-4 text-[15px] font-semibold text-ink-2">
              <RotateCcw size={16} /> {t('Back to how the app comes')}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** Ready looks, a surprise, and the ones you made and kept. */
function Looks({ look, pick }: { look: FullLook; pick: (l: FullLook) => void }) {
  const { data: profile } = useProfile();
  const { mutate } = useUpdateProfile();
  const kept = (profile?.my_looks ?? []).map(fullLook);
  const ready = READY_LOOKS.some((r) => sameLook(r.look, look));
  const mine = kept.some((k) => sameLook(k, look));
  const keep = (my_looks: FullLook[]) => {
    tick();
    mutate({ my_looks });
  };
  const button = 'press glass flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-3 text-[15px] font-semibold';
  return (
    <>
      <div role="radiogroup" aria-label={t('Ready looks')} className="grid grid-cols-4 gap-x-2.5 gap-y-3">
        {READY_LOOKS.map(({ name, look: l }) => (
          <LookButton key={name} name={t(name)} look={l} on={sameLook(l, look)} onClick={() => pick(l)} />
        ))}
      </div>
      <div className="flex gap-2.5 pt-1">
        <button type="button" onClick={() => pick(surprise())} className={button}>
          <Dices size={18} /> {t('Surprise me')}
        </button>
        {!ready && !mine && kept.length < MAX_KEPT && (
          <button type="button" onClick={() => keep([...kept, look])} className={button}>
            <Bookmark size={17} /> {t('Keep this look')}
          </button>
        )}
        {mine && (
          <button type="button" onClick={() => keep(kept.filter((k) => !sameLook(k, look)))} className={button}>
            <BookmarkX size={17} /> {t('Stop keeping it')}
          </button>
        )}
      </div>
      {!ready && !mine && kept.length >= MAX_KEPT && <p className="px-1 text-center text-[13.5px] text-ink-3">{t('You’ve kept 8 looks. Let one go to keep this one.')}</p>}
      {kept.length > 0 && (
        <section aria-label={t('Looks you kept')}>
          <h2 className="mb-2.5 mt-4 px-1 text-[17px] font-semibold tracking-[-0.01em]">{t('Looks you kept')}</h2>
          <div role="radiogroup" aria-label={t('Looks you kept')} className="grid grid-cols-4 gap-x-2.5 gap-y-3">
            {kept.map((l, i) => (
              <LookButton key={i} name={`${t('Mine')} ${i + 1}`} look={l} on={sameLook(l, look)} onClick={() => pick(l)} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function LookButton({ name, look, on, onClick }: { name: string; look: FullLook; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className="press flex min-w-0 flex-col items-center gap-1.5">
      <Swatch look={look} on={on} />
      <span className={cn('max-w-full truncate text-[13.5px]', `font-${look.font}`, on ? 'font-semibold text-ink' : 'font-medium text-ink-2')}>{name}</span>
    </button>
  );
}

/** A row of choices you can see: each is a small piece of a page wearing it. */
function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  look,
  columns = 'grid-cols-3',
}: {
  label: string;
  value: T;
  options: { value: T; label: string; sample: ReactNode }[];
  onChange: (v: T) => void;
  look: FullLook;
  columns?: string;
}) {
  const [top, ground] = lookScene('/life', look);
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-2.5', columns)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)} className="press flex min-w-0 flex-col items-center gap-1.5">
            <span
              className={cn('relative block h-16 w-full overflow-hidden rounded-[16px]', on ? 'outline-2 outline-white' : 'outline-1 outline-white/15')}
              style={{ background: `linear-gradient(180deg, ${top}, ${ground} 140%)` }}
            >
              {o.sample}
            </span>
            <span className={cn('text-[13.5px]', on ? 'font-semibold text-ink' : 'font-medium text-ink-2')}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const BoxSample = ({ className, color }: { className: string; color?: string }) => <span className={cn('absolute inset-x-3 inset-y-3.5 rounded-[11px]', className)} style={{ background: color }} />;

/** An icon in one style, whichever style the app is wearing (so not gloss(), which follows it). */
function IconSample({ of, look }: { of: LookIcons; look: FullLook }) {
  const color = accentOf(look) ?? LOOK_COLORS.purple.accent;
  const style = {
    glossy: { background: `linear-gradient(150deg, color-mix(in oklab, ${color} 62%, white), ${color} 65%)`, color: '#13141d' },
    soft: { background: `color-mix(in oklab, ${color} 24%, transparent)`, color },
    line: { boxShadow: `inset 0 0 0 1.75px color-mix(in oklab, ${color} 70%, transparent)`, color },
  }[of];
  return (
    <span className="absolute inset-0 grid place-items-center">
      <span className="grid size-9 place-items-center rounded-xl" style={style}>
        <Leaf size={18} strokeWidth={2.4} />
      </span>
    </span>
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
  const accent = accentOf(look);
  const dots = accent ? [accent, accent, accent] : (['purple', 'green', 'pink'] as const).map((c) => LOOK_COLORS[c].accent);
  return (
    <span
      aria-hidden
      className={cn('relative flex h-[84px] w-full flex-col justify-end overflow-hidden rounded-[20px] p-2', on ? 'outline-2 outline-offset-2 outline-white' : 'outline-1 outline-white/15')}
      style={{ background: look.color === 'sections' ? `linear-gradient(135deg, ${lookScene('/us', look)[0]}, ${lookScene('/plan', look)[0]} 50%, ${lookScene('/health', look)[0]})` : `linear-gradient(180deg, ${top}, ${ground})` }}
    >
      <Pattern of={look.pattern} strength={look.strength} small />
      <span className="relative flex justify-between rounded-[11px] bg-white/[0.14] p-1.5">
        {dots.map((c, i) => (
          <span key={i} className="size-3 rounded-full" style={{ background: c, opacity: accent ? 1 - i * 0.28 : 1 }} />
        ))}
      </span>
    </span>
  );
}

function Phone({ background, children, look }: { background: string; children: ReactNode; look: FullLook }) {
  const accent = accentOf(look) ?? LOOK_COLORS.purple.accent;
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
  <span className="grid box-tile h-[42px] place-items-center rounded-[11px] border border-transparent" style={{ ['--tile' as string]: color, background: `color-mix(in oklab, ${color} 13%, transparent)` }}>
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
        <Pattern of={look.pattern} strength={look.strength} small />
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
      <div className="absolute inset-x-2.5 top-[104px] h-[23px] rounded-[9px] box-card bg-white/[0.11]" />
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
        <Pattern of={look.pattern} strength={look.strength} small />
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
          <div key={i} className="mb-1.5 flex h-[46px] items-center gap-2 rounded-[13px] box-card bg-white/[0.09] px-2">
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
