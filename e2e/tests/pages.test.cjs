// Every page opens for both people with no errors, no sideways scrolling and something on screen.
const { test, open, seed, MUSTAFA, BANA, URL } = require('../helpers.cjs');
const ROUTES = '/ /train /fuel /progress /plan /health /us /life /life/habits /life/todos /life/sleep /health/cycle /life/mood /life/money /life/journal /life/learning /us/review /us/wishlist /us/goals /us/questions /us/pics /islam /islam/quran /islam/quran/revise /life/lists /life/bills /life/meals /life/chores /life/notes /life/insights /settings /settings/reminders /nope'.split(' ');

test('every page opens cleanly for both of you', async (browser, c) => {
  const db = seed();
  for (const who of [MUSTAFA, BANA]) {
    const { ctx, page, errors } = await open(browser, who, db);
    for (const r of ROUTES) {
      const before = errors.length;
      await page.goto(URL + r);
      await page.waitForTimeout(1300);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      const blank = (await page.locator('body').innerText()).trim().length < 20;
      c.ok(errors.length === before, `${who.name} ${r}: ${errors.slice(before).join(' ; ')}`);
      c.ok(!wide, `${who.name} ${r}: scrolls sideways`);
      c.ok(!blank, `${who.name} ${r}: blank page`);
    }
    await ctx.close();
  }
});
