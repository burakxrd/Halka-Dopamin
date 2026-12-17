import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Payment, PAYMENT_LIMIT, dueIn, nextDue, daysLeft } from '../src/domain/Payment.js';
import { makePaymentUseCases } from '../src/application/payments/paymentUseCases.js';
import { makePaymentNotifier } from '../src/application/payments/paymentNotifier.js';
import { TZ } from './fakes.js';

const code = (c) => (e) => e.code === c;
const ok = { name: '  Kira ', amount: 12000, day: 1, kind: 'rent' };

function makePayments() {
  const rows = new Map();
  let n = 0;
  return {
    rows,
    list: async (userId) => [...rows.values()].filter((p) => p.userId === userId),
    create: async (userId, d, max) => {
      const mine = [...rows.values()].filter((p) => p.userId === userId);
      if (mine.length >= max) return null;
      if (mine.some((p) => p.name.toLowerCase() === d.name.toLowerCase())) throw Object.assign(new Error('dup'), { code: '23505' });
      const id = `p${++n}`;
      rows.set(id, { id, userId, ...d });
      return id;
    },
    update: async (userId, id, d) => rows.get(id)?.userId === userId && Boolean(Object.assign(rows.get(id), d)),
    remove: async (userId, id) => rows.get(id)?.userId === userId && rows.delete(id),
    claimDue: async (now, limit, nextFn) => {
      const due = [...rows.values()].filter((p) => p.nextNotifyAt && p.nextNotifyAt <= now).slice(0, limit);
      for (const p of due) p.nextNotifyAt = nextFn(p);
      return due.map((p) => ({ ...p }));
    },
  };
}

test('odeme: dogrulama kurallari', () => {
  assert.deepEqual(Payment.validate(ok), { name: 'Kira', amount: 12000, day: 1, kind: 'rent', service: null, category: null, leads: [3, 1, 0] });
  const bad = (patch) => assert.throws(() => Payment.validate({ ...ok, ...patch }), code('VALIDATION'));
  bad({ name: '  ' });
  bad({ name: 'x'.repeat(41) });
  bad({ amount: -1 });
  bad({ amount: '5' });
  bad({ amount: 10_000_001 });
  bad({ day: 0 });
  bad({ day: 32 });
  bad({ day: 1.5 });
  bad({ kind: 'abc' });
  bad({ leads: [5] });
  bad({ leads: [1, 1] });
  bad({ kind: 'subscription' }); // kategori sart
  bad({ kind: 'subscription', category: 'ai', service: 'bilinmeyen' });
  assert.equal(Payment.validate({ ...ok, name: 'x'.repeat(40) }).name.length, 40);
  const sub = Payment.validate({ name: 'Netflix', amount: 229.999, day: 15, kind: 'subscription', category: 'entertainment', service: 'netflix', leads: [] });
  assert.deepEqual([sub.amount, sub.service, sub.leads], [230, 'netflix', []]);
  assert.equal(Payment.validate({ ...ok, service: 'netflix', category: 'ai' }).service, null); // abonelik disinda yok sayilir
});

test('odeme: ayin gunu kisa aylarda son gune iner, sonraki gun hesabi', () => {
  assert.equal(dueIn(31, '2026-02-10'), '2026-02-28');
  assert.equal(nextDue(15, '2026-12-17'), '2027-01-15');
  assert.equal(nextDue(17, '2026-12-17'), '2026-12-17');
  assert.equal(nextDue(31, '2026-01-31'), '2026-01-31');
  assert.equal(nextDue(30, '2026-01-31'), '2026-02-28');
  assert.equal(daysLeft(18, '2026-12-17'), 1);
});

test('odeme: bildirim zamani yerel 09.00, gecmis asamalar atlanir', () => {
  const p = { day: 20, leads: [3, 1, 0] };
  const at = (iso) => new Date(iso);
  assert.deepEqual(Payment.nextNotifyAt(p, at('2026-12-10T10:00:00Z'), TZ), at('2026-12-17T06:00:00Z')); // 17 Aralik 09.00 (UTC+3)
  assert.deepEqual(Payment.nextNotifyAt(p, at('2026-12-17T06:00:00Z'), TZ), at('2026-12-19T06:00:00Z'));
  assert.deepEqual(Payment.nextNotifyAt(p, at('2026-12-20T06:00:00Z'), TZ), at('2027-01-17T06:00:00Z')); // sonraki ay
  assert.equal(Payment.nextNotifyAt({ day: 5, leads: [] }, at('2026-12-10T10:00:00Z'), TZ), null);
  assert.deepEqual(Payment.nextNotifyAt({ day: 1, leads: [3] }, at('2026-12-30T10:00:00Z'), TZ), at('2027-01-29T06:00:00Z')); // ay basi odeme, onceki ayda haber
});

test('odeme: kullanici basina en fazla PAYMENT_LIMIT, ayni ad ikinci kez olmaz', async () => {
  const uc = makePaymentUseCases({ payments: makePayments(), timezone: TZ });
  for (let i = 0; i < PAYMENT_LIMIT; i++) await uc.create('u1', { ...ok, name: `Kalem ${i}` });
  await assert.rejects(uc.create('u1', { ...ok, name: 'Fazla' }), code('TOO_MANY')); // N+1
  await uc.create('u2', ok); // baska kullanicinin sayaci ayri
  await assert.rejects(uc.create('u2', { ...ok, name: 'KIRA' }), code('CONFLICT')); // tekrarlanan istek
});

test('odeme: liste siradaki odemeye gore, baskasinin odemesi duzenlenemez ya da silinemez', async () => {
  const uc = makePaymentUseCases({ payments: makePayments(), timezone: TZ });
  const { id } = await uc.create('u1', ok);
  await uc.create('u1', { ...ok, name: 'Bugun', day: new Date().getUTCDate() });
  const { payments, today } = await uc.list('u1');
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(payments.length, 2);
  assert.ok(payments[0].daysLeft <= payments[1].daysLeft);
  await assert.rejects(uc.update('u2', id, ok), code('NOT_FOUND'));
  await assert.rejects(uc.remove('u2', id), code('NOT_FOUND'));
  await uc.update('u1', id, { ...ok, amount: 13000 });
  await uc.remove('u1', id);
  await assert.rejects(uc.remove('u1', id), code('NOT_FOUND'));
});

test('odeme bildirimi: vakti gelen bir kez gider, kapatan kisiye gitmez', async () => {
  const repo = makePayments();
  const uc = makePaymentUseCases({ payments: repo, timezone: TZ });
  await uc.create('u1', { ...ok, name: 'A', day: 20 });
  await uc.create('u2', { ...ok, name: 'B', day: 20 });
  for (const p of repo.rows.values()) p.nextNotifyAt = new Date('2026-12-17T06:00:00Z');
  const sent = [];
  const push = { send: async (userId, n) => sent.push([userId, n]) };
  const prefs = { get: async (id) => (id === 'u2' ? { notifPayment: false } : {}) };
  const notify = makePaymentNotifier({ payments: repo, push, prefs, timezone: TZ });
  const now = new Date('2026-12-17T06:01:00Z');
  await notify(now);
  await notify(now); // ikinci tarama ayni bildirimi tekrar gondermez
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], 'u1');
  assert.equal(sent[0][1].title, 'Ödemeye 3 gün var');
  assert.equal(sent[0][1].url, '/odemeler');
});
