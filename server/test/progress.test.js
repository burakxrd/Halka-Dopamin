// Bahce (chain): genel seri yilbasinda sifirlanmaz, Bugun ekranindaki seriyle ayni kurali kullanir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeProgressUseCases } from '../src/application/progress/progressUseCases.js';
import { Habit } from '../src/domain/Habit.js';
import { addDays, todayIn } from '../src/domain/dates.js';
import { TZ, makeHabits } from './fakes.js';

test('bahce: yildan uzun seri yilbasinda kesilmez', async () => {
  const habits = makeHabits();
  const t = todayIn(TZ);
  const id = await habits.create('u', Habit.validate({ name: 'Oku', icon: 'book', color: 'blue' }));
  const DAYS = 380; // her zaman bir yilbasini gecer
  for (let i = 0; i <= DAYS; i++) await habits.upsertLog('u', id, addDays(t, -i), { value: 1, status: 'done' });
  const progress = makeProgressUseCases({ habits, timezone: TZ });
  const c = await progress.chain('u');
  assert.equal(c.streak, DAYS + 1);
  assert.ok(c.rings <= 366); // halkalar yine yalnizca bu yil
});

test('gelisim: donemdeki sozler gun, metin ve tutuldu bilgisiyle listelenir', async () => {
  const habits = makeHabits();
  const t = todayIn(TZ);
  // Soz bir onceki gun yazilir, ertesi gune aittir
  await habits.upsertDayNote('u', addDays(t, -3), { intention: 'Erken kalk', intentionDone: true });
  await habits.upsertDayNote('u', addDays(t, -2), { intention: 'Telefonsuz aksam', intentionDone: false });
  await habits.upsertDayNote('u', addDays(t, -1), { intention: 'Bugun yuru', intentionDone: false }); // bugun bitmedi, sayilmaz
  const progress = makeProgressUseCases({ habits, cravings: { listSince: async () => [] }, focus: { minutesByDay: async () => [] }, timezone: TZ });
  const r = await progress.progress('u', 'month');
  const start = `${t.slice(0, 7)}-01`;
  const expected = [
    { day: addDays(t, -2), text: 'Erken kalk', done: true },
    { day: addDays(t, -1), text: 'Telefonsuz aksam', done: false },
  ].filter((x) => x.day >= start);
  assert.deepEqual(r.promises.items, expected);
  assert.equal(r.promises.total, expected.length);
  assert.equal(r.promises.kept, expected.filter((x) => x.done).length);
});

// Odak testi pazar gunu yapilir; haftalik gorunum pazardan pazara gosterir (pazartesi kaybolmaz)
test('gelisim: haftalik odak testi pazardan bir sonraki pazara kadar gorunur', async (t) => {
  const run = async (now, expectedDay, prevDay) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(now) });
    const tests = [
      { day: '2026-12-06', score: 80, medianRt: 270, lapses: 1, falseStarts: 0 },
      { day: '2026-11-29', score: 70, medianRt: 290, lapses: 2, falseStarts: 0 },
    ]; // en yeni en basta
    const progress = makeProgressUseCases({
      habits: makeHabits(),
      cravings: { listSince: async () => [] },
      focus: { minutesByDay: async () => [] },
      focusTests: { recent: async () => tests, getBaseline: async () => null },
      timezone: TZ,
    });
    const r = await progress.progress('u', 'week');
    t.mock.timers.reset();
    assert.deepEqual(r.focusTests.map((x) => x.day), expectedDay ? [expectedDay] : []);
    assert.equal(r.focusPrev?.day ?? null, prevDay);
  };
  await run('2026-12-06T12:00:00Z', '2026-12-06', '2026-11-29'); // pazar: o gunku test
  await run('2026-12-07T12:00:00Z', '2026-12-06', '2026-11-29'); // pazartesi: dunku test hala gorunur
  await run('2026-12-12T12:00:00Z', '2026-12-06', '2026-11-29'); // cumartesi
  await run('2026-12-13T12:00:00Z', null, '2026-12-06'); // yeni pazar: test henuz yapilmadi
});

