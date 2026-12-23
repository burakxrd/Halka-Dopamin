// Arkadaslar ekrani (circle.get): uye sayisi kadar ayri sorgu atilmaz, sonuc dogru kalir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCircleUseCases } from '../src/application/circle/circleUseCases.js';
import { Habit, HABIT_TOTAL_LIMIT } from '../src/domain/Habit.js';
import { todayIn } from '../src/domain/dates.js';
import { CIRCLE_MAX_PER_USER, CIRCLE_NAME_MAX, INVITE_MAX_OPEN, POKE_MESSAGE_MAX } from '../src/domain/Circle.js';
import { TZ, makeHabits } from './fakes.js';

const ME = 'u1';
const FRIEND = 'u2';
const LAZY = 'u3';

const setup = async ({ paused = [] } = {}) => {
  const habits = makeHabits();
  const today = todayIn(TZ);
  const a = await habits.create(ME, Habit.validate({ name: 'Oku', icon: 'book', color: 'blue' }));
  await habits.create(FRIEND, Habit.validate({ name: 'Yuru', icon: 'walk', color: 'red' }));
  await habits.create(LAZY, Habit.validate({ name: 'Su', icon: 'drop', color: 'blue' }));
  await habits.upsertLog(ME, a, today, { value: 1, status: 'done' });

  // Uye basina cagrilan eski yollar sayilir: hic cagrilmamali
  const perMember = { list: 0, successLogs: 0, notifiedOn: 0, membershipOf: 0, members: 0 };
  for (const k of ['list', 'successLogs']) {
    const orig = habits[k].bind(habits);
    habits[k] = (...args) => (perMember[k]++, orig(...args));
  }
  const members = [ME, FRIEND, LAZY].map((userId) => ({ userId, name: `${userId} Soyad`, avatarKey: userId === FRIEND ? 'k2' : null, paused: paused.includes(userId), notifyStruggle: true }));
  const avatars = { [FRIEND]: 'data:image/jpeg;base64,AAAA' };
  const membership = { circleId: 'c1', name: 'Ev', paused: false, notifyStruggle: true, shareHabits: true };
  const circles = {
    membershipOf: async (_u, id) => (perMember.membershipOf++, id == null || id === 'c1' ? membership : null),
    sharedCircle: async (a, b) => ([a, b].every((id) => members.some((p) => p.userId === id)) ? 'c1' : null),
    members: async () => (perMember.members++, members),
    membershipWithMembers: async (userId, id) => ((id == null || id === 'c1') && members.some((p) => p.userId === userId) ? { membership, members } : null),
    supportsOn: async () => [{ from: FRIEND, to: ME }],
    activityOn: async () => [],
    unseenPokes: async () => [],
    recentlyPoked: async () => [FRIEND],
    invites: [],
    countMembers: async () => members.length,
    createInvite: async (circleId, userId, code, expiresAt, maxOpen) => circles.invites.push({ circleId, userId, code, maxOpen }),
    memberAvatar: async (userId, id) => ([userId, id].every((x) => members.some((p) => p.userId === x)) ? (avatars[id] ?? null) : null),
  };
  const cravings = {
    notifiedOn: async () => (perMember.notifiedOn++, false),
    notifiedOnMany: async (ids) => new Set(ids.filter((id) => id === FRIEND)),
  };
  const circle = makeCircleUseCases({ circles, habits, cravings, timezone: TZ });
  return { circle, perMember, circles, habits, mine: a };
};

test('arkadaslar: uye basina sorgu atilmaz, durumlar dogru', async () => {
  const { circle, perMember } = await setup();
  const { circle: c } = await circle.get(ME);
  // grup ve uyeler tek sorguda gelir; uye basina sorgu yok
  assert.deepEqual(perMember, { list: 0, successLogs: 0, notifiedOn: 0, membershipOf: 0, members: 0 });

  const by = Object.fromEntries(c.members.map((m) => [m.id, m]));
  assert.equal(by[ME].closedToday, true);
  assert.equal(by[ME].status.kind, 'good');
  assert.equal(by[FRIEND].status.kind, 'hard'); // bugun zorlandigini haber verdi
  assert.equal(by[FRIEND].pokedByMe, true);
  assert.equal(by[LAZY].closedToday, false);
  assert.equal(by[LAZY].status.kind, 'quiet');
  assert.equal(c.closedCount, 1);
  assert.equal(c.supportReceived, 1);
  // fotograf listede gelmez, yalnizca ozeti gelir (her yenilemede yuzlerce KB tasinmasin)
  assert.equal(by[FRIEND].avatarKey, 'k2');
  assert.equal(by[ME].avatarKey, null);
  assert.equal('avatar' in by[FRIEND], false);
});

