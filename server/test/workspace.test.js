import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Activity } from '../src/domain/Activity.js';
import { headToHead, scoreboard } from '../src/domain/games/score.js';
import { makeActivityUseCases } from '../src/application/circle/activityUseCases.js';
import { ROLE_MAX, TODO_MAX, TOPIC_MAX, TODO_MAX_OPEN } from '../src/domain/Activity.js';
import { makeGameUseCases } from '../src/application/games/gameUseCases.js';
import { makeHabitUseCases } from '../src/application/habits/habitUseCases.js';
import { HABIT_LIMIT } from '../src/domain/Habit.js';
import { DomainError } from '../src/domain/errors.js';
import { diffDays, todayIn } from '../src/domain/dates.js';
import { TZ, makeClasses, makeHabits, makePrefs, makeReportFiles, makeSafety, makeStorage } from './fakes.js';
import { FILE_QUOTA_PER_USER } from '../src/domain/ReportFile.js';
import { CLASS_MAX_ACTIVE } from '../src/domain/Classroom.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const bad = code('VALIDATION');

// Bellekte calisan ortak proje deposu (PgActivityRepository ile ayni sozlesme)
function makeActivities() {
  const acts = [];
  const reports = [];
  const roles = [];
  const todos = [];
  const reminders = [];
  const departures = {}; // kisi -> { joinedAt, leftAt }
  let n = 0;
  return {
    acts,
    _reports: reports, // testler gecmis bir gun verebilsin
    _departures: departures,
    allReports: reports,
    list: async (circleIds) => acts.filter((a) => [].concat(circleIds).includes(a.circleId)).map((a) => ({ ...a })),
    get: async (id) => {
      const a = acts.find((x) => x.id === id);
      return a ? { ...a } : null;
    },
    create: async (circleId, userId, d, max = Infinity) => {
      if (acts.filter((a) => a.circleId === circleId && a.status === 'active').length >= max) return null;
      const id = `a${++n}`;
      acts.push({ id, circleId, createdBy: userId, status: 'active', ...d });
      return id;
    },
    update: async (id, patch, { maxActive = Infinity } = {}) => {
      const a = acts.find((x) => x.id === id);
      if (patch.status === 'active' && a.status !== 'active' && acts.filter((x) => x.circleId === a.circleId && x.status === 'active').length >= maxActive) return false;
      Object.assign(a, patch);
      return true;
    },
    remove: async (id) => acts.splice(acts.findIndex((a) => a.id === id), 1),
    stats: async (ids) => {
      const out = new Map();
      for (const r of reports.filter((x) => ids.includes(x.activityId))) {
        const k = `${r.activityId}|${r.userId}`;
        const s = out.get(k) ?? { activityId: r.activityId, userId: r.userId, count: 0, lastDay: r.day };
        s.count++;
        if (r.day > s.lastDay) s.lastDay = r.day;
        out.set(k, s);
      }
      return [...out.values()];
    },
    // Gercek sorgu gibi: uye + baslik basina; total butun zamanlar, count ve done gun araligi
    contributions: async (id, from, to) => {
      const out = new Map();
      for (const r of reports.filter((x) => x.activityId === id)) {
        const k = `${r.userId}|${r.topic ?? ''}`;
        const days = new Set(reports.filter((x) => x.activityId === id && x.userId === r.userId && x.day >= from && x.day <= to).map((x) => x.day)).size;
        const c = out.get(k) ?? { days, userId: r.userId, name: r.userId, ...departures[r.userId], topic: r.topic ?? null, total: 0, count: 0, done: 0 };
        c.total++;
        if (r.day >= from && r.day <= to) {
          c.count++;
          if (r.fromTodo || r.todoId) c.done++;
        }
        out.set(k, c);
      }
      return [...out.values()];
    },
    roles: async (id) => roles.filter((t) => t.activityId === id),
    setRole: async (id, userId, role) => {
      const i = roles.findIndex((x) => x.activityId === id && x.userId === userId);
      if ((roles[i]?.role ?? null) === role) return false;
      if (i >= 0) roles.splice(i, 1);
      if (role) roles.push({ activityId: id, userId, role });
      return true;
    },
    // Gercek sorgu gibi: yeniden eskiye, kisi / metin / gun araligi / sayfa (before) suzgecleri, limit
    reports: async (id, { users = null, exclude = [], q = null, topic = null, from = null, to = null, before = null, limit = 50 } = {}) =>
      reports
        .filter((r) => r.activityId === id && (!users || users.includes(r.userId)) && !exclude.includes(r.userId))
        .filter((r) => !q || [r.note, r.todoText].some((x) => x?.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr'))))
        .filter((r) => !topic || r.topic === topic)
        .filter((r) => (!from || r.day >= from) && (!to || r.day <= to) && (!before || r.createdAt < new Date(before)))
        .sort((x, y) => y.createdAt - x.createdAt)
        .slice(0, limit)
        .map((r) => ({ ...r, name: r.userId })),
    // Odev teslimi: madde listede kalir; ayni ogrenci ayni odevi bir kez teslim eder
    submit: async (id, userId, todoId, r) => {
      if (!todos.some((t) => t.id === todoId && t.activityId === id)) return { result: 'missing' };
      if (reports.some((x) => x.todoId === todoId && x.userId === userId)) return { result: 'duplicate' };
      const rid = `r${++n}`;
      reports.push({ id: rid, activityId: id, userId, todoId, ...r, createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, n)) });
      return { result: 'ok', id: rid };
    },
    submissions: async (id) => reports.filter((r) => r.activityId === id && r.todoId).map((r) => ({ todoId: r.todoId, userId: r.userId, day: r.day })),
    // Hatirlatma: ayni odev icin gunde bir kez (veritabaninda birincil anahtar)
    remindOnce: async (todoId, day) => {
      if (reminders.some((x) => x.todoId === todoId && x.day === day)) return false;
      reminders.push({ todoId, day });
      return true;
    },
    remindedOn: async (id, day) => reminders.filter((x) => x.day === day && todos.some((t) => t.id === x.todoId && t.activityId === id)).map((x) => x.todoId),
    addReport: async (id, userId, { quoted = null, topic: chosen, ...r }) => {
      let todoText = quoted?.text ?? null;
      let topic = quoted?.topic ?? null;
      if (r.todoId) {
        const i = todos.findIndex((t) => t.id === r.todoId && t.activityId === id);
        if (i < 0) return null;
        const [t] = todos.splice(i, 1);
        todoText = t.text;
        topic = t.topic ?? null;
      }
      if (chosen !== undefined) topic = chosen;
      const rid = `r${++n}`;
      reports.push({ id: rid, activityId: id, userId, ...r, fromTodo: Boolean(r.todoId), todoText, topic, quotedUserId: quoted?.userId ?? null, createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, n)) });
      return { id: rid, todoText };
    },
    topics: async (id) => [...new Set(reports.filter((r) => r.activityId === id && r.topic).map((r) => r.topic))],
    setReportTopic: async (rid, topic) => Object.assign(reports.find((r) => r.id === rid), { topic }),
    getReport: async (rid) => reports.find((r) => r.id === rid) ?? null,
    todos: async (id) => todos.filter((t) => t.activityId === id),
    addTodo: async (id, userId, text, maxOpen, dueOn = null, topic = null) => {
      if (todos.filter((t) => t.activityId === id).length >= maxOpen) return null;
      const tid = `t${++n}`;
      todos.push({ id: tid, activityId: id, userId, text, assigneeId: null, dueOn, topic });
      return tid;
    },
    getTodo: async (tid) => todos.find((t) => t.id === tid) ?? null,
    assignTodo: async (tid, from, to) => {
      const t = todos.find((x) => x.id === tid);
      if (!t || t.assigneeId !== from) return false;
      t.assigneeId = to;
      return true;
    },
    removeTodo: async (tid) => todos.splice(todos.findIndex((t) => t.id === tid), 1),
    updateTodoText: async (tid, text, topic) => Object.assign(todos.find((t) => t.id === tid) ?? {}, { text }, topic !== undefined && { topic }),
    reportPhoto: async (rid) => reports.find((r) => r.id === rid)?.photo ?? null,
    updateReport: async (rid, patch) => Object.assign(reports.find((r) => r.id === rid), patch, { editedAt: new Date('2026-01-02T10:00:00Z') }),
    removeReport: async (rid, id, maxOpen) => {
      const [r] = reports.splice(reports.findIndex((x) => x.id === rid), 1);
      if (!r.fromTodo || !r.todoText) return null;
      if (todos.filter((t) => t.activityId === id).length >= maxOpen) return 'full';
      todos.push({ id: `t${++n}`, activityId: id, userId: r.userId, text: r.todoText, assigneeId: r.userId, dueOn: null, topic: r.topic });
      return 'restored';
    },
  };
}

function workspace({ push, prefs, ...extra } = {}) {
  const groups = { a: 'c1', b: 'c1', c: 'c1', x: 'c2' };
  const people = [
    { userId: 'a', name: 'Ayşe Yılmaz' },
    { userId: 'b', name: 'Burak' },
    { userId: 'c', name: 'Can' },
  ];
  const circles = {
    // Kisi birden fazla grupta olabilir (groups[u] dizi ise); id verilmezse ilk grup
    membershipOf: async (u, id) => {
      const mine = [].concat(groups[u] ?? []);
      const circleId = id == null ? mine[0] : mine.find((c) => c === id);
      return circleId ? { circleId } : null;
    },
    members: async (circleId) => (circleId === 'c1' ? people : [{ userId: 'x', name: 'Xe' }]),
    groupsOf: async (u) => Promise.all([].concat(groups[u] ?? []).map(async (id) => ({ id, members: await circles.members(id) }))),
  };
  const activities = makeActivities();
  return { activities, people, groups, uc: makeActivityUseCases({ circles, activities, push, prefs, timezone: TZ, ...extra }) };
}

