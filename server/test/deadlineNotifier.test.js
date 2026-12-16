// Proje son gunu: sayacin saydigi an ve 3 gun / 1 gun / son gun bildirimleri
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDeadlineNotifier } from '../src/application/circle/deadlineNotifier.js';
import { Activity, DEADLINE_LEADS } from '../src/domain/Activity.js';
import { addDays, endOfDay, hourIn } from '../src/domain/dates.js';
import { TZ } from './fakes.js';

const at = (iso) => new Date(iso);

test('gunun bitisi: saat dilimine ve yaz saatine gore ertesi gunun 00.00 ani', () => {
  assert.equal(endOfDay('2026-12-19', TZ).toISOString(), '2026-12-19T21:00:00.000Z');
  assert.equal(endOfDay('2026-12-31', 'UTC').toISOString(), '2027-01-01T00:00:00.000Z');
  assert.equal(endOfDay('2026-03-28', 'Europe/Berlin').toISOString(), '2026-03-28T23:00:00.000Z'); // yaz saati 29 Mart 02.00'de baslar
  assert.equal(endOfDay('2026-03-29', 'Europe/Berlin').toISOString(), '2026-03-29T22:00:00.000Z');
  assert.equal(hourIn(TZ, at('2026-12-16T21:30:00Z')), 0); // gece yarisi 24 degil 0
});

test('bildirim yazisi kalan gune gore degisir', () => {
  const p = { title: 'Okul gezisi', endsOn: '2026-12-19', group: 'Ekip' };
  assert.deepEqual(Activity.deadlineNotice({ ...p, lead: 3 }), { title: 'Son güne 3 gün kaldı: Okul gezisi', body: 'Ekip · bitiş 19.12.2026' });
  assert.equal(Activity.deadlineNotice({ ...p, lead: 1 }).title, 'Yarın son gün: Okul gezisi');
  assert.deepEqual(Activity.deadlineNotice({ ...p, lead: 0, group: null }), { title: 'Bugün son gün: Okul gezisi', body: 'bitiş 19.12.2026' });
});

// claimDeadlines'in sozlesmesi: proje + tarih + asama bir kez
const makeActivities = (projects, people = { g: ['a', 'b'] }, prefs = {}) => {
  const claimed = new Set();
  return {
    claimDeadlines: async (today, leads, _tz, limit) => {
      const out = [];
      for (const p of projects)
        for (const lead of leads) {
          const k = `${p.id}|${p.endsOn}|${lead}`;
          if (p.endsOn === addDays(today, lead) && !claimed.has(k) && out.length < limit) {
            claimed.add(k);
            out.push({ ...p, lead });
          }
        }
      return out;
    },
    deadlinePeople: async (circleId) => people[circleId].map((userId) => ({ userId, prefs: prefs[userId] ?? {} })),
  };
};
const project = { id: 'p', title: 'Sunum', circleId: 'g', group: 'Ekip', isClass: false, endsOn: '2026-12-19' };

test('3 gun, 1 gun ve son gun birer kez; gece gonderilmez; tarih uzarsa yeniden', async () => {
  const p = { ...project };
  const sent = [];
  const tick = makeDeadlineNotifier({ activities: makeActivities([p]), push: { send: async (to, n) => sent.push(`${to}:${n.title}`) }, timezone: TZ });
  for (let day = '2026-12-14'; day <= '2026-12-20'; day = addDays(day, 1))
    for (const hour of ['05:59', '06:00', '12:00', '17:59', '18:00']) await tick(at(`${day}T${hour}:00Z`)); // Istanbul 08.59, 09.00, 15.00, 20.59, 21.00
  assert.deepEqual(sent.filter((x) => x.startsWith('a')), ['a:Son güne 3 gün kaldı: Sunum', 'a:Yarın son gün: Sunum', 'a:Bugün son gün: Sunum']);
  assert.equal(sent.length, DEADLINE_LEADS.length * 2);
  sent.length = 0;
  p.endsOn = '2026-12-23';
  await tick(at('2026-12-20T05:59:00Z'));
  assert.equal(sent.length, 0);
  await tick(at('2026-12-20T06:00:00Z'));
  assert.equal(sent.length, 2);
});

test('bildirimi kapatana ve salt okunur gruba gitmez; biri hata verirse digerine gider', async (t) => {
  t.mock.method(console, 'error', () => {});
  const projects = [project, { ...project, id: 'k', circleId: 'kapali', isClass: true }, { ...project, id: 'y', circleId: 'acik', isClass: true }];
  const people = { g: ['bozuk', 'a', 'kapatan', 'eski'], kapali: ['x'], acik: ['y'] };
  const activities = makeActivities(projects, people, { kapatan: { notifDeadline: false }, eski: { notifCircle: false } });
  const sent = [];
  const push = { send: async (to, _n, opts) => (to === 'bozuk' ? Promise.reject(new Error('abonelik yok')) : sent.push([to, opts.ttl > 3600])) };
  await makeDeadlineNotifier({ activities, classes: { isOpen: async (id) => id === 'acik' }, push, timezone: TZ })(at('2026-12-18T09:00:00Z'));
  assert.deepEqual(sent, [['a', true], ['y', true]]);
});
