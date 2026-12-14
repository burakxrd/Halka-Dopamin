import jwt from 'jsonwebtoken';

/** @returns {import('../../application/ports.js').TokenService} */
export const makeJwtTokenService = ({ secret, expiresIn }) => ({
  // v: kullanicinin oturum surumu. Eski anahtarlarda yoktur, 0 sayilir.
  sign: (userId, version = 0) => jwt.sign({ v: version }, secret, { subject: userId, expiresIn }),
  verify: (token) => {
    try {
      const p = jwt.verify(token, secret, { algorithms: ['HS256'] }); // imzalanan tek algoritma
      return p.sub ? { userId: p.sub, version: p.v ?? 0 } : null;
    } catch {
      return null;
    }
  },
});
