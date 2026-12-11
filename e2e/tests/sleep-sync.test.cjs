// On the phone linked to you, the Sleep page says when Health Connect last synced, from which app,
// which recent nights didn't come in, and Sync now brings new nights in.
const { test, open, richSeed, MUSTAFA, A } = require('../helpers.cjs');

const iso = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

test('sleep sync line', async (browser, c) => {
  const db = richSeed();
  // Health Connect nights for the last two days; days 3-6 missing entirely.
  db.records = db.records.filter((r) => !(r.tbl === 'sleep_logs' && r.user_id === A));
  for (const n of [1, 2]) db.records.push({ user_id: A, tbl: 'sleep_logs', row_id: iso(n), deleted: false, updated_at: new Date().toISOString(), data: { date: iso(n), bed: '23:30', wake: '07:00', quality: 0, nap_min: 0, note: '', source: 'health', asleep_min: 420, app: 'Samsung Health' } });
  const fake = {
    fn: ({ uid, night }) => {
      localStorage.setItem('fit.health.owner.v2', uid);
      window.BTNative = {
        appVersion: () => 30,
        fcmToken: () => '',
        ready() {},
        notificationStatus: () => 'granted',
        requestNotifications() {},
        openNotificationSettings() {},
        openExternal() {},
        healthStatus: () => 'granted',
        healthRead: () => setTimeout(() => window.__btHealthData(JSON.stringify({ ok: true, apps: ['Samsung Health'], days: [{ date: night, sleep: { bed: '00:10', wake: '07:40', minutes: 450, napMin: 0, asleep: 430, app: 'Samsung Health' } }] })), 1500), // slow, so the automatic sync and Sync now overlap
      };
    },
    arg: { uid: A, night: iso(0) },
  };
  const { ctx, page, errors, text } = await open(browser, MUSTAFA, db, '/life/sleep', {}, fake);
  let t = await text();
  c.ok(/Synced|Not synced yet/.test(t), 'no sync line');
  c.ok(/No sleep came in for /.test(t), 'missing nights not listed');
  // Tap while the automatic sync (started when the app opened) is still waiting on the phone.
  await page.getByRole('button', { name: 'Sync now' }).click();
  await page.waitForTimeout(4000);
  t = await text();
  c.ok(!(await page.getByRole('button', { name: 'Sync now' }).isDisabled()), 'Sync now stuck (overlapping reads)');
  c.ok(/Synced \d{1,2}:\d\d [AP]M/.test(t), `no time after Sync now: ${(t.match(/(Synced|Not synced)[^\n]*/) || [''])[0]}`);
  c.ok(/3 nights from Samsung Health/.test(t), 'Sync now didn’t bring the new night in');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();

  // Viewing someone else, or on the web: no sync line.
  const web = await open(browser, MUSTAFA, richSeed(), '/life/sleep');
  c.ok(!/Sync now/.test(await web.text()), 'sync line shown on the web');
  await web.ctx.close();
});
