// The reminder server, with a stand-in database: answering the question of the day tells the other person,
// without a name or the answer, and says whether the answers are open yet.
const { checks } = require('../helpers.cjs');
const { fakeDb, reminderServer } = require('../server.cjs');

const M = { id: '11111111-1111-4111-8111-111111111111' };
const B = { id: '22222222-2222-4222-8222-222222222222' };
const DAY = '2026-12-28';
const answer = (u, date = DAY) => ({ tbl: 'answers', row_id: `${date}|${u.id}`, deleted: false, data: { date, by: u.id, q: 'A question?', text: 'Secret words' } });

(async () => {
  const c = checks('The question of the day tells the other person');
  const start = await reminderServer();
  const answered = async (from, answers, prefs = {}) => {
    globalThis.__sent = [];
    globalThis.__db = fakeDb(
      {
        push_subscriptions: [M, B].map((u) => ({ id: u.id, user_id: u.id, endpoint: u.id, kind: 'web' })),
        household_records: answers,
        records: [
          { user_id: M.id, tbl: 'profile', deleted: false, data: { name: 'Mustafa' } },
          { user_id: B.id, tbl: 'profile', deleted: false, data: { name: 'Bana', activity_prefs: prefs } },
        ],
      },
      [M, B],
    );
    const handler = start();
    const send = () => handler(new Request('http://x/', { method: 'POST', headers: { authorization: `Bearer ${from.id}` }, body: JSON.stringify({ activity: { kind: 'question', params: { date: DAY } } }) }));
    const res = await send();
    c.ok(res.ok, `failed: ${res.status}`);
    return globalThis.__sent;
  };
  const first = await answered(M, [answer(M)]);
  c.ok(first.length === 1 && /waiting for you/.test(first[0].body) && first[0].url === '/FIT/us/questions', `first answer: ${JSON.stringify(first)}`);
  const both = await answered(B, [answer(M), answer(B)]);
  c.ok(both.length === 1 && /both answered/.test(both[0].body), `second answer: ${JSON.stringify(both)}`);
  const otherDay = await answered(M, [answer(M), answer(B, '2026-12-27')]);
  c.ok(/waiting for you/.test(otherDay[0]?.body), 'an answer to another day counted');
  c.ok(!/Mustafa|Bana|Secret/.test(JSON.stringify([first, both, otherDay])), 'a name or the answer is in the notification');
  c.ok((await answered(M, [answer(M)], { question: false })).length === 0, 'sent though switched off');
  c.done();
})();
