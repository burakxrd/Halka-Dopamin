import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Reminder, REMINDER_LIMIT, REMINDER_TEXT_MAX } from '../src/domain/Reminder.js';
import { makeReminderUseCases } from '../src/application/reminders/reminderUseCases.js';
import { makeReminderNotifier } from '../src/application/reminders/reminderNotifier.js';
import { TZ } from './fakes.js';

const code = (c) => (e) => e.code === c;
const NOW = new Date('2026-12-12T10:00:00Z'); // Istanbul 13:00
const at = (iso) => new Date(iso);
const MIN = 60_000;

function makeReminders() {
  const rows = new Map();
  let n = 0;
  return {
    rows,
    list: async (userId) => [...rows.values()].filter((r) => r.userId === userId),
    create: async (userId, d, max) => {
      if ([...rows.values()].filter((r) => r.userId === userId).length >= max) return null;
      const id = `r${++n}`;
      rows.set(id, { id, userId, seenAt: null, ...d });
      return id;
    },
    update: async (userId, id, d) => rows.get(id)?.userId === userId && Boolean(Object.assign(rows.get(id), d, { seenAt: null })),
    markSeen: async (userId, id, seenAt) => {
      const r = rows.get(id);
      if (r?.userId !== userId || !r.daily) return false;
      if (!r.seenAt || r.seenAt < seenAt) r.seenAt = seenAt;
      return true;
    },
    remove: async (userId, id) => rows.get(id)?.userId === userId && rows.delete(id),
    claimDue: async (now, _leads, limit) => {
      const due = [...rows.values()].filter((r) => r.nextNotifyAt && r.nextNotifyAt <= now).slice(0, limit);
      for (const r of due) r.nextNotifyAt = Reminder.nextNotifyAt(r.remindAt, now, r.daily);
      return due.map((r) => ({ ...r }));
    },
  };
}

test('hatirlatici: metin ve zaman kurallari', () => {
  const ok = { text: '  Annemi   ara ', remindAt: '2026-12-12T18:00:00.000Z' };
  assert.deepEqual(Reminder.validate(ok, NOW), { text: 'Annemi ara', remindAt: at('2026-12-12T18:00:00Z'), daily: false });
  assert.equal(Reminder.validate({ ...ok, daily: true }, NOW).daily, true);
  const bad = (patch) => assert.throws(() => Reminder.validate({ ...ok, ...patch }, NOW), code('VALIDATION'));
  bad({ text: '   ' });
  bad({ text: 5 });
  bad({ text: 'x'.repeat(REMINDER_TEXT_MAX + 1) });
  assert.equal(Reminder.validate({ ...ok, text: '😀'.repeat(REMINDER_TEXT_MAX) }, NOW).text.length, REMINDER_TEXT_MAX * 2); // emoji tek karakter sayilir
  bad({ daily: 'evet' });
  bad({ remindAt: 'yarin' });
  bad({ remindAt: undefined });
  bad({ remindAt: '2026-12-12T09:59:00.000Z' }); // gecmis
  bad({ remindAt: '2028-12-12T09:59:00.000Z' }); // cok ileri
});

test('hatirlatici: bildirim 1 gun once, 1 saat once ve vaktinde; gecmis asamalar atlanir', () => {
  const t = at('2026-12-15T10:00:00Z');
  assert.deepEqual(Reminder.nextNotifyAt(t, NOW), at('2026-12-14T10:00:00Z'));
  assert.deepEqual(Reminder.nextNotifyAt(t, at('2026-12-14T10:00:00Z')), at('2026-12-15T09:00:00Z'));
  assert.deepEqual(Reminder.nextNotifyAt(t, at('2026-12-15T09:00:00Z')), t);
  assert.equal(Reminder.nextNotifyAt(t, t), null);
});

