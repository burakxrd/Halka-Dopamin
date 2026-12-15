import { existsSync, readFileSync } from 'node:fs';

// Veritabani baglantisinin TLS ayari.
// Supabase'in sertifikasi kendi kok sertifikasiyla (CA) imzali; bu CA Node'un varsayilan deposunda yok.
// CA verilirse sunucu sertifikasi ve adres dogrulanir; araya giren biri sifreyi ve verileri okuyamaz.
// CA yoksa baglanti yine sifreli ama dogrulanmaz (eski davranis), acilista uyari yazilir.
//
// CA'yi almak: Supabase > sol menu Database > Settings > SSL Configuration > Download certificate.
// Ya bu klasore supabase-ca.crt adiyla konur (herkese acik bir sertifika, gizli degil; imaja girer),
// ya da .env'de DB_SSL_CA'ya dosya yolu veya sertifikanin kendisi yazilir.
export const CA_FILE = new URL('./supabase-ca.crt', import.meta.url);

export const readCa = (env = process.env, file = CA_FILE) => {
  const value = env.DB_SSL_CA?.trim();
  if (value) return value.startsWith('-----BEGIN') ? value : readFileSync(value, 'utf8'); // yanlis yol hata verir
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
};

export const sslSettings = (ca) => (ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false });

// node-postgres adresteki ssl ayarlarini koddakinin ustune yazar (sslmode=no-verify dogrulamayi sessizce
// kapatirdi). TLS ayari yalnizca koddan gelsin diye adresten cikarilir.
const SSL_PARAMS = ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat'];
export const withoutSslParams = (url) => {
  const q = url.indexOf('?');
  if (q === -1) return url;
  const params = new URLSearchParams(url.slice(q + 1));
  for (const p of SSL_PARAMS) params.delete(p);
  const rest = params.toString();
  return url.slice(0, q) + (rest ? `?${rest}` : '');
};