test('arkadaslar: ara veren uyenin bugun halkasini kapatip kapatmadigi gonderilmez', async () => {
  const { circle } = await setup({ paused: [ME] });
  const { circle: c } = await circle.get(FRIEND);
  const by = Object.fromEntries(c.members.map((m) => [m.id, m]));
  assert.equal(by[ME].status.kind, 'paused');
  assert.equal('closedToday' in by[ME], false); // isleri kapatmis olsa da cevapta yok
  assert.equal(c.closedCount, 0); // sayiya da girmez
  assert.equal(by[LAZY].closedToday, false); // ara vermeyenlerde alan durur
});

test('gizlilik: gruba yalnizca kendi aktif aliskanliklari secilebilir', async () => {
  const { circle, circles, habits, mine } = await setup();
  const saved = [];
  circles.setMemberFlags = async (circleId, userId, flags) => saved.push([circleId, userId, flags.sharedHabits]);
  const foreign = (await habits.listMany([FRIEND]))[0].id;
  const old = await habits.create(ME, Habit.validate({ name: 'Eski', icon: 'book', color: 'blue' }));
  habits.habits.find((h) => h.id === old).archivedAt = new Date();

  await circle.updateMe(ME, { circleId: 'c1', sharedHabits: [mine, mine, foreign, old, 'yok'] });
  await circle.updateMe(ME, { circleId: 'c1', sharedHabits: [] }); // hicbiri
  await circle.updateMe(ME, { circleId: 'c1', sharedHabits: null }); // hepsi
  await circle.updateMe(ME, { circleId: 'c1', paused: true }); // secime dokunmaz
  assert.deepEqual(saved, [['c1', ME, [mine]], ['c1', ME, []], ['c1', ME, null], ['c1', ME, undefined]]);

  const bad = (sharedHabits) => assert.rejects(circle.updateMe(ME, { circleId: 'c1', sharedHabits }), (e) => e.code === 'VALIDATION');
  await bad('hepsi');
  await bad([5]);
  await bad(Array(HABIT_TOTAL_LIMIT + 1).fill(mine));
  assert.equal(saved.length, 4);
});

test('arkadaslar: grupta degilse bos doner', async () => {
  const { circle } = await setup();
  assert.deepEqual(await circle.get('yabanci'), { circle: null });
});

test('davet: grupta en fazla INVITE_MAX_OPEN acik kod kalir', async () => {
  const { circle, circles } = await setup();
  await circle.newInvite(ME);
  assert.equal(circles.invites.at(-1).maxOpen, INVITE_MAX_OPEN);
  assert.match(circles.invites.at(-1).code, /^HLK-.{6}$/);
});

test('arkadas fotografi ayri uctan: yalnizca ayni gruptaki uye, yoksa 404', async () => {
  const { circle } = await setup();
  assert.deepEqual(await circle.avatar(ME, FRIEND), { avatar: 'data:image/jpeg;base64,AAAA' });
  await assert.rejects(circle.avatar(ME, LAZY), (e) => e.code === 'NOT_FOUND'); // fotografi yok
  await assert.rejects(circle.avatar(ME, 'yabanci'), (e) => e.code === 'NOT_FOUND'); // grupta degil
});

// Durtme mesaji: bildirimde yazilan mesaj gider; bos ise varsayilan metin
const pokeSetup = async () => {
  const { circles } = await setup();
  const sent = [];
  let pokes = 0;
  circles.poke = async () => (pokes++, { reply: false });
  const push = { send: async (to, payload) => sent.push({ to, payload }) };
  const circle = makeCircleUseCases({ circles, habits: makeHabits(), cravings: {}, push, timezone: TZ });
  const flush = () => new Promise((r) => setImmediate(r)); // bildirim beklenmeden gonderiliyor
  return { circle, sent, flush, pokeCount: () => pokes };
};

