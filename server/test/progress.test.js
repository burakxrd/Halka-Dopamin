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
  const progress = makeProgressUseCases({ habits, cravings: { listSince: async () => [] }, focus: { minutesSince: async () => 0 }, timezone: TZ });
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
