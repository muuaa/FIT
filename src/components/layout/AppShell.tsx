import { ArrowLeftRight, ChevronLeft, Eye, Loader2, Settings } from 'lucide-react';
import { gloss } from '@/components/ui/gloss';
import { cn } from '@/lib/cn';
import { usePartnerStore, viewMe, viewPartner } from '@/lib/partner';
import { toast } from '@/stores/toastStore';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useNow } from '@/hooks/useNow';
import { formatClock } from '@/lib/format';
import { t } from '@/lib/i18n';
import { dayLabel } from '@/lib/split';
import { useActiveWorkout, useRestStore } from '@/stores/workoutStore';
import { BottomNav, SideNav, TABS } from './BottomNav';
import { QuickAdd } from './QuickAdd';
import { PageGround } from './ground';
import { Pattern } from './Pattern';
import { useLook } from '@/lib/look';
import { RestTimerBar } from './RestTimerBar';
import { useAutoHealthSync } from '@/lib/health';
import { QuickRunner, useWidgetSync } from '@/features/quick';
import { ClearDoneNotifications } from '@/features/reminders/today';
import { WhatsNew } from '@/features/whatsNew';
import { useAutoPeriod } from '@/lib/cycleAuto';
import { askToShow, useAutoHide, usePrivacy } from '@/lib/privacy';
import { HideButton, UnhideSheet } from '@/components/PrivacyLock';
import { UpdateNotice } from '@/components/UpdateNotice';
import { useUpdateChecks } from '@/lib/updates';

/** Hold the page title for 5 seconds to show hidden things again (asks for the PIN). */
function useUnhidePress() {
  const hidden = usePrivacy((s) => s.hidden);
  const timer = useRef<number | undefined>(undefined);
  const start = () => {
    if (!hidden) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(askToShow, 5000);
  };
  const stop = () => window.clearTimeout(timer.current);
  return { onPointerDown: start, onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: (e: React.MouseEvent) => hidden && e.preventDefault() };
}

export function WorkoutClock({ className = '' }: { className?: string }) {
  const active = useActiveWorkout();
  const now = useNow(Boolean(active), 1000);
  if (!active) return null;
  return <span className={`tabular ${className}`}>{formatClock((now - active.startedAt) / 1000)}</span>;
}

function useScrolled(threshold = 28): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > threshold);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [threshold]);
  return scrolled;
}

/**
 * iOS-style header: a large title in the page, and a compact bar that fades in once you scroll. Sub-pages get a back button instead of the large title treatment.
 */
export function PageHeader({
  title,
  subtitle,
  right,
  back,
  large,
  hero,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  /** Path for a back button (module pages inside a tab). */
  back?: string;
  /** With a back button: keep the large title too. */
  large?: boolean;
  /** The page opens on its own full-width picture (Home): the title sits in the bar, with no large title. */
  hero?: boolean;
}) {
  const active = useActiveWorkout();
  const navigate = useNavigate();
  const scrolled = useScrolled();
  const compact = (Boolean(back) && !large) || scrolled;
  const longPress = useUnhidePress();
  const look = useLook();
  const { pathname } = useLocation();
  const tab = TABS.find((x) => x.to === pathname);
  // The coloured sky behind the page (PageGround) is shorter on pages with only a bar.
  const short = Boolean(back) && !large;
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--band', short ? '150px' : '240px');
  }, [short]);
  return (
    <>
      <header
        className="pt-safe sticky top-0 z-30 -mx-4 px-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8"
      >
        {/* The page's own light again, so the bar can't be told from the page; what scrolls under it fades out. */}
        <div
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 overflow-hidden transition-opacity duration-200',
            hero ? '-bottom-11 [mask-image:linear-gradient(#000_calc(100%-52px),transparent)]' : '-bottom-6 [mask-image:linear-gradient(#000_calc(100%-28px),transparent)]',
            scrolled ? 'opacity-100' : 'opacity-0',
          )}
        >
          <div className="h-[calc(var(--safe-top)+var(--band,240px))]" style={{ background: 'var(--page-light)' }}>
            <Pattern of={look.pattern} strength={look.strength} />
          </div>
        </div>
        <div className="relative flex h-14 items-center gap-2">
          {back && (
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(back))}
              aria-label={t('Back')}
              className="bar-button press grid shrink-0 place-items-center"
            >
              <ChevronLeft size={22} strokeWidth={2.4} className="-ms-0.5 rtl:-scale-x-100" />
            </button>
          )}
          <div className={cn('min-w-0 flex-1 transition-all duration-300', compact || hero ? 'opacity-100' : 'translate-y-1 opacity-0')} {...(hero ? longPress : {})}>
            {hero && subtitle && <div className="truncate text-[13px] font-medium leading-tight text-white/85">{subtitle}</div>}
            <div className={cn('flex items-center gap-2.5 text-[18px] font-bold tracking-[-0.02em]', hero && 'select-none leading-tight')}>
              {/* On a section's own page: its icon in its own colour, as on its tab. */}
              {tab && !hero && (
                <tab.icon aria-hidden size={25} strokeWidth={2.2} className="shrink-0" style={{ color: tab.accent }} />
              )}
              <span className="truncate">{title}</span>
            </div>
          </div>
          {active && (
            <button
              type="button"
              onClick={() => navigate('/train')}
              className="press flex h-9 items-center gap-2 rounded-full border border-lift/30 bg-lift/12 px-3 text-sm font-semibold text-lift"
            >
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-lift opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-lift" />
              </span>
              {dayLabel(active.dayType)}
              <WorkoutClock />
            </button>
          )}
          <div className="bar-buttons flex shrink-0 items-center gap-2">
            {right}
            <HideButton />
            <PersonSwitch />
            <Link to="/settings" aria-label={t('Settings')} className="press grid place-items-center">
              <Settings size={20} />
            </Link>
          </div>
        </div>
      </header>
      {(!back || large) && !hero && (
        <div className="animate-page mb-5 mt-1">
          {subtitle && <p className="text-[14px] font-medium text-white/85">{subtitle}</p>}
          <h1 className={cn('select-none font-bold leading-[1.1] tracking-[-0.03em] text-white', title.length > 14 ? 'text-[32px]' : 'text-[38px]')} {...longPress}>
            {title}
          </h1>
        </div>
      )}
      {back && !large && <div className="mb-3" />}
    </>
  );
}

