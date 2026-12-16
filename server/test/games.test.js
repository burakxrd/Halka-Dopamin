import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chess } from '../src/domain/games/chess.js';
import { pairs } from '../src/domain/games/pairs.js';
import { LENGTHS, MAX_GUESSES, SOLO_GUESSES, WORDS, WORDS_BY_LENGTH, compare, word } from '../src/domain/games/word.js';
import { soloStats } from '../src/domain/games/score.js';
import { makeGameUseCases } from '../src/application/games/gameUseCases.js';
import { DomainError } from '../src/domain/errors.js';
import { makePrefs } from './fakes.js';

test('satranc: gecersiz hamle reddedilir, mat oyunu bitirir', () => {
  let s = chess.create();
  assert.throws(() => chess.move(s, 0, { from: 'e2', to: 'e5' }), DomainError);
  assert.equal(chess.view(s, 0, { active: true, myTurn: true }).legal.length, 20);
  assert.equal(chess.view(s, 1, { active: true, myTurn: false }).legal.length, 0);
  let r;
  [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']].forEach(([from, to], i) => {
    r = chess.move(s, i % 2, { from, to });
    s = r.state;
  });
  assert.equal(r.done, true);
  assert.equal(r.winner, 1);
});

test('kart eslestirme: eslesince devam, kapali kart gizli', () => {
  const s = { deck: ['a', 'a', 'b', 'b'], owner: [null, null, null, null], open: null, missed: [] };
  let r = pairs.move(s, 0, { card: 0 });
  assert.equal(r.next, 0);
  assert.throws(() => pairs.move(r.state, 0, { card: 0 }), DomainError);
  assert.deepEqual(pairs.view(r.state, 1).cards.map((c) => c.picture), ['a', null, null, null]);
  const miss = pairs.move(r.state, 0, { card: 2 });
  assert.equal(miss.next, 1);
  assert.deepEqual(miss.state.missed, [0, 2]);
  r = pairs.move(r.state, 0, { card: 1 });
  assert.equal(r.next, 0);
  r = pairs.move(pairs.move(r.state, 0, { card: 2 }).state, 0, { card: 3 });
  assert.deepEqual([r.done, r.winner], [true, 0]);
  assert.equal(pairs.create().deck.length, 16);
});

test('gizli kelime: isaretler, Turkce harfler, kelime listesi', () => {
  assert.ok(WORDS.length > 100);
  assert.equal(new Set(WORDS).size, WORDS.length);
  assert.deepEqual(compare('KALEM', 'KALEM'), Array(5).fill('here'));
  assert.deepEqual(compare('AAXXX', 'BAAAB'), ['other', 'here', 'none', 'none', 'none']);
  assert.deepEqual(compare('AAXXX', 'BABBB'), ['none', 'here', 'none', 'none', 'none']);
  const s = { answer: 'DENİZ', guesses: [] };
  assert.equal(word.view(s, 0, { active: true }).answer, null);
  const found = word.move(s, 1, { guess: 'deniz' });
  assert.deepEqual([found.done, found.winner], [true, 1]);
  assert.throws(() => word.move(s, 0, { guess: 'kısa' }), DomainError);
  let r = { state: s };
  'KALEM KİTAP MASAL BULUT ÇİÇEK ORMAN NEHİR SAHİL'.split(' ').forEach((guess, i) => (r = word.move(r.state, i % 2, { guess })));
  assert.equal(r.state.guesses.length, MAX_GUESSES);
  assert.deepEqual([r.done, r.winner], [true, null]);
});

