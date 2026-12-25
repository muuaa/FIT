// A round of small bugs found by using every screen (Dec 25 2026).
const { test, open, richSeed, MUSTAFA, BANA, A, B } = require('../helpers.cjs');

const rec = (user_id, tbl, row_id, data) => ({ user_id, tbl, row_id, data, deleted: false, updated_at: new Date().toISOString() });
const home = (tbl, row_id, data) => ({ tbl, row_id, data, deleted: false, updated_at: new Date().toISOString(), updated_by: A });

test('sheets after a refresh, scrolling, overnight pages, bills on the 31st, links', async (browser, c) => {
  const db = richSeed();
  db.household.push(home('bills', 'b31', { id: 'b31', name: 'Rent', emoji: '🏠', amount: 300, cycle: 'monthly', next_due: '2027-01-31', category: 'Bills', log_expense: false, created_at: '2026-01-01T00:00:00Z' }));
  db.household.push(home('wishes', 'w1', { id: 'w1', title: 'Lamp', type: 'get', for: 'both', status: 'idea', cost: null, link: 'example.com/lamp', note: '', created_by: A, created_at: '2026-01-01T00:00:00Z' }));
  const { ctx, page, errors, go, text } = await open(browser, MUSTAFA, db, '/life/habits', { viewport: { width: 360, height: 780 }, timezoneId: 'Asia/Amman' });
  const sheets = () => page.locator('[role=dialog]').count();
  const back = async () => {
    await page.evaluate(() => history.back());
    await page.waitForTimeout(500);
  };

  // Refreshed with a sheet open: the next sheet still closes with one Back.
  await page.getByRole('button', { name: 'New habit' }).first().click();
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'New habit' }).first().click();
  await page.waitForTimeout(400);
  await back();
  c.ok(!(await sheets()) && new URL(page.url()).pathname === '/life/habits', `after a refresh Back left ${await sheets()} sheet(s) on ${page.url()}`);

  // Been far down Settings before; a new visit starts at the top and a sheet doesn't throw you down again.
  const link = (href) => page.evaluate((h) => document.querySelector(`a[href="${h}"]`).click(), href);
  await link('/settings');
  await page.waitForTimeout(900);
  await page.evaluate(() => window.scrollTo(0, 2500));
  await page.waitForTimeout(300);
  await link('/');
  await page.waitForTimeout(900);
  await link('/settings');
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Set up Quick hide' }).click();
  await page.waitForTimeout(400);
  await back();
  const y = await page.evaluate(() => window.scrollY);
  c.ok(y < 600, `closing a sheet jumped the page to ${y}`);

  // Rent on the 31st: 28 Feb, then 31 Mar.
  const due = () => page.evaluate((u) => JSON.parse(localStorage.getItem(`fit.v1.u.${u}.bills`)).find((b) => b.id === 'b31').next_due, A);
  await page.clock.setFixedTime(new Date('2027-01-31T10:00:00'));
  await go('/life/bills');
  const pay = page.locator('li', { hasText: 'Rent' }).getByRole('button', { name: 'Paid' });
  await pay.click();
  await page.waitForTimeout(500);
  c.ok((await due()) === '2027-02-28', `after January: ${await due()}`);
  await page.clock.setFixedTime(new Date('2027-02-28T10:00:00'));
  await go('/life');
  await go('/life/bills');
  await pay.click();
  await page.waitForTimeout(500);
  c.ok((await due()) === '2027-03-31', `after February: ${await due()}`);

  // A link typed without https:// opens the website, not a page of the app.
  await go('/us/wishlist');
  await page.locator('main button', { hasText: 'Lamp' }).first().click();
  await page.waitForTimeout(400);
  const href = await page.getByRole('link', { name: 'Open link' }).getAttribute('href');
  c.ok(href === 'https://example.com/lamp', `wish link: ${href}`);
  await back();
  c.ok(errors.length === 0, `errors: ${errors.join(' | ')}`);
  await ctx.close();

  // Midnight: a page moves on to the new day, but not while you're writing on it.
  const o = await open(browser, MUSTAFA, richSeed(), '/life/journal', { timezoneId: 'Asia/Amman' });
  const nextDay = () => o.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const box = o.page.getByLabel('Journal notes');
  await box.click();
  await box.fill('Half a thou');
  await o.page.clock.setFixedTime(new Date(Date.now() + 86_400_000));
  await nextDay();
  await o.page.waitForTimeout(6500);
  c.ok((await box.inputValue()) === 'Half a thou', `midnight while writing: the box now has "${await box.inputValue()}"`);
  await box.blur();
  await o.page.waitForTimeout(6000);
  c.ok((await box.inputValue()) === '' && /Half a thou/.test(await o.text()), 'midnight, done writing: should be on the new day with yesterday below');
  await o.ctx.close();

  // An answer being written at midnight still goes to the question it was opened for.
  const dbq = richSeed();
  const q = await open(browser, MUSTAFA, dbq, '/us', { timezoneId: 'Asia/Amman' });
  const asked = (await q.page.locator('main p.font-bold').first().innerText()).trim();
  await q.page.getByRole('button', { name: 'Answer', exact: true }).first().click();
  await q.page.getByRole('dialog').getByRole('textbox').fill('Late one');
  await q.page.clock.setFixedTime(new Date(Date.now() + 86_400_000));
  await q.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await q.page.waitForTimeout(500);
  await q.page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await q.page.waitForTimeout(2000);
  const kept = dbq.household.find((r) => r.tbl === 'answers' && r.data.text === 'Late one')?.data;
  c.ok(kept?.q === asked, `answer over midnight: "${kept?.q}", opened for "${asked}"`);
  await q.ctx.close();

  // Your partner's period carries on before their app opens today: prayers excused, not 0/5.
  const dbp = richSeed();
  const iso = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  dbp.records = dbp.records.filter((r) => !['period_days', 'cycle_days'].includes(r.tbl));
  dbp.records.push(rec(B, 'period_days', iso(1), { date: iso(1) }), rec(B, 'period_days', iso(2), { date: iso(2) }));
  const p = await open(browser, MUSTAFA, dbp, '/us');
  const tx = (await p.text()).replace(/\s+/g, ' ');
  c.ok(/Prayers 🌸/.test(tx), `side by side: ${tx.match(/.{12}Prayers.{12}/)?.[0]}`);
  // On Home while looking at Bana, the Us shortcut names the other person: you.
  await p.go('/');
  await p.page.getByRole('button', { name: 'View Bana' }).click();
  await p.page.waitForTimeout(1500);
  const us = await p.page.locator('main a[href="/us"]').first().innerText();
  c.ok(/Mustafa/.test(us), `Us shortcut while viewing Bana: ${us.replace(/\n/g, ' ')}`);
  // Switching person on Health itself (its numbers load again) doesn't break the page.
  await p.page.getByRole('button', { name: 'Back to my data' }).click();
  await p.page.waitForTimeout(800);
  await p.go('/health');
  for (const name of ['View Bana', 'Back to my data', 'View Bana', 'Back to my data']) {
    await p.page.getByRole('button', { name, exact: true }).click({ timeout: 5000 });
    await p.page.waitForTimeout(1200);
  }
  c.ok(/Nutrition/.test(await p.text()) && !p.errors.length, `switching person on Health: ${p.errors.join(' | ')}`);
  await p.ctx.close();
});
