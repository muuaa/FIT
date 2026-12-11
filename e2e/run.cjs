// Runs the end-to-end tests against the built app: `npm run build && npm run test:e2e`.
// Pass test names to run some (e.g. `npm run test:e2e -- pages stamps`); view-only (slow) runs with --all.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, 'tests');
const args = process.argv.slice(2);
const all = args.includes('--all');
const pick = args.filter((a) => !a.startsWith('--'));
let files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.cjs')).sort();
if (pick.length) files = files.filter((f) => pick.some((p) => f.startsWith(p)));
else if (!all) files = files.filter((f) => f !== 'view-only.test.cjs');

const server = spawn('npx', ['vite', 'preview', '--port', '8125', '--strictPort'], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
const up = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch('http://localhost:8125/')).ok) return;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('vite preview did not start (run `npm run build` first)');
};

(async () => {
  let failed = 0;
  try {
    await up();
    for (const f of files) {
      const t0 = Date.now();
      const r = spawnSync(process.execPath, [path.join(dir, f)], { stdio: 'inherit', timeout: 15 * 60_000 });
      if (r.status !== 0) failed++;
      console.log(`  (${f}, ${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  } catch (e) {
    console.error(e.message);
    failed++;
  } finally {
    server.kill();
  }
  console.log(failed ? `\n${failed} of ${files.length} failed` : `\nall ${files.length} passed`);
  process.exit(failed ? 1 : 0);
})();
