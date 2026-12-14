import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Package, LICENSE_MAX_SEATS } from '../src/domain/Package.js';
import { makePackageUseCases } from '../src/application/packages/packageUseCases.js';
import { DomainError } from '../src/domain/errors.js';
import { makePackages } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const DAY = 24 * 60 * 60 * 1000;

// Depoya kod ekler (yonetici komutunun yaptigi gibi yalnizca ozet saklanir)
const addCode = (packages, { seats = 1, days = 365, validUntil = null, revoked = false } = {}) => {
  const c = Package.newLicenseCode();
  packages.codes.push({ hash: Package.hashLicense(c), pkg: 'classroom', seats, used: 0, days, validUntil, revoked, users: new Set() });
  return c;
};

test('lisans: kod bicimi, ozet ve uretim girdisi', () => {
  const c = Package.newLicenseCode();
  assert.match(c, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/); // 8 karakter, elle yazilir
  assert.equal(Package.normalizeLicense(c.toLowerCase().replaceAll('-', ' ')), c);
  assert.equal(Package.normalizeLicense(c.replace('-', '')), c); // tiresiz
  assert.equal(Package.normalizeLicense(`LIS-${c}`), c); // on ek yazilirsa atilir
  assert.equal(Package.normalizeLicense(c.slice(0, 7)), null); // eksik
  assert.equal(Package.normalizeLicense('SNF-ABCDEF'), null); // sinif kodu lisans degil
  assert.equal(Package.normalizeLicense('0000-0000'), null); // alfabede olmayan karakter
  assert.equal(Package.hashLicense(c).length, 64);
  assert.notEqual(Package.hashLicense(c), c);

  assert.deepEqual(Package.validateLicenseSpec({ seats: '30', days: '365', label: '  Ata   Koleji ' }), {
    pkg: 'classroom',
    seats: 30,
    days: 365,
    label: 'Ata Koleji',
    validDays: null,
  });
  assert.equal(Package.validateLicenseSpec({ seats: LICENSE_MAX_SEATS }).seats, LICENSE_MAX_SEATS);
  assert.throws(() => Package.validateLicenseSpec({ seats: LICENSE_MAX_SEATS + 1 }), code('VALIDATION'));
  assert.throws(() => Package.validateLicenseSpec({ seats: 0 }), code('VALIDATION'));
  assert.throws(() => Package.validateLicenseSpec({ pkg: 'yok' }), code('VALIDATION'));
  assert.throws(() => Package.validateLicenseSpec({ days: 0 }), code('VALIDATION'));
});

test('lisans: paketin yeni bitisi uzatir, kisaltmaz', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const in10 = new Date(now.getTime() + 10 * DAY);
  assert.deepEqual(Package.nextExpiry(undefined, 30, now), new Date(now.getTime() + 30 * DAY)); // ilk kez
  assert.equal(Package.nextExpiry(undefined, null, now), null); // suresiz
  assert.deepEqual(Package.nextExpiry(new Date('2026-01-01'), 30, now), new Date(now.getTime() + 30 * DAY)); // bitmis: yeniden
  assert.deepEqual(Package.nextExpiry(in10, 30, now), new Date(now.getTime() + 30 * DAY)); // uzatir
  assert.equal(Package.nextExpiry(in10, 5, now), false); // kisaltmaz
  assert.equal(Package.nextExpiry(null, 365, now), false); // zaten suresiz
  assert.equal(Package.nextExpiry(in10, null, now), null); // suresize cevirir
  assert.equal(Package.isActive({ expiresAt: null }, now), true);
  assert.equal(Package.isActive({ expiresAt: in10 }, now), true);
  assert.equal(Package.isActive({ expiresAt: new Date('2026-01-01') }, now), false);
  assert.equal(Package.isActive(null, now), false);
});

test('paket: kodla acilir; durum ekrani acik/kapali gosterir', async () => {
  const packages = makePackages();
  const uc = makePackageUseCases({ packages });
  assert.deepEqual((await uc.status('t')).packages.map((p) => [p.key, p.active]), [['classroom', false]]);
  assert.equal(await uc.hasPackage('t', 'classroom'), false);

  const c = addCode(packages, { days: 365 });
  const r = await uc.redeem('t', { code: c.toLowerCase() });
  assert.equal(r.key, 'classroom');
  assert.ok(new Date(r.expiresAt) > new Date());
  assert.equal(await uc.hasPackage('t', 'classroom'), true);
  const s = (await uc.status('t')).packages[0];
  assert.equal(s.active, true);
  assert.equal(s.name, 'Sınıf Paketi');
});

test('paket: kodun kisi sayisi dolunca kullanilamaz (N ve N+1); ayni kisi ikinci kez kullanamaz', async () => {
  const packages = makePackages();
  const uc = makePackageUseCases({ packages });
  const c = addCode(packages, { seats: 2 });
  await uc.redeem('a', { code: c });
  await assert.rejects(uc.redeem('a', { code: c }), code('CONFLICT')); // tekrarlanan istek
  await uc.redeem('b', { code: c });
  await assert.rejects(uc.redeem('c', { code: c }), code('TOO_MANY'));
  assert.equal(packages.codes[0].used, 2);
});

test('paket: gecersiz, iptal edilmis ya da suresi gecmis kod ayni hatayi verir', async () => {
  const packages = makePackages();
  const uc = makePackageUseCases({ packages });
  const revoked = addCode(packages, { revoked: true });
  const stale = addCode(packages, { validUntil: new Date(Date.now() - 1000) });
  for (const c of ['AAAA-AAAA', 'bozuk', '', revoked, stale]) {
    await assert.rejects(uc.redeem('t', { code: c }), (e) => code('NOT_FOUND')(e) && e.message === 'Bu lisans kodu geçersiz ya da süresi dolmuş.');
  }
  assert.equal(await uc.hasPackage('t', 'classroom'), false);
});

test('paket: suresiz paketi olan kisi sureli kodu harcamaz', async () => {
  const packages = makePackages(['t']);
  const uc = makePackageUseCases({ packages });
  const c = addCode(packages, { days: 30 });
  await assert.rejects(uc.redeem('t', { code: c }), code('CONFLICT'));
  assert.equal(packages.codes[0].used, 0); // kod baskasi icin kullanilabilir kalir
});
