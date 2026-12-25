// Bahce (chain): genel seri yilbasinda sifirlanmaz, Bugun ekranindaki seriyle ayni kurali kullanir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeProgressUseCases } from '../src/application/progress/progressUseCases.js';
import { Habit } from '../src/domain/Habit.js';
import { addDays, todayIn, weekday } from '../src/domain/dates.js';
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

// Aliskanlik cizgisi: gunun hedefe gore dolulugu; plan disi gunler bos (null), basari 100, mini yarim
test('gelisim: aliskanlik cizgisi kismi ilerlemeyi gosterir, plan disi gunleri bos birakir', async () => {
  const habits = makeHabits();
  const t = todayIn(TZ);
  const su = await habits.create('u', Habit.validate({ name: 'Su', icon: 'book', color: 'blue', measure: 'count', target: 8 }));
  const skip = weekday(addDays(t, -2));
  const yuru = await habits.create('u', Habit.validate({ name: 'Yuru', icon: 'book', color: 'blue', frequency: 'days', freqDays: [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== skip) }));
  for (const h of habits.habits) h.createdDay = addDays(t, -6);
  await habits.upsertLog('u', su, addDays(t, -6), { value: 8, status: 'done' });
  await habits.upsertLog('u', su, addDays(t, -5), { value: 6, status: null });
  await habits.upsertLog('u', su, addDays(t, -4), { value: 1, status: 'mini' });
  await habits.upsertLog('u', su, t, { value: 2, status: null });
  const progress = makeProgressUseCases({ habits, cravings: { listSince: async () => [] }, focus: { minutesByDay: async () => [] }, timezone: TZ });
  const r = await progress.progress('u', 'month'); // ay ve yilda cizgi son 7 gun
  const spark = (id) => r.habits.find((h) => h.id === id).spark;
  assert.deepEqual(spark(su), [100, 75, 50, 0, 0, 0, 25]);
  assert.deepEqual(spark(yuru), [0, 0, 0, 0, null, 0, 0]);
});

// Haftalik gorunumde cizgi bu haftanin pazartesisinden pazarina; gelmemis gunler bos
test('gelisim: haftalik cizgi pazartesiden baslar, gecen haftayi ve gelecek gunleri gostermez', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-23T12:00:00Z') }); // carsamba
  const habits = makeHabits();
  const id = await habits.create('u', Habit.validate({ name: 'Oku', icon: 'book', color: 'blue' }));
  habits.habits[0].createdDay = '2026-12-01';
  for (const d of ['2026-12-18', '2026-12-20', '2026-12-21', '2026-12-23']) await habits.upsertLog('u', id, d, { value: 1, status: 'done' });
  const progress = makeProgressUseCases({ habits, cravings: { listSince: async () => [] }, focus: { minutesByDay: async () => [] }, timezone: TZ });
  const r = await progress.progress('u', 'week');
  t.mock.timers.reset();
  assert.deepEqual(r.habits[0].spark, [100, 0, 100, null, null, null, null]);
});

// Ay ve yilda donem icinde arsivlenen aliskanliklar ayri listelenir; orani arsivlendigi gune kadar hesaplanir
test('gelisim: donemde birakilan aliskanliklar ay ve yilda listelenir, oran arsiv gunune kadar', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-23T12:00:00Z') });
  const habits = makeHabits();
  const make = async (name, archivedAt) => {
    const id = await habits.create('u', Habit.validate({ name, icon: 'book', color: 'blue' }));
    const h = habits.habits.find((x) => x.id === id);
    h.createdDay = '2026-11-01';
    h.archivedAt = archivedAt ? new Date(archivedAt) : null;
    return id;
  };
  await make('Oku', null);
  const kosu = await make('Kos', '2026-12-11T10:00:00Z'); // 1-10 Aralik sayilir (10 gun)
  const yoga = await make('Yoga', '2026-11-20T10:00:00Z'); // gecen ay birakildi
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-15']) await habits.upsertLog('u', kosu, d, { value: 1, status: 'done' });
  const progress = makeProgressUseCases({ habits, cravings: { listSince: async () => [] }, focus: { minutesByDay: async () => [] }, timezone: TZ });
  const month = await progress.progress('u', 'month');
  const year = await progress.progress('u', 'year');
  const week = await progress.progress('u', 'week');
  t.mock.timers.reset();
  assert.deepEqual(month.habits.map((h) => h.name), ['Oku']);
  assert.deepEqual(month.archivedHabits.map((h) => [h.id, h.rate, h.archivedDay]), [[kosu, 50, '2026-12-11']]);
  assert.deepEqual(year.archivedHabits.map((h) => h.id).sort(), [kosu, yoga].sort());
  assert.deepEqual(week.archivedHabits, []);
});

