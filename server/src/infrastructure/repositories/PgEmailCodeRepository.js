/** @returns {import('../../application/ports.js').EmailCodeRepository} */
export const makeEmailCodeRepository = (pool) => ({
  // Yeni kodu yazar. Son kod cooldownMs icinde gonderildiyse ya da son 24 saatte maxPerDay kod gonderildiyse
  // yazmaz ve false doner. Gunluk sinir, yeni kod isteyerek deneme hakkini sifirlamayi da sinirlar.
  // newEmail (yalnizca email-new) kodla ayni satira yazilir: yeni kod istenince adres de birlikte degisir.
  async save({ userId, purpose, codeHash, expiresAt, cooldownMs, maxPerDay, newEmail = null }) {
    const { rowCount } = await pool.query(
      `insert into email_codes (user_id, purpose, code_hash, expires_at, new_email)
            values ($1, $2, $3, $4, $7)
       on conflict (user_id, purpose) do update
              set code_hash = excluded.code_hash, expires_at = excluded.expires_at, new_email = excluded.new_email,
                  attempts = 0, created_at = now(),
                  sends = case when email_codes.window_start < now() - interval '1 day' then 1 else email_codes.sends + 1 end,
                  window_start = case when email_codes.window_start < now() - interval '1 day' then now() else email_codes.window_start end
            where email_codes.created_at < now() - make_interval(secs => $5)
              and (email_codes.window_start < now() - interval '1 day' or email_codes.sends < $6)`,
      [userId, purpose, codeHash, expiresAt, cooldownMs / 1000, maxPerDay, newEmail],
    );
    return rowCount === 1;
  },
  // Deneme sayisi tek sorguda artar (ayni anda gelen denemeler de sayilir). Kod dogruysa silinir.
  // Dogru kodda { newEmail } doner (e-posta degisikligi disinda newEmail null), yanlista null.
  async consume({ userId, purpose, codeHash, maxAttempts }) {
    const { rows } = await pool.query(
      `update email_codes set attempts = attempts + 1
        where user_id = $1 and purpose = $2 and expires_at > now() and attempts < $3
        returning code_hash`,
      [userId, purpose, maxAttempts],
    );
    if (rows[0]?.code_hash !== codeHash) return null;
    const del = await pool.query(
      'delete from email_codes where user_id = $1 and purpose = $2 and code_hash = $3 returning new_email',
      [userId, purpose, codeHash],
    );
    return del.rowCount === 1 ? { newEmail: del.rows[0].new_email ?? null } : null; // ayni kod ayni anda iki kez kullanilamaz
  },
});
