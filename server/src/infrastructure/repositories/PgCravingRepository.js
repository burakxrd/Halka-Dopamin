import { TODAY_START, withLock } from '../db/locked.js';
/** @returns {import('../../application/ports.js').CravingRepository} */
export const makeCravingRepository = (pool, { timezone }) => ({
  // Bugunku kayit sayisi max'in altindaysa ekler (kilit altinda); doluysa false
  async create({ userId, type, outcome, alternative, notifyCircle }, max = Infinity) {
    return withLock(pool, `craving|${userId}`, async (client) => {
      const { rows: [{ n }] } = await client.query(
        `select count(*)::int as n from cravings where user_id = $1 and created_at >= ${TODAY_START('$2')}`,
        [userId, timezone],
      );
      if (n >= max) return false;
      await client.query(
        'insert into cravings (user_id, type, outcome, alternative, notify_circle) values ($1, $2, $3, $4, $5)',
        [userId, type, outcome, alternative, notifyCircle],
      );
      return true;
    });
  },

  // Hafta, kullanicinin saat diliminde pazartesi baslar
  async stats(userId) {
    const { rows } = await pool.query(
      `select
         count(*) filter (
           where outcome = 'passed'
             and created_at >= date_trunc('week', now() at time zone $2) at time zone $2
         )::int as week_passed,
         count(*)::int as total,
         count(*) filter (where outcome = 'passed')::int as passed
       from cravings where user_id = $1`,
      [userId, timezone],
    );
    const r = rows[0];
    return { weekPassed: r.week_passed, total: r.total, passed: r.passed };
  },

  // Gelisim'deki durtu haritasi icin: gun (yerel) ve saat
  async listSince(userId, fromDay) {
    const { rows } = await pool.query(
      `select type, outcome, (created_at at time zone $3)::date as day, extract(hour from created_at at time zone $3)::int as hour
         from cravings where user_id = $1 and (created_at at time zone $3)::date >= $2`,
      [userId, fromDay, timezone],
    );
    return rows;
  },

  // O gun "Cemberine haber ver" ile kaydedilmis bir dalga var mi
  async notifiedOn(userId, day) {
    const { rowCount } = await pool.query(
      `select 1 from cravings where user_id = $1 and notify_circle and (created_at at time zone $3)::date = $2 limit 1`,
      [userId, day, timezone],
    );
    return rowCount > 0;
  },

  // notifiedOn'un birden cok kullanicili hali: o gun haber veren kullanicilar (Set)
  async notifiedOnMany(userIds, day) {
    const { rows } = await pool.query(
      `select distinct user_id from cravings
        where user_id = any($1::uuid[]) and notify_circle and (created_at at time zone $3)::date = $2`,
      [userIds, day, timezone],
    );
    return new Set(rows.map((r) => r.user_id));
  },

  async listAll(userId) {
    const { rows } = await pool.query(
      'select type, outcome, alternative, notify_circle, created_at from cravings where user_id = $1 order by created_at',
      [userId],
    );
    return rows;
  },

  async getNote(userId) {
    const { rows } = await pool.query('select note from craving_notes where user_id = $1', [userId]);
    return rows[0]?.note ?? null;
  },

  async setNote(userId, note) {
    if (note == null) {
      await pool.query('delete from craving_notes where user_id = $1', [userId]);
      return;
    }
    await pool.query(
      `insert into craving_notes (user_id, note) values ($1, $2)
       on conflict (user_id) do update set note = excluded.note, updated_at = now()`,
      [userId, note],
    );
  },
});
