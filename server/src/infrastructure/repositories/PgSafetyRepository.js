import { withLock } from '../db/locked.js';
import { inTransaction, leaveCircle } from './PgCircleRepository.js';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const okId = (id) => typeof id === 'string' && UUID_RE.test(id);

// Sikayetler ve engellemeler
export const makeSafetyRepository = (pool) => ({
  // Iki yonde engeller; iki kosul da ayri index kullanir
  async involving(userId) {
    const { rows } = await pool.query(
      `select blocked_id as id, true as mine from user_blocks where blocker_id = $1
       union all select blocker_id, false from user_blocks where blocked_id = $1`,
      [userId],
    );
    const ids = (mine) => new Set(rows.filter((r) => r.mine === mine).map((r) => r.id));
    return { mine: ids(true), theirs: ids(false) };
  },

  async sharesGroup(a, b) {
    if (!okId(b)) return false;
    const { rows } = await pool.query(
      `select exists (select 1 from circle_members x join circle_members y on y.circle_id = x.circle_id where x.user_id = $1 and y.user_id = $2)
           or exists (select 1 from class_members x join class_members y on y.circle_id = x.circle_id where x.user_id = $1 and y.user_id = $2) as ok`,
      [a, b],
    );
    return rows[0].ok;
  },

  // Zaten engelliyse sorun degil; sinir doluysa false. Sayim kisi basina kilit altinda.
  async block(blocker, blocked, max) {
    return withLock(pool, `block|${blocker}`, async (client) => {
      const { rows: [s] } = await client.query(
        'select count(*)::int as n, coalesce(bool_or(blocked_id = $2), false) as already from user_blocks where blocker_id = $1',
        [blocker, blocked],
      );
      if (s.already) return true;
      if (s.n >= max) return false;
      await client.query('insert into user_blocks (blocker_id, blocked_id) values ($1, $2)', [blocker, blocked]);
      await client.query(
        `delete from games where status = 'active' and ((player1 = $1 and player2 = $2) or (player1 = $2 and player2 = $1))`,
        [blocker, blocked],
      );
      await client.query('delete from circle_pokes where (from_user = $1 and to_user = $2) or (from_user = $2 and to_user = $1)', [blocker, blocked]);
      return true;
    });
  },
  async unblock(blocker, blocked) {
    if (!okId(blocked)) return;
    await pool.query('delete from user_blocks where blocker_id = $1 and blocked_id = $2', [blocker, blocked]);
  },
  async listBlocked(userId, limit) {
    const { rows } = await pool.query(
      `select b.blocked_id, u.name from user_blocks b join users u on u.id = b.blocked_id
        where b.blocker_id = $1 order by b.created_at desc limit $2`,
      [userId, limit],
    );
    return rows.map((r) => ({ userId: r.blocked_id, name: r.name }));
  },

  // Ayni kisi ayni seye tek acik sikayet yazar (kismi unique index); son 24 saatteki sayi kilit altinda.
  // Sonuc: { result: 'ok', id } | { result: 'duplicate' } | { result: 'limit' }
  async createComplaint({ reporterId, reportedId, kind, postId, circleId, reason, details, snapshot }, maxPerDay) {
    return withLock(pool, `complaint|${reporterId}`, async (client) => {
      const { rows: [{ n }] } = await client.query(
        `select count(*)::int as n from content_complaints where reporter_id = $1 and created_at > now() - interval '1 day'`,
        [reporterId],
      );
      if (n >= maxPerDay) return { result: 'limit' };
      const { rows } = await client.query(
        `insert into content_complaints (reporter_id, reported_id, kind, post_id, circle_id, reason, details, snapshot)
         values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing returning id`,
        [reporterId, reportedId, kind, postId, circleId, reason, details, snapshot],
      );
      return rows[0] ? { result: 'ok', id: rows[0].id } : { result: 'duplicate' };
    });
  },

  // ---- Yonetici komutu (npm run complaints) ----
  async listComplaints(limit = 100) {
    const { rows } = await pool.query(
      `select c.id, c.kind, c.reason, c.details, c.snapshot, c.created_at, c.circle_id, u.name as reported, r.name as reporter
         from content_complaints c join users u on u.id = c.reported_id left join users r on r.id = c.reporter_id
        where c.status = 'open' order by c.created_at limit $1`,
      [limit],
    );
    return rows;
  },
  // Sikayeti kapatir; istenirse ayni islemde paylasimi siler ve kisiyi o gruptan cikarir. Acik sikayet yoksa null.
  async resolveComplaint(id, { deletePost = false, removeMember = false } = {}) {
    if (!okId(id)) return null;
    return inTransaction(pool, async (client) => {
      const { rows: [c] } = await client.query(
        `update content_complaints set status = 'resolved', resolved_at = now() where id = $1 and status = 'open' returning post_id, circle_id, reported_id`,
        [id],
      );
      if (!c) return null;
      const done = { post: false, member: false };
      if (deletePost && c.post_id) {
        done.post = (await client.query('delete from circle_activity_reports where id = $1', [c.post_id])).rowCount > 0;
      }
      if (removeMember && c.circle_id) {
        const { rows: [g] } = await client.query('select kind, created_by from circles where id = $1', [c.circle_id]);
        const isClass = g?.kind === 'class';
        const table = isClass ? 'class_members' : 'circle_members';
        const { rowCount } = await client.query(`select 1 from ${table} where circle_id = $1 and user_id = $2`, [c.circle_id, c.reported_id]);
        // Kuran kisi kendi grubundan cikarilamaz: grup sahipsiz kalir
        if (rowCount && !(isClass && g.created_by === c.reported_id)) {
          if (isClass) await client.query('delete from class_members where circle_id = $1 and user_id = $2', [c.circle_id, c.reported_id]);
          else await leaveCircle(client, c.circle_id, c.reported_id);
          done.member = true;
        }
      }
      return done;
    });
  },
});