const PHOTO = 'data:image/jpeg;base64,' + 'C'.repeat(2000);
const DESC = 'Hafta sonuna kadar şehirdeki geri dönüşüm noktalarını araştırıp bir harita hazırlayacağız.';

test('ortak proje: proje kurallari', () => {
  const t = todayIn(TZ);
  assert.deepEqual(Activity.validate({ title: '  Geri  dönüşüm haritası ', description: `  ${DESC}  ` }, t), {
    title: 'Geri dönüşüm haritası',
    description: DESC,
    endsOn: null,
  });
  assert.throws(() => Activity.validate({ title: 'ab', description: DESC }, t), DomainError);
  assert.throws(() => Activity.validate({ title: 'Harita' }, t), DomainError); // tanim yok
  assert.throws(() => Activity.validate({ title: 'Harita', description: 'Kısa' }, t), DomainError); // birkac cumle degil
  assert.throws(() => Activity.validate({ title: 'Harita', description: 'x'.repeat(601) }, t), DomainError);
  assert.throws(() => Activity.validate({ title: 'Harita', description: DESC, endsOn: '2000-01-01' }, t), DomainError);
  assert.equal(Activity.validate({ title: 'Eski proje' }, t, { requireDescription: false }).description, null);

  assert.deepEqual(Activity.validateReport({ note: ' Haritanın ilk taslağını çizdim ' }), { note: 'Haritanın ilk taslağını çizdim', photo: null });
  assert.throws(() => Activity.validateReport({ note: ' ' }), DomainError);
  assert.throws(() => Activity.validateReport({ note: 'x'.repeat(301) }), DomainError);
  assert.equal(Activity.validateRole({ role: '  Tasarım   ve afiş ' }), 'Tasarım ve afiş');
  assert.equal(Activity.validateRole({ role: ' ' }), null); // bos: rolu kaldir
  assert.equal(Activity.validateRole({ role: '🎨'.repeat(ROLE_MAX) }), '🎨'.repeat(ROLE_MAX)); // emoji tek karakter
  assert.throws(() => Activity.validateRole({ role: 'x'.repeat(ROLE_MAX + 1) }), DomainError);
  // Ozet: toplam paylasim ve kimin yaptigindan bagimsiz en son paylasim gunu
  assert.deepEqual(Activity.progress([{ count: 2, lastDay: '2026-01-05' }, { count: 1, lastDay: '2026-01-03' }], '2026-01-06'), {
    updates: 3,
    lastDay: '2026-01-05',
    today: '2026-01-06',
  });
  assert.deepEqual(Activity.progress([], '2026-01-06'), { updates: 0, lastDay: null, today: '2026-01-06' });
});

test('ortak proje: olustur, rol al, paylas, ozet paylasimlardan hesaplanir', async () => {
  const { uc } = workspace();
  assert.deepEqual((await uc.list('yok')).activities, []); // grubu olmayan bos liste alir
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });

  await uc.setRole('b', id, 'b', { role: 'Araştırma' });
  const { id: tid } = await uc.addTodo('b', id, { text: 'Noktaları bul' });
  await uc.addTodo('b', id, { text: 'Haritayı çiz' });
  await uc.report('b', id, { note: 'Beş noktanın adresini buldum', todoId: tid });
  await uc.report('a', id, { note: 'Taslak hazır' }); // listeden gelmeyen paylasim orani degistirmez

  const d = await uc.get('a', id);
  assert.equal(d.description, DESC);
  assert.deepEqual(d.progress, { updates: 2, lastDay: todayIn(TZ), today: todayIn(TZ) });
  assert.equal(d.tasks.find((t) => t.id === 'b').role, 'Araştırma');
  assert.equal(d.tasks.find((t) => t.id === 'a').name, 'Ayşe');
  assert.equal(d.tasks.find((t) => t.id === 'c').role, null);
  assert.equal(d.reports.length, 2);
  assert.equal(d.canManage, true);
  assert.equal((await uc.get('b', id)).canManage, false);

  const { activities } = await uc.list('c');
  assert.deepEqual(activities[0].progress, { updates: 2, lastDay: todayIn(TZ), today: todayIn(TZ) });
});

test('ortak proje: profil fotografinin ozeti gorevlerde, sahibinin kimligi paylasimlarda gelir', async () => {
  const { uc, people } = workspace();
  people.find((p) => p.userId === 'b').avatarKey = 'k2';
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  await uc.report('b', id, { note: 'Beş noktanın adresini buldum' });

  let d = await uc.get('a', id);
  assert.equal(d.tasks.find((t) => t.id === 'b').avatarKey, 'k2');
  assert.equal(d.tasks.find((t) => t.id === 'a').avatarKey, null); // fotografi yok
  assert.equal(d.reports[0].userId, 'b');

  // Gruptan ayrilanin paylasimi kalir ama gorev listesinde yoktur: fotografi istenmez
  people.splice(people.findIndex((p) => p.userId === 'b'), 1);
  d = await uc.get('a', id);
  assert.equal(d.reports.length, 1);
  assert.equal(d.tasks.some((t) => t.id === d.reports[0].userId), false);
});

test('yapilanlar: kisi, metin ve tarihle suzulur; her kayitta zaman damgasi var', async () => {
  const { uc, activities } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla' });
  await uc.report('b', id, { note: 'Adresleri topladım' });
  await uc.report('c', id, { note: 'Haritayı çizdim' });
  await uc.report('b', id, { note: 'Renkli', todoId: tid }); // alinti metninde de aranir
  const old = activities._reports.find((r) => r.note === 'Adresleri topladım');
  old.day = '2026-01-05'; // gecmis bir gun

  const all = await uc.findReports('a', id, {});
  assert.equal(all.reports.length, 3);
  assert.equal(all.more, false);
  assert.ok(all.reports.every((r) => r.createdAt)); // saat ve tarih gosterilebilsin
  assert.deepEqual((await uc.findReports('a', id, { user: 'b' })).reports.map((r) => r.note), ['Renkli', 'Adresleri topladım']);
  assert.deepEqual((await uc.findReports('a', id, { q: '  HARİTA ' })).reports.map((r) => r.note), ['Haritayı çizdim']);
  assert.deepEqual((await uc.findReports('a', id, { q: 'afiş' })).reports.map((r) => r.quote), ['Afiş tasarla']);
  assert.deepEqual((await uc.findReports('a', id, { from: '2026-01-01', to: '2026-01-31' })).reports.map((r) => r.note), ['Adresleri topladım']);
  assert.equal((await uc.findReports('a', id, { user: 'b', q: 'harita' })).reports.length, 0);
  assert.deepEqual(await uc.findReports('a', id, { user: 'x' }), { reports: [], more: false }); // baska grubun uyesi
  assert.deepEqual(await uc.findReports('a', id, { q: '100%_' }), { reports: [], more: false });

  // Sayfa: limit dolunca more true, before ile devam edilir
  const p1 = await uc.findReports('a', id, { limit: 2 });
  assert.equal(p1.reports.length, 2);
  assert.equal(p1.more, true);
  const p2 = await uc.findReports('a', id, { limit: 2, before: p1.reports[1].createdAt });
  assert.equal(p2.reports.length, 1);
  assert.equal(p2.more, false);

  // Gecersiz suzgec reddedilir, grup disindan erisilemez
  await assert.rejects(uc.findReports('a', id, { from: '2026-02-01', to: '2026-01-01' }), bad);
  await assert.rejects(uc.findReports('a', id, { from: 'dün' }), bad);
  await assert.rejects(uc.findReports('a', id, { q: 'x'.repeat(61) }), bad);
  await assert.rejects(uc.findReports('a', id, { before: 'yok' }), bad);
  await assert.rejects(uc.findReports('x', id, {}));
});

test('grup gelisimi: uye ve baslik basina sayar; donem disini saymaz, ayrilani ve bos uyeyi gosterir', async () => {
  const { uc, activities, people } = workspace();
  const { id } = await uc.create('a', { title: 'Halka Geliştirme', description: DESC });
  await uc.create('a', { title: 'Boş proje', description: DESC });
  const t = todayIn(TZ);
  const add = (userId, topic, day = t, fromTodo = false) => activities._reports.push({ id: `x${activities._reports.length}`, activityId: id, userId, topic, day, fromTodo });
  add('a', 'Tasarım');
  add('a', 'Tasarım', t, true);
  add('a', null);
  add('b', 'Sunucu');
  add('ayrilan', 'Sunucu');
  for (let i = 0; i < 4; i++) add('b', 'Sunucu', '2020-01-01'); // butun donemlerin disinda

  const r = await uc.contributions('a', { period: 'week' });
  assert.equal(r.projectId, id); // en son paylasim yapilan proje
  assert.equal(r.projects.length, 2);
  assert.equal(r.total, 5);
  assert.deepEqual(r.topics, ['Sunucu', 'Tasarım']); // sira butun zamanlara gore
  const a = r.members[0];
  assert.deepEqual([a.id, a.me, a.count, a.done], ['a', true, 3, 1]);
  assert.deepEqual(a.topics, [{ name: 'Tasarım', count: 2 }, { name: null, count: 1 }]);
  assert.equal(r.members.find((m) => m.id === 'b').count, 1);
  assert.equal(r.members.find((m) => m.id === 'ayrilan').left, true);
  assert.equal(r.members.length, people.length + 1);
});

