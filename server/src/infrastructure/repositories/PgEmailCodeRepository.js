/** @returns {import('../../application/ports.js').EmailCodeRepository} */
export const makeEmailCodeRepository = (pool) => ({
  // Yeni kodu yazar; ayni amacla son kod cooldownMs icinde gonderildiyse yazmaz ve false doner.
  async save({ userId, purpose, codeHash, expiresAt, cooldownMs }) {
    const { rowCount } = await pool.query(
      `insert into email_codes (user_id, purpose, code_hash, expires_at)
            values ($1, $2, $3, $4)
       on conflict (user_id, purpose) do update
              set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, created_at = now()
            where email_codes.created_at < now() - make_interval(secs => $5)`,
      [userId, purpose, codeHash, expiresAt, cooldownMs / 1000],
    );
    return rowCount === 1;
  },
  // Deneme sayisi tek sorguda artar (ayni anda gelen denemeler de sayilir). Kod dogruysa silinir.
  async consume({ userId, purpose, codeHash, maxAttempts }) {
    const { rows } = await pool.query(
      `update email_codes set attempts = attempts + 1
        where user_id = $1 and purpose = $2 and expires_at > now() and attempts < $3
        returning code_hash`,
      [userId, purpose, maxAttempts],
    );
    if (rows[0]?.code_hash !== codeHash) return false;
    const del = await pool.query('delete from email_codes where user_id = $1 and purpose = $2 and code_hash = $3', [userId, purpose, codeHash]);
    return del.rowCount === 1; // ayni kod ayni anda iki kez kullanilamaz
  },
});
