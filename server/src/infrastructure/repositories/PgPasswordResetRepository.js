/** @returns {import('../../application/ports.js').PasswordResetRepository} */
export const makePasswordResetRepository = (pool) => ({
  async create({ tokenHash, userId, expiresAt }) {
    await pool.query('insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, $3)', [
      tokenHash,
      userId,
      expiresAt,
    ]);
  },
  // Tek sorguda kontrol + isaretleme: ayni token iki kez kullanilamaz.
  async consume(tokenHash) {
    const { rows } = await pool.query(
      `update password_resets set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning user_id`,
      [tokenHash],
    );
    return rows[0] ? { userId: rows[0].user_id } : null;
  },
});