test('durtme: yazilan mesaj bildirim govdesine gider (bosluklar sadelesir)', async () => {
  const { circle, sent, flush } = await pokeSetup();
  await circle.poke(ME, { to: FRIEND, message: '  Hadi   kalk,\n yürüyüşe çık!  ' });
  await flush();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, FRIEND);
  assert.equal(sent[0].payload.title, 'u1 seni dürttü');
  assert.equal(sent[0].payload.body, 'Hadi kalk, yürüyüşe çık!');
});

test('durtme: mesaj yoksa ya da bossa varsayilan metin gider', async () => {
  const { circle, sent, flush } = await pokeSetup();
  await circle.poke(ME, { to: FRIEND });
  await circle.poke(ME, { to: LAZY, message: '   ' });
  await flush();
  assert.deepEqual(sent.map((s) => s.payload.body), ['Alışkanlıklarını yapma zamanı.', 'Alışkanlıklarını yapma zamanı.']);
});

test('durtme: mesaj sinirda (60) gecer, 61 karakterde durtme kaydedilmez', async () => {
  const { circle, sent, flush, pokeCount } = await pokeSetup();
  await circle.poke(ME, { to: FRIEND, message: 'a'.repeat(POKE_MESSAGE_MAX) });
  await assert.rejects(circle.poke(ME, { to: LAZY, message: 'a'.repeat(POKE_MESSAGE_MAX + 1) }), /60 karakter/);
  await flush();
  assert.equal(pokeCount(), 1);
  assert.equal(sent.length, 1);
});

test('durtme: emoji tek karakter sayilir, metin olmayan mesaj reddedilir', async () => {
  const { circle, pokeCount } = await pokeSetup();
  await circle.poke(ME, { to: FRIEND, message: '💪'.repeat(POKE_MESSAGE_MAX) });
  await assert.rejects(circle.poke(ME, { to: LAZY, message: { x: 1 } }), /Geçersiz mesaj/);
  assert.equal(pokeCount(), 1);
});

// Durtu bildirimi: haber ozeti gonderenleri kimlik ve fotograf ozetiyle verir (Geri durt icin)
test('haberler: okunmamis durtmeler gonderen kimligi ve fotograf ozetiyle gelir', async () => {
  const { circles } = await setup();
  const at = new Date('2026-12-10T09:00:00Z');
  circles.unseenPokes = async () => [
    { userId: FRIEND, name: 'Caner Yilmaz', avatarKey: 'k2', at, reply: false },
    { userId: LAZY, name: 'Ece', avatarKey: null, at, reply: true },
  ];
  circles.gamesWaiting = async () => 1;
  const circle = makeCircleUseCases({ circles, habits: makeHabits(), cravings: {}, timezone: TZ });
  const n = await circle.news(ME);
  assert.deepEqual(n.pokes, ['Caner', 'Ece']); // eski alan ayni kalir (sekme noktasi, Bugun)
  assert.deepEqual(n.pokers, [
    { id: FRIEND, name: 'Caner', avatarKey: 'k2', at: at.toISOString(), reply: false },
    { id: LAZY, name: 'Ece', avatarKey: null, at: at.toISOString(), reply: true },
  ]);
  assert.equal(n.turns, 1);
});

test('durtme bildirimi: Geri durt eylemi ve gonderen bilgisi tasir', async () => {
  const { circles } = await setup();
  circles.poke = async () => ({ reply: false });
  const sent = [];
  const push = { send: async (to, payload) => sent.push(payload) };
  const circle = makeCircleUseCases({ circles, habits: makeHabits(), cravings: {}, push, timezone: TZ });
  await circle.poke(ME, { to: FRIEND });
  await new Promise((r) => setImmediate(r));
  assert.equal(sent[0].tag, 'poke');
  assert.equal(sent[0].from, ME);
  assert.equal(sent[0].url, '/arkadaslar/grup/c1'); // dokununca o grup acilir
  assert.deepEqual(sent[0].actions, [{ action: 'poke-back', title: 'Geri dürt' }]);
});

