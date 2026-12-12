// Widget taps are done without opening the app: the phone queues them and the app takes them — the
// site running unseen (/?bg=1, then it says it's done), or the open app when the phone pokes it.
const { test, open, richSeed, MUSTAFA, A, B } = require('../helpers.cjs');

const fake = {
  fn: (queue) => {
    window.__widget = [];
    window.__queue = queue;
    window.__done = 0;
    window.BTNative = {
      appVersion: () => 32, fcmToken: () => '', ready() {}, notificationStatus: () => 'granted', requestNotifications() {}, openNotificationSettings() {}, openExternal() {},
      widgetUpdate: (j) => window.__widget.push(JSON.parse(j)),
      quickCount: () => window.__queue.length,
      quickTake: () => JSON.stringify(window.__queue.splice(0)),
      quickDone: () => window.__done++,
    };
  },
};

test('widget taps are done in the background', async (browser, c) => {
  const db = richSeed();
  const today = new Date().toISOString().slice(0, 10);
  const day = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const water = (who) => db.records.find((r) => r.user_id === who && r.tbl === 'water_days' && r.data.date === today)?.data.ml;
  const islam = () => db.household.find((r) => r.tbl === 'islam_days' && r.data.by === A && r.data.date === today)?.data;
  const before = water(A);
  const tasbih0 = islam()?.tasbih ?? 0;
  const taps = [
    { what: 'water', arg: '', day },
    { what: 'water', arg: '', day },
    { what: 'habit', arg: 'h2', day },
    { what: 'mood', arg: '4', day },
    { what: 'tasbih', arg: '1', day },
    { what: 'tasbih', arg: '1', day },
    { what: 'tasbih', arg: '1', day },
    { what: 'prayer', arg: 'isha', day },
    { what: 'expense', arg: JSON.stringify({ a: 3.5, c: 'Food', n: 'Coffee' }), day },
    { what: 'supp', arg: 'sup-Mustafa', day },
    { what: 'todo', arg: 't1', day },
    { what: 'water', arg: '', day: '2001-01-01' }, // a tap from another day is dropped
  ];
  let s = await open(browser, MUSTAFA, db, '/?bg=1', {}, { fn: fake.fn, arg: taps });
  await s.page.waitForTimeout(7000);
  c.ok((await s.page.evaluate(() => window.__done)) >= 1, 'the unseen run never said it was done');
  c.ok(water(A) === before + 500, `water should be ${before + 500}, is ${water(A)}`);
  c.ok(db.household.some((r) => r.tbl === 'habit_logs' && r.data.habit_id === 'h2' && r.data.date === today && r.data.by === A && !r.deleted), 'habit not ticked');
  c.ok(db.records.find((r) => r.user_id === A && r.tbl === 'checkins' && r.data.date === today)?.data.mood === 4, 'mood not saved');
  c.ok(islam()?.tasbih === tasbih0 + 3, `tasbih should be ${tasbih0 + 3}, is ${islam()?.tasbih}`);
  c.ok(islam()?.prayers?.isha === true, `isha not marked: ${JSON.stringify(islam()?.prayers)}`);
  c.ok(db.household.some((r) => r.tbl === 'expenses' && r.data.amount === 3.5 && r.data.note === 'Coffee' && r.data.by === A && r.data.date === today), 'usual spend not added');
  c.ok(db.records.some((r) => r.user_id === A && r.tbl === 'supplement_logs' && r.data.supplement_id === 'sup-Mustafa' && r.data.date === today && !r.deleted), 'supplement not taken');
  c.ok(db.household.find((r) => r.tbl === 'todos' && r.row_id === 't1')?.data.done_at, 'to-do not done');
  const w = await s.page.evaluate(() => window.__widget.at(-1));
  c.ok(w?.money && /15\.50/.test(w.money.today) && w.money.usual.some((u) => /Coffee/.test(u.label)), `money widget: ${JSON.stringify(w?.money)}`);
  c.ok(w?.supp && w.supp.taken >= 1 && w?.todo && !w.todo.next?.title?.includes('Buy milk'), `supp/todo widget: ${JSON.stringify([w?.supp, w?.todo])}`);
  c.ok(w && 'event' in w && w.sleep && /h \d\dm/.test(w.sleep.total), `event/sleep widget: ${JSON.stringify([w?.event, w?.sleep])}`);
  c.ok(w?.bill && /Internet/.test(w.bill.title) && w?.workout && typeof w.workout.week === 'number', `bill/workout widget: ${JSON.stringify([w?.bill, w?.workout])}`);
  await s.page.waitForTimeout(100);
  const wk = await s.page.evaluate(() => window.__widget.filter((x) => x.week?.me).at(-1)?.week);
  c.ok(wk && wk.me && wk.partner && wk.initial === 'B' && /%|—/.test(wk.me.habits), `week widget: ${JSON.stringify(wk)}`);
  c.ok(w && w.ml === before + 500 && w.mood === 4 && w.tasbih === tasbih0 + 3, `widget not refreshed: ${JSON.stringify(w)}`);
  c.ok(w && w.nextHabit?.id !== 'h2', `next habit is still the ticked one: ${JSON.stringify(w?.nextHabit)}`);
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();

  // The app is open, looking at Bana's day: a tap brings it back to Mustafa's own and is done there.
  s = await open(browser, MUSTAFA, db, '/us', {}, { fn: fake.fn, arg: [] });
  await s.page.getByRole('button', { name: /See Bana’s day/ }).click();
  await s.page.waitForTimeout(2500);
  const banaWater = water(B);
  const mine = water(A);
  await s.page.evaluate((d) => {
    window.__queue.push({ what: 'water', arg: '', day: d });
    window.dispatchEvent(new Event('btquick'));
  }, day);
  await s.page.waitForTimeout(4000);
  c.ok(water(A) === mine + 250, `open app: water should be ${mine + 250}, is ${water(A)}`);
  c.ok(water(B) === banaWater, 'Bana’s water changed');
  c.ok(/Back to me/.test(await s.page.locator('body').innerText()) === false, 'still viewing Bana after a widget tap');
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();

  // The money widget's ＋ opens "Add expense".
  s = await open(browser, MUSTAFA, db, '/quick/money', {}, { fn: fake.fn, arg: [] });
  await s.page.waitForTimeout(1500);
  c.ok(new URL(s.page.url()).pathname === '/life/money' && /Add expense/.test(await s.page.locator('body').innerText()), `＋ didn’t open Add expense: ${s.page.url()}`);
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();
});

