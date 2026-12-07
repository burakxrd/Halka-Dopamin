import pg from 'pg';
import { config } from '../config.js';

// 'date' kolonlari JS Date'e cevrilmesin, 'YYYY-MM-DD' metni olarak kalsin (saat dilimi kaymasi olmaz)
pg.types.setTypeParser(1082, (v) => v);
// 'numeric' kolonlari sayi olarak gelsin
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

// Supabase pooler'i SSL ister; sertifika zinciri Node'un varsayilan deposunda olmadigi icin dogrulama kapali.
const POOL_MAX = 10;

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: { rejectUnauthorized: false },
  // Supabase Session pooler ucretsiz planda 15 istemci baglantisina izin verir; tek konteyner 10 kullanir.
  // Arkadaslar ekrani gibi uclar 7-8 sorguyu ayni anda atar; hepsi tek turda bitsin.
  max: POOL_MAX,
  // Uzak sunucuya yeni baglanti 1 saniyeden uzun surer: bostaki baglanti hic kapatilmaz.
  // Supabase tarafinda bosta kapatma yok (idle_session_timeout = 0); ag aradaki baglantiyi dusurmesin diye keepalive.
  idleTimeoutMillis: 0,
  keepAlive: true,
});

// Acilista havuzu doldur: ilk kullanicilar soguk baglanti beklemesin
export const warmUp = () => Promise.all(Array.from({ length: POOL_MAX }, () => pool.query('select 1')));

// Supabase bostaki baglantiyi kapatabilir. Dinleyen olmazsa Node sureci coker; havuz sonraki sorguda yeni baglanti acar.
pool.on('error', (err) => console.error('Bostaki veritabani baglantisi koptu:', err.message));
