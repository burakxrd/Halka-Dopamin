import { UnauthorizedError } from '../../domain/errors.js';

// authenticate: anahtar gecerli ve guncel ise userId, degilse null dondurur
export const makeRequireAuth = (authenticate) => async (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  const userId = scheme === 'Bearer' && token ? await authenticate(token) : null;
  if (!userId) throw UnauthorizedError('Oturum açman gerekiyor.');
  req.userId = userId;
  next();
};
