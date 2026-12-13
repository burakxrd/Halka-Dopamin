// Arkadaslar ekrani (circle.get): uye sayisi kadar ayri sorgu atilmaz, sonuc dogru kalir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCircleUseCases } from '../src/application/circle/circleUseCases.js';
import { Habit } from '../src/domain/Habit.js';
import { todayIn } from '../src/domain/dates.js';
import { INVITE_MAX_OPEN, POKE_MESSAGE_MAX } from '../src/domain/Circle.js';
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
  const membership = { circleId: 'c1', paused: false, notifyStruggle: true, shareHabits: true };
  const circles = {
    membershipOf: async () => (perMember.membershipOf++, membership),
    members: async () => (perMember.members++, members),
    membershipWithMembers: async (userId) => (members.some((p) => p.userId === userId) ? { membership, members } : null),
    supportsOn: async () => [{ from: FRIEND, to: ME }],
    activityOn: async () => [],
    unseenPokes: async () => [],
    recentlyPoked: async () => [FRIEND],
    invites: [],
    countMembers: async () => members.length,
    createInvite: async (circleId, userId, code, expiresAt, maxOpen) => circles.invites.push({ circleId, userId, code, maxOpen }),
    memberAvatar: async (circleId, userId) => (circleId === 'c1' && members.some((p) => p.userId === userId) ? (avatars[userId] ?? null) : null),
  };
  const cravings = {
    notifiedOn: async () => (perMember.notifiedOn++, false),
    notifiedOnMany: async (ids) => new Set(ids.filter((id) => id === FRIEND)),
  };
  const circle = makeCircleUseCases({ circles, habits, cravings, timezone: TZ });
  return { circle, perMember, circles };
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
