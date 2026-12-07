import { User } from '../../domain/User.js';
import { UnauthorizedError } from '../../domain/errors.js';

export const makeLogin = ({ users, hasher, tokens }) => {
  // Hesap yoksa ya da sifresi yoksa (yalnizca Apple ile acilmis) da ayni pahali karsilastirma yapilir:
  // cevap suresi e-postanin kayitli olup olmadigini ele vermesin. Sahte ozet acilista bir kez uretilir.
  const dummy = hasher.hash('halka-sahte-sifre-ozeti');

  return async ({ email, password }) => {
    const user = await users.findByEmail(User.normalizeEmail(email));
    const hash = user?.passwordHash ?? (await dummy);
    const match = await hasher.compare(String(password ?? ''), hash);
    if (!match || !user?.passwordHash) throw UnauthorizedError('E-posta ya da şifre hatalı.');
    return { token: tokens.sign(user.id, user.tokenVersion), user: user.toPublic() };
  };
};
