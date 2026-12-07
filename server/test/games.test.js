import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chess } from '../src/domain/games/chess.js';
import { pairs } from '../src/domain/games/pairs.js';
import { MAX_GUESSES, WORDS, compare, word } from '../src/domain/games/word.js';
import { makeGameUseCases } from '../src/application/games/gameUseCases.js';
import { DomainError } from '../src/domain/errors.js';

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
    create: async ({ type, players, state }) => {
      g = { id: 'g', type, players, names: ['Ali', 'Veli'], state, turn: players[0], status: 'active', winner: null, version: 1 };
      return 'g';
    },
    get: async () => structuredClone(g),
    save: async (n) => {
      if (n.version !== g.version) return false;
      g = { ...n, version: n.version + 1 };
      return true;
    },
  };
  const circles = { membershipOf: async () => ({ circleId: 'c' }), members: async () => [{ userId: 'a' }, { userId: 'b' }] };
  const uc = makeGameUseCases({ games, circles });
  await assert.rejects(uc.create('a', { type: 'chess', friend: 'x' }), DomainError);
  await assert.rejects(uc.create('a', { type: 'toString', friend: 'b' }), DomainError);
  await uc.create('a', { type: 'chess', friend: 'b' });
  await assert.rejects(uc.get('x', 'g'), DomainError);
  await assert.rejects(uc.move('b', 'g', { from: 'e7', to: 'e5' }), DomainError);
  assert.equal((await uc.move('a', 'g', { from: 'e2', to: 'e4' })).myTurn, false);
  assert.equal((await uc.resign('b', 'g')).result, 'lost');
  assert.equal((await uc.get('a', 'g')).result, 'won');
});
