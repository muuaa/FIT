// Better: sends due reminders as web push notifications.
// Called every minute by pg_cron (header x-cron-secret); every 5 minutes it also sends "update ready" notices, or by a signed-in user with {"test": true}
// to send themselves a test notification.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';
import { dueOn, timesOn, type CustomOpts } from './schedule.ts';
import { prayerMinutes, type PrayerPlace } from './prayer.ts';
import { islamEvents } from './islam.ts';
import { onPeriodOn } from './period.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CRON_SECRET = Deno.env.get('CRON_SECRET')!;
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

type Lang = 'en' | 'ar';
interface Reminder {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  times: string[];
  days: number[];
  smart: boolean;
  tz: string;
  opts: Record<string, unknown> | null;
}
interface Sub {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  kind: 'web' | 'fcm';
  fcm_token: string | null;
}

// ---------------------------------------------------------------- Firebase (native Android app)

const SITE_ORIGIN = 'https://muuaa.github.io';

const FCM_ACCOUNT = (() => {
  try {
    const raw = Deno.env.get('FCM_SERVICE_ACCOUNT');
    return raw ? (JSON.parse(raw) as { project_id: string; client_email: string; private_key: string }) : null;
  } catch {
    console.error('FCM_SERVICE_ACCOUNT is not valid JSON');
    return null;
  }
})();
let fcmToken: { value: string; expires: number } | null = null;

