const UUID_RE = /^[0-9a-f-]{36}$/i;

/** @returns {import('../../application/ports.js').CircleRepository} */
export const makeCircleRepository = (pool) => ({
  async membershipOf(userId) {
    const { rows } = await pool.query(
      `select m.circle_id, m.paused, m.notify_struggle, c.goal
         from circle_members m join circles c on c.id = m.circle_id where m.user_id = $1`,
      [userId],
    );
    const r = rows[0];
    return r ? { circleId: r.circle_id, paused: r.paused, notifyStruggle: r.notify_struggle, goal: r.goal } : null;
  },

  async members(circleId) {
    const { rows } = await pool.query(
      `select m.user_id, u.name, m.paused from circle_members m join users u on u.id = m.user_id
        where m.circle_id = $1 order by m.joined_at`,
      [circleId],
    );
    return rows.map((r) => ({ userId: r.user_id, name: r.name, paused: r.paused }));
  },

  // Cember + ilk uye tek islemde
  async createCircle(userId) {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const { rows } = await client.query('insert into circles (created_by) values ($1) returning id', [userId]);
      await client.query('insert into circle_members (circle_id, user_id) values ($1, $2)', [rows[0].id, userId]);
      await client.query('commit');
      return rows[0].id;
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
  },

  async addMember(circleId, userId) {
    await pool.query('insert into circle_members (circle_id, user_id) values ($1, $2)', [circleId, userId]);
  },
  async removeMember(circleId, userId) {
    await pool.query('delete from circle_members where circle_id = $1 and user_id = $2', [circleId, userId]);
    // Son uye de ayrildiysa cemberi tamamen kaldir
    await pool.query('delete from circles c where c.id = $1 and not exists (select 1 from circle_members where circle_id = c.id)', [circleId]);
  },
  async countMembers(circleId) {
    const { rows } = await pool.query('select count(*)::int as n from circle_members where circle_id = $1', [circleId]);
    return rows[0].n;
  },
  async setMemberFlags(circleId, userId, { paused, notifyStruggle }) {
    await pool.query(
      `update circle_members set paused = coalesce($3, paused), notify_struggle = coalesce($4, notify_struggle)
        where circle_id = $1 and user_id = $2`,
      [circleId, userId, paused ?? null, notifyStruggle ?? null],
    );
  },

  // ---- Davetler ----
  async createInvite(circleId, userId, code, expiresAt) {
    await pool.query('insert into circle_invites (code, circle_id, created_by, expires_at) values ($1, $2, $3, $4)', [code, circleId, userId, expiresAt]);
  },
  async findInvite(code) {
    const { rows } = await pool.query(
      `select i.circle_id, i.expires_at, i.used_at, u.name as inviter
         from circle_invites i join users u on u.id = i.created_by where i.code = $1`,
      [code],
    );
    const r = rows[0];
    return r ? { circleId: r.circle_id, expiresAt: r.expires_at, usedAt: r.used_at, inviter: r.inviter } : null;
  },
  // Gecerli ve kullanilmamis kodu tuketir; ayni kod iki kez kullanilamaz
  async consumeInvite(code) {
    const { rows } = await pool.query(
      `update circle_invites set used_at = now() where code = $1 and used_at is null and expires_at > now() returning circle_id`,
      [code],
    );
    return rows[0]?.circle_id ?? null;
  },

  // ---- Yanindayim ----
  async supportsOn(circleId, day) {
    const { rows } = await pool.query('select from_user, to_user from circle_supports where circle_id = $1 and day = $2', [circleId, day]);
    return rows.map((r) => ({ from: r.from_user, to: r.to_user }));
  },
  async setSupport(circleId, from, to, day, on) {
    if (!UUID_RE.test(to)) return;
    if (on) {
      await pool.query(
        'insert into circle_supports (circle_id, from_user, to_user, day) values ($1, $2, $3, $4) on conflict do nothing',
        [circleId, from, to, day],
      );
    } else {
      await pool.query('delete from circle_supports where circle_id = $1 and from_user = $2 and to_user = $3 and day = $4', [circleId, from, to, day]);
    }
  },

  // ---- Ortak hedef ----
  async marksBetween(circleId, from, to) {
    const { rows } = await pool.query('select user_id, day from circle_goal_marks where circle_id = $1 and day between $2 and $3', [
      circleId,
      from,
      to,
    ]);
    return rows.map((r) => ({ userId: r.user_id, day: r.day }));
  },
  async setMark(circleId, userId, day, on) {
    if (on) {
      await pool.query('insert into circle_goal_marks (circle_id, user_id, day) values ($1, $2, $3) on conflict do nothing', [circleId, userId, day]);
    } else {
      await pool.query('delete from circle_goal_marks where circle_id = $1 and user_id = $2 and day = $3', [circleId, userId, day]);
    }
  },
});
