// What to revise today: due surahs come up a few at a time, and how it went decides when each comes back.
const fs = require('node:fs');
const { test, open, richSeed, MUSTAFA, A, B } = require('../helpers.cjs');
const PHONE = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 };
const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

test('Quran revision', async (browser, c) => {
  const db = richSeed();
  const like = db.household.find((r) => r.tbl === 'quran');
  db.household = db.household.filter((r) => r.tbl !== 'quran');
  const add = (by, surah, extra = {}) =>
    db.household.push({ ...like, row_id: `${surah}|${by}`, data: { by, surah, ayahs: 0, status: 'memorized', reviewed: null, updated_at: '', ...extra } });
  add(A, 78, { reviewed: day(20), every: 14, grade: 'easy' }); // due
  add(A, 112, { reviewed: day(8) }); // revised before gaps existed: 7 days, due
  add(A, 113, { reviewed: day(2), every: 7 }); // not due
  add(A, 67, { status: 'learning', ayahs: 10, reviewed: day(9), every: 3 }); // due, the part memorized
  add(A, 114, { at: { _: new Date().toISOString() } }); // memorized today: from tomorrow
  add(A, 2, { reviewed: day(60) }); // long, the most overdue: a day by itself
  add(B, 1);
  const row = (s) => db.household.find((r) => r.tbl === 'quran' && r.row_id === `${s}|${A}`).data;
  const s = await open(browser, MUSTAFA, db, '/islam/quran', PHONE);
  const { page } = s;
  const shot = async (name) => process.env.SHOTS && (fs.mkdirSync(process.env.SHOTS, { recursive: true }), await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
  const names = () => page.locator('main section[aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  const grade = async (surah, g) => {
    await page.locator(`main section[aria-label="${surah}"]`).getByRole('button', { name: g }).click();
    await page.waitForTimeout(1500);
  };
  await page.getByRole('link', { name: '1 surah to revise today' }).click();
  await page.waitForTimeout(1200);
  c.ok((await names()).join() === 'Al-Baqarah' || (await names()).length === 1, `a long surah isn’t a day by itself: ${await names()}`);
  await page.getByRole('button', { name: '3 more waiting' }).click();
  await page.waitForTimeout(400);
  const all = await names();
  c.ok(all.length === 4, `due: ${all}`);
  c.ok(/10 of 30 verses/.test(await s.text()), 'part of a surah not named');
  const [, naba, , ikhlas] = all; // most overdue first: Al-Baqarah (53 days), An-Naba and Al-Mulk (6), Al-Ikhlas (1)
  c.ok(/Naba/.test(naba) && /Ikhlas/.test(ikhlas), `order: ${all}`);
  await grade(ikhlas, 'Easy');
  c.ok(row(112).reviewed === day(0) && row(112).every === 7, `first easy: ${JSON.stringify(row(112))}`);
  c.ok(row(112).status === 'memorized', 'status lost');
  const nabaNo = row(78);
  await grade(naba, 'Easy');
  c.ok(row(78).reviewed === day(0) && row(78).every === 28, `easy should double 14: ${JSON.stringify(row(78))}`);
  await grade(naba, 'Forgot'); // changing it the same day counts from before
  c.ok(row(78).every === 1 && row(78).before.every === 14, `changed: ${JSON.stringify(row(78))}`);
  await grade(naba, 'Forgot'); // and tapping it again takes it back
  c.ok(row(78).reviewed === nabaNo.reviewed && row(78).every === 14 && row(78).grade === 'easy', `undone: ${JSON.stringify(row(78))}`);
  c.ok(/^1 surah left/m.test(await s.text()) && (await names())[0] === all[0], 'today’s share moved while going through it');
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(400);
  await shot('revise');
  // Bana's rows are hers.
  c.ok(!db.household.find((r) => r.row_id === `1|${B}`).data.reviewed, 'her row changed');
  // Logging memorizing or editing the surah keeps its revision.
  await s.go('/islam/quran');
  await page.getByPlaceholder('Search a surah').fill('112');
  await page.waitForTimeout(400);
  await page.locator('main li button').first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(1500);
  c.ok(row(112).every === 7 && row(112).grade === 'easy', 'saving the surah dropped its revision');
  c.ok(!s.errors.length, s.errors.join(' ; '));
});
