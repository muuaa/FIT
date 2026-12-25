// The reminder server, run here with a stand-in database: no prayer notification during a period, also on the
// mornings before that person has opened the app (their new period day isn't saved yet).
const { rolldown } = require('rolldown');
const path = require('node:path');
const { checks } = require('../helpers.cjs');

const ME = '22222222-2222-4222-8222-222222222222';
const DAY = '2026-12-28'; // a Monday
const before = (n) => new Date(Date.parse(`${DAY}T12:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
const row = (tbl, data, row_id = data.date ?? tbl) => ({ user_id: ME, tbl, row_id, deleted: false, data });

/** Just enough of the database: filters on columns and on data->>field, and unique reminder slots. */
function fakeDb(tables) {
  const get = (r, col) => (col.startsWith('data->>') ? r.data?.[col.slice(7)] : r[col]);
  return {
    from(name) {
      let rows = tables[name] ?? [];
      const q = {
        select: () => q,
        eq: (c, v) => ((rows = rows.filter((r) => get(r, c) === v)), q),
        in: (c, vs) => ((rows = rows.filter((r) => vs.includes(get(r, c)))), q),
        gte: (c, v) => ((rows = rows.filter((r) => get(r, c) >= v)), q),
        lte: (c, v) => ((rows = rows.filter((r) => get(r, c) <= v)), q),
        limit: (n) => ((rows = rows.slice(0, n)), q),
        maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
        insert: (r) => {
          const all = (tables[name] ??= []);
          if (all.some((x) => x.reminder_id === r.reminder_id && x.slot === r.slot)) return Promise.resolve({ error: { code: '23505' } });
          all.push(r);
          return Promise.resolve({ error: null });
        },
        then: (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no),
      };
      return q;
    },
  };
}

(async () => {
  const c = checks('Prayer notifications stop during a period');
  const stubs = {
    'npm:@supabase/supabase-js@2.49.4': 'export const createClient = () => globalThis.__db;',
    'npm:web-push@3.6.7': 'export default { setVapidDetails() {}, sendNotification: async (_, p) => { globalThis.__sent.push(JSON.parse(p)); } };',
  };
  const bundle = await rolldown({
    input: path.join(__dirname, '../../supabase/functions/send-reminders/index.ts'),
    plugins: [{ name: 'stubs', resolveId: (id) => (stubs[id] ? { id: `\0${id}` } : null), load: (id) => stubs[id.slice(1)] ?? null }],
  });
  const code = (await bundle.generate({ format: 'iife' })).output[0].code;
  let handler;
  globalThis.Deno = { env: { get: (k) => ({ CRON_SECRET: 's', FCM_SERVICE_ACCOUNT: undefined })[k] ?? (k.startsWith('FCM') ? undefined : 'x') }, serve: (f) => (handler = f) };

  /** Everything sent over the whole of DAY in Amman. */
  const day = async ({ rows = [], smart = true }) => {
    globalThis.__sent = [];
    const rem = (id, kind, extra) => ({ id, user_id: ME, kind, title: '', times: [], days: [], smart, enabled: true, tz: 'Asia/Amman', opts: null, ...extra });
    globalThis.__db = fakeDb({
      reminders: [rem('p', 'prayer'), rem('a', 'azkar', { opts: {} }), rem('d', 'habit', { title: 'notion-habit-duha', times: ['09:00'] }), rem('h', 'habits', { times: ['20:00'] })],
      push_subscriptions: [{ id: 's', user_id: ME, kind: 'web' }],
      household_records: [{ tbl: 'habits', row_id: 'notion-habit-duha', deleted: false, data: { id: 'notion-habit-duha', name: 'Duha', days: [] } }],
      records: [row('profile', { prayer_place: { lat: 31.95, lng: 35.93 }, period_len: 6 }), ...rows],
    });
    new Function(code)();
    const RealDate = Date;
    const start = RealDate.parse(`${DAY}T00:00:00+03:00`);
    let now = start;
    globalThis.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
    try {
      // Every third minute is enough: each run also looks at the two minutes before it. Not on a multiple of five, when it checks for app updates.
      for (let m = 2; m < 1440; m += 3) {
        if (m % 5 === 0) m -= 1;
        now = start + m * 60_000;
        const res = await handler(new Request('http://x/', { method: 'POST', headers: { 'x-cron-secret': 's' }, body: '{}' }));
        if (!res.ok) throw new Error(await res.text());
      }
    } finally {
      globalThis.Date = RealDate;
    }
    const tags = globalThis.__sent.map((s) => s.tag);
    return { prayers: tags.filter((x) => x.startsWith('islam-p-')).length, azkar: tags.filter((x) => x.startsWith('islam-a-')).length, duha: tags.includes('habit-notion-habit-duha'), habits: tags.includes('replete-habits') };
  };
  const is = async (what, input, want) => {
    const got = await day(input);
    c.ok(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);
  };
  const all = { prayers: 5, azkar: 2, duha: true, habits: true };
  const excused = { prayers: 0, azkar: 2, duha: false, habits: false };
  const p = (n) => row('period_days', { date: before(n) });
  await is('no period', {}, all);
  await is('period day saved', { rows: [p(0)] }, excused);
  await is('period going on, app not opened yet today', { rows: [p(2), p(1)] }, excused);
  await is('app not opened for two days', { rows: [p(3), p(2)] }, excused);
  await is('“skip ticked” switched off', { rows: [p(1)], smart: false }, { ...excused, habits: true });
  await is('marked ended yesterday', { rows: [p(3), p(2), row('cycle_days', { date: before(1), ended: true })] }, all);
  await is('usual length is over', { rows: [6, 5, 4, 3, 2, 1].map(p) }, all);
  c.done();
})();
