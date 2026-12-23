// Dogrulama uygulamasi (TOTP) durumu: users tablosundaki totp_* kolonlari. Anahtarlar sifreli gelir/gider (secretBox).
export const makeTwoFactorRepository = (pool) => ({
  async get(userId) {
    const { rows } = await pool.query(
      'select totp_secret, totp_pending, totp_last_step, totp_failures from users where id = $1',
      [userId],
    );
    const r = rows[0];
    return r
      ? { secret: r.totp_secret, pending: r.totp_pending, lastStep: r.totp_last_step == null ? null : Number(r.totp_last_step), failures: r.totp_failures }
      : null;
  },
  async setPending(userId, sealed) {
    await pool.query('update users set totp_pending = $2 where id = $1', [userId, sealed]);
  },
  // Bekleyen anahtar etkin olur; onaylarken kullanilan adim tekrar kullanilamaz.
  // Bagli bir anahtar varken etkinlesmez (ayni anda gelen isteklere karsi); false: etkinlesmedi
  async activate(userId, step) {
    const r = await pool.query(
      `update users set totp_secret = totp_pending, totp_pending = null, totp_last_step = $2, totp_failures = 0
        where id = $1 and totp_pending is not null and totp_secret is null`,
      [userId, step],
    );
    return r.rowCount > 0;
  },
  async remove(userId) {
    await pool.query(
      'update users set totp_secret = null, totp_pending = null, totp_last_step = null, totp_failures = 0 where id = $1',
      [userId],
    );
  },
  // Adim yalnizca ileri yazilir (tek sorgu): ayni kod ayni anda iki istekte kullanilamaz. Basarida sayac sifirlanir.
  async useStep(userId, step) {
    const { rowCount } = await pool.query(
      `update users set totp_last_step = $2, totp_failures = 0
        where id = $1 and (totp_last_step is null or totp_last_step < $2)`,
      [userId, step],
    );
    return rowCount === 1;
  },
  // Deneme hakki: sinir kontrolu ve artirma tek sorguda. Kacinci deneme oldugunu doner; hak bittiyse null.
  async takeAttempt(userId, max) {
    const { rows } = await pool.query(
      'update users set totp_failures = totp_failures + 1 where id = $1 and totp_failures < $2 returning totp_failures',
      [userId, max],
    );
    return rows[0]?.totp_failures ?? null;
  },
  async resetFailures(userId) {
    await pool.query('update users set totp_failures = 0 where id = $1 and totp_failures > 0', [userId]);
  },
});
