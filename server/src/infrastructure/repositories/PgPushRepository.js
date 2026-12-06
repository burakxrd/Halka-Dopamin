// Web Push abonelikleri
export const makePushRepository = (pool) => ({
  async save(userId, { endpoint, keys }) {
    await pool.query(
      `insert into push_subscriptions (endpoint, user_id, p256dh, auth) values ($1, $2, $3, $4)
       on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
      [endpoint, userId, keys.p256dh, keys.auth],
    );
  },
  async remove(userId, endpoint) {
    await pool.query('delete from push_subscriptions where endpoint = $1 and user_id = $2', [endpoint, userId]);
  },
  async removeEndpoint(endpoint) {
    await pool.query('delete from push_subscriptions where endpoint = $1', [endpoint]);
  },
  async listFor(userId) {
    const { rows } = await pool.query('select endpoint, p256dh, auth from push_subscriptions where user_id = $1', [userId]);
    return rows.map((r) => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }));
  },
});
