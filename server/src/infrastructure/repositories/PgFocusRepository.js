import { TODAY_START, withLock } from '../db/locked.js';
const UUID_RE = /^[0-9a-f-]{36}$/i;

/** @returns {import('../../application/ports.js').FocusRepository} */
export const makeFocusRepository = (pool, { timezone }) => ({
  // Ayni seans iki kez gelirse (iki sekme, tekrar deneme) yeni kayit acilmaz, mevcut id doner.
  // Bugunku seans sayisi max'a ulastiysa null (kilit altinda).
  async create({ userId, task, plannedMinutes, actualMinutes, startedAt }, max = Infinity) {
    return withLock(pool, `focus|${userId}`, async (client) => {
      const found = await client.query('select id from focus_sessions where user_id = $1 and started_at = $2', [userId, startedAt]);
      if (found.rows[0]) return found.rows[0].id;
      const { rows: [{ n }] } = await client.query(
        `select count(*)::int as n from focus_sessions where user_id = $1 and created_at >= ${TODAY_START('$2')}`,
        [userId, timezone],
      );
      if (n >= max) return null;
      const { rows } = await client.query(
        `insert into focus_sessions (user_id, task, planned_minutes, actual_minutes, started_at)
         values ($1, $2, $3, $4, $5) returning id`,
        [userId, task, plannedMinutes, actualMinutes, startedAt],
      );
      return rows[0].id;
    });
  },

  async setTaskDone(userId, id, taskDone) {
    if (!UUID_RE.test(id)) return false;
    const { rowCount } = await pool.query('update focus_sessions set task_done = $3 where id = $2 and user_id = $1', [
      userId,
      id,
      taskDone,
    ]);
    return rowCount > 0;
  },

  async listAll(userId) {
    const { rows } = await pool.query(
      'select task, planned_minutes, actual_minutes, task_done, started_at from focus_sessions where user_id = $1 order by started_at',
      [userId],
    );
    return rows;
  },

  // Gun gun odak dakikasi ve seans sayisi (from ve to dahil; Gelisim icin en fazla iki yil)
  async minutesByDay(userId, from, to) {
    const { rows } = await pool.query(
      `select to_char((started_at at time zone $4)::date, 'YYYY-MM-DD') as day, sum(actual_minutes)::int as minutes, count(*)::int as sessions
         from focus_sessions
        where user_id = $1 and started_at >= ($2::date)::timestamp at time zone $4 and started_at < ($3::date + 1)::timestamp at time zone $4
        group by 1 order by 1`,
      [userId, from, to, timezone],
    );
    return rows;
  },

  // En son seans (Gelisim'de toplamin altinda); (user_id, started_at desc) indeksiyle tek satir
  async last(userId) {
    const { rows } = await pool.query(
      'select task, actual_minutes, started_at from focus_sessions where user_id = $1 order by started_at desc limit 1',
      [userId],
    );
    const r = rows[0];
    return r ? { task: r.task, minutes: r.actual_minutes, startedAt: r.started_at } : null;
  },

  // Gun ve hafta kullanicinin saat dilimine gore; en verimli saat son 30 gunden
  async summary(userId) {
    const [totals, best, recent] = await Promise.all([
      pool.query(
        `select
           count(*) filter (where started_at >= date_trunc('day', now() at time zone $2) at time zone $2)::int as today_count,
           coalesce(sum(actual_minutes) filter (where started_at >= date_trunc('day', now() at time zone $2) at time zone $2), 0)::int as today_minutes,
           coalesce(sum(actual_minutes) filter (where started_at >= date_trunc('week', now() at time zone $2) at time zone $2), 0)::int as week_minutes
         from focus_sessions where user_id = $1`,
        [userId, timezone],
      ),
      pool.query(
        `select extract(hour from started_at at time zone $2)::int as hour
           from focus_sessions
          where user_id = $1 and started_at > now() - interval '30 days'
          group by 1 order by sum(actual_minutes) desc, 1 limit 1`,
        [userId, timezone],
      ),
      pool.query(
        `select id, task, actual_minutes, started_at from focus_sessions
          where user_id = $1 order by started_at desc limit 3`,
        [userId],
      ),
    ]);
    const t = totals.rows[0];
    return {
      todayCount: t.today_count,
      todayMinutes: t.today_minutes,
      weekMinutes: t.week_minutes,
      bestHour: best.rows[0]?.hour ?? null,
      recent: recent.rows.map((r) => ({ id: r.id, task: r.task, minutes: r.actual_minutes, startedAt: r.started_at })),
    };
  },
});
