import { BedDouble, BookOpen, CalendarCheck, ChevronRight, Dumbbell, Flame, HeartHandshake, House, LayoutGrid, Leaf, LineChart, ListChecks, Moon, Plus, Settings, Sparkles, StickyNote, Utensils, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Sheet } from '@/components/ui/Sheet';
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
function useTabs() {
  const hidden = usePrivacy((s) => s.hidden);
  return hidden ? TABS.filter((x) => x.to !== '/us') : TABS;
}

/** The phone tab bar: Home, Plan, ✚ (log anything), Islam, More (Health, Us, Life and the rest). */
const BAR = ['/', '/plan', '+', '/islam', 'more'] as const;

export function BottomNav() {
  const { pathname } = useLocation();
  const current = tabFor(pathname);
  const tabs = useTabs();
  const viewing = usePartnerStore((s) => s.viewing);
  const openAdd = useQuickAddStore((s) => s.setOpen);
  const [more, setMore] = useState(false);
  // "More" is lit while you're anywhere inside Health, Us or Life.
  const inMore = current !== '' && !['/', '/plan', '/islam'].includes(current);
  useEffect(() => setMore(false), [pathname]);
  return (
    <>
      <nav className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 lg:hidden">
        <ul className="glass-strong pointer-events-auto mx-auto mb-2 grid h-[66px] max-w-lg grid-cols-5 items-center rounded-[26px] px-1 md:mb-4 md:max-w-xl">
          {BAR.map((slot) => {
            if (slot === '+')
              return (
                <li key="add" className="grid place-items-center">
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
                      className="press grid size-[52px] place-items-center rounded-[18px] text-bg"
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
                    className={cn('press flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold', inMore || more ? 'text-ink' : 'text-ink-3')}
                  >
                    <NavIcon icon={LayoutGrid} active={inMore} accent={TABS.find((x) => x.to === current)?.accent ?? 'var(--color-accent)'} />
                    {t('More')}
                  </button>
                </li>
              );
            const tab = TABS.find((x) => x.to === slot)!;
            const active = current === tab.to;
            return (
              <li key={tab.to} className="h-full">
                <NavLink
                  to={tab.to}
                  onClick={() => tick()}
                  aria-label={t(tab.label)}
                  aria-current={active ? 'page' : undefined}
                  className={cn('press flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold', active ? 'text-ink' : 'text-ink-3')}
                >
                  <NavIcon icon={tab.icon} active={active} accent={tab.accent} />
                  {t(tab.label)}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title={t('More')}>
        <MoreMenu tabs={tabs.filter((x) => !['/', '/plan', '/islam'].includes(x.to))} current={current} />
      </Sheet>
    </>
  );
}

function NavIcon({ icon: Icon, active, accent }: { icon: LucideIcon; active: boolean; accent: string }) {
  return (
    <span
      className="grid h-8 w-12 place-items-center rounded-full transition-all duration-300"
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
    { to: '/life/money', label: 'Money', icon: Wallet },
    { to: '/life/journal', label: 'Journal', icon: BookOpen },
    { to: '/life/notes', label: 'Notes', icon: StickyNote },
  ],
};

function MoreMenu({ tabs, current }: { tabs: Tab[]; current: string }) {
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
