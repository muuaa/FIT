import { useEffect, useMemo, useState } from 'react';
import { todayISO } from '@/lib/date';
import { useProfile } from '@/hooks/useProfile';
import { prayerDay } from '@/lib/prayerTimes';

/**
 * Today's local date (YYYY-MM-DD) that updates when the calendar day changes, including when the app
 * is brought back to the foreground the next morning. Without this, an installed PWA left open overnight
 * keeps logging to yesterday.
 */
export function useToday(): string {
  return useClockDate(todayISO);
}

/** A date worked out from the clock, kept up to date (checks every 30 s and when the app comes back). */
function useClockDate(get: () => string): string {
  const [value, setValue] = useState(get);
  useEffect(() => {
    const check = () => setValue((prev) => {
      const now = get();
      return now === prev ? prev : now;
    });
    check();
    const id = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('btday', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('btday', check);
    };
  }, [get]);
  return value;
}

/**
 * The prayer day: runs from Fajr to the next Fajr (at your prayer place), so prayers after
 * midnight count for the day you're still in.
 */
export function usePrayerDay(): string {
  const { data: profile } = useProfile();
  const place = profile?.prayer_place ?? null;
  const method = profile?.prayer_method;
  const hanafi = Boolean(profile?.asr_hanafi);
  const key = `${place?.lat},${place?.lng},${method},${hanafi}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const get = useMemo(() => () => prayerDay(new Date(), place, method, hanafi), [key]);
  return useClockDate(get);
}
