// The Us page says when the other person's app is out of date, and clears once they open the new one.
const { test, open, seed, MUSTAFA, BANA } = require('../helpers.cjs');

test('Us page shows whose app is out of date', async (browser, c) => {
  const db = seed();
  let s = await open(browser, MUSTAFA, db, '/');
  await s.go('/us', 3000);
  c.ok(/Bana’s app is out of date/.test(await s.text()), 'Mustafa: Bana (never reported a version) not flagged');
  await s.ctx.close();
  s = await open(browser, BANA, db, '/');
  await s.page.waitForTimeout(3000); // Bana's phone reports the build it runs
  await s.ctx.close();
  const bana = db.records.find((r) => r.tbl === 'profile' && r.user_id === BANA.id);
  c.ok(bana?.data?.app_build, 'Bana’s phone did not save its build');
  s = await open(browser, MUSTAFA, db, '/');
  await s.go('/us', 3000);
  c.ok(/You’re both on the latest version/.test(await s.text()), 'Mustafa: still flagged after Bana updated');
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();
});
