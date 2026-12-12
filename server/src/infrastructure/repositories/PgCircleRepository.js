const UUID_RE = /^[0-9a-f-]{36}$/i;

/** @returns {import('../../application/ports.js').CircleRepository} */
// Bir transaction icinde (client) gruptan ayrilma adimlari. Hesap silme de bunu kullanir.
export const leaveCircle = async (client, circleId, userId) => {
  await client.query('delete from circle_members where circle_id = $1 and user_id = $2', [circleId, userId]);
  // Yalnizca suren oyunlar kapanir; bitenler ve skorlar kalir (skor tablosu zaten yalnizca uyeleri gosterir)
  await client.query(`delete from games where circle_id = $1 and $2 in (player1, player2) and status = 'active'`, [circleId, userId]);
  await client.query('delete from circle_pokes where circle_id = $1 and $2 in (from_user, to_user)', [circleId, userId]);
  // Ayrilanin kullanilmamis davetleri gecersiz: ayrildiktan sonra gruba kimse onun davetiyle girmesin
  await client.query('delete from circle_invites where circle_id = $1 and created_by = $2 and used_at is null', [circleId, userId]);
  // Son uye de ayrildiysa cemberi tamamen kaldir
  await client.query('delete from circles c where c.id = $1 and not exists (select 1 from circle_members where circle_id = c.id)', [circleId]);
};

export const inTransaction = async (pool, fn) => {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const r = await fn(client);
    await client.query('commit');
    return r;
  } catch (e) {
    await client.query('rollback').catch(() => {}); // asil hata asagida firlatilir
    throw e;
  } finally {
    client.release();
  }
};

