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
  const tab = (name) => page.getByRole('main').getByRole('tab', { name }).click();
  await tab('Colour');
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
  // Any colour, a pattern, boxes and lettering; then kept, left for another look, and worn again.
  await tab('Colour');
  await page.getByRole('slider', { name: 'Any colour' }).fill('200');
  await tab('Pattern');
  await page.getByRole('radio', { name: 'Tatreez' }).click();
  await tab('Style');
  await page.getByRole('radiogroup', { name: 'Boxes' }).getByRole('radio', { name: 'Solid' }).click();
  await page.getByRole('radio', { name: 'Rounded' }).click();
  await page.waitForTimeout(600);
  const own = await vars(page);
  c.ok(own.accent && own.accent !== before.accent, 'the colour wheel changed nothing');
  c.ok((await page.evaluate(() => getComputedStyle(document.body).fontFamily)).includes('Better Rounded'), 'the lettering didn’t change');
  c.ok((await page.evaluate(() => document.documentElement.dataset.boxes)) === 'solid', 'the boxes didn’t change');
  await tab('Looks');
  await page.getByRole('button', { name: 'Keep this look' }).click();
  await page.getByRole('radio', { name: 'Ocean' }).click();
  await page.waitForTimeout(600);
  c.ok((await vars(page)).accent !== own.accent, 'Ocean kept the old colour');
  await page.reload();
  await page.waitForTimeout(2500);
  await page.getByRole('radio', { name: 'Mine 1' }).click();
  await page.waitForTimeout(600);
  c.ok(JSON.stringify(await vars(page)) === JSON.stringify(own), 'the kept look doesn’t come back as it was');
  await page.getByRole('button', { name: 'Stop keeping it' }).click();
  await page.waitForTimeout(600);
  c.ok(!(await page.getByRole('radio', { name: 'Mine 1' }).count()), 'the look is still kept');
  c.ok(await page.getByRole('button', { name: 'Back to what I had' }).count(), 'no way back to the look from before');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();
  ({ ctx, page } = await open(browser, BANA, db, '/settings'));
  const hers = await vars(page);
  c.ok(hers.shade === 'dark' && !hers.accent, 'Bana got Mustafa’s look');
  await ctx.close();
});
