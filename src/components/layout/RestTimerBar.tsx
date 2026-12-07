import { Minus, Plus, Timer, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { useEffect, useRef } from 'react';
import { restFinishedAlert } from '@/lib/alerts';
import { formatClock } from '@/lib/format';
import { formatClockTime } from '@/components/ui/TimePicker';
import { useNow } from '@/hooks/useNow';
import { toast } from '@/stores/toastStore';
import { useRestStore } from '@/stores/workoutStore';

/** Global floating rest countdown. Always mounted so the alert fires on any tab. */
export function RestTimerBar() {
  const { endsAt, duration, extend, stop } = useRestStore();
  const now = useNow(endsAt !== null, 200);
  const firedFor = useRef<number | null>(null);

  const remaining = endsAt ? Math.max(0, (endsAt - now) / 1000) : 0;

  useEffect(() => {
    if (endsAt && now >= endsAt && firedFor.current !== endsAt) {
      firedFor.current = endsAt;
      // Only alert if the rest just ended. If the app was closed or in the background for a while,
      // reopening it should quietly clear the old timer rather than beep at you.
      if (now - endsAt < 15_000) {
        restFinishedAlert();
        toast.info(t('Rest over. Next set!'));
      }
      stop();
    }
  }, [endsAt, now, stop]);

  if (!endsAt) return null;
  const pct = duration > 0 ? (remaining / duration) * 100 : 0;

  const left = Math.ceil(remaining);
  const R = 19;
  const C = 2 * Math.PI * R;
  const ending = left <= 5;

  return (
    <div className="fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 px-3 pb-2 lg:bottom-4 lg:ps-64">
      <div
        role="timer"
        aria-label={t('Rest')}
        className="animate-fade relative mx-auto flex max-w-lg items-center gap-3 overflow-hidden glass-strong rounded-[26px] border-lift/25 py-2 ps-2 pe-2 shadow-[0_18px_40px_-18px_var(--color-lift)]"
      >
        <div className="relative grid size-12 shrink-0 place-items-center">
          <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90">
            <circle cx="24" cy="24" r={R} fill="none" stroke="currentColor" strokeWidth="4" className="text-white/[0.08]" />
            <circle
              cx="24"
              cy="24"
              r={R}
              fill="none"
              stroke="var(--color-lift)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct / 100)}
              className="transition-[stroke-dashoffset] duration-200 ease-linear"
            />
          </svg>
          <Timer size={17} className={ending ? 'animate-pulse text-lift' : 'text-lift'} />
        </div>
        <div className="min-w-0 flex-1">
          <div className={`tabular text-[26px] font-bold leading-none tracking-tight ${ending ? 'text-lift' : 'text-ink'}`}>{formatClock(left)}</div>
          <div className="mt-1 text-[11px] font-medium text-ink-3">
            {t('Rest')} · {t('ends {time}', { time: formatClockTime(new Date(endsAt)) })}
          </div>
        </div>
        <button
          type="button"
          aria-label={t('Subtract 15 seconds')}
          onClick={() => extend(-15)}
          className="press tabular flex h-11 items-center gap-0.5 rounded-2xl bg-white/[0.06] px-2.5 text-xs font-semibold text-ink-2"
        >
          <Minus size={12} />
          15
        </button>
        <button
          type="button"
          aria-label={t('Add 15 seconds')}
          onClick={() => extend(15)}
          className="press tabular flex h-11 items-center gap-0.5 rounded-2xl bg-white/[0.06] px-2.5 text-xs font-semibold text-ink-2"
        >
          <Plus size={12} />
          15
        </button>
        <button type="button" aria-label={t('Skip rest')} onClick={stop} className="press grid size-11 place-items-center rounded-2xl bg-lift text-bg">
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
