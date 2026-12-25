// Home is quick access: a shortcut for every section that isn't hidden or in the bottom bar (Expenses too), and they follow
// hidden tabs and Quick hide. Each of you has your own money month start.
const { test, open, richSeed, MUSTAFA, BANA, A } = require('../helpers.cjs');

const tiles = (page) => page.locator('main section[aria-label="Quick access"] a').evaluateAll((as) => as.map((a) => a.getAttribute('href').replace(/^.*?(\/[a-z/]*)$/, '$1')));

test('Home shortcuts, hiding and your own money month', async (browser, c) => {
  // Everything shown.
  let { ctx, page, errors, text } = await open(browser, MUSTAFA, richSeed(), '/');
  let got = await tiles(page);
  // Every section is one tap from Home: in the bottom bar or in the shortcuts, never both.
  const bar = await page.locator('nav a:visible').evaluateAll((as) => as.map((a) => a.getAttribute('href').replace(/^.*?(\/[a-z/]*)$/, '$1')));
  for (const to of ['/plan', '/health', '/us', '/islam', '/life']) c.ok(got.includes(to) !== bar.includes(to), `${to} should be in the bar or the shortcuts, once: bar ${bar}, shortcuts ${got}`);
  for (const to of ['/life/money', '/train', '/fuel']) c.ok(got.includes(to), `no ${to} shortcut: ${got}`);
  let t = await text();
  c.ok(/Expenses\s+\$\d+/.test(t), 'Expenses shortcut has no spend for today');
  c.ok(!/Add expense/.test(t), 'big Expenses card still on Home');
  await page.locator('main a[href$="/life/money"]').first().click();
  await page.waitForTimeout(1200);
  c.ok(/\/life\/money$/.test(new URL(page.url()).pathname), 'Expenses shortcut doesn’t open Money');
  t = await page.locator('body').innerText();
  c.ok(/^\s*Expenses/.test(t.split('\n').filter((l) => l.trim()).join('\n')), 'Expenses page isn’t titled Expenses');
  c.ok(/Spent/.test(t), 'Expenses page has no Spent summary');
  // Life's Expenses card opens the same page from its numbers; Us has no second money card.
  await page.goBack(); await page.waitForTimeout(800);
  await page.goto(page.url().replace(/\/[^/]*$/, '/life')); await page.waitForTimeout(2500);
  await page.locator('main a[href$="/life/money"]', { hasText: 'today' }).first().click();
  await page.waitForTimeout(1200);
  c.ok(/\/life\/money$/.test(new URL(page.url()).pathname), 'Life’s Expenses card doesn’t open the page');
  await page.goto(page.url().replace(/\/life\/money$/, '/us')); await page.waitForTimeout(2500);
  c.ok(!/Our money/.test(await page.locator('main').innerText()), 'Us still has Our money');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();

  // Hidden tabs take their shortcuts with them.
  const db = richSeed();
  const prof = db.records.find((r) => r.user_id === A && r.tbl === 'profile');
  prof.data = { ...prof.data, hidden_tabs: ['/life', '/health'] };
  ({ ctx, page, errors } = await open(browser, MUSTAFA, db, '/'));
  got = await tiles(page);
  for (const to of ['/life', '/life/money', '/health', '/train', '/fuel']) c.ok(!got.includes(to), `hidden ${to} still a shortcut`);
  c.ok(got.includes('/us'), 'other shortcuts went too');
  await ctx.close();

  // Your own month start: Mustafa from the 15th, Bana the calendar month.
  const db2 = richSeed();
  const p2 = db2.records.find((r) => r.user_id === A && r.tbl === 'profile');
  p2.data = { ...p2.data, month_start: 15 };
  const monthBtn = (page) => page.getByRole('button', { name: 'My money month starts on' });
  ({ ctx, page } = await open(browser, MUSTAFA, db2, '/settings'));
  let v = await monthBtn(page).innerText();
  c.ok(/Day 15/.test(v), `Mustafa's month start shows ${v}`);
  await ctx.close();
  ({ ctx, page } = await open(browser, BANA, db2, '/settings'));
  v = await monthBtn(page).innerText();
  c.ok(/The 1st/.test(v), `Bana's month start shows ${v} (should be her own, the 1st)`);
  await monthBtn(page).click();
  await page.getByRole('option', { name: 'Day 20' }).click();
  await page.waitForTimeout(800);
  v = await monthBtn(page).innerText();
  c.ok(/Day 20/.test(v), `Bana couldn’t change her month start: ${v}`);
  await ctx.close();

  // Scrolled down on Home, a page you open starts at the top, and Back returns to the same spot (short screen, so both pages scroll).
  ({ ctx, page } = await open(browser, MUSTAFA, richSeed(), '/', { viewport: { width: 390, height: 420 } }));
  await page.locator('main a[href$="/life/money"]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const homeY = await page.evaluate(() => window.scrollY);
  c.ok(homeY > 100, `Home didn’t scroll (${homeY})`);
  await page.locator('main a[href$="/life/money"]').first().click();
  await page.waitForTimeout(800);
  c.ok((await page.evaluate(() => window.scrollY)) === 0, 'Expenses opened scrolled down, not at the top');
  await page.goBack();
  await page.waitForTimeout(800);
  c.ok(Math.abs((await page.evaluate(() => window.scrollY)) - homeY) < 5, 'Back didn’t return to where Home was');
  await ctx.close();
});
