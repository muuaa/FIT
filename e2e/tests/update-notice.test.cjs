// "Update ready" notifications: each phone reports the newest What's new release it runs (the server
// compares it with build.json), the switch in Reminders turns them off, and opening the app from the
// notification (?update=1) loads cleanly and tidies the address.
const fs = require('node:fs');
const path = require('node:path');
const { test, open, seed, MUSTAFA } = require('../helpers.cjs');

test('Update notices: reported release, switch, opening from the notification', async (browser, c) => {
  const site = JSON.parse(fs.readFileSync(path.join(__dirname, '../../dist/build.json'), 'utf8'));
  c.ok(site.build && site.news?.id && site.news?.title, `build.json has no news: ${JSON.stringify(site)}`);
  const db = seed();
  const s = await open(browser, MUSTAFA, db, '/?update=1');
  await s.page.waitForTimeout(3500);
  c.ok(!/[?&]update=/.test(s.page.url()), `address not tidied: ${s.page.url()}`);
  const prof = () => db.records.find((r) => r.tbl === 'profile' && r.user_id === MUSTAFA.id)?.data ?? {};
  c.ok(prof().app_news === site.news.id, `phone reported release ${prof().app_news}, site has ${site.news.id}`);
  await s.go('/settings/reminders', 2500);
  const sw = s.page.getByRole('switch', { name: 'App updates' });
  c.ok(await sw.count(), 'no App updates switch');
  if (await sw.count()) {
    await sw.click();
    await s.page.waitForTimeout(2500);
    c.ok(prof().update_push === false, `switch did not save: ${prof().update_push}`);
  }
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();
});
