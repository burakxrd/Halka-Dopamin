import pg from 'pg';
import { config } from '../config.js';

// 'date' kolonlari JS Date'e cevrilmesin, 'YYYY-MM-DD' metni olarak kalsin (saat dilimi kaymasi olmaz)
pg.types.setTypeParser(1082, (v) => v);
// 'numeric' kolonlari sayi olarak gelsin
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

// Supabase pooler'i SSL ister; sertifika zinciri Node'un varsayilan deposunda olmadigi icin dogrulama kapali.
export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 5 * 60_000, // uzak sunucuya yeni baglanti 1 saniyeden uzun surer; acik tut
});

// Supabase bostaki baglantiyi kapatabilir. Dinleyen olmazsa Node sureci coker; havuz sonraki sorguda yeni baglanti acar.
pool.on('error', (err) => console.error('Bostaki veritabani baglantisi koptu:', err.message));
