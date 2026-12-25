import { useEffect, useMemo, useRef, useState } from 'react';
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

/**
 * Today, for starting the pages afresh when a new day begins (the app was left open overnight). While
 * you're writing, or something is open on top of the page, it waits: at midnight a half-written journal
 * entry or form would vanish from under your fingers. It moves on once you're done or come back to the app.
 */
export function useSettledDay(today: string): string {
  const [day, setDay] = useState(today);
  const cameBack = useRef(0);
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === 'visible') cameBack.current = Date.now();
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  useEffect(() => {
    if (day === today) return;
    // Away and back: whatever was open is from yesterday.
    if (Date.now() - cameBack.current < 2000) return setDay(today);
    const busy = () => Boolean(document.activeElement?.matches('input, textarea') || document.querySelector('[role=dialog]'));
    const check = () => {
      if (document.visibilityState === 'visible' && !busy()) setDay(today);
    };
    const back = () => {
      if (document.visibilityState === 'visible') setDay(today);
    };
    check();
    const id = window.setInterval(check, 5_000);
    document.addEventListener('visibilitychange', back);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', back);
    };
  }, [day, today]);
  return day;
}
