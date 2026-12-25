import { Dumbbell, Utensils, Wallet, type LucideIcon } from 'lucide-react';
import { Tile } from '@/components/ui/Tile';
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
import { parseISODate } from '@/lib/date';
import { useOtherPerson } from '@/lib/partner';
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
  const spent = useMoneySummary(9);
  const other = useOtherPerson();
  const { data: nights = [] } = useTable('sleep_logs');
  const { data: food = [] } = useFoodEntries(today);
  const { data: sessions = [] } = useTodaySessions();
  const night = nights.find((n) => n.date === today);
  const workout = profile ? dayTypeForDate(profile, parseISODate(today)) : null;
  return {
    '/plan': todos ? tn(todos, '{n} to-do', '{n} to-dos') : t('All clear'),
    '/health': night ? hm(sleptMin(night)) : t('Sleep'),
    '/us': other?.name ?? t('Together'),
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
      {visible.map(({ to, label, icon, color }, i) => (
        <Tile
          key={to}
          to={to}
          icon={icon}
          label={label}
          value={live[to]}
          accent={color}
          className="home-block"
          style={{ gridColumn: `span ${12 / (i < first ? first : visible.length - first)}`, animationDelay: `${60 + i * 30}ms` }}
        />
      ))}
    </section>
  );
}
