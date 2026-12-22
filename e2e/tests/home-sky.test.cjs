// Home's sky: today's prayers on the sun's path, and when they stay off it.
const { test, open, richSeed, MUSTAFA, BANA } = require('../helpers.cjs');

test('Home sky: next prayer, one-tap tick, hidden Islam and period days', async (browser, c) => {
  // The sky: today's prayers with a place set, one tap to tick the one that's due, and none of it with Islam hidden or on period days.
  const place = { name: 'Amman', lat: 31.95, lng: 35.93 };
  const late = { fn: () => { const D = Date; const d = new D(); const off = new D(d.getFullYear(), d.getMonth(), d.getDate(), 21, 30).getTime() - d.getTime(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }; } };
  const withPlace = (who, more = {}) => {
    const d = richSeed();
    const p = d.records.find((r) => r.user_id === who.id && r.tbl === 'profile');
    p.data = { ...p.data, prayer_place: place, ...more };
    return d;
  };
  const sky = (page) => page.locator('main section[aria-label="Your sky"]');
  let { ctx, page, errors } = await open(browser, MUSTAFA, withPlace(MUSTAFA), '/', { timezoneId: 'Asia/Amman' }, late);
  let t = await sky(page).innerText();
  c.ok(/^Fajr/.test(t.trim()) && /Maghrib/.test(t), `the sky doesn't show the next prayer: ${t}`);
  await page.getByRole('button', { name: 'Prayed Isha' }).click();
  await page.waitForTimeout(500);
  c.ok(!(await page.getByRole('button', { name: 'Prayed Isha' }).count()), 'Isha still asked for after ticking it');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();
  ({ ctx, page } = await open(browser, MUSTAFA, withPlace(MUSTAFA, { hidden_tabs: ['/islam'] }), '/', { timezoneId: 'Asia/Amman' }, late));
  t = await sky(page).innerText();
  c.ok(!/Fajr|Isha/.test(t), `prayers on Home with Islam hidden: ${t}`);
  await ctx.close();
  ({ ctx, page } = await open(browser, BANA, withPlace(BANA), '/', { timezoneId: 'Asia/Amman' }, late));
  t = await sky(page).innerText();
  c.ok(!/Fajr|Isha/.test(t), `prayers on Home on period days: ${t}`);
  await ctx.close();
});
