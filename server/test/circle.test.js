// Arkadaslar ekrani (circle.get): uye sayisi kadar ayri sorgu atilmaz, sonuc dogru kalir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCircleUseCases } from '../src/application/circle/circleUseCases.js';
import { Habit } from '../src/domain/Habit.js';
import { todayIn } from '../src/domain/dates.js';
import { TZ, makeHabits } from './fakes.js';

const ME = 'u1';
const FRIEND = 'u2';
const LAZY = 'u3';

const setup = async () => {
  const habits = makeHabits();
  const today = todayIn(TZ);
  const a = await habits.create(ME, Habit.validate({ name: 'Oku', icon: 'book', color: 'blue' }));
  await habits.create(FRIEND, Habit.validate({ name: 'Yuru', icon: 'walk', color: 'red' }));
  await habits.create(LAZY, Habit.validate({ name: 'Su', icon: 'drop', color: 'blue' }));
  await habits.upsertLog(ME, a, today, { value: 1, status: 'done' });

  // Uye basina cagrilan eski yollar sayilir: hic cagrilmamali
  const perMember = { list: 0, successLogs: 0, notifiedOn: 0 };
  for (const k of ['list', 'successLogs']) {
    const orig = habits[k].bind(habits);
    habits[k] = (...args) => (perMember[k]++, orig(...args));
  }
  const members = [ME, FRIEND, LAZY].map((userId) => ({ userId, name: `${userId} Soyad`, avatar: null, paused: false, notifyStruggle: true }));
  const circles = {
    membershipOf: async () => ({ circleId: 'c1', paused: false, notifyStruggle: true, shareHabits: true }),
    members: async () => members,
    supportsOn: async () => [{ from: FRIEND, to: ME }],
    activityOn: async () => [],
    unseenPokes: async () => [],
    recentlyPoked: async () => [FRIEND],
  };
  const cravings = {
    notifiedOn: async () => (perMember.notifiedOn++, false),
    notifiedOnMany: async (ids) => new Set(ids.filter((id) => id === FRIEND)),
  };
  const circle = makeCircleUseCases({ circles, habits, cravings, timezone: TZ });
  return { circle, perMember };
};

test('arkadaslar: uye basina sorgu atilmaz, durumlar dogru', async () => {
  const { circle, perMember } = await setup();
  const { circle: c } = await circle.get(ME);
  assert.deepEqual(perMember, { list: 0, successLogs: 0, notifiedOn: 0 });

  const by = Object.fromEntries(c.members.map((m) => [m.id, m]));
  assert.equal(by[ME].closedToday, true);
  assert.equal(by[ME].status.kind, 'good');
  assert.equal(by[FRIEND].status.kind, 'hard'); // bugun zorlandigini haber verdi
  assert.equal(by[FRIEND].pokedByMe, true);
  assert.equal(by[LAZY].closedToday, false);
  assert.equal(by[LAZY].status.kind, 'quiet');
  assert.equal(c.closedCount, 1);
  assert.equal(c.supportReceived, 1);
});
