import { User } from '../../domain/User.js';
import { UnauthorizedError } from '../../domain/errors.js';

export const makeLogin = ({ users, hasher, tokens }) => async ({ email, password }) => {
  const user = await users.findByEmail(User.normalizeEmail(email));
  // Yalnizca Apple ile acilmis hesaplarin sifresi yok
  const ok = user?.passwordHash && (await hasher.compare(String(password ?? ''), user.passwordHash));
  if (!ok) throw UnauthorizedError('E-posta ya da şifre hatalı.');
  return { token: tokens.sign(user.id, user.tokenVersion), user: user.toPublic() };
};