test('grup gelisimi: katilma tarihi, paylasim payi ve paylasim yapilan gunlerin orani', async () => {
  const { uc, activities, people } = workspace();
  const { id } = await uc.create('a', { title: 'Halka Geliştirme', description: DESC });
  const t = todayIn(TZ);
  const yearDays = diffDays(t, `${t.slice(0, 4)}-01-01`) + 1;
  const add = (userId, topic, day = t) => activities._reports.push({ id: `x${activities._reports.length}`, activityId: id, userId, topic, day });
  people[1].joinedAt = new Date(); // b bugun katildi
  for (const topic of ['Tasarım', 'Sunucu', null]) add('a', topic); // ayni gun uc baslik: tek gun
  add('b', null);
  const get = async () => Object.fromEntries((await uc.contributions('a', { period: 'year' })).members.map((m) => [m.id, m]));
  let m = await get();
  assert.deepEqual([m.a.joined, m.a.days, m.a.possibleDays, m.a.sharePct], [null, 1, yearDays, 75]);
  assert.deepEqual([m.b.joined, m.b.days, m.b.possibleDays, m.b.activePct, m.b.sharePct], [t, 1, 1, 100, 25]);
  assert.deepEqual([m.c.count, m.c.activePct, m.c.sharePct], [0, 0, 0]);
  activities.acts.find((x) => x.id === id).createdAt = new Date(); // proje bugun acildi: onceki gunler sayilmaz
  m = await get();
  assert.deepEqual([m.a.possibleDays, m.a.activePct], [1, 100]);
});

test('grup gelisimi: ayrilanin ayrilma gunu gelir, gruptakilerde ve eski ayrilanlarda bos kalir', async () => {
  const { uc, activities } = workspace();
  const { id } = await uc.create('a', { title: 'Halka Geliştirme', description: DESC });
  const t = todayIn(TZ);
  for (const userId of ['a', 'b', 'ayrilan', 'eski']) activities._reports.push({ id: `x${userId}`, activityId: id, userId, topic: null, day: t });
  const gone = { joinedAt: new Date('2026-01-05T12:00:00Z'), leftAt: new Date('2026-02-10T12:00:00Z') };
  activities._departures.ayrilan = gone;
  activities._departures.b = gone; // ayrilip yeniden katildi: simdi uye
  const m = Object.fromEntries((await uc.contributions('a')).members.map((x) => [x.id, x]));
  assert.deepEqual([m.ayrilan.left, m.ayrilan.joined, m.ayrilan.leftOn], [true, '2026-01-05', '2026-02-10']);
  assert.deepEqual([m.b.left, m.b.leftOn], [false, null]);
  assert.equal(m.a.leftOn, null);
  assert.deepEqual([m.eski.left, m.eski.leftOn], [true, null]); // kayit tutulmadan once ayrilmis
});

test('grup gelisimi: baskasinin projesi ve gecersiz donem reddedilir; projesi olmayan bos alir', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Halka Geliştirme', description: DESC });
  await assert.rejects(uc.contributions('x', { projectId: id }), code('NOT_FOUND'));
  await assert.rejects(uc.contributions('a', { period: 'gun' }), bad);
  assert.deepEqual((await uc.contributions('x')).projects, []);
});

test('grup gelisimi: gizli grupta yalnizca yonetici gorur, paylasim acilinca uyeler de', async () => {
  const { uc, classes } = classroom();
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  assert.equal((await uc.contributions('t')).projectId, id);
  assert.deepEqual((await uc.contributions('s2')).projects, []);
  await assert.rejects(uc.contributions('s2', { projectId: id }), code('NOT_FOUND'));
  classes.allClasses.find((c) => c.id === 'k1').shareReports = true;
  assert.equal((await uc.contributions('s2', { projectId: id })).projectId, id);
});

test('yapilacaklar: herkes ekler; yapilan madde listeden cikip yapilanlara gecer', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: tid } = await uc.addTodo('b', id, { text: '  Afiş   tasarla ' });
  const todo = (await uc.get('a', id)).todos[0];
  assert.deepEqual(todo, { id: tid, text: 'Afiş tasarla', topic: null, name: 'Burak', me: false, canRemove: true, canEdit: true, assignee: null }); // a projeyi yonetir
  assert.equal((await uc.get('b', id)).todos[0].me, true);
  const seenByC = (await uc.get('c', id)).todos[0]; // ne ekledi ne yonetiyor: siler ama metnini degistiremez
  assert.deepEqual([seenByC.canRemove, seenByC.canEdit], [true, false]);

  await uc.report('c', id, { note: 'Afiş tasarla', todoId: tid }); // ekleyen degil, baskasi da yapabilir
  const d = await uc.get('a', id);
  assert.deepEqual(d.todos, []);
  assert.deepEqual(d.reports.map((r) => [r.name, r.note]), [['Can', 'Afiş tasarla']]);

  // Ayni madde ikinci kez yapilamaz, ikinci paylasim olusmaz
  await assert.rejects(uc.report('b', id, { note: 'Afiş tasarla', todoId: tid }), code('NOT_FOUND'));
  assert.equal((await uc.get('a', id)).reports.length, 1);
});

test('yapilacaklar: maddeyi ekleyen ya da projeyi yoneten metnini duzenler', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: tid } = await uc.addTodo('b', id, { text: 'Afiş tasarla' });

  await uc.editTodo('b', id, tid, { text: '  Afişi   renkli tasarla ' }); // ekleyen
  assert.equal((await uc.get('a', id)).todos[0].text, 'Afişi renkli tasarla');
  await uc.editTodo('a', id, tid, { text: 'Afişi bas' }); // projeyi yoneten
  await uc.editTodo('a', id, tid, { text: 'Afişi bas' }); // ayni istek tekrar gelirse sorun yok
  assert.equal((await uc.get('b', id)).todos[0].text, 'Afişi bas');

  await assert.rejects(uc.editTodo('c', id, tid, { text: 'Başka bir şey' }), code('FORBIDDEN')); // ne ekledi ne yonetiyor
  await assert.rejects(uc.editTodo('b', id, tid, { text: 'x' }), bad);
  await assert.rejects(uc.editTodo('b', id, 'yok', { text: 'Afiş' }), code('NOT_FOUND'));
  assert.equal((await uc.get('a', id)).todos[0].text, 'Afişi bas');

  await uc.report('c', id, { note: 'Bitti', todoId: tid }); // yapilan madde artik duzenlenemez
  await assert.rejects(uc.editTodo('b', id, tid, { text: 'Afiş' }), code('NOT_FOUND'));
});

test('yapilacaklar: gecersiz paylasimda madde listede kalir', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla' });
  await assert.rejects(uc.report('a', id, { note: 'x', todoId: tid }), bad);
  await assert.rejects(uc.report('a', id, { note: 'Tamam', todoId: 5 }), bad);
  assert.equal((await uc.get('a', id)).todos.length, 1);
});

test('yapilacaklar: biten is paylasimda alinti olur, not istege baglidir', async () => {
  const { uc, sent } = withPush();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: t1 } = await uc.addTodo('a', id, { text: 'Afiş tasarla' });
  const { id: t2 } = await uc.addTodo('a', id, { text: 'Adresleri topla' });
  const { id: r1 } = await uc.report('b', id, { note: 'Sorun çözüldü', todoId: t1 });
  await uc.report('b', id, { note: '  ', todoId: t2 });
  const { id: r3 } = await uc.report('b', id, { note: 'Serbest paylaşım' });
  await flush();
  const view = async () => (await uc.get('a', id)).reports.map((r) => [r.quote, r.note]);
  assert.deepEqual(await view(), [[null, 'Serbest paylaşım'], ['Adresleri topla', null], ['Afiş tasarla', 'Sorun çözüldü']]); // yeniden eskiye
  assert.deepEqual(new Set(sent.filter((x) => x.to === 'a').map((x) => x.body)), new Set(['Geri dönüşüm haritası']));

  // Duzenlemede alinti durur, notu silinebilir; alintisiz paylasimin notu silinemez
  await uc.editReport('b', id, r1, { note: '' });
  assert.deepEqual((await view())[2], ['Afiş tasarla', null]);
  await assert.rejects(uc.editReport('b', id, r3, { note: '' }), bad);
  await assert.rejects(uc.report('b', id, { note: '' }), bad);
});

test('yapilanlar: baska bir paylasim alintilanir, asli degismez', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: other } = await uc.create('a', { title: 'Başka proje', description: DESC });
  const { id: r1 } = await uc.report('b', id, { note: 'Afiş hazır' });
  const { id: tid } = await uc.addTodo('a', id, { text: 'Adresleri topla' });
  const { id: r2 } = await uc.report('b', id, { note: 'Yapıldı', todoId: tid });
  const { id: q1 } = await uc.report('a', id, { note: 'Revize edildi', quoteId: r1 });
  await uc.report('b', id, { note: 'Revize edildi', quoteId: r2 }); // "Yapıldı" degil, isin metni
  await uc.report('c', id, { note: 'Yeniden bakıldı', quoteId: q1 }); // alintinin alintisi: yine ilk is ve sahibi
  const list = (await uc.get('b', id)).reports;
  assert.deepEqual(list.map((r) => [r.quote, r.note, r.quotedBy?.me ?? null]), [
    ['Afiş hazır', 'Yeniden bakıldı', true],
    ['Adresleri topla', 'Revize edildi', true],
    ['Afiş hazır', 'Revize edildi', true],
    ['Adresleri topla', 'Yapıldı', null],
    [null, 'Afiş hazır', null],
  ]);
  await assert.rejects(uc.report('a', id, { note: '', quoteId: r1 }), bad); // not zorunlu
  await assert.rejects(uc.editReport('a', id, q1, { note: '' }), bad);
  await assert.rejects(uc.report('a', id, { note: 'Revize edildi', quoteId: 5 }), bad);
  await assert.rejects(uc.report('a', id, { note: 'Revize edildi', quoteId: r1, todoId: 't1' }), bad);
  await assert.rejects(uc.report('a', other, { note: 'Revize edildi', quoteId: r1 }), code('NOT_FOUND')); // baska proje
  await uc.removeReport('b', id, r1);
  assert.ok((await uc.get('a', id)).reports.some((r) => r.quote === 'Afiş hazır')); // asli silinse de alinti durur
  await assert.rejects(uc.report('a', id, { note: 'Revize edildi', quoteId: r1 }), code('NOT_FOUND'));
});

