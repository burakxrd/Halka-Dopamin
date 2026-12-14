import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Classroom,
  CLASS_MAX_STUDENTS,
  CLASS_NAME_MAX,
  STUDENT_MAX_CLASSES,
  TEACHER_MAX_CLASSES,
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

// t ve t2'nin Sinif Paketi acik; ogrenciler paketsiz katilir
const setup = () => {
  const classes = makeClasses({ t: 'Ayşe Öğretmen', s1: 'Can Demir', s2: 'Ece' });
  const packages = makePackages(['t', 't2']);
  const pkgs = makePackageUseCases({ packages });
  return { classes, packages, uc: makeClassUseCases({ classes, packages: pkgs, timezone: TZ }) };
};

test('sinif: ad, kod ve teslim tarihi kurallari', () => {
  assert.equal(Classroom.validateName({ name: '  9-A   Matematik ' }), '9-A Matematik');
  assert.throws(() => Classroom.validateName({ name: ' a ' }), bad);
  assert.equal(Classroom.validateName({ name: 'x'.repeat(CLASS_NAME_MAX) }).length, CLASS_NAME_MAX);
  assert.throws(() => Classroom.validateName({ name: 'x'.repeat(CLASS_NAME_MAX + 1) }), bad);

  const c = Classroom.newCode();
  assert.match(c, /^SNF-[A-Z2-9]{6}$/);
  assert.equal(Classroom.normalizeCode(c.toLowerCase().replace('-', ' ')), c);
  assert.equal(Classroom.normalizeCode('HLK-ABCDEF'), null); // arkadas daveti sinif kodu degil
  assert.equal(Classroom.normalizeCode(''), null);

  assert.equal(Classroom.validateDue(null, '2026-12-14'), null);
  assert.equal(Classroom.validateDue('2026-12-14', '2026-12-14'), '2026-12-14');
  assert.throws(() => Classroom.validateDue('2026-12-13', '2026-12-14'), bad);
  assert.throws(() => Classroom.validateDue('2026-13-40', '2026-12-14'), bad);
});

test('sinif: herkes kurar ve ogretmen olur; kodu yalnizca ogretmen gorur', async () => {
  const { uc } = setup();
  const { id, code: c } = await uc.create('t', { name: '9-A Matematik' });
  const joined = await uc.join('s1', { code: c });
  assert.deepEqual(joined, { id, name: '9-A Matematik' });

  const asTeacher = await uc.get('t', id);
  assert.equal(asTeacher.role, 'teacher');
  assert.equal(asTeacher.code, c);
  assert.equal(asTeacher.students, 1);
  assert.deepEqual(asTeacher.members.map((m) => m.id), ['t', 's1']);

  const asStudent = await uc.get('s1', id);
  assert.equal(asStudent.role, 'student');
  assert.equal(asStudent.code, undefined);
  // Ogrenci sinif arkadaslarinin listesini gormez: ogretmen ve kendisi
  await uc.join('s2', { code: c });
  assert.deepEqual((await uc.get('s1', id)).members.map((m) => m.id), ['t', 's1']);

  const mine = await uc.list('s1');
  assert.deepEqual(mine.classes.map((x) => [x.id, x.role, x.code]), [[id, 'student', undefined]]);
  assert.equal((await uc.list('t')).classes[0].code, c);

  await assert.rejects(uc.get('yabanci', id), notFound);
});

test('sinif: ogretmen en fazla 10 sinif kurar (N ve N+1)', async () => {
  const { uc } = setup();
  for (let i = 0; i < TEACHER_MAX_CLASSES; i++) await uc.create('t', { name: `Sınıf ${i}` });
  await assert.rejects(uc.create('t', { name: 'Bir fazla' }), tooMany);
  await uc.create('t2', { name: 'Sınıf 0' }); // ayni ad baska ogretmende serbest
});

test('sinif: en fazla 40 ogrenci; dolu sinifa katilinmaz (N ve N+1)', async () => {
  const { uc } = setup();
  const { id, code: c } = await uc.create('t', { name: 'Kalabalık' });
  for (let i = 0; i < CLASS_MAX_STUDENTS; i++) await uc.join(`o${i}`, { code: c });
  assert.equal((await uc.get('t', id)).students, CLASS_MAX_STUDENTS);
  await assert.rejects(uc.join('gec', { code: c }), tooMany);
});

