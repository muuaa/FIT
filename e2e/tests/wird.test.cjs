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
  for (const n of [/وسّع لي في رزقي/, /اغنني بحلالك/, /عبادك الصالحين/]) await s.page.getByRole('button', { name: n }).click();
  await until(() => Object.keys(today()?.wirdDuas ?? {}).length === 3);
  c.ok(!today()?.wirdItems?.duaa, 'duaa part done after 3 of 4');
  await s.page.getByRole('button', { name: /حسن الخاتمة/ }).click();
  await s.page.getByRole('button', { name: /Mark Salawat on the Prophet/ }).click();
  await s.page.getByRole('button', { name: /^📖 ?Read$/ }).click();
  await until(() => today()?.wird === true && db.household.some((r) => r.tbl === 'habit_logs' && r.data.habit_id === 'notion-habit-wird' && r.data.by === A));
  const d = today();
  c.ok(d?.wird === true && d.wirdQuran === 'read', `wird should be done: ${JSON.stringify([d?.wird, d?.wirdItems, d?.wirdQuran])}`);
  c.ok(db.household.some((r) => r.tbl === 'habit_logs' && r.data.habit_id === 'notion-habit-wird' && r.data.by === A && !r.deleted), 'Wird & duaa habit not ticked');
  c.ok(/Done/.test(await s.page.locator('text=الورد والدعاء').locator('xpath=../..').innerText()), 'card not showing done');
  // untick one: wird & duaa isn't done any more
  await s.page.getByRole('button', { name: /Start Salawat on the Prophet/ }).click();
  await until(() => today()?.wird === false);
  c.ok(today()?.wird === false, 'wird still done after unticking one');
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();
});
