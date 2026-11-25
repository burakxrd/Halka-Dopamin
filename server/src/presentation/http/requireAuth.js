import { UnauthorizedError } from '../../domain/errors.js';

export const makeRequireAuth = (tokens) => (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  const userId = scheme === 'Bearer' && token ? tokens.verify(token) : null;
  if (!userId) throw UnauthorizedError('Oturum açman gerekiyor.');
  req.userId = userId;
  next();
};
