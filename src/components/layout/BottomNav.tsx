import { ArrowDown, ArrowUp, BedDouble, BookOpen, CalendarCheck, ChevronRight, Dumbbell, Flame, HeartHandshake, House, LayoutGrid, Leaf, LineChart, ListChecks, Moon, Plus, Settings, SlidersHorizontal, Sparkles, StickyNote, Utensils, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Sheet } from '@/components/ui/Sheet';
import { IconButton } from '@/components/ui/Button';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { usePartnerStore } from '@/lib/partner';
import { useQuickAddStore } from '@/stores/quickAddStore';
import { cn } from '@/lib/cn';
import { Logo } from '@/components/Logo';
import { tick } from '@/lib/alerts';
import { usePrivacy } from '@/lib/privacy';
import { t } from '@/lib/i18n';

interface Tab {
  to: string;
  label: string;
  icon: LucideIcon;
  accent: string;
  /** Other paths that belong to this tab (sub-pages). */
  also?: string[];
}

export const TABS: Tab[] = [
  { to: '/', label: 'Home', icon: House, accent: 'var(--color-accent)' },
  { to: '/plan', label: 'Plan', icon: CalendarCheck, accent: 'var(--color-todo)', also: ['/life/todos'] },
  {
    to: '/health',
    label: 'Health',
    icon: Leaf,
    accent: 'var(--color-health)',
    also: ['/train', '/fuel', '/progress', '/life/sleep', '/life/mood'],
  },
  { to: '/us', label: 'Us', icon: HeartHandshake, accent: 'var(--color-us)', also: ['/life/lists'] },
  { to: '/islam', label: 'Islam', icon: Moon, accent: 'var(--color-islam)' },
  { to: '/life', label: 'Life', icon: Sparkles, accent: 'var(--color-life)' },
];

/** The tab a path belongs to (most specific match wins). Pages outside the tabs (Settings…) belong to none. */
export function tabFor(path: string): string {
  if (path === '/') return '/';
  let best = '';
  let len = 0;
  for (const tab of TABS) {
    for (const p of [tab.to, ...(tab.also ?? [])]) {
      if (p !== '/' && (path === p || path.startsWith(p + '/')) && p.length > len) {
        best = tab.to;
        len = p.length;
      }
    }
  }
  return best;
}

/** The tabs on screen (Us is closed while things are hidden). */
function useAllTabs() {
  const hidden = usePrivacy((s) => s.hidden);
  return hidden ? TABS.filter((x) => x.to !== '/us') : TABS;
}

// Your own choices, kept while you look at your partner's side (their profile is loaded then).
let own: { bar: string[] | null; hidden: string[] } = { bar: null, hidden: [] };

/** Your bar and hidden tabs (your own, also while viewing your partner). */
function useNavPrefs() {
  const { data: profile } = useProfile();
  const viewing = usePartnerStore((s) => s.viewing);
  if (profile && !viewing) own = { bar: profile.nav_tabs ?? null, hidden: profile.hidden_tabs ?? [] };
  return viewing || !profile ? own : { bar: profile.nav_tabs ?? null, hidden: profile.hidden_tabs ?? [] };
}

/** The tabs on screen: not closed by Hide (Us) and not hidden by you. */
export function useTabs() {
  const all = useAllTabs();
  const { hidden } = useNavPrefs();
  return all.filter((x) => !hidden.includes(x.to));
}

export const DEFAULT_BAR = ['/', '/plan', '/islam'];

/** The tabs you put in the bottom bar, in your order (only ones that exist and aren't hidden). */
function useBarTabs(tabs: Tab[]): Tab[] {
  const { bar } = useNavPrefs();
  const out = (bar ?? DEFAULT_BAR).map((to) => tabs.find((x) => x.to === to)).filter((x): x is Tab => Boolean(x));
  return out.length ? out : tabs.slice(0, 1);
}

