// Nothing typed is lost, and a bad connection doesn't sign you out or make your partner disappear.
const { test, open, richSeed, MUSTAFA, A, B, URL } = require('../helpers.cjs');

/** Cut the app off from the server (the app itself still loads, as it does from the phone). */
const cutOff = (ctx) => ctx.route(/supabase\.co/, (r) => r.abort());
const expire = (page) =>
  page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fit.auth'));
    s.expires_at = Math.floor(Date.now() / 1000) - 3600;
    return JSON.stringify(s);
  });

test('typed text is kept; no connection keeps you signed in with your partner', async (browser, c) => {
  const db = richSeed();
  const { ctx, page, errors, go, text } = await open(browser, MUSTAFA, db, '/');
  const saved = (tbl) =>
    page.evaluate(([u, x]) => JSON.parse(localStorage.getItem(`fit.v1.u.${u}.${x}`) || '[]'), [A, tbl]);

  // Weekly review: leave straight after typing.
  await go('/us/review');
  await page.getByPlaceholder('Wins, big or small').fill('We cooked together');
  await go('/us', 300);
  c.ok((await saved('reviews')).some((r) => r.by === A && r.wins === 'We cooked together'), 'review: the last words were lost on leaving');

  // Mood: type a note, tap a face, leave: all three stay.
  await go('/life/mood');
  await page.getByLabel('Note', { exact: true }).fill('Slept late');
  
  const face = page.locator('main button', { hasText: '😞' }).first();
  await face.click();
  await go('/health', 300);
  const today = new Date().toISOString().slice(0, 10);
  const mood = (await saved('checkins')).find((r) => r.date === today);
  c.ok(mood?.note === 'Slept late' && mood?.mood === 1, `mood after leaving: ${JSON.stringify(mood)}`);

  // Notes: write in one, close, open another at once: the words stay in the first.
  await go('/life/notes');
  await page.getByRole('button', { name: 'New note' }).click();
  await page.getByLabel('Title').fill('Gift ideas');
  await page.waitForTimeout(700);
  await page.getByRole('dialog').getByRole('textbox', { name: 'Note' }).fill('A green scarf');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('main li button', { hasText: 'Mustafa note' }).first().click();
  await page.waitForTimeout(900);
  const notes = await saved('notes');
  c.ok(notes.find((n) => n.title === 'Gift ideas')?.body === 'A green scarf', 'notes: the last words were lost on closing');
  c.ok(notes.find((n) => n.id === 'na')?.body === 'secret A', `notes: another note was overwritten: ${notes.find((n) => n.id === 'na')?.body}`);
  await page.getByRole('button', { name: 'Close', exact: true }).click();


  await go('/life/habits');
  await page.waitForTimeout(500);
  c.ok(errors.length === 0, `errors: ${errors.join(' | ')}`);

  // No connection, and the sign-in is too old to use: still in the app, with their name.
  const old = await expire(page);
  await ctx.addInitScript((s) => localStorage.setItem('fit.auth', s), old);
  await cutOff(ctx);
  const t0 = Date.now();
  await page.goto(URL + '/');
  await page.waitForSelector('main', { timeout: 8000 }).catch(() => {});
  c.ok(Date.now() - t0 < 8000 && (await page.locator('main').count()) === 1, 'offline: the app did not open');
  await page.waitForTimeout(1500);
  c.ok((await page.getByRole('button', { name: 'View Bana' }).count()) === 1, 'offline: partner is gone');
  await go('/life/journal');
  c.ok(/Bana’s entry/.test(await text()), 'offline: their journal entry is gone');
  await page.waitForTimeout(32_000); // Supabase gives up renewing after about 30 seconds
  c.ok((await page.locator('main').count()) === 1, 'offline: signed out after a while');
  await ctx.close();
});
