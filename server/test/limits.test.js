// Kullanicinin olusturabildigi kayitlarin ust siniri: N gecer, N+1 TooManyRequests (429) olur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHabitUseCases } from '../src/application/habits/habitUseCases.js';
import { makeLogCraving } from '../src/application/cravings/cravingUseCases.js';
import { makeLogFocusSession } from '../src/application/focus/focusUseCases.js';
import { CATEGORY_LIMIT, HABIT_TOTAL_LIMIT } from '../src/domain/Habit.js';
import { CRAVING_MAX_PER_DAY } from '../src/domain/Craving.js';
import { FOCUS_MAX_PER_DAY } from '../src/domain/FocusSession.js';
import { TZ, makeHabits, makePrefs } from './fakes.js';

const tooMany = (e) => e.code === 'TOO_MANY';

test('kategori: en fazla CATEGORY_LIMIT, ayni ad yeniden eklenince sayilmaz', async () => {
  const habits = makeHabits();
  const uc = makeHabitUseCases({ habits, prefs: makePrefs(), timezone: TZ });
  const existing = (await uc.categories('u')).length; // varsayilan kategoriler
  for (let i = existing; i < CATEGORY_LIMIT; i++) await uc.createCategory('u', { name: `K${i}` });
  await uc.createCategory('u', { name: `K${CATEGORY_LIMIT - 1}` }); // var olan ad: yenisi acilmaz, sorun yok
  await assert.rejects(uc.createCategory('u', { name: 'Yeni' }), tooMany);
});

test('kriz kaydi: gunde en fazla CRAVING_MAX_PER_DAY', async () => {
  let n = 0;
  const cravings = { create: async (_c, max) => (n >= max ? false : (n++, true)) };
  const log = makeLogCraving({ cravings });
  const input = { type: 'social', outcome: 'passed' };
  for (let i = 0; i < CRAVING_MAX_PER_DAY; i++) await log('u', input);
  await assert.rejects(log('u', input), tooMany);
});

test('odak: gunde en fazla FOCUS_MAX_PER_DAY seans', async () => {
  let n = 0;
  const focus = { create: async (_s, max) => (n >= max ? null : `id${++n}`) };
  const log = makeLogFocusSession({ focus });
  const s = () => ({ plannedMinutes: 15, actualMinutes: 1, startedAt: new Date(Date.now() - 60_000).toISOString() });
  for (let i = 0; i < FOCUS_MAX_PER_DAY; i++) await log('u', s());
  await assert.rejects(log('u', s()), tooMany);
});

test('aliskanlik: arsiv dahil toplam HABIT_TOTAL_LIMIT (arsivleyip yeniden acarak sinir asilmaz)', async () => {
  const habits = makeHabits();
  const uc = makeHabitUseCases({ habits, prefs: makePrefs(), timezone: TZ });
  for (let i = 0; i < HABIT_TOTAL_LIMIT; i++) {
    const { id } = await uc.create('u', { name: `A${i}` });
    await uc.archive('u', id);
  }
  await assert.rejects(uc.create('u', { name: 'Bir tane daha' }), tooMany);
});

test('toplu ekleme: biri gecersizse (kategori adi) hicbiri eklenmez', async () => {
  const habits = makeHabits();
  const uc = makeHabitUseCases({ habits, prefs: makePrefs(), timezone: TZ });
  const items = [{ name: 'Oku', categoryName: 'Zihin' }, { name: 'Yuru', categoryName: 'x'.repeat(31) }];
  await assert.rejects(uc.createMany('u', { items }), (e) => e.code === 'VALIDATION');
  assert.equal((await uc.list('u')).habits.length, 0);
  // tekrar denenebilir: once eklenen yarim kayit yok
  const { ids } = await uc.createMany('u', { items: [items[0], { name: 'Yuru', categoryName: 'Beden' }] });
  assert.equal(ids.length, 2);
});
