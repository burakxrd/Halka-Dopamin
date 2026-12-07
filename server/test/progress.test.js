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
