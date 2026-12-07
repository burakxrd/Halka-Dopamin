import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Activity } from '../src/domain/Activity.js';
import { headToHead, scoreboard } from '../src/domain/games/score.js';
import { makeActivityUseCases } from '../src/application/circle/activityUseCases.js';
import { makeGameUseCases } from '../src/application/games/gameUseCases.js';
import { makeHabitUseCases } from '../src/application/habits/habitUseCases.js';
import { HABIT_LIMIT } from '../src/domain/Habit.js';
import { DomainError } from '../src/domain/errors.js';
import { todayIn } from '../src/domain/dates.js';
import { TZ, makeHabits, makePrefs } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const bad = code('VALIDATION');

// Bellekte calisan ortak alan deposu (PgActivityRepository ile ayni sozlesme)
function makeActivities() {
  const acts = [];
  const reports = [];
  const tasks = [];
  const likes = new Set();
  let n = 0;
  return {
    acts,
    allReports: reports,
    list: async (circleId) => acts.filter((a) => a.circleId === circleId).map((a) => ({ ...a })),
    get: async (id) => {
      const a = acts.find((x) => x.id === id);
      return a ? { ...a } : null;
    },
    countActive: async (circleId) => acts.filter((a) => a.circleId === circleId && a.status === 'active').length,
    create: async (circleId, userId, d) => {
      const id = `a${++n}`;
      acts.push({ id, circleId, createdBy: userId, status: 'active', ...d });
      return id;
    },
    update: async (id, patch) => Object.assign(acts.find((a) => a.id === id), patch),
    remove: async (id) => acts.splice(acts.findIndex((a) => a.id === id), 1),
    stats: async (ids, weekFrom, today) => {
      const out = new Map();
      for (const r of reports.filter((x) => ids.includes(x.activityId))) {
        const k = `${r.activityId}|${r.userId}`;
        const s = out.get(k) ?? { activityId: r.activityId, userId: r.userId, total: 0, count: 0, week: 0, today: false };
        s.total += r.amount ?? 0;
        s.count++;
        if (r.day >= weekFrom) s.week++;
        if (r.day === today) s.today = true;
        out.set(k, s);
      }
      return [...out.values()];
    },
    tasks: async (id) => tasks.filter((t) => t.activityId === id),
    setTask: async (id, userId, t) => {
      const i = tasks.findIndex((x) => x.activityId === id && x.userId === userId);
      if (i >= 0) tasks.splice(i, 1);
      if (t.task) tasks.push({ activityId: id, userId, ...t });
    },
    reports: async (id, viewer) =>
      reports
        .filter((r) => r.activityId === id)
        .map((r) => ({ ...r, name: r.userId, likes: [...likes].filter((l) => l.startsWith(`${r.id}|`)).length, likedByMe: likes.has(`${r.id}|${viewer}`) })),
    hasReportOn: async (id, userId, day) => reports.some((r) => r.activityId === id && r.userId === userId && r.day === day),
    addReport: async (id, userId, r) => {
      const rid = `r${++n}`;
      reports.push({ id: rid, activityId: id, userId, ...r });
      return rid;
    },
    getReport: async (rid) => reports.find((r) => r.id === rid) ?? null,
    removeReport: async (rid) => reports.splice(reports.findIndex((r) => r.id === rid), 1),
    setLike: async (rid, userId, on) => (on ? likes.add(`${rid}|${userId}`) : likes.delete(`${rid}|${userId}`)),
  };
}

function workspace() {
  const groups = { a: 'c1', b: 'c1', c: 'c1', x: 'c2' };
  const people = [
    { userId: 'a', name: 'Ayşe Yılmaz' },
    { userId: 'b', name: 'Burak' },
    { userId: 'c', name: 'Can' },
  ];
  const circles = {
    membershipOf: async (u) => (groups[u] ? { circleId: groups[u] } : null),
    members: async (circleId) => (circleId === 'c1' ? people : [{ userId: 'x', name: 'Xe' }]),
  };
  const activities = makeActivities();
  return { activities, people, uc: makeActivityUseCases({ circles, activities, timezone: TZ }) };
}

