import { BarChart3, BookOpen, ChefHat, ChevronRight, Flame, GraduationCap, Receipt, Sparkles, StickyNote, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Card';
import { Tile } from '@/components/ui/Tile';
import { useBillsSummary } from '@/features/admin/bills';
import { useChoresSummary } from '@/features/admin/chores';
import { useMealsSummary } from '@/features/admin/meals';
import { useNotesSummary } from '@/features/admin/notes';
import { t } from '@/lib/i18n';
import { HabitsToday } from './habits';
import { useJournalSummary } from './journal';
import { useLearningSummary } from './learning';
import { MoneyToday } from './money';
import { whose } from '@/lib/people';

/** Everything else in Life, one tap away. */
function Tiles() {
  return (
    // Two full rows, four and three, like the boxes on Home.
    <div className="grid grid-cols-12 gap-2 *:col-span-4 *:nth-[-n+4]:col-span-3">
      <Tile to="/life/bills" icon={Receipt} label={t('Bills')} value={useBillsSummary()} accent="var(--color-money)" />
      <Tile to="/life/meals" icon={ChefHat} label={t('Meals')} value={useMealsSummary()} accent="var(--color-fuel)" />
      <Tile to="/life/chores" icon={Sparkles} label={t('Chores')} value={useChoresSummary()} accent="var(--color-steps)" />
      <Tile to="/life/learning" icon={GraduationCap} label={t('Learning')} value={useLearningSummary()} accent="var(--color-todo)" />
      <Tile to="/life/journal" icon={BookOpen} label={t('Journal')} value={useJournalSummary()} accent="var(--color-journal)" />
      <Tile to="/life/notes" icon={StickyNote} label={t('Notes')} value={useNotesSummary()} accent="var(--color-lift)" />
      <Tile to="/life/insights" icon={BarChart3} label={t('Insights')} value={whose('Your week','{name}’s week')} accent="var(--color-accent)" />
    </div>
  );
}

/** Life opens on what you use every day: your habits and your expenses. The rest sits below. */
export function LifePage() {
  return (
    <>
      <PageHeader title={t('Life')} subtitle={t('Habits · Expenses')} />
      <div className="space-y-3">
        <Card title={t('Habits today')} icon={Flame} accent="var(--color-habit)" action={<OpenLink to="/life/habits" />}>
          <HabitsToday />
        </Card>
        <Card title={t('Expenses')} icon={Wallet} accent="var(--color-money)" action={<OpenLink to="/life/money" />}>
          <MoneyToday />
        </Card>
        <div className="px-1 pt-1 text-[12px] font-semibold text-ink-3">{t('More in Life')}</div>
        <Tiles />
      </div>
    </>
  );
}

function OpenLink({ to }: { to: string }) {
  return (
    <Link to={to} className="flex h-9 items-center gap-0.5 rounded-xl px-2 text-xs font-semibold text-ink-2 active:bg-surface-2">
      {t('Open')} <ChevronRight size={14} className="rtl:-scale-x-100" />
    </Link>
  );
}
