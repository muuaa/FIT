/** Pure helpers for the Life modules (no storage, easy to reason about). */
import type { Expense, Habit, Repeat, Todo } from '@/types/db';
import { addDays, addMonths, monthLabel, parseISODate } from './date';
import { locale } from './i18n';

// ---------------------------------------------------------------- habits

// Days a habit is excused (a prayer habit on a period day): set by lib/excused.
let excused: (h: Habit, date: string) => boolean = () => false;
export function setExcusedCheck(fn: (h: Habit, date: string) => boolean): void {
  excused = fn;
}

export function habitDueOn(h: Habit, date: string): boolean {
  if (h.archived) return false;
  if (excused(h, date)) return false;
  if (date < h.created_at.slice(0, 10)) return false;
  return h.days.length === 0 || h.days.includes(parseISODate(date).getDay());
}

/**
 * Consecutive due days completed, counting back from today. Today only counts if it's done
 * (an unfinished today doesn't break the streak yet).
 */
export function habitStreak(h: Habit, done: Set<string>, today: string): number {
  let streak = 0;
  let d = today;
  for (let i = 0; i < 3660; i++) {
    if (habitDueOn(h, d) || done.has(d)) {
      if (done.has(d)) streak++;
      else if (d !== today) break;
    }
    if (d < h.created_at.slice(0, 10)) break;
    d = addDays(d, -1);
  }
  return streak;
}

export function bestStreak(h: Habit, done: Set<string>, today: string): number {
  let best = 0;
  let cur = 0;
  for (let d = h.created_at.slice(0, 10); d <= today; d = addDays(d, 1)) {
    if (done.has(d)) best = Math.max(best, ++cur);
    else if (habitDueOn(h, d) && d !== today) cur = 0;
  }
  return best;
}

export const HABIT_EMOJI = [
  '🎯', '💧', '📖', '🧘', '🚶', '🏃', '💪', '🥗', '🍎', '🚭',
  '🛏️', '🙏', '🧠', '✍️', '🎸', '🌞', '📵', '🧴', '💊', '🦷',
  '🕌', '📿', '🤲', '☕', '🍵', '🥛', '🍳', '🚴', '🏊', '⚽',
  '🧹', '🧺', '🪴', '🐾', '💰', '📚', '🎧', '🎨', '📷', '🧩',
  '💻', '📝', '📞', '❤️', '😊', '🌙', '⏰', '🚿', '🧖', '✨',
];

// ---------------------------------------------------------------- to-dos

export function repeatsOn(repeat: Repeat, start: string, date: string): boolean {
  if (date < start) return false;
  const wd = parseISODate(date).getDay();
  switch (repeat) {
    case 'daily':
      return true;
    case 'weekdays':
      return wd >= 1 && wd <= 5;
    case 'weekly':
      return wd === parseISODate(start).getDay();
    default:
      return date === start;
  }
}

export interface TodoItem {
  todo: Todo;
  done: boolean;
  overdue: boolean;
}

/**
 * To-dos for a day: one-offs planned that day, repeating ones due that day, and (on today only)
 * unfinished one-offs from earlier days, marked overdue.
 */
export function todosFor(todos: Todo[], doneKeys: Set<string>, date: string, today: string): TodoItem[] {
  const out: TodoItem[] = [];
  for (const t of todos) {
    if (t.repeat !== 'none') {
      if (t.date && repeatsOn(t.repeat, t.date, date)) out.push({ todo: t, done: doneKeys.has(`${t.id}|${date}`), overdue: false });
      continue;
    }
    if (t.date === date) out.push({ todo: t, done: Boolean(t.done_at), overdue: false });
    else if (date === today && t.date && t.date < today && !t.done_at) out.push({ todo: t, done: false, overdue: true });
  }
  return out.sort((a, b) => Number(a.done) - Number(b.done) || Number(b.overdue) - Number(a.overdue) || a.todo.created_at.localeCompare(b.todo.created_at));
}

// ---------------------------------------------------------------- sleep

/** Minutes between bedtime and wake time (HH:MM), crossing midnight when needed. */
export function sleepMinutes(bed: string, wake: string): number {
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  if ([bh, bm, wh, wm].some((n) => !Number.isFinite(n))) return 0;
  let mins = wh * 60 + wm - (bh * 60 + bm);
  if (mins <= 0) mins += 24 * 60;
  return mins;
}

type Stage = [number, number, number];
const ASLEEP_TYPES = new Set([2, 4, 5, 6]);

/**
 * Watch stages are saved in whole minutes, each one rounded down, so a night of 50 short stages
 * loses 15–20 minutes. Each stage really lasts until the next one starts (when they're back to
 * back), so the lengths are rebuilt from the start times: this matches the watch app (e.g. Samsung).
 */