test('ortak alan: aktivite kurallari', () => {
  const t = todayIn(TZ);
  assert.deepEqual(Activity.validate({ title: '  Bu ay  20 kitap ', kind: 'target', target: '20', unit: ' kitap ' }, t), {
    title: 'Bu ay 20 kitap',
    kind: 'target',
    target: 20,
    unit: 'kitap',
    endsOn: null,
  });
  assert.throws(() => Activity.validate({ title: 'ab', kind: 'free' }, t), DomainError);
  assert.throws(() => Activity.validate({ title: 'Kitap', kind: 'target', target: 0, unit: 'kitap' }, t), DomainError);
  assert.throws(() => Activity.validate({ title: 'Kitap', kind: 'target', target: 5 }, t), DomainError); // birim yok
  assert.throws(() => Activity.validate({ title: 'Kitap', kind: 'zzz' }, t), DomainError);
  assert.throws(() => Activity.validate({ title: 'Kitap', kind: 'free', endsOn: '2000-01-01' }, t), DomainError);
  assert.equal(Activity.validate({ title: 'Her gün yürüyüş', kind: 'daily', target: 9 }, t).target, null);

  assert.deepEqual(Activity.validateReport('target', { amount: '2,5', note: '' }), { amount: 2.5, note: null });
  assert.throws(() => Activity.validateReport('target', { amount: -1 }), DomainError);
  assert.deepEqual(Activity.validateReport('daily', { amount: 50 }), { amount: 1, note: null });
  assert.throws(() => Activity.validateReport('free', { note: ' ' }), DomainError);
  assert.throws(() => Activity.validateReport('free', { note: 'x'.repeat(201) }), DomainError);
});

test('ortak alan: olustur, gorev yaz, raporla, ilerleme', async () => {
  const { uc } = workspace();
  await assert.rejects(uc.list('yok'), bad); // grupta degil
  const { id } = await uc.create('a', { title: 'Bu ay 20 kitap', kind: 'target', target: 20, unit: 'kitap' });

  await uc.setTask('b', id, { task: 'Ben 5 kitap okuyacağım', amount: 5 });
  await uc.report('b', id, { amount: 2, note: 'İkisini bitirdim' });
  await uc.report('a', id, { amount: 3 });
  await uc.report('b', id, { amount: 1 });

  const d = await uc.get('a', id);
  assert.deepEqual(d.progress, { done: 6, goal: 20, percent: 30 });
  assert.equal(d.tasks.find((t) => t.id === 'b').task, 'Ben 5 kitap okuyacağım');
  assert.equal(d.tasks.find((t) => t.id === 'b').total, 3);
  assert.equal(d.tasks.find((t) => t.id === 'a').name, 'Ayşe');
  assert.equal(d.reports.length, 3);
  assert.equal(d.canManage, true);
  assert.equal((await uc.get('b', id)).canManage, false);

  const { activities } = await uc.list('c');
  assert.equal(activities.length, 1);
  assert.deepEqual(
    activities[0].people.map((p) => [p.id, p.total]),
    [
      ['a', 3],
      ['b', 3],
      ['c', 0], // kendisi hic raporlamasa da listede gorunur
    ],
  );
});

test('ortak alan: baska grup goremez, yalnizca acan yonetir, kendi raporunu siler', async () => {
  const { uc, activities } = workspace();
  const { id } = await uc.create('a', { title: 'Taşınma hazırlığı', kind: 'free' });
  await assert.rejects(uc.get('x', id), bad);
  await assert.rejects(uc.report('x', id, { note: 'Kutuları topladım' }), bad);
  await assert.rejects(uc.remove('x', id), bad);

  const { id: rid } = await uc.report('b', id, { note: 'Kutuları topladım' });
  await assert.rejects(uc.removeReport('c', id, rid), bad); // baskasinin raporu
  await assert.rejects(uc.like('b', id, rid), bad); // kendi raporu
  await uc.like('c', id, rid);
  assert.deepEqual(
    (await uc.get('a', id)).reports.map((r) => [r.likes, r.likedByMe]),
    [[1, false]],
  );
  await uc.removeReport('b', id, rid);
  assert.equal(activities.allReports.length, 0);

  await assert.rejects(uc.update('b', id, { status: 'done' }), bad);
  await uc.update('a', id, { status: 'done' });
  await assert.rejects(uc.report('b', id, { note: 'Geç kaldım' }), bad); // biten aktiviteye rapor olmaz
  await assert.rejects(uc.remove('b', id), bad);
  await uc.remove('a', id);
  assert.equal(activities.acts.length, 0);
});