// Arsiv gunu "bugun" gibi: o gun yapildiysa sayilir, yapilmadiysa hesaba girmez. Gun, kullanicinin saat diliminde.
test('gelisim: arsiv gunundeki tamamlama orana ve gunluk skora girer', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-23T12:00:00Z') });
  const habits = makeHabits();
  const make = async (name, archivedAt) => {
    const id = await habits.create('u', Habit.validate({ name, icon: 'book', color: 'blue' }));
    const h = habits.habits.find((x) => x.id === id);
    h.createdDay = '2026-12-20';
    h.archivedAt = new Date(archivedAt);
    return id;
  };
  const yapildi = await make('Uyu', '2026-12-23T10:00:00Z');
  const yapilmadi = await make('Kos', '2026-12-22T22:30:00Z'); // Istanbul'da 23 Aralik 01.30
  for (const d of ['2026-12-20', '2026-12-23']) await habits.upsertLog('u', yapildi, d, { value: 1, status: 'done' });
  await habits.upsertLog('u', yapilmadi, '2026-12-20', { value: 1, status: 'done' });
  const progress = makeProgressUseCases({ habits, cravings: { listSince: async () => [] }, focus: { minutesByDay: async () => [] }, timezone: TZ });
  const r = await progress.progress('u', 'month');
  t.mock.timers.reset();
  const row = (id) => r.archivedHabits.find((h) => h.id === id);
  assert.deepEqual([row(yapildi).rate, row(yapildi).archivedDay], [50, '2026-12-23']); // 20 ve 23 yapildi / 20-23
  assert.deepEqual([row(yapilmadi).rate, row(yapilmadi).archivedDay], [33, '2026-12-23']); // 20 yapildi / 20-22
  const bar = (d) => r.bars.find((b) => b.date === d)?.value;
  assert.equal(bar('2026-12-23'), 100); // arsiv gunu: yalnizca yapilan sayilir
});

// Hafta sonu ozeti: biten haftanin orani ve en fazla 3 oneri (once iyi giden, sonra zorlanilan)
test('gelisim: haftalik ozet biten haftayi ozetler ve oneri verir', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-16T12:00:00Z') }); // carsamba
  const habits = makeHabits();
  const add = async (name, extra = {}) => {
    const id = await habits.create('u', Habit.validate({ name, icon: 'book', color: 'blue', ...extra }));
    habits.habits.find((x) => x.id === id).createdDay = '2026-11-01';
    return id;
  };
  const oku = await add('Oku');
  const yuru = await add('Yuru');
  const prevWeek = Array.from({ length: 7 }, (_, i) => addDays('2026-12-07', i)); // 7-13 Aralik
  for (const d of prevWeek) await habits.upsertLog('u', oku, d, { value: 1, status: 'done' });
  await habits.upsertLog('u', yuru, '2026-12-08', { value: 1, status: 'done' });
  const none = { listSince: async () => [], minutesByDay: async () => [] };
  const progress = makeProgressUseCases({ habits, cravings: none, focus: none, timezone: TZ });

  const r = await progress.progress('u', 'week');
  const m = await progress.progress('u', 'month');
  t.mock.timers.reset();

  const s = r.summary;
  assert.equal(s.key, '2026-12-07');
  assert.equal(s.from, '2026-12-07');
  assert.equal(s.to, '2026-12-13');
  assert.equal(s.average, Math.round(((7 + 1) / 14) * 100));
  assert.ok(s.tips.length >= 2 && s.tips.length <= 3);
  assert.equal(s.tips[0].kind, 'good');
  assert.match(s.tips[0].text, /Oku/);
  const hard = s.tips.find((x) => x.habitId === yuru);
  assert.equal(hard.kind, 'tip');
  assert.equal(m.summary.key, '2026-11-01'); // ay gorunumunde gecen ayin ozeti
});

test('gelisim: biten haftada hic veri yoksa ozet gelmez', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-16T12:00:00Z') });
  const none = { listSince: async () => [], minutesByDay: async () => [] };
  const r = await makeProgressUseCases({ habits: makeHabits(), cravings: none, focus: none, timezone: TZ }).progress('u', 'week');
  t.mock.timers.reset();
  assert.equal(r.summary, null);
});

// Ay ve yil ozeti: biten ay / yil, en iyi gun / ay ve zorlanilan aliskanlik onerisi
test('gelisim: aylik ve yillik ozet biten donemi ozetler', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-10T12:00:00Z') });
  const habits = makeHabits();
  const add = async (name) => {
    const id = await habits.create('u', Habit.validate({ name, icon: 'book', color: 'blue' }));
    habits.habits.find((x) => x.id === id).createdDay = '2026-01-01';
    return id;
  };
  const oku = await add('Oku');
  const yuru = await add('Yuru');
  for (let d = '2026-01-01'; d <= '2026-12-31'; d = addDays(d, 1)) {
    await habits.upsertLog('u', oku, d, { value: 1, status: 'done' });
    if (d.slice(5, 7) === '03' || weekday(d) === 1) await habits.upsertLog('u', yuru, d, { value: 1, status: 'done' }); // mart ve sali gunleri
  }
  const none = { listSince: async () => [], minutesByDay: async () => [] };
  const progress = makeProgressUseCases({ habits, cravings: none, focus: none, timezone: TZ });
  const m = await progress.progress('u', 'month');
  const y = await progress.progress('u', 'year');
  t.mock.timers.reset();

  assert.deepEqual([m.summary.key, m.summary.from, m.summary.to], ['2026-12-01', '2026-12-01', '2026-12-31']);
  assert.match(m.summary.tips[0].text, /Oku.*geçen ay/);
  assert.ok(m.summary.tips.some((x) => /Salı/.test(x.text))); // en iyi gun
  assert.equal(m.summary.tips.at(-1).habitId, yuru);

  assert.deepEqual([y.summary.key, y.summary.from, y.summary.to], ['2026-01-01', '2026-01-01', '2026-12-31']);
  assert.match(y.summary.tips[0].text, /Oku.*geçen yıl/);
  assert.ok(y.summary.tips.some((x) => /Mart/.test(x.text))); // en iyi ay
  assert.ok(y.summary.tips.length <= 3);
});