test('gelisim: odak seanslari hafta, ay ve yilda gorunur; onceki donem ayri sayilir', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-16T12:00:00Z') }); // carsamba
  const rows = [
    { day: '2026-12-14', minutes: 25, sessions: 1 },
    { day: '2026-12-16', minutes: 65, sessions: 2 },
    { day: '2026-12-10', minutes: 50, sessions: 1 }, // gecen hafta, bu ay
    { day: '2026-11-20', minutes: 15, sessions: 1 }, // gecen ay, bu yil
    { day: '2025-12-31', minutes: 30, sessions: 1 }, // gecen yil
  ];
  const focus = { minutesByDay: async (_u, from, to) => rows.filter((r) => r.day >= from && r.day <= to) };
  const uc = makeProgressUseCases({ habits: makeHabits(), cravings: { listSince: async () => [] }, focus, timezone: TZ });
  const w = (await uc.progress('u', 'week')).focusSessions;
  assert.deepEqual([w.minutes, w.sessions, w.previous], [90, 3, 50]);
  assert.deepEqual(w.bars.map((b) => b.minutes), [25, 0, 65, 0, 0, 0, 0]);
  assert.equal(w.bars[3].future, true);
  const m = await uc.progress('u', 'month');
  assert.deepEqual([m.focusSessions.minutes, m.focusSessions.previous, m.mirror.focusMinutes], [140, 15, 140]);
  // Ay takvimi (isi haritasi) gunleri haftanin gunune hizalar: her cubuk kendi tarihini tasir
  assert.deepEqual([m.focusSessions.bars[0].date, m.focusSessions.bars[15].date], ['2026-12-01', '2026-12-16']);
  const y = (await uc.progress('u', 'year')).focusSessions;
  assert.deepEqual([y.minutes, y.previous, y.bars[10].minutes, y.bars[11].minutes], [155, 30, 15, 140]);
  t.mock.timers.reset();
});

// Gelisim'de toplamin altinda en son yapilan seans gorunur (donemden bagimsiz); seans yoksa null
test('gelisim: odak seanslari en son seansi da tasir', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-16T12:00:00Z') });
  const startedAt = new Date('2026-12-16T09:30:00Z');
  const base = { habits: makeHabits(), cravings: { listSince: async () => [] }, timezone: TZ };
  const withLast = makeProgressUseCases({
    ...base,
    focus: { minutesByDay: async () => [], last: async () => ({ task: 'Sunum', minutes: 25, startedAt }) },
  });
  assert.deepEqual((await withLast.progress('u', 'week')).focusSessions.last, { task: 'Sunum', minutes: 25, startedAt });
  const none = makeProgressUseCases({ ...base, focus: { minutesByDay: async () => [], last: async () => null } });
  assert.equal((await none.progress('u', 'year')).focusSessions.last, null);
  t.mock.timers.reset();
});

// Isi haritasi ay gorunumunu haftanin gunlerine hizalamak icin her gunun tarihini bilir
test('gelisim: tamamlama cubuklari kendi tarihini tasir', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-16T12:00:00Z') });
  const uc = makeProgressUseCases({ habits: makeHabits(), cravings: { listSince: async () => [] }, focus: { minutesByDay: async () => [] }, timezone: TZ });
  const m = await uc.progress('u', 'month');
  assert.equal(m.bars.length, 31);
  assert.deepEqual([m.bars[0].date, m.bars[30].date], ['2026-12-01', '2026-12-31']);
  const w = await uc.progress('u', 'week');
  assert.deepEqual([w.bars[0].date, w.bars[6].date], ['2026-12-14', '2026-12-20']);
  const y = await uc.progress('u', 'year');
  assert.deepEqual([y.bars[0].date, y.bars[11].date], ['2026-01-01', '2026-12-01']);
  t.mock.timers.reset();
});