test('ortak alan: gunluk aktivitede gunde bir rapor, acik aktivite siniri', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: '22:00’den sonra telefon yok', kind: 'daily' });
  await uc.report('b', id);
  await assert.rejects(uc.report('b', id), bad);
  const s = (await uc.list('b')).activities[0];
  assert.equal(s.reportedToday, true);
  assert.deepEqual(s.progress, { done: 1, goal: 21, percent: 5 });

  for (let i = 1; i < 10; i++) await uc.create('b', { title: `Aktivite ${i}`, kind: 'free' });
  await assert.rejects(uc.create('c', { title: 'Bir tane daha', kind: 'free' }), bad);
});

test('aliskanlik siniri: aktif aliskanlik sayisi sinirli, arsivdekiler sayilmaz', async () => {
  const uc = makeHabitUseCases({ habits: makeHabits(), prefs: makePrefs(), timezone: TZ });
  const ids = [];
  for (let i = 0; i < HABIT_LIMIT; i++) ids.push((await uc.create('u', { name: `Alışkanlık ${i}` })).id);
  await assert.rejects(uc.create('u', { name: 'Fazla' }), bad);
  await uc.archive('u', ids[0]);
  const { id } = await uc.create('u', { name: 'Yer açıldı' });
  await assert.rejects(uc.restore('u', ids[0]), bad); // geri alinca sinir asilirdi
  await uc.archive('u', id);
  await uc.restore('u', ids[0]);
  await uc.archive('u', ids[1]);
  await assert.rejects(uc.createMany('u', { items: [{ name: 'Bir' }, { name: 'İki' }] }), bad);
  await uc.createMany('u', { items: [{ name: 'Bir' }] });
  assert.equal((await uc.list('u')).habits.length, HABIT_LIMIT);
});

test('oyun skoru: puan tablosu ve karsilikli skor', async () => {
  const finished = [
    { players: ['a', 'b'], winner: 'a' },
    { players: ['b', 'a'], winner: 'a' },
    { players: ['a', 'b'], winner: null },
    { players: ['b', 'c'], winner: 'c' },
    { players: ['a', 'z'], winner: 'z' }, // gruptan ayrilan
  ];
  const table = scoreboard(finished, [
    { userId: 'a', name: 'Ayşe' },
    { userId: 'b', name: 'Burak' },
    { userId: 'c', name: 'Can' },
  ]);
  assert.deepEqual(
    table.map((r) => [r.id, r.played, r.won, r.drawn, r.lost, r.points]),
    [
      ['a', 4, 2, 1, 1, 7],
      ['c', 1, 1, 0, 0, 3],
      ['b', 4, 0, 1, 3, 1],
    ],
  );
  assert.deepEqual(headToHead(finished, 'b', 'a'), { me: 0, friend: 2, draws: 1 });

  // Oyun ekraninda ayni turde karsilikli skor; skor tablosu yalnizca grup ici
  const g = { id: 'g', type: 'chess', players: ['a', 'b'], names: ['Ayşe', 'Burak'], state: { moves: [] }, turn: null, status: 'finished', winner: 'a', version: 1 };
  const games = {
    get: async () => g,
    finishedBetween: async (x, y, type) => (type === 'chess' ? finished.filter((f) => f.players.includes(x) && f.players.includes(y)) : []),
    finishedIn: async (circleId) => (circleId === 'c' ? finished : []),
  };
  const circles = {
    membershipOf: async (u) => (u === 'yok' ? null : { circleId: 'c' }),
    members: async () => [
      { userId: 'a', name: 'Ayşe Yılmaz' },
      { userId: 'b', name: 'Burak' },
    ],
  };
  const uc = makeGameUseCases({ games, circles });
  assert.deepEqual((await uc.get('b', 'g')).score, { me: 0, friend: 2, draws: 1 });
  const s = await uc.scores('a');
  assert.deepEqual(
    s.table.map((r) => [r.name, r.points, r.me]),
    [
      ['Ayşe', 7, true],
      ['Burak', 1, false],
    ],
  );
  assert.deepEqual(await uc.scores('yok'), { table: [] });
});
