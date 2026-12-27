/**
 * "What's new" releases (newest first). Plain data with no imports, so the build can read it too:
 * build.json carries the newest release, and the server notifies phones still on an older build.
 * Add a release at the TOP with every update worth telling people about. Don't add to one that's already live:
 * give the news its own release, with a new id, so it gets its own title and its own notification.
 */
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
    id: '2026-12-27b',
    title: 'More ways to make it yours',
    items: [
      '🎨 Settings › Appearance now takes any colour you like: slide along the whole rainbow.',
      '🌿 Four new ready looks: Tatreez, Olive, Moonlight and Sweet. And new patterns: moons, tatreez, leaves and hearts.',
      '✏️ Choose how boxes look, and the lettering of the whole app.',
      '🎲 Tap Surprise me for a look you didn’t expect, and keep the ones you love.',
    ],
  },
  {
    id: '2026-12-27',
    title: 'Know when there’s an answer',
    items: [
      '💭 Get a notification when the question of the day is answered. It never shows a name or the answer. You can switch it off in Settings › Reminders.',
    ],
  },
  {
    id: '2026-12-26c',
    title: 'Quieter on period days, and news you missed',
    items: [
      '🌸 No prayer or Duha notifications on period days, even before you open the app that day.',
      '📱 Android 1.39 fills the black strips at the top and bottom of the screen.',
      '🌗 Every screen is a softer dark: easier to read, and not so black.',
      '✨ What’s new pops up after every update again. It skipped Android 1.39, so those two lines are here now.',
    ],
    apk: { code: 40, version: '1.39' },
  },
  {
    id: '2026-12-26b',
    title: 'Smoother and safer',
    items: [
      '✍️ What you type is always kept: your weekly review, notes, journal and mood save even if you leave the page straight away.',
      '📶 With no internet the app opens at once, and you stay signed in with your partner’s name still there.',
      '🌙 At midnight the app moves on to the new day, but no longer closes what you’re still writing.',
      '🧾 Bills due on the 31st go back to the 31st after a shorter month.',
      '🔧 And many small fixes, from the Back button to prayer days and reminders.',
    ],
  },
  {
    id: '2026-12-26',
    title: 'Three new things',
    items: [
      '💬 Us has a question of the day. You both answer, and the answers open once you’ve both written yours.',
      '📖 Quran memorization now tells you what to revise today. Say how it went, and each surah comes back when it’s time.',
      '🎯 Expenses can have a monthly limit for each category, like Food or Petrol, and shows what’s left.',
    ],
  },
  {
    id: '2026-12-25c',
    title: 'The whole screen',
    items: [
      '📱 The app fills your screen, from behind the clock at the top to the very bottom. This part needs the new Android app.',
      '👇 The bottom bar is now part of the screen’s edge: full width, with more room for each button.',
      '🌗 Every screen is a softer dark: easier to read, and not so black.',
    ],
    apk: { code: 40, version: '1.39' },
  },
  {
    id: '2026-12-25b',
    title: 'Make it yours',
    items: [
      '🎨 Settings has a new Appearance page: eight ready looks, or your own colour, brightness, background and icons.',
      '👀 Every change shows at once, and only on your side. Your partner picks their own.',
      '✨ The bar at the top of every page is lighter and blends into the page.',
    ],
  },
  {
    id: '2026-12-25',
    title: 'Fewer notifications',
    items: [
      '🔔 A new bell on Home lists today’s reminders. Tick one there when it’s done.',
      '🧹 Notifications about things you’ve done disappear by themselves, wherever in the app you ticked them. This part needs the new Android app.',
      '🌙 Every screen now has the same dark look as Home.',
      '📲 This version installs over the one you have. Nothing to uninstall, and everything stays as it is.',
    ],
    apk: { code: 38, version: '1.37' },
  },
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
