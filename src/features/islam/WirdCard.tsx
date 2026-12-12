/**
 * Daily wird & duaa: tap a zikr to count it (100 each), and choose how you did your part of the Quran.
 * When all four are done, "Wird & duaa" is done (and its habit ticks).
 */
import { Check, RotateCcw } from 'lucide-react';
import { tick } from '@/lib/alerts';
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
  const duaOn = (id: string) => legacyAll || Boolean(mine?.wirdDuas?.[id]) || (Boolean(mine?.wirdItems?.duaa) && !mine?.wirdDuas);
  const dua = (id: string) => {
    if (!canWrite) return;
    tick();
    update(wirdDua(mine, id, !duaOn(id)));
  };
  return (
    <div className={cn('col-span-2 rounded-2xl p-3', all ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}>
      <div className="flex items-center gap-2">
        <span className="text-2xl">📿</span>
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
                <span className="text-xl">{z.emoji}</span>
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
            <span className="text-xl">🤲</span>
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
  );
}
