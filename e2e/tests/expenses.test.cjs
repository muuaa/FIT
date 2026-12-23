// Expense categories: Coffee is now Beverages, and what was saved under Coffee counts there.
const fs = require('node:fs');
const { test, open, richSeed, MUSTAFA, A } = require('../helpers.cjs');

test('Coffee became Beverages, old expenses included', async (browser, c) => {
  const db = richSeed();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const like = db.household.find((r) => r.tbl === 'expenses');
  const add = (id, amount, category, note) =>
    db.household.push({ ...like, row_id: id, data: { id, date: today, amount, category, note, by: A, created_at: now } });
  db.household = db.household.filter((r) => r.tbl !== 'expenses');
  add('c1', 2, 'Coffee', '');
  add('c2', 3, 'Coffee', 'Latte');
  add('c3', 4, 'Beverages', 'Juice');
  const s = await open(browser, MUSTAFA, db, '/life/money', { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 });
  await s.page.waitForTimeout(1000);
  const shot = async (name) => process.env.SHOTS && (fs.mkdirSync(process.env.SHOTS, { recursive: true }), await s.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
  const before = await s.text();
  c.ok(!/Coffee/.test(before), 'Coffee still shown');
  c.ok(/🥤 Beverages\s*\S*\s?9(\.00)?\b/.test(before), `old and new not counted together: ${before.slice(0, 500)}`);
  await shot('page');
  // The one ＋ on the page is the big one on the Spent card.
  const plus = s.page.getByRole('button', { name: 'Add expense' });
  c.ok((await plus.count()) === 1, 'more than one ＋ for expenses');
  const box = await plus.boundingBox();
  c.ok(box.width >= 48 && box.height >= 48 && box.y > 100, `＋ not big on the card: ${JSON.stringify(box)}`);
  await plus.click();
  const sheet = s.page.getByRole('dialog');
  await s.page.waitForTimeout(600);
  c.ok((await sheet.getByRole('button', { name: 'Beverages' }).getAttribute('aria-pressed')) === 'true', 'last used category not picked');
  for (const n of ['Petrol', 'Household', 'Gifts', 'Charity', 'Travel']) c.ok(await sheet.getByRole('button', { name: n }).count(), `no ${n}`);
  const cut = await sheet.locator('button[aria-pressed] span:last-child').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
  c.ok(!cut.length, `names cut off: ${cut}`);
  await shot('sheet');
  await sheet.getByRole('button', { name: 'Charity' }).click();
  await sheet.getByLabel('Amount').fill('5');
  await sheet.getByRole('button', { name: /^Add/ }).last().click();
  await s.page.waitForTimeout(1500);
  c.ok(db.household.some((r) => r.tbl === 'expenses' && r.data.category === 'Charity' && r.data.amount === 5), 'new category not saved');
  c.ok(db.household.filter((r) => r.data?.category === 'Coffee').length === 2, 'saved expenses were rewritten');
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();
});