test('geri durtme bildirimi: yeniden Geri durt onermez, karsilikli durtme burada biter', async () => {
  const { circles } = await setup();
  circles.poke = async () => ({ reply: true });
  const sent = [];
  const push = { send: async (to, payload) => sent.push(payload) };
  const circle = makeCircleUseCases({ circles, habits: makeHabits(), cravings: {}, push, timezone: TZ });
  await circle.poke(ME, { to: FRIEND });
  await new Promise((r) => setImmediate(r));
  assert.match(sent[0].title, /seni geri dürttü$/);
  assert.deepEqual(sent[0].actions, []);
});

test('durtme: 30 dakika dolmadan tekrar durtulemez', async () => {
  const { circles } = await setup();
  circles.poke = async () => null;
  const circle = makeCircleUseCases({ circles, habits: makeHabits(), cravings: {}, timezone: TZ });
  await assert.rejects(circle.poke(ME, { to: FRIEND }), /az önce dürttün/);
});

// ---- Birden fazla arkadas grubu ----
const groupCode = (c) => (e) => e.code === c;

test('arkadas grubu: istenen grup gelir, uyesi olunmayan grup gorunmez ve degistirilemez', async () => {
  const { circle } = await setup();
  const { circle: c } = await circle.get(ME, 'c1');
  assert.deepEqual([c.id, c.name], ['c1', 'Ev']);
  assert.deepEqual(await circle.get(ME, 'baska'), { circle: null });
  await assert.rejects(circle.newInvite(ME, { circleId: 'baska' }), groupCode('NOT_FOUND'));
  await assert.rejects(circle.updateMe(ME, { circleId: 'baska', paused: true }), groupCode('NOT_FOUND'));
  await assert.rejects(circle.leave(ME, 'baska'), groupCode('NOT_FOUND'));
});

test('arkadas grubu: sinir ve ad kurallari; ad vermeyen eski istemci de kurabilir', async () => {
  const { circles } = await setup();
  const made = [];
  circles.createCircle = async (userId, name, max) => (made.length >= max ? null : `g${made.push({ userId, name })}`);
  const circle = makeCircleUseCases({ circles, habits: makeHabits(), cravings: {}, timezone: TZ });

  const first = await circle.create(ME);
  assert.equal(first.id, 'g1');
  assert.match(first.code, /^HLK-/);
  assert.equal(made[0].name, null);
  await assert.rejects(circle.create(ME, { name: ' a ' }), groupCode('VALIDATION'));
  await assert.rejects(circle.create(ME, { name: 'a'.repeat(CIRCLE_NAME_MAX + 1) }), groupCode('VALIDATION'));
  await circle.create(ME, { name: '  Ev   arkadaşları ' });
  assert.equal(made[1].name, 'Ev arkadaşları');
  while (made.length < CIRCLE_MAX_PER_USER) await circle.create(ME, { name: 'a'.repeat(CIRCLE_NAME_MAX) });
  await assert.rejects(circle.create(ME, { name: 'Bir fazla' }), groupCode('TOO_MANY'));
});

test('gruplar ozeti: her grubun uyeleri, halkasini kapatanlar ve durtenler; uye basina sorgu yok', async () => {
  const { circle, circles, perMember } = await setup();
  const person = (userId) => ({ userId, name: `${userId} Soyad`, avatarKey: null });
  circles.groupsOf = async (u) =>
    u === ME ? [{ id: 'c1', name: 'Ev', members: [ME, FRIEND].map(person) }, { id: 'c2', name: null, members: [ME, LAZY].map(person) }] : [];
  circles.unseenPokes = async () => [{ userId: LAZY, name: 'Ece Ak' }];
  circles.supportersOf = async () => 2;
  const r = await circle.groups(ME);
  assert.deepEqual(r.groups.map((g) => [g.id, g.name, g.closedCount, g.pokes]), [['c1', 'Ev', 1, []], ['c2', null, 1, ['Ece']]]);
  assert.deepEqual(r.groups[0].members.map((m) => [m.name, m.me, m.closedToday, m.pokedByMe]), [['u1', true, true, false], ['u2', false, false, true]]);
  assert.deepEqual([r.supportReceived, r.max], [2, CIRCLE_MAX_PER_USER]);
  assert.deepEqual([perMember.list, perMember.successLogs], [0, 0]);
  assert.deepEqual((await circle.groups('yabanci')).groups, []);
});

