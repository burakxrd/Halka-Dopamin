import pg from 'pg';
import { config } from '../config.js';
import { poolSettings } from './poolSettings.js';

// 'date' kolonlari JS Date'e cevrilmesin, 'YYYY-MM-DD' metni olarak kalsin (saat dilimi kaymasi olmaz)
pg.types.setTypeParser(1082, (v) => v);
// 'numeric' kolonlari sayi olarak gelsin
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

// Supabase pooler'i SSL ister; sertifika zinciri Node'un varsayilan deposunda olmadigi icin dogrulama kapali.
// Boyut ve bosta kapatma ortama gore: canlida 10 kalici baglanti, gelistirmede en fazla 2 (bkz. poolSettings.js).
// Arkadaslar ekrani gibi uclar 7-8 sorguyu ayni anda atar; canlida hepsi tek turda biter.
const settings = poolSettings();

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: { rejectUnauthorized: false },
  max: settings.max,
  idleTimeoutMillis: settings.idleTimeoutMillis,
  // Supabase tarafinda bosta kapatma yok (idle_session_timeout = 0); ag aradaki baglantiyi dusurmesin diye keepalive.
  keepAlive: true,
});

// Canlida acilista havuzu doldur: ilk kullanicilar soguk baglanti beklemesin. Gelistirmede gerek yok.
export const warmUp = () =>
  settings.warm ? Promise.all(Array.from({ length: settings.max }, () => pool.query('select 1'))) : Promise.resolve();

// Supabase bostaki baglantiyi kapatabilir. Dinleyen olmazsa Node sureci coker; havuz sonraki sorguda yeni baglanti acar.
pool.on('error', (err) => console.error('Bostaki veritabani baglantisi koptu:', err.message));
