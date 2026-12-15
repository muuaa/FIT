import { BarChart3, BookOpen, ChefHat, Flame, GraduationCap, Receipt, Sparkles, StickyNote, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Card';
import { Tile } from '@/components/ui/Tile';
import { Hero } from '@/components/ui/Hero';
import { useBillsSummary } from '@/features/admin/bills';
import { useChoresSummary } from '@/features/admin/chores';
import { useMealsSummary } from '@/features/admin/meals';
import { useNotesSummary } from '@/features/admin/notes';
import { t } from '@/lib/i18n';
import { HabitsToday, useHabitsSummary } from './habits';
import { useJournalSummary } from './journal';
import { useLearningSummary } from './learning';
import { useMoneySummary } from './money';
import { whose } from '@/lib/people';

function Tiles() {
  return (
    <div className="grid grid-cols-3 gap-2.5 md:grid-cols-4">
      <Tile to="/life/habits" icon={Flame} label={t('Habits')} value={useHabitsSummary()} accent="var(--color-habit)" />
      <Tile to="/life/learning" icon={GraduationCap} label={t('Learning')} value={useLearningSummary()} accent="var(--color-todo)" />
      <Tile to="/life/money" icon={Wallet} label={t('Money')} value={useMoneySummary()} accent="var(--color-money)" />
      <Tile to="/life/bills" icon={Receipt} label={t('Bills')} value={useBillsSummary()} accent="var(--color-money)" />
      <Tile to="/life/meals" icon={ChefHat} label={t('Meals')} value={useMealsSummary()} accent="var(--color-fuel)" />
      <Tile to="/life/chores" icon={Sparkles} label={t('Chores')} value={useChoresSummary()} accent="var(--color-steps)" />
      <Tile to="/life/journal" icon={BookOpen} label={t('Journal')} value={useJournalSummary()} accent="var(--color-journal)" />
      <Tile to="/life/notes" icon={StickyNote} label={t('Notes')} value={useNotesSummary()} accent="var(--color-lift)" />
      <Tile to="/life/insights" icon={BarChart3} label={t('Insights')} value={whose('Your week','{name}’s week')} accent="var(--color-accent)" />
    </div>
  );
}

export function LifePage() {
  return (
    <>
      <PageHeader title={t('Life')} subtitle={t('Home · Money · Mind')} />
      <div className="space-y-3">
        <LifeHero />
        <Tiles />
        <Card
          title={t('Habits today')}
          icon={Flame}
          accent="var(--color-habit)"
          action={
            <Link to="/life/habits" className="text-xs font-semibold text-habit">
              {t('All')}
            </Link>
          }
        >
          <HabitsToday />
        </Card>
      </div>
    </>
  );
}

/** Life at a glance: today's spending, habits and what's next at home. */
function LifeHero() {
  const spent = useMoneySummary();
  const habits = useHabitsSummary();
  const bills = useBillsSummary();
  const chores = useChoresSummary();
  const cells = [
    { to: '/life/money', label: t('Spent today'), value: spent },
    { to: '/life/habits', label: t('Habits'), value: habits },
    { to: '/life/bills', label: t('Bills'), value: bills },
    { to: '/life/chores', label: t('Chores'), value: chores },
  ];
  return (
    <Hero from="#241a3e" to="#3a2a3a" glow="rgb(255 216 110 / 0.22)">
      <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-white/65">{t('Today')}</div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {cells.map((c) => (
          <Link key={c.to} to={c.to} className="press rounded-2xl bg-white/[0.07] px-3 py-2.5">
            <div className="text-[11.5px] font-semibold text-white/65">{c.label}</div>
            <div className="tabular truncate text-[19px] font-bold tracking-[-0.01em]">{c.value}</div>
          </Link>
        ))}
      </div>
    </Hero>
  );
}
