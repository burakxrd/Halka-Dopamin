// Planli aliskanligin olmadigi gun (or. hafta sonu) genel seriyi bozmaz; seriye gun de eklemez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHabitUseCases } from '../src/application/habits/habitUseCases.js';
import { makeProfileUseCases } from '../src/application/profile/profileUseCases.js';
import { makeProgressUseCases } from '../src/application/progress/progressUseCases.js';
import { Habit } from '../src/domain/Habit.js';
import { addDays, weekday } from '../src/domain/dates.js';
import { TZ, makeHabits, makePrefs } from './fakes.js';

const WEEKDAYS = { frequency: 'days', freqDays: [0, 1, 2, 3, 4] };

// 2026-12-14 pazartesi. now: o gunun ogleni
const setup = (t, day) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${day}T12:00:00Z`) });
  const habits = makeHabits();
  const none = { listAll: async () => [], listSince: async () => [], minutesByDay: async () => [] };
  const add = async (input, createdDay) => {
    const id = await habits.create('u', Habit.validate({ name: 'Oku', ...input }));
    const h = habits.habits.find((x) => x.id === id);
    h.createdDay = createdDay;
    return h;
  };
  const done = async (h, ...days) => {
    for (const d of days) await habits.upsertLog('u', h.id, d, { value: 1, status: 'done' });
  };
  return {
    add,
    done,
    uc: makeHabitUseCases({ habits, prefs: makePrefs(), timezone: TZ }),
    progress: makeProgressUseCases({ habits, cravings: none, focus: none, timezone: TZ }),
    profile: makeProfileUseCases({ habits, users: { findById: async () => null }, cravings: none, focus: none, timezone: TZ }),
  };
};

test('hafta ici aliskanlik: hafta sonu seriyi bozmaz, butun ekranlar ayni sayiyi gosterir', async (t) => {
  const s = setup(t, '2026-12-14');
  const h = await s.add(WEEKDAYS, '2026-12-07');
  await s.done(h, '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11');
  assert.equal((await s.uc.today('u')).streak, 5); // pazartesi henuz yapilmadi
  await s.done(h, '2026-12-14');
  assert.equal((await s.uc.today('u')).streak, 6);
  const status = await s.uc.streakStatus('u');
  assert.deepEqual([status.current, status.broken], [6, false]);
  const chain = await s.progress.chain('u');
  assert.deepEqual([chain.streak, chain.longest], [6, 6]);
  const off = chain.days.filter((d) => d.off).map((d) => d.day);
  assert.deepEqual(off, ['2026-12-12', '2026-12-13']);
  assert.equal((await s.progress.progress('u', 'year')).chain.streak, 6);
  assert.equal((await s.profile.summary('u')).longestStreak, 6);
});

test('planli gun kacarsa seri yine bozulur; hafta sonundan onceki seri dogru okunur', async (t) => {
  const s = setup(t, '2026-12-15'); // sali, pazartesi kacti
  const h = await s.add(WEEKDAYS, '2026-12-07');
  await s.done(h, '2026-12-10', '2026-12-11');
  assert.equal((await s.uc.today('u')).streak, 0);
  const status = await s.uc.streakStatus('u');
  assert.deepEqual([status.broken, status.previous], [true, 2]);
});

test('iki gun ust uste kacan seri "dun kirildi" sayilmaz', async (t) => {
  const s = setup(t, '2026-12-17');
  const h = await s.add({}, '2026-12-01');
  await s.done(h, '2026-12-14'); // 15 ve 16 kacti
  assert.equal((await s.uc.streakStatus('u')).broken, false);
});

test('hafta sonu planli baska aliskanlik varsa bos gun seriyi bozar', async (t) => {
  const s = setup(t, '2026-12-14');
  const h = await s.add(WEEKDAYS, '2026-12-07');
  await s.add({ name: 'Su' }, '2026-12-07');
  await s.done(h, '2026-12-10', '2026-12-11');
  assert.equal((await s.uc.today('u')).streak, 0);
});

test('haftalik kota dolunca haftanin kalani seriyi bozmaz', async (t) => {
  const s = setup(t, '2026-12-14');
  const h = await s.add({ frequency: 'weekly', freqCount: 3 }, '2026-12-07');
  await s.done(h, '2026-12-07', '2026-12-08', '2026-12-09');
  assert.equal((await s.uc.today('u')).streak, 3);
});

test('arsivlenen aliskanligin gecmisi sayilir; hic aliskanlik yokken seri donup kalmaz', async (t) => {
  const s = setup(t, '2026-12-14');
  const old = await s.add(WEEKDAYS, '2026-12-01');
  await s.done(old, '2026-12-10', '2026-12-11');
  old.archivedAt = new Date('2026-12-14T08:00:00Z'); // bugun yenisiyle degisti
  const next = await s.add({ ...WEEKDAYS, name: 'Yaz' }, '2026-12-14');
  await s.done(next, '2026-12-14');
  assert.equal((await s.uc.today('u')).streak, 3);

  next.archivedAt = new Date('2026-12-11T08:00:00Z');
  old.archivedAt = new Date('2026-12-11T08:00:00Z'); // hafta sonu hic aliskanlik yok
  assert.equal((await s.uc.today('u')).streak, 1);
});

test('kisa pencereden uzun hafta ici serisi kesilmeden sayilir', async (t) => {
  const s = setup(t, '2026-12-14');
  const h = await s.add(WEEKDAYS, '2026-07-06');
  const days = [];
  for (let d = '2026-07-06'; d <= '2026-12-14'; d = addDays(d, 1)) if (weekday(d) < 5) days.push(d);
  await s.done(h, ...days);
  assert.equal((await s.uc.today('u')).streak, days.length);
  assert.equal((await s.uc.streakStatus('u')).current, days.length);
});

test('aylik kotayla kisa pencereden uzun seri kesilmeden sayilir', async (t) => {
  const s = setup(t, '2026-12-14');
  const h = await s.add({ frequency: 'monthly', freqCount: 2 }, '2026-06-01');
  const days = ['06', '07', '08', '09', '10', '11', '12'].flatMap((m) => [`2026-${m}-01`, `2026-${m}-02`]);
  await s.done(h, ...days);
  assert.equal((await s.uc.today('u')).streak, days.length);
});
