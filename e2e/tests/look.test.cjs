// Appearance in Settings: how dark, and one colour for every section. Yours only, and kept.
const { test, open, richSeed, MUSTAFA, BANA } = require('../helpers.cjs');

test('Appearance: shade and colour, saved for you only', async (browser, c) => {
  const db = richSeed();
  const vars = (page) => page.evaluate(() => {
    const s = document.documentElement.style;
    return { shade: document.documentElement.dataset.shade, top: s.getPropertyValue('--page-top'), accent: s.getPropertyValue('--color-accent') };
  });
  let { ctx, page, errors, go } = await open(browser, MUSTAFA, db, '/settings/appearance', { viewport: { width: 360, height: 780 } });
  const before = await vars(page);
  c.ok(before.shade === 'dark' && !before.accent, `the look changed without being asked: ${JSON.stringify(before)}`);
  await page.getByRole('slider', { name: 'Brightness' }).fill('100');
  await page.getByRole('radio', { name: 'Blue' }).click();
  await page.waitForTimeout(600);
  const after = await vars(page);
  c.ok(after.shade === 'light' && after.accent && after.top !== before.top, `nothing changed on screen: ${JSON.stringify(after)}`);
  await go('/islam');
  c.ok((await vars(page)).top === after.top, 'Islam doesn’t take the colour chosen for every section');
  // Your look stays while you view your partner, and hers isn't touched.
  await page.getByRole('button', { name: 'View Bana' }).click();
  await page.waitForTimeout(2000);
  c.ok((await vars(page)).top === after.top, 'the look changed while viewing Bana');
  await page.reload();
  await page.waitForTimeout(2500);
  c.ok((await vars(page)).top === after.top, 'the look is gone after opening the app again');
  await go('/settings/appearance');
  // A ready look makes every choice at once; the last button undoes them all.
  await page.getByRole('radio', { name: 'Midnight' }).click();
  await page.waitForTimeout(600);
  c.ok((await page.evaluate(() => document.documentElement.dataset.icons)) === 'soft', 'the ready look didn’t change the icons');
  await page.waitForTimeout(1500);
  const saved = db.records.find((r) => r.user_id === MUSTAFA.id && r.tbl === 'profile')?.data.look;
  c.ok(saved?.color === 'blue' && saved?.pattern === 'stars', `the ready look isn’t saved: ${JSON.stringify(saved)}`);
  await page.getByRole('button', { name: 'Back to how the app comes' }).click();
  await page.waitForTimeout(600);
  c.ok(JSON.stringify(await vars(page)) === JSON.stringify(before), 'can’t go back to how it was');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();
  ({ ctx, page } = await open(browser, BANA, db, '/settings'));
  const hers = await vars(page);
  c.ok(hers.shade === 'dark' && !hers.accent, 'Bana got Mustafa’s look');
  await ctx.close();
});
