/**
 * Read the azkar in the app: the full Arabic text, its meaning and source, and a counter for each.
 * Tap the card (or the big button) to count; it moves on by itself when one is done, and ticks the
 * set off on the Islam page when you finish. Progress is saved for the day and synced, so your
 * partner sees how far you are.
 */
import { Check, Minus, RotateCcw, Type } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { Button, IconButton } from '@/components/ui/Button';
import { usePrayerDay } from '@/hooks/useToday';
import { tick } from '@/lib/alerts';
import { azkarFor, isReadable, type ReadableSet, type Zikr } from '@/lib/azkarTexts';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { AZKAR, PRAYERS, type PrayerKey } from '@/lib/islam';
import { toast } from '@/stores/toastStore';
import { useIslamDay } from './IslamPage';

const ACCENT = 'var(--color-islam)';
const SIZES = [20, 24, 29];
const pref = (k: string, d: string) => {
  try {
    return localStorage.getItem(`fit.azkar.${k}`) ?? d;
  } catch {
    return d;
  }
};
const setPref = (k: string, v: string) => {
  try {
    localStorage.setItem(`fit.azkar.${k}`, v);
  } catch {
    /* fine */
  }
};

export function AzkarPage() {
  const { set = '' } = useParams();
  const [params] = useSearchParams();
  const prayer = (PRAYERS.find((p) => p.key === params.get('p'))?.key ?? null) as PrayerKey | null;
  if (!isReadable(set)) return <PageHeader title={t('Azkar')} back="/islam" />;
  return <Reader set={set} prayer={set === 'prayer' ? (prayer ?? 'fajr') : null} />;
}

