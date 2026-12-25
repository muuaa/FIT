import { Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Trash2, Wallet } from 'lucide-react';
import { sendActivity } from '@/lib/activity';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { Button, IconButton } from '@/components/ui/Button';
import { DateField } from '@/components/ui/DatePicker';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { ProgressBar } from '@/components/ui/Progress';
import { Sheet } from '@/components/ui/Sheet';
import { Empty } from '@/components/ui/States';
import { useHomeSettings } from '@/hooks/useHome';
import { useTable, useTableActions } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { cn } from '@/lib/cn';
import { addMonths, relativeDay, todayISO } from '@/lib/date';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';
import { categoryEmoji, categoryOf, cycleDayOf, cycleDays, cycleFirst, cycleLabel, cycleLast, cycleOf, EXPENSE_CATEGORIES, money, sumAmount } from '@/lib/life';
import { uid } from '@/lib/localDb';
import { usePartnerStore } from '@/lib/partner';
import { usePeople, type Person } from '@/lib/people';
import { toast } from '@/stores/toastStore';
import type { Expense } from '@/types/db';
import { LimitLeft, LimitsCard } from './limits';
import { MonthStartFields } from './monthStart';

const ACCENT = 'var(--color-money)';

export function ExpenseSheet({ open, onClose, date }: { open: boolean; onClose: () => void; date: string }) {
  const actions = useTableActions('expenses');
  const home = useHomeSettings();
  const { data: all = [] } = useTable('expenses');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(date);
  const { me } = usePeople();
  const [seeded, setSeeded] = useState(false);
  if (open !== seeded) {
    setSeeded(open);
    if (open) {
      setAmount('');
      setNote('');
      setDay(date);
      // Start on the category used most recently.
      const last = [...all].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      setCategory(last ? categoryOf(last.category) : 'Food');
    }
  }
  const n = num(amount);
  const valid = n !== null && n > 0 && n < 1_000_000;
  const currency = home.currency;
  const save = () => {
    if (!valid) return;
    actions.insert({ id: uid(), date: day, amount: Math.round(n! * 100) / 100, category, note: note.trim(), by: me?.id, created_at: new Date().toISOString() });
    sendActivity('expense', { amount: money(n!, currency), what: note.trim() || category });
    toast.success(t('Added {amount}', { amount: money(n!, currency) }));
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('Add expense')}
      footer={
        <Button variant="primary" accent={ACCENT} size="lg" block disabled={!valid} onClick={save}>
          {t('Add')} {valid ? money(n!, currency) : ''}
        </Button>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="sr-only">{t('Amount')}</span>
          <div className="flex items-baseline justify-center gap-1 py-2">
            <span className="text-2xl font-semibold text-ink-3">{currency === 'USD' ? '$' : currency}</span>
            <input
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder="0"
              aria-label={t('Amount')}
              className="tabular w-40 bg-transparent text-center text-5xl font-bold text-ink outline-none placeholder:text-ink-3/50"
            />
          </div>
        </label>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-3">{t('Category')}</span>
          <div className="grid grid-cols-5 gap-1.5">
            {EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => setCategory(c.id)}
                className={cn(
                  'flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[10px] font-medium transition active:scale-95',
                  category === c.id ? 'bg-money/20 text-ink ring-2 ring-money' : 'bg-surface-2 text-ink-3',
                )}
              >
                <span className="text-xl">{c.emoji}</span>
                <span className="w-full truncate px-0.5">{t(c.id)}</span>
              </button>
            ))}
          </div>
        </div>
        <LimitLeft category={category} day={day} adding={valid ? n! : 0} />
        <Field label={t('Where / what')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Optional, e.g. Carrefour or lunch')} />
        {/* Not past this money month: Expenses can't show one that hasn't begun. */}
        <DateField label={t('Date')} value={day} onChange={setDay} max={cycleLast(cycleOf(todayISO(), home.month_start), home.month_start)} />
      </div>
    </Sheet>
  );
}

