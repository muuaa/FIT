export type SplitMode = 'PPL-UL' | 'UL-PPL';
/** A workout day's id in the person's own split (older built-in ids: push, pull, legs, upper, lower). */
export type DayType = string;

/** One workout day of a split (e.g. "Glutes", "Upper"). */
export interface SplitDay {
  id: string;
  name: string;
}

/** A person's own training split: their workout days and which weekday each falls on. */
export interface Split {
  days: SplitDay[];
  /** Sunday..Saturday (JS getDay order): the day's id, or null for rest. */
  week: (string | null)[];
}
export type CardioKind = 'running' | 'jump_rope';
export type Language = 'en' | 'ar';
export type DayItemKind = 'workout' | 'water' | 'supplements' | 'habits' | 'routines' | 'bills' | 'chores';

export type TodayCard =
  | 'workout'
  | 'calories'
  | 'water'
  | 'weight'
  | 'supplements'
  | 'cardio'
  | 'habits'
  | 'routines'
  | 'sleep'
  | 'checkin'
  | 'money'
  | 'journal';

export type LookColor = 'sections' | 'purple' | 'blue' | 'sky' | 'teal' | 'green' | 'lime' | 'gold' | 'orange' | 'red' | 'pink' | 'grey' | 'own';
export type LookPattern = 'none' | 'stars' | 'moons' | 'mosaic' | 'tatreez' | 'leaves' | 'hearts' | 'waves';
export type LookIcons = 'glossy' | 'soft' | 'line';
export type LookBoxes = 'glass' | 'solid' | 'line';
export type LookFont = 'standard' | 'rounded' | 'classic';
/** Settings › Appearance. Anything missing = as the app comes. */
export interface Look {
  /** 0 (almost black) to 100 (lighter); the names are what the first version saved. */
  shade?: number | 'dark' | 'balanced' | 'light';
  color?: LookColor;
  /** The colour itself when `color` is 'own': 0 to 359 around the colour wheel. */
  hue?: number;
  pattern?: LookPattern;
  /** How clearly the pattern shows. */
  strength?: 'faint' | 'clear';
  icons?: LookIcons;
  boxes?: LookBoxes;
  font?: LookFont;
  /** Home's sky: the hour of the day, or your colour. */
  sky?: 'hour' | 'color';
}

export interface Profile {
  id: string;
  display_name: string;
  kcal_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fat_target_g: number;
  water_target_ml: number;
  bottle_ml: number;
  /** Amount the water +/− buttons add or remove. */
  water_step_ml: number;
  sleep_target_h: number;
  /** Monthly spending budget in `currency` (0 = no budget). */
  monthly_budget: number;
  currency: string;
  language: Language;
  /** Today screen cards, in order. Cards not listed are hidden. */
  today_cards: TodayCard[];
  /** Old place for your money month start (1–28): only read until one is saved in the joint settings (month_starts). */
  month_start?: number;
  /** Cards on Home under the shortcuts, in order (missing = none: Home is quick access only). */
  home_cards?: TodayCard[];
  /** How the app looks for you (missing = balanced, each section its own colour). */
  look?: Look;
  /** Looks you made and kept, oldest first. */
  my_looks?: Look[];
  /** Tabs in the phone's bottom bar, in order (missing = Home, Plan, Islam). The rest are under More. */
  nav_tabs?: string[];
  /** Tabs you've hidden: not in the bar, not under More (missing = none). */
  hidden_tabs?: string[];
  /** What counts in the "Your day" ring on Home (missing = everything). */
  day_items?: DayItemKind[];
  /** Partner activity notifications to receive (missing = on). */
  activity_prefs: Record<string, boolean>;
  /** When your day starts, in hours after midnight (0–6): until then it still counts as yesterday. */
  day_start_h?: number;
  /** Where you pray, for prayer times (the prayer day runs Fajr to Fajr). */
  prayer_place?: { name: string; lat: number; lng: number } | null;
  /** Prayer time calculation method (see prayerTimes METHODS) and Hanafi Asr. */
  prayer_method?: string;
  asr_hanafi?: boolean;
  /** Show the period / cycle tracker for this person. */
  track_cycle?: boolean;
  /** Usual cycle and period length (used until enough cycles are logged). */
  cycle_len?: number;
  period_len?: number;
  /** Older two-option split (kept for history). The split in use is `split`. */
  split_mode: SplitMode;
  /** Your own split. Missing = none set up yet. */
  split?: Split;
  default_rest_seconds: number;
  /** The website build this person's app last ran (ISO time it was built), and the Android app version. */
  app_build?: string;
  app_code?: number;
  /** The newest "What's new" release in the build this person runs (the server compares it with the site's). */
  app_news?: string;
  /** "Update ready" notifications when a new version is out (missing = on). */
  update_push?: boolean;
}

