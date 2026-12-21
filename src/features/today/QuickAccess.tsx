import { Dumbbell, Utensils, Wallet, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TABS, useTabs } from '@/components/layout/BottomNav';
import { useIslamDay, usePeriodToday } from '@/features/islam/IslamPage';
import { useHabitsSummary } from '@/features/life/habits';
import { useMoneySummary } from '@/features/life/money';
import { usePrayerDay } from '@/hooks/useToday';
import { t } from '@/lib/i18n';
import { PRAYERS } from '@/lib/islam';
import { usePartnerStore } from '@/lib/partner';

interface Shortcut {
  to: string;
  label: string;
  icon: LucideIcon;
  accent: string;
  note: string;
}

/** A live line for each section, so a shortcut also says where you stand there. */
function useNotes(): Record<string, string> {
  const prayerDay = usePrayerDay();
  const islam = useIslamDay(prayerDay);
  const period = usePeriodToday(prayerDay);
  const habits = useHabitsSummary();
  const spent = useMoneySummary();
  const partner = usePartnerStore((s) => s.partner);
  const prayed = PRAYERS.filter((p) => islam.mine?.prayers?.[p.key]).length;
  return {
    '/plan': t('To-dos · Week'),
    '/health': t('Body · Sleep'),
    '/us': partner ? t('You & {name}', { name: partner.name }) : t('Together'),
    '/islam': period.on ? t('Excused today') : t('{n} of 5 prayers', { n: prayed }),
    '/life': t('{habits} habits · {spent}', { habits, spent }),
    '/train': t('Workouts'),
    '/fuel': t('Meals · Water'),
    '/life/money': t('{spent} today', { spent }),
  };
}

/** Home's shortcuts: one tap to every section of the app (the tabs you haven't hidden, plus Train, Food and Expenses). */
export function QuickAccess() {
  const tabs = useTabs();
  const notes = useNotes();
  const items: Shortcut[] = [
    ...tabs.filter((x) => x.to !== '/').map((x) => ({ to: x.to, label: t(x.label), icon: x.icon, accent: x.accent, note: notes[x.to] ?? '' })),
    { to: '/train', label: t('Train'), icon: Dumbbell, accent: 'var(--color-lift)', note: notes['/train'] },
    { to: '/fuel', label: t('Food'), icon: Utensils, accent: 'var(--color-fuel)', note: notes['/fuel'] },
    { to: '/life/money', label: t('Expenses'), icon: Wallet, accent: 'var(--color-money)', note: notes['/life/money'] },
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
  return (
    <section aria-label={t('Quick access')}>
      <div className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">{t('Quick access')}</div>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {visible.map(({ to, label, icon: Icon, accent, note }) => (
          <Link
            key={to}
            to={to}
            className="press animate-page flex min-h-[76px] items-center gap-3 overflow-hidden rounded-[22px] border p-3"
            style={{
              background: `linear-gradient(155deg, color-mix(in oklab, ${accent} 22%, var(--color-surface)) 0%, color-mix(in oklab, ${accent} 6%, var(--color-surface)) 75%)`,
              borderColor: `color-mix(in oklab, ${accent} 26%, transparent)`,
            }}
          >
            <span
              className="grid size-11 shrink-0 place-items-center rounded-[15px] text-bg"
              style={{ background: `linear-gradient(145deg, color-mix(in oklab, ${accent} 80%, white), ${accent})`, boxShadow: `0 8px 18px -8px ${accent}` }}
            >
              <Icon size={21} strokeWidth={2.2} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[16px] font-bold tracking-[-0.01em] text-ink">{label}</span>
              <span className="tabular block truncate text-[12.5px] font-medium text-ink/70">{note}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
