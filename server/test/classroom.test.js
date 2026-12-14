import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Classroom,
  CLASS_NAME_MAX,
  FREE_MAX_GROUPS,
  FREE_MAX_MEMBERS,
  GROUP_MAX_MEMBERS,
  MEMBER_MAX_GROUPS,
  OWNER_MAX_GROUPS,
} from '../src/domain/Classroom.js';
import { makeClassUseCases } from '../src/application/circle/classUseCases.js';
import { DomainError } from '../src/domain/errors.js';
import { TZ, makeClasses, makePackages } from './fakes.js';
import { makePackageUseCases } from '../src/application/packages/packageUseCases.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const bad = code('VALIDATION');
const tooMany = code('TOO_MANY');
const conflict = code('CONFLICT');
const forbidden = code('FORBIDDEN');
const notFound = code('NOT_FOUND');

// t ve t2'nin Grup Paketi acik; f paketsiz (ucretsiz plan); uyeler paketsiz katilir
const setup = () => {
  const paid = ['t', 't2'];
  const classes = makeClasses({ t: 'Ayşe Öğretmen', s1: 'Can Demir', s2: 'Ece', f: 'Fatma' }, new Set(), new Set(paid));
  const packages = makePackages(paid);
  const pkgs = makePackageUseCases({ packages });
  return { classes, packages, uc: makeClassUseCases({ classes, packages: pkgs, timezone: TZ }) };
};

test('grup: ad, tur, kod ve teslim tarihi kurallari', () => {
  assert.equal(Classroom.validateName({ name: '  9-A   Matematik ' }), '9-A Matematik');
  assert.throws(() => Classroom.validateName({ name: ' a ' }), bad);
  assert.equal(Classroom.validateName({ name: 'x'.repeat(CLASS_NAME_MAX) }).length, CLASS_NAME_MAX);
  assert.throws(() => Classroom.validateName({ name: 'x'.repeat(CLASS_NAME_MAX + 1) }), bad);

  assert.equal(Classroom.validateType(undefined), 'class'); // eski istemci tur gondermez
  assert.equal(Classroom.validateType('team'), 'team');
  assert.throws(() => Classroom.validateType('aile'), bad);

  const c = Classroom.newCode();
  assert.match(c, /^GRP-[A-Z2-9]{6}$/);
  const body = c.slice(4);
  assert.deepEqual(Classroom.codeCandidates(c.toLowerCase().replace('-', ' ')), [c, `SNF-${body}`]);
  assert.deepEqual(Classroom.codeCandidates(`SNF-${body}`), [c, `SNF-${body}`]); // eski sinif kodlari calisir
  assert.deepEqual(Classroom.codeCandidates(body), [c, `SNF-${body}`]);
  assert.equal(Classroom.codeCandidates('HLK-ABCDEF'), null); // arkadas daveti grup kodu degil
  assert.equal(Classroom.codeCandidates(''), null);

  assert.equal(Classroom.validateDue(null, '2026-12-14'), null);
  assert.equal(Classroom.validateDue('2026-12-14', '2026-12-14'), '2026-12-14');
  assert.throws(() => Classroom.validateDue('2026-12-13', '2026-12-14'), bad);
  assert.throws(() => Classroom.validateDue('2026-13-40', '2026-12-14'), bad);
});

test('grup: kuran yonetici olur; kodu yalnizca yoneticiler gorur', async () => {
  const { uc } = setup();
  const { id, code: c } = await uc.create('t', { name: '9-A Matematik', type: 'class' });
  const joined = await uc.join('s1', { code: c });
  assert.deepEqual(joined, { id, name: '9-A Matematik' });

  const asOwner = await uc.get('t', id);
  assert.equal(asOwner.role, 'teacher');
  assert.equal(asOwner.owner, true);
  assert.equal(asOwner.type, 'class');
  assert.equal(asOwner.code, c);
  assert.equal(asOwner.students, 1);
  assert.equal(asOwner.maxStudents, GROUP_MAX_MEMBERS);
  assert.deepEqual(asOwner.members.map((m) => [m.id, m.owner]), [['t', true], ['s1', false]]);

  const asMember = await uc.get('s1', id);
  assert.equal(asMember.role, 'student');
  assert.equal(asMember.owner, false);
  assert.equal(asMember.code, undefined);

  const mine = await uc.list('s1');
  assert.deepEqual(mine.classes.map((x) => [x.id, x.role, x.type, x.code]), [[id, 'student', 'class', undefined]]);
  assert.equal((await uc.list('t')).classes[0].code, c);
  await assert.rejects(uc.create('t', { name: 'Ekip', type: 'aile' }), bad);
  await assert.rejects(uc.get('yabanci', id), notFound);
});

