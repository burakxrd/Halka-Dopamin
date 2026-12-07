const UUID_RE = /^[0-9a-f-]{36}$/i;

/** @returns {import('../../application/ports.js').FocusRepository} */
export const makeFocusRepository = (pool, { timezone }) => ({
  async create({ userId, task, plannedMinutes, actualMinutes, startedAt }) {
    const { rows } = await pool.query(
      // Ayni seans iki kez gelirse (iki sekme, tekrar deneme) yeni kayit acilmaz, mevcut id doner
      `with added as (
         insert into focus_sessions (user_id, task, planned_minutes, actual_minutes, started_at)
         values ($1, $2, $3, $4, $5) on conflict (user_id, started_at) do nothing returning id
       )
       select id from added
       union all
       select id from focus_sessions where user_id = $1 and started_at = $5 and not exists (select 1 from added)`,
      [userId, task, plannedMinutes, actualMinutes, startedAt],
    );
    return rows[0].id;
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

  async minutesSince(userId, fromDay) {
    const { rows } = await pool.query(
      `select coalesce(sum(actual_minutes), 0)::int as m from focus_sessions
        where user_id = $1 and (started_at at time zone $3)::date >= $2`,
      [userId, fromDay, timezone],
    );
    return rows[0].m;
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
