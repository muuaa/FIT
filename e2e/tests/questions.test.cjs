// The question of the day: the same for both of you, and an answer only opens once you've both written yours.
const fs = require('node:fs');
const { test, open, richSeed, MUSTAFA, BANA, A, B } = require('../helpers.cjs');
const PHONE = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 };

test('A question a day', async (browser, c) => {
  const db = richSeed();
  const answers = () => db.household.filter((r) => r.tbl === 'answers' && !r.deleted);
  const shot = async (page, name) => process.env.SHOTS && (fs.mkdirSync(process.env.SHOTS, { recursive: true }), await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
  const answer = async (s, text) => {
    await s.page.getByRole('button', { name: 'Answer', exact: true }).first().click();
    await s.page.getByRole('dialog').getByRole('textbox').fill(text);
    await s.page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await s.page.waitForTimeout(2000);
  };
  const b = await open(browser, BANA, db, '/us', PHONE);
  const asked = await b.page.locator('main p.font-bold').first().innerText();
  await answer(b, 'You made me tea.');
  const told = (who) => (db.calls || []).filter((x) => x.as === who && x.body.activity?.kind === 'question').map((x) => x.body.activity.params);
  c.ok(told('Bana').length === 1 && JSON.stringify(told('Bana')[0]) === JSON.stringify({ date: answers()[0].data.date }), `partner not told, or told too much: ${JSON.stringify(told('Bana'))}`);
  await b.page.getByRole('button', { name: 'Edit' }).click();
  await b.page.getByRole('dialog').getByRole('textbox').fill('You made me tea, twice.');
  await b.page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await b.page.waitForTimeout(1500);
  c.ok(told('Bana').length === 1, 'an edit told the partner again');
  c.ok(answers().length === 1 && answers()[0].data.by === B && answers()[0].data.q.replace(/\s+/g, ' ') === asked, `saved: ${JSON.stringify(answers().map((r) => r.data))}`);
  c.ok(/You made me tea/.test(await b.text()) && (await b.page.getByRole('button', { name: 'Edit' }).count()) === 1, 'own answer not shown, or can’t be edited');

  const m = await open(browser, MUSTAFA, db, '/us', PHONE);
  c.ok((await m.text()).includes(asked), 'not the same question for both');
  c.ok(!/made me tea/.test(await m.text()) && /Opens when you answer too/.test(await m.text()), 'her answer isn’t locked');
  await shot(m.page, 'question-locked');
  // Looking at her side doesn't open it early either.
  await m.page.getByRole('button', { name: 'View Bana' }).click();
  await m.page.waitForTimeout(2500);
  c.ok(!/made me tea/.test(await m.text()), 'her answer opens early on her side');
  await m.page.getByRole('button', { name: 'Back to my data' }).click();
  await m.page.waitForTimeout(1500);
  await answer(m, 'You waited up for me.');
  const t = await m.text();
  c.ok(/made me tea/.test(t) && /waited up/.test(t), 'not open after both answered');
  c.ok((await m.page.getByRole('button', { name: 'Edit' }).count()) === 0, 'still editable after both answered');
  c.ok(answers().length === 2, `rows: ${answers().length}`);
  await shot(m.page, 'question-open');

  // A past day she answered and he didn't: still locked, and he can still answer it.
  const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  db.household.push({ ...answers()[0], row_id: `${y}|${B}`, updated_at: new Date().toISOString(), data: { date: y, by: B, q: 'An older question?', text: 'Late secret', updated_at: '' } });
  const p = await open(browser, MUSTAFA, db, '/us/questions', PHONE);
  c.ok(/An older question\?/.test(await p.text()) && !/Late secret/.test(await p.text()), 'past answer missing or open early');
  await answer(p, 'Me too');
  c.ok(/Late secret/.test(await p.text()), 'past answer didn’t open');
  c.ok(answers().some((r) => r.row_id === `${y}|${A}` && r.data.q === 'An older question?'), 'late answer saved wrong');
  await shot(p.page, 'questions');
  const errors = [...b.errors, ...m.errors, ...p.errors];
  c.ok(!errors.length, errors.join(' ; '));
});
