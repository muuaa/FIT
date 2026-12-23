// Money months: either of you can set both start days, and every past month can be found from the Expenses page.
const fs = require('node:fs');
const { test, open, richSeed, MUSTAFA, BANA, A, B } = require('../helpers.cjs');

const PHONE = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 };
const NOW = new Date('2026-12-23T10:00:00Z');
const mine = (page) => page.getByRole('button', { name: 'My money month starts on' });
const banas = (page) => page.getByRole('button', { name: 'Bana’s money month starts on' });

function seeded() {
  const db = richSeed();
  const like = db.household.find((r) => r.tbl === 'expenses');
  db.household = db.household.filter((r) => r.tbl !== 'expenses');
  const add = (id, date, amount, by) =>
    db.household.push({ ...like, row_id: id, data: { id, date, amount, category: 'Food', note: id, by, created_at: `${date}T10:00:00Z` } });
  add('early-nov', '2026-11-01', 10, A);
  add('mid-nov', '2026-11-14', 20, B);
  add('payday-nov', '2026-11-15', 40, A);
  add('late-nov', '2026-11-30', 80, B);
  add('early-dec', '2026-12-14', 160, A);
  add('now-dec', '2026-12-20', 320, A);
  const prof = db.records.find((r) => r.user_id === A && r.tbl === 'profile');
  prof.data = { ...prof.data, month_start: 15 };
  db.household.push({ ...like, tbl: 'home_settings', row_id: 'main', data: { id: 'main', monthly_budget: 900, currency: 'JOD' } });
  return db;
}

const freeze = { fn: (t) => {
  const D = Date, off = t - D.now();
  window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } };
}, arg: NOW.getTime() };

test('Months list and both start days', async (browser, c) => {
  const db = seeded();
  const settings = () => db.household.find((r) => r.tbl === 'home_settings' && r.row_id === 'main').data;
  const s = await open(browser, MUSTAFA, db, '/life/money', PHONE, freeze);
  const { page } = s;
  const shot = async (name) => process.env.SHOTS && (fs.mkdirSync(process.env.SHOTS, { recursive: true }), await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
  const has = async (...ids) => {
    const t = await s.text();
    return ['early-nov', 'mid-nov', 'payday-nov', 'late-nov', 'early-dec', 'now-dec'].filter((x) => t.includes(x)).join() === ids.join();
  };
  const label = () => page.locator('main button[aria-haspopup="dialog"]').filter({ hasText: '–' });
  c.ok(await has('now-dec'), 'this month isn’t Dec 15 on');
  await shot('expenses');
  await label().click();
  await page.waitForTimeout(600);
  const sheet = page.getByRole('dialog', { name: 'Months' });
  const rows = (await sheet.locator('li').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  c.ok(rows.length === 3, `months: ${rows}`);
  c.ok(/2 expenses.*30/.test(rows[2]) && /3 expenses.*280/.test(rows[1]) && /1 expense .*320/.test(rows[0]), `months or totals wrong: ${rows.join(' | ')}`);
  await shot('months');
  await sheet.locator('li button').nth(1).click();
  await page.waitForTimeout(600);
  c.ok((await page.getByRole('dialog').count()) === 0, 'sheet stayed open after picking');
  c.ok(await has('payday-nov', 'late-nov', 'early-dec'), 'Nov 15 – Dec 14 shows the wrong expenses');

  // Bana still has her own calendar month; set it to the 15th from his phone. His stays.
  await label().click();
  await page.waitForTimeout(500);
  c.ok(/Day 15/.test(await mine(page).innerText()), 'his start day from before was lost');
  c.ok(/The 1st/.test(await banas(page).innerText()), 'hers should still be the 1st');
  await banas(page).click();
  await page.waitForTimeout(400);
  await page.goBack(); // Back closes only the picker
  await page.waitForTimeout(500);
  c.ok((await page.getByRole('dialog').count()) === 1, 'Back didn’t close just the picker');
  await banas(page).click();
  await page.getByRole('option', { name: 'Day 15' }).click();
  await page.waitForTimeout(2000);
  c.ok(settings().month_starts?.[B] === 15 && !(A in settings().month_starts), `saved: ${JSON.stringify(settings())}`);
  c.ok(settings().monthly_budget === 900 && settings().currency === 'JOD', 'budget or currency changed');
  c.ok(!db.writes.some((w) => JSON.stringify(w).includes('"tbl":"profile"')), 'a profile was written');

  // His to the 1st: November is now one whole month.
  await mine(page).click();
  await page.getByRole('option', { name: /The 1st/ }).click();
  await page.waitForTimeout(600);
  await sheet.locator('li button', { hasText: 'November 2026' }).click();
  await page.waitForTimeout(600);
  c.ok(await has('early-nov', 'mid-nov', 'payday-nov', 'late-nov'), 'calendar November is wrong');
  await page.waitForTimeout(1500);
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();

  // On her phone it's the 15th, in Expenses and in Settings; his shows as the 1st.
  const h = await open(browser, BANA, db, '/life/money', PHONE, freeze);
  const ht = await h.text();
  c.ok(/now-dec/.test(ht) && !/early-dec/.test(ht), 'her month doesn’t start on the 15th');
  await h.go('/settings');
  c.ok(/Day 15/.test(await mine(h.page).innerText()), 'her Settings don’t show the 15th');
  const his = h.page.getByRole('button', { name: 'Mustafa’s money month starts on' });
  c.ok(/The 1st/.test(await his.innerText()), 'his isn’t the 1st on her phone');
  await his.scrollIntoViewIfNeeded();
  if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/settings.png` });
  c.ok(!h.errors.length, h.errors.join(' ; '));
  await h.ctx.close();
});
