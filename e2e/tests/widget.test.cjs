// Home-screen widget: tiles open /quick/<what>; the app does the action (adding to today's water, not
// starting over), then shows the page. The app hands the widget what to show.
const { test, open, richSeed, MUSTAFA, BANA, A, B } = require('../helpers.cjs');

const fake = {
  fn: () => {
    window.__widget = [];
    window.BTNative = {
      appVersion: () => 31, fcmToken: () => '', ready() {}, notificationStatus: () => 'granted', requestNotifications() {}, openNotificationSettings() {}, openExternal() {},
      widgetUpdate: (j) => window.__widget.push(JSON.parse(j)),
    };
  },
};

test('widget quick actions', async (browser, c) => {
  const db = richSeed();
  const today = new Date().toISOString().slice(0, 10);
  const water = (who) => db.records.find((r) => r.user_id === who && r.tbl === 'water_days' && r.data.date === today)?.data.ml;
  const before = water(A); // 1200 in the seed

  let s = await open(browser, MUSTAFA, db, '/quick/water', {}, fake);
  await s.page.waitForTimeout(1500);
  c.ok(new URL(s.page.url()).pathname === '/fuel', `water tile didn't open Fuel: ${s.page.url()}`);
  c.ok(water(A) === before + 250, `water should be ${before + 250}, is ${water(A)}`);
  const w = await s.page.evaluate(() => window.__widget.at(-1));
  c.ok(w && /1\.[45] \/ 4\.0 L/.test(w.water) && /^\d+\/\d+$/.test(w.habits) && w.prayer, `widget not told: ${JSON.stringify(w)}`);
  c.ok(w && ['morning', 'evening'].includes(w.azkar) && typeof w.azkarDone === 'boolean', `no azkar for the widget: ${JSON.stringify(w)}`);
  await s.page.waitForTimeout(2000);
  const wp = await s.page.evaluate(() => window.__widget.at(-1));
  c.ok(wp.partner && wp.partner.initial === 'B' && /\S/.test(wp.partner.last) && /\d:\d\d [AP]M/.test(wp.partner.at), `partner widget: ${JSON.stringify(wp.partner)}`);
  c.ok(!JSON.stringify({ ...wp, partner: { ...wp.partner, last: '' } }).includes('Bana'), `partner’s name sent to the home screen: ${JSON.stringify(wp)}`);
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();

  s = await open(browser, MUSTAFA, db, '/quick/azkar', {}, fake);
  await s.page.waitForTimeout(1500);
  c.ok(/^\/islam\/azkar\/(morning|evening)$/.test(new URL(s.page.url()).pathname), `azkar tile went to ${s.page.url()}`);
  await s.ctx.close();

  s = await open(browser, MUSTAFA, db, '/quick/prayer', {}, fake);
  await s.page.waitForTimeout(1500);
  c.ok(new URL(s.page.url()).pathname === '/islam', 'prayer tile didn’t open Islam');
  const mine = db.household.find((r) => r.tbl === 'islam_days' && r.data.by === A && r.data.date === today);
  const w2 = await s.page.evaluate(() => window.__widget.at(-1));
  c.ok(mine && Object.values(mine.data.prayers).filter(Boolean).length >= 1 && w2.prayerDone, `current prayer not marked: ${JSON.stringify(mine?.data.prayers)} ${JSON.stringify(w2)}`);
  await s.ctx.close();

  // Bana is on her period in the seed: the prayer tile marks nothing.
  const banaBefore = JSON.stringify(db.household.find((r) => r.tbl === 'islam_days' && r.data.by === B && r.data.date === today)?.data.prayers);
  s = await open(browser, BANA, db, '/quick/prayer', {}, fake);
  await s.page.waitForTimeout(1500);
  const banaAfter = JSON.stringify(db.household.find((r) => r.tbl === 'islam_days' && r.data.by === B && r.data.date === today)?.data.prayers);
  c.ok(banaBefore === banaAfter, 'marked a prayer on an excused day');
  c.ok((await s.page.evaluate(() => window.__widget.at(-1)))?.excused === true, 'widget not told she’s excused');
  await s.ctx.close();
});
