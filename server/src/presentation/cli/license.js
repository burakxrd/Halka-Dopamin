// Lisans kodlari icin yonetici komutu. Kodlar yalnizca uretildigi an ekrana yazilir; veritabaninda ozetleri durur.
//   npm run license -- create --seats 30 --days 365 --label "Ata Koleji" [--count 1] [--valid-days 90]
//   npm run license -- list
//   npm run license -- revoke LIS-XXXX-XXXX-XXXX
// --days verilmezse paket suresiz, --valid-days verilmezse kod suresiz kullanilabilir.
// Iptal, kodun yeni kullanimini durdurur; o kodla acilmis paketler bitis tarihine kadar acik kalir.
import { parseArgs } from 'node:util';
import { pool } from '../../infrastructure/db/pool.js';
import { makePackageRepository } from '../../infrastructure/repositories/PgPackageRepository.js';
import { Package } from '../../domain/Package.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    package: { type: 'string', default: 'classroom' },
    seats: { type: 'string', default: '1' },
    days: { type: 'string' },
    label: { type: 'string', default: '' },
    count: { type: 'string', default: '1' },
    'valid-days': { type: 'string' },
  },
});
const repo = makePackageRepository(pool);
const [cmd, arg] = positionals;
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : 'süresiz');

try {
  if (cmd === 'create') {
    const spec = Package.validateLicenseSpec({ pkg: values.package, seats: values.seats, days: values.days, label: values.label, validDays: values['valid-days'] });
    const count = Number(values.count);
    if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('--count 1-100 arasında olmalı.');
    const codes = Array.from({ length: count }, () => Package.newLicenseCode());
    await repo.createCodes(codes.map(Package.hashLicense), spec);
    console.log(`${count} kod üretildi (${spec.seats} kişilik, paket süresi: ${spec.days ? `${spec.days} gün` : 'süresiz'}${spec.label ? `, ${spec.label}` : ''}).`);
    console.log('Kodlar bir daha gösterilmez; şimdi güvenli bir yere kaydet:');
    for (const c of codes) console.log('  ' + c);
  } else if (cmd === 'list') {
    for (const r of await repo.listCodes()) {
      const state = r.revoked_at ? 'iptal' : r.valid_until && new Date(r.valid_until) < new Date() ? 'süresi geçti' : 'geçerli';
      console.log(`${r.ref}  ${r.package}  ${r.used}/${r.seats} kullanıldı  paket: ${r.days ? `${r.days} gün` : 'süresiz'}  kod: ${state} (son: ${day(r.valid_until)})  ${r.label ?? ''}`);
    }
  } else if (cmd === 'revoke') {
    const c = Package.normalizeLicense(arg);
    if (!c) throw new Error('Geçersiz kod biçimi.');
    console.log((await repo.revokeCode(Package.hashLicense(c))) ? 'Kod iptal edildi.' : 'Kod bulunamadı ya da zaten iptal.');
  } else {
    console.log('Kullanım: npm run license -- create|list|revoke  (ayrıntı: src/presentation/cli/license.js)');
  }
} catch (e) {
  console.error('Hata:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