test('gruplar ozeti: ara veren uyenin gunu kapatip kapatmadigi gonderilmez, sayiya girmez; ara verme gruba ozeldir', async () => {
  const { circle, circles } = await setup();
  const person = (userId, paused = false) => ({ userId, name: `${userId} Soyad`, avatarKey: null, paused });
  circles.groupsOf = async () => [
    { id: 'c1', name: 'Ev', members: [person(ME, true), person(FRIEND)] },
    { id: 'c2', name: 'İş', members: [person(ME), person(FRIEND)] },
  ];
  circles.unseenPokes = async () => [];
  circles.supportersOf = async () => 0;
  const { groups } = await circle.groups(FRIEND);
  const me = groups.map((g) => g.members.find((m) => m.id === ME));
  assert.equal(me[0].closedToday, false); // isleri kapatmis olsa da
  assert.equal(groups[0].closedCount, 0);
  assert.equal(me[1].closedToday, true); // ara vermedigi grupta gorunur
  assert.equal(groups[1].closedCount, 1);
});

test('durtme ve destek: ortak grubu olmayan kisiye gitmez', async () => {
  const { circle, pokeCount } = await pokeSetup();
  await assert.rejects(circle.poke(ME, { to: 'yabanci', circleId: 'c1' }), groupCode('VALIDATION'));
  await assert.rejects(circle.support(ME, { to: 'yabanci', circleId: 'c1' }), groupCode('VALIDATION'));
  assert.equal(pokeCount(), 0);
});

test('arkadas grubu: adi uyeler degistirir; bos ya da uzun ad ve baska grup reddedilir', async () => {
  const { circle, circles } = await setup();
  const renamed = [];
  circles.rename = async (id, name) => renamed.push([id, name]);
  await circle.rename(ME, { circleId: 'c1', name: '  Koşu   ekibi ' });
  await assert.rejects(circle.rename(ME, { circleId: 'c1' }), groupCode('VALIDATION'));
  await assert.rejects(circle.rename(ME, { circleId: 'c1', name: ' ' }), groupCode('VALIDATION'));
  await assert.rejects(circle.rename(ME, { circleId: 'c1', name: 'a'.repeat(CIRCLE_NAME_MAX + 1) }), groupCode('VALIDATION'));
  await assert.rejects(circle.rename(ME, { circleId: 'baska', name: 'Ele geçir' }), groupCode('NOT_FOUND'));
  assert.deepEqual(renamed, [['c1', 'Koşu ekibi']]);
});

test('zil: son 7 gunun dürtmeleri, en fazla 20 kayit, yalnizca ilk adla', async () => {
  const { circle, circles } = await setup();
  let asked;
  circles.pokesSince = async (userId, since, limit) => {
    asked = { userId, days: Math.round((Date.now() - since) / 86_400_000), limit };
    return [{ id: 'p1', circleId: 'c1', name: 'Ece Ak', at: new Date('2026-12-15T10:00:00Z'), reply: false }];
  };
  assert.deepEqual(await circle.recentPokes(ME), { pokes: [{ id: 'p1', circleId: 'c1', name: 'Ece', at: '2026-12-15T10:00:00.000Z', reply: false }] });
  assert.deepEqual(asked, { userId: ME, days: 7, limit: 20 });
});

test('zil: bildirim silme yalnizca kendi kaydinda calisir; hepsi birden silinebilir', async () => {
  const { circle, circles } = await setup();
  const rows = [{ id: 'p1', to: ME }, { id: 'p2', to: ME }, { id: 'p3', to: FRIEND }];
  circles.hidePokes = async (userId, id) => {
    const hit = rows.filter((r) => r.to === userId && (id === null ? !r.hidden : r.id === id));
    hit.forEach((r) => (r.hidden = true));
    return hit.length;
  };
  const hidden = () => rows.filter((r) => r.hidden).map((r) => r.id);
  await circle.hidePoke(ME, 'p1');
  await circle.hidePoke(ME, 'p1'); // cift dokunus hata vermez
  await assert.rejects(circle.hidePoke(ME, 'p3'), groupCode('NOT_FOUND')); // baskasinin bildirimi
  assert.deepEqual(hidden(), ['p1']);
  await circle.hidePokes(ME);
  await circle.hidePokes(ME); // bos listede de hata vermez
  assert.deepEqual(hidden(), ['p1', 'p2']);
});
