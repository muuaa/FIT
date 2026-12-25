/**
 * Daily wird & duaa: tap a zikr to count it (100 each), and choose how you did your part of the Quran.
 * When all four are done, "Wird & duaa" is done (and its habit ticks).
 */
import { Check, HandHeart, Maximize2, RotateCcw, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { tick } from '@/lib/alerts';
import { useBackClose } from '@/lib/backClose';
import { cn } from '@/lib/cn';
import { language, t } from '@/lib/i18n';
import { QuranPart } from './QuranPart';
import { WIRD_DUAS, WIRD_KEYS, WIRD_TIMES, WIRD_ZIKR, wirdCountKey, wirdDoneCount, wirdDua, wirdSet } from '@/lib/wird';
import type { IslamDay } from '@/types/db';

type Patch = Partial<Omit<IslamDay, 'by' | 'date'>>;

export function WirdCard({
  mine,
  theirs,
  update,
  canWrite,
  partnerName,
}: {
  mine: IslamDay | undefined;
  theirs: IslamDay | undefined;
  update: (patch: Patch) => void;
  canWrite: boolean;
  partnerName?: string;
}) {
  const [focus, setFocus] = useState<(typeof WIRD_ZIKR)[number]['key'] | null>(null);
  const done = wirdDoneCount(mine);
  const all = done === WIRD_KEYS.length;
  const legacyAll = Boolean(mine?.wird && !mine.wirdItems);
  const count = (k: string) => mine?.counts?.[wirdCountKey(k as never)] ?? 0;
  const itemOn = (k: (typeof WIRD_KEYS)[number]) => legacyAll || Boolean(mine?.wirdItems?.[k]);

  const add = (k: (typeof WIRD_ZIKR)[number]['key']) => {
    if (!canWrite || itemOn(k)) return;
    const n = Math.min(WIRD_TIMES, count(k) + 1);
    const counts = { ...(mine?.counts ?? {}), [wirdCountKey(k)]: n };
    tick();
    if (n % 33 === 0 && n < WIRD_TIMES && navigator.vibrate) navigator.vibrate(25);
    if (n >= WIRD_TIMES) {
      if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
      update(wirdSet(mine, k, true, { counts }));
    } else update({ counts });
  };
  const toggle = (k: (typeof WIRD_KEYS)[number]) => {
    if (!canWrite) return;
    const on = !itemOn(k);
    tick();
    const counts = k === 'quran' ? undefined : { ...(mine?.counts ?? {}), [wirdCountKey(k)]: on ? WIRD_TIMES : 0 };
    update(wirdSet(mine, k, on, counts ? { counts } : {}));
  };
  const undo = (k: (typeof WIRD_ZIKR)[number]['key']) => {
    if (!canWrite || itemOn(k) || count(k) === 0) return;
    tick();
    update({ counts: { ...(mine?.counts ?? {}), [wirdCountKey(k)]: count(k) - 1 } });
  };
  const duaOn = (id: string) => legacyAll || Boolean(mine?.wirdDuas?.[id]) || (Boolean(mine?.wirdItems?.duaa) && !mine?.wirdDuas);
  const dua = (id: string) => {
    if (!canWrite) return;
    tick();
    update(wirdDua(mine, id, !duaOn(id)));
  };
  const fz = focus ? WIRD_ZIKR.find((z) => z.key === focus) : undefined;
  return (
    <>
    {fz && (
      <FocusCounter
        ar={fz.ar}
        title={t(fz.title)}
        n={itemOn(fz.key) ? WIRD_TIMES : count(fz.key)}
        done={itemOn(fz.key)}
        onCount={() => add(fz.key)}
        onUndo={() => undo(fz.key)}
        onClose={() => setFocus(null)}
      />
    )}
    <div className={cn('col-span-2 rounded-2xl p-3', all ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}>
      <div className="flex items-center gap-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-islam/15 text-islam"><HandHeart size={21} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{t('Wird & duaa')}</div>
          <div className="text-xs text-ink-3" lang="ar">
            الورد والدعاء
          </div>
        </div>
        <span className={cn('tabular text-xs font-semibold', all ? 'text-islam' : 'text-ink-3')}>{all ? t('Done') : `${done}/${WIRD_KEYS.length}`}</span>
        <span className={cn('grid size-6 place-items-center rounded-full', all ? 'bg-islam text-bg' : 'border border-white/20')}>{all && <Check size={14} strokeWidth={3} />}</span>
      </div>

      <div className="mt-3 space-y-2">
        {WIRD_ZIKR.map((z) => {
          const on = itemOn(z.key);
          const n = on ? WIRD_TIMES : count(z.key);
          return (
            <div key={z.key} className={cn('flex items-stretch gap-2 rounded-xl', on ? 'bg-islam/10' : 'bg-white/[0.04]')}>
              <button
                type="button"
                disabled={!canWrite || on}
                onClick={() => add(z.key)}
                aria-label={t('Count {name}: {n} of {of}', { name: t(z.title), n, of: WIRD_TIMES })}
                className="press flex min-w-0 flex-1 items-center gap-3 p-3 text-start"
              >
                                <span className="min-w-0 flex-1">
                  <span className="block font-quran text-[19px] leading-[1.7]" lang="ar">
                    {z.ar}
                  </span>
                  <span className="block truncate text-xs text-ink-3">{t(z.title)}</span>
                  <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/10">
                    <span className="block h-full rounded-full bg-islam transition-[width]" style={{ width: `${(n / WIRD_TIMES) * 100}%` }} />
                  </span>
                </span>
                <span className={cn('tabular shrink-0 text-sm font-semibold', on ? 'text-islam' : 'text-ink-2')}>
                  {n}
                  <span className="text-ink-3">/{WIRD_TIMES}</span>
                </span>
              </button>
              {canWrite && !on && (
                <button
                  type="button"
                  aria-label={t('Full screen: {name}', { name: t(z.title) })}
                  onClick={() => setFocus(z.key)}
                  className="press grid w-9 shrink-0 place-items-center text-ink-3"
                >
                  <Maximize2 size={16} />
                </button>
              )}
              {canWrite && (
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={on ? t('Start {name} again', { name: t(z.title) }) : t('Mark {name} done', { name: t(z.title) })}
                  onClick={() => toggle(z.key)}
                  className="press grid w-11 shrink-0 place-items-center"
                >
                  {on ? (
                    <RotateCcw size={15} className="text-ink-3" />
                  ) : (
                    <span className="grid size-6 place-items-center rounded-full border border-white/20" />
                  )}
                </button>
              )}
            </div>
          );
        })}

        <div className={cn('rounded-xl p-3', itemOn('duaa') ? 'bg-islam/10' : 'bg-white/[0.04]')}>
          <div className="flex items-center gap-3">
            <HandHeart size={20} className="shrink-0 text-islam" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold">{t('Duaa')}</div>
              <div className="text-xs text-ink-3">{t('Tick each one once you’ve said it')}</div>
            </div>
            <span className={cn('tabular text-sm font-semibold', itemOn('duaa') ? 'text-islam' : 'text-ink-3')}>
              {WIRD_DUAS.filter((x) => duaOn(x.id)).length}/{WIRD_DUAS.length}
            </span>
          </div>
          <div className="mt-2.5 space-y-2">
            {WIRD_DUAS.map((x) => {
              const on = duaOn(x.id);
              return (
                <button
                  key={x.id}
                  type="button"
                  disabled={!canWrite}
                  aria-pressed={on}
                  aria-label={x.ar}
                  onClick={() => dua(x.id)}
                  className={cn('press block w-full rounded-2xl px-3.5 pt-3 pb-2.5 text-start transition-colors', on ? 'bg-islam/12 ring-1 ring-islam/40' : 'bg-white/[0.045]')}
                >
                  <p lang="ar" dir="rtl" className={cn('font-quran text-[21px] leading-[1.9]', on ? 'text-ink-2' : 'text-ink')}>
                    {x.ar}
                  </p>
                  <span className="mt-1.5 flex items-end gap-3">
                    <span className="min-w-0 flex-1 text-xs leading-snug text-ink-3">
                      {language() !== 'ar' && x.meaning}
                      {x.source && <span className="ms-1.5 whitespace-nowrap rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">{x.source}</span>}
                    </span>
                    <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', on ? 'bg-islam text-bg' : 'border border-white/25')}>{on && <Check size={13} strokeWidth={3} />}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <QuranPart mine={mine} done={itemOn('quran')} canWrite={canWrite} update={update} />
      </div>

      {partnerName && (
        <div className={cn('mt-2 text-[11px]', wirdDoneCount(theirs) === WIRD_KEYS.length ? 'text-us' : 'text-ink-3')}>
          {partnerName} {wirdDoneCount(theirs) === WIRD_KEYS.length ? '✓' : `${wirdDoneCount(theirs)}/${WIRD_KEYS.length}`}
        </div>
      )}
    </div>
    </>
  );
}

/**
 * Full-screen counter: the zikr large in Amiri, a ring for the count, and the whole screen is the
 * button (a soft buzz at 33 and 66, a longer one at 100). Escape or ✕ closes; Undo takes one back.
 */
function FocusCounter({ ar, title, n, done, onCount, onUndo, onClose }: { ar: string; title: string; n: number; done: boolean; onCount: () => void; onUndo: () => void; onClose: () => void }) {
  useBackClose(true, onClose);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onCount();
      }
    };
    window.addEventListener('keydown', key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', key);
      document.body.style.overflow = overflow;
    };
  }, [onClose, onCount]);
  const r = 70;
  const c = 2 * Math.PI * r;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="animate-fade fixed inset-0 z-[70] flex flex-col bg-(--ground)">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(120% 55% at 50% -5%, color-mix(in oklab, var(--color-islam) 16%, transparent), transparent 65%)' }}
      />
      <div className="pt-safe relative flex h-[calc(4rem+var(--safe-top))] shrink-0 items-center justify-between px-3">
        <button type="button" onClick={onClose} aria-label={t('Close')} className="press grid size-11 place-items-center rounded-full text-ink-2">
          <X size={22} />
        </button>
        <span className="text-[15px] font-semibold text-ink-2">{title}</span>
        <span className="size-11" />
      </div>
      <button
        type="button"
        onClick={onCount}
        disabled={done}
        aria-label={t('Count {name}: {n} of {of}', { name: title, n, of: WIRD_TIMES })}
        className="relative flex flex-1 select-none flex-col items-center justify-center gap-8 px-6 active:bg-white/[0.015]"
      >
        <p lang="ar" dir="rtl" className="text-center font-quran text-[38px] leading-[1.8] text-ink">
          {ar}
        </p>
        <span className="relative grid size-44 place-items-center">
          <svg viewBox="0 0 160 160" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="80" cy="80" r={r} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="8" />
            <circle
              cx="80"
              cy="80"
              r={r}
              fill="none"
              stroke="var(--color-islam)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - n / WIRD_TIMES)}
              className="transition-[stroke-dashoffset] duration-300 ease-[var(--ease-spring)]"
            />
          </svg>
          <span className="text-center">
            <span key={n} className="animate-pop tabular block text-[52px] font-bold leading-none tracking-[-0.02em]">
              {done ? <Check size={52} strokeWidth={3} className="mx-auto text-islam" /> : n}
            </span>
            <span className="mt-1 block text-[13px] font-semibold text-ink-3">{done ? t('Done') : t('of {n}', { n: WIRD_TIMES })}</span>
          </span>
        </span>
        <span className="text-[13.5px] text-ink-3">{done ? t('Done') : t('Tap anywhere to count')}</span>
      </button>
      <div className="relative flex min-h-11 justify-center gap-3 px-4 pt-2" style={{ paddingBottom: 'calc(1.5rem + var(--safe-bottom))' }}>
        {!done && n > 0 && (
          <button type="button" onClick={onUndo} className="press flex h-11 items-center gap-2 rounded-full bg-white/[0.06] px-5 text-sm font-semibold text-ink-2">
            <Undo2 size={16} /> {t('Undo')}
          </button>
        )}
        {done && (
          <button type="button" onClick={onClose} className="press h-11 rounded-full bg-islam px-6 text-sm font-semibold text-bg">
            {t('Close')}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
