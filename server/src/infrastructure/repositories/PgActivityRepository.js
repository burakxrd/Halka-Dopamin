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
  // circleIds: tek grup ya da grup listesi
  async list(circleIds) {
    const { rows } = await pool.query(
      `select ${COLS} from circle_activities
        where circle_id = any($1::uuid[]) and (status = 'active' or created_at > now() - interval '90 days')
        order by status, created_at desc limit 40`,
      [[].concat(circleIds)],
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

  // Son gunu yaklasan suren projelerin bildirim asamalarini alir (leads: kac gun kala). Kayit ayni ifadede yazilir:
  // ayni asama proje ve tarih basina bir kez gelir, iki sunucu ayni anda calissa da.
  // Bugun acilan proje atlanir: son gununu herkes yeni secmistir.
  async claimDeadlines(today, leads, timezone, limit) {
    const { rows } = await pool.query(
      `with due as (
         select a.id, a.ends_on, l.lead from circle_activities a join unnest($2::int[]) l(lead) on a.ends_on = $1::date + l.lead
          where a.status = 'active' and a.created_at < ($1::date)::timestamp at time zone $3
            and not exists (select 1 from activity_deadline_notices n where n.activity_id = a.id and n.ends_on = a.ends_on and n.lead = l.lead)
          order by a.ends_on limit $4
       ), claimed as (
         insert into activity_deadline_notices (activity_id, ends_on, lead) select id, ends_on, lead from due
         on conflict do nothing returning activity_id, ends_on, lead
       )
       select a.id, a.title, a.circle_id, c.name as group_name, c.kind, k.lead, to_char(k.ends_on, 'YYYY-MM-DD') as ends_on
         from claimed k join circle_activities a on a.id = k.activity_id join circles c on c.id = a.circle_id`,
      [today, leads, timezone, limit],
    );
    return rows.map((r) => ({ id: r.id, title: r.title, circleId: r.circle_id, group: r.group_name, isClass: r.kind === 'class', lead: r.lead, endsOn: r.ends_on }));
  },
  // Projenin grubundaki herkes ve bildirim tercihleri (arkadas grubunda en fazla 6, digerlerinde 101 kisi). Ara verene gitmez.
  async deadlinePeople(circleId) {
    const { rows } = await pool.query(
      `select m.user_id, p.data as prefs from (
         select user_id from circle_members where circle_id = $1 and not paused
         union select user_id from class_members where circle_id = $1
       ) m left join user_prefs p on p.user_id = m.user_id limit 200`,
      [circleId],
    );
    return rows.map((r) => ({ userId: r.user_id, prefs: r.prefs ?? {} }));
  },

  // Uye basina paylasim sayisi ve son paylasim gunu
  async stats(ids) {
    const { rows } = await pool.query(
      `select activity_id, user_id, count(*)::int as count, to_char(max(day), 'YYYY-MM-DD') as last_day
         from circle_activity_reports where activity_id = any($1::uuid[]) group by activity_id, user_id`,
      [ids],
    );
    return rows.map((r) => ({ activityId: r.activity_id, userId: r.user_id, count: r.count, lastDay: r.last_day }));
  },

  // Grup gelisimi: uye ve baslik basina paylasim sayisi. total: butun zamanlar, count: from-to arasi,
  // done: bunlardan yapilacaklar listesinden bitirilen is ya da gorev teslimi olanlar.
  // days: kisinin o aralikta paylasim yaptigi gun sayisi (butun basliklar birlikte; kisinin her satirinda ayni).
  // joinedAt, leftAt: gruptan ayrildiysa son uyeliginin basi ve sonu (kayit tutulmadan ayrildiysa null).
  // (activity_id, created_at) index'i ile tek projenin satirlari okunur; sayim SQL'de.
  async contributions(activityId, from, to) {
    const { rows } = await pool.query(
      `with rep as (select user_id, topic, day, from_todo, todo_id from circle_activity_reports where activity_id = $1),
            active as (select user_id, count(distinct day)::int as days from rep where day between $2::date and $3::date group by user_id)
       select r.user_id, u.name, r.topic, x.joined_at, x.left_at, coalesce(d.days, 0) as days, count(*)::int as total,
              count(*) filter (where r.day between $2::date and $3::date)::int as count,
              count(*) filter (where r.day between $2::date and $3::date and (r.from_todo or r.todo_id is not null))::int as done
         from rep r join users u on u.id = r.user_id left join active d on d.user_id = r.user_id
         join circle_activities a on a.id = $1
         left join circle_departures x on x.circle_id = a.circle_id and x.user_id = r.user_id
        group by r.user_id, u.name, r.topic, d.days, x.joined_at, x.left_at order by total desc limit 5000`,
      [activityId, from, to],
    );
    return rows.map((r) => ({ userId: r.user_id, name: r.name, topic: r.topic, total: r.total, count: r.count, done: r.done, days: r.days, joinedAt: r.joined_at, leftAt: r.left_at }));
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

  // Son paylasimlar (varsayilan 50). users verilirse yalnizca o kisilerin paylasimlari (sinifta ogrenci gorunumu).
  // exclude: bu kisilerin paylasimlari gelmez (engellenenler).
  // Suzgecler: q (not ya da bitirilen isin metninde, buyuk/kucuk harf duyarsiz), from/to (gun), before (sayfa).
  // (activity_id, created_at desc) index'i kullanilir; proje basina satir sayisi sinirli oldugu icin ilike yeterli.
  async reports(activityId, { users = null, exclude = [], q = null, topic = null, from = null, to = null, before = null, limit = 50 } = {}) {
    const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const { rows } = await pool.query(
      `select r.id, r.user_id, u.name, to_char(r.day, 'YYYY-MM-DD') as day, r.note, r.created_at, r.edited_at, r.photo is not null as has_photo, r.todo_id, r.todo_text, r.topic, r.quoted_user_id, qu.name as quoted_name
         from circle_activity_reports r join users u on u.id = r.user_id left join users qu on qu.id = r.quoted_user_id
        where r.activity_id = $1 and ($2::uuid[] is null or r.user_id = any($2::uuid[]))
          and ($4::text is null or r.note ilike $4 or r.todo_text ilike $4)
          and ($5::date is null or r.day >= $5::date) and ($6::date is null or r.day <= $6::date)
          and ($7::timestamptz is null or r.created_at < $7::timestamptz)
          and ($8::text is null or r.topic = $8)
          and r.user_id <> all($9::uuid[])
        order by r.created_at desc limit $3`,
      [activityId, users, Math.min(Number(limit) || 50, 200), like, from, to, before, topic, exclude],
    );
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      todoId: r.todo_id,
      todoText: r.todo_text,
      topic: r.topic,
      quotedUserId: r.quoted_user_id,
      quotedName: r.quoted_name,
      name: r.name,
      day: r.day,
      note: r.note,
      hasPhoto: r.has_photo,
      createdAt: r.created_at,
      editedAt: r.edited_at,
    }));
  },
  // todoId verilirse madde ayni islemde yapilacaklardan silinir, metni paylasima yazilir; madde yoksa
  // (ayni anda baskasi yapti ya da sildi) hicbir sey yazilmaz, null doner. quoted: yapilanlardan alintilanan { text, userId }.
  // topic: undefined ise isin ya da alintinin basligi, null ise basliksiz. Sonuc: { id, todoText }
  async addReport(activityId, userId, { day, note, photo = null, todoId = null, quoted = null, topic: chosen }) {
    if (todoId && !okId(todoId)) return null;
    const client = await pool.connect();
    try {
      await client.query('begin');
      let todoText = quoted?.text ?? null;
      let topic = quoted?.topic ?? null;
      if (todoId) {
        const { rows: [t] } = await client.query('delete from circle_activity_todos where id = $1 and activity_id = $2 returning text, topic', [todoId, activityId]);
        if (!t) {
          await client.query('rollback');
          return null;
        }
        todoText = t.text;
        topic = t.topic;
      }
      if (chosen !== undefined) topic = chosen;
      const { rows } = await client.query(
        'insert into circle_activity_reports (activity_id, user_id, day, note, photo, from_todo, todo_text, quoted_user_id, topic) values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id',
        [activityId, userId, day, note, photo, Boolean(todoId), todoText, quoted?.userId ?? null, topic],
      );
      await client.query('commit');
      return { id: rows[0].id, todoText };
    } catch (e) {
      await client.query('rollback').catch(() => {}); // asil hata asagida firlatilir
      throw e;
    } finally {
      client.release();
    }
  },

  // Odev teslimi (sinif): odev listede kalir. Ayni ogrenci ayni odevi bir kez teslim eder (unique index).
  // Sonuc: { result: 'ok', id } | { result: 'missing' } (odev yok) | { result: 'duplicate' }
  async submit(activityId, userId, todoId, { day, note, photo = null }) {
    if (!okId(todoId)) return { result: 'missing' };
    const { rows } = await pool.query(
      `insert into circle_activity_reports (activity_id, user_id, day, note, photo, todo_id)
       select $1, $2, $3, $4, $5, t.id from circle_activity_todos t where t.id = $6 and t.activity_id = $1
       on conflict (todo_id, user_id) where todo_id is not null do nothing
       returning id`,
      [activityId, userId, day, note, photo, todoId],
    );
    if (rows[0]) return { result: 'ok', id: rows[0].id };
    const { rows: [t] } = await pool.query('select 1 from circle_activity_todos where id = $1 and activity_id = $2', [todoId, activityId]);
    return { result: t ? 'duplicate' : 'missing' };
  },
  // Hangi ogrenci hangi odevi teslim etti (en fazla 30 odev x 40 ogrenci)
  async submissions(activityId) {
    const { rows } = await pool.query(
      `select todo_id, user_id, to_char(day, 'YYYY-MM-DD') as day
         from circle_activity_reports where activity_id = $1 and todo_id is not null limit 2000`,
      [activityId],
    );
    return rows.map((r) => ({ todoId: r.todo_id, userId: r.user_id, day: r.day }));
  },

  // Gorev hatirlatmasi: ayni gorev icin gunde bir kez (birincil anahtar). Ilk kayitta true.
  async remindOnce(todoId, day, sentBy) {
    if (!okId(todoId)) return false;
    const { rowCount } = await pool.query(
      'insert into todo_reminders (todo_id, day, sent_by) values ($1, $2, $3) on conflict (todo_id, day) do nothing',
      [todoId, day, sentBy],
    );
    return rowCount === 1;
  },

  // Projenin bugun hatirlatilmis gorevleri
  async remindedOn(activityId, day) {
    const { rows } = await pool.query(
      `select r.todo_id from todo_reminders r join circle_activity_todos t on t.id = r.todo_id
        where t.activity_id = $1 and r.day = $2 limit 200`,
      [activityId, day],
    );
    return rows.map((r) => r.todo_id);
  },

  // Acik yapilacaklar, eklenme sirasiyla (sayisi TODO_MAX_OPEN ile sinirli)
  async todos(activityId) {
    const { rows } = await pool.query(
      `select id, user_id, text, topic, assignee_id, to_char(due_on, 'YYYY-MM-DD') as due_on
         from circle_activity_todos where activity_id = $1 order by created_at, id limit 100`,
      [activityId],
    );
    return rows.map((r) => ({ id: r.id, userId: r.user_id, text: r.text, topic: r.topic, assigneeId: r.assignee_id, dueOn: r.due_on }));
  },
  // Kisiye verilmis (ya da ustlendigi) acik isler: hala uyesi oldugu arkadas gruplarinin suren projelerinden.
  // Son gunu yakin olan proje once. En fazla 5 grup x 3 proje x 30 madde; yine de sinirli okunur.
  async todosOf(userId, limit) {
    const { rows } = await pool.query(
      `select t.id, t.text, a.id as activity_id, a.title, to_char(a.ends_on, 'YYYY-MM-DD') as ends_on
         from circle_activity_todos t
         join circle_activities a on a.id = t.activity_id and a.status = 'active'
         join circle_members m on m.circle_id = a.circle_id and m.user_id = t.assignee_id
        where t.assignee_id = $1
        order by a.ends_on nulls last, t.created_at, t.id limit $2`,
      [userId, limit],
    );
    return rows.map((r) => ({ id: r.id, text: r.text, activityId: r.activity_id, project: r.title, endsOn: r.ends_on }));
  },
  // Projedeki acik madde sayisi maxOpen'in altindaysa ekler (proje basina kilit altinda); doluysa null.
  // dueOn: odevin teslim gunu (yalnizca sinifta)
  async addTodo(activityId, userId, text, maxOpen, dueOn = null, topic = null) {
    return withLock(pool, `todo|${activityId}`, async (client) => {
      const { rows: [{ n }] } = await client.query('select count(*)::int as n from circle_activity_todos where activity_id = $1', [activityId]);
      if (n >= maxOpen) return null;
      const { rows } = await client.query(
        'insert into circle_activity_todos (activity_id, user_id, text, due_on, topic) values ($1, $2, $3, $4, $5) returning id',
        [activityId, userId, text, dueOn, topic],
      );
      return rows[0].id;
    });
  },
  async getTodo(id) {
    if (!okId(id)) return null;
    const { rows } = await pool.query(
      `select id, activity_id, user_id, text, assignee_id, to_char(due_on, 'YYYY-MM-DD') as due_on from circle_activity_todos where id = $1`,
      [id],
    );
    const r = rows[0];
    return r ? { id: r.id, activityId: r.activity_id, userId: r.user_id, text: r.text, assigneeId: r.assignee_id, dueOn: r.due_on } : null;
  },
  // Sahibi hala from ise to yapar; bu arada degistiyse (ya da madde silindiyse) false
  async assignTodo(id, from, to) {
    const { rowCount } = await pool.query(
      'update circle_activity_todos set assignee_id = $3::uuid where id = $1 and assignee_id is not distinct from $2::uuid',
      [id, from, to],
    );
    return rowCount > 0;
  },
  // Madde bu arada yapildi ya da silindiyse false
  // topic undefined ise baslik degismez, null ise kaldirilir
  async updateTodoText(id, text, topic) {
    const { rowCount } = await pool.query(
      'update circle_activity_todos set text = $2, topic = case when $3 then $4 else topic end where id = $1',
      [id, text, topic !== undefined, topic ?? null],
    );
    return rowCount > 0;
  },
  async removeTodo(id) {
    await pool.query('delete from circle_activity_todos where id = $1', [id]);
  },

  // "Verilerimi indir": kisinin butun paylasimlari. Fotograf ve dosyalar projeden indirilir; burada yalnizca var mi bilgisi.
  async reportsOf(userId, limit) {
    const { rows } = await pool.query(
      `select a.title, to_char(r.day, 'YYYY-MM-DD') as day, r.topic, r.todo_text, r.note, r.photo is not null as has_photo,
              (select count(*)::int from circle_report_files f where f.report_id = r.id) as files
         from circle_activity_reports r join circle_activities a on a.id = r.activity_id
        where r.user_id = $1 order by r.created_at limit $2`,
      [userId, limit],
    );
    return rows.map((r) => ({ project: r.title, day: r.day, topic: r.topic, task: r.todo_text, note: r.note, hasPhoto: r.has_photo, files: r.files }));
  },

  async reportPhoto(id) {
    const { rows } = await pool.query('select photo from circle_activity_reports where id = $1', [id]);
    return rows[0]?.photo ?? null;
  },
  async getReport(id) {
    if (!okId(id)) return null;
    const { rows } = await pool.query('select id, activity_id, user_id, note, todo_id, todo_text, topic, quoted_user_id from circle_activity_reports where id = $1', [id]);
    const r = rows[0];
    return r ? { id: r.id, activityId: r.activity_id, userId: r.user_id, note: r.note, todoId: r.todo_id, todoText: r.todo_text, topic: r.topic, quotedUserId: r.quoted_user_id } : null;
  },
  // patch: { note } ya da { note, photo }; photo alani yoksa fotografa dokunulmaz
  async updateReport(id, { note, photo }) {
    if (photo === undefined) await pool.query('update circle_activity_reports set note = $2, edited_at = now() where id = $1', [id, note]);
    else await pool.query('update circle_activity_reports set note = $2, photo = $3, edited_at = now() where id = $1', [id, note, photo]);
  },
  // Projede kullanilan basliklar, son kullanilan once
  async topics(activityId) {
    const { rows } = await pool.query(
      `select topic from circle_activity_reports where activity_id = $1 and topic is not null
        group by topic order by max(created_at) desc limit 50`,
      [activityId],
    );
    return rows.map((r) => r.topic);
  },
  async setReportTopic(id, topic) {
    await pool.query('update circle_activity_reports set topic = $2 where id = $1', [id, topic]);
  },
  // Yapilacaklardan bitirilen isin paylasimi silinince is, silen kisinin uzerinde listeye doner (ayni islemde).
  // Listede maxOpen madde varsa paylasim yine silinir, is donmez. Sonuc: 'restored' | 'full' | null (listeden gelmemis)
  async removeReport(id, activityId, maxOpen) {
    return withLock(pool, `todo|${activityId}`, async (client) => {
      const { rows: [r] } = await client.query(
        'delete from circle_activity_reports where id = $1 and activity_id = $2 returning user_id, from_todo, todo_text, topic',
        [id, activityId],
      );
      if (!r?.from_todo || !r.todo_text) return null;
      const { rows: [{ n }] } = await client.query('select count(*)::int as n from circle_activity_todos where activity_id = $1', [activityId]);
      if (n >= maxOpen) return 'full';
      await client.query('insert into circle_activity_todos (activity_id, user_id, assignee_id, text, topic) values ($1, $2, $2, $3, $4)', [
        activityId,
        r.user_id,
        r.todo_text,
        r.topic,
      ]);
      return 'restored';
    });
  },
});
