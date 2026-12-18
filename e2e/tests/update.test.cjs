// A new Android app signed with a new key can't install over the old one: the update banner downloads it
// and then walks through uninstall → install. A normal update just downloads.
const { test, open, seed, MUSTAFA } = require('../helpers.cjs');

const fake = (installed) => ({
  arg: installed,
  fn: (v) => {
    window.__opened = [];
    window.BTNative = {
      appVersion: () => v, fcmToken: () => '', ready() {}, notificationStatus: () => 'granted', requestNotifications() {}, openNotificationSettings() {},
      openExternal: (u) => window.__opened.push(u),
    };
  },
});

async function withLatest(s, latest) {
  await s.ctx.route('https://muuaa.github.io/app-version.json*', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(latest) }));
}

test('App update: one-time reinstall steps after a key change', async (browser, c) => {
  const latest = { version: '1.36', code: 37, min: 0, notes: 'New opening', reinstallBelow: 37 };
  for (const [installed, reinstall] of [[36, true], [37, false]]) {
    const db = seed();
    const s = await open(browser, MUSTAFA, db, '/', {}, fake(installed));
    await withLatest(s, installed === 37 ? { ...latest, code: 38, version: '1.37' } : latest);
    await s.page.evaluate(() => dispatchEvent(new Event('btresume')));
    await s.page.waitForTimeout(3500);
    const banner = s.page.getByRole('status').filter({ hasText: 'is available' });
    c.ok(await banner.count(), `v${installed}: no update banner`);
    if (!(await banner.count())) { await s.ctx.close(); continue; }
    await banner.getByRole('button', { name: 'Update', exact: true }).click();
    await s.page.waitForTimeout(800);
    const opened = await s.page.evaluate(() => window.__opened);
    c.ok(opened.length === 1 && opened[0] === 'https://muuaa.github.io/Better.apk', `v${installed}: download not opened: ${opened}`);
    const steps = await s.page.getByText('A one-time reinstall').count();
    c.ok(reinstall ? steps > 0 : steps === 0, `v${installed}: reinstall steps ${reinstall ? 'missing' : 'shown for a normal update'}`);
    if (reinstall) {
      c.ok(await s.page.getByText('Uninstall Better: press and hold its icon').count(), 'uninstall step missing');
      await s.page.getByRole('button', { name: 'Later' }).click().catch(() => undefined);
      await s.page.waitForTimeout(500);
      c.ok(await s.page.getByText('A one-time reinstall').count(), 'steps vanished when the banner was dismissed');
    }
    c.ok(!s.errors.length, s.errors.join(' ; '));
    await s.ctx.close();
  }
});
