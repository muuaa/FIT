import { Check, Dumbbell, Sunrise, Sunset, Utensils, Wallet, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TABS, useTabs } from '@/components/layout/BottomNav';
import { useIslamDay, usePeriodToday } from '@/features/islam/IslamPage';
import { usePrayerTimes } from '@/features/islam/PrayerTimes';
import { useHabitsCount } from '@/features/life/habits';
import { useMoneySummary } from '@/features/life/money';
import { useTodosOfToday } from '@/features/life/todos';
import { sumMacros, useFoodEntries } from '@/hooks/useNutrition';
import { useProfile } from '@/hooks/useProfile';
import { useTable } from '@/hooks/useTable';
import { usePrayerDay, useToday } from '@/hooks/useToday';
import { useWater } from '@/hooks/useWater';
import { useTodaySessions } from '@/hooks/useWorkouts';
import { cn } from '@/lib/cn';
import { locale, t, tn } from '@/lib/i18n';
import { PRAYERS } from '@/lib/islam';
import { hm, sleptMin } from '@/lib/life';
import { usePartnerStore } from '@/lib/partner';
import { nextCountdown } from '@/lib/plan';
import { dayLabel, dayTypeForDate } from '@/lib/split';

/** What a block says: a big value, a line under it, and (on the wide ones) a small picture of it. */
interface Live {
  value?: string;
  note: string;
  art?: ReactNode;
}
interface Block extends Live {
  to: string;
  label: string;
  icon: LucideIcon;
  color: string;
}

const INK = '#13141d';

/** One pill for each thing due, filled as you do them. */
function Pips({ done, of }: { done: number; of: number }) {
  if (of < 1 || of > 8) return null;
  return (
    <span className="flex h-9 gap-1">
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={cn('rounded-full transition-colors duration-300', of > 6 ? 'w-2' : 'w-2.5')} style={{ background: i < done ? INK : 'rgb(19 20 29 / 0.17)' }} />
      ))}
    </span>
  );
}

/** Today's water, as a glass that fills. */
function Glass({ ml, target }: { ml: number; target: number }) {
  const k = target > 0 ? Math.min(1, ml / target) : 0;
  return (
    <span className="relative block h-11 w-7 overflow-hidden rounded-[9px]" style={{ background: 'rgb(19 20 29 / 0.15)' }}>
      <span className="absolute inset-0 origin-bottom bg-[#1668c7] transition-transform duration-700" style={{ transform: `scaleY(${k})` }} />
    </span>
  );
}

