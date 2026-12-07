import { User } from '../../domain/User.js';
import { ConflictError } from '../../domain/errors.js';

export const makeRegister = ({ users, hasher, tokens }) => async ({ name, email, password }) => {
  const data = {
    name: User.validateName(name),
    email: User.normalizeEmail(email),
  };
  const plain = User.validatePassword(password);

  if (await users.findByEmail(data.email)) throw ConflictError('Bu e-posta ile zaten bir hesap var.');

  const user = await users.create({ ...data, passwordHash: await hasher.hash(plain) });
  return { token: tokens.sign(user.id, user.tokenVersion), user: user.toPublic() };
};
