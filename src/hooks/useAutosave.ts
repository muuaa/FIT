import { useCallback, useEffect, useMemo, useRef } from 'react';

/**
 * Save-as-you-type: `queue(save)` runs the newest save shortly after typing stops, and at once when
 * you leave the screen, put the app away, or `key` (the day, week or note being written) changes.
 * Capture what to save, and where, in the callback: it may run after something else is on screen.
 */
export function useAutosave(delay: number, key: unknown) {
  const timer = useRef<number | undefined>(undefined);
  const waiting = useRef<(() => void) | null>(null);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const save = waiting.current;
    waiting.current = null;
    save?.();
  }, []);
  const queue = useCallback(
    (save: () => void) => {
      waiting.current = save;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, delay);
    },
    [flush, delay],
  );
  /** Something typed is still waiting to be saved. */
  const pending = useCallback(() => waiting.current !== null, []);
  useEffect(() => {
    const away = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', away);
    window.addEventListener('pagehide', flush);
    window.addEventListener('btflush', flush); // about to show your partner's data, where nothing can be saved
    return () => {
      document.removeEventListener('visibilitychange', away);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('btflush', flush);
      flush();
    };
  }, [flush, key]);
  return useMemo(() => ({ queue, flush, pending }), [queue, flush, pending]);
}
