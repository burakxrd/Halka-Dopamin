// Sikayetler icin yonetici komutu. Canli veriyi degistirir.
//   npm run complaints -- list
//   npm run complaints -- resolve <numara> [--delete-post] [--remove-member]
// --delete-post: sikayet edilen paylasimi siler. --remove-member: kisiyi o gruptan cikarir (paylasim sikayetinde).
import { parseArgs } from 'node:util';
import { pool } from '../../infrastructure/db/pool.js';
import { makeSafetyRepository } from '../../infrastructure/repositories/PgSafetyRepository.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'delete-post': { type: 'boolean', default: false }, 'remove-member': { type: 'boolean', default: false } },
});
const repo = makeSafetyRepository(pool);
const [cmd, id] = positionals;

try {
  if (cmd === 'list') {
    const rows = await repo.listComplaints();
    if (!rows.length) console.log('Açık şikâyet yok.');
    for (const c of rows) {
      console.log(`${c.id}  ${new Date(c.created_at).toISOString()}  ${c.kind === 'post' ? 'paylaşım' : 'kişi'}  neden: ${c.reason}`);
      console.log(`  şikâyet edilen: ${c.reported}  şikâyet eden: ${c.reporter ?? 'hesabı silinmiş'}`);
      // JSON.stringify: metindeki kontrol karakterleri terminali etkilemesin
      if (c.snapshot) console.log(`  paylaşım: ${JSON.stringify(c.snapshot)}`);
      if (c.details) console.log(`  açıklama: ${JSON.stringify(c.details)}`);
    }
  } else if (cmd === 'resolve') {
    const r = await repo.resolveComplaint(id, { deletePost: values['delete-post'], removeMember: values['remove-member'] });
    if (!r) console.log('Bu numarayla açık şikâyet yok.');
    else console.log(`Şikâyet kapatıldı.${r.post ? ' Paylaşım silindi.' : ''}${r.member ? ' Kişi gruptan çıkarıldı.' : ''}`);
  } else {
    console.log('Kullanım: npm run complaints -- list|resolve  (ayrıntı: src/presentation/cli/complaints.js)');
  }
} catch (e) {
  console.error('Hata:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
