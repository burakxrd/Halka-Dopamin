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
    async send(user, purpose) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const saved = await emailCodes.save({
        userId: user.id,
        purpose,
        codeHash: codeHash(user.id, purpose, code),
        expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS),
        cooldownMs: EMAIL_CODE_COOLDOWN_MS,
        maxPerDay: EmailCode.maxPerDay(purpose),
      });
      if (saved) await mailer.sendCode(user.email, code, purpose);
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

    async require(userId, purpose, code) {
      if (!(await this.consume(userId, purpose, code))) throw ValidationError('Kod hatalı ya da süresi dolmuş. Yeni kod iste.');
    },
  };
};
