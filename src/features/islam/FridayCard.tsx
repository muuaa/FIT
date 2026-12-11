/**
 * Jumu'ah: Surah Al-Kahf and the Friday sunnahs. Shows on Friday, and from Maghrib on Thursday
 * (Friday begins at sunset, and Al-Kahf can be read from then). Ticks are saved on Friday's day.
 */
import { When, whenText } from '@/components/ui/When';
import { stampOf } from '@/lib/localDb';
import { BookOpen, Check } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { addDays, parseISODate } from '@/lib/date';
import { t } from '@/lib/i18n';
import { clock, usePrayerTimes } from './PrayerTimes';
import { useIslamDay } from './IslamPage';
import { useGoesToJumuah, useGoesToJumuahFor } from './jumuah';

const ACCENT = 'var(--color-islam)';
const SALAWAT_GOAL = 100;

/** The Friday to show (from Thursday's Maghrib to Friday's end), or null. */
export function useFridayDate(day: string): string | null {
  const wd = parseISODate(day).getDay();
  const thursday = usePrayerTimes(day);
  if (wd === 5) return day;
  if (wd !== 4) return null;
  // Thursday: from Maghrib (or 6 pm without a city).
  const from = thursday.times?.maghrib ?? new Date(parseISODate(day).getTime() + 18 * 3_600_000);
  return new Date() >= from ? addDays(day, 1) : null;
}

export function FridayCard({ friday }: { friday: string }) {
  const { mine, theirs, update, right, canWrite } = useIslamDay(friday);
  const pt = usePrayerTimes(friday);
  const f = mine?.friday ?? {};
  const salawat = mine?.counts?.['friday.salawat'] ?? 0;
  const set = (k: 'ghusl' | 'early' | 'salawat' | 'dua', v: boolean) => update({ friday: { ...f, [k]: v } });
  const lastHour = pt.times ? { from: new Date(pt.times.maghrib.getTime() - 60 * 60_000), to: pt.times.maghrib } : null;
  // Ghusl and going early are for those who attend Jumu'ah (Muslim 844), not women: see ./jumuah.
  const iGo = useGoesToJumuah();
  const theyGo = useGoesToJumuahFor(right?.id);
  const theirCount = [theirs?.kahf, theyGo && theirs?.friday?.ghusl, theyGo && theirs?.friday?.early, theirs?.friday?.salawat, theirs?.friday?.dua].filter(Boolean).length;
  const myCount = [mine?.kahf, iGo && f.ghusl, iGo && f.early, f.salawat, f.dua].filter(Boolean).length;
  const myTotal = iGo ? 5 : 3;
  const theirTotal = theyGo ? 5 : 3;

  const Row = ({ on, onTap, emoji, title, sub, path }: { on: boolean; onTap: () => void; emoji: string; title: string; sub?: string; path: string }) => (
    <button
      type="button"
      disabled={!canWrite}
      aria-pressed={on}
      onClick={() => {
        tick();
        onTap();
      }}
      className={cn('press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-start', on ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}
    >
      <span className="text-lg">{emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        {sub && <span className="block text-xs text-ink-3">{sub}</span>}
      </span>
      {on && <When row={mine} path={path} date={friday} className="text-islam" />}
      <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', on ? 'bg-islam text-bg' : 'border border-white/20')}>{on && <Check size={14} strokeWidth={3} />}</span>
    </button>
  );

  return (
    <Card title={t('Jumu’ah Mubarak')} icon={BookOpen} accent={ACCENT} action={<span className="tabular text-xs font-semibold text-ink-3">{myCount}/{myTotal}</span>}>
      {/* Al-Kahf */}
      <div className={cn('rounded-2xl p-3', mine?.kahf ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}>
        <div className="flex items-center gap-3">
          <span className="text-2xl">📖</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">
              {t('Surah Al-Kahf')} <span className="ms-1 font-quran text-sm font-normal text-ink-2" lang="ar">سورة الكهف</span>
            </span>
            <span className="block text-xs text-ink-3">{mine?.kahf && whenText(stampOf(mine, 'kahf'), friday) ? t('Read at {time}', { time: whenText(stampOf(mine, 'kahf'), friday) }) : t('Light for you between the two Fridays (al-Hakim).')}</span>
          </span>
          <button
            type="button"
            disabled={!canWrite}
            aria-pressed={Boolean(mine?.kahf)}
            aria-label={t('Read Al-Kahf')}
            onClick={() => {
              tick();
              update({ kahf: !mine?.kahf });
            }}
            className={cn('grid size-8 shrink-0 place-items-center rounded-full', mine?.kahf ? 'bg-islam text-bg' : 'border border-white/20')}
          >
            {mine?.kahf && <Check size={16} strokeWidth={3} />}
          </button>
        </div>
        <a href="https://quran.com/18" target="_blank" rel="noreferrer" className="press mt-2 flex h-9 items-center justify-center rounded-xl bg-white/[0.06] text-sm font-semibold text-ink-2">
          {t('Open Surah Al-Kahf')}
        </a>
      </div>

      <div className="mt-2 space-y-1.5">
        {/* salawat counter */}
        <button
          type="button"
          disabled={!canWrite}
          onClick={() => {
            tick();
            const n = salawat + 1;
            update({ counts: { ...(mine?.counts ?? {}), 'friday.salawat': n }, ...(n >= SALAWAT_GOAL && !f.salawat ? { friday: { ...f, salawat: true } } : {}) });
          }}
          className={cn('press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-start', f.salawat ? 'bg-islam/15 ring-1 ring-islam/60' : 'bg-white/[0.04]')}
        >
          <span className="text-lg">🤍</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{t('Salawat on the Prophet ﷺ')}</span>
            <span className="block text-xs text-ink-3">
              {f.salawat && whenText(stampOf(mine, 'friday.salawat'), friday) ? t('Reached at {time}', { time: whenText(stampOf(mine, 'friday.salawat'), friday) }) : t('Tap to count · send a lot today')}
            </span>
          </span>
          <span className="tabular text-sm font-semibold" style={{ color: f.salawat ? ACCENT : undefined }}>
            {salawat}/{SALAWAT_GOAL}
          </span>
        </button>
        {iGo && <Row on={Boolean(f.ghusl)} onTap={() => set('ghusl', !f.ghusl)} path="friday.ghusl" emoji="🚿" title={t('Ghusl, siwak & perfume')} sub={t('Clean, best clothes')} />}
        {iGo && <Row on={Boolean(f.early)} onTap={() => set('early', !f.early)} path="friday.early" emoji="🕌" title={t('Go early to Jumu’ah')} sub={pt.times ? t('Khutbah around {time}', { time: clock(pt.times.dhuhr) }) : t('And listen to the khutbah')} />}
        <Row
          on={Boolean(f.dua)}
          onTap={() => set('dua', !f.dua)}
          path="friday.dua"
          emoji="🤲"
          title={t('Du’a in the last hour')}
          sub={lastHour ? t('{from}–{to}, before Maghrib: the hour du’a is answered', { from: clock(lastHour.from), to: clock(lastHour.to) }) : t('The hour before Maghrib: the hour du’a is answered')}
        />
      </div>
      {right && (
        <p className="mt-3 rounded-2xl bg-white/[0.035] px-3 py-2 text-xs text-ink-3">
          {right.name}: {theirs?.kahf ? <span className="text-us">{t('Al-Kahf ✓')} {whenText(stampOf(theirs, 'kahf'), friday)}</span> : t('Al-Kahf not yet')} · {theirCount}/{theirTotal}
        </p>
      )}
    </Card>
  );
}