export interface Exercise {
  id: string;
  day_type: DayType;
  name: string;
  target_sets: number;
  target_reps: string;
  position: number;
}

export interface WorkoutSession {
  id: string;
  date: string;
  day_type: DayType;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
}

export interface SetLog {
  id: string;
  session_id: string;
  exercise_id: string | null;
  exercise_name: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  created_at: string;
}

export interface FoodEntry {
  id: string;
  date: string;
  name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  created_at: string;
}

export interface SavedMeal {
  id: string;
  created_at?: string;
  name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface Supplement {
  id: string;
  name: string;
  dosage: string;
  active: boolean;
  position: number;
}

export interface BodyweightLog {
  date: string;
  weight_kg: number;
}

export interface CardioLog {
  id: string;
  date: string;
  kind: CardioKind;
  duration_seconds: number;
  distance_km: number | null;
  rounds: number | null;
  jump_count: number | null;
  notes: string;
  created_at: string;
}

export type Macros = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };

// ---------------------------------------------------------------- Life

export interface SleepLog {
  /** The morning you woke up (YYYY-MM-DD). */
  date: string;
  bed: string; // HH:MM
  wake: string; // HH:MM
  quality: number; // 1–5
  nap_min: number;
  note: string;
  /** Came from Health Connect (a later sync may update it until you change the times). */
  source?: 'health';
  /** From a watch: minutes actually asleep, awake in the night, and times woken. */
  asleep_min?: number;
  awake_min?: number;
  wakeups?: number;
  /** Sleep stages: [type, minutes after bedtime, length]. Health Connect types: 1/3/7 awake, 2 asleep, 4 light, 5 deep, 6 REM. */
  stages?: [number, number, number][];
  /** Stage totals in minutes when there's no stage-by-stage list (e.g. a night copied from Samsung Health by hand). */
  stage_min?: { deep: number; rem: number; light: number };
  /** Heart rate while asleep (bpm). */
  hr?: { avg: number; min: number; max: number };
  /** The app it came from, e.g. Samsung Health. */
  app?: string;
}

export interface CheckIn {
  date: string;
  mood: number; // 1–5
  energy: number; // 1–5
  stress: number; // 1–5
  note: string;
}

export interface Measurement {
  id: string;
  date: string;
  waist_cm: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  hips_cm: number | null;
  neck_cm: number | null;
  note: string;
  created_at: string;
}

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  /** JS weekdays the habit is due (0 = Sunday). Empty = every day. */
  days: number[];
  position: number;
  archived: boolean;
  created_at: string;
}

export interface HabitLog {
  habit_id: string;
  date: string;
  /** Who ticked it (user id). Habits are shared; each of you ticks your own. */
  by: string;
}

export type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly';

export interface Todo {
  id: string;
  title: string;
  /** Day it's planned for (YYYY-MM-DD). For repeating to-dos, the first day. Null = someday. */
  date: string | null;
  repeat: Repeat;
  /** One-off to-dos: when it was done. */
  done_at: string | null;
  note: string;
  created_at: string;
}

export interface TodoDone {
  todo_id: string;
  date: string;
}

export interface Expense {
  id: string;
  date: string;
  amount: number;
  category: string;
  note: string;
  /** Who paid (user id). Older expenses: whoever added them. */
  by?: string;
  created_at: string;
}

export interface JournalEntry {
  date: string;
  /** Who wrote it (user id). The journal is shared; each of you writes your own entry per day. */
  by: string;
  gratitude: string[];
  text: string;
  updated_at: string;
}

export type AttachmentKind = 'photo' | 'file' | 'drawing' | 'progress';

export interface Attachment {
  id: string;
  /** Day it belongs to (journal day, or progress-photo day). */
  date: string;
  kind: AttachmentKind;
  /** Path in the private file storage. */
  path: string;
  name: string;
  mime: string;
  size: number;
  created_at: string;
}

// ---------------------------------------------------------------- Plan & Us

export type EventRepeat = 'none' | 'weekly' | 'monthly' | 'yearly';

/** A calendar event (joint: both of you see and edit it). */
export interface CalEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD (first occurrence)
  time: string | null; // HH:MM, null = all day
  emoji: string;
  /** Who it's for. */
  who: 'both' | string; // 'both' or a user id
  repeat: EventRepeat;
  note: string;
  created_at: string;
}