test('sinif: ogrenci en fazla 5 sinifta (N ve N+1); ayni sinifa ikinci kez katilamaz', async () => {
  const { uc } = setup();
  const codes = [];
  for (let i = 0; i <= STUDENT_MAX_CLASSES; i++) codes.push((await uc.create('t', { name: `Ders ${i}` })).code);
  for (let i = 0; i < STUDENT_MAX_CLASSES; i++) await uc.join('s1', { code: codes[i] });
  await assert.rejects(uc.join('s1', { code: codes[STUDENT_MAX_CLASSES] }), tooMany);
  await assert.rejects(uc.join('s1', { code: codes[0] }), conflict); // tekrarlanan istek
  await assert.rejects(uc.join('t', { code: codes[0] }), conflict); // ogretmen kendi sinifina ogrenci olamaz
  await assert.rejects(uc.join('s2', { code: 'SNF-AAAAAA' }), notFound);
  await assert.rejects(uc.join('s2', { code: 'bozuk' }), notFound);
});

test('sinif: kod yenilenince eskisi calismaz; yalnizca ogretmen yeniler', async () => {
  const { uc } = setup();
  const { id, code: old } = await uc.create('t', { name: '9-A' });
  await uc.join('s1', { code: old });
  await assert.rejects(uc.renewCode('s1', id), forbidden);
  const { code: fresh } = await uc.renewCode('t', id);
  assert.notEqual(fresh, old);
  await assert.rejects(uc.join('s2', { code: old }), notFound);
  await uc.join('s2', { code: fresh });
});

test('sinif: ogretmen ogrenci cikarir ve sinifi siler; ogrenci ayrilir', async () => {
  const { uc, classes } = setup();
  const { id, code: c } = await uc.create('t', { name: '9-A' });
  await uc.join('s1', { code: c });
  await uc.join('s2', { code: c });

  await assert.rejects(uc.removeStudent('s1', id, 's2'), forbidden);
  await uc.removeStudent('t', id, 's2');
  await assert.rejects(uc.removeStudent('t', id, 's2'), notFound); // tekrar
  await assert.rejects(uc.removeStudent('t', id, 't'), notFound); // ogretmen cikarilamaz

  await assert.rejects(uc.leave('t', id), bad); // ogretmen ayrilmaz, siler
  await uc.leave('s1', id);
  await assert.rejects(uc.leave('s1', id), notFound);

  await uc.join('s1', { code: c });
  await assert.rejects(uc.remove('s1', id), forbidden);
  await uc.remove('t', id);
  assert.equal(classes.allClasses.length, 0);
  assert.equal(classes.allMembers.length, 0);
});

test('sinif paketi: paketi olmayan sinif kuramaz; ogrenci paketsiz katilir', async () => {
  const { uc } = setup();
  await assert.rejects(uc.create('s1', { name: 'Benim sınıfım' }), forbidden);
  const { code: c } = await uc.create('t', { name: '9-A' });
  await uc.join('s1', { code: c });
  assert.equal((await uc.list('s1')).canCreate, false);
  assert.equal((await uc.list('t')).canCreate, true);
});

test('sinif paketi: ogretmenin paketi bitince sinif salt okunur', async () => {
  const { uc, classes } = setup();
  const { id, code: c } = await uc.create('t', { name: '9-A' });
  await uc.join('s1', { code: c });
  classes.closed.add(id);
  assert.equal((await uc.get('t', id)).locked, true);
  assert.equal((await uc.list('s1')).classes[0].locked, true);
  await assert.rejects(uc.join('s2', { code: c }), forbidden); // yeni ogrenci katilamaz
  await assert.rejects(uc.renewCode('t', id), forbidden);
  // Okuma, ayrilma, cikarma ve silme serbest
  assert.equal((await uc.get('s1', id)).name, '9-A');
  await uc.leave('s1', id);
  await uc.remove('t', id);
});