export const makeCircleRepository = (pool) => ({
  async membershipOf(userId) {
    const { rows } = await pool.query(
      'select m.circle_id, m.paused, m.notify_struggle, m.share_habits from circle_members m where m.user_id = $1',
      [userId],
    );
    const r = rows[0];
    return r ? { circleId: r.circle_id, paused: r.paused, notifyStruggle: r.notify_struggle, shareHabits: r.share_habits } : null;
  },

  // Fotografin kendisi degil ozeti gelir: fotograflar yuzlerce KB, bu sorgu her ekranda calisir
  async members(circleId) {
    const { rows } = await pool.query(
      `select m.user_id, u.name, md5(u.avatar) as avatar_key, m.paused, m.notify_struggle,
              coalesce(p.data->>'modGames', 'true') <> 'false' as games_on
         from circle_members m join users u on u.id = m.user_id left join user_prefs p on p.user_id = m.user_id
        where m.circle_id = $1 order by m.joined_at`,
      [circleId],
    );
    return rows.map((r) => ({ userId: r.user_id, name: r.name, avatarKey: r.avatar_key, paused: r.paused, notifyStruggle: r.notify_struggle, gamesOn: r.games_on }));
  },

  // Kullanicinin uyeligi ve grubun uyeleri tek sorguda (Arkadaslar ekrani); grupta degilse null
  async membershipWithMembers(userId) {
    const { rows } = await pool.query(
      `select me.circle_id, me.paused as my_paused, me.notify_struggle as my_notify, me.share_habits as my_share,
              m.user_id, u.name, md5(u.avatar) as avatar_key, m.paused, m.notify_struggle,
              coalesce(p.data->>'modGames', 'true') <> 'false' as games_on
         from circle_members me
         join circle_members m on m.circle_id = me.circle_id
         join users u on u.id = m.user_id
         left join user_prefs p on p.user_id = m.user_id
        where me.user_id = $1
        order by m.joined_at`,
      [userId],
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      membership: { circleId: r.circle_id, paused: r.my_paused, notifyStruggle: r.my_notify, shareHabits: r.my_share },
      members: rows.map((x) => ({ userId: x.user_id, name: x.name, avatarKey: x.avatar_key, paused: x.paused, notifyStruggle: x.notify_struggle, gamesOn: x.games_on })),
    };
  },

  // Gruptaki bir uyenin fotografi; uye bu grupta degilse ya da fotografi yoksa null
  async memberAvatar(circleId, userId) {
    const { rows } = await pool.query(
      `select u.avatar from circle_members m join users u on u.id = m.user_id
        where m.circle_id = $1 and m.user_id::text = $2`,
      [circleId, String(userId)],
    );
    return rows[0]?.avatar ?? null;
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

  // Davetle katilma tek islemde. Grup satiri kilitlenir: ayni gruba ayni anda gelen istekler sirayla calisir.
  // Sonuc: 'ok' | 'full' | 'invalid'. Hata ya da sinir durumunda kod harcanmaz.
  async joinWithInvite(code, userId, max) {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const inv = await client.query(
        'select circle_id from circle_invites where code = $1 and used_at is null and expires_at > now() for update',
        [code],
      );
      const circleId = inv.rows[0]?.circle_id;
      if (!circleId) {
        await client.query('rollback');
        return 'invalid';
      }
      await client.query('select id from circles where id = $1 for update', [circleId]);
      const { rows } = await client.query('select count(*)::int as n from circle_members where circle_id = $1', [circleId]);
      if (rows[0].n >= max) {
        await client.query('rollback');
        return 'full';
      }
      await client.query('update circle_invites set used_at = now() where code = $1', [code]);
      await client.query('insert into circle_members (circle_id, user_id) values ($1, $2)', [circleId, userId]);
      await client.query('commit');
      return 'ok';
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
  },

  // Gruptan ayrilma tek transaction'da: yarida kalirsa hicbiri olmaz.
  async removeMember(circleId, userId) {
    await inTransaction(pool, (client) => leaveCircle(client, circleId, userId));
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
  // Yeni kod eklenir; grupta maxOpen'dan fazla kullanilmamis kod kalirsa en eskileri silinir (tek islemde)
  async createInvite(circleId, userId, code, expiresAt, maxOpen) {
    await pool.query(
      `with added as (
         insert into circle_invites (code, circle_id, created_by, expires_at) values ($1, $2, $3, $4) returning code
       )
       delete from circle_invites where code in (
         select code from circle_invites
          where circle_id = $2 and used_at is null
          order by expires_at desc offset $5 - 1
       )`,
      [code, circleId, userId, expiresAt, maxOpen],
    );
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
      `select l.user_id, h.name, h.icon, h.color, h.measure, h.target, h.unit, l.value, l.status, l.updated_at
         from habit_logs l join habits h on h.id = l.habit_id join circle_members m on m.user_id = l.user_id
        where m.circle_id = $1 and m.share_habits and not m.paused and l.day = $2
          and (l.status in ('done', 'mini') or (h.measure in ('count', 'duration') and l.value > 0))
          and h.kind = 'build' and h.measure <> 'max' and h.archived_at is null
        order by l.updated_at desc`,
      [circleId, day],
    );
    // Sayili aliskanliklarda yapilan miktar da gider; tamamlanmasa bile gorunur ("45 / 100 sinav")
    return rows.map((r) => ({
      userId: r.user_id,
      name: r.name,
      icon: r.icon,
      color: r.color,
      at: r.updated_at,
      complete: r.status === 'done' || r.status === 'mini',
      ...(['count', 'duration'].includes(r.measure) && {
        value: Number(r.value),
        target: Number(r.target),
        unit: r.unit ?? (r.measure === 'duration' ? 'dk' : ''),
      }),
    }));
  },

  // ---- Durtme ----
  // Ayni kisi 30 dakikada bir durtulebilir; daha erkense null.
  // reply: ikisi arasindaki son durtme karsi taraftan geldiyse, kendisi geri durtme degilse ve son bir gunde
  // atildiysa (ya da hala okunmadiysa) bu bir geri durtmedir.
  async poke(circleId, from, to) {
    const { rows } = await pool.query(
      `insert into circle_pokes (circle_id, from_user, to_user, is_reply)
       select $1::uuid, $2::uuid, $3::uuid, coalesce((
         select p.from_user = $3::uuid and not p.is_reply and (p.seen_at is null or p.created_at > now() - interval '1 day')
           from circle_pokes p
          where (p.from_user = $3::uuid and p.to_user = $2::uuid) or (p.from_user = $2::uuid and p.to_user = $3::uuid)
          order by p.created_at desc limit 1), false)
        where not exists (
         select 1 from circle_pokes where from_user = $2::uuid and to_user = $3::uuid and created_at > now() - interval '30 minutes')
       returning is_reply`,
      [circleId, from, to],
    );
    return rows.length ? { reply: rows[0].is_reply } : null;
  },
  // reply: o kisinin son durtmesi geri durtme mi
  async unseenPokes(userId) {
    const { rows } = await pool.query(
      `select p.from_user, u.name, md5(u.avatar) as avatar_key, max(p.created_at) as at,
              (array_agg(p.is_reply order by p.created_at desc))[1] as reply from circle_pokes p join users u on u.id = p.from_user
        where p.to_user = $1 and p.seen_at is null group by 1, 2, 3 order by at desc`,
      [userId],
    );
    return rows.map((r) => ({ userId: r.from_user, name: r.name, avatarKey: r.avatar_key, at: r.at, reply: r.reply }));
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
  // Sirasi gelen oyun sayisi; rakip oyunlari kapattiysa sayilmaz (listede de gorunmez)
  async gamesWaiting(userId) {
    const { rows } = await pool.query(
      `select count(*)::int as n from games g where g.turn = $1 and g.status = 'active' and g.player2 is not null
          and not exists (
            select 1 from user_prefs p
             where p.user_id = case when g.player1 = $1 then g.player2 else g.player1 end and p.data->>'modGames' = 'false')`,
      [userId],
    );
    return rows[0].n;
  },

});