export function BottomNav() {
  const { pathname } = useLocation();
  const current = tabFor(pathname);
  const tabs = useTabs();
  const viewing = usePartnerStore((s) => s.viewing);
  const openAdd = useQuickAddStore((s) => s.setOpen);
  const [more, setMore] = useState(false);
  const [editing, setEditing] = useState(false);
  const bar = useBarTabs(tabs);
  const inBar = (to: string) => bar.some((x) => x.to === to);
  // The ✚ sits in the middle; More is always last.
  const slots: (Tab | '+' | 'more')[] = [...bar];
  const tight = bar.length > 4;
  slots.splice(Math.ceil(bar.length / 2), 0, '+');
  slots.push('more');
  // "More" is lit while you're on a tab that isn't in the bar.
  const inMore = current !== '' && !inBar(current);
  useEffect(() => setMore(false), [pathname]);
  useEffect(() => {
    if (!more) setEditing(false);
  }, [more]);
  return (
    <>
      <nav // Part of the screen's edge: full width, and its colour runs on behind the phone's own navigation.
        // Solid, so the page never reads through the labels (some phones don't blur behind it).
        className="fixed inset-x-0 bottom-0 z-40 h-(--bar) rounded-t-[24px] bg-solid px-1.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_-14px_30px_-14px_rgb(0_0_0/0.55)] lg:hidden">
        <ul
          className="mx-auto grid h-16 max-w-lg items-center md:max-w-xl"
          style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}
        >
          {slots.map((slot) => {
            if (slot === '+')
              return (
                <li key="add" className="grid min-w-0 place-items-center">
                  {viewing ? (
                    <span className="size-12" />
                  ) : (
                    <button
                      type="button"
                      aria-label={t('Quick add')}
                      onClick={() => {
                        tick();
                        openAdd(true);
                      }}
                      className={cn('press grid place-items-center rounded-[18px] text-bg', tight ? 'size-11' : 'size-[52px]')}
                      style={{
                        background: 'linear-gradient(145deg, color-mix(in oklab, var(--color-accent) 75%, white), var(--color-accent) 55%, color-mix(in oklab, var(--color-us) 65%, var(--color-accent)))',
                        boxShadow: '0 10px 24px -8px color-mix(in oklab, var(--color-accent) 75%, transparent), inset 0 1px 0 rgb(255 255 255 / 0.45)',
                      }}
                    >
                      <Plus size={26} strokeWidth={2.6} />
                    </button>
                  )}
                </li>
              );
            if (slot === 'more')
              return (
                <li key="more" className="h-full">
                  <button
                    type="button"
                    onClick={() => {
                      tick();
                      setMore(true);
                    }}
                    aria-label={t('More')}
                    aria-expanded={more}
                    className={cn('press flex h-full w-full min-w-0 flex-col items-center justify-center gap-1 font-semibold', tight ? 'text-[10px]' : 'text-[11px]', inMore || more ? 'text-ink' : 'text-ink-3')}
                  >
                    <NavIcon icon={LayoutGrid} tight={tight} active={inMore} accent={TABS.find((x) => x.to === current)?.accent ?? 'var(--color-accent)'} />
                    {t('More')}
                  </button>
                </li>
              );
            const tab = slot;
            const active = current === tab.to;
            return (
              <li key={tab.to} className="h-full">
                <NavLink
                  to={tab.to}
                  onClick={() => tick()}
                  aria-label={t(tab.label)}
                  aria-current={active ? 'page' : undefined}
                  className={cn('press flex h-full min-w-0 flex-col items-center justify-center gap-1 font-semibold', tight ? 'text-[10px]' : 'text-[11px]', active ? 'text-ink' : 'text-ink-3')}
                >
                  <NavIcon icon={tab.icon} tight={tight} active={active} accent={tab.accent} />
                  <span className="max-w-full truncate">{t(tab.label)}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title={editing ? t('Tab bar') : t('More')}>
        {editing ? (
          <>
            <NavTabsEditor />
            <button type="button" onClick={() => setEditing(false)} className="press mt-3 h-11 w-full rounded-2xl bg-white/[0.06] text-sm font-semibold">
              {t('Done')}
            </button>
          </>
        ) : (
          <MoreMenu tabs={tabs.filter((x) => !inBar(x.to))} current={current} onEdit={viewing ? undefined : () => setEditing(true)} />
        )}
      </Sheet>
    </>
  );
}

function NavIcon({ icon: Icon, active, accent, tight }: { icon: LucideIcon; active: boolean; accent: string; tight?: boolean }) {
  return (
    <span
      className={cn('grid h-8 place-items-center rounded-full transition-all duration-300', tight ? 'w-10' : 'w-12')}
      style={active ? { background: `color-mix(in oklab, ${accent} 20%, transparent)`, color: accent } : undefined}
    >
      <Icon size={21} strokeWidth={active ? 2.4 : 1.9} />
    </span>
  );
}

/** Shortcuts inside each hub, so anything is two taps away. */
const SHORTCUTS: Record<string, { to: string; label: string; icon: LucideIcon }[]> = {
  '/health': [
    { to: '/train', label: 'Training', icon: Dumbbell },
    { to: '/fuel', label: 'Nutrition', icon: Utensils },
    { to: '/life/sleep', label: 'Sleep', icon: BedDouble },
    { to: '/progress', label: 'Progress', icon: LineChart },
  ],
  '/us': [{ to: '/life/lists', label: 'Shared lists', icon: ListChecks }],
  '/life': [
    { to: '/life/habits', label: 'Habits', icon: Flame },
    { to: '/life/money', label: 'Expenses', icon: Wallet },
    { to: '/life/journal', label: 'Journal', icon: BookOpen },
    { to: '/life/notes', label: 'Notes', icon: StickyNote },
  ],
};

function MoreMenu({ tabs, current, onEdit }: { tabs: Tab[]; current: string; onEdit?: () => void }) {
  return (
    <div className="space-y-2.5 pb-2">
      {tabs.map((tab, i) => {
        const active = current === tab.to;
        return (
          <div
            key={tab.to}
            className={cn('animate-pop rounded-[22px] border p-2', active ? 'border-white/[0.12] bg-white/[0.06]' : 'border-white/[0.06] bg-white/[0.03]')}
            style={{ animationDelay: `${i * 30}ms` }}
          >
            <Link to={tab.to} onClick={() => tick()} className="press flex items-center gap-3 rounded-2xl p-1.5">
              <span className="grid size-11 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${tab.accent} 18%, transparent)`, color: tab.accent }}>
                <tab.icon size={22} />
              </span>
              <span className="min-w-0 flex-1 text-[16px] font-semibold">{t(tab.label)}</span>
              <ChevronRight size={18} className="text-ink-3 rtl:-scale-x-100" />
            </Link>
            {SHORTCUTS[tab.to] && (
              <div className="mt-1 flex flex-wrap gap-1.5 px-1 pb-1">
                {SHORTCUTS[tab.to].map((s) => (
                  <Link key={s.to} to={s.to} onClick={() => tick()} className="press flex h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-[13px] font-semibold text-ink-2">
                    <s.icon size={15} style={{ color: tab.accent }} />
                    {t(s.label)}
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <Link to="/settings" onClick={() => tick()} className="press flex items-center gap-3 rounded-[22px] border border-white/[0.06] bg-white/[0.03] p-3.5">
        <span className="grid size-11 place-items-center rounded-2xl bg-white/[0.06] text-ink-2">
          <Settings size={21} />
        </span>
        <span className="min-w-0 flex-1 text-[16px] font-semibold">{t('Settings')}</span>
        <ChevronRight size={18} className="text-ink-3 rtl:-scale-x-100" />
      </Link>
      {onEdit && (
        <button type="button" onClick={onEdit} className="press flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-accent">
          <SlidersHorizontal size={16} /> {t('Edit tab bar')}
        </button>
      )}
    </div>
  );
}

type Place = 'bar' | 'more' | 'hide';

/** Put each tab in the bar (in your order), under More, or hide it. */
export function NavTabsEditor() {
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const all = useAllTabs();
  if (!profile) return null;
  const hidden = (profile.hidden_tabs ?? []).filter((to) => all.some((x) => x.to === to));
  const bar = (profile.nav_tabs ?? DEFAULT_BAR).filter((to) => all.some((x) => x.to === to) && !hidden.includes(to));
  const placeOf = (to: string): Place => (bar.includes(to) ? 'bar' : hidden.includes(to) ? 'hide' : 'more');
  const set = (to: string, p: Place) => {
    // Keep at least one tab in the bar.
    if (placeOf(to) === 'bar' && p !== 'bar' && bar.length === 1) return;
    update.mutate({
      nav_tabs: p === 'bar' ? [...bar.filter((x) => x !== to), to] : bar.filter((x) => x !== to),
      hidden_tabs: p === 'hide' ? [...hidden.filter((x) => x !== to), to] : hidden.filter((x) => x !== to),
    });
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...bar];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    update.mutate({ nav_tabs: next });
  };
  const ordered = [...bar.map((to) => all.find((x) => x.to === to)!), ...all.filter((x) => !bar.includes(x.to))];
  const places: { p: Place; label: string }[] = [
    { p: 'bar', label: t('Bar') },
    { p: 'more', label: t('More') },
    { p: 'hide', label: t('Hide') },
  ];
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2">{t('Put each tab in the bar, under More, or hide it. Bar tabs keep the order you set here.')}</p>
      <ul className="space-y-1.5">
        {ordered.map((tab) => {
          const place = placeOf(tab.to);
          const i = bar.indexOf(tab.to);
          return (
            <li key={tab.to} className={cn('rounded-2xl px-3 py-2', place === 'hide' ? 'bg-surface-2/50' : 'bg-surface-2')}>
              <div className="flex items-center gap-2">
                <tab.icon size={18} style={{ color: place === 'hide' ? undefined : tab.accent }} className={place === 'hide' ? 'text-ink-3' : undefined} aria-hidden />
                <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', place === 'hide' && 'text-ink-3 line-through')}>{t(tab.label)}</span>
                {place === 'bar' && (
                  <>
                    <IconButton label={t('Move up')} disabled={i === 0} onClick={() => move(i, -1)}>
                      <ArrowUp size={16} />
                    </IconButton>
                    <IconButton label={t('Move down')} disabled={i === bar.length - 1} onClick={() => move(i, 1)}>
                      <ArrowDown size={16} />
                    </IconButton>
                  </>
                )}
              </div>
              <div role="radiogroup" aria-label={t(tab.label)} className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-black/20 p-1">
                {places.map((o) => (
                  <button
                    key={o.p}
                    type="button"
                    role="radio"
                    aria-checked={place === o.p}
                    aria-label={`${t(tab.label)}: ${o.label}`}
                    onClick={() => set(tab.to, o.p)}
                    className={cn('press h-8 rounded-lg text-[13px] font-semibold', place === o.p ? 'bg-surface-3 text-ink' : 'text-ink-3')}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {bar.length > 5 && <p className="text-xs text-ink-3">{t('With many tabs the bar gets tight: names may be shortened.')}</p>}
    </div>
  );
}

/** Desktop / wide-window navigation (Windows): a frosted sidebar. */
export function SideNav() {
  const { pathname } = useLocation();
  const current = tabFor(pathname);
  const tabs = useTabs();
  return (
    <nav className="glass-strong fixed inset-y-3 start-3 z-40 hidden w-60 flex-col rounded-[28px] p-3 lg:flex">
      <div className="mb-4 flex items-center gap-2.5 px-2 pt-2">
        <Logo size={36} />
        <div className="text-[15px] font-bold leading-tight tracking-tight">Better</div>
      </div>
      <ul className="space-y-1">
        {tabs.map(({ to, label, icon: Icon, accent }) => {
          const active = current === to;
          return (
            <li key={to}>
              <NavLink
                to={to}
                aria-current={active ? 'page' : undefined}
                className={cn('press flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold transition-colors', active ? 'text-ink' : 'text-ink-3 hover:bg-white/[0.04] hover:text-ink-2')}
                style={active ? { background: `color-mix(in oklab, ${accent} 16%, transparent)` } : undefined}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 2} style={active ? { color: accent } : undefined} />
                {t(label)}
              </NavLink>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto px-2 pb-1 text-[11px] text-ink-3">{t('Everything, together')}</div>
    </nav>
  );
}
