const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`.env icinde ${name} tanimli degil.`);
  return value;
};

// DB_PASSWORD verilmisse, ozel karakterleri kodlayip adresin kullanici kismina ekle.
const withPassword = (url, password) =>
  password ? url.replace(/^(postgres(?:ql)?:\/\/[^:@/]+)(?::[^@]*)?@/, (_, user) => `${user}:${encodeURIComponent(password)}@`) : url;

export const config = {
  databaseUrl: withPassword(required('DATABASE_URL'), process.env.DB_PASSWORD),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT) || 3000,
  appUrl: (process.env.APP_URL || 'http://localhost:8080').replace(/\/$/, ''),
  timezone: process.env.APP_TIMEZONE || 'Europe/Istanbul', // "bu hafta" gibi hesaplar icin
  // Apple ile giris (opsiyonel). Bos birakilirsa buton "yapilandirilmadi" mesaji gosterir.
  apple: {
    clientId: process.env.APPLE_CLIENT_ID || '', // Apple Developer > Services ID
    redirectUri: process.env.APPLE_REDIRECT_URI || '', // Services ID'de kayitli HTTPS adres
  },
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'Halka <no-reply@halka.app>',
  },
};
