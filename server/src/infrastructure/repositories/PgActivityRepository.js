const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const okId = (id) => typeof id === 'string' && UUID_RE.test(id);
const num = (v) => (v == null ? null : Number(v));

const toActivity = (r) => ({
  id: r.id,
  circleId: r.circle_id,
  title: r.title,
  kind: r.kind,
  target: num(r.target),
  unit: r.unit,
  endsOn: r.ends_on,
  status: r.status,
  createdBy: r.created_by,
  createdAt: r.created_at,
});

const COLS = `id, circle_id, title, kind, target, unit, to_char(ends_on, 'YYYY-MM-DD') as ends_on, status, created_by, created_at`;

/** @returns {import('../../application/ports.js').ActivityRepository} */
export const makeActivityRepository = (pool) => ({
  // Acik olanlar once; bitenlerden yalnizca son 90 gunde acilanlar
  async list(circleId) {
    const { rows } = await pool.query(
      `select ${COLS} from circle_activities
        where circle_id = $1 and (status = 'active' or created_at > now() - interval '90 days')
        order by status, created_at desc limit 40`,
      [circleId],
    );
    return rows.map(toActivity);
  },
  async get(id) {
    if (!okId(id)) return null;
    const { rows } = await pool.query(`select ${COLS} from circle_activities where id = $1`, [id]);
    return rows[0] ? toActivity(rows[0]) : null;
  },
  async countActive(circleId) {
    const { rows } = await pool.query(`select count(*)::int as n from circle_activities where circle_id = $1 and status = 'active'`, [circleId]);
    return rows[0].n;
  },
  async create(circleId, userId, { title, kind, target, unit, endsOn }) {
    const { rows } = await pool.query(
      `insert into circle_activities (circle_id, created_by, title, kind, target, unit, ends_on)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [circleId, userId, title, kind, target, unit, endsOn],
    );
    return rows[0].id;
  },
  async update(id, patch) {
    const cols = { title: 'title', endsOn: 'ends_on', status: 'status' };
    const keys = Object.keys(patch).filter((k) => cols[k]);
    if (!keys.length) return;
    await pool.query(`update circle_activities set ${keys.map((k, i) => `${cols[k]} = $${i + 2}`).join(', ')} where id = $1`, [
      id,
      ...keys.map((k) => patch[k]),
    ]);
  },
  async remove(id) {
    await pool.query('delete from circle_activities where id = $1', [id]);
  },

  // Uye basina toplam, rapor sayisi, bu haftaki rapor sayisi, bugun raporladi mi
  async stats(ids, weekFrom, today) {
    const { rows } = await pool.query(
      `select activity_id, user_id, coalesce(sum(amount), 0) as total, count(*)::int as count,
              count(*) filter (where day >= $2)::int as week, bool_or(day = $3) as today
         from circle_activity_reports where activity_id = any($1::uuid[]) group by activity_id, user_id`,
      [ids, weekFrom, today],
    );
    return rows.map((r) => ({ activityId: r.activity_id, userId: r.user_id, total: Number(r.total), count: r.count, week: r.week, today: r.today }));
  },

  async tasks(activityId) {
    const { rows } = await pool.query('select user_id, task, amount, done from circle_activity_tasks where activity_id = $1', [activityId]);
    return rows.map((r) => ({ userId: r.user_id, task: r.task, amount: num(r.amount), done: r.done }));
  },
  async setTask(activityId, userId, { task, amount, done }) {
    if (!task) {
      await pool.query('delete from circle_activity_tasks where activity_id = $1 and user_id = $2', [activityId, userId]);
      return;
    }
    await pool.query(
      `insert into circle_activity_tasks (activity_id, user_id, task, amount, done) values ($1, $2, $3, $4, $5)
       on conflict (activity_id, user_id) do update set task = excluded.task, amount = excluded.amount, done = excluded.done, updated_at = now()`,
      [activityId, userId, task, amount, done],
    );
  },

  // Son 50 rapor, begeni sayisi ve bakan kisinin begenip begenmedigi
  async reports(activityId, viewerId) {
    const { rows } = await pool.query(
      `select r.id, r.user_id, u.name, to_char(r.day, 'YYYY-MM-DD') as day, r.amount, r.note, r.created_at,
              (select count(*)::int from circle_report_likes l where l.report_id = r.id) as likes,
              exists (select 1 from circle_report_likes l where l.report_id = r.id and l.user_id = $2) as liked
         from circle_activity_reports r join users u on u.id = r.user_id
        where r.activity_id = $1 order by r.created_at desc limit 50`,
      [activityId, viewerId],
    );
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      name: r.name,
      day: r.day,
      amount: num(r.amount),
      note: r.note,
      createdAt: r.created_at,
      likes: r.likes,
      likedByMe: r.liked,
    }));
  },
  async hasReportOn(activityId, userId, day) {
    const { rowCount } = await pool.query('select 1 from circle_activity_reports where activity_id = $1 and user_id = $2 and day = $3 limit 1', [
      activityId,
      userId,
      day,
    ]);
    return rowCount > 0;
  },
  async addReport(activityId, userId, { day, amount, note }) {
    const { rows } = await pool.query(
      'insert into circle_activity_reports (activity_id, user_id, day, amount, note) values ($1, $2, $3, $4, $5) returning id',
      [activityId, userId, day, amount, note],
    );
    return rows[0].id;
  },
  async getReport(id) {
    if (!okId(id)) return null;
    const { rows } = await pool.query('select id, activity_id, user_id from circle_activity_reports where id = $1', [id]);
    return rows[0] ? { id: rows[0].id, activityId: rows[0].activity_id, userId: rows[0].user_id } : null;
  },
  async removeReport(id) {
    await pool.query('delete from circle_activity_reports where id = $1', [id]);
  },
  async setLike(reportId, userId, on) {
    if (on) await pool.query('insert into circle_report_likes (report_id, user_id) values ($1, $2) on conflict do nothing', [reportId, userId]);
    else await pool.query('delete from circle_report_likes where report_id = $1 and user_id = $2', [reportId, userId]);
  },
});
