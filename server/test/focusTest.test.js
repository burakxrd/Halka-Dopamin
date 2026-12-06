import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FocusTest } from '../src/domain/FocusTest.js';
import { makeFocusTestUseCases } from '../src/application/focusTest/focusTestUseCases.js';

const code = (c) => (e) => e.code === c;

test('odak testi puani: PVT-B esikleri (kopma >= 355 ms)', () => {
  const rts = [...Array(36).fill(250), 355, 400, 600, 1200]; // 40 uyaran, 4 kopma
  const r = FocusTest.score({ rts, falseStarts: 2 });
  assert.equal(r.lapses, 4);
  assert.equal(r.stimuli, 40);
  assert.equal(r.medianRt, 250);
  assert.equal(r.score, Math.round((1 - 6 / 42) * 100)); // 86
  assert.throws(() => FocusTest.score({ rts: [250, 260], falseStarts: 0 }), code('VALIDATION')); // eksik test
  assert.throws(() => FocusTest.score({ rts: Array(20).fill(50), falseStarts: 0 }), code('VALIDATION')); // < 100 ms erken basmadir
  assert.throws(() => FocusTest.score({ rts: Array(20).fill(300), falseStarts: -1 }), code('VALIDATION'));
});

const fakeRepo = () => {
  const rows = [];
  return {
    rows,
    async create(userId, day, t) {
      if (rows.some((r) => r.userId === userId && r.day === day)) return false;
      rows.push({ userId, day, ...t });
      return true;
    },
    async recent(userId, limit) {
      return rows.filter((r) => r.userId === userId).sort((a, b) => b.day.localeCompare(a.day)).slice(0, limit);
    },
  };
};

// Saat dilimini sabitlemek yerine "bugun"u pazar ya da cumartesi olan bir saat dilimi bulunur
const tzWhere = (wantSunday) => {
  for (const tz of ['UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Tokyo', 'America/New_York']) {
    const d = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
    if ((new Date(d + 'T00:00:00Z').getUTCDay() === 0) === wantSunday) return tz;
  }
  return null;
};

test('odak testi: yalnizca pazar, haftada bir', async (t) => {
  const rts = Array(40).fill(260);
  const sunday = tzWhere(true);
  const other = tzWhere(false);

  if (other) {
    const uc = makeFocusTestUseCases({ focusTests: fakeRepo(), timezone: other });
    assert.equal((await uc.status('u1')).available, false);
    await assert.rejects(uc.submit('u1', { rts, falseStarts: 0 }), code('VALIDATION'));
  }
  if (!sunday) return t.skip('su an hicbir saat diliminde pazar degil');
  const repo = fakeRepo();
  repo.rows.push({ userId: 'u1', day: '2000-01-02', score: 70, medianRt: 300, lapses: 5, falseStarts: 1, stimuli: 40 });
  const uc = makeFocusTestUseCases({ focusTests: repo, timezone: sunday });
  const before = await uc.status('u1');
  assert.equal(before.available, true);
  assert.equal(before.done, null);
  assert.equal(before.previous.score, 70);
  const after = await uc.submit('u1', { rts, falseStarts: 0 });
  assert.equal(after.done.score, 100);
  assert.equal(after.previous.score, 70);
  await assert.rejects(uc.submit('u1', { rts, falseStarts: 0 }), code('VALIDATION')); // ayni gun ikinci kez
});
