// After an update, "What's new" pops up once; a new install doesn't get the history; Settings shows it again.
const { test, open, richSeed, MUSTAFA } = require('../helpers.cjs');
const fs = require('node:fs');
const path = require('node:path');

// The newest release's title, whatever it is: the pop-up shows the latest three.
const NEWEST = fs.readFileSync(path.join(__dirname, '../../src/lib/releases.ts'), 'utf8').match(/title: '([^']+)'/)[1];

test('what’s new pops up once after an update', async (browser, c) => {
  const db = richSeed();
  let s = await open(browser, MUSTAFA, db, '/', { news: true }, { fn: () => localStorage.getItem('fit.news.seen') || localStorage.setItem('fit.news.seen', '2026-12-15') });
  const body = () => s.page.locator('body').innerText();
  c.ok(/What’s new/.test(await body()) && (await body()).includes(NEWEST), 'no pop-up after an update');
  c.ok(!/Money month from the 15th/.test(await body()), 'showed an update already seen');
  await s.page.getByRole('button', { name: 'Got it' }).click();
  await s.page.waitForTimeout(600);
  c.ok(!/Got it/.test(await body()), 'pop-up didn’t close');
  await s.page.reload();
  await s.page.waitForTimeout(2500);
  c.ok(!/Got it/.test(await body()), 'pop-up came back after it was seen');
  await s.go('/settings');
  await s.page.getByRole('button', { name: 'What’s new' }).click();
  await s.page.waitForTimeout(600);
  c.ok((await body()).includes(NEWEST), 'Settings → What’s new shows nothing');
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();

  // A brand-new install: nothing to catch up on.
  s = await open(browser, MUSTAFA, db, '/', { news: true });
  c.ok(!/Got it/.test(await s.page.locator('body').innerText()), 'a new install got the pop-up');
  await s.ctx.close();
});
