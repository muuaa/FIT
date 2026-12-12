// "{name}'s day": what one of you does shows up for the other, with its time, both ways.
const { test, open, richSeed, MUSTAFA, BANA, B } = require('../helpers.cjs');

test('each of you sees the other’s day with times', async (browser, c) => {
  const db = richSeed();
  const today = new Date().toISOString().slice(0, 10);
  db.household = db.household.filter((r) => !(r.data?.date === today && r.data?.by === B));
  db.records = db.records.filter((r) => !(r.user_id === B && r.data?.date === today && r.tbl === 'water_days'));
  let s = await open(browser, BANA, db, '/life/habits');
  await s.page.locator('main ul button[aria-pressed=false]').first().click();
  await s.go('/fuel');
  await s.page.getByRole('button', { name: /^Add \d+ ml/ }).first().click();
  await s.page.waitForTimeout(1500);
  await s.go('/us', 2500);
  c.ok(/Mustafa’s day/.test(await s.text()), 'Bana: no "Mustafa’s day" card');
  c.ok(!s.errors.length, `Bana: ${s.errors.join(' ; ')}`);
  await s.ctx.close();

  s = await open(browser, MUSTAFA, db, '/');
  await s.page.waitForTimeout(1500);
  db.writes.length = 0; // opening the app saves its version; looking at Bana's day must save nothing
  await s.go('/us', 3000);
  const card = ((await s.text()).match(/Bana’s day\n[\s\S]{0,600}/) || [''])[0];
  c.ok(/\d{1,2}:\d\d [AP]M\nDrank 250 ml water/.test(card), 'Mustafa: Bana’s water without a time');
  c.ok(/\d{1,2}:\d\d [AP]M\n🚶 Walk together/.test(card), 'Mustafa: Bana’s habit without a time');
  await s.page.getByRole('button', { name: 'Yesterday' }).click();
  await s.page.waitForTimeout(1200);
  c.ok(/Bana’s day/.test(await s.text()), 'Mustafa: yesterday broke the card');
  // While viewing Bana's day the page is hers, as she sees it: the card is about Mustafa, with his moments.
  await s.page.getByRole('button', { name: 'Today', exact: true }).click();
  await s.page.getByRole('button', { name: /See Bana’s day/ }).click();
  await s.page.waitForTimeout(2500);
  const viewing = await s.text();
  const his = (viewing.match(/Mustafa’s day\n[\s\S]{0,400}/) || [''])[0];
  c.ok(his && !/Bana’s day/.test(viewing), 'viewing Bana: card isn’t about Mustafa');
  c.ok(/\d{1,2}:\d\d [AP]M\nWoke up/.test(his) && !/Nothing from/.test(his), `viewing Bana: Mustafa’s moments missing: ${his.slice(0, 200)}`);
  c.ok(!s.errors.length, `Mustafa: ${s.errors.join(' ; ')}`);
  c.ok(db.writes.filter((w) => w.as === 'Mustafa' && w.table !== 'profile').length === 0, 'looking at Bana’s day saved something');
  await s.ctx.close();
});
