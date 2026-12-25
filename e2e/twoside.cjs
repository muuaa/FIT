// Two-sided test of "switch to partner" with a fake Supabase (no real network traffic to the project).
const { chromium } = require('playwright');

const A = '11111111-1111-4111-8111-111111111111'; // Mustafa
const B = '22222222-2222-4222-8222-222222222222'; // Bana
const today = new Date().toISOString().slice(0, 10); // app uses local date; container is UTC
const now = new Date().toISOString();

const rec = (user_id, tbl, row_id, data) => ({ user_id, tbl, row_id, data, deleted: false, updated_at: now });
const home = (tbl, row_id, data) => ({ tbl, row_id, data, deleted: false, updated_at: now, updated_by: A });
const profile = (name, extra = {}) => ({ id: 'local', display_name: name, kcal_target: 2700, protein_target_g: 160, carbs_target_g: 300, fat_target_g: 70, water_target_ml: 4000, bottle_ml: 800, water_step_ml: 250, split_mode: 'PPL-UL', default_rest_seconds: 90, steps_target: 10000, sleep_target_h: 8, monthly_budget: 0, currency: 'USD', language: 'en', today_cards: ['habits', 'routines', 'water', 'money', 'checkin', 'weight'], activity_prefs: {}, ...extra });

function seed() {
  return {
    records: [
      rec(A, 'profile', 'local', profile('Mustafa')),
      rec(A, 'water_days', today, { date: today, ml: 1200 }),
      rec(A, 'checkins', today, { date: today, mood: 4, energy: 3, stress: 2, note: 'Mustafa mood note' }),
      rec(A, 'food_entries', 'fa', { id: 'fa', date: today, name: 'Mustafa oats', kcal: 500, protein_g: 30, carbs_g: 60, fat_g: 10, created_at: now }),
      rec(A, 'notes', 'na', { id: 'na', title: 'Mustafa note', body: 'secret A', pinned: false, updated_at: now }),
      rec(B, 'profile', 'local', profile('Bana', { water_target_ml: 3000 })),
      rec(B, 'water_days', today, { date: today, ml: 2400 }),
      rec(B, 'checkins', today, { date: today, mood: 5, energy: 5, stress: 1, note: 'Bana mood note' }),
      rec(B, 'food_entries', 'fb', { id: 'fb', date: today, name: 'Bana salad', kcal: 300, protein_g: 12, carbs_g: 20, fat_g: 8, created_at: now }),
      rec(B, 'notes', 'nb', { id: 'nb', title: 'Bana note', body: 'secret B', pinned: false, updated_at: now }),
    ],
    household: [
      home('habits', 'h1', { id: 'h1', name: 'Walk together', emoji: '🚶', days: [], position: 0, archived: false, created_at: '2025-01-01T00:00:00Z' }),
      home('habit_logs', `h1|${today}|${B}`, { habit_id: 'h1', date: today, by: B }),
      home('journal', `${today}|${B}`, { date: today, by: B, gratitude: ['Bana grateful'], text: 'Bana journal text', updated_at: now }),
      home('journal', `${today}|${A}`, { date: today, by: A, gratitude: ['Mustafa grateful'], text: 'Mustafa journal text', updated_at: now }),
      home('chores', 'c1', { id: 'c1', name: 'Dishes', emoji: '🍽️', every_days: 1, assignee: 'alternate', last_done: today, last_by: B, created_at: now }),
    ],
    writes: [],
  };
}

