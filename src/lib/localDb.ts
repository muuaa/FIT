/**
 * On-device database. Every table is a JSON array in localStorage.
 *  - Signed out / local-only builds: keys are `fit.v1.<table>` (the original layout).
 *  - Signed in: keys are `fit.v1.u.<userId>.<table>`, so two accounts on one device never mix.
 * Every write is reported to `onLocalChange` listeners (the cloud sync engine) as row-level
 * upserts/deletes. Rows pulled from the cloud are applied with `applyRemote`, which does not
 * report back, so nothing echoes.
 * If storage is blocked (private window, sandboxed preview) the app keeps working in memory
 * for the session and `storageAvailable` reports false so the UI can warn.
 */
import { t } from './i18n';
import type {
  Bill,
  Chore,
  Note,
  PlannedMeal,
  CalEvent,
  Countdown,
  FocusSession,
  Goal,
  Routine,
  RoutineLog,
  Attachment,
  CheckIn,
  Expense,
  Habit,
  HabitLog,
  JournalEntry,
  Measurement,
  SleepLog,
  Todo,
  TodoDone,
  BodyweightLog,
  CardioLog,
  Exercise,
  FoodEntry,
  Profile,
  SavedMeal,
  SetLog,
  Supplement,
  WorkoutSession,
  WeekReview,
  Wish,
  IslamDay,
  QuranProgress,
  Pic,
  LearningItem,
  DayAnswer,
  PeriodDay,
  CycleDay,
} from '@/types/db';

export interface WaterDay {
  date: string;
  ml: number;
}
/** Joint settings for the two of you (one row, id 'main'). */
export interface HomeSettings {
  id: 'main';
  monthly_budget: number;
  currency: string;
  /** Old shared money month start: no longer used (each person has their own, in their profile). */
  month_start?: number;
  /** Day each person's money month starts on, by user id. Kept here so either of you can set both. */
  month_starts?: Record<string, number>;
  /** Monthly spending limit of a category, by its id (missing = no limit). */
  category_limits?: Record<string, number>;
}

export interface SupplementLog {
  supplement_id: string;
  date: string;
  taken_at: string;
}

/** A reminder ticked off in Home's list on a day: which of its times, or '*' for the whole day. */
export interface ReminderTick {
  reminder_id: string;
  date: string;
  times: string[];
}

export interface Tables {
  exercises: Exercise;
  workout_sessions: WorkoutSession;
  set_logs: SetLog;
  food_entries: FoodEntry;
  saved_meals: SavedMeal;
  water_days: WaterDay;
  supplements: Supplement;
  supplement_logs: SupplementLog;
  bodyweight_logs: BodyweightLog;
  cardio_logs: CardioLog;
  sleep_logs: SleepLog;
  checkins: CheckIn;
  measurements: Measurement;
  habits: Habit;
  habit_logs: HabitLog;
  todos: Todo;
  todo_done: TodoDone;
  expenses: Expense;
  journal: JournalEntry;
  attachments: Attachment;
  home_settings: HomeSettings;
  events: CalEvent;
  countdowns: Countdown;
  goals: Goal;
  routines: Routine;
  routine_logs: RoutineLog;
  focus_sessions: FocusSession;
  bills: Bill;
  meal_plan: PlannedMeal;
  chores: Chore;
  notes: Note;
  reviews: WeekReview;
  answers: DayAnswer;
  wishes: Wish;
  islam_days: IslamDay;
  quran: QuranProgress;
  pics: Pic;
  learning: LearningItem;
  period_days: PeriodDay;
  cycle_days: CycleDay;
  reminder_ticks: ReminderTick;
}
export type TableName = keyof Tables;

export const TABLE_NAMES: TableName[] = [
  'exercises',
  'workout_sessions',
  'set_logs',
  'food_entries',
  'saved_meals',
  'water_days',
  'supplements',
  'supplement_logs',
  'bodyweight_logs',
  'cardio_logs',
  'sleep_logs',
  'checkins',
  'measurements',
  'habits',
  'habit_logs',
  'todos',
  'todo_done',
  'expenses',
  'journal',
  'attachments',
  'home_settings',
  'events',
  'countdowns',
  'goals',
  'routines',
  'routine_logs',
  'focus_sessions',
  'bills',
  'meal_plan',
  'chores',
  'notes',
  'reviews',
  'answers',
  'wishes',
  'islam_days',
  'quran',
  'pics',
  'learning',
  'period_days',
  'cycle_days',
  'reminder_ticks',
];

