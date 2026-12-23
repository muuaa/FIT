// Ticking a prayer on Home asks about its sunnah and azkar; the ticks are the Islam page's own.
const { test, open, richSeed, MUSTAFA } = require('../helpers.cjs');

/** The app's clock at a time in Amman on a fixed day, so prayer times don't move with the season. */
const at = (local) => ({
  fn: (iso) => {
    const D = Date;
    const off = new D(iso).getTime() - D.now();
    window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } };
  },
  arg: `${local}:00`,
});
const MON = '2026-12-28T';
const FRI = '2027-01-01T';
const seeded = () => {
  const d = richSeed();
  const p = d.records.find((r) => r.user_id === MUSTAFA.id && r.tbl === 'profile');
  p.data = { ...p.data, prayer_place: { name: 'Amman', lat: 31.95, lng: 35.93 } };
  return d;
};
const tz = { timezoneId: 'Asia/Amman', viewport: { width: 360, height: 780 } };

test('After a prayer on Home: its sunnah and azkar', async (browser, c) => {
  const cases = [
    ['Fajr', at(`${MON}06:45`), ['Sunnah prayer', 'Azkar after prayer', 'Istighfar', 'Morning azkar'], /2 rak’ahs before it/],
    ['Dhuhr', at(`${MON}13:00`), ['Sunnah prayer', 'Azkar after prayer', 'Istighfar'], /4 rak’ahs before it, 2 after/],
    ['Jumu’ah', at(`${FRI}13:00`), ['Sunnah prayer', 'Azkar after prayer', 'Istighfar'], /4 rak’ahs after it, or 2 at home/],
    ['Asr', at(`${MON}16:20`), ['Azkar after prayer', 'Istighfar', 'Evening azkar'], /Best before Maghrib/],
    ['Maghrib', at(`${MON}18:10`), ['Sunnah prayer', 'Azkar after prayer', 'Istighfar', 'Evening azkar'], /2 rak’ahs after it/],
    ['Isha', at(`${MON}21:30`), ['Sunnah prayer', 'Azkar after prayer', 'Istighfar', 'Witr'], /2 rak’ahs after it/],
  ];
  await Promise.all(cases.map(async ([name, clock, rows, says]) => {
    const { ctx, page, errors, go } = await open(browser, MUSTAFA, seeded(), '/', tz, clock);
    const button = page.getByRole('button', { name: `Prayed ${name}` });
    if (!(await button.count())) {
      c.ok(false, `${name}: no Prayed button`);
      await ctx.close();
      return;
    }
    await button.click();
    const sheet = page.getByRole('dialog', { name: `With your ${name}` });
    await sheet.waitFor({ timeout: 3000 });
    const ticks = await sheet.locator('button[aria-pressed]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.innerText.split('\n')[0]));
    c.ok(ticks.join() === rows.join(), `${name} asks for ${ticks.join(', ')}`);
    c.ok(says.test(await sheet.innerText()), `${name}: wrong rak'ahs or time`);

    if (name === 'Isha') {
      // Tick one and close: the rest wait on Home, and the Islam page has the same tick.
      await sheet.getByRole('button', { name: /^Sunnah prayer/ }).click();
      await sheet.getByRole('button', { name: 'Done', exact: true }).click();
      const pill = page.getByRole('button', { name: /Sunnah & azkar\s*1\/4/ });
      c.ok((await pill.count()) === 1, 'the rest doesn’t wait on Home');
      await go('/islam');
      c.ok((await page.getByRole('button', { name: 'Isha sunnah' }).getAttribute('aria-pressed')) === 'true', 'the sunnah isn’t ticked on the Islam page');
      c.ok((await page.getByRole('button', { name: 'Isha azkar' }).getAttribute('aria-pressed')) === 'false', 'azkar ticked without being asked');
      await go('/');
      // Read opens this prayer's azkar, and Back returns to Home.
      await pill.click();
      await sheet.getByRole('link', { name: 'Read Azkar after prayer' }).click();
      await page.waitForTimeout(800);
      c.ok(/\/islam\/azkar\/prayer\?p=isha$/.test(page.url()), `Read went to ${page.url()}`);
      await page.getByRole('button', { name: 'Back' }).first().click();
      await page.waitForTimeout(800);
      // All at once: nothing left to ask.
      await pill.click();
      await sheet.getByRole('button', { name: 'Did them all' }).click();
      await page.waitForTimeout(300);
      c.ok(/May Allah accept it/.test(await sheet.innerText()), 'not all ticked');
      await sheet.getByRole('button', { name: 'Done', exact: true }).click();
      c.ok((await page.getByRole('button', { name: /Sunnah & azkar/ }).count()) === 0, 'still asks with everything done');
      await go('/islam');
      for (const n of ['Isha sunnah', 'Isha azkar', 'Witr']) c.ok((await page.getByRole('button', { name: n, exact: true }).getAttribute('aria-pressed')) === 'true', `${n} isn’t ticked on the Islam page`);
    }
    if (name === 'Asr') {
      // The istighfar: 15 taps finish it, and it's kept for this prayer alone.
      const count = sheet.getByRole('button', { name: /^Count Istighfar/ });
      const done = sheet.getByRole('button', { name: 'Istighfar', exact: true });
      const shows = (n) => count.getByText(`${n}/15`, { exact: true }).waitFor({ timeout: 3000 }).then(() => true, () => false);
      const tap = async (n) => { for (let i = 0; i < n; i++) await count.click(); };
      await tap(14);
      c.ok((await shows(14)) && (await done.getAttribute('aria-pressed')) === 'false', 'done before 15 taps');
      await tap(1);
      c.ok((await shows(15)) && (await done.getAttribute('aria-pressed')) === 'true', '15 taps didn’t finish the istighfar');
      await done.click();
      c.ok(await shows(0), 'unticking it doesn’t start again');
      await tap(6);
      await shows(6);
      await sheet.getByRole('button', { name: 'Done', exact: true }).click();
      // The Islam page has the same count, for this prayer alone, and ticks it whole.
      await go('/islam');
      const cell = (p) => page.getByRole('button', { name: `${p} istighfar` });
      c.ok(/6\/15/.test(await cell('Asr').innerText()) && /×15/.test(await cell('Dhuhr').innerText()), 'the Islam page has another count');
      await cell('Asr').click();
      await page.waitForTimeout(300);
      c.ok((await cell('Asr').getAttribute('aria-pressed')) === 'true', 'it can’t be ticked on the Islam page');
      await go('/');
      await page.getByRole('button', { name: /^Azkar\s*1\/3/ }).click();
      c.ok((await shows(15)) && (await done.getAttribute('aria-pressed')) === 'true', 'the tick from the Islam page isn’t on Home');
    }
    if (name === 'Maghrib') {
      // Everything stays on the list, ticked.
      await sheet.getByRole('button', { name: 'Did them all' }).click();
      await page.waitForTimeout(300);
      c.ok((await sheet.locator('button[aria-pressed="true"]').count()) === 4, 'Maghrib: a row went away once ticked');
    }
    if (name === 'Fajr') {
      await sheet.getByRole('button', { name: 'Did them all' }).click();
      await sheet.getByRole('button', { name: 'Done', exact: true }).click();
      await go('/islam');
      c.ok((await page.getByRole('button', { name: 'Mark Wake up & morning azkar done' }).getAttribute('aria-pressed')) === 'true', 'morning azkar aren’t ticked on the Islam page');
    }
    c.ok(!errors.length, `${name}: ${errors.join(' ; ')}`);
    await ctx.close();
  }));
});
