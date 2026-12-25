/**
 * Revising what's memorized: how it went decides when a surah comes back. Easy waits longer each time (7, 14, 28,
 * then every 30 days), shaky comes back in 3 days, forgotten tomorrow. The gaps are the app's own, not from a source.
 */
import { addDays, toISODate } from './date';
import { SURAHS } from './islam';
import { stampOf } from './localDb';
import type { QuranProgress, ReviseGrade } from '@/types/db';

const FIRST_GAP = 7;
const LONGEST_GAP = 30;
/** A day's share: at most this many surahs, and about this many pages (one long surah can be a day by itself). */
const DAY_SURAHS = 5;
const DAY_PAGES = 4;

export function gapAfter(grade: ReviseGrade | undefined, every: number | undefined): number {
  if (grade === 'forgot') return 1;
  if (grade === 'shaky') return 3;
  if (grade === 'easy') return every ? Math.min(LONGEST_GAP, Math.max(FIRST_GAP, every * 2)) : FIRST_GAP;
  return every ?? FIRST_GAP;
}

type Revision = Pick<QuranProgress, 'reviewed' | 'grade' | 'every' | 'before'>;

/** Revised on `today`. A second answer the same day replaces the first. */
export function revised(row: QuranProgress | undefined, today: string, grade?: ReviseGrade): Revision {
  const before = row?.reviewed === today && row.before ? row.before : { reviewed: row?.reviewed ?? null, grade: row?.grade, every: row?.every };
  return { reviewed: today, grade, every: gapAfter(grade, before.every), before };
}

/** As it was before the last revision. */
export function unrevised(row: QuranProgress): Revision {
  return { reviewed: row.before?.reviewed ?? null, grade: row.before?.grade, every: row.before?.every, before: undefined };
}

export const versesOf = (r: QuranProgress) => (r.status === 'memorized' ? SURAHS[r.surah - 1][2] : Math.min(r.ayahs, SURAHS[r.surah - 1][2]));
const pagesOf = (r: QuranProgress) => (versesOf(r) * 604) / 6236;

/** The day it's due. Never revised: the day after it was last memorized from ('' = long ago, not known). */
export function dueDay(r: QuranProgress): string {
  if (r.reviewed) return addDays(r.reviewed, r.every ?? FIRST_GAP);
  const last = [stampOf(r, 'ayahs'), stampOf(r, 'status'), stampOf(r)].filter((x): x is string => Boolean(x)).sort().pop();
  return last ? addDays(toISODate(new Date(last)), 1) : '';
}

export interface ReviseDay {
  /** Today's share still to revise, most overdue first. */
  todo: QuranProgress[];
  /** Due as well, but more than a day's share. */
  waiting: QuranProgress[];
  done: QuranProgress[];
  upToDate: number;
  due: number;
  never: number;
}

/** One person's revision on a day, from their rows. */
export function reviseDay(rows: QuranProgress[], today: string): ReviseDay {
  const mine = rows.filter((r) => SURAHS[r.surah - 1] && versesOf(r) > 0);
  const isDone = (r: QuranProgress) => r.reviewed === today;
  const done = mine.filter(isDone).sort((a, b) => a.surah - b.surah);
  // The share is worked out from how the day began, so it stays the same while you go through it.
  const morning = new Map(mine.map((r) => [r.surah, dueDay(isDone(r) ? { ...r, ...unrevised(r) } : r)]));
  const wasDue = mine
    .filter((r) => morning.get(r.surah)! <= today)
    .sort((a, b) => morning.get(a.surah)!.localeCompare(morning.get(b.surah)!) || b.surah - a.surah);
  const share = new Set<number>();
  let pages = 0;
  for (const r of wasDue)
    if (!share.size || (share.size < DAY_SURAHS && pages + pagesOf(r) <= DAY_PAGES)) {
      share.add(r.surah);
      pages += pagesOf(r);
    }
  const due = wasDue.filter((r) => !isDone(r));
  const todo = due.filter((r) => share.has(r.surah));
  const waiting = due.filter((r) => !share.has(r.surah));
  const never = due.filter((r) => !r.reviewed).length;
  return { todo, waiting, done, never, due: due.length - never, upToDate: mine.length - due.length };
}