test('hatirlatici: kullanici basina en fazla REMINDER_LIMIT; baskasininki degistirilemez', async () => {
  const reminders = makeReminders();
  const uc = makeReminderUseCases({ reminders });
  const remindAt = new Date(Date.now() + 5 * 60 * MIN).toISOString();
  for (let i = 0; i < REMINDER_LIMIT; i++) await uc.create('u', { text: `H${i}`, remindAt });
  await assert.rejects(uc.create('u', { text: 'Fazla', remindAt }), code('TOO_MANY'));
  const { id } = await uc.create('v', { text: 'Baskasi', remindAt });
  await assert.rejects(uc.update('u', id, { text: 'Sizma', remindAt }), code('NOT_FOUND'));
  await assert.rejects(uc.remove('u', id), code('NOT_FOUND'));
  await uc.remove('v', id);
  assert.equal((await uc.list('v')).reminders.length, 0);
});

test('hatirlatici: zamani degisince bildirimler yeniden planlanir', async () => {
  const reminders = makeReminders();
  const uc = makeReminderUseCases({ reminders });
  const { id } = await uc.create('u', { text: 'Fatura', remindAt: new Date(Date.now() + 30 * MIN).toISOString() });
  const row = reminders.rows.get(id);
  assert.equal(+row.nextNotifyAt, +row.remindAt); // 1 saatten yakin: yalnizca vaktinde
  await uc.update('u', id, { text: 'Fatura', remindAt: new Date(Date.now() + 180 * MIN).toISOString() });
  assert.equal(+row.remindAt - +row.nextNotifyAt, 60 * MIN);
});

test('hatirlatici bildirimi: her asama bir kez gider, biri hata verirse digerleri gider', async () => {
  const reminders = makeReminders();
  const sent = [];
  const push = { send: async (to, p) => { if (to === 'bozuk') throw new Error('ag'); sent.push([to, p.title, p.body]); } };
  const tick = makeReminderNotifier({ reminders, push, timezone: TZ });
  const remindAt = at('2026-12-13T11:00:00Z'); // Istanbul 14:00
  for (const u of ['bozuk', 'u']) await reminders.create(u, { text: 'Dişçi', remindAt, nextNotifyAt: Reminder.nextNotifyAt(remindAt, NOW) }, 20);
  await tick(NOW);
  assert.equal(sent.length, 0);
  for (const t of ['2026-12-12T11:00:10Z', '2026-12-12T11:00:40Z', '2026-12-13T10:00:10Z', '2026-12-13T11:00:05Z', '2026-12-13T11:30:00Z']) await tick(at(t));
  assert.deepEqual(sent, [
    ['u', 'Hatırlatma · yarın 14:00', 'Dişçi'],
    ['u', 'Hatırlatma · 1 saat sonra', 'Dişçi'],
    ['u', 'Hatırlatma', 'Dişçi'],
  ]);
});

test('hatirlatici bildirimi: izni kapatan kisiye gitmez, digerlerine gider', async () => {
  const reminders = makeReminders();
  const sent = [];
  const prefs = { get: async (userId) => (userId === 'kapali' ? { notifReminder: false } : {}) };
  const tick = makeReminderNotifier({ reminders, prefs, push: { send: async (to) => sent.push(to) }, timezone: TZ });
  const remindAt = at('2026-12-13T11:00:00Z');
  for (const u of ['kapali', 'u']) await reminders.create(u, { text: 'Dişçi', remindAt, nextNotifyAt: Reminder.nextNotifyAt(remindAt, NOW) }, 20);
  await tick(at('2026-12-12T11:00:10Z'));
  assert.deepEqual(sent, ['u']);
});