test('yapilacaklar: metin ve acik madde siniri', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  await assert.rejects(uc.addTodo('a', id, { text: ' a ' }), bad);
  await assert.rejects(uc.addTodo('a', id, { text: '🎉' }), bad); // emoji tek karakter sayilir
  await assert.rejects(uc.addTodo('a', id, { text: 'x'.repeat(TODO_MAX + 1) }), bad);
  await uc.addTodo('a', id, { text: 'x'.repeat(TODO_MAX) });
  for (let i = 1; i < TODO_MAX_OPEN; i++) await uc.addTodo('b', id, { text: 'Aynı fikir' }); // tekrar serbest
  await assert.rejects(uc.addTodo('c', id, { text: 'Bir fazla' }), code('TOO_MANY'));
});

test('yapilacaklar: baska grup dokunamaz, gruptaki herkes siler, biten projeye eklenmez', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: other } = await uc.create('a', { title: 'Başka proje', description: DESC });
  const { id: t1 } = await uc.addTodo('b', id, { text: 'Afiş tasarla' });
  const { id: t2 } = await uc.addTodo('b', id, { text: 'Yer bul' });
  await assert.rejects(uc.addTodo('x', id, { text: 'Sızma' }), code('NOT_FOUND'));
  await assert.rejects(uc.removeTodo('x', id, t1), code('NOT_FOUND'));
  await assert.rejects(uc.removeTodo('b', other, t1), code('NOT_FOUND')); // madde bu projenin degil
  await assert.rejects(uc.report('b', other, { note: 'Tamam', todoId: t1 }), code('NOT_FOUND'));
  await uc.removeTodo('c', id, t1); // ne ekledi ne yonetiyor
  await assert.rejects(uc.removeTodo('b', id, t1), code('NOT_FOUND')); // ayni anda ikinci silme
  await uc.removeTodo('b', id, t2);
  assert.deepEqual((await uc.get('a', id)).todos, []);
  await uc.update('a', id, { status: 'done' });
  await assert.rejects(uc.addTodo('a', id, { text: 'Geç kaldı' }), bad);
});

const withPush = (opts) => {
  const sent = [];
  return { ...workspace({ ...opts, push: { send: async (to, payload) => sent.push({ to, ...payload }) } }), sent };
};

test('roller: herkes baskasina rol verebilir; verilen kisiye bir kez bildirilir', async () => {
  const { uc, sent } = withPush();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  await uc.setRole('b', id, 'b', { role: 'Yazılım' }); // kendine: bildirim yok
  await uc.setRole('b', id, 'c', { role: 'Tasarım' });
  await uc.setRole('b', id, 'c', { role: 'Tasarım' }); // tekrar: degismedi, bildirim yok
  await flush();
  assert.deepEqual(sent, [
    { to: 'c', title: 'Burak sana bir rol verdi', body: 'Geri dönüşüm haritası: Tasarım', url: `/arkadaslar/aktivite/${id}`, tag: `role-${id}` },
  ]);
  await uc.setRole('a', id, 'c', { role: '' }); // kaldirma sessizdir
  await flush();
  assert.equal(sent.length, 1);
  assert.equal((await uc.get('a', id)).tasks.find((t) => t.id === 'c').role, null);

  await assert.rejects(uc.setRole('a', id, 'x', { role: 'Tasarım' }), bad); // grupta degil
  await assert.rejects(uc.setRole('x', id, 'a', { role: 'Tasarım' }), code('NOT_FOUND'));
  await uc.update('a', id, { status: 'done' });
  await assert.rejects(uc.setRole('a', id, 'a', { role: 'Tasarım' }), bad);
});

test('yapilacaklar: ustlenme, atama, bosa cikarma ve bildirim', async () => {
  const { uc, sent } = withPush();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla' });
  const assignee = async (who) => (await uc.get(who, id)).todos[0].assignee;

  await uc.assignTodo('b', id, tid, { from: null, to: 'b' }); // ustlen
  assert.deepEqual(await assignee('b'), { id: 'b', name: 'Burak', me: true });
  await flush();
  assert.deepEqual(sent, []);

  await uc.assignTodo('c', id, tid, { from: 'b', to: 'a' }); // ekleyen ya da yoneten olmayan da atar
  await uc.assignTodo('c', id, tid, { from: 'a', to: 'a' }); // ayni kisi: bildirim tekrarlanmaz
  await flush();
  assert.deepEqual(sent, [
    { to: 'a', title: 'Can sana bir iş verdi', body: 'Geri dönüşüm haritası: Afiş tasarla', url: `/arkadaslar/aktivite/${id}`, tag: `todo-${tid}` },
  ]);

  await uc.assignTodo('a', id, tid, { from: 'a', to: null });
  assert.equal(await assignee('a'), null);
});

test('yapilacaklar: ayni anda ustlenmede ilk gelen alir', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla' });
  const r = await Promise.allSettled([uc.assignTodo('b', id, tid, { from: null, to: 'b' }), uc.assignTodo('c', id, tid, { from: null, to: 'c' })]);
  assert.deepEqual(r.map((x) => x.status), ['fulfilled', 'rejected']);
  assert.equal(r[1].reason.code, 'CONFLICT');
  await assert.rejects(uc.assignTodo('c', id, tid, { from: null, to: 'c' }), code('CONFLICT')); // ekrani eski kalan
  assert.equal((await uc.get('a', id)).todos[0].assignee.id, 'b');
});

test('yapilacaklar: atama yetkisi, ayrilan kisi ve kapali bildirim', async () => {
  const { uc, people, sent } = withPush({ prefs: { get: async () => ({ notifCircle: false }) } });
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: other } = await uc.create('a', { title: 'Başka proje', description: DESC });
  const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla' });
  await assert.rejects(uc.assignTodo('x', id, tid, { from: null, to: 'a' }), code('NOT_FOUND'));
  await assert.rejects(uc.assignTodo('a', id, tid, { from: null, to: 'x' }), bad);
  await assert.rejects(uc.assignTodo('a', id, tid, {}), bad); // kime verildigi belli degil
  await assert.rejects(uc.assignTodo('a', other, tid, { from: null, to: 'b' }), code('NOT_FOUND'));

  await uc.assignTodo('a', id, tid, { from: null, to: 'b' });
  await flush();
  assert.deepEqual(sent, []); // arkadas bildirimi kapali
  people.splice(people.findIndex((p) => p.userId === 'b'), 1); // gruptan ayrildi: is bosta gorunur ve alinabilir
  assert.equal((await uc.get('a', id)).todos[0].assignee, null);
  await uc.assignTodo('c', id, tid, { from: null, to: 'c' });
  await uc.update('a', id, { status: 'done' });
  await assert.rejects(uc.assignTodo('a', id, tid, { from: 'c', to: 'a' }), bad);
});

// Bildirimler beklenmeden gonderilir; testte hepsi bitsin diye bir tur beklenir
const flush = () => new Promise((r) => setImmediate(r));

test('ortak proje: paylasim, paylasan disindaki uyelere bildirilir', async () => {
  const sent = [];
  const { uc } = workspace({ push: { send: async (to, payload) => sent.push({ to, payload }) } });
  const { id } = await uc.create('b', { title: 'Geri dönüşüm haritası', description: DESC });
  await uc.report('a', id, { note: 'Taslak hazır' });
  await flush();
  assert.deepEqual(sent.map((s) => s.to), ['b', 'c']); // kendisine ve baska gruba gitmez
  assert.deepEqual(sent[0].payload, {
    title: 'Ayşe projeye ekleme yaptı',
    body: 'Geri dönüşüm haritası', // kisa kalsin: not ve alinti bildirimde yok
    url: `/arkadaslar/aktivite/${id}`,
    tag: `project-${id}`,
  });
});

test('ortak proje: arkadas bildirimini kapatana gitmez; reddedilen paylasim bildirilmez', async () => {
  const sent = [];
  const prefs = { get: async (userId) => (userId === 'b' ? { notifCircle: false } : {}) };
  const { uc } = workspace({ prefs, push: { send: async (to) => sent.push(to) } });
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  await assert.rejects(uc.report('a', id, { note: ' ' }), bad);
  await flush();
  assert.deepEqual(sent, []);

  await uc.report('a', id, { note: 'Adım' });
  await flush();
  assert.deepEqual(sent, ['c']);
});

test('bildirim izinleri ayri: projeye eklemeyi kapatan, verilen isin bildirimini yine alir', async () => {
  const { uc, sent } = withPush({ prefs: { get: async () => ({ notifProject: false }) } });
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  await uc.report('a', id, { note: 'Adım' });
  await flush();
  assert.deepEqual(sent, []);
  const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla' });
  await uc.assignTodo('a', id, tid, { from: null, to: 'b' });
  await flush();
  assert.equal(sent.length, 1);
});

test('ortak proje: bildirim hatasi paylasimi ve diger uyelerin bildirimini bozmaz', async (t) => {
  t.mock.method(console, 'error', () => {});
  const sent = [];
  const push = {
    send: async (to) => {
      if (to === 'b') throw new Error('gonderilemedi');
      sent.push(to);
    },
  };
  const { uc, activities } = workspace({ push });
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  await uc.report('a', id, { note: 'Taslak hazır' });
  await flush();
  assert.equal(activities.allReports.length, 1);
  assert.deepEqual(sent, ['c']);
});

