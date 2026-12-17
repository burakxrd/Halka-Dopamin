import { withLock } from '../db/locked.js';
import { FREE_MAX_GROUPS, FREE_MAX_MEMBERS } from '../../domain/Classroom.js';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const okId = (id) => typeof id === 'string' && UUID_RE.test(id);
// Kisinin grup sayilari (kurdugu / uye oldugu) bu anahtarla kilitlenir: ayni anda gelen iki istek siniri asamaz
const userKey = (userId) => `class-user|${userId}`;
// (c: circles takma adi) Grubu kuranin Grup Paketi acik mi
const PAID_SQL = `exists (select 1 from user_packages p where p.user_id = c.created_by and p.package = 'classroom'
                  and (p.expires_at is null or p.expires_at > now()))`;
// Uye sayisi: kuran haric herkes (yoneticiler dahil)
const MEMBERS_SQL = `(select count(*)::int from class_members m where m.circle_id = c.id and m.user_id is distinct from c.created_by)`;
// Grup acik mi: kuranin paketi var ya da grup ucretsiz sinirin icinde (kuranin tek grubu ve en fazla 10 uye).
// Kapaliysa grup salt okunur. Sabitler domain'den gelir (kullanici girdisi degil).
const OPEN_SQL = `(${PAID_SQL} or ((select count(*) from circles o where o.created_by = c.created_by and o.kind = 'class') <= ${FREE_MAX_GROUPS}
                  and ${MEMBERS_SQL} <= ${FREE_MAX_MEMBERS}))`;

