import { createHash, randomBytes } from 'node:crypto';
import { User } from '../../domain/User.js';
import { ValidationError } from '../../domain/errors.js';

const TTL_MS = 60 * 60 * 1000; // 1 saat
export const RESET_MAX_PER_HOUR = 3; // ayni hesaba e-posta yagdirilmasin
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

// Hesap var mi yok mu disariya sizdirmamak icin her durumda sessizce biter.
export const makeRequestPasswordReset = ({ users, resets, mailer, appUrl }) => async ({ email }) => {
  const user = await users.findByEmail(User.normalizeEmail(email));
  if (!user) return;

  const token = randomBytes(32).toString('hex');
  // Sayma ve kayit tek islemde: ayni anda gelen istekler siniri asamaz
  const created = await resets.createLimited({
    tokenHash: sha256(token),
    userId: user.id,
    expiresAt: new Date(Date.now() + TTL_MS),
    max: RESET_MAX_PER_HOUR,
  });
  if (!created) return;
  await mailer.sendPasswordReset(user.email, `${appUrl}/sifre-yenile?token=${token}`);
};

export const makeResetPassword = ({ users, resets, hasher }) => async ({ token, password }) => {
  const plain = User.validatePassword(password);
  const reset = await resets.consume(sha256(String(token ?? '')));
  if (!reset) throw ValidationError('Bağlantının süresi dolmuş ya da daha önce kullanılmış.');
  await users.updatePassword(reset.userId, await hasher.hash(plain)); // oturum surumu de artar
  await resets.revokeAll(reset.userId); // acik kalan diger baglantilar da kapanir
};