const b64url = (data: ArrayBuffer | string) =>
  btoa(typeof data === 'string' ? data : String.fromCharCode(...new Uint8Array(data))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** OAuth access token for the Firebase service account (cached ~50 minutes). */
async function fcmAccessToken(): Promise<string> {
  if (fcmToken && fcmToken.expires > Date.now()) return fcmToken.value;
  const acct = FCM_ACCOUNT!;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({ iss: acct.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  );
  const pem = acct.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${b64url(sig)}` }),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) throw new Error(`fcm auth failed: ${JSON.stringify(json).slice(0, 200)}`);
  fcmToken = { value: json.access_token, expires: Date.now() + 50 * 60_000 };
  return fcmToken.value;
}

/** Send a data message to the Android app, which shows it as a native notification. */
async function sendFcm(token: string, payload: Record<string, unknown>): Promise<'ok' | 'gone' | 'error'> {
  if (!FCM_ACCOUNT) return 'error';
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(payload)) data[k] = String(v ?? '');
  // The app only opens full links, so turn '/FIT/plan' into 'https://muuaa.github.io/FIT/plan'.
  if (data.url) data.url = new URL(data.url, SITE_ORIGIN).href;
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${FCM_ACCOUNT.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await fcmAccessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { token, data, android: { priority: 'HIGH', ttl: '3600s' } } }),
  });
  if (res.ok) return 'ok';
  const text = await res.text();
  if (res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT.*registration/i.test(text)) return 'gone';
  console.error('fcm send failed', res.status, text.slice(0, 300));
  return 'error';
}

const TEXT: Record<Lang, Record<string, [string, string]>> = {
  en: {
    water: ['💧 Drink water', 'You’re at {ml} of {target} ml today.'],
    supplements: ['💊 Supplements', 'Still to take: {list}.'],
    weighin: ['⚖️ Morning weigh-in', 'Step on the scale before breakfast.'],
    workout: ['🏋️ Workout time', 'Today is {day} day. Let’s go!'],
    journal: ['📓 Journal', 'Write a few lines and 3 things you’re grateful for.'],
    bedtime: ['😴 Bedtime', 'Time to wind down for a good night’s sleep.'],
    habits: ['🎯 Habits', '{left} habit(s) left today.'],
    review: ['🔄 Weekly review', 'How did your week go? Wins, what was hard, and one focus for next week.'],
    custom: ['🔔 Reminder', ''],
    test: ['✅ Notifications are on', 'This is how Better reminders will look.'],
  },
  ar: {
    water: ['💧 اشرب الماء', 'شربت {ml} من {target} مل اليوم.'],
    supplements: ['💊 المكملات', 'متبقٍ: {list}.'],
    weighin: ['⚖️ وزن الصباح', 'قِس وزنك قبل الفطور.'],
    workout: ['🏋️ وقت التمرين', 'اليوم يوم {day}. يلا!'],
    journal: ['📓 اليوميات', 'اكتب بضعة أسطر و3 أشياء أنت ممتن لها.'],
    bedtime: ['😴 وقت النوم', 'حان وقت الاسترخاء لنوم جيد.'],
    habits: ['🎯 العادات', 'متبقٍ {left} عادة اليوم.'],
    review: ['🔄 مراجعة الأسبوع', 'كيف كان أسبوعك؟'],
    custom: ['🔔 تذكير', ''],
    test: ['✅ الإشعارات مفعّلة', 'هكذا ستبدو تذكيرات Better.'],
  },
};
const DAY: Record<Lang, Record<string, string>> = {
  en: { push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper', lower: 'Lower' },
  ar: { push: 'دفع', pull: 'سحب', legs: 'أرجل', upper: 'علوي', lower: 'سفلي' },
};
/** Partner activity notifications: text per language, where tapping goes, and a per-kind cooldown. */
const ACTIVITY: Record<string, { emoji: string; label: string; text: Record<Lang, string>; url: string; cooldownSec: number }> = {
  workout: { emoji: '🏋️', label: 'Workout', text: { en: 'Finished a {day} workout · {min} min', ar: 'أنهى تمرين {day} · {min} دقيقة' }, url: '/FIT/us', cooldownSec: 600 },
  habits: { emoji: '🔥', label: 'Habits', text: { en: 'Did all their habits today', ar: 'أنجز كل عاداته اليوم' }, url: '/FIT/us', cooldownSec: 3600 },
  event: { emoji: '📅', label: 'Plan', text: { en: 'Added “{title}” · {when}', ar: 'أضاف «{title}» · {when}' }, url: '/FIT/plan', cooldownSec: 30 },
  expense: { emoji: '💸', label: 'Money', text: { en: 'Spent {amount} on {what}', ar: 'صرف {amount} على {what}' }, url: '/FIT/life/money', cooldownSec: 60 },
  bill: { emoji: '🧾', label: 'Bills', text: { en: 'Paid {what} · {amount}', ar: 'دفع {what} · {amount}' }, url: '/FIT/life/bills', cooldownSec: 30 },
  goal: { emoji: '🎯', label: 'Goals', text: { en: 'Goal reached: {title} 🎉', ar: 'تحقق الهدف: {title} 🎉' }, url: '/FIT/us', cooldownSec: 30 },
  chore: { emoji: '🧹', label: 'Chores', text: { en: 'Did {title} ✓', ar: 'أنجز {title} ✓' }, url: '/FIT/life/chores', cooldownSec: 60 },
  list: { emoji: '🛒', label: 'Lists', text: { en: 'Added {item} to {list}', ar: 'أضاف {item} إلى {list}' }, url: '/FIT/life/lists', cooldownSec: 120 },
  todo: { emoji: '✅', label: 'To-dos', text: { en: 'Added a to-do: {title}', ar: 'أضاف مهمة: {title}' }, url: '/FIT/plan', cooldownSec: 60 },
  prayer: { emoji: '🤲', label: 'Prayer', text: { en: 'Prayed {prayer}', ar: 'صلّى {prayer}' }, url: '/FIT/islam', cooldownSec: 60 },
  azkar: { emoji: '📿', label: 'Azkar', text: { en: 'Said the {which} azkar', ar: 'قرأ أذكار {which}' }, url: '/FIT/islam', cooldownSec: 600 },
  quran: { emoji: '📖', label: 'Quran', text: { en: 'Read {n} pages of Quran today', ar: 'قرأ {n} صفحات من القرآن اليوم' }, url: '/FIT/islam', cooldownSec: 1800 },
  pic: { emoji: '📸', label: 'Shared with you', text: { en: 'Sent you {what}{note}', ar: 'أرسل لك {what}{note}' }, url: '/FIT/us/pics', cooldownSec: 5 },
  question: { emoji: '💭', label: 'Question of the day', text: { en: 'An answer is waiting for you. Write yours to open it.', ar: 'هناك إجابة بانتظارك. اكتب إجابتك لتفتحها.' }, url: '/FIT/us/questions', cooldownSec: 5 },
};

/** The question of the day, once the person being told has answered too: both answers are open. */
const BOTH_ANSWERED: Record<Lang, string> = { en: 'You’ve both answered. Tap to read.', ar: 'أجبتما كلاكما. اضغط للقراءة.' };

const SPLITS: Record<string, string[]> = { 'PPL-UL': ['push', 'pull', 'legs', 'upper', 'lower'], 'UL-PPL': ['upper', 'lower', 'push', 'pull', 'legs'] };
const TRAINING = [4, 5, 6, 1, 2];

function fill(s: string, v: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
}

/** Local date, time and weekday in a time zone, for `offsetMin` minutes ago. */
function localNow(tz: string, offsetMin = 0) {
  const d = new Date(Date.now() - offsetMin * 60_000);
  let parts: Record<string, string>;
  try {
    parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
        .formatToParts(d)
        .map((p) => [p.type, p.value]),
    );
  } catch {
    return localNow('UTC', offsetMin);
  }
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, wd };
}

/** Habits that are prayers (the Islam tab's Duha): not due on period days. The app's list is in src/lib/excused.ts. */
const PRAYER_HABITS = new Set(['notion-habit-duha']);

/**
 * Is prayer excused for this person on this day? A period that's still going counts too: its new day is
 * only saved once they open the app, and prayer times come before that (Fajr above all).
 */
async function excusedOn(userId: string, date: string, profile: Record<string, unknown>): Promise<boolean> {
  const since = new Date(Date.parse(`${date}T12:00:00Z`) - 200 * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await db.from('records').select('tbl,data').eq('user_id', userId).eq('deleted', false).in('tbl', ['period_days', 'cycle_days']).gte('data->>date', since).lte('data->>date', date);
  if (error) console.error('load period failed', error.message);
  const rows = (data ?? []) as { tbl: string; data: { date: string; ended?: boolean } }[];
  const len = Number(profile.period_len);
  return onPeriodOn(
    rows.filter((r) => r.tbl === 'period_days').map((r) => r.data.date),
    rows.filter((r) => r.tbl === 'cycle_days' && r.data.ended).map((r) => r.data.date),
    date,
    len > 0 ? len : undefined,
  );
}

/**
 * The user's synced rows we need for "smart" skipping. Day-specific tables are filtered to that
 * day in the query (Supabase returns at most 1000 rows per request, and logs pile up over time).
 */
async function userState(userId: string, date: string) {
  const base = () => db.from('records').select('tbl,row_id,data').eq('user_id', userId).eq('deleted', false);
  // Habits and the journal are shared (household_records); ticks and entries carry who made them.
  const home = () => db.from('household_records').select('tbl,row_id,data').eq('deleted', false);
  const [small, today, habits, mineToday] = await Promise.all([
    base().in('tbl', ['profile', 'supplements']),
    base().in('tbl', ['water_days', 'bodyweight_logs', 'supplement_logs', 'workout_sessions']).eq('data->>date', date),
    home().eq('tbl', 'habits'),
    home().in('tbl', ['journal', 'habit_logs']).eq('data->>date', date).eq('data->>by', userId),
  ]);
  for (const r of [small, today, habits, mineToday]) if (r.error) console.error('load state failed', r.error.message);
  const rows = [...(small.data ?? []), ...(today.data ?? []), ...(habits.data ?? []), ...(mineToday.data ?? [])];
  const of = (t: string) => rows.filter((r) => r.tbl === t).map((r) => r.data as Record<string, unknown>);
  const profile = (of('profile')[0] ?? {}) as Record<string, unknown>;
  const suppLogs = of('supplement_logs');
  const habitLogs = of('habit_logs');
  const wd = new Date(`${date}T12:00:00Z`).getUTCDay();
  const excused = of('habits').some((h) => PRAYER_HABITS.has(String(h.id))) && (await excusedOn(userId, date, profile));
  return {
    lang: 'en' as Lang, // Arabic is switched off in the app for now
    split: String(profile.split_mode ?? 'PPL-UL'),
    waterTarget: Number(profile.water_target_ml ?? 4000),
    waterMl: Number(of('water_days')[0]?.ml ?? 0),
    weighed: of('bodyweight_logs').length > 0,
    journaled: of('journal').length > 0,
    worked: of('workout_sessions').some((r) => r.ended_at),
    suppsLeft: of('supplements')
      .filter((s) => s.active && !suppLogs.some((l) => l.supplement_id === s.id))
      .map((s) => String(s.name)),
    excused,
    habitList: of('habits'),
    habitDone: new Set(habitLogs.map((l) => String(l.habit_id))),
    habitsLeft: of('habits').filter(
      (h) =>
        !h.archived &&
        (!(h.days as number[])?.length || (h.days as number[]).includes(wd)) &&
        !(excused && PRAYER_HABITS.has(String(h.id))) &&
        !habitLogs.some((l) => l.habit_id === h.id),
    ).length,
  };
}

async function sendTo(userId: string, payload: Record<string, unknown>) {
  const { data: subs } = await db.from('push_subscriptions').select('id,endpoint,p256dh,auth,kind,fcm_token').eq('user_id', userId);
  let sent = 0;
  for (const s of (subs ?? []) as Sub[]) {
    if (s.kind === 'fcm') {
      if (!s.fcm_token) continue;
      try {
        const r = await sendFcm(s.fcm_token, payload);
        if (r === 'ok') sent++;
        else if (r === 'gone') await db.from('push_subscriptions').delete().eq('id', s.id); // app uninstalled
      } catch (e) {
        console.error('fcm error', (e as Error).message);
      }
      continue;
    }
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: 'normal' });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id); // phone unsubscribed
      else console.error('push failed', code, (e as Error).message);
    }
  }
  return sent;
}

/** Has this person written this week's review? (Weeks start on Saturday.) */
async function reviewed(userId: string, date: string): Promise<boolean> {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7));
  const week = d.toISOString().slice(0, 10);
  const { data } = await db.from('household_records').select('data').eq('tbl', 'reviews').eq('row_id', `${week}|${userId}`).eq('deleted', false).maybeSingle();
  const r = (data?.data ?? null) as Record<string, unknown> | null;
  return Boolean(r && ['wins', 'hard', 'proud', 'focus'].some((k) => String(r[k] ?? '').trim()));
}

// ---------------------------------------------------------------- Islam: prayer times, azkar, Friday

/** Hours the time zone is ahead of UTC on a date. */
function tzOffset(tz: string, date: string): number {
  const d = new Date(`${date}T12:00:00Z`);
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(d)
        .map((x) => [x.type, x.value]),
    );
    return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - d.getTime()) / 3_600_000;
  } catch {
    return 0;
  }
}

interface IslamState {
  place: PrayerPlace | null;
  method?: string;
  hanafi: boolean;
  day: Record<string, unknown>;
  excused: boolean;
  /** Goes to Jumu'ah (men): women get Dhuhr and no Jumu'ah reminder. */
  jumuah: boolean;
}
const islamCache = new Map<string, Promise<IslamState>>();
function islamState(userId: string, date: string): Promise<IslamState> {
  const k = `${userId}|${date}`;
  if (!islamCache.has(k)) islamCache.set(k, loadIslamState(userId, date));
  return islamCache.get(k)!;
}
async function loadIslamState(userId: string, date: string): Promise<IslamState> {
  const [prof, day, anyPeriod] = await Promise.all([
    db.from('records').select('data').eq('user_id', userId).eq('tbl', 'profile').eq('deleted', false).maybeSingle(),
    db.from('household_records').select('data').eq('tbl', 'islam_days').eq('deleted', false).eq('data->>date', date).eq('data->>by', userId).maybeSingle(),
    db.from('records').select('row_id').eq('user_id', userId).eq('tbl', 'period_days').eq('deleted', false).limit(1),
  ]);
  const p = (prof.data?.data ?? {}) as Record<string, unknown>;
  const place = p.prayer_place as PrayerPlace | null | undefined;
  return {
    place: place && Number.isFinite(place.lat) && Number.isFinite(place.lng) ? place : null,
    method: typeof p.prayer_method === 'string' ? p.prayer_method : undefined,
    hanafi: Boolean(p.asr_hanafi),
    day: (day.data?.data ?? {}) as Record<string, unknown>,
    excused: await excusedOn(userId, date, p),
    // Jumu'ah at the mosque isn't required of women (Abu Dawud 1067): someone who tracks a cycle prays Dhuhr.
    jumuah: !(Boolean(p.track_cycle) || (anyPeriod.data ?? []).length > 0),
  };
}

/**
 * Ticked off in Home's reminders list: these times that day, or '*' for the rest of the day.
 * (Things with their own tick, like prayers and habits, are looked up where they live instead.)
 */
async function ticked(r: Reminder, date: string, time: string): Promise<boolean> {
  const { data, error } = await db.from('records').select('data').eq('user_id', r.user_id).eq('tbl', 'reminder_ticks').eq('row_id', `${r.id}|${date}`).eq('deleted', false).maybeSingle();
  if (error) console.error('load ticks failed', error.message);
  const times = (data?.data as { times?: string[] } | undefined)?.times ?? [];
  return times.includes('*') || times.includes(time);
}

async function runIslam(r: Reminder): Promise<number> {
  let sent = 0;
  for (const back of [0, 1, 2]) {
    const now = localNow(r.tz, back);
    const st = await islamState(r.user_id, now.date);
    if (!st.place) continue;
    const times = prayerMinutes(now.date, st.place, tzOffset(r.tz, now.date), st.method, st.hanafi);
    for (const ev of islamEvents(r.kind, r.opts, times, now.wd, st.jumuah)) {
      if (ev.time !== now.time) continue;
      const { error } = await db.from('reminder_sends').insert({ reminder_id: r.id, slot: `${now.date} ${now.time} ${ev.key}` });
      if (error) {
        if (error.code !== '23505') console.error('claim slot failed', error.message);
        continue;
      }
      if (r.kind === 'prayer' && st.excused) continue; // whatever "skip ticked ones" says
      if (r.smart && ev.done(st.day)) continue;
      sent += await sendTo(r.user_id, { title: ev.title, body: ev.body, tag: `islam-${ev.key}`, url: ev.url });
    }
  }
  return sent;
}

/** Your own reminders: any repeat (once, every N days/weeks/months/years), fixed times or every N minutes. */
async function runCustom(r: Reminder): Promise<number> {
  const o = (r.opts ?? {}) as CustomOpts;
  let sent = 0;
  for (const back of [0, 1, 2]) {
    const now = localNow(r.tz, back);
    if (!dueOn(o, r.days, now.date, now.wd)) continue;
    if (!timesOn(o, r.times).includes(now.time)) continue;
    const { error } = await db.from('reminder_sends').insert({ reminder_id: r.id, slot: `${now.date} ${now.time}` });
    if (error) {
      if (error.code !== '23505') console.error('claim slot failed', error.message);
      continue;
    }
    if (await ticked(r, now.date, now.time)) continue;
    const emoji = typeof o.emoji === 'string' && o.emoji ? o.emoji : '🔔';
    // Every few hours: the new one takes the place of the last, so they don't pile up.
    sent += await sendTo(r.user_id, { title: `${emoji} ${r.title || 'Reminder'}`, body: typeof o.note === 'string' ? o.note.slice(0, 200) : '', tag: o.interval?.mins ? `custom-${r.id}` : `custom-${r.id}-${now.time}`, url: '/FIT/?reminders=1' });
  }
  return sent;
}

async function runDue() {
  islamCache.clear();
  const { data, error: loadError } = await db.from('reminders').select('id,user_id,kind,title,times,days,smart,tz,opts').eq('enabled', true);
  if (loadError) throw new Error(`load reminders: ${loadError.message}`);
  let sent = 0;
  for (const r of (data ?? []) as Reminder[]) {
    if (r.kind === 'prayer' || r.kind === 'azkar' || r.kind === 'friday') {
      try {
        sent += await runIslam(r);
      } catch (e) {
        console.error('islam reminder failed', (e as Error).message);
      }
      continue;
    }
    if (r.kind === 'custom') {
      try {
        sent += await runCustom(r);
      } catch (e) {
        console.error('custom reminder failed', (e as Error).message);
      }
      continue;
    }
    // Look at this minute and the previous two, in case a scheduled run started late.
    for (const back of [0, 1, 2]) {
      const now = localNow(r.tz, back);
      if (!r.times.includes(now.time)) continue;
      const days = r.kind === 'workout' && !r.days.length ? TRAINING : r.days;
      if (days.length && !days.includes(now.wd)) continue;
      const slot = `${now.date} ${now.time}`;
      // Claim the slot first so overlapping runs can't double-send.
      const { error } = await db.from('reminder_sends').insert({ reminder_id: r.id, slot });
      if (error) {
        if (error.code !== '23505') console.error('claim slot failed', error.message); // 23505 = already sent
        continue;
      }
      if (await ticked(r, now.date, now.time)) continue;
      const st = await userState(r.user_id, now.date);
      if (r.smart) {
        if (r.kind === 'water' && st.waterMl >= st.waterTarget) continue;
        if (r.kind === 'weighin' && st.weighed) continue;
        if (r.kind === 'journal' && st.journaled) continue;
        if (r.kind === 'workout' && st.worked) continue;
        if (r.kind === 'supplements' && st.suppsLeft.length === 0) continue;
        if (r.kind === 'habits' && st.habitsLeft === 0) continue;
        if (r.kind === 'habit' && st.habitDone.has(r.title)) continue;
        if (r.kind === 'review' && (await reviewed(r.user_id, now.date))) continue;
      }
      // A reminder for one habit (its id is in `title`): name it, and drop it if the habit is gone.
      if (r.kind === 'habit') {
        const h = st.habitList.find((x) => x.id === r.title);
        if (!h || h.archived) continue;
        if (st.excused && PRAYER_HABITS.has(r.title)) continue;
        sent += await sendTo(r.user_id, { title: `${h.emoji ?? '🎯'} ${h.name}`, body: 'Time for this habit', tag: `habit-${r.title}`, url: '/FIT/life/habits' });
        break;
      }
      const [title, body] = TEXT[st.lang][r.kind] ?? TEXT[st.lang].custom;
      const dayType = SPLITS[st.split]?.[TRAINING.indexOf(now.wd)];
      const vars = {
        ml: st.waterMl.toLocaleString('en-US'),
        target: st.waterTarget.toLocaleString('en-US'),
        list: st.suppsLeft.join(', '),
        day: dayType ? DAY[st.lang][dayType] : '',
        left: st.habitsLeft,
      };
      sent += await sendTo(r.user_id, {
        title: r.kind === 'custom' ? r.title || title : title,
        body: r.kind === 'custom' ? '' : fill(body, vars),
        tag: `replete-${r.kind}`,
        url: { water: '/FIT/fuel', supplements: '/FIT/', weighin: '/FIT/', workout: '/FIT/train', journal: '/FIT/life/journal', habits: '/FIT/life/habits', review: '/FIT/us/review' }[r.kind] ?? '/FIT/',
      });
      break;
    }
  }
  return sent;
}

// ---------------------------------------------------------------- "Update ready" notifications

interface LatestApk {
  version: string;
  code: number;
  min?: number;
  notes?: string;
  reinstallBelow?: number;
}
interface SiteBuild {
  build?: string;
  news?: { id: string; title: string };
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Sent already? Each notice is logged once per person in nudge_log as `update:…`. */
async function claimUpdate(userId: string, key: string): Promise<boolean> {
  const { data } = await db.from('nudge_log').select('id').eq('from_user', userId).eq('text', key).limit(1);
  if (data?.length) return false;
  const { error } = await db.from('nudge_log').insert({ from_user: userId, text: key });
  if (error) console.error('log update notice failed', error.message);
  return !error;
}

/** Between 23:00 and 08:00 where this person is (from their reminders' time zone): wait for morning. */
async function quietHours(userId: string): Promise<boolean> {
  const { data } = await db.from('reminders').select('tz').eq('user_id', userId).limit(1);
  const tz = data?.[0]?.tz;
  if (!tz) return false;
  const h = Number(localNow(tz).time.slice(0, 2));
  return h >= 23 || h < 8;
}

/**
 * Tell each phone still on an older version that a new one is out:
 *  - a new Android app (app-version.json): "ready to install", or daily while their version is below `min`
 *    ("required");
 *  - a website update that came with a new "What's new" release (build.json → news): "open the app to get
 *    it". Smaller deploys without a release don't notify.
 * Runs every 5 minutes from the cron call.
 */
async function runUpdates(): Promise<number> {
  const [apk, site] = await Promise.all([fetchJson<LatestApk>(`${SITE_ORIGIN}/app-version.json`), fetchJson<SiteBuild>(`${SITE_ORIGIN}/FIT/build.json`)]);
  if (!apk && !site?.news) return 0;
  const { data: users } = await db.auth.admin.listUsers({ perPage: 10 });
  const ids = (users?.users ?? []).map((u) => u.id);
  if (!ids.length) return 0;
  const { data: profs } = await db.from('records').select('user_id,data').eq('tbl', 'profile').eq('deleted', false).in('user_id', ids);
  let sent = 0;
  for (const row of profs ?? []) {
    const p = (row.data ?? {}) as { app_code?: number; app_news?: string; update_push?: boolean };
    if (p.update_push === false) continue;
    const code = Number(p.app_code ?? 0);
    const apkBehind = Boolean(apk && typeof apk.code === 'number' && code > 0 && code < apk.code);
    const webBehind = Boolean(site?.news && p.app_news && p.app_news < site.news.id);
    if (!apkBehind && !webBehind) continue;
    if (await quietHours(row.user_id)) continue;
    if (apkBehind && apk) {
      const required = Boolean(apk.min && code < apk.min);
      const key = required ? `update:apk-required:${apk.code}:${localNow('UTC').date}` : `update:apk:${apk.code}`;
      if (!(await claimUpdate(row.user_id, key))) continue;
      const reinstall = Boolean(apk.reinstallBelow && code < apk.reinstallBelow);
      sent += await sendTo(row.user_id, {
        title: required ? '⚠️ Update Better' : `📲 Better ${apk.version} is ready`,
        body: required
          ? `This version is too old to keep everything working. Open Better and tap Download update.`
          : `${apk.notes ? `${apk.notes}. ` : ''}Open Better and tap Update to install it.${reinstall ? ' This one is a one-time reinstall.' : ''}`,
        tag: 'better-update',
        url: '/FIT/',
      });
      continue; // one notice at a time: the app update also brings the newest website
    }
    if (webBehind && site?.news) {
      if (!(await claimUpdate(row.user_id, `update:web:${site.news.id}`))) continue;
      sent += await sendTo(row.user_id, {
        title: `✨ New in Better: ${site.news.title}`,
        body: 'Tap to open the app and get the update.',
        tag: 'better-update',
        url: '/FIT/?update=1',
      });
    }
  }
  return sent;
}

Deno.serve(async (req) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info' };
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    if (req.headers.get('x-cron-secret') === CRON_SECRET) {
      let sent = await runDue();
      if (new Date().getUTCMinutes() % 5 === 0) {
        try {
          sent += await runUpdates();
        } catch (e) {
          console.error('update notices failed', (e as Error).message);
        }
      }
      return Response.json({ ok: true, sent });
    }
    // A signed-in user: a test notification, or a nudge to their partner.
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    const { data } = token ? await db.auth.getUser(token) : { data: { user: null } };
    if (!data.user) return Response.json({ error: 'unauthorized' }, { status: 401, headers: cors });
    const reqBody = await req.json().catch(() => ({}));
    if (reqBody?.activity) {
      // Something the user did that their partner may want to hear about.
      const kind = String(reqBody.activity.kind ?? '');
      const params = (reqBody.activity.params ?? {}) as Record<string, string | number>;
      const spec = ACTIVITY[kind];
      if (!spec) return Response.json({ error: 'unknown kind' }, { status: 400, headers: cors });
      const { data: recent } = await db
        .from('nudge_log')
        .select('id')
        .eq('from_user', data.user.id)
        .eq('text', `activity:${kind}`)
        .gt('created_at', new Date(Date.now() - spec.cooldownSec * 1000).toISOString())
        .limit(1);
      if (recent?.length) return Response.json({ ok: true, sent: 0, reason: 'cooldown' }, { headers: cors });
      await db.from('nudge_log').insert({ from_user: data.user.id, text: `activity:${kind}` });
      const { data: users } = await db.auth.admin.listUsers({ perPage: 10 });
      const partner = users?.users.find((u) => u.id !== data.user!.id);
      if (!partner) return Response.json({ ok: true, sent: 0, reason: 'no partner' }, { headers: cors });
      const { data: profs } = await db.from('records').select('user_id,data').eq('tbl', 'profile').in('user_id', [data.user.id, partner.id]);
      const theirs = (profs?.find((r) => r.user_id === partner.id)?.data ?? {}) as Record<string, unknown>;
      const prefs = (theirs.activity_prefs ?? {}) as Record<string, boolean>;
      if (prefs[kind] === false) return Response.json({ ok: true, sent: 0, reason: 'muted' }, { headers: cors });
      const lang: Lang = 'en'; // Arabic is switched off in the app for now
      const clean: Record<string, string> = {};
      for (const [k, v] of Object.entries(params)) clean[k] = String(v).slice(0, 80);
      if (kind === 'workout' && clean.day) clean.day = DAY[lang][clean.day] ?? clean.day;
      let text = spec.text[lang];
      if (kind === 'question') {
        const { data: answered } = await db.from('household_records').select('row_id').eq('tbl', 'answers').eq('row_id', `${clean.date}|${partner.id}`).eq('deleted', false).maybeSingle();
        if (answered) text = BOTH_ANSWERED[lang];
      }
      const sent = await sendTo(partner.id, {
        title: `${spec.emoji} ${spec.label}`, // no names on notifications
        body: fill(text, clean),
        tag: `activity-${kind}`,
        url: spec.url,
      });
      return Response.json({ ok: true, sent }, { headers: cors });
    }
    if (reqBody?.nudge) {
      const text = String(reqBody.nudge).trim().slice(0, 120);
      if (!text) return Response.json({ error: 'empty' }, { status: 400, headers: cors });
      // At most one nudge every 15 seconds per person.
      const { data: recent } = await db
        .from('nudge_log')
        .select('id')
        .eq('from_user', data.user.id)
        .not('text', 'like', 'update:%') // "update ready" notices are logged here too
        .gt('created_at', new Date(Date.now() - 15_000).toISOString())
        .limit(1);
      if (recent?.length) return Response.json({ error: 'slow down' }, { status: 429, headers: cors });
      await db.from('nudge_log').insert({ from_user: data.user.id, text });
      // The app is limited to two accounts: the partner is the other one.
      const { data: users } = await db.auth.admin.listUsers({ perPage: 10 });
      const partner = users?.users.find((u) => u.id !== data.user!.id);
      if (!partner) return Response.json({ ok: true, sent: 0, reason: 'no partner' }, { headers: cors });
      const sent = await sendTo(partner.id, { title: '💬 Message', body: text, tag: `nudge-${Date.now()}`, url: '/FIT/us' }); // no names
      return Response.json({ ok: true, sent }, { headers: cors });
    }
    const st = await userState(data.user.id, localNow('UTC').date);
    const [title, body] = TEXT[st.lang].test;
    const sent = await sendTo(data.user.id, { title, body, tag: 'replete-test', url: '/FIT/settings/reminders' });
    return Response.json({ ok: true, sent }, { headers: cors });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500, headers: cors });
  }
});