test('ortak proje: baska grup goremez, yalnizca acan yonetir, kendi paylasimini siler', async () => {
  const { uc, activities } = workspace();
  const { id } = await uc.create('a', { title: 'Taşınma hazırlığı', description: 'Ayın sonunda taşınıyoruz; kutuları, nakliyeyi ve temizliği paylaşalım.' });
  await assert.rejects(uc.get('x', id), code('NOT_FOUND'));
  await assert.rejects(uc.report('x', id, { note: 'Kutuları topladım' }), code('NOT_FOUND'));
  await assert.rejects(uc.remove('x', id), code('NOT_FOUND'));

  const { id: rid } = await uc.report('b', id, { note: 'Kutuları topladım' });
  await assert.rejects(uc.removeReport('c', id, rid), code('NOT_FOUND')); // baskasinin paylasimi
  await uc.removeReport('b', id, rid);
  assert.equal(activities.allReports.length, 0);

  await assert.rejects(uc.update('b', id, { status: 'done' }), bad);
  await assert.rejects(uc.update('a', id, { description: 'kısa' }), bad);
  await uc.update('a', id, { title: 'Taşınma', description: 'Yeni ev için kutuları, nakliyeyi ve temizliği aramızda paylaşalım.' });
  await uc.update('a', id, { status: 'done' });
  await assert.rejects(uc.report('b', id, { note: 'Geç kaldım' }), bad); // biten projeye paylasim olmaz
  await assert.rejects(uc.remove('b', id), bad);
  await uc.remove('a', id);
  assert.equal(activities.acts.length, 0);
});

test('ortak proje: grupta en fazla 3 acik proje, eski tanimsiz proje duzenlenebilir', async () => {
  const { uc, activities } = workspace();
  for (let i = 1; i <= 3; i++) await uc.create('b', { title: `Proje ${i}`, description: DESC });
  await assert.rejects(uc.create('c', { title: 'Bir tane daha', description: DESC }), code('TOO_MANY'));
  await uc.update('b', activities.acts[0].id, { status: 'done' });
  await uc.create('c', { title: 'Yer açıldı', description: DESC });
  await assert.rejects(uc.update('b', activities.acts[0].id, { status: 'active' }), code('TOO_MANY')); // yeniden acinca sinir asilirdi

  // Ortak alandan once acilmis, tanimi olmayan proje: tanimsiz kalabilir
  activities.acts.push({ id: 'eski', circleId: 'c1', createdBy: 'a', status: 'done', title: 'Yatmadan ekranı bırakmak', description: null, endsOn: null });
  await uc.update('a', 'eski', { title: 'Yatmadan önce ekran yok' });
  assert.equal(activities.acts.find((a) => a.id === 'eski').description, null);
});

test('aliskanlik siniri: aktif aliskanlik sayisi sinirli, arsivdekiler sayilmaz', async () => {
  const uc = makeHabitUseCases({ habits: makeHabits(), prefs: makePrefs(), timezone: TZ });
  const ids = [];
  for (let i = 0; i < HABIT_LIMIT; i++) ids.push((await uc.create('u', { name: `Alışkanlık ${i}` })).id);
  const tooMany = (e) => e.code === 'TOO_MANY';
  await assert.rejects(uc.create('u', { name: 'Fazla' }), tooMany);
  await uc.archive('u', ids[0]);
  const { id } = await uc.create('u', { name: 'Yer açıldı' });
  await assert.rejects(uc.restore('u', ids[0]), tooMany); // geri alinca sinir asilirdi
  await uc.archive('u', id);
  await uc.restore('u', ids[0]);
  await uc.archive('u', ids[1]);
  await assert.rejects(uc.createMany('u', { items: [{ name: 'Bir' }, { name: 'İki' }] }), tooMany);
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
  const uc = makeGameUseCases({ games, circles, prefs: makePrefs() });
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

  // Oyunlari kapatan tablodan gizlenir, digerinin puani degismez
  circles.members = async () => [{ userId: 'a', name: 'Ayşe Yılmaz' }, { userId: 'b', name: 'Burak', gamesOn: false }];
  assert.deepEqual((await uc.scores('a')).table.map((r) => [r.name, r.points]), [['Ayşe', 7]]);
});

test('ortak proje: paylasima istege bagli fotograf', async () => {
  assert.equal(Activity.validateReport({ note: 'Fotoğraflı paylaşım', photo: PHOTO }).photo, PHOTO);
  assert.throws(() => Activity.validateReport({ note: 'Fotoğraflı', photo: 'data:image/svg+xml;base64,AAAA' }), DomainError);
  assert.throws(() => Activity.validateReport({ note: 'Fotoğraflı', photo: 'data:image/jpeg;base64,' + 'C'.repeat(600_000) }), DomainError);

  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Mahalle bahçesi', description: 'Boş arsayı birlikte bahçeye çevirelim, herkes bir köşeyi alsın.' });
  const { id: rid } = await uc.report('b', id, { note: 'Fideleri diktim', photo: PHOTO });
  await uc.report('a', id, { note: 'Toprağı hazırladım' });
  const d = await uc.get('c', id);
  assert.deepEqual(d.reports.map((r) => r.hasPhoto).sort(), [false, true]);
  assert.equal(d.reports.some((r) => 'photo' in r), false); // fotograf listeyle gelmez, ayri yuklenir
  assert.equal((await uc.photo('c', id, rid)).photo, PHOTO);
  await assert.rejects(uc.photo('x', id, rid), code('NOT_FOUND')); // grupta olmayan goremez
  await assert.rejects(uc.photo('c', id, 'yok'), code('NOT_FOUND'));
});

test('ortak proje: paylasimi yalnizca sahibi duzenler; fotograf verilmezse oldugu gibi kalir', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: other } = await uc.create('a', { title: 'Başka proje', description: DESC });
  const { id: rid } = await uc.report('b', id, { note: 'Fideleri dikdim', photo: PHOTO });
  assert.equal((await uc.get('a', id)).reports[0].editedAt, null);

  await uc.editReport('b', id, rid, { note: '  Fideleri diktim ' });
  let r = (await uc.get('a', id)).reports[0];
  assert.deepEqual([r.note, r.hasPhoto, r.editedAt], ['Fideleri diktim', true, '2026-01-02T10:00:00.000Z']);
  assert.equal((await uc.photo('a', id, rid)).photo, PHOTO);

  // Reddedilen duzenleme hicbir seyi degistirmez
  await assert.rejects(uc.editReport('b', id, rid, { note: ' ' }), bad);
  await assert.rejects(uc.editReport('b', id, rid, { note: 'Tamam', photo: 'https://ornek.com/a.jpg' }), bad);
  await assert.rejects(uc.editReport('a', id, rid, { note: 'Başkası' }), code('NOT_FOUND')); // projeyi acan bile duzenleyemez
  await assert.rejects(uc.editReport('b', other, rid, { note: 'Başka proje' }), code('NOT_FOUND'));
  await assert.rejects(uc.editReport('x', id, rid, { note: 'Sızma' }), code('NOT_FOUND'));
  assert.equal((await uc.get('a', id)).reports[0].note, 'Fideleri diktim');

  await uc.update('a', id, { status: 'done' }); // biten projede de yazim hatasi duzeltilebilir (silme gibi)
  await uc.editReport('b', id, rid, { note: 'Fideleri diktim', photo: null });
  r = (await uc.get('a', id)).reports[0];
  assert.equal(r.hasPhoto, false);
});

test('ortak proje: duzenleme bildirim gondermez', async () => {
  const sent = [];
  const { uc } = workspace({ push: { send: async (to) => sent.push(to) } });
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: rid } = await uc.report('a', id, { note: 'Taslak' });
  await flush();
  sent.length = 0;
  await uc.editReport('a', id, rid, { note: 'Taslak hazır' });
  await flush();
  assert.deepEqual(sent, []);
});

test('ortak proje: bilgilerini herkes duzenler; bitirme, yeniden acma ve silme acan kiside kalir', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const yeni = 'Bu kez yalnızca pil toplama noktalarını araştırıp haritaya ekliyoruz.';
  await uc.update('b', id, { title: 'Pil haritası', description: yeni });
  let d = await uc.get('a', id);
  assert.deepEqual([d.title, d.description], ['Pil haritası', yeni]);

  await assert.rejects(uc.update('b', id, { description: 'kısa' }), bad);
  await assert.rejects(uc.update('x', id, { title: 'Sızma' }), code('NOT_FOUND')); // baska grup
  await assert.rejects(uc.update('b', id, { title: 'Araya sızan', status: 'done' }), bad); // durumla gelirse hicbiri yazilmaz
  await assert.rejects(uc.remove('b', id), bad);
  d = await uc.get('a', id);
  assert.deepEqual([d.title, d.status], ['Pil haritası', 'active']);

  await uc.update('a', id, { status: 'done' });
  await assert.rejects(uc.update('b', id, { status: 'active' }), bad);
});

test('ortak proje: gunluk paylasim siniri yok', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  for (let i = 0; i < 25; i++) await uc.report('b', id, { note: `not ${i}` });
  assert.equal((await uc.get('a', id)).reports.length, 25);
});