test('list widgets tick, add and pay without the app', async (browser, c) => {
  const db = richSeed();
  const today = new Date().toISOString().slice(0, 10);
  const day = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const islam = () => db.household.find((r) => r.tbl === 'islam_days' && r.data.by === A && r.data.date === today)?.data;
  const tasbih0 = islam()?.tasbih ?? 0;
  const bill0 = db.household.find((r) => r.tbl === 'bills' && r.row_id === 'b1').data.next_due;
  const taps = [
    { what: 'habit-toggle', arg: 'h2', day },
    { what: 'todo-toggle', arg: 't1', day },
    { what: 'supp-toggle', arg: 'sup-Mustafa', day },
    { what: 'addtodo', arg: 'Call the bank', day },
    { what: 'paybill', arg: 'b1', day },
    { what: 'azkar-done', arg: 'morning', day },
    { what: 'tasbih', arg: '1', day },
    { what: 'addreminder', arg: JSON.stringify({ title: 'Take out bins', time: '21:30', daily: false, date: today }), day },
    { what: 'nudge', arg: 'Drink water 💧', day },
    { what: 'wird', arg: 'istighfar', day },
    { what: 'wird', arg: 'istighfar', day },
    { what: 'wird', arg: 'istighfar', day },
    { what: 'wird', arg: 'salawat', day },
  ];
  const s = await open(browser, MUSTAFA, db, '/?bg=1', {}, { fn: fake.fn, arg: taps });
  await s.page.waitForTimeout(7000);
  c.ok((await s.page.evaluate(() => window.__done)) >= 1, 'the unseen run never said it was done');
  c.ok(db.household.some((r) => r.tbl === 'habit_logs' && r.data.habit_id === 'h2' && r.data.date === today && r.data.by === A && !r.deleted), 'habit not toggled on');
  c.ok(db.household.find((r) => r.tbl === 'todos' && r.row_id === 't1')?.data.done_at, 'to-do not toggled done');
  c.ok(db.records.some((r) => r.user_id === A && r.tbl === 'supplement_logs' && r.data.supplement_id === 'sup-Mustafa' && r.data.date === today && !r.deleted), 'supplement not toggled on');
  c.ok(db.household.some((r) => r.tbl === 'todos' && r.data.title === 'Call the bank' && r.data.date === today && !r.deleted), 'typed to-do not added');
  c.ok(db.household.find((r) => r.tbl === 'bills' && r.row_id === 'b1').data.next_due > bill0, 'bill not paid');
  c.ok(islam()?.counts?.['wird.istighfar'] === 3 && islam()?.counts?.['wird.salawat'] === 1, `istighfar/salawat counts: ${JSON.stringify(islam()?.counts)}`);
  c.ok(islam()?.azkar?.morning === true && islam()?.tasbih === tasbih0 + 1, `azkar/tasbih: ${JSON.stringify(islam())}`);
  c.ok(db.writes.some((w) => w.table.startsWith('reminders') && /Take out bins/.test(w.body || '') && /21:30/.test(w.body || '')), 'reminder not saved');
  const w = await s.page.evaluate(() => window.__widget.at(-1));
  c.ok(w?.habitList?.some((h) => h.id === 'h2' && h.done), `habit list: ${JSON.stringify(w?.habitList)}`);
  c.ok(Array.isArray(w?.todoList) && w.todoList.some((x) => /Call the bank/.test(x.title)), `todo list: ${JSON.stringify(w?.todoList)}`);
  c.ok(w?.suppList?.some((x) => x.id === 'sup-Mustafa' && x.taken), `supp list: ${JSON.stringify(w?.suppList)}`);
  c.ok(Array.isArray(w?.categories) && w.categories.length > 3 && w.currency, `categories: ${JSON.stringify([w?.categories, w?.currency])}`);
  c.ok(Array.isArray(w?.eventList) && !w.eventList.some((e) => /Tomorrow/.test(e.when)) && Array.isArray(w?.reminders) && !w.todoList.some((x) => x.overdue), `today only: ${JSON.stringify([w?.eventList, w?.reminders])}`);
  c.ok(Array.isArray(w?.myReminders) && w.myRemindersPinned === false, `my reminders: ${JSON.stringify(w?.myReminders)}`);
  c.ok(w?.wird?.istighfar === 3 && w.wird.salawat === 1 && w.wird.istighfarDone === false, `wird widget: ${JSON.stringify(w?.wird)}`);
  c.ok(Array.isArray(w?.nudges) && w.nudges.length > 0, `nudges: ${JSON.stringify(w?.nudges)}`);
  c.ok(!s.errors.length, s.errors.join(' ; '));
  await s.ctx.close();
});
