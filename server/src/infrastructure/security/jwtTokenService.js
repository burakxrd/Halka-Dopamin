import jwt from 'jsonwebtoken';

/** @returns {import('../../application/ports.js').TokenService} */
export const makeJwtTokenService = ({ secret, expiresIn }) => ({
  sign: (userId) => jwt.sign({}, secret, { subject: userId, expiresIn }),
  verify: (token) => {
    try {
      return jwt.verify(token, secret).sub;
    } catch {
      return null;
    }
  },
});