// ---- Sinif: dersler ve odevler ----
// t ogretmen; s1, s2 ogrenci. s1 ayni zamanda arkadas grubunda (c1). k2 baska bir sinif.
function classroom({ push, ...extra } = {}) {
  const classes = makeClasses({ t: 'Ayşe Öğretmen', s1: 'Can Demir', s2: 'Ece', z: 'Zeki' });
  classes.allClasses.push(
    { id: 'k1', name: '9-A', code: 'SNF-AAAAAA', type: 'class', ownerId: 't', shareReports: false },
    { id: 'k2', name: '9-B', code: 'SNF-BBBBBB', type: 'class', ownerId: 'z', shareReports: false },
  );
  classes.allMembers.push(
    { circleId: 'k1', userId: 't', role: 'teacher' },
    { circleId: 'k1', userId: 's1', role: 'student' },
    { circleId: 'k1', userId: 's2', role: 'student' },
    { circleId: 'k2', userId: 'z', role: 'teacher' },
  );
  const circles = {
    membershipOf: async (u) => (u === 's1' ? { circleId: 'c1' } : null),
    members: async () => [{ userId: 's1', name: 'Can Demir' }],
    groupsOf: async (u) => (u === 's1' ? [{ id: 'c1', members: [{ userId: 's1', name: 'Can Demir' }] }] : []),
  };
  const activities = makeActivities();
  return { activities, classes, uc: makeActivityUseCases({ circles, classes, activities, push, timezone: TZ, ...extra }) };
}

test('sinif dersi: yalnizca ogretmen acar; ogrenci kendi sinifinin derslerini gorur', async () => {
  const { uc } = classroom();
  await assert.rejects(uc.create('s1', { classId: 'k1', title: 'Kesirler', description: DESC }), code('FORBIDDEN'));
  await assert.rejects(uc.create('z', { classId: 'k1', title: 'Kesirler', description: DESC }), code('NOT_FOUND')); // sinifta degil
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });

  const list = await uc.list('s1', { classId: 'k1' });
  assert.equal(list.activities.length, 1);
  assert.equal(list.activities[0].canManage, false);
  assert.equal((await uc.list('t', { classId: 'k1' })).activities[0].canManage, true);
  assert.equal((await uc.list('s1')).activities.length, 0); // arkadas grubunun projeleri ayri
  await assert.rejects(uc.list('z', { classId: 'k1' }), code('NOT_FOUND'));
  await assert.rejects(uc.get('z', id), code('NOT_FOUND')); // baska sinifin dersi "yok" sayilir
  assert.equal((await uc.get('s1', id)).isClass, true);
  assert.equal((await uc.get('s1', id)).classId, 'k1'); // ders sayfasindan sinifa donus

  // Ogrenci dersi duzenleyemez, bitiremez, silemez
  await assert.rejects(uc.update('s1', id, { title: 'Başka' }), code('FORBIDDEN'));
  await assert.rejects(uc.update('s1', id, { status: 'done' }), code('FORBIDDEN'));
  await assert.rejects(uc.remove('s1', id), code('FORBIDDEN'));
  await uc.update('t', id, { title: 'Kesirler ve ondalık' });
});

test('sinif dersi: sinifta en fazla 10 acik ders (N ve N+1)', async () => {
  const { uc } = classroom();
  for (let i = 0; i < CLASS_MAX_ACTIVE; i++) await uc.create('t', { classId: 'k1', title: `Ders ${i}`, description: DESC });
  await assert.rejects(uc.create('t', { classId: 'k1', title: 'Bir fazla', description: DESC }), code('TOO_MANY'));
});

test('odev: ogretmen teslim tarihiyle verir; ogrenci odev ekleyemez, atama yok', async () => {
  const { uc } = classroom();
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const today = todayIn(TZ);
  await assert.rejects(uc.addTodo('s1', id, { text: 'Kendi ödevim' }), code('FORBIDDEN'));
  await assert.rejects(uc.addTodo('t', id, { text: 'Sayfa 12', dueOn: '2000-01-01' }), bad);
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12', dueOn: today });
  await assert.rejects(uc.assignTodo('t', id, tid, { from: null, to: 's1' }), bad);
  await assert.rejects(uc.removeTodo('s1', id, tid), code('FORBIDDEN'));
  await assert.rejects(uc.setRole('s1', id, 's1', { role: 'Sözcü' }), code('FORBIDDEN'));
  const d = await uc.get('s1', id);
  assert.equal(d.todos[0].dueOn, today);
  assert.equal(d.todos[0].submitted, false);
});

test('odev: teslim edilen odev listede kalir; ayni odev ikinci kez teslim edilmez', async () => {
  const { uc } = classroom();
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12' });
  await uc.report('s1', id, { note: 'Bitirdim', photo: PHOTO, todoId: tid });
  await assert.rejects(uc.report('s1', id, { note: 'Yine', todoId: tid }), code('CONFLICT'));
  await assert.rejects(uc.report('s2', id, { note: 'Yok', todoId: 'yok' }), code('NOT_FOUND'));
  await assert.rejects(uc.report('t', id, { note: 'Öğretmen', todoId: tid }), code('FORBIDDEN')); // ogretmen teslim etmez

  const t = await uc.get('t', id);
  assert.equal(t.todos.length, 1);
  assert.deepEqual(t.todos[0].submittedBy, ['s1']);
  assert.equal(t.students, 2);
  assert.equal((await uc.get('s1', id)).todos[0].submitted, true);
  assert.equal((await uc.get('s2', id)).todos[0].submitted, false);
  assert.equal((await uc.get('s2', id)).todos[0].submittedBy, undefined); // kimin teslim ettigini yalnizca ogretmen gorur
});

// Odevin kendisi teslimin konusudur: not isteğe bağlı (fotograf ya da dosya yeter). Odevsiz paylasimda not
// yine zorunlu. Notsuz teslim duzenlenirken de not istenmez; bildirimde "null" yazmaz (UX-601).
test('odev: teslim notsuz yapilabilir; odevsiz paylasimda not zorunlu', async () => {
  const sent = [];
  const { uc } = classroom({ push: { send: async (to, msg) => sent.push({ to, msg }) } });
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12' });
  const { id: rid } = await uc.report('s1', id, { photo: PHOTO, todoId: tid });
  await uc.report('s2', id, { note: '', todoId: tid });
  assert.deepEqual((await uc.get('t', id)).todos[0].submittedBy.sort(), ['s1', 's2']);
  await assert.rejects(uc.report('s1', id, { note: '' }), code('VALIDATION'));
  await uc.editReport('s1', id, rid, { note: '' });
  await uc.editReport('s1', id, rid, { note: 'Fotoğrafı ekledim' });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(sent.length > 0 && sent.every((x) => !JSON.stringify(x.msg).includes('null')));
});

test('odev: ogrenci yalnizca kendi ve ogretmenin paylasimlarini gorur', async () => {
  const { uc } = classroom();
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  await uc.report('t', id, { note: 'Yarın sınav var' });
  const { id: r1 } = await uc.report('s1', id, { note: 'Can teslim', photo: PHOTO });
  await uc.report('s2', id, { note: 'Ece teslim' });

  const notes = async (u) => (await uc.get(u, id)).reports.map((r) => r.note).sort();
  assert.deepEqual(await notes('t'), ['Can teslim', 'Ece teslim', 'Yarın sınav var']);
  assert.deepEqual(await notes('s1'), ['Can teslim', 'Yarın sınav var']);
  assert.deepEqual(await notes('s2'), ['Ece teslim', 'Yarın sınav var']);
  // Ogrenci listesi de gorunmez: ogretmen ve kendisi
  assert.deepEqual((await uc.get('s2', id)).tasks.map((x) => x.id).sort(), ['s2', 't']);

  // Baska ogrencinin fotografi acilmaz; ogretmen acar
  await assert.rejects(uc.photo('s2', id, r1), code('NOT_FOUND'));
  assert.equal((await uc.photo('t', id, r1)).photo, PHOTO);
  assert.equal((await uc.photo('s1', id, r1)).photo, PHOTO);
});

test('odev: ogrencinin teslimi yalnizca ogretmene bildirilir', async () => {
  const sent = [];
  const { uc } = classroom({ push: { send: async (to, msg) => sent.push({ to, msg }) } });
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  await uc.report('s1', id, { note: 'Bitirdim' });
  await uc.report('t', id, { note: 'Duyuru' });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(sent.map((x) => x.to), ['t']);
});

test('sinif paketi: paketi biten sinifta ders, odev ve teslim eklenmez; okunur ve silinir', async () => {
  const { uc, classes } = classroom();
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12' });
  await uc.report('s1', id, { note: 'Bitirdim', todoId: tid });
  classes.closed.add('k1');

  const d = await uc.get('s1', id);
  assert.equal(d.locked, true);
  assert.equal(d.reports.length, 1);
  assert.equal((await uc.list('t', { classId: 'k1' })).locked, true);
  await assert.rejects(uc.create('t', { classId: 'k1', title: 'Yeni ders', description: DESC }), code('FORBIDDEN'));
  await assert.rejects(uc.addTodo('t', id, { text: 'Sayfa 13' }), code('FORBIDDEN'));
  await assert.rejects(uc.report('s2', id, { note: 'Geç teslim', todoId: tid }), code('FORBIDDEN'));
  await assert.rejects(uc.report('t', id, { note: 'Duyuru' }), code('FORBIDDEN'));
  await assert.rejects(uc.update('t', id, { title: 'Başka' }), code('FORBIDDEN'));
  await assert.rejects(uc.editReport('s1', id, d.reports[0].id, { note: 'Düzelttim' }), code('FORBIDDEN'));
  await uc.removeTodo('t', id, tid);
  await uc.remove('t', id);
});

test('grup gizliligi: ekipte (shareReports acik) uye herkesin teslimini ve fotografini gorur', async () => {
  const { uc, classes } = classroom();
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12' });
  const { id: rid } = await uc.report('s2', id, { note: 'Bitirdim', todoId: tid, photo: PHOTO });

  let d = await uc.get('s1', id);
  assert.equal(d.shareReports, false);
  assert.deepEqual(d.reports.map((r) => r.userId), []);
  assert.deepEqual(d.tasks.map((x) => x.id).sort(), ['s1', 't']);
  await assert.rejects(uc.photo('s1', id, rid), code('NOT_FOUND'));

  classes.allClasses[0].shareReports = true;
  d = await uc.get('s1', id);
  assert.equal(d.shareReports, true);
  assert.equal(d.type, 'class');
  assert.equal(d.owner, false);
  assert.equal((await uc.get('t', id)).owner, true);
  assert.deepEqual(d.reports.map((r) => r.userId), ['s2']);
  assert.deepEqual(d.tasks.map((x) => x.id).sort(), ['s1', 's2', 't']);
  assert.ok((await uc.photo('s1', id, rid)).photo);
});

