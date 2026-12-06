const UUID_RE = /^[0-9a-f-]{36}$/i;

/** @returns {import('../../application/ports.js').CircleRepository} */
export const makeCircleRepository = (pool) => ({
  async membershipOf(userId) {
    const { rows } = await pool.query(
      `select m.circle_id, m.paused, m.notify_struggle, m.share_habits, c.goal
         from circle_members m join circles c on c.id = m.circle_id where m.user_id = $1`,
      [userId],
    );
    const r = rows[0];
    return r ? { circleId: r.circle_id, paused: r.paused, notifyStruggle: r.notify_struggle, shareHabits: r.share_habits, goal: r.goal } : null;
  },

  async members(circleId) {
    const { rows } = await pool.query(
      `select m.user_id, u.name, m.paused, m.notify_struggle from circle_members m join users u on u.id = m.user_id
        where m.circle_id = $1 order by m.joined_at`,
      [circleId],
    );
    return rows.map((r) => ({ userId: r.user_id, name: r.name, paused: r.paused, notifyStruggle: r.notify_struggle }));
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
    // Gruptan ayrilanla surmekte olan oyunlar da kapanir
    await pool.query('delete from games where circle_id = $1 and $2 in (player1, player2)', [circleId, userId]);
    await pool.query('delete from circle_pokes where circle_id = $1 and $2 in (from_user, to_user)', [circleId, userId]);
    // Son uye de ayrildiysa cemberi tamamen kaldir
    await pool.query('delete from circles c where c.id = $1 and not exists (select 1 from circle_members where circle_id = c.id)', [circleId]);
  },
  // Hedef gercekten degistiyse eski hedefin "bugun yaptim" isaretleri silinir
  async setGoal(circleId, goal) {
    const { rowCount } = await pool.query('update circles set goal = $2 where id = $1 and goal is distinct from $2', [circleId, goal]);
    if (rowCount) await pool.query('delete from circle_goal_marks where circle_id = $1', [circleId]);
  },
  async countMembers(circleId) {
    const { rows } = await pool.query('select count(*)::int as n from circle_members where circle_id = $1', [circleId]);
    return rows[0].n;
  },
  async setMemberFlags(circleId, userId, { paused, notifyStruggle, shareHabits }) {
    await pool.query(
      `update circle_members set paused = coalesce($3, paused), notify_struggle = coalesce($4, notify_struggle),
              share_habits = coalesce($5, share_habits)
        where circle_id = $1 and user_id = $2`,
      [circleId, userId, paused ?? null, notifyStruggle ?? null, shareHabits ?? null],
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

  // ---- Bugun yapilanlar ----
  // Birakilmaya calisilan ve sinirlanan aliskanliklar hassas olabilir; hicbir zaman gosterilmez
  async activityOn(circleId, day) {
    const { rows } = await pool.query(
      `select l.user_id, h.name, h.icon, h.color, l.updated_at
         from habit_logs l join habits h on h.id = l.habit_id join circle_members m on m.user_id = l.user_id
        where m.circle_id = $1 and m.share_habits and not m.paused and l.day = $2 and l.status in ('done', 'mini')
          and h.kind = 'build' and h.measure <> 'max' and h.archived_at is null
        order by l.updated_at desc`,
      [circleId, day],
    );
    return rows.map((r) => ({ userId: r.user_id, name: r.name, icon: r.icon, color: r.color, at: r.updated_at }));
  },

  // ---- Durtme ----
  // Ayni kisi 30 dakikada bir durtulebilir; daha erkense false
  async poke(circleId, from, to) {
    const { rowCount } = await pool.query(
      `insert into circle_pokes (circle_id, from_user, to_user)
       select $1::uuid, $2::uuid, $3::uuid where not exists (
         select 1 from circle_pokes where from_user = $2::uuid and to_user = $3::uuid and created_at > now() - interval '30 minutes')
       returning id`,
      [circleId, from, to],
    );
    return rowCount > 0;
  },
  async unseenPokes(userId) {
    const { rows } = await pool.query(
      `select p.from_user, u.name, max(p.created_at) as at from circle_pokes p join users u on u.id = p.from_user
        where p.to_user = $1 and p.seen_at is null group by 1, 2 order by at desc`,
      [userId],
    );
    return rows.map((r) => ({ userId: r.from_user, name: r.name, at: r.at }));
  },
  async recentlyPoked(userId) {
    const { rows } = await pool.query(
      `select distinct to_user from circle_pokes where from_user = $1 and created_at > now() - interval '30 minutes'`,
      [userId],
    );
    return rows.map((r) => r.to_user);
  },
  async seePokes(userId) {
    await pool.query('update circle_pokes set seen_at = now() where to_user = $1 and seen_at is null', [userId]);
  },
  async gamesWaiting(userId) {
    const { rows } = await pool.query(`select count(*)::int as n from games where turn = $1 and status = 'active'`, [userId]);
    return rows[0].n;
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
