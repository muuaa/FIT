// Settings → Download: in the Android app (whose window can't save files) the backup goes to your
// private storage and opens in the browser; it holds everything, both of yours shared rows included.
const { test, open, richSeed, MUSTAFA, A } = require('../helpers.cjs');

test('backup downloads from the Android app', async (browser, c) => {
  const db = richSeed();
  const fake = {
    fn: () => {
      window.__opened = [];
      window.BTNative = {
        appVersion: () => 30, fcmToken: () => '', ready() {}, notificationStatus: () => 'granted', requestNotifications() {}, openNotificationSettings() {},
        openExternal: (u) => window.__opened.push(u),
      };
    },
  };
  const { ctx, page, errors } = await open(browser, MUSTAFA, db, '/settings', {}, fake);
  await page.getByRole('button', { name: 'Download' }).click();
  await page.waitForTimeout(2000);
  const opened = await page.evaluate(() => window.__opened);
  c.ok(opened.length === 1 && /\/storage\/v1\/object\/sign\/files\/.+\/backups\/better-backup-.+\.json\?token=.+download=better-backup/.test(opened[0]), `browser not opened on the file: ${opened}`);
  const key = Object.keys(db.files || {}).find((k) => k.includes(`${A}/backups/`));
  c.ok(key, 'backup not uploaded to your own folder');
  if (key) {
    const raw = db.files[key];
    const body = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1); // multipart or raw
    let b = null;
    try { b = JSON.parse(body); } catch { c.ok(false, 'backup is not JSON'); }
    if (b) {
      c.ok(b.app === 'fit' && b.tables, 'not a Better backup');
      c.ok((b.tables.sleep_logs || []).length >= 10, 'sleep missing from backup');
      c.ok((b.tables.islam_days || []).some((r) => r.by !== A), 'partner’s shared rows missing');
    }
  }
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();
});