test('birden fazla arkadas grubu: proje secilen grupta acilir, listeler karismaz, baska grubunki gorunmez', async () => {
  const { uc, groups } = workspace();
  groups.a = ['c1', 'c2'];
  const description = 'Boş arsayı birlikte bahçeye çevirelim, herkes bir köşeyi alsın.';
  const one = await uc.create('a', { circleId: 'c1', title: 'Mahalle bahçesi', description });
  const two = await uc.create('a', { circleId: 'c2', title: 'Kitap kulübü', description });
  const ids = async (u, opts) => (await uc.list(u, opts)).activities.map((x) => x.id).sort();
  assert.deepEqual(await ids('a', { circleId: 'c1' }), [one.id]);
  assert.deepEqual(await ids('a', { circleId: 'c2' }), [two.id]);
  assert.deepEqual(await ids('a'), [one.id, two.id].sort()); // Bugun ekrani: hepsi
  assert.deepEqual(await ids('b'), [one.id]);
  assert.equal((await uc.get('a', two.id)).circleId, 'c2');
  await assert.rejects(uc.get('b', two.id), DomainError);
  await assert.rejects(uc.list('b', { circleId: 'c2' }), (e) => e.code === 'NOT_FOUND');
  await assert.rejects(uc.create('b', { circleId: 'c2', title: 'İzinsiz', description }), (e) => e.code === 'NOT_FOUND');
});

// ---- Paylasim dosyalari ----
const PDF = (extra = '') => Buffer.from(`%PDF-1.7 deneme${extra}`);
const withFiles = (make, opts = {}) => {
  const reportFiles = makeReportFiles();
  const storage = makeStorage(opts);
  return { reportFiles, storage, ...make({ reportFiles, storage }) };
};

test('ortak projeler: hicbir grupta olmayan bos liste alir, hata degil', async () => {
  const circles = { groupsOf: async () => [], membershipOf: async () => null, members: async () => [] };
  const uc = makeActivityUseCases({ circles, activities: makeActivities(), timezone: TZ });
  const r = await uc.list('yalniz');
  assert.deepEqual(r.activities, []);
  assert.equal(r.locked, false);
});

test('dosya: kendi paylasimina eklenir, gruptaki herkes indirir, baskasi goremez', async () => {
  const { uc, storage } = withFiles(workspace);
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: rid } = await uc.report('b', id, { note: 'Haritayı çizdim' });
  const f = await uc.addFile('b', id, rid, { name: 'C:\\Users\\b\\harita.pdf', bytes: PDF() });
  assert.equal(f.name, 'harita.pdf'); // yol atilir
  assert.equal(f.mime, 'application/pdf');
  assert.equal(storage.objects.size, 1);

  const page = await uc.get('a', id);
  assert.equal(page.filesEnabled, true);
  assert.deepEqual(page.reports.find((r) => r.id === rid).files, [{ id: f.id, name: 'harita.pdf', size: f.size, mime: 'application/pdf' }]);
  const { url } = await uc.fileUrl('a', id, rid, f.id);
  assert.match(url, /download=harita\.pdf$/);

  await assert.rejects(uc.fileUrl('x', id, rid, f.id), code('NOT_FOUND')); // baska grubun uyesi
  await assert.rejects(uc.addFile('a', id, rid, { name: 'x.pdf', bytes: PDF() }), code('NOT_FOUND')); // baskasinin paylasimi
  await assert.rejects(uc.removeFile('a', id, rid, f.id), code('NOT_FOUND'));
  await assert.rejects(uc.addFile('b', id, rid, { name: 'site.html', bytes: Buffer.from('<html><script>') }), bad);
});

test('dosya: paylasim basina en fazla 3 (N ve N+1), silince yer acilir', async () => {
  const { uc, reportFiles } = withFiles(workspace);
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: rid } = await uc.report('b', id, { note: 'Haritayı çizdim' });
  for (let i = 0; i < 3; i++) await uc.addFile('b', id, rid, { name: `${i}.pdf`, bytes: PDF() });
  await assert.rejects(uc.addFile('b', id, rid, { name: '4.pdf', bytes: PDF() }), code('TOO_MANY'));
  await uc.removeFile('b', id, rid, reportFiles.rows[0].id);
  assert.equal(reportFiles.trashed.length, 1); // depolamadan silinmek uzere kuyrukta
  await uc.addFile('b', id, rid, { name: '4.pdf', bytes: PDF() });
});

test('dosya: kisinin toplam alani (N ve N+1)', async () => {
  const { uc, reportFiles } = withFiles(workspace);
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: rid } = await uc.report('b', id, { note: 'Haritayı çizdim' });
  const size = PDF().length;
  reportFiles.rows.push({ id: 'eski', reportId: 'baska', circleId: 'c1', userId: 'b', path: 'p', name: 'eski.pdf', mime: 'application/pdf', size: FILE_QUOTA_PER_USER - size });
  await uc.addFile('b', id, rid, { name: 'tam.pdf', bytes: PDF() }); // tam sinira kadar
  await assert.rejects(uc.addFile('b', id, rid, { name: 'fazla.pdf', bytes: PDF() }), code('TOO_MANY'));
});

test('dosya: depolama yuklemezse kayit geri alinir; depolama ayarli degilse eklenemez', async () => {
  const { uc, storage, reportFiles } = withFiles(workspace);
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: rid } = await uc.report('b', id, { note: 'Haritayı çizdim' });
  storage.fail = true;
  await assert.rejects(uc.addFile('b', id, rid, { name: 'a.pdf', bytes: PDF() }), bad);
  assert.equal(reportFiles.rows.length, 0);

  const off = withFiles(workspace, { enabled: false });
  const { id: id2 } = await off.uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: rid2 } = await off.uc.report('b', id2, { note: 'Haritayı çizdim' });
  await assert.rejects(off.uc.addFile('b', id2, rid2, { name: 'a.pdf', bytes: PDF() }), bad);
  assert.equal((await off.uc.get('a', id2)).filesEnabled, false);
});

test('dosya: gizli sinifta ogrenci baska ogrencinin teslim dosyasini acamaz, ogretmen acar', async () => {
  const { uc } = withFiles(classroom);
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12' });
  const { id: rid } = await uc.report('s1', id, { note: 'Ödevim ekte', todoId: tid });
  const f = await uc.addFile('s1', id, rid, { name: 'odev.pdf', bytes: PDF() });
  await assert.rejects(uc.fileUrl('s2', id, rid, f.id), code('NOT_FOUND'));
  assert.equal((await uc.get('s2', id)).reports.length, 0);
  assert.match((await uc.fileUrl('t', id, rid, f.id)).url, /odev\.pdf/);
  await assert.rejects(uc.fileUrl('z', id, rid, f.id), code('NOT_FOUND')); // baska sinifin ogretmeni
});

// ---- Odev takibi: gec teslim ve hatirlatma ----

test('odev takibi: teslim gunu gectikten sonraki teslim "gec" sayilir', async () => {
  const { uc, activities } = classroom();
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12', dueOn: todayIn(TZ) });
  await uc.report('s1', id, { note: 'Zamanında yaptım', todoId: tid });
  await uc.report('s2', id, { note: 'Geç kaldım', todoId: tid });
  // Teslim gunu 1 Ocak; s1 tam o gun, s2 bugun (sonra) teslim etmis gibi
  (await activities.getTodo(tid)).dueOn = '2000-01-01';
  activities.allReports.find((r) => r.userId === 's1').day = '2000-01-01';

  const t = (await uc.get('t', id)).todos[0];
  assert.deepEqual(t.submittedBy.sort(), ['s1', 's2']);
  assert.deepEqual(t.lateBy, ['s2']);
  assert.equal((await uc.get('s2', id)).todos[0].late, true);
  assert.equal((await uc.get('s1', id)).todos[0].late, false);
  assert.equal((await uc.get('s1', id)).todos[0].lateBy, undefined); // ogrenci baskasini gormez
});

test('odev takibi: yonetici yalnizca teslim etmeyenlere hatirlatir; ayni odev gunde bir kez', async () => {
  const sent = [];
  const { uc } = classroom({ push: { send: async (to, p) => sent.push({ to, ...p }) } });
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12', dueOn: todayIn(TZ) });
  await uc.report('s1', id, { note: 'Yaptım', todoId: tid });
  await flush();
  sent.length = 0; // teslim bildirimi ogretmene gitti; hatirlatmalari say

  await assert.rejects(uc.remind('s2', id, tid), code('FORBIDDEN'));
  assert.deepEqual(await uc.remind('t', id, tid), { count: 1 });
  await flush();
  assert.deepEqual(sent.map((x) => x.to), ['s2']);
  assert.match(sent[0].title, /Sayfa 12|hatırlat/i);
  assert.equal((await uc.get('t', id)).todos[0].remindedToday, true);

  await assert.rejects(uc.remind('t', id, tid), code('CONFLICT')); // ayni gun ikinci kez
  await assert.rejects(uc.remind('t', id, 'yok'), code('NOT_FOUND'));
  await assert.rejects(uc.remind('z', id, tid), code('NOT_FOUND')); // baska sinifin ogretmeni
});

