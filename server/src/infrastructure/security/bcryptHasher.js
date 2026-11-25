import bcrypt from 'bcryptjs';

/** @type {import('../../application/ports.js').PasswordHasher} */
export const bcryptHasher = {
  hash: (plain) => bcrypt.hash(plain, 10),
  compare: (plain, hash) => bcrypt.compare(plain, hash),
};
