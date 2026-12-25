/** What to revise today, from what each of you has memorized: say how it went, and it comes back when it's due. */
import { Check, ChevronRight, RotateCcw, Sprout } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/Progress';
import { Empty } from '@/components/ui/States';
import { useTableActions, useTableEveryone } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { t, tn } from '@/lib/i18n';
import { SURAHS } from '@/lib/islam';
import { daysUntil } from '@/lib/plan';
import { reviseDay, revised, unrevised, versesOf } from '@/lib/revise';
import type { QuranProgress, ReviseGrade } from '@/types/db';
import { usePeople } from './IslamPage';

const ACCENT = 'var(--color-islam)';
const GRADES: { key: ReviseGrade; label: string }[] = [
  { key: 'forgot', label: 'Forgot' },
  { key: 'shaky', label: 'A bit shaky' },
  { key: 'easy', label: 'Easy' },
];

function useRevise() {
  const today = useToday();
  const { left, canWrite } = usePeople();
  const { data: rows = [] } = useTableEveryone('quran');
  const mine = rows.filter((r) => r.by === left?.id);
  return { today, canWrite, any: mine.length > 0, ...reviseDay(mine, today) };
}

/** "3 surahs to revise today": the way in, once something is memorized. */
export function ReviseLink({ className }: { className?: string }) {
  const { any, todo, done } = useRevise();
  if (!any) return null;
  return (
    <Link to="/islam/quran/revise" className={cn('press flex min-h-12 items-center gap-3 rounded-2xl bg-white/[0.07] px-3 py-2', className)}>
      <RotateCcw size={18} className="shrink-0 text-islam" aria-hidden />
      <span className="min-w-0 flex-1 text-sm font-semibold">
        {todo.length ? tn(todo.length, '{n} surah to revise today', '{n} surahs to revise today') : done.length ? t('Revised for today') : t('Nothing to revise today')}
      </span>
      {todo.length ? <ChevronRight size={16} className="text-ink-3 rtl:-scale-x-100" /> : <Check size={16} strokeWidth={3} className="text-islam" />}
    </Link>
  );
}

function agoText(r: QuranProgress, today: string): string {
  if (!r.reviewed) return t('Not revised yet');
  const n = daysUntil(today, r.reviewed);
  return n === 1 ? t('Last revised yesterday') : t('Last revised {n} days ago', { n });
}

function backText(r: QuranProgress): string {
  const n = r.every ?? 7;
  return n === 1 ? t('Comes back tomorrow') : t('Comes back in {n} days', { n });
}

export function RevisePage() {
  const { today, canWrite, any, todo, waiting, done, upToDate, due, never } = useRevise();
  const actions = useTableActions('quran');
  const [more, setMore] = useState(false);
  const put = (r: QuranProgress, patch: Partial<QuranProgress>) => {
    tick();
    actions.put({ ...r, ...patch, updated_at: new Date().toISOString() });
  };
  const row = (r: QuranProgress) => {
    const [ar, en, total] = SURAHS[r.surah - 1];
    const isDone = r.reviewed === today;
    return (
      <section key={r.surah} aria-label={en} className={cn('glass rounded-[26px] p-4', isDone && 'opacity-75')}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-semibold">{en}</h2>
            <p className="text-xs text-ink-3">
              {r.status === 'learning' && `${t('{n} of {of} verses', { n: versesOf(r), of: total })} · `}
              {isDone ? backText(r) : agoText(r, today)}
            </p>
          </div>
          <span className="shrink-0 font-quran text-[22px] leading-none" lang="ar">
            {ar}
          </span>
        </div>
        {canWrite && (
          <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={t('How did it go?')}>
            {GRADES.map((g) => {
              const on = isDone && r.grade === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  aria-pressed={on}
                  // Tapping the one that's on takes it back.
                  onClick={() => put(r, on ? unrevised(r) : revised(r, today, g.key))}
                  className={cn('press flex h-11 items-center justify-center gap-1 rounded-2xl text-[13.5px] font-semibold', on ? 'bg-islam text-bg' : 'bg-white/[0.08]')}
                >
                  {on && <Check size={14} strokeWidth={3} />} {t(g.label)}
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  };
  const holding = [
    { label: t('Up to date'), n: upToDate, color: ACCENT },
    { label: t('Due'), n: due, color: 'var(--color-money)' },
    { label: t('Not revised yet'), n: never, color: 'var(--color-us)' },
  ];
  const total = upToDate + due + never;
  return (
    <>
      <PageHeader
        title={t('Revise today')}
        back="/islam/quran"
        large
        subtitle={todo.length ? tn(todo.length, '{n} surah left', '{n} surahs left') : done.length ? t('Done for today') : t('Nothing due')}
      />
      <div className="space-y-3">
        {!any ? (
          <Card>
            <Empty icon={Sprout} title={t('Nothing memorized yet')}>
              {t('Mark a surah as learning or memorized, and it comes here when it’s time to revise it.')}
            </Empty>
          </Card>
        ) : (
          <>
            {canWrite && todo.length > 0 && <p className="px-1 text-sm text-ink-2">{t('Recite it, then say how it went.')}</p>}
            {todo.map(row)}
            {more && waiting.map(row)}
            {waiting.length > 0 && !more && (
              <Button block variant="secondary" onClick={() => setMore(true)}>
                {t('{n} more waiting', { n: waiting.length })}
              </Button>
            )}
            {done.length > 0 && <div className="px-1 pt-1 text-[12px] font-semibold text-ink-3">{t('Revised today')}</div>}
            {done.map(row)}
            <Card title={t('How it’s holding')} icon={Sprout} accent={ACCENT}>
              <div className="space-y-3">
                {holding.map((h) => (
                  <div key={h.label}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-medium">{h.label}</span>
                      <span className="tabular text-xs text-ink-3">{tn(h.n, '{n} surah', '{n} surahs')}</span>
                    </div>
                    <ProgressBar value={h.n} max={total} accent={h.color} />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-ink-3">{t('Easy ones wait longer each time, up to 30 days. Shaky ones come back in 3 days, forgotten ones tomorrow.')}</p>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
