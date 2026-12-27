// Runs the reminder server (supabase/functions/send-reminders) here, with a stand-in database.
// Set globalThis.__db (fakeDb) and globalThis.__sent (a list, filled with each web push) before starting it.
const { rolldown } = require('rolldown');
const path = require('node:path');

/** Just enough of the database: filters on columns and on data->>field, and unique reminder slots. */
function fakeDb(tables, users = []) {
  const get = (r, col) => (col.startsWith('data->>') ? r.data?.[col.slice(7)] : r[col]);
  return {
    // The access token is the user's id.
    auth: { getUser: async (id) => ({ data: { user: users.find((u) => u.id === id) ?? null } }), admin: { listUsers: async () => ({ data: { users } }) } },
    from(name) {
      let rows = tables[name] ?? [];
      const q = {
        select: () => q,
        eq: (c, v) => ((rows = rows.filter((r) => get(r, c) === v)), q),
        in: (c, vs) => ((rows = rows.filter((r) => vs.includes(get(r, c)))), q),
        gt: (c, v) => ((rows = rows.filter((r) => get(r, c) > v)), q),
        gte: (c, v) => ((rows = rows.filter((r) => get(r, c) >= v)), q),
        lte: (c, v) => ((rows = rows.filter((r) => get(r, c) <= v)), q),
        limit: (n) => ((rows = rows.slice(0, n)), q),
        maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
        insert: (r) => {
          const all = (tables[name] ??= []);
          if (r.slot && all.some((x) => x.reminder_id === r.reminder_id && x.slot === r.slot)) return Promise.resolve({ error: { code: '23505' } });
          all.push({ created_at: new Date().toISOString(), ...r });
          return Promise.resolve({ error: null });
        },
        then: (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no),
      };
      return q;
    },
  };
}

/** Bundles the server; each call of the returned function starts a fresh one and gives its request handler. */
async function reminderServer() {
  const stubs = {
    'npm:@supabase/supabase-js@2.49.4': 'export const createClient = () => globalThis.__db;',
    'npm:web-push@3.6.7': 'export default { setVapidDetails() {}, sendNotification: async (_, p) => { globalThis.__sent.push(JSON.parse(p)); } };',
  };
  const bundle = await rolldown({
    input: path.join(__dirname, '../supabase/functions/send-reminders/index.ts'),
    plugins: [{ name: 'stubs', resolveId: (id) => (stubs[id] ? { id: `\0${id}` } : null), load: (id) => stubs[id.slice(1)] ?? null }],
  });
  const code = (await bundle.generate({ format: 'iife' })).output[0].code;
  let handler;
  globalThis.Deno = { env: { get: (k) => ({ CRON_SECRET: 's', FCM_SERVICE_ACCOUNT: undefined })[k] ?? (k.startsWith('FCM') ? undefined : 'x') }, serve: (f) => (handler = f) };
  return () => {
    new Function(code)();
    return handler;
  };
}

module.exports = { fakeDb, reminderServer };
