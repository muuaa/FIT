// On period days Bana is excused: her prayer block is replaced, and her extras vanish from Mustafa's page.
const { test, open, richSeed, MUSTAFA, BANA } = require('../helpers.cjs');

test('period days excuse Bana from prayers and extras', async (browser, c) => {
  for (const me of [BANA, MUSTAFA]) {
    const { ctx, errors, text } = await open(browser, me, richSeed(), '/islam');
    const t = await text();
    const afterTile = /\nAfter (Fajr|Dhuhr|Asr|Maghrib|Isha)/.test(t);
    const partnerLine = /Azkar \d\/5/.test(t);
    if (me === BANA) {
      c.ok(t.includes('on your period'), 'Bana: no period card');
      c.ok(!afterTile, 'Bana: after-prayer azkar shown while excused');
      c.ok(partnerLine, 'Bana: Mustafa’s sunnah/azkar line missing');
    } else {
      c.ok(!t.includes('on your period'), 'Mustafa: period card shown');
      c.ok(afterTile, 'Mustafa: after-prayer azkar missing');
      c.ok(!partnerLine, 'Mustafa: Bana’s extras shown on her excused day');
    }
    c.ok(!errors.length, `${me.name}: ${errors.join(' ; ')}`);
    await ctx.close();
  }
});
