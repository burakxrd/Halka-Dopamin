// Odak seansi dogrulamasi: sure planlanandan ve gecen zamandan fazla olamaz; ayni seans iki kez sayilmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FocusSession } from '../src/domain/FocusSession.js';
import { makeLogFocusSession } from '../src/application/focus/focusUseCases.js';

const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
const bad = (e) => e.code === 'VALIDATION';

test('odak: sure planlanandan ve gecen zamandan fazla olamaz', () => {
  assert.equal(FocusSession.validate({ plannedMinutes: 25, actualMinutes: 25, startedAt: ago(25) }).actualMinutes, 25);
  assert.throws(() => FocusSession.validate({ plannedMinutes: 25, actualMinutes: 26, startedAt: ago(30) }), bad); // plandan fazla
  assert.throws(() => FocusSession.validate({ plannedMinutes: 50, actualMinutes: 50, startedAt: ago(10) }), bad); // gecen zamandan fazla
  assert.throws(() => FocusSession.validate({ plannedMinutes: 25, actualMinutes: 10, startedAt: ago(25 * 60) }), bad); // bir gunden eski
});

test('odak: kisa seans 5 dakika planlanabilir, listede olmayan sure reddedilir', () => {
  assert.equal(FocusSession.validate({ plannedMinutes: 5, actualMinutes: 5, startedAt: ago(5) }).plannedMinutes, 5);
  assert.throws(() => FocusSession.validate({ plannedMinutes: 5, actualMinutes: 6, startedAt: ago(6) }), bad); // plandan fazla
  assert.throws(() => FocusSession.validate({ plannedMinutes: 10, actualMinutes: 5, startedAt: ago(5) }), bad); // listede yok
});

test('odak: ayni seans ikinci kez gelirse ayni kayit doner', async () => {
  const rows = new Map();
  const focus = {
    create: async (s) => {
      const k = `${s.userId}|${s.startedAt.toISOString()}`;
      if (!rows.has(k)) rows.set(k, `id${rows.size + 1}`);
      return rows.get(k);
    },
  };
  const log = makeLogFocusSession({ focus });
  const s = { plannedMinutes: 25, actualMinutes: 25, startedAt: ago(25) };
  assert.deepEqual(await log('u', s), await log('u', s));
  assert.equal(rows.size, 1);
});