function b64url(o) {
  return Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function session(uid, email) {
  const exp = Math.floor(Date.now() / 1000) + 3600 * 24 * 90; // tests move the clock ahead
  const token = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: uid, email, role: 'authenticated', aud: 'authenticated', exp })}.sig`;
  const user = { id: uid, aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: now, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: now };
  return { access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
}

/** Tiny PostgREST: eq/neq/in/gt filters on columns and data->>field, limit/offset, head counts. */
function query(rows, url) {
  const p = new URL(url).searchParams;
  let out = rows.slice();
  for (const [k, v] of p.entries()) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    const get = (r) => (k.startsWith('data->>') ? (r.data?.[k.slice(7)] ?? null) : r[k]);
    const m = v.match(/^(eq|neq|in|gte|gt|lte)\.(.*)$/);
    if (!m) continue;
    const [, op, val] = m;
    const norm = (x) => (x === null || x === undefined ? 'null' : String(x));
    if (op === 'eq') out = out.filter((r) => norm(get(r)) === val);
    if (op === 'neq') out = out.filter((r) => norm(get(r)) !== val);
    if (op === 'in') {
      const set = val.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, ''));
      out = out.filter((r) => set.includes(norm(get(r))));
    }
    if (op === 'gt') out = out.filter((r) => norm(get(r)) > val);
    if (op === 'lte') out = out.filter((r) => norm(get(r)) <= val);
    if (op === "gte") out = out.filter((r) => norm(get(r)) >= val);
  }
  const off = Number(p.get('offset') ?? 0);
  const lim = p.get('limit') ? Number(p.get('limit')) : out.length;
  return { all: out, page: out.slice(off, off + lim) };
}

async function makeContext(browser, me, db, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 900 }, ...opts });
  await ctx.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith('http://localhost:8125')) return route.continue();
    if (!url.includes('kpppglfhwbcztcfhopcz.supabase.co')) return route.abort(); // nothing leaves the test
    const path = new URL(url).pathname;
    const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...headers }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (path.startsWith('/auth/v1/user')) return json(session(me.id, me.email).user);
    if (path.startsWith('/auth/v1/')) return json(session(me.id, me.email));
    if (path.startsWith('/functions/v1/google')) {
      const body = JSON.parse(req.postData() || '{}');
      const g = (db.google = db.google || { mine: false, partner: true, calls: [], events: [
        { id: 'p1', owner: 'PARTNER', calendarId: 'primary', calendarName: 'Bana', color: '#e67c73', title: 'Pilates', emoji: '🧘', date: today, time: '09:00', endDate: today, endTime: '10:00', who: 'PARTNER', repeat: 'weekly', recurringId: 'p1series', note: '', link: 'https://calendar.google.com/x', editable: true, uid: 'p1' },
        { id: 'inv1', owner: me.id, calendarId: 'primary', calendarName: 'Personal', color: '#d81b60', title: 'Her birthday dinner', emoji: '🎂', date: today, time: '20:00', endDate: today, endTime: '22:00', who: 'both', repeat: 'none', recurringId: null, note: 'Table for two', link: 'https://calendar.google.com/y', editable: false, uid: 'inv1' },
        { id: 'w1', owner: me.id, calendarId: 'workout@group', calendarName: 'Workout', color: '#f4511e', title: 'Leg day', emoji: '🏋️', date: today, time: '17:00', endDate: today, endTime: '18:00', who: me.id, repeat: 'none', recurringId: null, note: '', link: '', editable: true, uid: 'w1' },
      ] });
      g.calls.push(body.action);
      const partnerId = me.id === '11111111-1111-4111-8111-111111111111' ? '22222222-2222-4222-8222-222222222222' : '11111111-1111-4111-8111-111111111111';
      g.events.forEach((e) => { if (e.owner === 'PARTNER') { e.owner = partnerId; e.who = partnerId; } });
      if (body.action === 'status') return json({ configured: true, mine: g.mine, myEmail: me.email, partner: g.partner, needsReconnect: g.mine && !g.reconnected, myCalendars: [{ id: 'primary', name: 'Personal', color: '#d81b60', primary: true }, { id: 'family@group', name: 'Family', color: '#8e24aa', primary: false }, { id: 'workout@group', name: 'Workout', color: '#f4511e', primary: false }] });
      if (body.action === 'start') { if (g.mine) g.reconnected = true; g.mine = true; return json({ url: 'http://localhost:8125/plan?google=connected' }); }
      if (body.action === 'disconnect') { g.mine = false; return json({ ok: true }); }
      if (body.action === 'list') { if (g.delay) await new Promise((r) => setTimeout(r, g.delay)); return json({ events: g.events, failed: [] }); }
      if (body.action === 'save') {
        const e = body.event; g.lastSave = e;
        if (e.id) Object.assign(g.events.find((x) => x.id === e.id) || {}, { title: e.title, time: e.time, date: e.date });
        else g.events.push({ id: 'n' + g.events.length, owner: me.id, title: e.title, emoji: e.emoji, date: e.date, time: e.time, endDate: e.date, endTime: e.time, who: e.who, repeat: e.repeat, recurringId: null, note: e.note, link: '', editable: true, uid: 'n' });
        return json({ ok: true });
      }
      if (body.action === 'delete') { g.lastDelete = body; g.events = g.events.filter((x) => x.id !== body.id); return json({ ok: true }); }
      return json({ error: 'unknown' }, 400);
    }
    if (path.startsWith('/functions/v1/calendar')) {
      const body = JSON.parse(req.postData() || '{}');
      db.gcal = db.gcal || { linked: false, calls: [] };
      db.gcal.calls.push(body.action);
      if (body.action === 'status') return json({ mine: db.gcal.linked, partner: false });
      if (body.action === 'link') {
        if (!String(body.url).includes('calendar.google.com')) return json({ error: 'That isn’t a Google Calendar address.' }, 400);
        db.gcal.linked = true;
        return json({ ok: true, count: 3 });
      }
      if (body.action === 'unlink') { db.gcal.linked = false; return json({ ok: true }); }
      if (body.action === 'feed') return json({ url: 'https://kpppglfhwbcztcfhopcz.supabase.co/functions/v1/calendar?feed=abc123abc123abc123abc123' });
      if (body.action === 'events') {
        if (!db.gcal.linked) return json({ events: [], failed: [] });
        return json({ events: [
          { uid: 'g1', title: 'Dentist', date: today, time: '16:30', endDate: today, endTime: '17:00', who: me.id },
          { uid: 'g2', title: 'Family dinner', date: today, time: null, endDate: new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10), endTime: null, who: me.id },
        ], failed: [] });
      }
      return json({ error: 'unknown' }, 400);
    }
    if (path.startsWith('/functions/v1/')) {
      (db.calls = db.calls || []).push({ as: me.name, fn: path.split('/')[3], body: JSON.parse(req.postData() || '{}') });
      return json({ ok: true, sent: 1 });
    }
    // File storage: remember uploads, hand out signed links.
    if (path.startsWith('/storage/v1/object/sign/')) {
      const key = path.replace('/storage/v1/object/sign/', '');
      return json({ signedURL: `/object/sign/${key}?token=test` });
    }
    if (path.startsWith('/storage/v1/object/')) {
      const key = path.replace('/storage/v1/object/', '');
      db.files = db.files || {};
      if (req.method() === 'POST' || req.method() === 'PUT') {
        db.files[key] = req.postData() || '';
        return json({ Key: key, Id: key });
      }
      return route.fulfill({ status: 200, body: db.files[key] ?? '' });
    }
    const table = path.replace('/rest/v1/', '');
    if (req.method() !== 'GET' && req.method() !== 'HEAD') {
      db.writes.push({ as: me.name, method: req.method(), table, body: req.postData()?.slice(0, 300) });
      if (table === 'records' || table === 'household_records') {
        const body = JSON.parse(req.postData() || '[]');
        for (const r of [].concat(body)) {
          const list = table === 'records' ? db.records : db.household;
          const key = (x) => (table === 'records' ? `${x.user_id}|${x.tbl}|${x.row_id}` : `${x.tbl}|${x.row_id}`);
          const row = { ...r, user_id: table === 'records' ? me.id : undefined, updated_at: new Date().toISOString() };
          const i = list.findIndex((x) => key(x) === key(row));
          if (i >= 0) list[i] = row;
          else list.push(row);
        }
      }
      return json([], 201);
    }
    const src = table === 'records' ? db.records : table === 'household_records' ? db.household : (db[table] ?? []); // e.g. db.reminders
    const { all, page } = query(src, url);
    const accept = req.headers()['accept'] || '';
    if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': `0-0/${all.length}`, 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' } });
    if (accept.includes('vnd.pgrst.object')) return page.length === 1 ? json(page[0]) : json({ code: 'PGRST116', message: 'no rows' }, 406);
    return json(page, 200, { 'content-range': `0-${Math.max(0, page.length - 1)}/${all.length}`, 'access-control-expose-headers': 'content-range' });
  });
  await ctx.addInitScript(([s]) => {
    localStorage.setItem('fit.auth', JSON.stringify(s));
  }, [session(me.id, me.email)]);
  return ctx;
}

const results = [];
const check = (side, what, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} [${side}] ${what}${extra ? ` — ${extra}` : ''}`);