test('odev takibi: herkes teslim ettiyse hatirlatma bildirimsiz biter', async () => {
  const sent = [];
  const { uc } = classroom({ push: { send: async (to, p) => sent.push({ to, ...p }) } });
  const { id } = await uc.create('t', { classId: 'k1', title: 'Kesirler', description: DESC });
  const { id: tid } = await uc.addTodo('t', id, { text: 'Sayfa 12' });
  await uc.report('s1', id, { note: 'Yaptım', todoId: tid });
  await uc.report('s2', id, { note: 'Ben de', todoId: tid });
  await flush();
  sent.length = 0;
  await assert.rejects(uc.remind('t', id, tid), bad);
  await flush();
  assert.equal(sent.length, 0);
});

test('yapilacak metni siniri: domain, yapilacak tablosu ve biten isin alintisi ayni', async () => {
  const { readFile } = await import('node:fs/promises');
  const sql = await readFile(new URL('../src/infrastructure/db/schema.sql', import.meta.url), 'utf8');
  const limit = (re) => Number(sql.match(re)?.[1]);
  assert.equal(limit(/constraint circle_activity_todos_text_check check \(char_length\(text\) between 2 and (\d+)\)/), TODO_MAX);
  assert.equal(limit(/constraint circle_activity_reports_todo_text_check check \(char_length\(todo_text\) <= (\d+)\)/), TODO_MAX);
});

test('bana verilen isler: siniri use case belirler, kisi yalnizca kendininkini sorar', async () => {
  const asked = [];
  const todos = [{ id: 't1', text: 'Sunumu bitir', activityId: 'p1', project: 'Ortak plan', endsOn: null }];
  const uc = makeActivityUseCases({ circles: {}, activities: { todosOf: async (...a) => (asked.push(a), todos) }, timezone: TZ });
  assert.deepEqual(await uc.myTodos('b'), { today: todayIn(TZ), todos });
  assert.deepEqual(asked, [['b', 50]]);
});

test('ortak proje: yapilacak basligi', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla', topic: '  Tasarım   işleri ' });
  await assert.rejects(uc.addTodo('a', id, { text: 'Yer bul', topic: 'x'.repeat(TOPIC_MAX + 1) }), code('VALIDATION'));
  await assert.rejects(uc.addTodo('a', id, { text: 'Yer bul', topic: 5 }), code('VALIDATION'));
  await uc.addTodo('a', id, { text: 'Yer bul', topic: '🎨'.repeat(TOPIC_MAX) }); // emoji tek karakter
  const topics = async () => (await uc.get('a', id)).todos.map((t) => t.topic);
  await uc.editTodo('a', id, tid, { text: 'Afişi bas' }); // baslik gonderilmezse kalir
  assert.equal((await topics())[0], 'Tasarım işleri');
  await uc.editTodo('a', id, tid, { text: 'Afişi bas', topic: '' }); // bos: basligi kaldir
  assert.equal((await topics())[0], null);
  await uc.editTodo('a', id, tid, { text: 'Afişi bas', topic: 'Sunum' });
  const { id: rid } = await uc.report('a', id, { todoId: tid }); // bitince baslik paylasima gecer
  await uc.report('b', id, { note: 'Revize edildi', quoteId: rid }); // alinti da ayni baslikta
  await uc.report('c', id, { note: 'Serbest paylaşım' });
  assert.deepEqual((await uc.get('a', id)).reports.map((r) => r.topic).sort(), ['Sunum', 'Sunum', null].sort());
});

test('paylasim: dogrudan paylasirken baslik secilir; isin basligi degistirilebilir ya da kaldirilir', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const share = async (input) => {
    const { id: rid } = await uc.report('b', id, input);
    return (await uc.get('b', id)).reports.find((r) => r.id === rid).topic;
  };
  const todo = async () => (await uc.addTodo('a', id, { text: 'Afiş tasarla', topic: 'Tasarım' })).id;
  assert.equal(await share({ note: 'Ekranı düzenledim', topic: '  UI/UX ' }), 'UI/UX');
  assert.equal(await share({ note: 'Ekranı düzenledim', topic: '' }), null);
  assert.equal(await share({ todoId: await todo() }), 'Tasarım'); // baslik gonderilmezse isinki
  assert.equal(await share({ todoId: await todo(), topic: 'Sunum' }), 'Sunum');
  assert.equal(await share({ todoId: await todo(), topic: '' }), null);
  assert.equal(await share({ note: 'Sınırda', topic: 'x'.repeat(TOPIC_MAX) }), 'x'.repeat(TOPIC_MAX));
  const tid = await todo();
  await assert.rejects(uc.report('b', id, { todoId: tid, topic: 'x'.repeat(TOPIC_MAX + 1) }), bad);
  assert.ok((await uc.get('b', id)).todos.some((t) => t.id === tid)); // hatada is listede kalir
});

test('yapilanlar: listeden bitirilen is silinince yapilacaklara doner; serbest paylasim ve alinti donmez', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla', topic: 'Tasarım' });
  const { id: rid } = await uc.report('b', id, { todoId: tid, note: 'Bitti' });
  const { id: quote } = await uc.report('c', id, { note: 'Revize edildi', quoteId: rid });
  const { id: free } = await uc.report('b', id, { note: 'Serbest paylaşım' });
  assert.deepEqual(await uc.removeReport('c', id, quote), { todo: null });
  assert.deepEqual(await uc.removeReport('b', id, free), { todo: null });
  assert.deepEqual(await uc.removeReport('b', id, rid), { todo: 'restored' });
  await assert.rejects(uc.removeReport('b', id, rid), code('NOT_FOUND')); // ikinci kez eklenmez
  const { todos, reports } = await uc.get('b', id);
  assert.equal(reports.length, 0);
  assert.deepEqual(todos.map((t) => [t.text, t.topic, t.assignee.id]), [['Afiş tasarla', 'Tasarım', 'b']]);
});

test('yapilanlar: is silinince liste bir eksikse doner, doluysa donmez ama paylasim yine silinir', async () => {
  for (const [extra, expected] of [[TODO_MAX_OPEN - 1, 'restored'], [TODO_MAX_OPEN, 'full']]) {
    const { uc } = workspace();
    const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
    const { id: tid } = await uc.addTodo('a', id, { text: 'Afiş tasarla' });
    const { id: rid } = await uc.report('b', id, { todoId: tid });
    for (let i = 0; i < extra; i++) await uc.addTodo('a', id, { text: `İş ${i}` });
    assert.deepEqual(await uc.removeReport('b', id, rid), { todo: expected });
    const after = await uc.get('a', id);
    assert.equal(after.todos.length, TODO_MAX_OPEN);
    assert.equal(after.reports.length, 0);
  }
});

test('yapilanlar: basliga gore suzulur, eski kayda baslik atanir', async () => {
  const { uc } = workspace();
  const { id } = await uc.create('a', { title: 'Geri dönüşüm haritası', description: DESC });
  const { id: r1 } = await uc.report('b', id, { note: 'Adresleri topladım' });
  await uc.report('b', id, { note: 'Taslağı çizdim' });
  await uc.setReportTopic('b', id, r1, { topic: '  Araştırma ' }); // sahibi
  await uc.setReportTopic('a', id, r1, { topic: 'Saha' }); // projeyi yoneten
  await assert.rejects(uc.setReportTopic('c', id, r1, { topic: 'X' }), code('FORBIDDEN'));
  await assert.rejects(uc.setReportTopic('x', id, r1, { topic: 'X' }), code('NOT_FOUND'));
  await assert.rejects(uc.setReportTopic('b', id, 'yok', { topic: 'X' }), code('NOT_FOUND'));
  await assert.rejects(uc.setReportTopic('b', id, r1, { topic: 'x'.repeat(TOPIC_MAX + 1) }), code('VALIDATION'));
  assert.deepEqual((await uc.get('a', id)).topics, ['Saha']);
  assert.deepEqual((await uc.findReports('c', id, { topic: 'Saha' })).reports.map((r) => r.note), ['Adresleri topladım']);
  await uc.setReportTopic('b', id, r1, { topic: '' }); // bos: basligi kaldir
  assert.deepEqual((await uc.get('a', id)).topics, []);
});

test('engelleme: engelleyen digerinin paylasimini, fotografini gormez; iki yonde bildirim gitmez', async () => {
  const sent = [];
  const safety = makeSafety();
  const { uc } = workspace({ push: { send: async (to) => void sent.push(to) }, safety });
  const { id } = await uc.create('a', { title: 'Harita', description: DESC });
  const { id: rid } = await uc.report('b', id, { note: 'Taslak hazır', photo: PHOTO });
  await uc.report('c', id, { note: 'Ölçüm yaptım' });
  await flush();
  sent.length = 0;
  await safety.block('a', 'b', 10);

  assert.deepEqual((await uc.get('a', id)).reports.map((r) => r.userId), ['c']);
  assert.deepEqual((await uc.findReports('a', id, {})).reports.map((r) => r.userId), ['c']);
  await assert.rejects(uc.photo('a', id, rid), code('NOT_FOUND'));
  await assert.rejects(uc.postFor('a', id, rid), code('NOT_FOUND'));
  assert.equal((await uc.get('c', id)).reports.length, 2); // baskasi etkilenmez
  assert.deepEqual(await uc.postFor('c', id, rid), { id: rid, userId: 'b', circleId: 'c1', text: 'Taslak hazır' });
  await assert.rejects(uc.postFor('x', id, rid), code('NOT_FOUND')); // baska grup

  await uc.report('b', id, { note: 'Bir ek daha' });
  await uc.report('a', id, { note: 'Ben de ekledim' });
  await uc.setRole('b', id, 'a', { role: 'Çizim' });
  await flush();
  assert.deepEqual(sent.sort(), ['c', 'c']);
});