/** Me / partner switch. Shows the other person's data, read-only. */
function PersonSwitch() {
  const { partner, viewing, loading } = usePartnerStore();
  if (!partner) return null;
  const initial = partner.name.slice(0, 1).toUpperCase();
  return (
    <button
      type="button"
      disabled={loading}
      aria-label={viewing ? t('Back to my data') : t('View {name}', { name: partner.name })}
      onClick={() => {
        if (viewing) viewMe();
        else void viewPartner().catch((e) => toast.error(e instanceof Error ? e.message : t('Could not load')));
      }}
      className={cn('press relative grid place-items-center text-[16px] font-bold', viewing && 'outline-2 outline-offset-2 outline-white')}
      style={{ ...gloss('var(--color-us)', '0 6px 12px -8px'), ['--gloss' as string]: undefined }}
    >
      {loading ? <Loader2 size={17} className="animate-spin" /> : initial}
      <span aria-hidden className="absolute -bottom-1 -end-1 grid size-[18px] place-items-center rounded-full bg-white text-[#13141d]">
        <ArrowLeftRight size={11} strokeWidth={2.8} />
      </span>
    </button>
  );
}

function ViewingBanner() {
  const { partner, viewing } = usePartnerStore();
  if (!viewing || !partner) return null;
  return (
    <div className="fixed inset-x-0 bottom-(--bar) z-30 px-3 pb-2 lg:bottom-4 lg:ps-64">
      <div className="mx-auto flex max-w-lg items-center gap-2 glass-strong rounded-2xl border-life/40 py-2 ps-4 pe-2">
        <Eye size={16} className="shrink-0 text-life" />
        <span className="min-w-0 flex-1 truncate text-sm">
          {t("{name}'s data", { name: partner.name })} <span className="text-ink-3">· {t('view only')}</span>
        </span>
        <button type="button" onClick={viewMe} className="h-9 shrink-0 rounded-xl bg-life px-3 text-sm font-semibold text-bg active:scale-95">
          {t('Back to me')}
        </button>
      </div>
    </div>
  );
}

// Where each page was scrolled to, so Back returns to the same spot.
const scrolls = new Map<string, number>();

/** A page you open starts at the top; Back puts you where you were. Opening the app starts at the top too. */
function useScrollToTop() {
  const { pathname } = useLocation();
  const how = useNavigationType();
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  }, []);
  // Layout effect: the old page stops recording before the new one can shrink the page and move the scroll.
  useLayoutEffect(() => {
    const y = how === 'POP' ? (scrolls.get(pathname) ?? 0) : 0;
    window.scrollTo(0, y);
    scrolls.set(pathname, y); // forget where an earlier visit was: closing a sheet here also counts as Back
    // Lists can still be loading: try again once they're on screen.
    const id = window.setTimeout(() => y && window.scrollTo(0, y), 120);
    const save = () => scrolls.set(pathname, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('scroll', save);
    };
  }, [pathname, how]);
}

export function AppShell({ children }: { children: ReactNode }) {
  useScrollToTop();
  useAutoHealthSync();
  useWidgetSync();
  useAutoPeriod();
  useAutoHide();
  useUpdateChecks();
  const hidden = usePrivacy((s) => s.hidden);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    // Hidden: nothing about your partner, so the Us pages are closed.
    if (hidden && (pathname.startsWith('/us') || pathname.startsWith('/life/lists'))) navigate('/', { replace: true });
  }, [hidden, pathname, navigate]);
  const viewing = usePartnerStore((s) => s.viewing);
  const resting = useRestStore((s) => s.endsAt !== null) && !viewing;
  return (
    <div className="min-h-full lg:ps-64">
      <QuickRunner />
      <ClearDoneNotifications />
      <WhatsNew />
      <PageGround path={pathname} />
      <main
        // Over the page's ground. Home paints its own, edge to edge, from inside.
        className={cn('mx-auto max-w-lg px-4 md:max-w-2xl md:px-6 lg:max-w-3xl lg:px-8', pathname !== '/' && 'relative')}
        style={{
          // Leave room for the bottom bar (and the rest timer above it while resting),
          // so the end of every page can be scrolled clear of them.
          paddingBottom: `calc(${viewing ? '10rem' : resting ? '12rem' : '7rem'} + var(--safe-bottom))`,
        }}
      >
        {children}
      </main>
      {viewing ? <ViewingBanner /> : <RestTimerBar />}
      {!viewing && <QuickAdd />}
      <UnhideSheet />
      <UpdateNotice />
      <BottomNav />
      <SideNav />
    </div>
  );
}