test('oyun kurallari: yalnizca gruptaki arkadas, sirasi gelen, oyunun oyuncusu', async () => {
  let g;
  const games = {
    findActive: async () => null,
    finishedBetween: async () => [],
    create: async ({ circleId, type, players, state }) => {
      g = { id: 'g', circleId, type, players, names: ['Ali', 'Veli'], state, turn: players[0], status: 'active', winner: null, version: 1 };
      return 'g';
    },
    get: async () => structuredClone(g),
    save: async (n) => {
      if (n.version !== g.version) return false;
      g = { ...n, version: n.version + 1 };
      return true;
    },
  };
  const circles = { sharedCircle: async (_a, b) => (['a', 'b'].includes(b) ? 'c' : null), members: async () => [{ userId: 'a' }, { userId: 'b' }] };
  const uc = makeGameUseCases({ games, circles, prefs: makePrefs() });
  await assert.rejects(uc.create('a', { type: 'chess', friend: 'x' }), DomainError);
  await assert.rejects(uc.create('a', { type: 'toString', friend: 'b' }), DomainError);
  await uc.create('a', { type: 'chess', friend: 'b' });
  assert.equal((await uc.get('b', 'g')).circleId, 'c'); // Yeniden Oyna ayni grupta acilsin
  await assert.rejects(uc.get('x', 'g'), DomainError);
  await assert.rejects(uc.move('b', 'g', { from: 'e7', to: 'e5' }), DomainError);
  assert.equal((await uc.move('a', 'g', { from: 'e2', to: 'e4' })).myTurn, false);
  assert.equal((await uc.resign('b', 'g')).result, 'lost');
  assert.equal((await uc.get('a', 'g')).result, 'won');
});

test('oyunlar kapaliysa yeni oyun acilamaz, suren oyuna girilmez; acinca kaldigi yerden surer', async () => {
  let current = null;
  let created = 0;
  const games = { findActive: async () => current, create: async () => `g${++created}` };
  const circles = { sharedCircle: async (_a, b) => (['a', 'b'].includes(b) ? 'c' : null), members: async () => [{ userId: 'a', name: 'Ali' }, { userId: 'b', name: 'Banu Ak' }] };
  const prefs = makePrefs();
  const uc = makeGameUseCases({ games, circles, prefs });
  const start = (from, friend) => uc.create(from, { type: 'chess', friend });
  const conflict = (e) => e.code === 'CONFLICT';

  await prefs.merge('b', { modGames: false });
  await assert.rejects(start('a', 'b'), (e) => conflict(e) && e.message.includes('Banu'));
  await assert.rejects(start('a', 'b'), conflict); // tekrar denemek de acmaz
  await assert.rejects(start('b', 'a'), conflict); // kapatan kisi de acamaz
  assert.equal(created, 0);
  current = 'suren';
  await assert.rejects(start('a', 'b'), conflict);
  await prefs.merge('b', { modGames: true });
  assert.equal((await start('a', 'b')).id, 'suren');
  current = null;
  assert.equal((await start('a', 'b')).id, 'g1');
});

test('gizli kelime: 4-7 harf, en az 150 kelime, harfler ve uzunluklar dogru', () => {
  assert.ok(WORDS.length >= 150);
  assert.equal(new Set(WORDS).size, WORDS.length); // tekrar yok
  for (const n of LENGTHS) {
    const list = WORDS_BY_LENGTH[n];
    assert.ok(list.length >= 30, `${n} harfli kelime az: ${list.length}`);
    for (const w of list) assert.match(w, new RegExp(`^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ]{${n}}$`), `${w} ${n} harfli değil`);
  }
  const s = word.create({ length: 7, solo: true });
  assert.deepEqual([s.answer.length, s.max], [7, SOLO_GUESSES]);
  assert.equal(word.create({ length: '4' }).answer.length, 4);
  assert.equal(word.create().max, MAX_GUESSES);
  assert.throws(() => word.create({ length: 3 }), DomainError);
  assert.throws(() => word.create({ length: 8 }), DomainError);

  const four = { answer: 'ELMA', guesses: [], max: SOLO_GUESSES };
  assert.throws(() => word.move(four, 0, { guess: 'KALEM' }), DomainError); // uzunluk tutmuyor
  assert.deepEqual(word.move(four, 0, { guess: 'alem' }).state.guesses[0].marks, ['other', 'here', 'other', 'other']);
  assert.equal(word.view(four, 0, { active: true }).length, 4);
});

