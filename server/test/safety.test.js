// Sikayet, engelleme ve uygunsuz soz suzgeci
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSafetyUseCases } from '../src/application/circle/safetyUseCases.js';
import { makeBlocks } from '../src/application/circle/blocks.js';
import { makeCircleUseCases } from '../src/application/circle/circleUseCases.js';
import { makeGameUseCases } from '../src/application/games/gameUseCases.js';
import { BLOCK_MAX, COMPLAINT_DETAILS_MAX, COMPLAINT_MAX_PER_DAY } from '../src/domain/Safety.js';
import { assertClean } from '../src/domain/contentFilter.js';
import { Activity } from '../src/domain/Activity.js';
import { Circle } from '../src/domain/Circle.js';
import { Classroom } from '../src/domain/Classroom.js';
import { User } from '../src/domain/User.js';
import { TZ, flushBackground, makeHabits, makePrefs, makeSafety } from './fakes.js';

const code = (c) => (e) => e.code === c;
const POST = { id: 'r1', userId: 'veli', circleId: 'c1', text: 'kötü bir not' };

const setup = () => {
  const safety = makeSafety();
  const mails = [];
  const posts = { postFor: async () => POST };
  const mailer = { sendComplaint: async (to, c) => void mails.push({ to, ...c }) };
  const uc = makeSafetyUseCases({ safety, posts, mailer, complaintEmail: 'ekip@ornek.com' });
  return { safety, mails, uc };
};

test('sikayet: paylasim ve kisi; metnin kopyasi saklanir, ekibe icerik yazmayan e-posta gider', async () => {
  const { uc, safety, mails } = setup();
  await uc.complain('ayse', { activityId: 'a1', reportId: 'r1', reason: 'abuse' });
  await uc.complain('ayse', { userId: 'veli', reason: 'other', details: ' Sürekli rahatsız ediyor ' });
  assert.deepEqual(
    safety.complaints.map(({ kind, reportedId, postId, snapshot, details }) => ({ kind, reportedId, postId, snapshot, details })),
    [
      { kind: 'post', reportedId: 'veli', postId: 'r1', snapshot: 'kötü bir not', details: null },
      { kind: 'user', reportedId: 'veli', postId: null, snapshot: null, details: 'Sürekli rahatsız ediyor' },
    ],
  );
  await flushBackground();
  assert.equal(mails.length, 2);
  assert.equal(mails[0].to, 'ekip@ornek.com');
  assert.doesNotMatch(JSON.stringify(mails), /kötü bir not|rahatsız/);
});

test('sikayet: e-posta gitmese de kayit durur', async () => {
  const safety = makeSafety();
  const uc = makeSafetyUseCases({ safety, posts: {}, mailer: { sendComplaint: async () => { throw new Error('smtp'); } }, complaintEmail: 'x@y.z' });
  await uc.complain('ayse', { userId: 'veli', reason: 'spam' });
  await flushBackground();
  assert.equal(safety.complaints.length, 1);
});

test('sikayet: gecersiz neden, aciklamasiz "diger", uzun aciklama, kendisi, ortak grubu olmayan kisi', async () => {
  const { uc } = setup();
  await assert.rejects(uc.complain('ayse', { userId: 'veli', reason: 'yok' }), code('VALIDATION'));
  await assert.rejects(uc.complain('ayse', { userId: 'veli', reason: 'other' }), code('VALIDATION'));
  await assert.rejects(uc.complain('ayse', { userId: 'veli', reason: 'spam', details: 'x'.repeat(COMPLAINT_DETAILS_MAX + 1) }), code('VALIDATION'));
  await uc.complain('ayse', { userId: 'veli', reason: 'spam', details: 'x'.repeat(COMPLAINT_DETAILS_MAX) });
  await assert.rejects(uc.complain('ayse', { userId: 'ayse', reason: 'spam' }), code('VALIDATION'));
  await assert.rejects(uc.complain('ayse', { userId: 'yabanci', reason: 'spam' }), code('NOT_FOUND'));
});

test('sikayet: ayni seye ikinci acik sikayet olmaz; gunluk sinir N ve N+1', async () => {
  const { uc, safety } = setup();
  await uc.complain('ayse', { userId: 'veli', reason: 'spam' });
  await assert.rejects(uc.complain('ayse', { userId: 'veli', reason: 'abuse' }), code('CONFLICT'));
  for (let i = 1; i < COMPLAINT_MAX_PER_DAY; i++) await uc.complain('ayse', { userId: `uye${i}`, reason: 'spam' });
  assert.equal(safety.complaints.length, COMPLAINT_MAX_PER_DAY);
  await assert.rejects(uc.complain('ayse', { userId: 'uye-son', reason: 'spam' }), code('TOO_MANY'));
});

test('engelleme: tekrar engellemek sorun degil, sinir N ve N+1, kaldirinca listeden cikar', async () => {
  const { uc } = setup();
  await uc.block('ayse', 'veli');
  await uc.block('ayse', 'veli');
  assert.deepEqual((await uc.blocked('ayse')).people.map((p) => p.id), ['veli']);
  await assert.rejects(uc.block('ayse', 'ayse'), code('VALIDATION'));
  await assert.rejects(uc.block('ayse', 'yabanci'), code('NOT_FOUND'));
  for (let i = 1; i < BLOCK_MAX; i++) await uc.block('ayse', `uye${i}`);
  await assert.rejects(uc.block('ayse', 'uye-son'), code('TOO_MANY'));
  await uc.block('ayse', 'veli'); // sinirdayken zaten engelli olan hata vermez
  await uc.unblock('ayse', 'veli');
  assert.equal((await uc.blocked('ayse')).people.some((p) => p.id === 'veli'), false);
});

