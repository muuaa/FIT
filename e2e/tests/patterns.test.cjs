// Patterns link sleep, prayer, water and azkar when the days really differ.
const { test, open, seed, MUSTAFA, A } = require('../helpers.cjs');

const iso = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const now = new Date().toISOString();

test('patterns connect sleep, prayer, water and azkar', async (browser, c) => {
  const db = seed();
  db.records = db.records.filter((r) => r.user_id !== A || r.tbl === 'profile');
  db.household = db.household.filter((r) => r.tbl === 'habits');
  const rec = (tbl, row_id, data) => db.records.push({ user_id: A, tbl, row_id, data, deleted: false, updated_at: now });
  const home = (tbl, row_id, data) => db.household.push({ tbl, row_id, data, deleted: false, updated_at: now, updated_by: A });
  for (let n = 1; n <= 14; n++) {
    const good = n % 2 === 0;
    const date = iso(n);
    rec('sleep_logs', date, { date, bed: good ? '22:30' : '01:30', wake: good ? '06:30' : '06:30', quality: 0, nap_min: 0, note: '' });
    rec('water_days', date, { date, ml: good ? 4200 : 1500 });
    rec('checkins', date, { date, mood: good ? 4 : 3, energy: good ? 5 : 2, stress: 2, note: '' });
    home('islam_days', `${date}|${A}`, { date, by: A, prayers: good ? { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true } : { dhuhr: true, asr: true }, azkar: { morning: good }, counts: {}, pages: 0, tasbih: 0 });
    if (good) home('habit_logs', `h1|${date}|${A}`, { habit_id: 'h1', date, by: A });
  }
  const { ctx, page, errors, text } = await open(browser, MUSTAFA, db, '/life/insights');
  await page.getByRole('tab', { name: '30 days' }).click();
  await page.waitForTimeout(800);
  const t = await text();
  c.ok(/After 7\+ hours of sleep you pray 5 of 5 on average, vs 2 after shorter nights/.test(t), 'sleep → prayers missing');
  c.ok(/You pray Fajr 100% of the time when you sleep before midnight, vs 0%/.test(t), 'bedtime → Fajr missing');
  c.ok(/Your energy is 5\/5 on days you reach your water goal, vs 2\/5/.test(t), 'water → energy missing');
  c.ok(/morning azkar you finish 100% of your habits, vs 0%/.test(t), 'azkar → habits missing');
  c.ok(!t.includes('NaN'), 'NaN on the page');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();
});
