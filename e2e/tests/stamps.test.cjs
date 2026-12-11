// Every check saves the time it happened (row.at), and the time shows next to it.
const { test, open, richSeed, MUSTAFA, A } = require('../helpers.cjs');

test('checks are stamped with their time', async (browser, c) => {
  const db = richSeed();
  const today = new Date().toISOString().slice(0, 10);
  db.household = db.household.filter((r) => !(r.data?.date === today && r.data?.by === A));
  db.records = db.records.filter((r) => !(r.user_id === A && r.data?.date === today && r.tbl === 'water_days'));
  const { ctx, page, errors, go, text } = await open(browser, MUSTAFA, db, '/life/habits');
  await page.locator('main ul button[aria-pressed=false]').first().click();
  await go('/islam');
  await page.getByRole('button', { name: /^Fajr/ }).first().click();
  await page.waitForTimeout(500);
  c.ok(/Fajr[\s\S]{0,40}\d{1,2}:\d\d [AP]M/.test(await text()), 'no time next to Fajr');
  await go('/fuel');
  const add = page.getByRole('button', { name: /^Add \d+ ml/ }).first();
  await add.click();
  await page.waitForTimeout(300);
  await add.click();
  await page.waitForTimeout(800);
  c.ok(((await text()).match(/\d{1,2}:\d\d [AP]M \+\d+ ml/g) || []).length >= 2, 'water adds have no times');
  await page.waitForTimeout(1500);
  const mine = [...db.household, ...db.records].filter((r) => (r.data?.by === A || r.user_id === A) && r.data?.date === today);
  const at = (tbl) => mine.find((r) => r.tbl === tbl)?.data?.at ?? {};
  c.ok(at('habit_logs')._, 'habit tick saved without a time');
  c.ok(at('islam_days')['prayers.fajr'], 'Fajr saved without a time');
  c.ok((at('water_days')['ml~'] || []).length >= 2, 'water adds saved without times');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();
});
