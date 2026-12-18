/**
 * "What's new": after an update, a pop-up says what changed, once, on each phone.
 * Add a release at the TOP of RELEASES with every update (newest first). A new install doesn't get
 * the history: it starts from the latest one. Settings → "What's new" shows them again any time.
 */
import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { BACKGROUND } from '@/lib/background';
import { t } from '@/lib/i18n';
import { nativeAppVersion } from '@/lib/push';
import { hasSyncedBefore } from '@/lib/sync';
import { getMeta } from '@/lib/localDb';

export interface Release {
  /** Unique and increasing (date, then a letter for a second one that day). */
  id: string;
  title: string;
  items: string[];
  /** These need the Android app at least this build (versionCode) — said so to anyone on an older one. */
  apk?: { code: number; version: string };
}

export const RELEASES: Release[] = [
  {
    id: '2026-12-18b',
    title: 'A cleaner opening',
    items: [
      '✨ The app opens without the square behind the logo: just the two dots drawing the ring on the dark screen, the ripple and the spark, then it opens into the app.',
      '📲 This app version needs a one-time reinstall (uninstall, then install). Everything you’ve saved stays in your account; just sign in again and add your widgets back.',
    ],
    apk: { code: 37, version: '1.36' },
  },
  {
    id: '2026-12-18',
    title: 'Azkar updated',
    items: [
      '📿 Morning and evening azkar follow the order you read them in, with the Quls one by one and new ones: «اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ», «اللَّهُمَّ إِنِّي أَصْبَحْتُ أُشْهِدُكَ» four times, and seeking refuge from worry, grief, laziness and debt.',
      '🕌 After prayer: the three Quls each on their own, ten times «يُحْيِي وَيُمِيتُ» after Fajr and Maghrib, and the dua for beneficial knowledge after Fajr.',
      '🌙 Before sleep and waking up: more azkar, including «الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا» and what to say if you wake in the night.',
      '✅ After Dhuhr, Asr and Isha you’re only asked for the azkar of those prayers; the Fajr and Maghrib ones show only after Fajr and Maghrib.',
    ],
  },
  {
    id: '2026-12-15',
    title: 'Money month from the 15th',
    items: [
      '💸 Spending now counts from the 15th to the 14th of the next month, on the Money page, on Today and on the money widget.',
      '🗂️ Every past expense is regrouped the same way, so old months line up too.',
      '⚙️ You can pick a different start day in Settings, next to the monthly budget.',
    ],
  },
  {
    id: '2026-12-13c',
    title: 'Istighfar & salawat widgets, Quran in detail',
    apk: { code: 36, version: '1.35' },
    items: [
      '🤲 New widgets for أستغفر الله and salawat on the Prophet ﷺ: tap to count straight from your home screen, 100 a day.',
      '📿 The duas are easier to read: full tashkeel in a Quran-style font, with the meaning and source under each.',
      '✨ Three more duas: رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً, asking for pardon and well-being, and يَا مُقَلِّبَ الْقُلُوبِ.',
      '📖 Quran part in detail: log how much you listened to, read and memorized, in verses, half a page, pages, a quarter hizb (rubʿ), a hizb or a juz, plus the surah and page.',
      '🧠 Memorizing from a surah moves it on in your Quran memorization, and ticks Quran memorizing for today.',
    ],
  },
  {
    id: '2026-12-13b',
    title: 'Your daily wird',
    items: [
      '📿 Wird & duaa now has four parts, in Islam → Daily: أستغفر الله and salawat on the Prophet ﷺ 100 times each, four daily duas, and a part of the Quran.',
      '👆 Tap a zikr to count it. It fills up and ticks itself at 100, or tap the circle if you said them without counting.',
      '🤲 Duaa: tick each of the four duas once you’ve said it.',
      '📖 For the Quran part, choose Listen, Read or Memorize.',
      '✅ When all four are done, Wird & duaa is done, and so is its habit.',
    ],
  },
  {
    id: '2026-12-13',
    title: 'A fresh look for every widget, plus My reminders',
    apk: { code: 35, version: '1.34' },
    items: [
      '🎨 All widgets redone in the app’s style: dark, clean, each section in its own colour.',
      '✅ Round ticks in the lists, and a thin bar showing how far you are (habits, to-dos, supplements, water, prayers).',
      '💸 Money: today’s total up front, and your usual spends as neat chips you tap to add.',
      '📐 Widgets adapt to their size. Shrink one to a single square and it switches to a compact look.',
      '🧹 Done things leave the widgets: ticked habits, to-dos and supplements, and reminders or events that have passed. The header still shows your progress.',
      '📌 New My reminders widget: just your custom reminders, or pin the ones you want with 📌 in Settings → Reminders.',
    ],
  },
  {
    id: '2026-12-12f',
    title: 'Widgets: just today, any size',
    apk: { code: 34, version: '1.33' },
    items: [
      '🔔 The Reminders, To-do and Events widgets now show only today. Reminders already gone by are dimmed at the bottom.',
      '↔️ Resize any widget to whatever size you like: long-press it on the home screen and drag the edges.',
    ],
  },
  {
    id: '2026-12-12e',
    title: 'Do it all from the home screen',
    apk: { code: 33, version: '1.32' },
    items: [
      '💸 Money widget: tap ＋, type the amount, pick a category, done. No app needed.',
      '✅ New Habits list widget: every habit for today, tick each one right there.',
      '⏰ New Reminders widget: see what’s coming up and add a custom reminder with a time.',
      '📝 To-do, Grocery, Supplements and Events are now scrollable lists. Tick items, and add to-dos and grocery items with ＋.',
      '🧾 Bills: tap when you’ve paid (it asks first). 📿 Azkar: mark them said. 💌 Partner: send a nudge.',
    ],
  },
  {
    id: '2026-12-12d',
    title: 'Four more widgets',
    apk: { code: 32, version: '1.31' },
    items: [
      '🛒 Grocery list: what’s still to get. Tap an item to tick it off without opening the app.',
      '📊 This week: you and your partner side by side: habits, water, workouts and sleep.',
      '🏋️ Workout: today’s day in your split, done or not, and how many this week.',
      '🧾 Bills: the next bill or subscription due, and when.',
    ],
  },
  {
    id: '2026-12-12c',
    title: 'Everyday widgets: money and more',
    apk: { code: 31, version: '1.30' },
    items: [
      '💸 Money: what you spent today and this month (and what’s left of the budget). Your usual spends are one tap each, without opening the app; ＋ opens “Add expense”.',
      '💊 Supplements: your next one; tap when you’ve taken it.',
      '☑️ To-do: your next to-do today; tap when it’s done.',
      '📅 Next event: what’s next on your calendar, today or tomorrow.',
      '😴 Sleep: how long you slept last night.',
    ],
  },
  {
    id: '2026-12-12b',
    title: 'Widgets that work without opening the app',
    apk: { code: 30, version: '1.29' },
    items: [
      '💧 Tapping a widget now saves right away, in the background: water, prayer, habits, mood and tasbih. The app no longer opens.',
      '✨ New widgets: Next habit (tap when it’s done), Mood (five faces, one tap) and Tasbih (every tap is +1).',
      '🕌 Every widget shows its own picture in the widget list, and they refresh by themselves every hour.',
      '👀 Looking at your partner’s day now shows their Us page as they see it, with your moments in the timeline.',
      '🎉 And this: a note like this one after every update.',
    ],
  },
  {
    id: '2026-12-11',
    title: 'Home-screen widgets and partner timeline',
    apk: { code: 29, version: '1.28' },
    items: [
      'Widgets for water, prayers, azkar and your partner’s latest.',
      'See when your partner did things today, with times, on the Us page.',
      'Sleep totals now match Samsung Health.',
    ],
  },
];

