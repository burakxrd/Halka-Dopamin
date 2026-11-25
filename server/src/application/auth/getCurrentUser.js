import { UnauthorizedError } from '../../domain/errors.js';

export const makeGetCurrentUser = ({ users }) => async (userId) => {
  const user = await users.findById(userId);
  if (!user) throw UnauthorizedError('Oturum geçersiz.');
  return user.toPublic();
};
