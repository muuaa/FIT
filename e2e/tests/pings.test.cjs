// Praying, azkar and Quran tell the partner (a notification they can switch off); past days don't.
const { test, open, richSeed, MUSTAFA, A } = require('../helpers.cjs');

test('partner pings for prayers, azkar and Quran', async (browser, c) => {
  const db = richSeed();
  const today = new Date().toISOString().slice(0, 10);
  db.household = db.household.filter((r) => !(r.tbl === 'islam_days' && r.data?.date === today && r.data?.by === A));
  const { ctx, page, errors, go } = await open(browser, MUSTAFA, db, '/islam');
  const sent = (kind) => (db.calls || []).filter((x) => x.as === 'Mustafa' && x.body.activity?.kind === kind);
  await page.getByRole('button', { name: /^Asr/ }).first().click();
  await page.waitForTimeout(800);
  c.ok(sent('prayer').some((x) => x.body.activity.params.prayer === 'Asr'), `no prayer ping: ${JSON.stringify((db.calls || []).map((x) => x.body))}`);
  const n = sent('prayer').length;
  await page.getByRole('button', { name: /^Asr/ }).first().click(); // untick: nothing to announce
  await page.waitForTimeout(500);
  c.ok(sent('prayer').length === n, 'unticking sent a ping');
  await page.getByRole('button', { name: 'Mark Evening azkar done' }).click();
  await page.waitForTimeout(600);
  c.ok(sent('azkar').some((x) => x.body.activity.params.which === 'evening'), 'no azkar ping');
  await go('/settings/reminders');
  const txt = await page.locator('main').innerText();
  c.ok(/Prays/.test(txt) && /Reads Quran/.test(txt), 'prayer/Quran switches missing in Settings');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();
});
