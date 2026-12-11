// Insights add up (no NaN, no overflow) and Year in pixels shows data for each metric that has some.
const { test, open, richSeed, MUSTAFA, BANA, A } = require('../helpers.cjs');

test('insights and year in pixels', async (browser, c) => {
  for (const me of [MUSTAFA, BANA]) {
    const db = richSeed();
    if (me === MUSTAFA) db.records = db.records.filter((r) => !(r.tbl === 'checkins' && r.user_id === A)); // no mood at all
    const { ctx, page, errors, text } = await open(browser, me, db, '/life/insights');
    await page.getByRole('tab', { name: '30 days' }).click();
    await page.waitForTimeout(800);
    const t = await text();
    c.ok(!t.includes('NaN'), `${me.name}: NaN on the page`);
    c.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${me.name}: scrolls sideways`);
    const filled = () => page.locator('button[aria-label*=" · "]').count();
    if (me === MUSTAFA) c.ok((await filled()) > 0, 'Mustafa: pixels open on an empty metric');
    for (const m of ['Habits', 'Prayers', 'Sleep', 'Water']) {
      await page.getByRole('button', { name: m, exact: true }).last().click();
      await page.waitForTimeout(300);
      c.ok((await filled()) > 0, `${me.name}: no ${m} pixels`);
    }
    await page.locator('button[aria-label*=" · "]').first().click();
    c.ok(/[A-Z][a-z]{2}, [A-Z][a-z]{2} \d+: /.test(await text()), `${me.name}: tapping a day shows nothing`);
    c.ok(!errors.length, `${me.name}: ${errors.join(' ; ')}`);
    await ctx.close();
  }
});