test('paketsiz: grup kurulamaz; eskiden kurulmus 1 grup 10 uyeyle acik kalir (N ve N+1)', async () => {
  const { uc, classes } = setup();
  const before = await uc.list('f');
  assert.equal(before.canCreate, false);
  assert.deepEqual(before.plan, { paid: false, groups: 0, maxGroups: 0, maxMembers: FREE_MAX_MEMBERS });

  for (const type of ['class', 'team', 'course', 'community']) await assert.rejects(uc.create('f', { name: 'Koşucular', type }), forbidden);
  assert.equal(classes.allClasses.length, 0);

  // Kural gelmeden once ucretsiz kurulmus grup
  const c = 'GRP-ABCDEF';
  const id = await classes.create('f', { name: 'Pazartesi Koşucuları', code: c, type: 'community', shareReports: true }, FREE_MAX_GROUPS);

  for (let i = 0; i < FREE_MAX_MEMBERS; i++) await uc.join(`u${i}`, { code: c });
  assert.equal((await uc.get('f', id)).students, FREE_MAX_MEMBERS);
  assert.equal((await uc.get('f', id)).locked, false);
  await assert.rejects(uc.join('gec', { code: c }), tooMany);
});

test('grup paketi: 10 grup ve grup basina 100 uye (N ve N+1)', async () => {
  const { uc } = setup();
  assert.deepEqual((await uc.list('t')).plan, { paid: true, groups: 0, maxGroups: OWNER_MAX_GROUPS, maxMembers: GROUP_MAX_MEMBERS });
  const made = [];
  for (let i = 0; i < OWNER_MAX_GROUPS; i++) made.push(await uc.create('t', { name: `Ekip ${i}`, type: 'team' }));
  await assert.rejects(uc.create('t', { name: 'Bir fazla' }), tooMany);
  await uc.create('t2', { name: 'Ekip 0' }); // ayni ad baska kiside serbest

  const { id, code: c } = made[0];
  for (let i = 0; i < GROUP_MAX_MEMBERS; i++) await uc.join(`u${i}`, { code: c });
  assert.equal((await uc.get('t', id)).students, GROUP_MAX_MEMBERS);
  await assert.rejects(uc.join('gec', { code: c }), tooMany);
});

test('grup: bir kisi en fazla 10 grupta uye (N ve N+1); ayni gruba ikinci kez katilamaz', async () => {
  const { uc } = setup();
  const codes = [];
  for (let i = 0; i < MEMBER_MAX_GROUPS; i++) codes.push((await uc.create('t', { name: `Ders ${i}` })).code);
  codes.push((await uc.create('t2', { name: 'Ders 10' })).code);
  for (let i = 0; i < MEMBER_MAX_GROUPS; i++) await uc.join('s1', { code: codes[i] });
  await assert.rejects(uc.join('s1', { code: codes[MEMBER_MAX_GROUPS] }), tooMany);
  await assert.rejects(uc.join('s1', { code: codes[0] }), conflict); // tekrarlanan istek
  await assert.rejects(uc.join('t', { code: codes[0] }), conflict); // kuran kendi grubuna uye olamaz
  await assert.rejects(uc.join('s2', { code: 'GRP-AAAAAA' }), notFound);
  await assert.rejects(uc.join('s2', { code: 'bozuk' }), notFound);
  // Kendi kurdugu gruplar uyelik sinirina sayilmaz
  await uc.join('t', { code: codes[MEMBER_MAX_GROUPS] });
});

test('grup: kod yenilenince eskisi calismaz; uye yenileyemez', async () => {
  const { uc } = setup();
  const { id, code: old } = await uc.create('t', { name: '9-A' });
  await uc.join('s1', { code: old });
  await assert.rejects(uc.renewCode('s1', id), forbidden);
  const { code: fresh } = await uc.renewCode('t', id);
  assert.notEqual(fresh, old);
  await assert.rejects(uc.join('s2', { code: old }), notFound);
  await uc.join('s2', { code: fresh });
});

test('yoneticiler: kuran uyeyi yonetici yapar; yonetici grubu yonetir ama silemez', async () => {
  const { uc } = setup();
  const { id, code: c } = await uc.create('t', { name: 'Satış Ekibi', type: 'team' });
  await uc.join('s1', { code: c });
  await uc.join('s2', { code: c });
  await uc.join('s3', { code: c });

  await assert.rejects(uc.setRole('s1', id, 's2', { role: 'teacher' }), forbidden); // uye yetki veremez
  await uc.setRole('t', id, 's1', { role: 'teacher' });
  await uc.setRole('t', id, 's1', { role: 'teacher' }); // tekrar: sonuc ayni
  const asManager = await uc.get('s1', id);
  assert.equal(asManager.role, 'teacher');
  assert.equal(asManager.owner, false);
  assert.ok(asManager.code); // yonetici kodu gorur

  await assert.rejects(uc.setRole('s1', id, 's2', { role: 'teacher' }), forbidden); // yonetici yetki veremez
  await assert.rejects(uc.setRole('t', id, 't', { role: 'student' }), forbidden); // kuranin rolu degismez
  await assert.rejects(uc.setRole('t', id, 's2', { role: 'patron' }), bad);
  await assert.rejects(uc.setRole('t', id, 'yabanci', { role: 'teacher' }), notFound);

  await uc.renewCode('s1', id);
  await uc.removeStudent('s1', id, 's2');
  await uc.update('s1', id, { name: 'Satış Ekibi 2' });
  await assert.rejects(uc.removeStudent('s1', id, 't'), forbidden); // kuran cikarilamaz
  await assert.rejects(uc.remove('s1', id), forbidden); // grubu yalnizca kuran siler

  await uc.setRole('t', id, 's3', { role: 'teacher' });
  await assert.rejects(uc.removeStudent('s1', id, 's3'), forbidden); // yoneticiyi yalnizca kuran cikarir
  await uc.removeStudent('t', id, 's3');

  await uc.setRole('t', id, 's1', { role: 'student' });
  await assert.rejects(uc.renewCode('s1', id), forbidden);
});