test('tek basina gizli kelime: grup gerekmez, 6 hak, kisisel istatistik', async () => {
  const rows = new Map();
  let n = 0;
  const games = {
    findActiveSolo: async (type, u) => [...rows.values()].find((g) => g.type === type && g.players[0] === u && g.players[1] === null && g.status === 'active')?.id ?? null,
    create: async ({ circleId, type, players, state }) => {
      const id = `g${++n}`;
      rows.set(id, { id, circleId, type, players, names: ['Ali', null], state, turn: players[0], status: 'active', winner: null, version: 1 });
      return id;
    },
    get: async (id) => structuredClone(rows.get(id) ?? null),
    save: async (g) => {
      if (rows.get(g.id).version !== g.version) return false;
      rows.set(g.id, { ...g, version: g.version + 1 });
      return true;
    },
    soloResults: async (u) => [...rows.values()].filter((g) => g.players[0] === u && g.players[1] === null && g.status === 'finished').map((g) => g.winner === u),
    listFor: async (u) => [...rows.values()].filter((g) => g.players.includes(u)),
  };
  const circles = { sharedCircle: async () => null, members: async () => [] }; // grubu yok
  const prefs = makePrefs();
  await prefs.merge('a', { modGames: false }); // arkadas oyunlari kapali olsa da tek basina oynanir
  const uc = makeGameUseCases({ games, circles, prefs });

  await assert.rejects(uc.create('a', { type: 'chess', solo: true }), DomainError); // satranc tek kisilik degil
  await assert.rejects(uc.create('a', { type: 'word', solo: true, length: 9 }), DomainError);
  const { id } = await uc.create('a', { type: 'word', solo: true, length: 4 });
  assert.equal((await uc.create('a', { type: 'word', solo: true, length: 4 })).id, id); // suren oyuna devam
  rows.get(id).state.answer = 'ELMA';

  let g = await uc.get('a', id);
  assert.deepEqual([g.solo, g.friend, g.myTurn, g.view.left, g.score], [true, null, true, SOLO_GUESSES, null]);
  for (const guess of ['KAPI', 'MASA', 'OKUL', 'KEDİ', 'KUZU']) g = await uc.move('a', id, { guess });
  assert.equal(g.myTurn, true); // sira hep oyuncuda
  g = await uc.move('a', id, { guess: 'AYVA' });
  assert.deepEqual([g.active, g.result], [false, 'lost']);
  await assert.rejects(uc.get('b', id), DomainError);

  const w = await uc.create('a', { type: 'word', solo: true, length: 5 });
  rows.get(w.id).state.answer = 'DENİZ';
  g = await uc.move('a', w.id, { guess: 'deniz' });
  assert.equal(g.result, 'won');
  assert.deepEqual(g.stats, { played: 2, won: 1, streak: 1, best: 1 });

  // Yeni uzunluk secilirse suren oyun kapanir (kaybedilmis sayilir), yenisi acilir
  const a = await uc.create('a', { type: 'word', solo: true, length: 6 });
  const b = await uc.create('a', { type: 'word', solo: true, length: 7 });
  assert.notEqual(a.id, b.id);
  assert.equal(rows.get(a.id).status, 'finished');
  assert.deepEqual((await uc.solo('a')).stats, { played: 3, won: 1, streak: 0, best: 1 });
  assert.equal((await uc.solo('a')).active.id, b.id);
  assert.deepEqual(await uc.list('a'), []); // tek kisilik oyunlar arkadas listesinde gorunmez
});

test('tek basina istatistik: seri ve en iyi seri', () => {
  assert.deepEqual(soloStats([]), { played: 0, won: 0, streak: 0, best: 0 });
  assert.deepEqual(soloStats([true, true, false, true, true, true]), { played: 6, won: 5, streak: 3, best: 3 });
  assert.deepEqual(soloStats([true, true, true, false]), { played: 4, won: 3, streak: 0, best: 3 });
});
