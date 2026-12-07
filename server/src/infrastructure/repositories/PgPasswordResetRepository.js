/** @returns {import('../../application/ports.js').PasswordResetRepository} */
export const makePasswordResetRepository = (pool) => ({
  // Son bir saatte olusturulan baglanti max'tan azsa yenisini ekler. Kullanici satiri kilitlenir:
  // ayni hesaba ayni anda gelen istekler sirayla sayilir. Eklendiyse true doner.
  async createLimited({ tokenHash, userId, expiresAt, max }) {
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('select id from users where id = $1 for update', [userId]);
      const { rows } = await client.query(
        "select count(*)::int as n from password_resets where user_id = $1 and expires_at > now()",
        [userId],
      );
      if (rows[0].n >= max) {
        await client.query('rollback');
        return false;
      }
      await client.query('insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, $3)', [tokenHash, userId, expiresAt]);
      await client.query('commit');
      return true;
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
  },
  // Sifre degisince kullanilmamis tum baglantilar kapanir
  async revokeAll(userId) {
    await pool.query('update password_resets set used_at = now() where user_id = $1 and used_at is null', [userId]);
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