test('gizlilik: sinifta uye yalnizca yoneticileri gorur; ekipte herkesi; yonetici degistirir', async () => {
  const { uc } = setup();
  const k = await uc.create('t', { name: '9-A', type: 'class' });
  const e = await uc.create('t', { name: 'Ekip', type: 'team' });
  for (const g of [k, e]) {
    await uc.join('s1', { code: g.code });
    await uc.join('s2', { code: g.code });
  }
  assert.equal((await uc.get('t', k.id)).shareReports, false);
  assert.deepEqual((await uc.get('s1', k.id)).members.map((m) => m.id), ['t', 's1']);
  assert.equal((await uc.get('t', e.id)).shareReports, true);
  assert.deepEqual((await uc.get('s1', e.id)).members.map((m) => m.id), ['t', 's1', 's2']);

  await assert.rejects(uc.update('s1', k.id, { shareReports: true }), forbidden);
  await assert.rejects(uc.update('t', k.id, { shareReports: 'evet' }), bad);
  await uc.update('t', k.id, { shareReports: true });
  assert.deepEqual((await uc.get('s1', k.id)).members.map((m) => m.id), ['t', 's1', 's2']);
});

test('grup: uye ve yonetici ayrilir, kuran ayrilamaz; kuran siler', async () => {
  const { uc, classes } = setup();
  const { id, code: c } = await uc.create('t', { name: '9-A' });
  await uc.join('s1', { code: c });
  await uc.join('s2', { code: c });
  await uc.setRole('t', id, 's2', { role: 'teacher' });

  await assert.rejects(uc.removeStudent('s1', id, 's2'), forbidden);
  await assert.rejects(uc.leave('t', id), bad); // kuran ayrilmaz, siler
  await uc.leave('s2', id); // yonetici ayrilabilir
  await uc.leave('s1', id);
  await assert.rejects(uc.leave('s1', id), notFound);
  await assert.rejects(uc.removeStudent('t', id, 's1'), notFound); // tekrar

  await uc.join('s1', { code: c });
  await assert.rejects(uc.remove('s1', id), forbidden);
  await uc.remove('t', id);
  assert.equal(classes.allClasses.length, 0);
  assert.equal(classes.allMembers.length, 0);
});

test('grup paketi biterse: ucretsiz siniri asan gruplar salt okunur; sinira inince acilir', async () => {
  const { uc, classes } = setup();
  const a = await uc.create('t', { name: 'Ekip A' });
  const b = await uc.create('t', { name: 'Ekip B' });
  await uc.join('s1', { code: a.code });
  classes.paid.delete('t'); // paket bitti, 2 grubu var

  assert.equal((await uc.get('t', a.id)).locked, true);
  assert.equal((await uc.list('s1')).classes[0].locked, true);
  await assert.rejects(uc.join('s2', { code: a.code }), forbidden); // yeni uye katilamaz
  await assert.rejects(uc.renewCode('t', a.id), forbidden);
  // Okuma, ayrilma ve silme serbest
  assert.equal((await uc.get('s1', a.id)).name, 'Ekip A');
  await uc.remove('t', b.id);
  assert.equal((await uc.get('t', a.id)).locked, false); // artik 1 grup: ucretsiz plana sigdi
  await uc.join('s2', { code: a.code });
});

test('odev takibi: uye ozeti (teslim, gec, kacirilan) yalnizca yoneticiye gorunur', async () => {
  const { uc, classes } = setup();
  const { id, code: c } = await uc.create('t', { name: '9-A Matematik', type: 'class' });
  await uc.join('s1', { code: c });
  classes.progressRows = [{ userId: 's1', total: 5, submitted: 3, late: 1, missed: 2 }];
  const asOwner = await uc.get('t', id);
  assert.equal(asOwner.members.find((m) => m.id === 's1').progress.missed, 2);
  assert.deepEqual(asOwner.members.find((m) => m.id === 's1').progress, { total: 5, submitted: 3, late: 1, missed: 2 });
  assert.equal(asOwner.members.find((m) => m.id === 't').progress, undefined); // yonetici ozet almaz
  assert.equal((await uc.get('s1', id)).members.find((m) => m.id === 's1').progress, undefined);
});
