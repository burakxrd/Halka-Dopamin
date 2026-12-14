import { withLock } from '../db/locked.js';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const okId = (id) => typeof id === 'string' && UUID_RE.test(id);
// Kisinin sinif sayilari (ogretmen/ogrenci) bu anahtarla kilitlenir: ayni anda gelen iki istek siniri asamaz
const userKey = (userId) => `class-user|${userId}`;
// Sinifin ogretmeninin Sinif Paketi acik mi (c: circles takma adi). Kapaliysa sinif salt okunur.
const OPEN_SQL = `exists (select 1 from class_members t join user_packages p on p.user_id = t.user_id and p.package = 'classroom'
                  where t.circle_id = c.id and t.role = 'teacher' and (p.expires_at is null or p.expires_at > now()))`;

/** Siniflar: circles (kind = 'class') + class_members */
export const makeClassRepository = (pool) => ({
  // 'teacher' | 'student' | null
  async roleIn(circleId, userId) {
    if (!okId(circleId)) return null;
    const { rows } = await pool.query('select role from class_members where circle_id = $1 and user_id = $2', [circleId, userId]);
    return rows[0]?.role ?? null;
  },

  async isOpen(circleId) {
    const { rows } = await pool.query(`select ${OPEN_SQL} as open from circles c where c.id = $1`, [circleId]);
    return Boolean(rows[0]?.open);
  },

  // Ogretmen once, sonra katilma sirasi. Sinif en fazla 41 kisi (CLASS_MAX_STUDENTS + ogretmen).
  async members(circleId) {
    const { rows } = await pool.query(
      `select m.user_id, u.name, m.role from class_members m join users u on u.id = m.user_id
        where m.circle_id = $1 order by m.role = 'teacher' desc, m.joined_at limit 100`,
      [circleId],
    );
    return rows.map((r) => ({ userId: r.user_id, name: r.name, role: r.role }));
  },

  async get(circleId) {
    if (!okId(circleId)) return null;
    const { rows } = await pool.query(
      `select c.id, c.name, c.join_code, ${OPEN_SQL} as open,
              (select count(*)::int from class_members m where m.circle_id = c.id and m.role = 'student') as students
         from circles c where c.id = $1 and c.kind = 'class'`,
      [circleId],
    );
    const r = rows[0];
    return r ? { id: r.id, name: r.name, code: r.join_code, open: r.open, students: r.students } : null;
  },

  // Kisinin siniflari (en fazla TEACHER_MAX_CLASSES + STUDENT_MAX_CLASSES)
  async listFor(userId) {
    const { rows } = await pool.query(
      `select c.id, c.name, c.join_code, me.role, ${OPEN_SQL} as open,
              (select count(*)::int from class_members m where m.circle_id = c.id and m.role = 'student') as students
         from class_members me join circles c on c.id = me.circle_id
        where me.user_id = $1 order by me.role = 'teacher' desc, me.joined_at limit 50`,
      [userId],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, code: r.join_code, role: r.role, open: r.open, students: r.students }));
  },

  // Sinif + ogretmen tek islemde; ogretmenin sinif sayisi kilit altinda sayilir. Doluysa null.
  async create(userId, { name, code }, maxClasses) {
    return withLock(pool, userKey(userId), async (client) => {
      const { rows: [{ n }] } = await client.query(
        `select count(*)::int as n from class_members where user_id = $1 and role = 'teacher'`,
        [userId],
      );
      if (n >= maxClasses) return null;
      const { rows } = await client.query(
        `insert into circles (kind, name, join_code, created_by) values ('class', $1, $2, $3) returning id`,
        [name, code, userId],
      );
      await client.query(`insert into class_members (circle_id, user_id, role) values ($1, $2, 'teacher')`, [rows[0].id, userId]);
      return rows[0].id;
    });
  },

  // Kodla katilma tek islemde: kisinin kilidi (kac sinifta ogrenci) ve sinif satirinin kilidi (kac ogrenci) altinda.
  // Sonuc: { result: 'ok' | 'invalid' | 'locked' | 'member' | 'full' | 'limit', id?, name? }
  async join(code, userId, { maxStudents, maxClasses }) {
    return withLock(pool, userKey(userId), async (client) => {
      const { rows: [c] } = await client.query(
        `select c.id, c.name, ${OPEN_SQL} as open from circles c where c.join_code = $1 and c.kind = 'class' for update of c`,
        [code],
      );
      if (!c) return { result: 'invalid' };
      if (!c.open) return { result: 'locked' }; // ogretmenin paketi bitti: yeni ogrenci alinmaz
      const { rows: [s] } = await client.query(
        `select exists (select 1 from class_members where circle_id = $1 and user_id = $2) as member,
                (select count(*)::int from class_members where circle_id = $1 and role = 'student') as students,
                (select count(*)::int from class_members where user_id = $2 and role = 'student') as mine`,
        [c.id, userId],
      );
      if (s.member) return { result: 'member' };
      if (s.students >= maxStudents) return { result: 'full' };
      if (s.mine >= maxClasses) return { result: 'limit' };
      await client.query(`insert into class_members (circle_id, user_id, role) values ($1, $2, 'student')`, [c.id, userId]);
      return { result: 'ok', id: c.id, name: c.name };
    });
  },

  async setCode(circleId, code) {
    await pool.query(`update circles set join_code = $2 where id = $1 and kind = 'class'`, [circleId, code]);
  },

  // Yalnizca ogrenci cikar (ogretmen cikarilamaz). Cikan oldu mu?
  async removeStudent(circleId, userId) {
    if (!okId(userId)) return false;
    const { rowCount } = await pool.query(
      `delete from class_members where circle_id = $1 and user_id = $2 and role = 'student'`,
      [circleId, userId],
    );
    return rowCount > 0;
  },

  // Dersler, odevler, teslimler ve uyelikler "on delete cascade" ile birlikte silinir
  async remove(circleId) {
    await pool.query(`delete from circles where id = $1 and kind = 'class'`, [circleId]);
  },
});
