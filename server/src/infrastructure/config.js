import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`.env icinde ${name} tanimli degil.`);
  return value;
};

// DB_PASSWORD verilmisse, ozel karakterleri kodlayip adresin kullanici kismina ekle.
const withPassword = (url, password) =>
  password ? url.replace(/^(postgres(?:ql)?:\/\/[^:@/]+)(?::[^@]*)?@/, (_, user) => `${user}:${encodeURIComponent(password)}@`) : url;

// JWT anahtari tahmin edilemez olmali: ornek deger ya da kisa bir metin kabul edilmez
const jwtSecret = () => {
  const value = required('JWT_SECRET');
  if (value.length < 32 || value === 'uzun-rastgele-bir-deger') {
    throw new Error('.env icindeki JWT_SECRET en az 32 karakterlik rastgele bir deger olmali. Uretmek icin: npm run secret');
  }
  return value;
};

// TRUST_PROXY: "true", "false", sayi (vekil adedi) ya da adres listesi
const trustProxy = (v) => (v === undefined || v === '' || v === 'false' ? false : v === 'true' ? true : /^\d+$/.test(v) ? Number(v) : v);

export const config = {
  databaseUrl: withPassword(required('DATABASE_URL'), process.env.DB_PASSWORD),
  jwtSecret: jwtSecret(),
  // E-posta kodu ozeti icin anahtar: JWT anahtarindan turetilir, ayri bir ayar gerekmez
  get codeSecret() {
    return createHash('sha256').update(`halka-email-code:${this.jwtSecret}`).digest('hex');
  },
  // Giris biletini (ikinci adim) imzalayan anahtar: oturum anahtarindan ayri, bilet oturum yerine gecemez
  get ticketSecret() {
    return createHash('sha256').update(`halka-2fa-ticket:${this.jwtSecret}`).digest('hex');
  },
  // Dogrulama uygulamasi anahtarlarini veritabaninda sifreleyen anahtarin kaynagi
  get totpKey() {
    return `halka-totp:${this.jwtSecret}`;
  },
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT) || 3000,
  trustProxy: trustProxy(process.env.TRUST_PROXY),
  // Derlenmis web arayuzunun klasoru; varsa API ile ayni adresten sunulur
  staticDir: process.env.STATIC_DIR || fileURLToPath(new URL('../../../web/dist', import.meta.url)),
  appUrl: (process.env.APP_URL || 'http://localhost:8080').replace(/\/$/, ''),
  timezone: process.env.APP_TIMEZONE || 'Europe/Istanbul', // "bu hafta" gibi hesaplar icin
  // Apple ile giris (opsiyonel). Bos birakilirsa buton "yapilandirilmadi" mesaji gosterir.
  apple: {
    clientId: process.env.APPLE_CLIENT_ID || '', // Apple Developer > Services ID
    redirectUri: process.env.APPLE_REDIRECT_URI || '', // Services ID'de kayitli HTTPS adres
  },
  // Teslimlere dosya (Supabase Storage). Bos birakilirsa dosya eklenemez, uygulamanin geri kalani calisir.
  storage: {
    url: process.env.SUPABASE_URL || '',
    key: process.env.SUPABASE_SECRET_KEY || '', // yalnizca sunucuda; istemciye asla gitmez
    bucket: process.env.STORAGE_BUCKET || 'teslimler',
  },
  // Web Push (telefona bildirim). Bos birakilirsa bildirim gonderilmez.
  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY || '',
    privateKey: process.env.VAPID_PRIVATE_KEY || '',
    subject: process.env.VAPID_SUBJECT || 'mailto:no-reply@halka.app',
  },
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'Halka <no-reply@halka.app>',
  },
};