const BASE = 'fit.v1.';
let PREFIX = BASE;
let currentUser: string | null = null;
const memory = new Map<string, string>();

function probeStorage(): boolean {
  try {
    const k = `${BASE}__probe`;
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export const storageAvailable = probeStorage();

// ---------------------------------------------------------------- partner view (read-only)

let viewOnly = false;
let savedPrefix = BASE;
let viewPerson: string | null = null;

/**
 * Tables both people share (one joint copy, in `household_records`). Everything else is personal and
 * lives in `records` under the user's id (readable, not writable, by the partner).
 */
export const JOINT_TABLES = new Set<string>([
  'todos', 'todo_done', 'expenses', 'home_settings', 'events', 'countdowns', 'goals', 'bills', 'meal_plan', 'chores',
  'habits', 'habit_logs', 'journal', 'reviews', 'wishes', 'islam_days', 'quran', 'pics', 'learning', 'answers',
]);

/** Shared tables where each row belongs to one of us (`by`): your habit ticks, your journal entry. */
export const PERSON_TABLES = new Set<string>(['habit_logs', 'journal', 'reviews', 'islam_days', 'quran', 'answers']);

/** Whose rows the screens show: the partner's while viewing them, otherwise the signed-in user's. */
export function personId(): string {
  return (viewOnly ? viewPerson : currentUser) ?? 'local';
}

export class ViewOnlyError extends Error {}

export const viewOnlyMessage = () => t("You're looking at your partner's data. Switch back to yourself to make changes.");

function guardWrite(): void {
  if (viewOnly) throw new ViewOnlyError(viewOnlyMessage());
}

export function isViewingPartner(): boolean {
  return viewOnly;
}

/** Show someone else's data (kept in memory only). Every write is refused until exitView(). */
export function enterView(tables: Partial<Record<TableName, unknown[]>>, profile: Partial<Profile> | null, person: string): void {
  if (!viewOnly) savedPrefix = PREFIX;
  viewOnly = true;
  viewPerson = person;
  PREFIX = `${BASE}view.`;
  cache.clear();
  for (const t of TABLE_NAMES) cache.set(t, (tables[t] ?? []) as unknown[]);
  profileCache = { ...DEFAULT_PROFILE, ...(profile ?? {}), id: 'local' };
}

export function exitView(): void {
  if (!viewOnly) return;
  viewOnly = false;
  viewPerson = null;
  PREFIX = savedPrefix;
  cache.clear();
  profileCache = null;
}

function readRaw(key: string): string | null {
  if (viewOnly) return null;
  if (storageAvailable) {
    try {
      return localStorage.getItem(PREFIX + key);
    } catch {
      /* fall through to memory */
    }
  }
  return memory.get(PREFIX + key) ?? null;
}

function writeRaw(key: string, value: string): void {
  guardWrite();
  memory.set(PREFIX + key, value);
  if (!storageAvailable) return;
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch (e) {
    throw new Error(
      e instanceof DOMException && e.name === 'QuotaExceededError'
        ? 'Device storage is full. Export a backup and clear old data.'
        : 'Could not save to this device.',
    );
  }
}

function removeRaw(key: string): void {
  memory.delete(PREFIX + key);
  if (!storageAvailable) return;
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

const cache = new Map<string, unknown[]>();

export function uid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function all<T extends TableName>(t: T): Tables[T][] {
  if (!cache.has(t)) {
    let rows: Tables[T][] = [];
    try {
      const raw = readRaw(t);
      if (raw) rows = JSON.parse(raw) as Tables[T][];
    } catch {
      rows = [];
    }
    cache.set(t, Array.isArray(rows) ? rows : []);
  }
  return cache.get(t) as Tables[T][];
}

// ---------------------------------------------------------------- change tracking (for sync)

/** Tables with at most one row per day, keyed by that date. */
const DATE_KEYED = new Set<TableName>(['water_days', 'bodyweight_logs', 'sleep_logs', 'checkins', 'period_days', 'cycle_days']);

/** Stable id of a row within its table (some tables are keyed by date rather than an id). */
export function rowKey<T extends TableName>(t: T, row: Tables[T]): string {
  if (DATE_KEYED.has(t)) return (row as { date: string }).date;
  if (t === 'journal') {
    const r = row as JournalEntry;
    return `${r.date}|${r.by}`;
  }
  if (t === 'answers') {
    const r = row as DayAnswer;
    return `${r.date}|${r.by}`;
  }
  if (t === 'islam_days') {
    const r = row as IslamDay;
    return `${r.date}|${r.by}`;
  }
  if (t === 'quran') {
    const r = row as QuranProgress;
    return `${r.surah}|${r.by}`;
  }
  if (t === 'reviews') {
    const r = row as WeekReview;
    return `${r.week}|${r.by}`;
  }
  if (t === 'supplement_logs') {
    const r = row as SupplementLog;
    return `${r.supplement_id}|${r.date}`;
  }
  if (t === 'habit_logs') {
    const r = row as HabitLog;
    return `${r.habit_id}|${r.date}|${r.by}`;
  }
  if (t === 'routine_logs') {
    const r = row as RoutineLog;
    return `${r.routine_id}|${r.date}`;
  }
  if (t === 'reminder_ticks') {
    const r = row as ReminderTick;
    return `${r.reminder_id}|${r.date}`;
  }
  if (t === 'todo_done') {
    const r = row as TodoDone;
    return `${r.todo_id}|${r.date}`;
  }
  return (row as { id: string }).id;
}

export interface RowChange {
  tbl: TableName | 'profile';
  row_id: string;
  data: unknown | null; // null = deleted
}

type ChangeListener = (changes: RowChange[]) => void;
const changeListeners = new Set<ChangeListener>();

export function onLocalChange(l: ChangeListener): () => void {
  changeListeners.add(l);
  return () => void changeListeners.delete(l);
}

function emit(changes: RowChange[]): void {
  if (changes.length) changeListeners.forEach((l) => l(changes));
}

function diff<T extends TableName>(t: T, prev: Tables[T][], next: Tables[T][]): RowChange[] {
  const before = new Map(prev.map((r) => [rowKey(t, r), r]));
  const out: RowChange[] = [];
  for (const r of next) {
    const k = rowKey(t, r);
    const old = before.get(k);
    before.delete(k);
    // Unchanged rows keep their object identity (map/filter), so most rows skip the deep compare.
    if (old === r || (old && JSON.stringify(old) === JSON.stringify(r))) continue;
    out.push({ tbl: t, row_id: k, data: r });
  }
  for (const k of before.keys()) out.push({ tbl: t, row_id: k, data: null });
  return out;
}

function commit<T extends TableName>(t: T, rows: Tables[T][]): void {
  const prev = all(t);
  writeRaw(t, JSON.stringify(rows));
  cache.set(t, rows);
  emit(diff(t, prev, rows));
}

/** Replace a whole table (reported to sync as row changes). */
export function replaceTable<T extends TableName>(t: T, rows: Tables[T][]): void {
  commit(t, rows);
}

export interface RemoteRow {
  tbl: string;
  row_id: string;
  /** null = deleted */
  data: unknown | null;
}

/**
 * Apply rows that came from the cloud, saving each table once (a new phone gets thousands at a time).
 * Does not notify change listeners. Returns how many really changed something: every pull fetches the
 * last few minutes again, and those rows are usually already here.
 */
export function applyRemote(changes: RemoteRow[]): number {
  if (viewOnly) return 0;
  let changed = 0;
  const byTable = new Map<TableName, RemoteRow[]>();
  for (const c of changes) {
    if (c.tbl === 'profile') changed += applyProfile(c.data);
    else if ((TABLE_NAMES as string[]).includes(c.tbl)) {
      // (anything else is a table from a newer app version)
      const t = c.tbl as TableName;
      if (!byTable.has(t)) byTable.set(t, []);
      byTable.get(t)!.push(c);
    }
  }
  for (const [t, list] of byTable) {
    const rows = new Map(all(t).map((r) => [rowKey(t, r), r]));
    let n = 0;
    for (const { row_id, data } of list) {
      const old = rows.get(row_id);
      if (data === null) n += Number(rows.delete(row_id));
      else if (!old || JSON.stringify(old) !== JSON.stringify(data)) {
        rows.set(row_id, data as Tables[TableName]);
        n++;
      }
    }
    if (!n) continue;
    const next = [...rows.values()];
    writeRaw(t, JSON.stringify(next));
    cache.set(t, next);
    changed += n;
  }
  return changed;
}

function applyProfile(data: unknown | null): number {
  const was = readRaw('profile');
  const now = data === null ? null : JSON.stringify(data);
  if (was === now) return 0;
  if (now === null) removeRaw('profile');
  else writeRaw('profile', now);
  profileCache = null;
  return 1;
}

/** Every row on this device, as changes (used to upload legacy data into a new account). */
export function snapshot(): RowChange[] {
  const out: RowChange[] = [];
  for (const t of TABLE_NAMES) for (const r of all(t)) out.push({ tbl: t, row_id: rowKey(t, r), data: r });
  const p = readRaw('profile');
  if (p) out.push({ tbl: 'profile', row_id: 'local', data: { ...DEFAULT_PROFILE, ...JSON.parse(p), id: 'local' } });
  return out;
}

// ---------------------------------------------------------------- accounts

/**
 * Switch storage to a signed-in user's space, back to the original local space (null), or to an
 * empty throwaway space while signed out ('signed-out'), so nothing written then can be mistaken
 * for pre-account data later.
 */
export function setNamespace(userId: string | null | 'signed-out'): void {
  currentUser = userId === 'signed-out' ? null : userId;
  PREFIX = userId === 'signed-out' ? `${BASE}signedout.` : userId ? `${BASE}u.${userId}.` : BASE;
  cache.clear();
  profileCache = null;
}

export function currentNamespace(): string | null {
  return currentUser;
}

/** Raw value in this user's space that isn't a table (sync cursor, outbox, flags). */
export function readKey(key: string): string | null {
  return readRaw(`__${key}`);
}
export function writeKey(key: string, value: string): void {
  writeRaw(`__${key}`, value);
}
export function removeKey(key: string): void {
  removeRaw(`__${key}`);
}

/** Whether an account's data has been loaded on this phone before (whoever's space is open now). */
export function hasDataOf(userId: string): boolean {
  try {
    return localStorage.getItem(`${BASE}u.${userId}.__synced`) === '1';
  } catch {
    return false;
  }
}

/** Data saved before accounts existed (the original `fit.v1.<table>` keys), if any. */
export function readLegacy(): { tables: Partial<Record<TableName, unknown[]>>; profile: Partial<Profile> | null } | null {
  if (!storageAvailable) return null;
  const tables: Partial<Record<TableName, unknown[]>> = {};
  let found = false;
  for (const t of TABLE_NAMES) {
    try {
      const raw = localStorage.getItem(BASE + t);
      if (!raw) continue;
      const rows = JSON.parse(raw);
      if (Array.isArray(rows) && rows.length) {
        tables[t] = rows;
        found = true;
      }
    } catch {
      /* skip unreadable table */
    }
  }
  let profile: Partial<Profile> | null = null;
  try {
    const raw = localStorage.getItem(BASE + 'profile');
    profile = raw ? JSON.parse(raw) : null;
  } catch {
    profile = null;
  }
  // A profile alone (just opened the app once) isn't worth migrating; real entries are.
  return found ? { tables, profile } : null;
}

/** After migrating, keep one copy of the old data aside (just in case) and clear the old keys. */
export function retireLegacy(): void {
  if (!storageAvailable) return;
  try {
    const copy: Record<string, string> = {};
    for (const k of [...TABLE_NAMES, 'profile', 'meta']) {
      const v = localStorage.getItem(BASE + k);
      if (v !== null) copy[k] = v;
    }
    // Keep the first copy: it's the one with the real pre-account data.
    if (!localStorage.getItem(`${BASE}legacy-backup`))
      localStorage.setItem(`${BASE}legacy-backup`, JSON.stringify({ saved_at: new Date().toISOString(), data: copy }));
    for (const k of [...TABLE_NAMES, 'profile', 'meta']) localStorage.removeItem(BASE + k);
  } catch {
    /* best effort */
  }
}

// ---------------------------------------------------------------- when things happened

/**
 * Every tick, check or change you make stamps the moment it happened on that row, under `at`:
 * `at[path]` is when that field was last turned on or changed (e.g. `prayers.fajr`, `azkar.morning`,
 * `done[]2` for routine step 2), `at._` when the row was first made (a ticked habit). Turning a
 * check off clears its time. Water also keeps each add: `at['ml~']` = [[time, ml added], …].
 * Only your own edits stamp; rows that arrive from the cloud keep the times they were made with.
 */
export type Stamps = Record<string, string | [string, number][]>;
const NO_STAMP = new Set(['at', 'before', 'updated_at', 'created_at', 'counts', 'stages', 'hr', 'taken_at', 'done_at', 'started_at', 'ended_at']);
const NO_STAMP_TABLES = new Set<TableName>(['sleep_logs', 'exercises', 'saved_meals']);
const LOGGED: Partial<Record<TableName, string[]>> = { water_days: ['ml'], islam_days: ['pages', 'tasbih'] };

function leaves(v: unknown, path: string, out: Map<string, unknown>, depth = 0): void {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (depth === 0 && NO_STAMP.has(k)) continue;
      leaves(x, path ? `${path}.${k}` : k, out, depth + 1);
    }
  } else if (Array.isArray(v)) {
    if (v.every((x) => x === null || typeof x !== 'object')) for (const x of v) out.set(`${path}[]${String(x)}`, true);
  } else out.set(path, v);
}

function stampRow<T>(t: TableName, old: T | undefined, row: T, now: string): T {
  if (NO_STAMP_TABLES.has(t) || !row || typeof row !== 'object') return row;
  const before = new Map<string, unknown>();
  const after = new Map<string, unknown>();
  if (old) leaves(old, '', before);
  leaves(row, '', after);
  const base = ((row as { at?: Stamps }).at ?? (old as { at?: Stamps } | undefined)?.at ?? {}) as Stamps;
  const at: Stamps = { ...base };
  let changed = false;
  if (!old && !at._) {
    at._ = now;
    changed = true;
  }
  for (const [k, v] of after) {
    const was = before.get(k);
    if (was === v) continue;
    if (!old && typeof v === 'string' && !k.includes('.')) continue; // a new row's ids, date, note: `_` covers them
    if (v === false || v === null || v === undefined || v === '' || v === 0) {
      if (k in at) delete at[k];
    } else at[k] = now;
    if (typeof v === 'number' && (LOGGED[t] ?? []).includes(k)) {
      const d = v - (typeof was === 'number' ? was : 0);
      if (d) at[`${k}~`] = [...((Array.isArray(at[`${k}~`]) ? at[`${k}~`] : []) as [string, number][]), [now, d] as [string, number]].slice(-40);
    }
    changed = true;
  }
  for (const [k, was] of before)
    if (!after.has(k) && was && k in at) {
      delete at[k];
      changed = true;
    }
  return changed ? ({ ...row, at } as T) : row;
}

/** Stamp the rows that changed between `prev` and `next` (your own edits). */
function stamped<T extends TableName>(t: T, prev: Tables[T][], next: Tables[T][]): Tables[T][] {
  if (NO_STAMP_TABLES.has(t)) return next;
  const now = new Date().toISOString();
  const before = new Map(prev.map((r) => [rowKey(t, r), r]));
  return next.map((r) => {
    const old = before.get(rowKey(t, r));
    return old === r ? r : stampRow(t, old, r, now);
  });
}

/** When a field on a row was ticked or changed (ISO), if known. */
export function stampOf(row: unknown, path = '_'): string | null {
  const v = (row as { at?: Stamps } | null | undefined)?.at?.[path];
  return typeof v === 'string' ? v : null;
}

/** Each amount added to a logged number (e.g. water), with when. */
export function stampLog(row: unknown, path: string): [string, number][] {
  const v = (row as { at?: Stamps } | null | undefined)?.at?.[`${path}~`];
  return Array.isArray(v) ? v : [];
}

export function insert<T extends TableName>(t: T, row: Tables[T]): Tables[T] {
  const prev = all(t);
  commit(t, stamped(t, prev, [...prev, row]));
  return row;
}

export function update<T extends TableName>(
  t: T,
  match: (r: Tables[T]) => boolean,
  patch: Partial<Tables[T]>,
): void {
  const prev = all(t);
  commit(t, stamped(t, prev, prev.map((r) => (match(r) ? { ...r, ...patch } : r))));
}

export function remove<T extends TableName>(t: T, match: (r: Tables[T]) => boolean): void {
  commit(
    t,
    all(t).filter((r) => !match(r)),
  );
}

/** Replace the row matching `match`, or insert it. */
export function upsert<T extends TableName>(t: T, row: Tables[T], match: (r: Tables[T]) => boolean): void {
  const rows = all(t);
  const idx = rows.findIndex(match);
  commit(t, stamped(t, rows, idx === -1 ? [...rows, row] : rows.map((r, i) => (i === idx ? row : r))));
}

// ---------------------------------------------------------------- profile

export const DEFAULT_PROFILE: Profile = {
  id: 'local',
  display_name: '',
  // Food targets start empty: each person sets their own.
  kcal_target: 0,
  protein_target_g: 0,
  carbs_target_g: 0,
  fat_target_g: 0,
  water_target_ml: 4000,
  bottle_ml: 800,
  water_step_ml: 250,
  split_mode: 'PPL-UL',
  default_rest_seconds: 90,
  sleep_target_h: 8,
  monthly_budget: 0,
  currency: 'USD',
  language: 'en',
  today_cards: ['habits', 'routines', 'water', 'money', 'checkin', 'weight'],
  activity_prefs: {},
};

let profileCache: Profile | null = null;

export function getProfile(): Profile {
  if (profileCache) return profileCache;
  if (viewOnly) return DEFAULT_PROFILE;
  let stored: Partial<Profile> | null = null;
  try {
    const raw = readRaw('profile');
    stored = raw ? (JSON.parse(raw) as Partial<Profile>) : null;
  } catch {
    stored = null;
  }
  if (!stored) {
    // First launch (on this device, or for this account): create the profile. Nothing else is
    // filled in: each person adds their own supplements, split and exercises.
    stored = DEFAULT_PROFILE;
    writeRaw('profile', JSON.stringify(stored));
    emit([{ tbl: 'profile', row_id: 'local', data: stored }]);
  }
  profileCache = { ...DEFAULT_PROFILE, ...stored, id: 'local' };
  return profileCache;
}

export function setProfile(patch: Partial<Profile>): Profile {
  const next = { ...getProfile(), ...patch, id: 'local' };
  writeRaw('profile', JSON.stringify(next));
  profileCache = next;
  emit([{ tbl: 'profile', row_id: 'local', data: next }]);
  return next;
}

// ---------------------------------------------------------------- backup

export interface Backup {
  app: 'fit';
  version: 1;
  exported_at: string;
  profile: Profile;
  tables: { [K in TableName]: Tables[K][] };
}

export function exportAll(): Backup {
  return {
    app: 'fit',
    version: 1,
    exported_at: new Date().toISOString(),
    profile: getProfile(),
    tables: Object.fromEntries(TABLE_NAMES.map((t) => [t, all(t)])) as Backup['tables'],
  };
}

export function importAll(json: string): void {
  let data: Backup;
  try {
    data = JSON.parse(json) as Backup;
  } catch {
    throw new Error(t('That file is not a Better backup (invalid JSON).'));
  }
  if (data?.app !== 'fit' || data.version !== 1 || typeof data.tables !== 'object') {
    throw new Error(t('That file is not a Better backup.'));
  }
  const me = personId();
  for (const t of TABLE_NAMES) {
    let rows = (Array.isArray(data.tables[t]) ? data.tables[t] : []) as unknown as Record<string, unknown>[];
    // Older backups were made before habits and the journal were shared: they're yours.
    if (PERSON_TABLES.has(t)) rows = rows.map((r) => (r.by ? r : { ...r, by: me }));
    if (JOINT_TABLES.has(t)) {
      // Shared tables: put the backup's rows back without deleting anything your partner added.
      const byKey = new Map(all(t).map((r) => [rowKey(t, r), r as unknown]));
      for (const r of rows) byKey.set(rowKey(t, r as never), r);
      commit(t, [...byKey.values()] as never[]);
    } else commit(t, rows as never[]);
  }
  profileCache = null;
  const profile = { ...DEFAULT_PROFILE, ...data.profile, id: 'local' };
  writeRaw('profile', JSON.stringify(profile));
  emit([{ tbl: 'profile', row_id: 'local', data: profile }]);
}

/** Deletes every entry (and, when signed in, from the account on every device too). */
export function eraseAll(): void {
  const me = personId();
  for (const t of TABLE_NAMES) {
    if (PERSON_TABLES.has(t)) commit(t, all(t).filter((r) => (r as { by?: string }).by !== me) as never[]);
    else if (!JOINT_TABLES.has(t)) commit(t, []); // shared lists, money, plans… belong to both of you
  }
  removeRaw('profile');
  removeRaw('meta');
  profileCache = null;
  emit([{ tbl: 'profile', row_id: 'local', data: null }]);
}

// ---------------------------------------------------------------- meta flags

export function getMeta(): { welcomed?: boolean; sample?: boolean } {
  if (viewOnly) return { welcomed: true };
  try {
    return JSON.parse(readRaw('meta') ?? '{}');
  } catch {
    return {};
  }
}

export function setMeta(patch: { welcomed?: boolean; sample?: boolean }): void {
  writeRaw('meta', JSON.stringify({ ...getMeta(), ...patch }));
}

/** Ask the browser not to evict our data under storage pressure (best effort). */
export function requestPersistence(): void {
  try {
    void navigator.storage?.persist?.();
  } catch {
    /* unsupported */
  }
}