/** This month at a glance + quick add. Used on Today and the Life hub. */
export function MoneyToday() {
  const today = useToday();
  const { data: all = [] } = useTable('expenses');
  const home = useHomeSettings();
  const [open, setOpen] = useState(false);
  const start = home.month_start;
  const month = cycleOf(today, start);
  const currency = home.currency;
  const spentToday = sumAmount(all.filter((e) => e.date === today));
  const spentMonth = sumAmount(all.filter((e) => cycleOf(e.date, start) === month));
  const budget = home.monthly_budget;
  const { me, partner } = usePeople();
  const monthRows = all.filter((e) => cycleOf(e.date, start) === month);
  return (
    <div>
      <Link to="/life/money" className="press mb-2 flex items-end justify-between gap-2 rounded-xl">
        <div>
          <div className="tabular text-2xl font-bold">{money(spentToday, currency)}</div>
          <div className="text-xs text-ink-3">{t('today')}</div>
        </div>
        <div className="text-end">
          <div className="tabular text-sm font-semibold">{money(spentMonth, currency)}</div>
          <div className="text-xs text-ink-3">{budget ? t('of {budget} this month', { budget: money(budget, currency) }) : t('this month')}</div>
        </div>
      </Link>
      {budget > 0 && <ProgressBar value={spentMonth} max={budget} accent={spentMonth > budget ? 'var(--color-danger)' : ACCENT} className="mb-3" />}
      {me && partner && spentMonth > 0 && (
        <div className="mb-3 flex flex-wrap justify-end gap-x-3 gap-y-0.5 text-xs">
          {[me, partner].map((p) => (
            <span key={p.id} className="flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ background: p.color }} />
              <span className="text-ink-3">{p.name}</span>
              <span className="tabular font-semibold">{money(sumAmount(monthRows.filter((e) => e.by === p.id)), currency)}</span>
            </span>
          ))}
        </div>
      )}
      <Button data-write block variant="secondary" onClick={() => setOpen(true)}>
        <Plus size={16} /> {t('Add expense')}
      </Button>
      <ExpenseSheet open={open} onClose={() => setOpen(false)} date={today} />
    </div>
  );
}

