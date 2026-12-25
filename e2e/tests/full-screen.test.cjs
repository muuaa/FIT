// The Android app draws the page behind the phone's bars: the page must keep its own things clear of them.
const { test, open, MUSTAFA, richSeed } = require('../helpers.cjs');

const fakeApp = {
  fn: () => {
    window.BTNative = new Proxy({ fullScreen: () => '30,48' }, { get: (o, k) => o[k] ?? (() => '') });
  },
};

test('full screen: clear of the status bar and the navigation bar', async (browser, { ok }) => {
  const { page, errors, ctx } = await open(browser, MUSTAFA, richSeed(), '/', { viewport: { width: 360, height: 800 } }, fakeApp);
  const box = (l) => l.boundingBox();
  const nav = page.locator('nav:visible');
  const bar = await box(nav);
  ok(bar.x === 0 && bar.width === 360 && Math.round(bar.y + bar.height) === 800, `the bar reaches the screen's edges: ${JSON.stringify(bar)}`);
  const more = await box(nav.getByRole('button', { name: 'More' }));
  ok(more.y + more.height <= 752.5, `More is above the phone's buttons: ${more.y + more.height}`);
  const settings = await box(page.locator('header').getByRole('link', { name: 'Settings' }));
  ok(settings.y >= 30, `Settings is below the clock: ${settings.y}`);

  // The keyboard covers the navigation bar: nothing is left to avoid at the bottom.
  await page.evaluate(() => window.__btInsets(30, 0));
  ok(Math.round((await box(nav)).height) === 64, 'the bar follows a change of the insets');
  ok(errors.length === 0, `errors: ${errors.join(' | ')}`);
  await ctx.close();

  // An app without it (or a browser): nothing is reserved.
  const plain = await open(browser, MUSTAFA, richSeed(), '/', { viewport: { width: 360, height: 746 } });
  ok(Math.round((await box(plain.page.locator('nav:visible'))).height) === 64, 'no strip without the full-screen app');
  await plain.ctx.close();
});