/** Gruplar (sinif, ekip, kurs, topluluk): circles (kind = 'class') + class_members */
export const makeClassRepository = (pool) => ({
  // 'teacher' (yonetici) | 'student' (uye) | null
  async roleIn(circleId, userId) {
    if (!okId(circleId)) return null;
    const { rows } = await pool.query('select role from class_members where circle_id = $1 and user_id = $2', [circleId, userId]);
    return rows[0]?.role ?? null;
  },

  async isOpen(circleId) {
    const { rows } = await pool.query(`select ${OPEN_SQL} as open from circles c where c.id = $1`, [circleId]);
    return Boolean(rows[0]?.open);
  },

  // Once kuran, sonra yoneticiler, sonra katilma sirasi. Grup en fazla 101 kisi (GROUP_MAX_MEMBERS + kuran).
  // Gorev takibi: grubun son 180 gundeki (ve acik) projelerinin gorevleri uzerinden uye basina ozet.
  // total: gorev sayisi, submitted: teslim, late: teslim gunu gectikten sonra teslim,
  // missed: teslim gunu gecmis ve teslim edilmemis; uye gruba teslim gununden sonra katildiysa sayilmaz.
  // Sayim SQL'de; en yeni 500 gorev, uye sayisi sinirli.
  async taskProgress(circleId, today) {
    const { rows } = await pool.query(
      `with t as (
         select t.id, t.due_on from circle_activity_todos t join circle_activities a on a.id = t.activity_id
          where a.circle_id = $1 and (a.status = 'active' or a.created_at > now() - interval '180 days')
          order by t.created_at desc
          limit 500)
       select m.user_id,
              count(*)::int as total,
              count(r.id)::int as submitted,
              count(r.id) filter (where t.due_on is not null and r.day > t.due_on)::int as late,
              count(*) filter (where r.id is null and t.due_on < $2::date and t.due_on >= m.joined_at::date)::int as missed
         from class_members m cross join t
         left join circle_activity_reports r on r.todo_id = t.id and r.user_id = m.user_id
        where m.circle_id = $1 and m.role = 'student'
        group by m.user_id
        limit 500`,
      [circleId, today],
    );
    return rows.map((r) => ({ userId: r.user_id, total: r.total, submitted: r.submitted, late: r.late, missed: r.missed }));
  },

  async members(circleId) {
    const { rows } = await pool.query(
      `select m.user_id, u.name, m.role, m.joined_at, m.user_id = c.created_by as owner
         from class_members m join users u on u.id = m.user_id join circles c on c.id = m.circle_id
        where m.circle_id = $1 order by owner desc, m.role = 'teacher' desc, m.joined_at limit 120`,
      [circleId],
    );
    return rows.map((r) => ({ userId: r.user_id, name: r.name, role: r.role, owner: Boolean(r.owner), joinedAt: r.joined_at }));
  },

  async get(circleId) {
    if (!okId(circleId)) return null;
    const { rows } = await pool.query(
      `select c.id, c.name, c.join_code, c.group_type, c.share_reports, c.created_by,
              ${OPEN_SQL} as open, ${PAID_SQL} as paid, ${MEMBERS_SQL} as students
         from circles c where c.id = $1 and c.kind = 'class'`,
      [circleId],
    );
    const r = rows[0];
    return r
      ? {
          id: r.id,
          name: r.name,
          code: r.join_code,
          type: r.group_type,
          shareReports: r.share_reports,
          ownerId: r.created_by,
          open: r.open,
          paid: r.paid,
          students: r.students,
        }
      : null;
  },

  // Kisinin gruplari (en fazla OWNER_MAX_GROUPS + MEMBER_MAX_GROUPS)
  async listFor(userId) {
    const { rows } = await pool.query(
      `select c.id, c.name, c.join_code, c.group_type, c.share_reports, me.role, c.created_by = $1 as owner, ${OPEN_SQL} as open, ${MEMBERS_SQL} as students
         from class_members me join circles c on c.id = me.circle_id
        where me.user_id = $1 order by owner desc, me.role = 'teacher' desc, me.joined_at limit 50`,
      [userId],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      code: r.join_code,
      type: r.group_type,
      shareReports: r.share_reports,
      role: r.role,
      owner: Boolean(r.owner),
      open: r.open,
      students: r.students,
    }));
  },

  // Grup + kuran (yonetici) tek islemde; kisinin kurdugu grup sayisi kilit altinda sayilir. Doluysa null.
  async create(userId, { name, code, type, shareReports }, maxGroups) {
    return withLock(pool, userKey(userId), async (client) => {
      const { rows: [{ n }] } = await client.query(
        `select count(*)::int as n from circles where created_by = $1 and kind = 'class'`,
        [userId],
      );
      if (n >= maxGroups) return null;
      const { rows } = await client.query(
        `insert into circles (kind, name, join_code, group_type, share_reports, created_by)
         values ('class', $1, $2, $3, $4, $5) returning id`,
        [name, code, type, shareReports, userId],
      );
      await client.query(`insert into class_members (circle_id, user_id, role) values ($1, $2, 'teacher')`, [rows[0].id, userId]);
      return rows[0].id;
    });
  },

  // Kodla katilma tek islemde: kisinin kilidi (kac grupta uye) ve grup satirinin kilidi (kac uye) altinda.
  // codes: kodun olasi kayitli bicimleri (GRP- / eski SNF-). Uye siniri kuranin paketine gore maxPaid ya da maxFree.
  // Sonuc: { result: 'ok' | 'invalid' | 'locked' | 'member' | 'full' | 'limit', id?, name?, paid? }
  async join(codes, userId, { maxFree, maxPaid, maxGroups }) {
    return withLock(pool, userKey(userId), async (client) => {
      const { rows: [c] } = await client.query(
        `select c.id, c.name, ${OPEN_SQL} as open, ${PAID_SQL} as paid
           from circles c where c.join_code = any($1::text[]) and c.kind = 'class' limit 1 for update of c`,
        [codes],
      );
      if (!c) return { result: 'invalid' };
      if (!c.open) return { result: 'locked' }; // salt okunur grup yeni uye almaz
      const { rows: [s] } = await client.query(
        `select exists (select 1 from class_members where circle_id = $1 and user_id = $2) as member,
                (select count(*)::int from class_members m join circles o on o.id = m.circle_id
                  where m.circle_id = $1 and m.user_id is distinct from o.created_by) as members,
                (select count(*)::int from class_members m join circles o on o.id = m.circle_id
                  where m.user_id = $2 and o.created_by is distinct from $2) as mine`,
        [c.id, userId],
      );
      if (s.member) return { result: 'member' };
      if (s.members >= (c.paid ? maxPaid : maxFree)) return { result: 'full', paid: c.paid };
      if (s.mine >= maxGroups) return { result: 'limit' };
      await client.query(`insert into class_members (circle_id, user_id, role) values ($1, $2, 'student')`, [c.id, userId]);
      return { result: 'ok', id: c.id, name: c.name };
    });
  },

  async setCode(circleId, code) {
    await pool.query(`update circles set join_code = $2 where id = $1 and kind = 'class'`, [circleId, code]);
  },

  // Ad ve gizlilik ayari; verilmeyen alan degismez
  async update(circleId, { name, shareReports }) {
    await pool.query(
      `update circles set name = coalesce($2, name), share_reports = coalesce($3, share_reports) where id = $1 and kind = 'class'`,
      [circleId, name ?? null, shareReports ?? null],
    );
  },

  // Yonetici yapar ya da yoneticiligi alir. Kuranin rolu degismez. Degisen oldu mu?
  async setRole(circleId, userId, role) {
    if (!okId(userId)) return false;
    const { rowCount } = await pool.query(
      `update class_members m set role = $3 from circles c
        where c.id = m.circle_id and m.circle_id = $1 and m.user_id = $2 and m.user_id is distinct from c.created_by`,
      [circleId, userId, role],
    );
    return rowCount > 0;
  },

  // Uyeyi cikarir (managers: yoneticiler de cikabilir). Kuran cikarilamaz. Ayrilma ani kaydedilir. Cikan oldu mu?
  async removeMember(circleId, userId, { managers = false } = {}) {
    if (!okId(userId)) return false;
    const { rowCount } = await pool.query(
      `with gone as (
        delete from class_members m using circles c
         where c.id = m.circle_id and m.circle_id = $1 and m.user_id = $2 and m.user_id is distinct from c.created_by
           and (m.role = 'student' or $3)
        returning m.circle_id, m.user_id, m.joined_at)
       insert into circle_departures (circle_id, user_id, joined_at) select circle_id, user_id, joined_at from gone
       on conflict (circle_id, user_id) do update set joined_at = excluded.joined_at, left_at = excluded.left_at`,
      [circleId, userId, managers],
    );
    return rowCount > 0;
  },

  // Projeler, gorevler, teslimler ve uyelikler "on delete cascade" ile birlikte silinir
  async remove(circleId) {
    await pool.query(`delete from circles where id = $1 and kind = 'class'`, [circleId]);
  },
});
