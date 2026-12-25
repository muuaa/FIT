// Home's bell: today's reminders with a checkbox each. Whatever is done, there or anywhere else in the
// app, takes its notification off the phone.
const { test, open, richSeed, MUSTAFA, BANA } = require('../helpers.cjs');

const DAY = '2026-12-28'; // a Monday
const T = '2020-01-01T00:00:00Z';
/** The app's clock at that time, and an Android bridge that remembers which notifications it was told to clear. */
const phone = (time, android = true) => ({
  fn: ({ iso, android }) => {
    const D = Date;
    const off = new D(iso).getTime() - D.now();
    window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } };
    if (!android) {
      // A browser: headless Chromium can't show notifications, so stand-ins for the website's own.
      window.__shown = ['custom-r-med-09:00', 'nudge-1'];
      ServiceWorkerRegistration.prototype.getNotifications = async () => window.__shown.map((tag) => ({ tag, close: () => (window.__shown = window.__shown.filter((x) => x !== tag)) }));
      return;
    }
    window.__cleared = [];
    window.BTNative = {
      appVersion: () => 38, fcmToken: () => '', ready() {}, notificationStatus: () => 'granted', requestNotifications() {}, openNotificationSettings() {}, openExternal() {},
      clearNotifications: (j) => (window.__cleared = JSON.parse(j)),
    };
  },
  arg: { iso: `${DAY}T${time}:00`, android },
});
const rem = (id, kind, extra = {}) => ({ id, kind, title: '', times: [], days: [], enabled: true, smart: true, tz: 'Asia/Amman', opts: null, created_at: T, ...extra });
const seeded = () => {
  const db = richSeed();
  for (const p of db.records.filter((r) => r.tbl === 'profile')) p.data = { ...p.data, prayer_place: { name: 'Amman', lat: 31.95, lng: 35.93 } };
  db.reminders = [
    rem('r-pray', 'prayer', { opts: { before: 0 } }),
    rem('r-azkar', 'azkar', { opts: { morning: true, evening: true, sleep: '' } }),
    rem('r-water', 'water', { times: ['10:00', '12:00', '14:00', '16:00'] }),
    rem('r-supp', 'supplements', { times: ['09:00'] }),
    rem('r-gym', 'workout', { times: ['17:00'], days: [1] }),
    rem('r-habit', 'habit', { title: 'h2', times: ['08:00'] }),
    rem('r-med', 'custom', { title: 'Take medicine', times: ['09:00', '21:00'], opts: { repeat: 'daily', every: 1, start: '2026-12-01', emoji: '💊', note: 'With food' } }),
    rem('r-eyes', 'custom', { title: 'Rest your eyes', opts: { repeat: 'daily', every: 1, start: '2026-12-01', emoji: '👀', interval: { mins: 60, from: '09:00', to: '20:00' } } }),
    rem('r-off', 'custom', { title: 'Switched off', times: ['09:00'], enabled: false, opts: { repeat: 'daily' } }),
    rem('r-tue', 'custom', { title: 'Tuesday thing', times: ['09:00'], days: [2], opts: { repeat: 'weekly', start: '2026-12-01' } }),
  ];
  return db;
};
const small = { timezoneId: 'Asia/Amman', viewport: { width: 360, height: 780 } };
const cleared = (page) => page.evaluate(() => window.__cleared);
const bell = (page) => page.getByRole('button', { name: /^Reminders/ });