/** Joint countdown to a date (trip, anniversary, birthday). */
export interface Countdown {
  id: string;
  title: string;
  emoji: string;
  date: string;
  yearly: boolean;
  created_at: string;
}

/** A goal you work on together, with a numeric target. */
export type GoalArea = 'learning' | 'health' | 'finance' | 'business' | 'relationship' | 'travel' | 'personal';
export type GoalStatus = 'todo' | 'doing' | 'done';

export interface Goal {
  id: string;
  title: string;
  emoji: string;
  /** A number to reach (0 = no number: tracked by status and steps instead). */
  target: number;
  progress: number;
  unit: string;
  due: string | null;
  done_at: string | null;
  created_at: string;
  /** Section it belongs to (older goals have none: shown under Personal). */
  area?: GoalArea;
  /** 'both' or a user id. */
  owner?: string;
  status?: GoalStatus;
  steps?: { id: string; text: string; done: boolean }[];
  note?: string;
}

/** Personal routine (morning / evening) with checklist steps. */
export interface Routine {
  id: string;
  name: string;
  emoji: string;
  part: 'morning' | 'evening' | 'any';
  steps: string[];
  position: number;
  created_at: string;
}

export interface RoutineLog {
  routine_id: string;
  date: string;
  done: number[]; // indexes of finished steps
}

export interface FocusSession {
  id: string;
  date: string;
  minutes: number;
  label: string;
  created_at: string;
}

// ---------------------------------------------------------------- Life admin

export type BillCycle = 'weekly' | 'monthly' | 'yearly';

