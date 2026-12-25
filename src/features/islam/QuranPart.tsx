/**
 * The wird's Quran part: how much you listened to, read and memorized today, in Mushaf units (verses, half a page,
 * pages, a quarter hizb, a hizb, a juz), and which surah / page. Done once anything is logged.
 */
import { Check, ChevronDown, Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { SURAHS } from '@/lib/islam';
import { mine as myRows, useTableActions } from '@/hooks/useTable';
import { toast } from '@/stores/toastStore';
import { amountAyahs, amountLine, amountPages, DEFAULT_UNIT, QURAN_UNITS, WIRD_QURAN, wirdQuranSet } from '@/lib/wird';
import type { IslamDay, QuranAmount, WirdQuran } from '@/types/db';

const surahName = (n: number) => `${SURAHS[n - 1]?.[1] ?? ''}`;

export function QuranPart({ mine, done, canWrite, update }: { mine: IslamDay | undefined; done: boolean; canWrite: boolean; update: (p: Partial<IslamDay>) => void }) {
  const [open, setOpen] = useState<WirdQuran | null>(null);
  const log = mine?.wirdQuranLog ?? {};
  const quran = useTableActions('quran');
  /** Memorizing from a surah also moves that surah on in the Quran memorization tracker. */
  const track = (surah: number | undefined, delta: number) => {
    if (!surah || !delta) return;
    const total = SURAHS[surah - 1]?.[2] ?? 0;
    const row = myRows('quran').find((r) => r.surah === surah);
    const before = row ? (row.status === 'memorized' ? total : row.ayahs) : 0;
    const ayahs = Math.max(0, Math.min(total, before + delta));
    if (!row && ayahs === 0) return;
    const status = ayahs >= total ? 'memorized' : 'learning';
    quran.put({ ...row, surah, status, ayahs, reviewed: row?.reviewed ?? null, updated_at: new Date().toISOString() });
    if (status === 'memorized' && row?.status !== 'memorized') toast.success(t('{name} memorized. ما شاء الله 🤍', { name: surahName(surah) }));
  };
  const set = (how: WirdQuran, a: QuranAmount) => {
    if (how === 'memorize') {
      const old = log.memorize;
      if (old?.surah === a.surah) track(a.surah, amountAyahs(a) - amountAyahs(old));
      else {
        track(old?.surah, -amountAyahs(old));
        track(a.surah, amountAyahs(a));
      }
    }
    update(wirdQuranSet(mine, how, a));
  };

  return (
    <div className={cn('rounded-xl p-3', done ? 'bg-islam/10' : 'bg-white/[0.04]')}>
      <div className="flex items-center gap-3">
        <span className="text-xl">📖</span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">{t('A part of the Quran')}</div>
          <div className="text-xs text-ink-3">{t('How much did you listen to, read or memorize?')}</div>
        </div>
        {done && <Check size={16} strokeWidth={3} className="text-islam" />}
      </div>

      <div className="mt-2.5 space-y-1.5">
        {WIRD_QURAN.map((q) => {
          const a = log[q.key];
          const legacy = !a && done && !mine?.wirdQuranLog && mine?.wirdQuran === q.key;
          const isOpen = open === q.key;
          return (
            <div key={q.key} className={cn('rounded-xl', a || legacy ? 'bg-islam/10 ring-1 ring-islam/30' : 'bg-white/[0.05]')}>
              <button
                type="button"
                disabled={!canWrite}
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : q.key)}
                className="press flex w-full items-center gap-3 px-3 py-2.5 text-start"
              >
                <span className="text-lg">{q.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {t(q.title)} <span className="ms-1 font-quran text-[13px] font-normal text-ink-3" lang="ar">{q.ar}</span>
                  </span>
                  {a ? (
                    <span className="block truncate text-xs font-medium text-islam">{amountLine(a, surahName)}</span>
                  ) : legacy ? (
                    <span className="block text-xs font-medium text-islam">{t('Done')}</span>
                  ) : (
                    <span className="block text-xs text-ink-3">{canWrite ? t('Tap to log how much') : '—'}</span>
                  )}
                </span>
                {canWrite && <ChevronDown size={16} className={cn('shrink-0 text-ink-3 transition-transform', isOpen && 'rotate-180')} />}
              </button>
              {isOpen && canWrite && <Editor how={q.key} value={a} onChange={(v) => set(q.key, v)} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Editor({ how, value, onChange }: { how: WirdQuran; value: QuranAmount | undefined; onChange: (a: QuranAmount) => void }) {
  const a: QuranAmount = value ?? { n: 0, unit: DEFAULT_UNIT[how] };
  const put = (patch: Partial<QuranAmount>) => {
    tick();
    const next = { ...a, ...patch };
    // Picking a unit (or a surah/page) with nothing counted yet counts one.
    if (!('n' in patch) && next.n === 0) next.n = 1;
    onChange(next);
  };
  const pages = amountPages(a);
  return (
    <div className="space-y-3 px-3 pb-3">
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
        {QURAN_UNITS.map((u) => (
          <button
            key={u.key}
            type="button"
            aria-pressed={a.unit === u.key}
            onClick={() => put({ unit: u.key })}
            className={cn('press shrink-0 rounded-full px-3 py-1.5 text-center', a.unit === u.key ? 'bg-islam text-bg' : 'bg-white/[0.07] text-ink-2')}
          >
            <span className="block font-quran text-[15px] leading-tight" lang="ar">
              {u.ar}
            </span>
            <span className="block text-[10px] font-semibold opacity-80">{t(u.one)}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <button type="button" aria-label={t('Less')} onClick={() => put({ n: Math.max(0, a.n - 1) })} className="press grid size-10 place-items-center rounded-full bg-white/[0.07]">
          <Minus size={16} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="tabular text-2xl font-semibold">{a.n}</div>
          <div className="text-xs text-ink-3">
            {t(a.n === 1 ? QURAN_UNITS.find((u) => u.key === a.unit)!.one : QURAN_UNITS.find((u) => u.key === a.unit)!.many)}
            {a.n > 0 && a.unit !== 'page' && pages >= 1 && ` · ≈ ${Math.round(pages * 10) / 10} ${t('pages')}`}
          </div>
        </div>
        <button type="button" aria-label={t('More')} onClick={() => put({ n: a.n + 1 })} className="press grid size-10 place-items-center rounded-full bg-islam text-bg">
          <Plus size={16} />
        </button>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <label className="min-w-0">
          <span className="mb-1 block text-[11px] font-semibold text-ink-3">{t('Surah')}</span>
          <select
            value={a.surah ?? ''}
            onChange={(e) => put({ surah: e.target.value ? Number(e.target.value) : undefined })}
            className="h-10 w-full rounded-xl bg-white/[0.07] px-2 text-sm text-ink outline-none"
          >
            <option value="">{t('Any / several')}</option>
            {SURAHS.map(([ar, en], i) => (
              <option key={i} value={i + 1}>
                {i + 1}. {en} · {ar}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-[11px] font-semibold text-ink-3">{t('From page')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={604}
            placeholder="1–604"
            value={a.page ?? ''}
            onChange={(e) => {
              const n = Math.round(Number(e.target.value));
              onChange({ ...a, n: a.n || 1, page: n >= 1 && n <= 604 ? n : undefined });
            }}
            className="tabular h-10 w-24 rounded-xl bg-white/[0.07] px-2 text-center text-sm text-ink outline-none"
          />
        </label>
      </div>
      {how === 'memorize' && <p className="text-[11px] text-ink-3">{t('Pick the surah and it moves on in your Quran memorization too.')}</p>}
      {a.n > 0 && (
        <button type="button" onClick={() => onChange({ n: 0, unit: a.unit })} className="text-xs font-semibold text-ink-3">
          {t('Clear')}
        </button>
      )}
    </div>
  );
}