test('Reminders list on Home', async (browser, c) => {
  const db = seeded();
  const { ctx, page, errors, go } = await open(browser, MUSTAFA, db, '/', small, phone('13:10'));
  await bell(page).click();
  const sheet = page.getByRole('dialog', { name: 'Today’s reminders' });
  await sheet.waitFor({ timeout: 3000 });
  const box = (name) => sheet.getByRole('checkbox', { name });
  const names = (group) => sheet.getByRole('region', { name: group }).getByRole('checkbox').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  const all = (await sheet.innerText());
  c.ok(!/Switched off|Tuesday thing/.test(all), 'shows reminders that are off or not due today');
  let waiting = await names('Waiting');
  c.ok(waiting.some((x) => /^Dhuhr/.test(x)) && waiting.includes('Take medicine, 9:00 AM') && waiting.includes('Rest your eyes, 1:00 PM') && waiting.includes('Drink water, 12:00 PM'), `waiting: ${waiting.join(' | ')}`);
  let later = await names('Later today');
  c.ok(later.some((x) => /^Isha/.test(x)) && later.includes('Take medicine, 9:00 PM') && later.includes('Workout, 5:00 PM'), `later: ${later.join(' | ')}`);
  c.ok([...waiting, ...later].filter((x) => /Rest your eyes/.test(x)).length === 1, 'an hourly reminder is listed more than once');
  const label = await page.locator('header button[aria-label^="Reminders"]').getAttribute('aria-label');
  c.ok(label === `Reminders, ${waiting.length} waiting`, `bell says ${label}, ${waiting.length} waiting`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/list.png` });

  // Things with a tick of their own in the app are really ticked; the rest are saved for the server.
  for (const n of [/^Dhuhr/, /^Morning azkar/, /^Supplements/, /^Read/, 'Take medicine, 9:00 AM', /^Rest your eyes/, /^Drink water/]) {
    await box(n).click();
    await page.waitForTimeout(250);
  }
  let tags = await cleared(page);
  for (const tag of ['islam-p-dhuhr', 'islam-a-morning', 'replete-supplements', 'habit-h2', 'custom-r-med-09:00', 'custom-r-eyes', 'custom-r-eyes-11:00', 'replete-water']) c.ok(tags.includes(tag), `${tag} not cleared`);
  for (const tag of ['custom-r-med-21:00', 'islam-p-isha', 'replete-workout']) c.ok(!tags.includes(tag), `${tag} cleared but not done`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ticked.png` });
  await page.waitForTimeout(4000); // synced
  const row = (tbl, id, from = db.records) => from.find((r) => r.tbl === tbl && r.row_id === id && r.user_id !== BANA.id)?.data;
  const day = row('islam_days', `${DAY}|${MUSTAFA.id}`, db.household);
  c.ok(day?.prayers?.dhuhr && day?.azkar?.morning, `prayer and azkar not ticked for real: ${JSON.stringify(day)}`);
  c.ok(row('habit_logs', `h2|${DAY}|${MUSTAFA.id}`, db.household), 'habit not ticked for real');
  c.ok(row('water_days', DAY)?.ml === 250, `water: ${JSON.stringify(row('water_days', DAY))}`);
  c.ok(row('reminder_ticks', `r-med|${DAY}`)?.times.join() === '09:00', `medicine tick: ${JSON.stringify(row('reminder_ticks', `r-med|${DAY}`))}`);
  c.ok(row('reminder_ticks', `r-eyes|${DAY}`)?.times.includes('13:00'), 'hourly tick not saved');

  // Unticking brings it back; ticking ahead settles a later one.
  await box('Take medicine, 9:00 AM').click();
  await box(/^Drink water/).click();
  await box(/^Workout/).click();
  await page.waitForTimeout(400);
  tags = await cleared(page);
  c.ok(!tags.includes('custom-r-med-09:00') && !tags.includes('replete-water') && tags.includes('replete-workout'), `after unticking: ${tags}`);
  waiting = await names('Waiting');
  c.ok(waiting.includes('Take medicine, 9:00 AM'), 'unticked one isn’t waiting again');

  // Back closes the list; doing something elsewhere in the app clears its notification too.
  await page.goBack();
  await page.waitForTimeout(500);
  c.ok(!(await sheet.count()) && new URL(page.url()).pathname === '/', 'Back didn’t just close the list');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/home.png` });
  await go('/life/habits');
  await page.getByRole('button', { name: /Read/ }).first().click();
  await page.waitForTimeout(500);
  c.ok(!(await cleared(page)).includes('habit-h2'), 'habit unticked on its page still counts as done');
  await page.getByRole('button', { name: /Read/ }).first().click();
  await page.waitForTimeout(500);
  c.ok((await cleared(page)).includes('habit-h2'), 'habit ticked on its page didn’t clear its notification');
  c.ok(!errors.length, errors.join(' ; '));

  // Her side: no bell there, and nothing of hers clears yours.
  await go('/');
  await page.evaluate(() => (window.__cleared = []));
  await page.getByRole('button', { name: 'View Bana' }).click();
  await page.waitForTimeout(1500);
  c.ok(!(await bell(page).count()), 'bell shows on your partner’s side');
  c.ok(!(await cleared(page)).length, 'your partner’s ticks cleared your notifications');
  await ctx.close();

  // From a notification the list is open; a hidden tab's reminders aren't in it; excused days have no prayers.
  const db2 = seeded();
  const her = db2.records.find((r) => r.user_id === BANA.id && r.tbl === 'profile');
  her.data = { ...her.data, hidden_tabs: ['/health'] };
  db2.records.push({ user_id: BANA.id, tbl: 'period_days', row_id: DAY, data: { date: DAY, flow: 2, source: 'manual' }, deleted: false, updated_at: T });
  const b = await open(browser, BANA, db2, '/', small, phone('13:10'));
  await b.page.goto(new URL('/?reminders=1', b.page.url()).href);
  await b.page.waitForTimeout(2000);
  const list = b.page.getByRole('dialog', { name: 'Today’s reminders' });
  c.ok(await list.count(), 'notification link didn’t open the list');
  c.ok(!/reminders=/.test(b.page.url()), `address not tidied: ${b.page.url()}`);
  const txt = (await list.count()) ? await list.innerText() : '';
  c.ok(!/Dhuhr|Isha/.test(txt), 'prayers listed on a period day');
  c.ok(!/Drink water|Workout|Supplements/.test(txt) && /Take medicine/.test(txt), 'hidden tab’s reminders listed');
  c.ok((await cleared(b.page)).includes('islam-p-dhuhr'), 'prayer notification kept on a period day');
  c.ok(!b.errors.length, b.errors.join(' ; '));
  await b.ctx.close();

  // In a browser the notifications are the website's own: ticking closes the right one.
  const w = await open(browser, MUSTAFA, seeded(), '/', small, phone('13:10', false));
  const shown = () => w.page.evaluate(() => window.__shown.join());
  c.ok((await shown()) === 'custom-r-med-09:00,nudge-1', `browser shows ${await shown()}`);
  await bell(w.page).click();
  await w.page.getByRole('checkbox', { name: 'Take medicine, 9:00 AM' }).click();
  await w.page.waitForTimeout(800);
  c.ok((await shown()) === 'nudge-1', `after ticking the browser shows ${await shown()}`);
  await w.ctx.close();
});
