import { withLock } from '../db/locked.js';
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const okId = (id) => typeof id === 'string' && UUID_RE.test(id);

const toActivity = (r) => ({
  id: r.id,
  circleId: r.circle_id,
  title: r.title,
  description: r.description,
  endsOn: r.ends_on,
  status: r.status,
  createdBy: r.created_by,
  createdAt: r.created_at,
});

const COLS = `id, circle_id, title, description, to_char(ends_on, 'YYYY-MM-DD') as ends_on, status, created_by, created_at`;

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
  // Grupta acik proje sayisi max'in altindaysa ekler (grup basina kilit altinda); doluysa null
  async create(circleId, userId, { title, description, endsOn }, max = Infinity) {
    return withLock(pool, `activity|${circleId}`, async (client) => {
      const { rows: [{ n }] } = await client.query(`select count(*)::int as n from circle_activities where circle_id = $1 and status = 'active'`, [circleId]);
      if (n >= max) return null;
      const { rows } = await client.query(
        `insert into circle_activities (circle_id, created_by, title, description, kind, ends_on)
         values ($1, $2, $3, $4, 'free', $5) returning id`,
        [circleId, userId, title, description, endsOn],
      );
      return rows[0].id;
    });
  },
  // Yeniden acmada (status 'active') acik proje sayisi kilit altinda sayilir; doluysa false
  async update(id, patch, { maxActive = Infinity } = {}) {
    const cols = { title: 'title', description: 'description', endsOn: 'ends_on', status: 'status' };
    const keys = Object.keys(patch).filter((k) => cols[k]);
    if (!keys.length) return true;
    const sql = `update circle_activities set ${keys.map((k, i) => `${cols[k]} = $${i + 2}`).join(', ')} where id = $1`;
    const params = [id, ...keys.map((k) => patch[k])];
    if (patch.status !== 'active') {
      await pool.query(sql, params);
      return true;
    }
    const { rows: [a] } = await pool.query('select circle_id from circle_activities where id = $1', [id]);
    if (!a) return true;
    return withLock(pool, `activity|${a.circle_id}`, async (client) => {
      const { rows: [{ n }] } = await client.query(
        `select count(*)::int as n from circle_activities where circle_id = $1 and status = 'active' and id <> $2`,
        [a.circle_id, id],
      );
      if (n >= maxActive) return false;
      await client.query(sql, params);
      return true;
    });
  },
  async remove(id) {
    await pool.query('delete from circle_activities where id = $1', [id]);
  },

  // Uye basina paylasim sayisi
  async stats(ids) {
    const { rows } = await pool.query(
      `select activity_id, user_id, count(*)::int as count
         from circle_activity_reports where activity_id = any($1::uuid[]) group by activity_id, user_id`,
      [ids],
    );
    return rows.map((r) => ({ activityId: r.activity_id, userId: r.user_id, count: r.count }));
  },
  // Proje basina acik yapilacak ve listeden yapilip paylasilan is sayisi
  async todoCounts(ids) {
    const { rows } = await pool.query(
      `select a.id,
              (select count(*)::int from circle_activity_todos t where t.activity_id = a.id) as open,
              (select count(*)::int from circle_activity_reports r where r.activity_id = a.id and r.from_todo) as done
         from unnest($1::uuid[]) as a(id)`,
      [ids],
    );
    return rows.map((r) => ({ activityId: r.id, open: r.open, done: r.done }));
  },

  async roles(activityId) {
    const { rows } = await pool.query('select user_id, role from circle_activity_roles where activity_id = $1', [activityId]);
    return rows.map((r) => ({ userId: r.user_id, role: r.role }));
  },
  // role null ise kaldirir. Bir sey degistiyse true (ayni rol yeniden yazilirsa false)
  async setRole(activityId, userId, role) {
    const { rowCount } = role
      ? await pool.query(
          `insert into circle_activity_roles (activity_id, user_id, role) values ($1, $2, $3)
           on conflict (activity_id, user_id) do update set role = excluded.role, updated_at = now()
             where circle_activity_roles.role <> excluded.role`,
          [activityId, userId, role],
        )
      : await pool.query('delete from circle_activity_roles where activity_id = $1 and user_id = $2', [activityId, userId]);
    return rowCount > 0;
  },

  // Son 50 rapor
  async reports(activityId) {
    const { rows } = await pool.query(
      `select r.id, r.user_id, u.name, to_char(r.day, 'YYYY-MM-DD') as day, r.note, r.created_at, r.edited_at, r.photo is not null as has_photo
         from circle_activity_reports r join users u on u.id = r.user_id
        where r.activity_id = $1 order by r.created_at desc limit 50`,
      [activityId],
    );
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      name: r.name,
      day: r.day,
      note: r.note,
      hasPhoto: r.has_photo,
      createdAt: r.created_at,
      editedAt: r.edited_at,
    }));
  },
  // todoId verilirse madde ayni islemde yapilacaklardan silinir; madde yoksa
  // (ayni anda baskasi yapti ya da sildi) hicbir sey yazilmaz, false doner.
  async addReport(activityId, userId, { day, note, photo = null, todoId = null }) {
    if (todoId && !okId(todoId)) return false;
    const client = await pool.connect();
    try {
      await client.query('begin');
      if (todoId) {
        const { rowCount } = await client.query('delete from circle_activity_todos where id = $1 and activity_id = $2', [todoId, activityId]);
        if (!rowCount) {
          await client.query('rollback');
          return false;
        }
      }
      const { rows } = await client.query(
        'insert into circle_activity_reports (activity_id, user_id, day, note, photo, from_todo) values ($1, $2, $3, $4, $5, $6) returning id',
        [activityId, userId, day, note, photo, Boolean(todoId)],
      );
      await client.query('commit');
      return rows[0].id;
    } catch (e) {
      await client.query('rollback').catch(() => {}); // asil hata asagida firlatilir
      throw e;
    } finally {
      client.release();
    }
  },

  // Acik yapilacaklar, eklenme sirasiyla (sayisi TODO_MAX_OPEN ile sinirli)
  async todos(activityId) {
    const { rows } = await pool.query(
      'select id, user_id, text, assignee_id from circle_activity_todos where activity_id = $1 order by created_at, id limit 100',
      [activityId],
    );
    return rows.map((r) => ({ id: r.id, userId: r.user_id, text: r.text, assigneeId: r.assignee_id }));
  },
  // Projedeki acik madde sayisi maxOpen'in altindaysa ekler (proje basina kilit altinda); doluysa null
  async addTodo(activityId, userId, text, maxOpen) {
    return withLock(pool, `todo|${activityId}`, async (client) => {
      const { rows: [{ n }] } = await client.query('select count(*)::int as n from circle_activity_todos where activity_id = $1', [activityId]);
      if (n >= maxOpen) return null;
      const { rows } = await client.query('insert into circle_activity_todos (activity_id, user_id, text) values ($1, $2, $3) returning id', [activityId, userId, text]);
      return rows[0].id;
    });
  },
  async getTodo(id) {
    if (!okId(id)) return null;
    const { rows } = await pool.query('select id, activity_id, user_id, text, assignee_id from circle_activity_todos where id = $1', [id]);
    const r = rows[0];
    return r ? { id: r.id, activityId: r.activity_id, userId: r.user_id, text: r.text, assigneeId: r.assignee_id } : null;
  },
  // Sahibi hala from ise to yapar; bu arada degistiyse (ya da madde silindiyse) false
  async assignTodo(id, from, to) {
    const { rowCount } = await pool.query(
      'update circle_activity_todos set assignee_id = $3::uuid where id = $1 and assignee_id is not distinct from $2::uuid',
      [id, from, to],
    );
    return rowCount > 0;
  },
  async removeTodo(id) {
    await pool.query('delete from circle_activity_todos where id = $1', [id]);
  },

  async reportPhoto(id) {
    const { rows } = await pool.query('select photo from circle_activity_reports where id = $1', [id]);
    return rows[0]?.photo ?? null;
  },
  async getReport(id) {
    if (!okId(id)) return null;
    const { rows } = await pool.query('select id, activity_id, user_id from circle_activity_reports where id = $1', [id]);
    return rows[0] ? { id: rows[0].id, activityId: rows[0].activity_id, userId: rows[0].user_id } : null;
  },
  // patch: { note } ya da { note, photo }; photo alani yoksa fotografa dokunulmaz
  async updateReport(id, { note, photo }) {
    if (photo === undefined) await pool.query('update circle_activity_reports set note = $2, edited_at = now() where id = $1', [id, note]);
    else await pool.query('update circle_activity_reports set note = $2, photo = $3, edited_at = now() where id = $1', [id, note, photo]);
  },
  async removeReport(id) {
    await pool.query('delete from circle_activity_reports where id = $1', [id]);
  },
});
