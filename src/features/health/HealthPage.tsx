import { Activity, BedDouble, Droplets, Dumbbell, Flame, LineChart, Smile, Utensils } from 'lucide-react';
import { PageHeader } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/States';
import { Tile } from '@/components/ui/Tile';
import { Hero, Rings } from '@/components/ui/Hero';
import { useWater } from '@/hooks/useWater';
import { CalorieSummary } from '@/features/fuel/CalorieSummary';
import { WaterTracker } from '@/features/fuel/WaterTracker';
import { useHabitsSummary } from '@/features/life/habits';
import { useCheckInSummary } from '@/features/life/checkin';
import { useSleepSummary } from '@/features/life/sleep';
import { useFoodEntries, sumMacros } from '@/hooks/useNutrition';
import { useProfile } from '@/hooks/useProfile';
import { useToday } from '@/hooks/useToday';
import { parseISODate } from '@/lib/date';
import { useActiveWorkout } from '@/stores/workoutStore';
import { t } from '@/lib/i18n';
import { dayLabel, dayTypeForDate } from '@/lib/split';
import { SideBySide } from '@/features/us/Together';
import { CycleCard } from './cycle';

export function HealthPage() {
  const today = useToday();
  const { data: profile } = useProfile();
  const { data: food = [] } = useFoodEntries(today);
  const active = useActiveWorkout();
  // Read here, not inside the tiles below: those aren't drawn while the profile loads (switching person).
  const sleep = useSleepSummary();
  const habits = useHabitsSummary();
  const mood = useCheckInSummary();
  const kcal = Math.round(sumMacros(food).kcal);
  const scheduled = profile ? dayTypeForDate(profile, parseISODate(today)) : null;
  const train = active ? t('In progress') : scheduled ? dayLabel(scheduled) : t('Rest day');
  return (
    <>
      <PageHeader title={t('Health')} subtitle={t('Body · Food · Sleep · Mind')} />
      {!profile ? (
        <Spinner />
      ) : (
        <div className="space-y-3">
          <HealthHero kcal={kcal} kcalTarget={profile.kcal_target} waterTarget={profile.water_target_ml} train={train} />
          <div className="grid grid-cols-3 gap-2.5">
            <Tile to="/train" icon={Dumbbell} label={t('Training')} value={train} accent="var(--color-lift)" />
            <Tile to="/fuel" icon={Utensils} label={t('Nutrition')} value={`${kcal.toLocaleString()} kcal`} accent="var(--color-fuel)" />
            <Tile to="/life/sleep" icon={BedDouble} label={t('Sleep')} value={sleep} accent="var(--color-sleep)" />
            <Tile to="/life/habits" icon={Flame} label={t('Habits')} value={habits} accent="var(--color-habit)" />
            <Tile to="/life/mood" icon={Smile} label={t('Mood')} value={mood} accent="var(--color-mood)" />
            <Tile to="/progress" icon={LineChart} label={t('Progress')} value={t('Charts')} accent="var(--color-weight)" />
          </div>
          <SideBySide />
          <CycleCard />
          <Card title={t('Calories')} icon={Flame} accent="var(--color-fuel)">
            <CalorieSummary profile={profile} date={today} />
          </Card>
          <Card title={t('Water')} icon={Droplets} accent="var(--color-water)">
            <WaterTracker profile={profile} date={today} />
          </Card>
          <Card title={t('Cardio')} icon={Activity} accent="var(--color-cardio)">
            <p className="text-sm text-ink-3">{t('Log a run or jump rope with the ✚ button, or see your history in Progress.')}</p>
          </Card>
        </div>
      )}
    </>
  );
}

/** Today's body at a glance: food, water and habits as rings, with sleep and training beside them. */
function HealthHero({ kcal, kcalTarget, waterTarget, train }: { kcal: number; kcalTarget: number; waterTarget: number; train: string }) {
  const today = useToday();
  const { data: ml = 0 } = useWater(today);
  const habits = useHabitsSummary();
  const sleep = useSleepSummary();
  const [hDone, hDue] = (/^(\d+)\/(\d+)$/.exec(habits) ?? [0, 0, 0]).slice(1).map(Number);
  const rows = [
    { label: t('Food'), value: kcalTarget ? `${kcal.toLocaleString()} / ${kcalTarget.toLocaleString()}` : `${kcal.toLocaleString()} kcal`, color: 'var(--color-fuel)', v: kcal, max: kcalTarget || 1 },
    { label: t('Water'), value: `${(ml / 1000).toFixed(1)} / ${(waterTarget / 1000).toFixed(1)} L`, color: 'var(--color-water)', v: ml, max: waterTarget || 1 },
    { label: t('Habits'), value: habits, color: 'var(--color-habit)', v: hDone, max: hDue || 1 },
  ];
  return (
    <Hero from="#1d5846" to="#173f37" glow="rgb(98 224 173 / 0.2)">
      <div className="text-[12px] font-semibold text-white/75">{t('Today')}</div>
      <div className="mt-3 flex items-center gap-5">
        <Rings rings={rows.map((r) => ({ value: r.v, max: r.max, color: r.color }))} />
        <ul className="min-w-0 flex-1 space-y-2.5">
          {rows.map((r) => (
            <li key={r.label} className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white/80">
                <span className="size-2 rounded-full" style={{ background: r.color }} />
                {r.label}
              </div>
              <div className="tabular truncate text-[17px] font-bold tracking-[-0.01em]">{r.value}</div>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-white/[0.07] px-3 py-2">
          <div className="text-[11.5px] font-semibold text-white/75">{t('Sleep')}</div>
          <div className="tabular text-[15px] font-semibold">{sleep}</div>
        </div>
        <div className="rounded-2xl bg-white/[0.07] px-3 py-2">
          <div className="text-[11.5px] font-semibold text-white/75">{t('Training')}</div>
          <div className="truncate text-[15px] font-semibold">{train}</div>
        </div>
      </div>
    </Hero>
  );
}
