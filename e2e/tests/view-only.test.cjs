// While looking at your partner's day, tapping anything must never save. (Slow: taps every button.)
const { test, open, richSeed, MUSTAFA } = require('../helpers.cjs');
const ROUTES = '/ /fuel /health /life/habits /life/todos /life/sleep /life/mood /life/money /life/journal /life/notes /life/bills /life/chores /life/lists /us /us/goals /us/wishlist /us/questions /islam /islam/quran/revise /plan /train'.split(' ');

test('viewing your partner never saves anything', async (browser, c) => {
  const db = richSeed();
  const { page, errors, go } = await open(browser, MUSTAFA, db, '/');
  await page.getByRole('button', { name: 'View Bana' }).click();
  await page.waitForTimeout(2500);
  db.writes.length = 0; // only what happens while viewing counts (opening the app saves its version)
  for (const r of ROUTES) {
    await go(r, 1200);
    const n = Math.min(await page.locator('main button:visible').count(), 25);
    for (let i = 0; i < n; i++) {
      await go(r, 400);
      await page.keyboard.press('Escape').catch(() => {});
      const btn = page.locator('main button:visible').nth(i);
      if (!(await btn.count())) continue;
      const label = ((await btn.getAttribute('aria-label')) || (await btn.innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
      if (/Back to me|Back to my|View |Previous|Next|^Today$|Open|^All$|Show|Hide|Yesterday/.test(label)) continue;
      await btn.click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(350);
      const dlg = page.getByRole('dialog');
      if (await dlg.count()) {
        const save = dlg.getByRole('button', { name: /^(Save|Add|Log|Done|Use|Create)/ }).first();
        if (await save.count()) await save.click({ timeout: 1500 }).catch(() => {});
        await page.keyboard.press('Escape').catch(() => {});
      }
      if (!(await page.getByRole('button', { name: 'Back to my data' }).count())) {
        await page.getByRole('button', { name: 'View Bana' }).click().catch(() => {});
        await page.waitForTimeout(2000);
      }
    }
  }
  c.ok(db.writes.length === 0, `saved while viewing: ${db.writes.slice(0, 3).map((w) => w.table).join(', ')}`);
  c.ok(!errors.length, errors.slice(0, 3).join(' ; '));
});