/** A bill or subscription (joint). */
export interface Bill {
  id: string;
  name: string;
  emoji: string;
  amount: number;
  cycle: BillCycle;
  /** Next due date (YYYY-MM-DD); moves forward when marked paid. */
  next_due: string;
  /** Day of the month it's really due (31 stays 31 after a February due on the 28th). Missing on older bills. */
  due_day?: number;
  category: string;
  /** Add an expense automatically when marked paid. */
  log_expense: boolean;
  created_at: string;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';

/** A planned meal (joint). */
export interface PlannedMeal {
  id: string;
  date: string;
  slot: MealSlot;
  title: string;
  ingredients: string[];
  created_at: string;
}

/** A recurring chore (joint), optionally alternating between the two of you. */
export interface Chore {
  id: string;
  name: string;
  emoji: string;
  every_days: number;
  /** 'alternate' takes turns; otherwise a user id. */
  assignee: 'alternate' | string;
  last_done: string | null;
  last_by: string | null;
  created_at: string;
}

/** Personal note (readable by your partner, like the rest of your data). */
export interface Note {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  updated_at: string;
}

/** One person's weekly review (shared: you each write your own, and see each other's). */
export interface WeekReview {
  /** First day of the week (Saturday), YYYY-MM-DD. */
  week: string;
  by: string;
  wins: string;
  hard: string;
  proud: string;
  focus: string;
  /** How the week felt, 1–10 (0 = not given). */
  score: number;
  updated_at: string;
}

/** One person's answer to the question of the day (shared; it opens for the other once both have answered). */
export interface DayAnswer {
  date: string;
  by: string;
  /** The question as it was asked. */
  q: string;
  text: string;
  updated_at: string;
}

export type WishType = 'get' | 'do' | 'surprise' | 'place';
export type IdeaStatus = 'idea' | 'planned' | 'done';

/** Wishlist & bucket list. A surprise is hidden from the person it's for. */
export interface Wish {
  id: string;
  title: string;
  type: WishType;
  /** 'both' or a user id. */
  for: string;
  status: IdeaStatus;
  cost: number | null;
  link: string;
  note: string;
  created_by: string;
  created_at: string;
}

export type WirdKey = 'istighfar' | 'salawat' | 'duaa' | 'quran';
export type WirdQuran = 'listen' | 'read' | 'memorize';
/** Mushaf units: a verse, half a page, a page, a quarter hizb (rubʿ), a hizb, a juz. */
export type QuranUnit = 'ayah' | 'half' | 'page' | 'rub' | 'hizb' | 'juz';
export interface QuranAmount {
  n: number;
  unit: QuranUnit;
  /** Which surah (1–114) and which Mushaf page it started on (1–604), if you said. */
  surah?: number;
  page?: number;
}

/** One person's day of worship (shared: you each see the other's). */
export interface IslamDay {
  date: string;
  by: string;
  /** Prayers prayed today. */
  prayers: Partial<Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', boolean>>;
  /** Sunnah prayers prayed with each prayer. */
  sunnah?: Partial<Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', boolean>>;
  /** After-prayer azkar said, for each prayer. */
  afterAzkar?: Partial<Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', boolean>>;
  /** Qiyam al-Layl (night prayer) and Witr. */
  qiyam?: boolean;
  witr?: boolean;
  /** Duha prayer. */
  duha?: boolean;
  /** Daily wird & duaa (done once all four parts are), and memorizing Quran today. */
  wird?: boolean;
  /** The wird's parts: Astaghfirullah and salawat (100 each), the daily duas, and a part of the Quran. */
  wirdItems?: Partial<Record<WirdKey, boolean>>;
  /** Which of the daily duas were said (by id, see lib/wird). */
  wirdDuas?: Record<string, boolean>;
  /** How the Quran part was done (the last way logged). */
  wirdQuran?: WirdQuran;
  /** How much was listened to, read and memorized today. */
  wirdQuranLog?: Partial<Record<WirdQuran, QuranAmount>>;
  quranToday?: boolean;
  /** Friday: Surah Al-Kahf read, and the other Friday sunnahs. */
  kahf?: boolean;
  friday?: Partial<Record<'ghusl' | 'early' | 'salawat' | 'dua', boolean>>;
  /** Azkar sets finished today. */
  azkar: Partial<Record<'wakeup' | 'morning' | 'evening' | 'prayer' | 'sleep' | 'duha' | 'qiyam', boolean>>;
  /** How far into each zikr (`set.id` → count). */
  counts: Record<string, number>;
  /** Quran pages read today. */
  pages: number;
  /** Tasbih count today. */
  tasbih: number;
  updated_at: string;
}

export type QuranStatus = 'learning' | 'memorized';
export type ReviseGrade = 'forgot' | 'shaky' | 'easy';

/** One person's memorization of one surah. */
export interface QuranProgress {
  surah: number; // 1–114
  by: string;
  status: QuranStatus;
  /** Ayahs memorized so far. */
  ayahs: number;
  /** Last time it was revised (YYYY-MM-DD). */
  reviewed: string | null;
  /** How that went, and in how many days it's due again (see lib/revise). */
  grade?: ReviseGrade;
  every?: number;
  /** What the three were before the last revision, to undo it or change how it went. */
  before?: Pick<QuranProgress, 'reviewed' | 'grade' | 'every'>;
  updated_at: string;
}

/** Something one of you shared with the other: a photo, a video, or a link to a post. */
export interface Pic {
  id: string;
  /** What it is (older rows are photos). */
  kind?: 'photo' | 'video' | 'link' | 'note';
  /** Path in file storage (photos and videos; empty for links). */
  path: string;
  mime?: string;
  /** For links: the address, and its preview. */
  url?: string;
  title?: string | null;
  image?: string | null;
  site?: string | null;
  caption: string;
  by: string;
  created_at: string;
  /** Who hearted it. */
  hearts: string[];
}

export type LearningType = 'language' | 'skill' | 'book' | 'course' | 'hobby';
export type LearningStatus = 'planned' | 'doing' | 'paused' | 'done';

/** Something one (or both) of you is learning: a language, a skill, a book, a course, a hobby. */
export interface LearningItem {
  id: string;
  title: string;
  type: LearningType;
  /** 'both' or a user id. */
  learner: string;
  status: LearningStatus;
  /** 0–100. */
  progress: number;
  platform: string;
  link: string;
  note: string;
  started: string | null;
  /** Each person's own status and progress (missing = the item's own fields). */
  people?: Record<string, { status: LearningStatus; progress: number; started: string | null }>;
  created_at: string;
}

/** A period day (personal, one row per day). From Health Connect or logged by hand. */
/** Everything else about a day of the cycle (period days themselves are PeriodDay). */
export interface CycleDay {
  date: string;
  /** Light bleeding outside a period (doesn't count as a period day). */
  spotting?: boolean;
  symptoms: string[];
  moods: string[];
  discharge?: string;
  /** Basal body temperature, °C. */
  temp?: number;
  note?: string;
  /** The period ended before this day (stops it continuing automatically). */
  ended?: boolean;
}

export interface PeriodDay {
  date: string;
  /** 1 light, 2 medium, 3 heavy. */
  flow: number;
  /** manual, Health Connect, or continued automatically while the period is ongoing. */
  source: 'manual' | 'health' | 'auto';
}