function Reader({ set, prayer }: { set: ReadableSet; prayer: PrayerKey | null }) {
  const day = usePrayerDay();
  const navigate = useNavigate();
  const { mine, update, canWrite } = useIslamDay(day);
  const list = azkarFor(set, prayer);
  const prefix = prayer ? `prayer-${prayer}` : set;
  const counts = mine?.counts ?? {};
  const countOf = (z: Zikr) => Math.min(z.count, counts[`${prefix}.${z.id}`] ?? 0);
  const doneOf = (z: Zikr) => countOf(z) >= z.count;
  const finished = list.every(doneOf);
  const active = list.find((z) => !doneOf(z)) ?? null;
  const total = list.reduce((a, z) => a + z.count, 0);
  const said = list.reduce((a, z) => a + countOf(z), 0);

  const [size, setSize] = useState(() => Number(pref('size', '1')));
  const [meaning, setMeaning] = useState(() => pref('meaning', '1') === '1');
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const announced = useRef(false);

  // Keep the zikr you're on in view.
  useEffect(() => {
    if (!active) return;
    refs.current[active.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const markSetDone = (nextCounts: Record<string, number>) => {
    if (announced.current) return;
    announced.current = true;
    tick();
    if (prayer) update({ counts: nextCounts, afterAzkar: { ...(mine?.afterAzkar ?? {}), [prayer]: true } });
    else update({ counts: nextCounts, azkar: { ...(mine?.azkar ?? {}), [set]: true, ...(set === 'morning' ? { wakeup: true } : {}) } });
    toast.success(t('{set} done ✓', { set: t(AZKAR[set].title) }));
  };

  const bump = (z: Zikr, by: number) => {
    if (!canWrite) return;
    const key = `${prefix}.${z.id}`;
    const next = Math.max(0, Math.min(z.count, (counts[key] ?? 0) + by));
    if (next === (counts[key] ?? 0)) return;
    tick();
    const nextCounts = { ...counts, [key]: next };
    if (by > 0 && list.every((x) => (x.id === z.id ? next : Math.min(x.count, nextCounts[`${prefix}.${x.id}`] ?? 0)) >= x.count)) return markSetDone(nextCounts);
    update({ counts: nextCounts });
  };

  const reset = () => {
    const next = { ...counts };
    for (const z of list) delete next[`${prefix}.${z.id}`];
    announced.current = false;
    if (prayer) update({ counts: next, afterAzkar: { ...(mine?.afterAzkar ?? {}), [prayer]: false } });
    else update({ counts: next, azkar: { ...(mine?.azkar ?? {}), [set]: false } });
  };

  const title = prayer ? t('After {prayer}', { prayer: t(PRAYERS.find((p) => p.key === prayer)!.label) }) : t(AZKAR[set].title);
  const fontPx = SIZES[size] ?? SIZES[1];

  return (
    <>
      <PageHeader
        title={title}
        subtitle={AZKAR[set].ar}
        back="/islam"
        right={
          <span className="flex gap-1">
            <IconButton
              label={t('Text size')}
              onClick={() => {
                const n = (size + 1) % SIZES.length;
                setSize(n);
                setPref('size', String(n));
              }}
            >
              <Type size={18} />
            </IconButton>
            {canWrite && said > 0 && (
              <IconButton label={t('Start over')} onClick={reset}>
                <RotateCcw size={17} />
              </IconButton>
            )}
          </span>
        }
      />
      {/* progress */}
      <div className="sticky top-0 z-10 -mx-4 mb-3 bg-bg/85 px-4 pb-2 pt-1 backdrop-blur">
        <div className="flex items-center justify-between text-xs text-ink-3">
          <span className="tabular">{t('{n} of {of}', { n: list.filter(doneOf).length, of: list.length })}</span>
          <button
            type="button"
            className="font-semibold text-ink-2"
            onClick={() => {
              setMeaning(!meaning);
              setPref('meaning', meaning ? '0' : '1');
            }}
          >
            {meaning ? t('Hide meaning') : t('Show meaning')}
          </button>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${(said / total) * 100}%`, background: ACCENT }} />
        </div>
      </div>

      <ol className="space-y-3 pb-40">
        {list.map((z, i) => {
          const c = countOf(z);
          const done = c >= z.count;
          const isActive = active?.id === z.id;
          return (
            <li
              key={z.id}
              ref={(el) => {
                refs.current[z.id] = el;
              }}
            >
              <div
                role="button"
                tabIndex={0}
                aria-label={t('Count {n} of {of}', { n: c, of: z.count })}
                onClick={() => !done && bump(z, 1)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (!done) bump(z, 1);
                  }
                }}
                className={cn(
                  'press block w-full select-none rounded-3xl border p-4 text-start transition',
                  done ? 'border-transparent bg-white/[0.025] opacity-55' : isActive ? 'border-islam/50 bg-islam/[0.07]' : 'border-white/[0.06] bg-surface',
                )}
              >
                <div className="mb-2 flex items-center gap-2 text-[11px] text-ink-3">
                  <span className="tabular grid size-5 place-items-center rounded-full bg-white/[0.06] text-[10px] font-semibold">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{z.source}</span>
                  {z.count > 1 && <span className="tabular font-semibold">×{z.count}</span>}
                </div>
                <p dir="rtl" lang="ar" className="font-quran whitespace-pre-line text-ink" style={{ fontSize: fontPx, lineHeight: 1.95 }}>
                  {z.ar}
                </p>
                {meaning && <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{t(z.en)}</p>}
                {meaning && z.virtue && <p className="mt-1.5 text-xs leading-relaxed text-islam/90">✦ {t(z.virtue)}</p>}
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full" style={{ width: `${(c / z.count) * 100}%`, background: ACCENT }} />
                  </div>
                  <span className={cn('tabular text-sm font-semibold', done ? 'text-islam' : 'text-ink-2')}>
                    {done ? <Check size={16} strokeWidth={3} /> : `${c}/${z.count}`}
                  </span>
                  {canWrite && c > 0 && (
                    <button
                      type="button"
                      aria-label={t('One less')}
                      onClick={(e) => {
                        e.stopPropagation();
                        announced.current = false;
                        bump(z, -1);
                      }}
                      className="press grid size-7 place-items-center rounded-full bg-white/[0.05] text-ink-3"
                    >
                      <Minus size={13} />
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {/* the big counter */}
      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-20 flex justify-center px-4">
        {finished ? (
          <div className="flex w-full max-w-md items-center gap-3 rounded-3xl border border-islam/40 bg-surface/95 p-3 backdrop-blur">
            <span className="grid size-11 place-items-center rounded-full bg-islam text-bg">
              <Check size={22} strokeWidth={3} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t('All done')}</span>
              <span className="block text-xs text-ink-3">{t('May Allah accept it from you.')}</span>
            </span>
            {/* Back to where you opened them from: Home or the Islam page */}
            <Button variant="secondary" size="sm" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/islam'))}>
              {t('Back')}
            </Button>
          </div>
        ) : (
          active &&
          canWrite && (
            <button
              type="button"
              onClick={() => bump(active, 1)}
              aria-label={t('Count')}
              className="press relative grid size-20 place-items-center rounded-full text-bg shadow-[0_10px_30px_-8px_var(--color-islam)]"
              style={{ background: ACCENT }}
            >
              <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90">
                <circle cx="40" cy="40" r="37" fill="none" stroke="rgba(0,0,0,0.18)" strokeWidth="4" />
                <circle
                  cx="40"
                  cy="40"
                  r="37"
                  fill="none"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={`${(countOf(active) / active.count) * 232.5} 232.5`}
                />
              </svg>
              <span className="tabular relative text-lg font-bold">
                {countOf(active)}
                <span className="text-xs font-semibold opacity-70">/{active.count}</span>
              </span>
            </button>
          )
        )}
      </div>
    </>
  );
}