const KEY = 'fit.news.seen';
const read = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const write = (id: string) => {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* fine */
  }
};

/**
 * Releases this phone hasn't been shown yet. A new install has none (it starts at the latest); a phone
 * that already had the app before this pop-up existed gets the latest one.
 */
function unseen(hadApp: boolean): Release[] {
  const latest = RELEASES[0]?.id;
  if (!latest) return [];
  const seen = read();
  if (!seen) {
    write(latest);
    return hadApp ? [RELEASES[0]] : [];
  }
  return RELEASES.filter((r) => r.id > seen).slice(0, 3);
}

const useNews = create<{ open: Release[] | null }>()(() => ({ open: null }));

/** Show what's new again (Settings). */
export function showWhatsNew(): void {
  useNews.setState({ open: RELEASES.slice(0, 3) });
}

export function WhatsNew() {
  const open = useNews((s) => s.open);
  const [native] = useState(nativeAppVersion);
  useEffect(() => {
    if (BACKGROUND) return;
    // Had this phone used the app before (decided now, before this visit's first sync)?
    const hadApp = hasSyncedBefore() && Boolean(getMeta().welcomed);
    // Not over the first-run screen: wait until that's done.
    const check = () => {
      if (!getMeta().welcomed) return false;
      const u = unseen(hadApp);
      if (u.length) useNews.setState({ open: u });
      return true;
    };
    if (check()) return;
    const id = window.setInterval(() => check() && window.clearInterval(id), 1500);
    return () => window.clearInterval(id);
  }, []);
  if (!open) return null;
  const close = () => {
    write(RELEASES[0].id);
    useNews.setState({ open: null });
  };
  return (
    <Sheet
      open
      onClose={close}
      title={t('What’s new')}
      footer={
        <Button variant="primary" block onClick={close}>
          {t('Got it')}
        </Button>
      }
    >
      <div className="space-y-5 pb-2">
        {open.map((r) => (
          <section key={r.id}>
            <div className="mb-2 flex items-center gap-2">
              <Sparkles size={16} className="shrink-0 text-accent" />
              <h3 className="text-[15px] font-semibold">{t(r.title)}</h3>
            </div>
            <ul className="space-y-2">
              {r.items.map((x) => (
                <li key={x} className="rounded-2xl bg-white/[0.035] px-3 py-2.5 text-sm leading-snug text-ink-2">
                  {t(x)}
                </li>
              ))}
            </ul>
            {r.apk && native > 0 && native < r.apk.code && (
              <p className="mt-2 rounded-2xl bg-mood/10 px-3 py-2 text-xs text-ink-2">
                {t('Some of this needs the app update {v}: install it from the update banner.', { v: r.apk.version })}
              </p>
            )}
          </section>
        ))}
      </div>
    </Sheet>
  );
}