const groupSetup = async () => {
  const safety = makeSafety();
  const members = ['ayse', 'veli', 'can'].map((userId) => ({ userId, name: userId, avatarKey: 'k', notifyStruggle: true }));
  const calls = [];
  const membership = { circleId: 'c1', name: 'Ev' };
  const circles = {
    membershipOf: async () => membership,
    membershipWithMembers: async () => ({ membership, members }),
    groupsOf: async () => [{ id: 'c1', name: 'Ev', members }],
    members: async () => members,
    sharedCircle: async () => 'c1',
    supportsOn: async () => [],
    supportersOf: async () => 0,
    activityOn: async () => members.map((m) => ({ userId: m.userId, name: 'Oku' })),
    unseenPokes: async () => [],
    recentlyPoked: async () => [],
    memberAvatar: async () => 'data:image/jpeg;base64,AAAA',
    poke: async (...a) => (calls.push(a), { reply: false }),
    setSupport: async (...a) => void calls.push(a),
  };
  const circle = makeCircleUseCases({ circles, habits: makeHabits(), cravings: { notifiedOnMany: async () => new Set() }, safety, timezone: TZ });
  const games = makeGameUseCases({ games: { findActive: async () => null, create: async () => 'g1' }, circles, prefs: makePrefs(), safety });
  return { safety, circle, games, calls };
};

test('engelleme: iki yonde de durtme, destek ve yeni oyun kapanir; ucuncu kisi etkilenmez', async () => {
  const { safety, circle, games, calls } = await groupSetup();
  await safety.block('ayse', 'veli', BLOCK_MAX);
  for (const [from, to] of [['ayse', 'veli'], ['veli', 'ayse']]) {
    await assert.rejects(circle.poke(from, { to }), code('FORBIDDEN'));
    await assert.rejects(circle.support(from, { to }), code('FORBIDDEN'));
    await assert.rejects(games.create(from, { type: 'chess', friend: to }), code('FORBIDDEN'));
  }
  assert.equal(calls.length, 0);
  await circle.poke('ayse', { to: 'can' });
  assert.equal(calls.length, 1);
});

test('engelleme: grup ekraninda iki taraf da birbirinin gununu ve fotografini gormez', async () => {
  const { safety, circle } = await groupSetup();
  await safety.block('ayse', 'veli', BLOCK_MAX);
  const seen = async (viewer, target) => (await circle.get(viewer)).circle.members.find((m) => m.id === target);
  for (const [viewer, target, blocked] of [['ayse', 'veli', true], ['veli', 'ayse', false]]) {
    const m = await seen(viewer, target);
    assert.equal(m.blocked, blocked); // karsi tarafa "seni engelledi" denmez
    assert.equal(m.contactOff, true);
    assert.deepEqual(m.done, []);
    assert.equal(m.avatarKey, null);
    assert.equal('closedToday' in m, false);
    await assert.rejects(circle.avatar(viewer, target), code('NOT_FOUND'));
    const g = (await circle.groups(viewer)).groups[0].members.find((p) => p.id === target);
    assert.equal(g.avatarKey, null);
    assert.equal(g.closedToday, false);
  }
  const free = await seen('ayse', 'can');
  assert.equal(free.contactOff, false);
  assert.equal(free.done.length, 1);
});

test('suzgec: hakaret iceren metin hicbir ortak alana yazilamaz, buyuk harf ve ek fark etmez', () => {
  const bad = code('VALIDATION');
  for (const t of ['orospu', 'SİKTİR git', 'sen bir Piçsin', 'fuck you', 'BITCH']) assert.throws(() => assertClean(t), bad, t);
  assert.throws(() => Activity.validateReport({ note: 'siktir git' }), bad);
  assert.throws(() => Activity.validateTodo({ text: 'siktir git' }), bad);
  assert.throws(() => Activity.validateRole({ role: 'pezevenk' }), bad);
  assert.throws(() => Activity.validateTopic({ topic: 'pezevenk' }), bad);
  assert.throws(() => Activity.validate({ title: 'siktir git', description: 'x'.repeat(30) }, '2026-01-01'), bad);
  assert.throws(() => Circle.validateName('siktir'), bad);
  assert.throws(() => Circle.pokeMessage('siktir git'), bad);
  assert.throws(() => Classroom.validateName({ name: 'siktir git' }), bad);
  assert.throws(() => User.validateName('orospu'), bad);
});

test('suzgec: gunluk sozler takilmaz', () => {
  for (const t of ['Çok sıkıldım', 'sık sık su iç', 'Amasya gezisi', 'psikoloji okudum', 'epic picnic', 'müzik klasik', 'götürdüm', 'ambalaj', 'Sikke koleksiyonu', 'piknik', null, '']) {
    assert.doesNotThrow(() => assertClean(t), String(t));
  }
});

test('engelleme: kimligin baska yazimi (buyuk harf, tiresiz, suslu parantez) engeli asamaz', async () => {
  const A = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const B = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
  const safety = makeSafety();
  await safety.block(A, B, BLOCK_MAX);
  const blocks = makeBlocks(safety);
  for (const f of [(x) => x, (x) => x.toUpperCase(), (x) => x.replaceAll('-', ''), (x) => `{${x}}`]) {
    await assert.rejects(blocks.requireContact(A, f(B)), code('FORBIDDEN'));
    await assert.rejects(blocks.requireContact(B, f(A)), code('FORBIDDEN'));
  }
  const uc = makeSafetyUseCases({ safety, posts: {}, mailer: {}, complaintEmail: '' });
  await assert.rejects(uc.block(A, A.toUpperCase()), code('VALIDATION')); // kendisi
});
