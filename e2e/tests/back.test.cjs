// The phone's Back closes what's open on top (sheet, counter) instead of leaving the page, and small-phone fit.
const { test, open, richSeed, MUSTAFA, A } = require('../helpers.cjs');

test('Back closes sheets, never the page under them; screens fit a 360px phone', async (browser, c) => {
  const db = richSeed();
  const { ctx, page, errors, go } = await open(browser, MUSTAFA, db, '/', { viewport: { width: 360, height: 780 } });
  const path = () => new URL(page.url()).pathname;
  const sheets = () => page.locator('[role=dialog]').count();
  const back = async () => {
    await page.evaluate(() => history.back());
    await page.waitForTimeout(400);
  };
  const tap = async (name, scope = page) => {
    await scope.getByRole('button', { name, exact: true }).first().click();
    await page.waitForTimeout(400);
  };
  const main = page.locator('main');
  const link = async (href) => {
    await page.locator(`a[href="${href}"]`).last().click();
    await page.waitForTimeout(700);
  };

  // More (a sheet that navigates as it closes): one Back returns to Home.
  await tap('More');
  await link('/life');
  c.ok(path() === '/life' && !(await sheets()), `More › Life: on ${path()}, ${await sheets()} sheets`);
  await back();
  c.ok(path() === '/', `Back after More › Life went to ${path()}`);

  // A sheet: Back closes it and stays; Back again leaves.
  await tap('More');
  await link('/life');
  await tap('Add expense', main);
  c.ok((await sheets()) === 1, 'Add expense did not open');
  await back();
  c.ok(path() === '/life' && !(await sheets()), `Back on a sheet: on ${path()}, ${await sheets()} sheets`);
  // Closed with ✕: no leftover step.
  await tap('Add expense', main);
  await tap('Close');
  c.ok(path() === '/life' && !(await sheets()), 'closing with X');
  await back();
  c.ok(path() === '/', `Back after closing with X went to ${path()}`);

  // One sheet opening as another closes (＋ › Expense).
  await go('/islam');
  await tap('Quick add');
  await tap('Expense', page.locator('[role=dialog]'));
  await page.waitForTimeout(500);
  c.ok((await sheets()) === 1, '＋ › Expense did not open');
  await back();
  c.ok(path() === '/islam' && !(await sheets()), `Back on ＋ › Expense: on ${path()}, ${await sheets()} sheets`);

  // The full-screen counter.
  await page.getByRole('button', { name: /^Full screen/ }).first().click();
  await page.waitForTimeout(400);
  c.ok((await sheets()) === 1, 'counter did not open');
  await back();
  c.ok(path() === '/islam' && !(await sheets()), 'Back on the counter');

  // Sunnah and azkar labels stay inside their boxes.
  const over = await main.evaluate((m) =>
    [...m.querySelectorAll('button[aria-label$=" sunnah"], button[aria-label$=" azkar"]')].filter((b) => [...b.querySelectorAll('span')].some((s) => s.getBoundingClientRect().left < b.getBoundingClientRect().left || s.getBoundingClientRect().right > b.getBoundingClientRect().right)).map((b) => b.getAttribute('aria-label')),
  );
  c.ok(!over.length, `labels spill out of: ${over.join(', ')}`);

  // The drawing pad's Save is on screen.
  await go('/life/journal');
  await tap('Write', main);
  const save = await page.locator('[role=dialog]').getByRole('button', { name: 'Save' }).boundingBox();
  c.ok(save && save.x + save.width <= 360, `Save on the drawing pad ends at ${save && save.x + save.width}`);
  await back();

  // The money widget's ＋ opens the sheet, also when Expenses is already open.
  await go('/life/money');
  await go('/life/money?add=1');
  c.ok((await sheets()) === 1, 'the widget’s ＋ did not open Add expense');
  await back();
  c.ok(path() === '/life/money' && !(await sheets()) && !page.url().includes('add'), `after the widget's sheet: ${page.url()}`);

  // Pages under a tab have a Back button.
  for (const r of ['/us/goals', '/us/wishlist', '/us/review', '/us/pics', '/life/learning', '/islam/quran', '/settings']) {
    await go(r, 700);
    c.ok(await main.getByRole('button', { name: 'Back', exact: true }).count(), `${r} has no Back button`);
  }

  // Goals opens on the first area with a goal in it, with that tab in view.
  await go('/us/goals', 700);
  const chip = await main.locator('[role=tab][aria-selected=true]').boundingBox();
  c.ok(/Save 1000/.test(await main.innerText()) && chip.x >= 0 && chip.x + chip.width <= 360, `Goals opened on an empty or hidden tab (${JSON.stringify(chip)})`);

  // Renaming a habit leaves its reminder alone.
  await go('/life/habits');
  await main.getByRole('button', { name: /Read/ }).last().click();
  await page.waitForTimeout(400);
  await tap('Edit');
  await page.getByLabel('Habit', { exact: true }).fill('Read a book');
  await tap('Save');
  await page.waitForTimeout(1500);
  c.ok(db.household.find((r) => r.tbl === 'habits' && r.row_id === 'h2').data.name === 'Read a book', 'habit not renamed');
  c.ok(!db.writes.some((w) => w.table === 'reminders'), 'renaming a habit touched its reminder');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();

  // A new phone with years of entries gets them all, without freezing.
  const big = richSeed();
  const now = new Date().toISOString();
  for (let i = 0; i < 4000; i++) big.records.push({ user_id: A, tbl: 'food_entries', row_id: `f${i}`, deleted: false, updated_at: now, data: { id: `f${i}`, date: '2026-01-01', name: `Meal ${i}`, kcal: 500, protein_g: 30, carbs_g: 60, fat_g: 10, created_at: now } });
  const two = await open(browser, MUSTAFA, big, '/', {}, {
    fn: () => {
      window.__long = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__long += e.duration))).observe({ type: 'longtask', buffered: true });
    },
  });
  await two.page.waitForTimeout(1500);
  const got = await two.page.evaluate((id) => JSON.parse(localStorage.getItem(`fit.v1.u.${id}.food_entries`) ?? '[]').length, A);
  const long = await two.page.evaluate(() => window.__long);
  if (process.env.SHOW) console.log('frozen for', Math.round(long), 'ms');
  c.ok(got === 4001, `a new phone got ${got} of 4001 food entries`);
  c.ok(long < 3000, `the first sync froze the app for ${Math.round(long)} ms`);
  await two.ctx.close();
});
