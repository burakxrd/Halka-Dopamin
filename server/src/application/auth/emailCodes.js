import { createHmac, randomInt } from 'node:crypto';
import { EMAIL_CODE_COOLDOWN_MS, EMAIL_CODE_MAX_ATTEMPTS, EMAIL_CODE_TTL_MS, EmailCode } from '../../domain/EmailCode.js';
import { TooManyRequestsError, ValidationError } from '../../domain/errors.js';

// E-postaya giden 6 haneli kod: profil (silme, ilk sifre, uygulamayi kaldirma) ve giris (ikinci adim) ayni kurali kullanir.
export const makeEmailCodeService = ({ emailCodes, mailer, codeSecret }) => {
  // Kod veritabaninda acik saklanmaz. Ozet sunucu anahtariyla alinir: veritabani kopyasi ele gecse de
  // 1 milyon ihtimal denenerek kod bulunamaz. Kullaniciya ve amaca baglidir.
  const codeHash = (userId, purpose, code) => createHmac('sha256', codeSecret).update(`${userId}:${purpose}:${code}`).digest('hex');

  return {
    // Bekleme suresi ya da gunluk sinir dolduysa kod uretilmez: false
    // newEmail: e-posta degisikliginde kod yeni adrese gider ve adres kodla ayni satirda saklanir.
    // deliver false ise kod kaydedilir (sayaclar isler) ama gonderilmez: adres baska hesaptaysa.
    // background true ise e-posta beklenmeden gonderilir: cevap suresi gonderilip gonderilmedigini ele vermez.
    async send(user, purpose, { newEmail = null, deliver = true, background = false } = {}) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const saved = await emailCodes.save({
        userId: user.id,
        purpose,
        codeHash: codeHash(user.id, purpose, code),
        expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS),
        cooldownMs: EMAIL_CODE_COOLDOWN_MS,
        maxPerDay: EmailCode.maxPerDay(purpose),
        newEmail,
      });
      if (!saved || !deliver) return saved;
      const sending = mailer.sendCode(newEmail ?? user.email, code, purpose);
      if (!background) await sending;
      else sending.catch((err) => console.error(`Onay kodu e-postasi (${purpose}):`, err.message)); // kullanici kodu gelmeyince yeniden ister
      return saved;
    },

    // Bekleme ya da gunluk sinir yuzunden gonderilemezse hata verir
    async sendOrThrow(user, purpose) {
      if (!(await this.send(user, purpose))) {
        throw TooManyRequestsError('Şu an yeni kod gönderemiyoruz. Bir dakika sonra tekrar dene; bugün çok kod istediysen yarın dene.');
      }
    },

    // Gecerli kodu tuketir: true/false. Yanlis, suresi dolmus ya da 5 kez yanlis denenmis kod false.
    async consume(userId, purpose, code) {
      const clean = EmailCode.normalize(code);
      return Boolean(clean && (await emailCodes.consume({ userId, purpose, codeHash: codeHash(userId, purpose, clean), maxAttempts: EMAIL_CODE_MAX_ATTEMPTS })));
    },

    // E-posta degisikligi: dogru kod tuketilir ve kodla birlikte saklanan yeni adres doner; yanlis kodda null
    async consumeNewEmail(userId, code) {
      const clean = EmailCode.normalize(code);
      if (!clean) return null;
      const hit = await emailCodes.consume({ userId, purpose: 'email-new', codeHash: codeHash(userId, 'email-new', clean), maxAttempts: EMAIL_CODE_MAX_ATTEMPTS });
      return hit?.newEmail ?? null;
    },

    async require(userId, purpose, code) {
      if (!(await this.consume(userId, purpose, code))) throw ValidationError('Kod hatalı ya da süresi dolmuş. Yeni kod iste.');
    },
  };
};
