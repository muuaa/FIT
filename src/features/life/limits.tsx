/** A monthly limit for each expense category, shared by the two of you like the budget. */
import { Plus, Target } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/Progress';
import { Sheet } from '@/components/ui/Sheet';
import { useHomeSettings } from '@/hooks/useHome';
import { useTable } from '@/hooks/useTable';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';
import { categoryOf, cycleOf, EXPENSE_CATEGORIES, money, sumAmount } from '@/lib/life';
import { usePrivacy } from '@/lib/privacy';
import type { Expense } from '@/types/db';

const ACCENT = 'var(--color-money)';
const round = (n: number) => Math.round(n * 100) / 100;
const spentOn = (list: Expense[], category: string) => sumAmount(list.filter((e) => categoryOf(e.category) === category));
const leftText = (left: number, currency: string) => (left >= 0 ? t('{left} left', { left: money(left, currency) }) : t('{over} over', { over: money(-left, currency) }));
const toneOf = (spent: number, limit: number) => (spent > limit ? 'var(--color-danger)' : spent >= limit * 0.9 ? 'var(--color-mood)' : ACCENT);

/** `list`: the month's expenses. */
export function LimitsCard({ list }: { list: Expense[] }) {
  const home = useHomeSettings();
  const [open, setOpen] = useState(false);
  const limits = home.category_limits ?? {};
  const rows = EXPENSE_CATEGORIES.filter((c) => limits[c.id] > 0).map((c) => ({ ...c, limit: limits[c.id], spent: spentOn(list, c.id) }));
  return (
    <Card title={t('Limits')} icon={Target} accent={ACCENT}>
      {rows.length > 0 ? (
        <ul className="mb-4 space-y-3.5">
          {rows.map((c) => {
            const tone = toneOf(c.spent, c.limit);
            return (
              <li key={c.id}>
                <div className="mb-1.5 flex items-baseline gap-2">
                  <span aria-hidden>{c.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-[15px] font-semibold">{t(c.id)}</span>{' '}
                    <span className="tabular text-xs text-ink-3">{t('{spent} of {limit}', { spent: c.spent.toLocaleString(), limit: money(c.limit, home.currency) })}</span>
                  </span>
                  <span className="tabular shrink-0 text-sm font-semibold" style={tone === ACCENT ? undefined : { color: tone }}>
                    {leftText(round(c.limit - c.spent), home.currency)}
                  </span>
                </div>
                <ProgressBar value={c.spent} max={c.limit} accent={tone} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-ink-3">{t('Set how much Food, Petrol or anything else can take each month, and see what’s left.')}</p>
      )}
      <Button data-write block variant="secondary" onClick={() => setOpen(true)}>
        {rows.length ? (
          t('Change limits')
        ) : (
          <>
            <Plus size={16} /> {t('Set limits')}
          </>
        )}
      </Button>
      <LimitsSheet open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

function LimitsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const home = useHomeSettings();
  const hiding = usePrivacy((s) => s.hidden); // Quick hide: nothing about a partner
  const [form, setForm] = useState<Record<string, string>>({});
  const [seeded, setSeeded] = useState(false);
  if (open !== seeded) {
    setSeeded(open);
    if (open) setForm(Object.fromEntries(Object.entries(home.category_limits ?? {}).map(([k, v]) => [k, String(v)])));
  }
  const values = EXPENSE_CATEGORIES.map((c) => ({ id: c.id, text: (form[c.id] ?? '').trim(), n: num(form[c.id] ?? '') }));
  const valid = values.every((v) => !v.text || (v.n !== null && v.n >= 0 && v.n < 1_000_000));
  const total = round(values.reduce((a, v) => a + (v.n ?? 0), 0));
  const save = () => {
    if (!valid) return;
    home.save({ category_limits: Object.fromEntries(values.filter((v) => v.n).map((v) => [v.id, round(v.n!)])) });
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('Monthly limits')}
      footer={
        <Button variant="primary" accent={ACCENT} size="lg" block disabled={!valid} onClick={save}>
          {t('Save')}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-ink-3">{hiding ? t('Leave one empty for no limit.') : t('Shared by both of you. Leave one empty for no limit.')}</p>
      <ul className="overflow-hidden rounded-2xl bg-white/[0.035]">
        {EXPENSE_CATEGORIES.map((c) => (
          <li key={c.id} className="border-b border-white/[0.04] last:border-0">
            <label className="flex min-h-12 items-center gap-3 px-4">
              <span className="text-xl" aria-hidden>
                {c.emoji}
              </span>
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{t(c.id)}</span>
              <input
                inputMode="decimal"
                value={form[c.id] ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, [c.id]: e.target.value.replace(/[^\d.,]/g, '') }))}
                placeholder="–"
                className="tabular h-12 w-24 bg-transparent text-end font-semibold text-ink outline-none placeholder:text-ink-3"
              />
              <span className="w-9 text-xs text-ink-3">{home.currency}</span>
            </label>
          </li>
        ))}
      </ul>
      {total > 0 && (
        <p className="tabular mt-3 text-sm text-ink-2">
          {home.monthly_budget > 0
            ? t('{total} in limits, out of a {budget} budget', { total: money(total, home.currency), budget: money(home.monthly_budget, home.currency) })
            : t('{total} in limits', { total: money(total, home.currency) })}
        </p>
      )}
    </Sheet>
  );
}

/** While adding an expense: what its category has left that month, this expense included. */
export function LimitLeft({ category, day, adding }: { category: string; day: string; adding: number }) {
  const home = useHomeSettings();
  const { data: all = [] } = useTable('expenses');
  const limit = home.category_limits?.[category];
  if (!limit) return null;
  const month = cycleOf(day, home.month_start);
  const spent = round(spentOn(all.filter((e) => cycleOf(e.date, home.month_start) === month), category) + adding);
  const tone = toneOf(spent, limit);
  return (
    <p className="tabular -mt-1 text-center text-sm font-semibold" style={{ color: tone === ACCENT ? 'var(--color-ink-2)' : tone }}>
      {adding > 0
        ? t('{category}: {left} after this', { category: t(category), left: leftText(round(limit - spent), home.currency) })
        : t('{category}: {left} this month', { category: t(category), left: leftText(round(limit - spent), home.currency) })}
    </p>
  );
}
