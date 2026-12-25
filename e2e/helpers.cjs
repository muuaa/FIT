// Shared bits for the end-to-end tests. Every test runs against `vite preview` on :8125 with a fake
// Supabase (twoside.cjs): nothing reaches the real project.
const { chromium } = require('playwright');
const { makeContext, seed, A, B } = require('./twoside.cjs');
const { richSeed } = require('./richseed.cjs');

const URL = 'http://localhost:8125';
const MUSTAFA = { id: A, name: 'Mustafa', email: 'm@example.com' };
const BANA = { id: B, name: 'Bana', email: 'b@example.com' };
const NOISE = /Failed to load resource|favicon|net::/;

/** Open the app as someone, at a path, past the first-run screen. Collects page errors in `errors`. */
async function open(browser, who, db, path = '/', opts = {}, init) {
  const { news: _news, ...ctxOpts } = opts;
  const ctx = await makeContext(browser, who, db, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, ...ctxOpts });
  // The "What's new" pop-up is tested on its own (whats-new): elsewhere it's already been seen.
  if (!opts.news) await ctx.addInitScript(() => localStorage.getItem('fit.news.seen') || localStorage.setItem('fit.news.seen', '9999'));
  if (init) await ctx.addInitScript(init.fn, init.arg); // e.g. a fake Android bridge
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !NOISE.test(m.text()) && errors.push('console: ' + m.text().slice(0, 160)));
  await page.goto(URL + path);
  await page.waitForTimeout(2500);
  const fresh = page.getByRole('button', { name: 'Start fresh' });
  if (await fresh.count()) {
    await fresh.click();
    await page.waitForTimeout(1200);
  }
  /** Navigate inside the app (a reload would drop "view partner" mode). */
  const go = async (to, wait = 1500) => {
    // A sheet closed just before takes its history step back a moment later (src/lib/backClose.ts): going
    // on before that, faster than a person can, would land back on the page the sheet was on.
    await page.waitForFunction(() => !history.state?.overlay, null, { timeout: 1000 }).catch(() => undefined);
    await page.evaluate((r) => {
      history.pushState({}, '', r);
      dispatchEvent(new PopStateEvent('popstate'));
    }, to);
    await page.waitForTimeout(wait);
  };
  const text = () => page.locator('main').innerText();
  return { ctx, page, errors, go, text };
}

/** Collects failures; `done()` prints them and sets the exit code. */
function checks(name) {
  const failed = [];
  return {
    ok(cond, msg) {
      if (!cond) failed.push(msg);
    },
    done() {
      if (failed.length) {
        console.log(`✗ ${name}\n  - ${failed.join('\n  - ')}`);
        process.exitCode = 1;
      } else console.log(`✓ ${name}`);
    },
  };
}

/** Run a test body with a browser, failing (not hanging) on any exception. */
function test(name, body) {
  (async () => {
    const browser = await chromium.launch();
    const c = checks(name);
    try {
      await body(browser, c);
    } catch (e) {
      c.ok(false, `threw: ${e.message.split('\n')[0]}`);
    } finally {
      await browser.close();
      c.done();
    }
  })();
}

module.exports = { checks, URL, MUSTAFA, BANA, A, B, open, test, seed, richSeed };