/** A live line for each section, so a shortcut also says where you stand there. */
function useLive(): Record<string, Live> {
  const today = useToday();
  const prayerDay = usePrayerDay();
  const { data: profile } = useProfile();
  const { mine } = useIslamDay(prayerDay);
  const { times } = usePrayerTimes(prayerDay);
  const period = usePeriodToday(prayerDay);
  const todos = useTodosOfToday();
  const habits = useHabitsCount();
  const spent = useMoneySummary();
  const partner = usePartnerStore((s) => s.partner);
  const { data: nights = [] } = useTable('sleep_logs');
  const { data: countdowns = [] } = useTable('countdowns');
  const { data: food = [] } = useFoodEntries(today);
  const { data: ml = 0 } = useWater(today);
  const { data: sessions = [] } = useTodaySessions();

  const openTodos = todos.filter((x) => !x.done);
  const night = nights.find((n) => n.date === today);
  const soon = countdowns
    .map((c) => ({ c, days: nextCountdown(c, today).days }))
    .filter((x) => x.days >= 0)
    .sort((a, b) => a.days - b.days)[0];
  const kcal = Math.round(sumMacros(food).kcal);
  const n = (v: number) => v.toLocaleString(locale());
  const workout = profile ? dayTypeForDate(profile, new Date()) : null;
  // "JOD 4.36" is long for a big number: the code goes on the line under it. "$12" stays as it is.
  const code = /^([A-Z]{2,4})\s*(.+)$/.exec(spent);

  // The sky already shows the prayers, so with prayer times set this block is about the azkar of the hour.
  let islam: Live;
  if (period.on) islam = { note: t('Excused today') };
  else if (times) {
    const evening = new Date() >= times.asr;
    const read = Boolean(mine?.azkar?.[evening ? 'evening' : 'morning']);
    const Icon = read ? Check : evening ? Sunset : Sunrise;
    islam = {
      value: evening ? t('Evening') : t('Morning'),
      note: read ? t('azkar done') : t('azkar to read'),
      art: (
        <span className="grid size-10 place-items-center rounded-full" style={read ? { background: INK, color: 'var(--color-islam)' } : { background: 'rgb(19 20 29 / 0.13)' }}>
          <Icon size={20} strokeWidth={read ? 3 : 2.2} />
        </span>
      ),
    };
  } else {
    const prayed = PRAYERS.filter((p) => mine?.prayers?.[p.key]).length;
    islam = { value: `${prayed}/5`, note: t('prayers today'), art: <Pips done={prayed} of={5} /> };
  }

  return {
    '/plan': openTodos.length
      ? { value: n(openTodos.length), note: openTodos[0].todo.title, art: <Pips done={todos.length - openTodos.length} of={todos.length} /> }
      : todos.length
        ? { value: `${todos.length}/${todos.length}`, note: t('to-dos done'), art: <Pips done={todos.length} of={todos.length} /> }
        : { note: t('To-dos · Week') },
    '/health': night ? { value: hm(sleptMin(night)), note: t('slept last night') } : { note: t('Body · Sleep') },
    '/us': soon
      ? { value: soon.days ? tn(soon.days, '{n} day', '{n} days') : t('Today'), note: soon.c.title }
      : partner
        ? { value: partner.name, note: t('Together') }
        : { note: t('Together') },
    '/islam': islam,
    '/life': habits.due
      ? { value: `${habits.done}/${habits.due}`, note: t('habits done'), art: <Pips done={habits.done} of={habits.due} /> }
      : { note: t('Habits · Expenses') },
    '/life/money': code ? { value: code[2], note: t('{code} today', { code: code[1] }) } : { value: spent, note: t('today') },
    '/train': sessions.length
      ? { value: t('Done'), note: dayLabel(sessions[sessions.length - 1].day_type) }
      : workout
        ? { value: dayLabel(workout), note: t('today’s workout') }
        : { value: t('Rest'), note: t('no workout') },
    '/fuel': {
      value: n(kcal),
      note: profile?.kcal_target ? t('of {n} kcal', { n: n(profile.kcal_target) }) : t('kcal today'),
      art: <Glass ml={ml} target={profile?.water_target_ml ?? 4000} />,
    },
  };
}

// Solid colours, a step apart from each other where the app's own greens sit side by side here.
const COLOR: Record<string, string> = {
  '/islam': '#6fd6d2',
  '/fuel': 'var(--color-habit)',
};

/** Home's shortcuts: one tap to every section of the app (the tabs you haven't hidden, plus Train, Food and Expenses). */
export function QuickAccess() {
  const tabs = useTabs();
  const live = useLive();
  const items: Omit<Block, keyof Live>[] = [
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
  return (
    <section aria-label={t('Quick access')} className="grid grid-cols-12 gap-2">
      {visible.map(({ to, label, icon: Icon, color }, i) => {
        const { value, note, art } = { ...live[to] };
        // Rows of two, wide and narrow swapping sides; one left over takes the whole row.
        const alone = i === visible.length - 1 && i % 2 === 0;
        const wide = alone || i % 4 === 0 || i % 4 === 3;
        return (
          <Link
            key={to}
            to={to}
            className={cn('home-block press flex min-w-0 flex-col justify-between overflow-hidden rounded-[22px] px-3.5 py-2.5', alone ? 'col-span-12' : wide ? 'col-span-7' : 'col-span-5')}
            style={{
              // The same finish as the app's icon tiles: lit from the top corner, with a soft glow of its own colour.
              background: `linear-gradient(145deg, color-mix(in oklab, ${color} 62%, white), ${color} 65%)`,
              boxShadow: `0 12px 22px -12px ${color}, inset 0 1px 0 rgb(255 255 255 / 0.5)`,
              color: INK,
              animationDelay: `${60 + i * 35}ms`,
            }}
          >
            <span className="flex items-center gap-1.5">
              <Icon size={20} strokeWidth={2.2} className="-my-0.5 -ms-0.5 shrink-0" />
              <span className="truncate text-[14px] font-semibold leading-[1.15]">{label}</span>
            </span>
            <span className="flex items-end justify-between gap-2">
              <span className="min-w-0">
                {value && <span className="tabular block truncate text-[clamp(21px,6.7vw,26px)] font-bold leading-[1.08] tracking-[-0.03em]">{value}</span>}
                <span className="block truncate text-[13px] font-medium leading-[1.25]">{note}</span>
              </span>
              {wide && art && (
                <span aria-hidden className="shrink-0">
                  {art}
                </span>
              )}
            </span>
          </Link>
        );
      })}
    </section>
  );
}
