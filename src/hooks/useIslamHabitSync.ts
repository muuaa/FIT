/** Keep religious habits and the Islam tab's ticks in step (see lib/islamHabits). */
import { useCallback } from 'react';
import { mine, useTableActions } from '@/hooks/useTable';
import { blankDay, islamHabit } from '@/lib/islamHabits';

/** After ticking a habit: tick the same thing in the Islam tab, if it's one of the linked ones. */
export function useHabitToIslam() {
  const islam = useTableActions('islam_days');
  return useCallback(
    (habitId: string, date: string, on: boolean) => {
      const h = islamHabit(habitId);
      if (!h) return;
      const row = mine('islam_days').find((r) => r.date === date);
      const { by: _by, ...base } = row ?? { ...blankDay(date), by: '' };
      void _by;
      if (h.get(base) === on) return;
      islam.put({ ...base, ...h.set(base, on), date, updated_at: new Date().toISOString() });
    },
    [islam],
  );
}
