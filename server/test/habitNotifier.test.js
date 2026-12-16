// Tamamlanan aliskanlik arkadaslara bildirilir: gunde bir kez, geri alinirsa hic, izin verene
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHabitNotifier } from '../src/application/habits/habitNotifier.js';
import { makeHabitUseCases } from '../src/application/habits/habitUseCases.js';
import { addDays, todayIn } from '../src/domain/dates.js';
import { TZ, makeHabits, makePrefs } from './fakes.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DELAY = 15;

const setup = async (t, { people = [{ userId: 'b', circleId: 'g1', prefs: {} }], fail = [] } = {}) => {
  t.mock.method(console, 'error', () => {});
  const habits = makeHabits();
  const sent = [];
  const push = {
    send: async (to, n) => {
      if (fail.includes(to)) throw new Error('abonelik yok');
      sent.push({ to, ...n });
    },
  };
  const circles = { habitAudience: async () => ({ name: 'Deniz Kaya', habit: 'Kitap oku', people }) };
  const uc = makeHabitUseCases({ habits, prefs: makePrefs(), timezone: TZ, notifyDone: makeHabitNotifier({ habits, circles, push }, DELAY) });
  const { id } = await uc.create('a', { name: 'Kitap oku', icon: 'book' });
  return { uc, id, sent, today: todayIn(TZ), habits };
};

test('tamamlanan aliskanlik bildirilir; ayni gun ikinci kez bildirilmez', async (t) => {
  const { uc, id, sent } = await setup(t);
  await uc.setLog('a', id, { value: 0, status: 'done' });
  assert.equal(sent.length, 0); // geri almaya firsat: hemen gitmez
  await wait(DELAY * 3);
  assert.deepEqual(sent, [{ to: 'b', title: 'Deniz bir alışkanlığını tamamladı', body: 'Kitap oku', url: '/arkadaslar/grup/g1', tag: 'habit-a' }]);
  await uc.setLog('a', id, { value: 0, status: null });
  await uc.setLog('a', id, { value: 0, status: 'done' }); // kaldirip yeniden isaretleme
  await wait(DELAY * 3);
  assert.equal(sent.length, 1);
});

test('yanlislikla isaretlenip geri alinan ve art arda dokunulan aliskanlik', async (t) => {
  const { uc, id, sent } = await setup(t);
  await uc.setLog('a', id, { value: 0, status: 'done' });
  await uc.setLog('a', id, { value: 0, status: null });
  await wait(DELAY * 3);
  assert.equal(sent.length, 0);
  await Promise.all([1, 2, 3].map((value) => uc.setLog('a', id, { value, status: 'done' })));
  await wait(DELAY * 3);
  assert.equal(sent.length, 1);
});

test('yarim kalan sayac ve gecmis gun bildirilmez; kolay hali belirtilir', async (t) => {
  const { uc, id, sent, today, habits } = await setup(t);
  habits.habits[0].createdDay = addDays(today, -5);
  await uc.setLog('a', id, { value: 3, status: null });
  await uc.setLog('a', id, { day: addDays(today, -1), value: 0, status: 'done' });
  await wait(DELAY * 3);
  assert.equal(sent.length, 0);
  await uc.setLog('a', id, { value: 3, status: 'mini' });
  await wait(DELAY * 3);
  assert.equal(sent[0].body, 'Kitap oku · kolay hali');
});

test('bildirimi kapatana gitmez; biri hata verirse digerine gider', async (t) => {
  const people = ['b', 'c', 'd', 'e'].map((userId) => ({ userId, circleId: 'g1', prefs: {} }));
  people[0].prefs = { notifHabit: false };
  people[1].prefs = { notifCircle: false }; // eski ortak ayar
  const { uc, id, sent } = await setup(t, { people, fail: ['d'] });
  await uc.setLog('a', id, { value: 0, status: 'done' });
  await wait(DELAY * 3);
  assert.deepEqual(sent.map((x) => x.to), ['e']);
});