/** Every month with spending in it, to jump straight to one, and the day the months start on. */
function MonthsSheet({
  open,
  onClose,
  all,
  start,
  current,
  month,
  currency,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  all: Expense[];
  start: number;
  current: string;
  month: string;
  currency: string;
  onPick: (month: string) => void;
}) {
  const viewing = usePartnerStore((s) => s.viewing);
  const months = useMemo(() => {
    const by = new Map<string, Expense[]>([[current, []]]);
    for (const e of all) {
      const m = cycleOf(e.date, start);
      if (m <= current) by.set(m, [...(by.get(m) ?? []), e]);
    }
    return [...by.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [all, start, current]);
  return (
    <Sheet open={open} onClose={onClose} title={t('Months')}>
      <ul className="overflow-hidden rounded-2xl bg-white/[0.035]">
        {months.map(([m, items]) => (
          <li key={m} className="border-b border-white/[0.04] last:border-0">
            <button
              type="button"
              aria-current={m === month || undefined}
              onClick={() => onPick(m)}
              className="press flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-start"
            >
              <span className="min-w-0 flex-1">
                <span className={cn('block', m === month && 'font-semibold text-money')}>{cycleLabel(m, start)}</span>
                <span className="block text-xs text-ink-3">
                  {items.length === 1 ? t('1 expense') : t('{n} expenses', { n: items.length })}
                </span>
              </span>
              <span className="tabular text-sm font-semibold">{money(sumAmount(items), currency)}</span>
              {m === month && <Check size={18} className="text-money" />}
            </button>
          </li>
        ))}
      </ul>
      {/* Your partner's view is read-only. */}
      {!viewing && (
        <div className="mt-5">
          <MonthStartFields accent={ACCENT} />
        </div>
      )}
    </Sheet>
  );
}

export function MoneyPage() {
  const today = useToday();
  const { data: all = [] } = useTable('expenses');
  const home = useHomeSettings();
  const start = home.month_start;
  const cur0 = cycleOf(today, start);
  const [picked, setMonth] = useState<string | null>(null);
  // A later start day can move the current month back: never sit on a month that hasn't begun.
  const month = picked && picked < cur0 ? picked : cur0;
  const [monthsOpen, setMonthsOpen] = useState(false);
  const actions = useTableActions('expenses');
  const { me, partner, who } = usePeople();
  // ?add=1 (the money widget's ＋): open straight on "Add expense".
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(() => params.get('add') === '1');
  useEffect(() => {
    if (params.get('add') !== '1') return;
    setOpen(true); // also when the page was already open
    setParams({}, { replace: true });
  }, [params, setParams]);
  const currency = home.currency;
  const budget = home.monthly_budget;
  const list = useMemo(
    () => all.filter((e) => cycleOf(e.date, start) === month).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)),
    [all, month, start],
  );
  const total = sumAmount(list);
  const byCat = EXPENSE_CATEGORIES.map((c) => ({ ...c, total: sumAmount(list.filter((e) => categoryOf(e.category) === c.id)) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
  const days = month === cur0 ? cycleDayOf(today, start) : cycleDays(month, start);
  const groups = new Map<string, typeof list>();
  for (const e of list) groups.set(e.date, [...(groups.get(e.date) ?? []), e]);
  // You, your partner and the two of you together (not while Quick hide is on: then it's only you).
  const totals: (Person & { total: number })[] =
    me && partner
      ? [
          ...[me, partner].map((p) => ({ ...p, total: sumAmount(list.filter((e) => e.by === p.id)) })),
          { id: 'us', name: t('Us'), color: 'var(--color-money)', total },
        ]
      : [];
  const left = budget - total;
  const daysLeft = cycleDays(month, start) - days;

  return (
    <>
      <PageHeader title={t('Expenses')} back="/life" />
      <div className="mb-4 flex items-center justify-between rounded-2xl bg-surface px-1 py-1">
        <IconButton label={t('Previous month')} onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft size={20} className="rtl:-scale-x-100" />
        </IconButton>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setMonthsOpen(true)}
          className="press flex h-10 min-w-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold"
        >
          <span className="truncate">{cycleLabel(month, start)}</span>
          <ChevronDown size={14} className="shrink-0 text-ink-3" />
        </button>
        <IconButton label={t('Next month')} disabled={month >= cur0} onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight size={20} className="rtl:-scale-x-100" />
        </IconButton>
      </div>
      <div className="space-y-3">
        <Card
          title={t('Spent')}
          icon={Wallet}
          accent={ACCENT}
          action={
            <button
              data-write
              type="button"
              aria-label={t('Add expense')}
              onClick={() => setOpen(true)}
              className="press -my-1.5 grid size-13 shrink-0 place-items-center rounded-[18px] text-bg"
              style={{
                background: `linear-gradient(145deg, color-mix(in oklab, ${ACCENT} 80%, white), ${ACCENT})`,
                boxShadow: `0 8px 20px -8px ${ACCENT}, inset 0 1px 0 rgb(255 255 255 / 0.4)`,
              }}
            >
              <Plus size={26} strokeWidth={2.6} />
            </button>
          }
        >
          <div className="tabular text-3xl font-bold">{money(total, currency)}</div>
          <div className="tabular text-xs text-ink-3">{t('about {n} a day', { n: money(Math.round((total / Math.max(1, days)) * 100) / 100, currency) })}</div>
          {budget > 0 ? (
            <>
              <ProgressBar value={total} max={budget} accent={left < 0 ? 'var(--color-danger)' : ACCENT} className="mt-3" />
              <p className={`tabular mt-1.5 text-xs ${left < 0 ? 'text-danger' : 'text-ink-3'}`}>
                {left >= 0
                  ? month === cur0 && daysLeft > 0
                    ? t('{left} left · {perDay} a day for {days} more days', {
                        left: money(left, currency),
                        perDay: money(Math.floor((left / daysLeft) * 100) / 100, currency),
                        days: daysLeft,
                      })
                    : t('{left} under budget', { left: money(left, currency) })
                  : t('{over} over budget', { over: money(-left, currency) })}
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-ink-3">
              {t('Set a monthly budget in')}{' '}
              <Link to="/settings" className="font-semibold text-money">
                {t('Settings')}
              </Link>
            </p>
          )}
          {totals.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {totals.map((p) => (
                <div key={p.id} className="min-w-0 rounded-2xl bg-white/[0.07] px-2 py-2" style={{ boxShadow: `inset 0 2px 0 ${p.color}` }}>
                  <div className="flex items-center gap-1.5 text-xs text-ink-3">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
                    <span className="truncate">{p.name}</span>
                  </div>
                  <div className="tabular mt-0.5 truncate text-[14.5px] font-bold tracking-[-0.02em]">{money(p.total, currency)}</div>
                  {p.id !== 'us' && total > 0 && <div className="tabular text-[11px] text-ink-3">{Math.round((p.total / total) * 100)}%</div>}
                </div>
              ))}
            </div>
          )}
          {byCat.length > 0 && (
            <ul className="mt-4 space-y-2">
              {byCat.map((c) => (
                <li key={c.id}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-ink-2">
                      {c.emoji} {t(c.id)}
                    </span>
                    <span className="tabular font-semibold">{money(c.total, currency)}</span>
                  </div>
                  <ProgressBar value={c.total} max={total} accent={ACCENT} className="h-1.5" />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <LimitsCard list={list} />

        <Card title={t('Expenses')} icon={Wallet} accent={ACCENT}>
          {list.length === 0 ? (
            <Empty icon={Wallet} title={t('Nothing spent this month')} />
          ) : (
            <div className="space-y-3">
              {[...groups.entries()].map(([d, items]) => (
                <div key={d}>
                  <div className="mb-1 flex justify-between text-xs text-ink-3">
                    <span>{relativeDay(d)}</span>
                    <span className="tabular">{money(sumAmount(items), currency)}</span>
                  </div>
                  <ul className="divide-y divide-line/60">
                    {items.map((e) => {
                      // While Quick hide is on everything here is yours: no names needed.
                      const p = partner ? who(e.by) : null;
                      return (
                        <li key={e.id} className="flex items-center gap-3 py-2">
                          <span className="text-xl">{categoryEmoji(e.category)}</span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{e.note || t(categoryOf(e.category))}</div>
                            <div className="flex items-center gap-1.5 text-xs text-ink-3">
                              {p && (
                                <span className="flex items-center gap-1 font-semibold" style={{ color: p.color }}>
                                  <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
                                  {p.name}
                                </span>
                              )}
                              {p && e.note && <span>·</span>}
                              {e.note && <span className="truncate">{t(categoryOf(e.category))}</span>}
                            </div>
                          </div>
                          <span className="tabular text-sm font-semibold">{money(e.amount, currency)}</span>
                          <IconButton label={t('Delete')} className="-me-2 size-9" onClick={() => actions.remove(e.id, t('Expense deleted'))}>
                            <Trash2 size={14} />
                          </IconButton>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <MonthsSheet
        open={monthsOpen}
        onClose={() => setMonthsOpen(false)}
        all={all}
        start={start}
        current={cur0}
        month={month}
        currency={currency}
        onPick={(m) => {
          setMonth(m);
          setMonthsOpen(false);
        }}
      />
      <ExpenseSheet open={open} onClose={() => setOpen(false)} date={month === cur0 ? today : cycleFirst(month, start)} />
    </>
  );
}

/** Spent today. With `max`, an amount longer than that many characters is rounded to whole units. */
export function useMoneySummary(max?: number): string {
  const today = useToday();
  const { data: all = [] } = useTable('expenses');
  const home = useHomeSettings();
  const sum = sumAmount(all.filter((e) => e.date === today));
  const exact = money(sum, home.currency);
  return max && exact.length > max ? money(Math.round(sum), home.currency) : exact;
}