async function side(browser, me, other, db) {
  const ctx = await makeContext(browser, me, db);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text()) && errs.push(m.text()));
  const B_ = 'http://localhost:8125';
  const text = async () => (await p.locator('main, body').first().innerText()).replace(/\s+/g, ' ');
  const go = async (r) => {
    await p.goto(B_ + r);
    await p.waitForTimeout(1800);
  };
  await go('/');
  const fresh = p.getByRole('button', { name: 'Start fresh' });
  if (await fresh.count()) await fresh.click();
  await go('/us');
  let tx = await text();
  check(me.name, 'Us header names (own view)', tx.includes(`${me.name} & ${other.name}`), tx.match(/\w+ & \w+/)?.[0]);
  check(me.name, 'Nudge bar names partner', tx.includes(`NUDGE ${other.name.toUpperCase()}`) || tx.toLowerCase().includes(`nudge ${other.name.toLowerCase()}`));
  check(me.name, 'Side by side: You | partner', /Today, side by side You .*?\b/.test(tx) && tx.includes(`You ${other.name}`), tx.match(/side by side (\S+ \S+)/)?.[1]);

  await go('/life/habits');
  tx = await text();
  const otherTicked = me.name === 'Mustafa'; // Bana ticked the shared habit
  const initial = await p.locator(`[aria-label="${other.name} did it today"]`).count();
  check(me.name, `Shared habit visible`, tx.includes('Walk together'));
  check(me.name, `Partner's tick ${otherTicked ? 'shown' : 'not shown (they did not tick)'}`, otherTicked ? initial > 0 : initial === 0);
  const pressed = await p.getByRole('button', { name: /Walk together/ }).first().getAttribute('aria-pressed');
  check(me.name, 'My own tick state is mine', pressed === (me.name === 'Bana' ? 'true' : 'false'), `aria-pressed=${pressed}`);

  await go('/life/journal');
  tx = await text();
  check(me.name, "Partner's journal entry shown", tx.includes(`${other.name}’s entry`) && tx.includes(`${other.name} journal text`));
  check(me.name, 'My own entry in editor', (await p.locator('textarea').first().inputValue()) === `${me.name} journal text`);

  await go('/fuel');
  tx = await text();
  check(me.name, "Partner card on Nutrition shows partner's food", tx.includes(other.name === 'Bana' ? 'Bana salad' : 'Mustafa oats'));

  await go('/life/mood');
  tx = await text();
  check(me.name, "Partner's mood note shown", tx.includes(`${other.name} mood note`));

  await go('/life/notes');
  tx = await text();
  check(me.name, "Partner's notes card", tx.includes(`${other.name}’s notes`) && tx.includes(`${other.name} note`));

  await go('/life/chores');
  tx = await text();
  check(me.name, 'Chore line reads well', /In 1 day ·/.test(tx) && !tx.includes('You’s') && (tx.includes('Your turn') || tx.includes(`${other.name}’s turn`)), tx.match(/Dishes.{0,40}/)?.[0]);

  // ---- switch to the partner
  await go('/us');
  await p.getByRole('button', { name: new RegExp(`See ${other.name}’s day`) }).click();
  await p.waitForTimeout(2000);
  tx = await text();
  check(me.name, 'Viewing banner names partner', tx.includes(`${other.name}'s data`));
  check(me.name, 'Us header while viewing: partner first', tx.includes(`${other.name} & ${me.name}`), tx.match(/\w+ & \w+/)?.[0]);
  check(me.name, 'Nudge bar hidden while viewing', !/nudge/i.test(tx));
  check(me.name, 'Side by side while viewing: partner | me', tx.includes(`side by side ${other.name} ${me.name}`), tx.match(/side by side (\S+ \S+)/)?.[1]);
  check(me.name, 'Back button says Back to my day', tx.includes('Back to my day'));

  await go('/life/habits'); // still viewing (state lives in memory; navigate in-app instead)
  tx = await text();
  const stillViewing = tx.includes(`${other.name}'s data`);
  if (!stillViewing) {
    // a full page load resets view mode, so navigate inside the app instead
    await go('/us');
    await p.getByRole('button', { name: new RegExp(`See ${other.name}’s day`) }).click();
    await p.waitForTimeout(1500);
  }
  await p.evaluate(() => {
    history.pushState({}, '', '/life/habits');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await p.waitForTimeout(1500);
  tx = await text();
  const vPressed = await p.getByRole('button', { name: /Walk together/ }).first().getAttribute('aria-pressed');
  check(me.name, "Viewing: habit tick shows partner's state", vPressed === (other.name === 'Bana' ? 'true' : 'false'), `aria-pressed=${vPressed}`);
  const myInitial = await p.locator(`[aria-label="${me.name} did it today"]`).count();
  check(me.name, 'Viewing: my tick shown as the other person', me.name === 'Bana' ? myInitial > 0 : myInitial === 0);

  const before = db.writes.length;
  await p.getByRole('button', { name: /Walk together/ }).first().click().catch(() => {});
  await p.waitForTimeout(1500);
  check(me.name, 'Viewing is read-only (tap writes nothing)', db.writes.length === before, `${db.writes.length - before} writes`);
  check(me.name, 'Viewing: tap explains it is view only', (await text()).includes('Switch back to yourself'));
  await p.evaluate(() => {
    history.pushState({}, '', '/life/chores');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await p.waitForTimeout(1200);
  check(me.name, 'Viewing chores: no "You" meaning the other person', !(await text()).includes('You’s'), (await text()).match(/Dishes.{0,40}/)?.[0]);

  await p.evaluate(() => {
    history.pushState({}, '', '/life/journal');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await p.waitForTimeout(1500);
  tx = await text();
  check(me.name, "Viewing journal: editor shows partner's entry", (await p.locator('textarea').first().inputValue()) === `${other.name} journal text`);
  check(me.name, 'Viewing journal: my entry shown underneath', tx.includes(`${me.name}’s entry`) && tx.includes(`${me.name} journal text`));

  await p.evaluate(() => {
    history.pushState({}, '', '/fuel');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await p.waitForTimeout(1800);
  tx = await text();
  check(me.name, 'Viewing nutrition: card shows my food under my name', tx.includes(me.name === 'Bana' ? 'Bana salad' : 'Mustafa oats'));

  // ---- back to me
  await p.getByRole('button', { name: 'Back to me' }).click();
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    history.pushState({}, '', '/us');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await p.waitForTimeout(1500);
  tx = await text();
  check(me.name, 'Back to me: header restored', tx.includes(`${me.name} & ${other.name}`));
  check(me.name, 'Back to me: nudge bar back', /nudge/i.test(tx));
  check(me.name, 'No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

module.exports = { seed, makeContext, A, B };
if (require.main === module) (async () => {
  const browser = await chromium.launch();
  const db = seed();
  await side(browser, { id: A, name: 'Mustafa', email: 'm@example.com' }, { id: B, name: 'Bana' }, db);
  await side(browser, { id: B, name: 'Bana', email: 'b@example.com' }, { id: A, name: 'Mustafa' }, seed());
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`);
})();