test('her gun: bildirim yalnizca vaktinde gider ve ertesi gune kurulur', async () => {
  const reminders = makeReminders();
  const sent = [];
  const tick = makeReminderNotifier({ reminders, push: { send: async (_to, p) => sent.push(p.title) }, timezone: TZ });
  const remindAt = at('2026-12-13T06:00:00Z'); // Istanbul 09:00
  await reminders.create('u', { text: 'İlaç', remindAt, daily: true, nextNotifyAt: Reminder.nextNotifyAt(remindAt, NOW, true) }, 20);
  // 1 gun ve 1 saat once bildirim yok; ayni gun ikinci kez gitmez
  for (const t of ['2026-12-12T10:30:00Z', '2026-12-13T05:00:10Z']) await tick(at(t));
  assert.equal(sent.length, 0);
  for (const t of ['2026-12-13T06:00:05Z', '2026-12-13T06:00:35Z', '2026-12-13T20:00:00Z']) await tick(at(t));
  assert.deepEqual(sent, ['Hatırlatma']);
  await tick(at('2026-12-14T06:00:05Z'));
  assert.equal(sent.length, 2);
  // Sunucu gunlerce kapali kalsa da birikenler degil tek bildirim gider
  await tick(at('2026-12-18T07:00:00Z'));
  assert.equal(sent.length, 3);
  assert.deepEqual([...reminders.rows.values()][0].nextNotifyAt, at('2026-12-19T06:00:00Z'));
});

test('her gun: gorulmeyen son hatirlatma gosterilir, gorulunce siradaki gune gecer', () => {
  const t = at('2026-12-13T06:00:00Z');
  const cur = (seen, now) => Reminder.occurrence({ remindAt: t, daily: true, seenAt: seen && at(seen) }, at(now));
  assert.deepEqual(cur(null, '2026-12-12T10:00:00Z'), t); // ilk gun gelmedi
  assert.deepEqual(cur(null, '2026-12-13T06:00:00Z'), t); // tam vakti
  assert.deepEqual(cur(null, '2026-12-16T08:00:00Z'), at('2026-12-16T06:00:00Z')); // biriken gunler tek hatirlatma
  assert.deepEqual(cur('2026-12-13T06:00:00Z', '2026-12-13T06:01:00Z'), at('2026-12-14T06:00:00Z'));
  assert.deepEqual(cur('2026-12-13T06:00:00Z', '2026-12-13T05:59:00Z'), at('2026-12-14T06:00:00Z')); // cihaz saati ileride
  assert.deepEqual(cur('2026-12-13T06:00:00Z', '2026-12-14T06:00:00Z'), at('2026-12-14T06:00:00Z'));
  assert.deepEqual(Reminder.occurrence({ remindAt: t, daily: false, seenAt: null }, at('2026-12-16T08:00:00Z')), t);
});

test('her gun: kapatinca silinmez; tekrar istek ve baskasi etkilemez, liste siradakine gore sirali', async () => {
  const reminders = makeReminders();
  const uc = makeReminderUseCases({ reminders });
  const now = Date.now();
  const past = new Date(now - 60 * MIN);
  const id = await reminders.create('u', { text: 'İlaç', remindAt: past, daily: true, nextNotifyAt: null }, 20);
  const one = await uc.create('u', { text: 'Tek', remindAt: new Date(now + 60 * MIN).toISOString() });
  const shown = (await uc.list('u')).reminders[0];
  assert.deepEqual([shown.id, shown.daily, shown.remindAt], [id, true, past.toISOString()]);
  await uc.markSeen('u', id, { remindAt: shown.remindAt });
  await uc.markSeen('u', id, { remindAt: shown.remindAt });
  const { reminders: after } = await uc.list('u');
  assert.deepEqual(after.map((r) => r.id), [one.id, id]);
  assert.equal(Date.parse(after[1].remindAt) - past, 24 * 60 * MIN);
  await assert.rejects(uc.markSeen('v', id, { remindAt: shown.remindAt }), code('NOT_FOUND'));
  await assert.rejects(uc.markSeen('u', one.id, { remindAt: shown.remindAt }), code('NOT_FOUND')); // tek seferlik
  await assert.rejects(uc.markSeen('u', id, {}), code('VALIDATION'));
  await assert.rejects(uc.markSeen('u', id, { remindAt: new Date(now + 48 * 60 * MIN).toISOString() }), code('VALIDATION'));
});
