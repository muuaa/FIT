import { Dumbbell, Utensils, Wallet, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TABS, useTabs } from '@/components/layout/BottomNav';
import { useIslamDay, usePeriodToday } from '@/features/islam/IslamPage';
import { useHabitsCount } from '@/features/life/habits';
import { useMoneySummary } from '@/features/life/money';
import { useTodosOfToday } from '@/features/life/todos';
import { sumMacros, useFoodEntries } from '@/hooks/useNutrition';
import { useProfile } from '@/hooks/useProfile';
import { useTable } from '@/hooks/useTable';
import { usePrayerDay, useToday } from '@/hooks/useToday';
import { useTodaySessions } from '@/hooks/useWorkouts';
import { locale, t, tn } from '@/lib/i18n';
import { PRAYERS } from '@/lib/islam';
import { hm, sleptMin } from '@/lib/life';
import { usePartnerStore } from '@/lib/partner';
import { dayLabel, dayTypeForDate } from '@/lib/split';

interface Box {
  to: string;
  label: string;
  icon: LucideIcon;
  color: string;
}

/** One short live line for each section, so a shortcut also says where you stand there. */
function useLive(): Record<string, string> {
  const today = useToday();
  const prayerDay = usePrayerDay();
  const { data: profile } = useProfile();
  const { mine } = useIslamDay(prayerDay);
  const period = usePeriodToday(prayerDay);
  const todos = useTodosOfToday().filter((x) => !x.done).length;
  const habits = useHabitsCount();
  const exact = useMoneySummary();
  // A long amount ("JOD 285.95") is rounded to fit; the Expenses page has it to the last fils.
  const spent = exact.length > 9 ? exact.replace(/[.]\d+/, '') : exact;
  const partner = usePartnerStore((s) => s.partner);
  const { data: nights = [] } = useTable('sleep_logs');
  const { data: food = [] } = useFoodEntries(today);
  const { data: sessions = [] } = useTodaySessions();
  const night = nights.find((n) => n.date === today);
  const workout = profile ? dayTypeForDate(profile, new Date()) : null;
  return {
    '/plan': todos ? tn(todos, '{n} to-do', '{n} to-dos') : t('All clear'),
    '/health': night ? hm(sleptMin(night)) : t('Sleep'),
    '/us': partner?.name ?? t('Together'),
    '/islam': period.on ? t('Excused') : t('{done} of {of}', { done: PRAYERS.filter((p) => mine?.prayers?.[p.key]).length, of: PRAYERS.length }),
    '/life': habits.due ? t('{done} of {of}', { done: habits.done, of: habits.due }) : t('Habits'),
    '/life/money': spent,
    '/train': sessions.length ? t('Done') : workout ? dayLabel(workout) : t('Rest'),
    '/fuel': t('{n} kcal', { n: Math.round(sumMacros(food).kcal).toLocaleString(locale()) }),
  };
}

// The app's own colours, moved a step apart where its greens would sit side by side here.
const COLOR: Record<string, string> = {
  '/islam': '#6fd6d2',
  '/fuel': 'var(--color-habit)',
};

/** Home's shortcuts: one tap to every section of the app (the tabs you haven't hidden, plus Train, Food and Expenses). */
export function QuickAccess() {
  const tabs = useTabs();
  const live = useLive();
  const items: Box[] = [
    ...tabs.filter((x) => x.to !== '/').map((x) => ({ to: x.to, label: t(x.label), icon: x.icon, color: COLOR[x.to] ?? x.accent })),
    { to: '/train', label: t('Train'), icon: Dumbbell, color: 'var(--color-lift)' },
    { to: '/fuel', label: t('Food'), icon: Utensils, color: COLOR['/fuel'] },
    { to: '/life/money', label: t('Expenses'), icon: Wallet, color: 'var(--color-money)' },
  ];
  // Shortcuts inside a tab go when you hide that tab (Train and Food are in Health, Expenses in Life).
  const shown = new Set(tabs.map((x) => x.to));
  const inside: Record<string, string> = { '/train': '/health', '/fuel': '/health', '/life/money': '/life' };
  const visible = items.filter((x) => !inside[x.to] || shown.has(inside[x.to]));
  // Keep the tab order of the app, whatever order the bar is in (Expenses sits right after Life).
  const rank = (to: string) => {
    if (to === '/life/money') return TABS.findIndex((x) => x.to === '/life') + 0.5;
    const i = TABS.findIndex((x) => x.to === to);
    return i < 0 ? TABS.length : i;
  };
  visible.sort((a, b) => rank(a.to) - rank(b.to));
  if (!visible.length) return null;
  // Two full rows whatever is hidden: 8 boxes are 4 + 4, 7 are 4 + 3, 5 are 3 + 2.
  const first = visible.length > 4 ? Math.ceil(visible.length / 2) : visible.length;
  return (
    <section aria-label={t('Quick access')} className="grid grid-cols-12 gap-2.5">
      {visible.map(({ to, label, icon: Icon, color }, i) => (
        <Link
          key={to}
          to={to}
          className="home-block press flex min-w-0 flex-col items-center justify-center rounded-[24px] px-0.5 text-center"
          style={{
            gridColumn: `span ${12 / (i < first ? first : visible.length - first)}`,
            // The finish of the app's icon tiles: lit from the top corner, with a soft glow of its own colour.
            background: `linear-gradient(150deg, color-mix(in oklab, ${color} 62%, white), ${color} 65%)`,
            boxShadow: `0 12px 20px -13px ${color}, inset 0 1px 0 rgb(255 255 255 / 0.5)`,
            color: '#13141d',
            animationDelay: `${60 + i * 30}ms`,
          }}
        >
          <Icon size={30} strokeWidth={2} className="mb-2 shrink-0" />
          <span className="max-w-full truncate text-[clamp(12px,3.8vw,15px)] font-bold leading-[1.25] tracking-[-0.02em]">{label}</span>
          <span className="tabular max-w-full truncate text-[clamp(12px,3.5vw,13px)] font-medium leading-[1.35] text-[#13141d]/80">{live[to]}</span>
        </Link>
      ))}
    </section>
  );
}
