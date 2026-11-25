/** @returns {import('../../application/ports.js').PrefsRepository} */
export const makePrefsRepository = (pool) => ({
  async get(userId) {
    const { rows } = await pool.query('select data from user_prefs where user_id = $1', [userId]);
    return rows[0]?.data ?? {};
  },
  // Verilen alanlari mevcut tercihlerle birlestirir
  async merge(userId, patch) {
    const { rows } = await pool.query(
      `insert into user_prefs (user_id, data) values ($1, $2)
       on conflict (user_id) do update set data = user_prefs.data || excluded.data, updated_at = now()
       returning data`,
      [userId, patch],
    );
    return rows[0].data;
  },
});
