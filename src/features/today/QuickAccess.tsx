import { Dumbbell, Utensils, Wallet, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { gloss } from '@/components/ui/gloss';
import { TABS, useBarTabs, useTabs } from '@/components/layout/BottomNav';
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
  const spent = useMoneySummary(9);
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

/** Home's shortcuts: the sections that aren't in your bottom bar already, plus Train, Food and Expenses. */
export function QuickAccess() {
  const tabs = useTabs();
  const live = useLive();
  const bar = new Set(useBarTabs(tabs).map((x) => x.to));
  const items: Box[] = [
    ...tabs.filter((x) => x.to !== '/' && !bar.has(x.to)).map((x) => ({ to: x.to, label: t(x.label), icon: x.icon, color: COLOR[x.to] ?? x.accent })),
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
  // Rows of four at most, evenly filled: 4 in one row, 6 are 3 + 3, 5 are 3 + 2.
  const first = visible.length > 4 ? Math.ceil(visible.length / 2) : visible.length;
  return (
    <section aria-label={t('Quick access')} className="grid grid-cols-12 gap-y-2 pt-1">
      {visible.map(({ to, label, icon: Icon, color }, i) => (
        <Link
          key={to}
          to={to}
          className="press animate-page flex min-w-0 flex-col items-center py-1 text-center"
          style={{ gridColumn: `span ${12 / (i < first ? first : visible.length - first)}` }}
        >
          <span className="mb-1.5 grid size-[52px] place-items-center rounded-[18px]" style={gloss(color)}>
            <Icon size={26} strokeWidth={2.1} />
          </span>
          <span className="max-w-full truncate text-[15px] font-semibold leading-tight text-ink">{label}</span>
          <span className="tabular max-w-full truncate text-[13.5px] leading-snug text-ink-2">{live[to]}</span>
        </Link>
      ))}
    </section>
  );
}
