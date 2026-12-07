/**
 * Each person's own training split: their workout days (named however they like) and the weekday
 * each one falls on. A new account starts with none, so nobody gets someone else's program.
 */
import type { Profile, Split, SplitMode } from '@/types/db';
import { t } from './i18n';
import { currentNamespace, isViewingPartner } from './localDb';

/** The split the app used to give everyone: Thu, Fri, Sat, Mon, Tue. */
const LEGACY_WEEKDAYS = [4, 5, 6, 1, 2] as const;
const LEGACY: Record<SplitMode, string[]> = {
  'PPL-UL': ['push', 'pull', 'legs', 'upper', 'lower'],
  'UL-PPL': ['upper', 'lower', 'push', 'pull', 'legs'],
};
const BUILT_IN: Record<string, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper', lower: 'Lower' };

export function legacySplit(mode: SplitMode = 'PPL-UL'): Split {
  const week: (string | null)[] = Array(7).fill(null);
  LEGACY_WEEKDAYS.forEach((wd, i) => (week[wd] = LEGACY[mode][i]));
  return { days: ['push', 'pull', 'legs', 'upper', 'lower'].map((id) => ({ id, name: BUILT_IN[id] })), week };
}

export const EMPTY_SPLIT: Split = { days: [], week: Array(7).fill(null) };

// Mustafa's account had this split before splits were personal: it stays his until he changes it.
const LEGACY_OWNER = '97958d18-1cf4-4e34-9391-0898cb411afa';

// Names of workout days seen so far (so a session's day shows its name anywhere).
const names = new Map<string, string>();

/** The person's split (empty until they set one up). `owner`: whose profile it is (default: on screen). */
export function splitOf(p: Partial<Profile> | null | undefined, owner?: string): Split {
  if (!p) return EMPTY_SPLIT;
  const who = owner ?? (isViewingPartner() ? null : currentNamespace());
  const s = p.split ?? (who === LEGACY_OWNER ? legacySplit(p.split_mode ?? 'PPL-UL') : EMPTY_SPLIT);
  for (const d of s.days) names.set(d.id, d.name);
  return s;
}

/** Someone's workout day on a date from their profile (works for your partner's too). */
export function dayOf(p: Partial<Profile> | null | undefined, owner: string, date: Date): string | null {
  const s = splitOf(p, owner);
  const id = s.week[date.getDay()] ?? null;
  return id && s.days.some((d) => d.id === id) ? id : null;
}

/** Workout day scheduled on a date, or null (rest day / no split). */
export function dayTypeForDate(p: Profile | null | undefined, date: Date): string | null {
  const s = splitOf(p);
  const id = s.week[date.getDay()] ?? null;
  return id && s.days.some((d) => d.id === id) ? id : null;
}

/** Next scheduled workout day strictly after `from` (null if none is scheduled). */
export function nextTrainingDay(p: Profile | null | undefined, from: Date): { date: Date; dayType: string } | null {
  for (let i = 1; i <= 7; i++) {
    const d = new Date(from);
    d.setDate(d.getDate() + i);
    const id = dayTypeForDate(p, d);
    if (id) return { date: d, dayType: id };
  }
  return null;
}

/** A workout day's name. */
export function dayLabel(id: string): string {
  const name = names.get(id);
  if (name !== undefined) return name === BUILT_IN[id] ? t(name) : name;
  return BUILT_IN[id] ? t(BUILT_IN[id]) : t('Workout');
}
