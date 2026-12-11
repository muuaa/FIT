const { seed, A, B } = require('./twoside.cjs');
const d = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const now = new Date().toISOString();
const rec = (user_id, tbl, row_id, data) => ({ user_id, tbl, row_id, data, deleted: false, updated_at: now });
const home = (tbl, row_id, data) => ({ tbl, row_id, data, deleted: false, updated_at: now, updated_by: A });
function richSeed() {
  const db = seed();
  const R = db.records, H = db.household;
  for (const [u, name, w] of [[A, 'Mustafa', 82], [B, 'Bana', 58]]) {
    for (let i = 0; i < 10; i++) {
      R.push(rec(u, 'sleep_logs', d(i), { date: d(i), bed: '23:30', wake: u === A ? '07:00' : '06:15', quality: 4, nap_min: 0, note: `${name} sleep ${i}` }));
      R.push(rec(u, 'bodyweight_logs', d(i), { date: d(i), weight_kg: w + i * 0.1 }));
      if (i) R.push(rec(u, 'water_days', d(i), { date: d(i), ml: 2000 + i * 100 }));
      if (i) R.push(rec(u, 'checkins', d(i), { date: d(i), mood: 3, energy: 3, stress: 2, note: `${name} mood ${i}` }));
      H.push(home('islam_days', `${d(i)}|${u}`, { date: d(i), by: u, prayers: { fajr: true, dhuhr: u === A, asr: true }, azkar: { morning: u === B }, counts: {}, pages: 0, tasbih: 0, updated_at: now }));
      H.push(home('habit_logs', `h1|${d(i + 1)}|${u}`, { habit_id: 'h1', date: d(i + 1), by: u }));
    }
    const sid = `s-${name}`;
    R.push(rec(u, 'workout_sessions', sid, { id: sid, date: d(1), day_type: 'push', started_at: now, ended_at: now, duration_seconds: 3600 }));
    R.push(rec(u, 'set_logs', `${sid}-1`, { id: `${sid}-1`, session_id: sid, exercise_id: null, exercise_name: `${name} Bench`, set_number: 1, weight_kg: 60, reps: 8, created_at: now }));
    R.push(rec(u, 'cardio_logs', `c-${name}`, { id: `c-${name}`, date: d(2), kind: 'running', duration_seconds: 1800, distance_km: 5, created_at: now }));
    R.push(rec(u, 'supplements', `sup-${name}`, { id: `sup-${name}`, name: `${name} Vitamin D`, dosage: '1', active: true, position: 0 }));
    H.push(home('journal', `${d(1)}|${u}`, { date: d(1), by: u, gratitude: [`${name} g1`], text: `${name} journal yesterday`, updated_at: now }));
    H.push(home('reviews', `${d(3)}|${u}`, { week: d(3), date: d(3), by: u, wins: `${name} wins`, updated_at: now }));
    H.push(home('quran', `112|${u}`, { id: `q-${name}`, by: u, surah: 112, ayahs: 4, status: 'memorized', updated_at: now }));
  }
  // Bana: cycle data
  for (let i = 0; i < 5; i++) R.push(rec(B, 'period_days', d(30 + i), { date: d(30 + i), flow: 2, source: 'manual' }));
  for (let i = 0; i < 3; i++) R.push(rec(B, 'period_days', d(i), { date: d(i), flow: 2, source: 'manual' }));
  R.push(rec(B, 'cycle_days', d(0), { date: d(0), symptoms: ['cramps'], moods: ['tired'] }));
  // Joint stuff
  H.push(home('todos', 't1', { id: 't1', title: 'Buy milk', date: d(0), repeat: 'none', done_at: null, note: '', created_at: now, who: B }));
  H.push(home('events', 'e1', { id: 'e1', title: 'Dinner out', emoji: '🍽️', date: d(0), time: '20:00', who: 'both', note: '', created_at: now }));
  H.push(home('expenses', 'x1', { id: 'x1', date: d(0), amount: 12, category: 'food', note: 'Lunch', by: B, created_at: now }));
  H.push(home('expenses', 'x2', { id: 'x2', date: d(1), amount: 30, category: 'home', note: 'Lamp', by: A, created_at: now }));
  H.push(home('goals', 'g1', { id: 'g1', title: 'Save 1000', emoji: '💰', target: 1000, progress: 200, unit: 'JOD', due: null, done_at: null, created_at: now, owner: B }));
  H.push(home('bills', 'b1', { id: 'b1', name: 'Internet', emoji: '🌐', amount: 25, cycle: 'monthly', next_due: d(-3), category: 'home', log_expense: true, created_at: now }));
  H.push(home('wishes', 'w1', { id: 'w1', title: 'Coffee machine', type: 'thing', for: A, status: 'idea', cost: 100, link: '', note: '', created_by: B, created_at: now }));
  H.push(home('learning', 'l1', { id: 'l1', title: 'Arabic course', type: 'course', learner: B, status: 'doing', progress: 40, platform: '', link: '', note: '', started: d(10), created_at: now }));
  H.push(home('habits', 'h2', { id: 'h2', name: 'Read', emoji: '📚', days: [], position: 1, archived: false, created_at: '2025-01-01T00:00:00Z' }));
  return db;
}
module.exports = { richSeed, A, B };
