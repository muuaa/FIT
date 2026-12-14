// Daily wird & duaa: two adhkar counted to 100, four duas and a part of the Quran; all four done = "Wird & duaa" done.
const { test, open, richSeed, MUSTAFA, A } = require('../helpers.cjs');

test('wird: count to 100, tick the rest, wird & duaa is done', async (browser, c) => {
  const db = richSeed();
  const today = () => db.household.filter((r) => r.tbl === 'islam_days' && r.data.by === A).sort((a, b) => b.data.date.localeCompare(a.data.date))[0]?.data;
  const until = async (f) => {
    for (let i = 0; i < 40 && !f(); i++) await new Promise((r) => setTimeout(r, 250));
  };
  const s = await open(browser, MUSTAFA, db, '/islam');
  await s.page.waitForTimeout(1200);
  const row = s.page.getByRole('button', { name: /^Count Astaghfirullah/ });
  await row.scrollIntoViewIfNeeded();
  for (let i = 0; i < 37; i++) await row.click();
  await until(() => today()?.counts?.['wird.istighfar'] === 37);
  c.ok(today()?.counts?.['wird.istighfar'] === 37, `count after 37 taps: ${today()?.counts?.['wird.istighfar']}`);
  for (let i = 0; i < 63; i++) await row.click();
  await until(() => today()?.wirdItems?.istighfar === true);
  c.ok(today()?.wirdItems?.istighfar === true && today()?.counts?.['wird.istighfar'] === 100, `istighfar at 100: ${JSON.stringify([today()?.wirdItems, today()?.counts?.['wird.istighfar']])}`);
  c.ok(!today()?.wird, 'wird done too early');
  const duas = s.page.getByRole('button', { name: /^(اللَّهُمَّ|رَبَّنَا|يَا مُقَلِّبَ)/ });
  const nDuas = await duas.count();
  c.ok(nDuas >= 7, `duas shown: ${nDuas}`);
  for (let i = 0; i < nDuas - 1; i++) await duas.nth(i).click();
  await until(() => Object.keys(today()?.wirdDuas ?? {}).length === nDuas - 1);
  c.ok(!today()?.wirdItems?.duaa, 'duaa part done before all duas');
  await duas.nth(nDuas - 1).click();
  await s.page.getByRole('button', { name: /Mark Salawat on the Prophet/ }).click();
  // Quran: read a hizb
  await s.page.getByRole('button', { name: /^📖 ?Read/ }).click();
  await s.page.getByRole('button', { name: /^حزب/ }).click();
  await until(() => today()?.wirdQuranLog?.read?.unit === 'hizb');
  c.ok(today()?.wirdQuranLog?.read?.n === 1 && today()?.wirdItems?.quran === true, `read a hizb: ${JSON.stringify(today()?.wirdQuranLog)}`);
  c.ok(/1 hizb/.test(await s.page.locator('body').innerText()), 'read line not shown');
  // memorize An-Nas (6 verses), verse by verse: the tracker marks it memorized
  await s.page.getByRole('button', { name: /^🧠 ?Memorize/ }).click();
  await s.page.locator('select').selectOption('114');
  for (let i = 0; i < 5; i++) await s.page.locator('main').getByRole('button', { name: 'More', exact: true }).click();
  await until(() => db.household.concat(db.records).some((r) => r.tbl === 'quran' && r.data.surah === 114 && r.data.status === 'memorized'));
  const nas = db.household.concat(db.records).find((r) => r.tbl === 'quran' && r.data.surah === 114 && (r.data.by === A || r.user_id === A))?.data;
  c.ok(nas?.status === 'memorized' && nas.ayahs === 6, `An-Nas in the tracker: ${JSON.stringify(nas)}`);
  c.ok(today()?.quranToday === true && today()?.wirdQuranLog?.memorize?.n === 6, `memorize log: ${JSON.stringify([today()?.quranToday, today()?.wirdQuranLog?.memorize])}`);
  await until(() => today()?.wird === true && db.household.some((r) => r.tbl === 'habit_logs' && r.data.habit_id === 'notion-habit-wird' && r.data.by === A));
  const d = today();
  c.ok(d?.wird === true && d.wirdQuran === 'memorize', `wird should be done: ${JSON.stringify([d?.wird, d?.wirdItems, d?.wirdQuran])}`);
  c.ok(db.household.some((r) => r.tbl === 'habit_logs' && r.data.habit_id === 'notion-habit-wird' && r.data.by === A && !r.deleted), 'Wird & duaa habit not ticked');
  c.ok(/Done/.test(await s.page.locator('text=الورد والدعاء').locator('xpath=../..').innerText()), 'card not showing done');
  // untick one: wird & duaa isn't done any more
  await s.page.getByRole('button', { name: /Start Salawat on the Prophet/ }).click();
  await until(() => today()?.wird === false);
  c.ok(today()?.wird === false, 'wird still done after unticking one');
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();
});