export function fixStages(stages: Stage[] | undefined): Stage[] {
  const st = [...(stages ?? [])].sort((a, b) => a[1] - b[1]);
  return st.map(([type, from, len], i) => {
    const next = st[i + 1];
    const gap = next ? next[1] - (from + len) : null;
    return [type, from, gap !== null && gap >= 0 && gap <= 1 ? next[1] - from : len] as Stage;
  });
}

/** Asleep and awake minutes from the stages (null without real stages). */
export function stageSleep(l: { bed: string; wake: string; stages?: Stage[] }): { asleep: number; awake: number } | null {
  const st = fixStages(l.stages);
  if (!st.some(([ty]) => ASLEEP_TYPES.has(ty))) return null;
  const asleep = st.filter(([ty]) => ASLEEP_TYPES.has(ty)).reduce((a, [, , m]) => a + m, 0);
  return { asleep, awake: Math.max(0, sleepMinutes(l.bed, l.wake) - asleep) };
}

/** Minutes slept that night: from the watch's stages, else what it measured, else bed to wake. */
export function sleptMin(l: { bed: string; wake: string; asleep_min?: number; stages?: Stage[] }): number {
  const fromStages = stageSleep(l);
  if (fromStages) return fromStages.asleep;
  return l.asleep_min && l.asleep_min > 0 ? l.asleep_min : sleepMinutes(l.bed, l.wake);
}

export function hm(mins: number): string {
  const all = Math.round(mins); // first, so an average of 119.6 is 2h, not 1h 60m
  const h = Math.floor(all / 60);
  const m = all % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

// ---------------------------------------------------------------- money

export const EXPENSE_CATEGORIES: { id: string; emoji: string }[] = [
  { id: 'Food', emoji: '🍔' },
  { id: 'Beverages', emoji: '🥤' },
  { id: 'Groceries', emoji: '🛒' },
  { id: 'Transport', emoji: '🚗' },
  { id: 'Petrol', emoji: '⛽' },
  { id: 'Household', emoji: '🏠' },
  { id: 'Fitness', emoji: '🏋️' },
  { id: 'Health', emoji: '💊' },
  { id: 'Shopping', emoji: '🛍️' },
  { id: 'Bills', emoji: '🧾' },
  { id: 'Fun', emoji: '🎉' },
  { id: 'Gifts', emoji: '🎁' },
  { id: 'Charity', emoji: '🤲' },
  { id: 'Travel', emoji: '✈️' },
  { id: 'Other', emoji: '📦' },
];

/** Categories that got a new name. Saved expenses (and older apps and widgets) still carry the old one. */
const RENAMED_CATEGORIES: Record<string, string> = { Coffee: 'Beverages' };

/** The category an expense counts under today: renamed ones under their new name, unknown ones under Other. */
export function categoryOf(id: string | undefined): string {
  const now = RENAMED_CATEGORIES[id ?? ''] ?? id;
  return EXPENSE_CATEGORIES.find((c) => c.id === now)?.id ?? 'Other';
}

export function categoryEmoji(id: string): string {
  const now = categoryOf(id);
  return EXPENSE_CATEGORIES.find((c) => c.id === now)?.emoji ?? '📦';
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** Money months can start on any day (say the 15th, payday): 15 Dec – 14 Jan is the "2026-12" cycle. */
export const DEFAULT_MONTH_START = 15;
export function clampStart(start: number | undefined): number {
  const n = Math.round(Number(start ?? DEFAULT_MONTH_START));
  return Number.isFinite(n) ? Math.min(28, Math.max(1, n)) : DEFAULT_MONTH_START;
}
/** The cycle a date belongs to, named by the month it starts in (YYYY-MM). */
export function cycleOf(date: string, start: number): string {
  const m = date.slice(0, 7);
  return Number(date.slice(8, 10)) >= start ? m : addMonths(m, -1);
}
export function cycleFirst(cycle: string, start: number): string {
  return `${cycle}-${String(start).padStart(2, '0')}`;
}
export function cycleLast(cycle: string, start: number): string {
  return addDays(cycleFirst(addMonths(cycle, 1), start), -1);
}
function dayDiff(a: string, b: string): number {
  return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);
}
/** Days in the cycle, and which day of it a date is (1-based). */
export function cycleDays(cycle: string, start: number): number {
  return dayDiff(cycleFirst(cycle, start), cycleLast(cycle, start)) + 1;
}
export function cycleDayOf(date: string, start: number): number {
  return dayDiff(cycleFirst(cycleOf(date, start), start), date) + 1;
}
export function cycleLabel(cycle: string, start: number): string {
  if (start === 1) return monthLabel(cycle);
  const f = (iso: string, year: boolean) =>
    parseISODate(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
  const a = cycleFirst(cycle, start);
  const b = cycleLast(cycle, start);
  return `${f(a, a.slice(0, 4) !== b.slice(0, 4))} – ${f(b, true)}`;
}

export function sumAmount(list: Expense[]): number {
  return Math.round(list.reduce((a, e) => a + Number(e.amount), 0) * 100) / 100;
}

export function money(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
