// "Bugünü atla", tatil modu, aliskanlik bildirimleri ve cevrimdisi isaretleme kurallari.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHabitUseCases } from '../src/application/habits/habitUseCases.js';
import { makeProfileUseCases } from '../src/application/profile/profileUseCases.js';
import { makeProgressUseCases } from '../src/application/progress/progressUseCases.js';
import { dayScoresMany } from '../src/application/habits/dayScores.js';
import { Habit, OFF_MAX_DAYS, REMINDER_WINDOW_MAX } from '../src/domain/Habit.js';
import { addDays } from '../src/domain/dates.js';
import { TZ, makeHabits, makePrefs } from './fakes.js';

const T = '2026-12-17'; // persembe
const setup = (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${T}T12:00:00Z`) });
  const habits = makeHabits();
  const none = { listAll: async () => [], listSince: async () => [], minutesByDay: async () => [] };
  const add = async (input = {}, createdDay = '2026-12-10') => {
    const id = await habits.create('u', Habit.validate({ name: 'Oku', ...input }));
    const h = habits.habits.find((x) => x.id === id);
    h.createdDay = createdDay;
    return h;
  };
  const done = async (h, ...days) => {
    for (const d of days) await habits.upsertLog('u', h.id, d, { value: 1, status: 'done' });
  };
  return {
    habits, add, done,
    uc: makeHabitUseCases({ habits, prefs: makePrefs(), timezone: TZ }),
    progress: makeProgressUseCases({ habits, cravings: none, focus: none, timezone: TZ }),
    profile: makeProfileUseCases({ habits, users: { findById: async () => null }, cravings: none, focus: none, timezone: TZ }),
  };
};

test('atlanan gun seriyi bozmaz ve yuzdeye girmez; butun ekranlar ayni seriyi gosterir', async (t) => {
  const s = setup(t);
  const h = await s.add();
  await s.done(h, '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15');
  assert.equal((await s.uc.today('u')).streak, 0); // 16 aralik kacti
  assert.equal((await s.uc.detail('u', h.id)).monthRate, 86); // 7 gunde 6
  await s.uc.setDaysOff('u', { from: '2026-12-16', to: '2026-12-16', off: true });
  const today = await s.uc.today('u');
  assert.deepEqual([today.streak, today.habits[0].streak], [6, 6]);
  assert.deepEqual(today.off, { day: false, until: null });
  assert.equal((await s.uc.streakStatus('u')).broken, false);
  const detail = await s.uc.detail('u', h.id);
  assert.deepEqual([detail.monthRate, detail.current, detail.longest], [100, 6, 6]);
  assert.deepEqual(detail.days[15], { day: '2026-12-16', status: 'off', skipped: true });
  const chain = await s.progress.chain('u');
  assert.deepEqual([chain.streak, chain.longest], [6, 6]);
  const week = await s.progress.progress('u', 'week');
  assert.deepEqual([week.average, week.habits[0].rate], [100, 100]);
  assert.equal((await s.progress.progress('u', 'year')).chain.streak, 6);
  assert.equal((await s.profile.summary('u')).longestStreak, 6);
  assert.deepEqual((await s.uc.week('u'))[1], { day: '2026-12-16', done: 0, total: 0, off: true, editable: true });
  assert.equal((await dayScoresMany(s.habits, ['u'], T, 2)).get('u')[1].total, 0);
});

test('atlanan gunde yapilan aliskanlik sayilir; geri alinca gun yine beklenir', async (t) => {
  const s = setup(t);
  const h = await s.add();
  await s.done(h, '2026-12-15');
  await s.uc.setDaysOff('u', { from: '2026-12-16', off: true });
  await s.uc.setDaysOff('u', { from: '2026-12-16', off: true }); // tekrarlanan istek zararsiz
  await s.done(h, '2026-12-16');
  assert.equal((await s.uc.today('u')).streak, 2);
  await s.uc.setLog('u', h.id, { day: '2026-12-16', value: 0, status: null });
  assert.equal((await s.uc.today('u')).streak, 1);
  await s.uc.setDaysOff('u', { from: '2026-12-16', off: false });
  assert.equal((await s.uc.today('u')).streak, 0);
});

test('tatil: bitis gunu doner, liste yine gorunur, sinirlar', async (t) => {
  const s = setup(t);
  await s.add();
  const last = addDays(T, OFF_MAX_DAYS - 1);
  await s.uc.setDaysOff('u', { from: T, to: last, off: true });
  const today = await s.uc.today('u');
  assert.deepEqual(today.off, { day: true, until: last });
  assert.equal(today.habits.length, 1);
  await s.uc.setDaysOff('u', { from: T, to: last, off: false });
  assert.deepEqual((await s.uc.today('u')).off, { day: false, until: null });
  const bad = (body) => assert.rejects(s.uc.setDaysOff('u', body), { name: /./ });
  await bad({ from: T, to: addDays(T, OFF_MAX_DAYS), off: true });
  await bad({ from: addDays(T, 1), off: true });
  await bad({ from: addDays(T, -3), off: true });
  await bad({ from: T, to: addDays(T, -1), off: true });
  await bad({ from: T });
});

test('bildirim listesi: yapilan, atlanan, plansiz ve saatsiz olanlar yok; en fazla sinir kadar', async (t) => {
  const s = setup(t);
  const h = await s.add({ reminderTime: '21:00', measure: 'count', target: 20 });
  await s.add({ name: 'Saatsiz' });
  await s.add({ name: 'Cuma', reminderTime: '08:00', frequency: 'days', freqDays: [4] });
  let items = await s.uc.reminders('u');
  assert.deepEqual(items.slice(0, 3).map((x) => [x.name, x.day]), [['Oku', T], ['Cuma', '2026-12-18'], ['Oku', '2026-12-18']]);
  assert.equal(items[0].doneValue, 20);
  await s.done(h, T);
  await s.uc.setDaysOff('u', { from: T, to: '2026-12-18', off: true });
  items = await s.uc.reminders('u');
  assert.equal(items[0].day, '2026-12-19');
  for (let i = 0; i < 6; i++) await s.add({ name: `x${i}`, reminderTime: '10:00' });
  assert.equal((await s.uc.reminders('u')).length, REMINDER_WINDOW_MAX);
});

test('cevrimdisi kayit: 7 gune kadar yazilir, daha yeni kaydi ezmez', async (t) => {
  const s = setup(t);
  const h = await s.add({}, '2026-12-01');
  const H = 3_600_000;
  const body = (back, ageMs) => ({ day: addDays(T, -back), value: 0, status: 'done', ageMs });
  assert.equal((await s.uc.setLog('u', h.id, body(7, 7 * 24 * H))).status, 'done');
  await assert.rejects(s.uc.setLog('u', h.id, body(8, 8 * 24 * H)));
  await assert.rejects(s.uc.setLog('u', h.id, body(3)));
  await assert.rejects(s.uc.setLog('u', h.id, body(0, -1)));
  // Baska cihazdan simdi sifirlandi; bir saat onceki isaret sonradan geliyor
  await s.uc.setLog('u', h.id, { day: T, value: 0, status: null });
  assert.equal((await s.uc.setLog('u', h.id, body(0, H))).status, null);
  assert.equal((await s.uc.setLog('u', h.id, body(0, 0))).status, 'done');
});

test('Bugün cevabi sonraki gunlerin planini tasir', async (t) => {
  const s = setup(t);
  const daily = await s.add();
  const friday = await s.add({ name: 'Cuma', frequency: 'days', freqDays: [4] });
  const { later } = await s.uc.today('u');
  assert.deepEqual(later.habits.map((h) => h.id), [friday.id]);
  assert.deepEqual(later.days['2026-12-18'], [daily.id, friday.id]);
  assert.deepEqual(later.days['2026-12-19'], [daily.id]);
  assert.equal((await s.uc.today('u', '2026-12-16')).later, null);
});

test('son yedi gun: yarim kalan gun kendi oraniyla, atlanan ve henuz eklenmemis gun bos gelir', async (t) => {
  const s = setup(t);
  const a = await s.add({ name: 'Oku' }, '2026-12-11');
  const b = await s.add({ name: 'Su' }, '2026-12-13');
  await s.done(a, '2026-12-12', '2026-12-14', '2026-12-17');
  await s.done(b, '2026-12-14', '2026-12-15', '2026-12-17');
  await s.uc.setDaysOff('u', { from: '2026-12-16', off: true });
  const week = await s.uc.week('u');
  assert.deepEqual(
    week.map((d) => [d.day.slice(8), d.done, d.total]),
    [['17', 2, 2], ['16', 0, 0], ['15', 1, 2], ['14', 2, 2], ['13', 0, 2], ['12', 1, 1], ['11', 0, 1]],
  );
});
