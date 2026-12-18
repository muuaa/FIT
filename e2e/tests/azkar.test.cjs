// The azkar readers: every set has the full list from the user's own azkar, the Fajr/Maghrib-only
// azkar only show after those prayers, and tapping through a whole set marks it done.
const { test, open, richSeed, MUSTAFA, A } = require('../helpers.cjs');

const until = async (page, fn, ms = 6000) => {
  for (let t = 0; t < ms; t += 200) {
    if (fn()) return true;
    await page.waitForTimeout(200);
  }
  return fn();
};

test('azkar: full lists, per-prayer azkar, tap a set to done', async (browser, c) => {
  const db = richSeed();
  const today = new Date().toISOString().slice(0, 10);
  db.household = db.household.filter((r) => !(r.tbl === 'islam_days' && r.data?.by === A));
  const { ctx, page, errors, go } = await open(browser, MUSTAFA, db, '/islam');
  const expect = { 'morning': 27, 'evening': 24, 'sleep': 15, 'prayer?p=fajr': 14, 'prayer?p=maghrib': 13, 'prayer?p=dhuhr': 12, 'prayer?p=isha': 12 };
  for (const [path, n] of Object.entries(expect)) {
    await go(`/islam/azkar/${path}`);
    await page.waitForTimeout(400);
    const txt = await page.locator('body').innerText();
    c.ok(new RegExp(`0 of ${n}\\b`).test(txt), `${path}: expected 0 of ${n}, got ${(txt.match(/\d+ of \d+/) || [])[0]}`);
  }
  // Fajr-only dua isn't asked for after Dhuhr; the 10× «يحيي ويميت» is only after Fajr and Maghrib.
  await go('/islam/azkar/prayer?p=dhuhr');
  await page.waitForTimeout(400);
  const dhuhr = await page.locator('body').innerText();
  c.ok(!/عِلْمًا نَافِعًا/.test(dhuhr) && !/يُحْيِي وَيُمِيتُ/.test(dhuhr), 'Fajr/Maghrib-only azkar shown after Dhuhr');
  // Tap through all of it: 3 + 1 + 1 + 1 + 33×3 + 1 + 1 + 1×3 = 110 taps.
  const count = page.getByRole('button', { name: 'Count', exact: true });
  for (let i = 0; i < 110; i++) {
    await count.click();
    if (i % 20 === 19) await page.waitForTimeout(150);
  }
  const islam = () => db.household.find((r) => r.tbl === 'islam_days' && r.data?.by === A && r.data?.date)?.data;
  c.ok(await until(page, () => islam()?.afterAzkar?.dhuhr === true), `after-Dhuhr not marked done: ${JSON.stringify(islam()?.afterAzkar)}`);
  c.ok(/12 of 12/.test(await page.locator('body').innerText()), 'progress not 12 of 12');
  c.ok(!errors.length, errors.join(' ; '));
  await ctx.close();
});
