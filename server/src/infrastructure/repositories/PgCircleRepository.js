import { withLock } from '../db/locked.js';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const okId = (id) => typeof id === 'string' && UUID_RE.test(id);
// Kisinin arkadas grubu sayisi bu anahtarla kilitlenir: ayni anda gelen iki istek siniri asamaz
const userKey = (userId) => `circle-user|${userId}`;
const countFor = async (client, userId) =>
  (await client.query('select count(*)::int as n from circle_members where user_id = $1', [userId])).rows[0].n;
const toMember = (x) => ({ userId: x.user_id, name: x.name, avatarKey: x.avatar_key, paused: x.paused, notifyStruggle: x.notify_struggle, gamesOn: x.games_on, joinedAt: x.joined_at });

/** @returns {import('../../application/ports.js').CircleRepository} */
// Bir transaction icinde (client) gruptan ayrilma adimlari. Hesap silme de bunu kullanir.
export const leaveCircle = async (client, circleId, userId) => {
  // Ayrilma ani kaydedilir: Grup gelisimi ayrilanin yaninda gosterir
  await client.query(
    `with gone as (delete from circle_members where circle_id = $1 and user_id = $2 returning circle_id, user_id, joined_at)
     insert into circle_departures (circle_id, user_id, joined_at) select circle_id, user_id, joined_at from gone
     on conflict (circle_id, user_id) do update set joined_at = excluded.joined_at, left_at = excluded.left_at`,
    [circleId, userId],
  );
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
  // circleId verilmezse kisinin en eski grubu (eski istemciler tek grup bilir)
  async membershipOf(userId, circleId = null) {
    if (circleId != null && !okId(circleId)) return null;
    const { rows } = await pool.query(
      `select m.circle_id, m.paused, m.notify_struggle, m.share_habits from circle_members m
        where m.user_id = $1 and ($2::uuid is null or m.circle_id = $2::uuid)
        order by m.joined_at, m.circle_id limit 1`,
      [userId, circleId],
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
    return rows.map(toMember);
  },

  // Kisinin butun gruplari ve uyeleri tek sorguda (en fazla CIRCLE_MAX_PER_USER x CIRCLE_MAX_MEMBERS satir)
  async groupsOf(userId) {
    const { rows } = await pool.query(
      `select me.circle_id, c.name as circle_name, m.user_id, u.name, md5(u.avatar) as avatar_key, m.paused, m.notify_struggle, m.joined_at,
              coalesce(p.data->>'modGames', 'true') <> 'false' as games_on
         from circle_members me
         join circles c on c.id = me.circle_id
         join circle_members m on m.circle_id = me.circle_id
         join users u on u.id = m.user_id
         left join user_prefs p on p.user_id = m.user_id
        where me.user_id = $1
        order by me.joined_at, me.circle_id, m.joined_at`,
      [userId],
    );
    const groups = new Map();
    for (const r of rows) {
      if (!groups.has(r.circle_id)) groups.set(r.circle_id, { id: r.circle_id, name: r.circle_name, members: [] });
      groups.get(r.circle_id).members.push(toMember(r));
    }
    return [...groups.values()];
  },

  // Iki kisinin ortak grubu; preferred ortaksa o, degilse en eskisi, ortak grup yoksa null
  async sharedCircle(userId, otherId, preferred = null) {
    if (!okId(otherId)) return null;
    const { rows } = await pool.query(
      `select me.circle_id from circle_members me join circle_members o on o.circle_id = me.circle_id
        where me.user_id = $1 and o.user_id = $2
        order by (me.circle_id = $3::uuid) is true desc, me.joined_at, me.circle_id limit 1`,
      [userId, otherId, okId(preferred) ? preferred : null],
    );
    return rows[0]?.circle_id ?? null;
  },

  // Kullanicinin uyeligi ve grubun uyeleri tek sorguda (grup ekrani); grupta degilse null.
  // circleId verilmezse en eski grup.
  async membershipWithMembers(userId, circleId = null) {
    if (circleId != null && !okId(circleId)) return null;
    const { rows } = await pool.query(
      `select me.circle_id, c.name as circle_name, me.paused as my_paused, me.notify_struggle as my_notify, me.share_habits as my_share, me.shared_habits as my_shared,
              m.user_id, u.name, md5(u.avatar) as avatar_key, m.paused, m.notify_struggle,
              coalesce(p.data->>'modGames', 'true') <> 'false' as games_on
         from (select * from circle_members
                where user_id = $1 and ($2::uuid is null or circle_id = $2::uuid)
                order by joined_at, circle_id limit 1) me
         join circles c on c.id = me.circle_id
         join circle_members m on m.circle_id = me.circle_id
         join users u on u.id = m.user_id
         left join user_prefs p on p.user_id = m.user_id
        order by m.joined_at`,
      [userId, circleId],
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      membership: { circleId: r.circle_id, name: r.circle_name, paused: r.my_paused, notifyStruggle: r.my_notify, shareHabits: r.my_share, sharedHabits: r.my_shared },
      members: rows.map(toMember),
    };
  },

  // Ortak gruptaki bir uyenin fotografi; ortak grup ya da fotograf yoksa null
  async memberAvatar(userId, memberId) {
    const { rows } = await pool.query(
      `select u.avatar from circle_members me
         join circle_members m on m.circle_id = me.circle_id
         join users u on u.id = m.user_id
        where me.user_id = $1 and m.user_id::text = $2 limit 1`,
      [userId, String(memberId)],
    );
    return rows[0]?.avatar ?? null;
  },

  // Cember + ilk uye tek islemde. Kisi zaten maxGroups gruptaysa null.
  async createCircle(userId, name, maxGroups) {
    return withLock(pool, userKey(userId), async (client) => {
      if ((await countFor(client, userId)) >= maxGroups) return null;
      const { rows } = await client.query('insert into circles (created_by, name) values ($1, $2) returning id', [userId, name]);
      await client.query('insert into circle_members (circle_id, user_id) values ($1, $2)', [rows[0].id, userId]);
      return rows[0].id;
    });
  },

  // Davetle katilma tek islemde: kisinin kilidi (kac grupta) ve grup satirinin kilidi (kac uye) altinda.
  // Sonuc: { result: 'ok' | 'full' | 'invalid' | 'member' | 'limit', id? }. Katilma olmazsa kod harcanmaz.
  async joinWithInvite(code, userId, { maxMembers, maxGroups }) {
    return withLock(pool, userKey(userId), async (client) => {
      const inv = await client.query(
        'select circle_id from circle_invites where code = $1 and used_at is null and expires_at > now() for update',
        [code],
      );
      const id = inv.rows[0]?.circle_id;
      if (!id) return { result: 'invalid' };
      await client.query('select id from circles where id = $1 for update', [id]);
      const { rows: [s] } = await client.query(
        `select count(*)::int as n, coalesce(bool_or(user_id = $2), false) as member from circle_members where circle_id = $1`,
        [id, userId],
      );
      if (s.member) return { result: 'member', id };
      if (s.n >= maxMembers) return { result: 'full' };
      if ((await countFor(client, userId)) >= maxGroups) return { result: 'limit' };
      await client.query('update circle_invites set used_at = now() where code = $1', [code]);
      await client.query('insert into circle_members (circle_id, user_id) values ($1, $2)', [id, userId]);
      return { result: 'ok', id };
    });
  },

  // Gruptan ayrilma tek transaction'da: yarida kalirsa hicbiri olmaz.
  async removeMember(circleId, userId) {
    await inTransaction(pool, (client) => leaveCircle(client, circleId, userId));
  },
  async countMembers(circleId) {
    const { rows } = await pool.query('select count(*)::int as n from circle_members where circle_id = $1', [circleId]);
    return rows[0].n;
  },
  async rename(circleId, name) {
    await pool.query(`update circles set name = $2 where id = $1 and kind = 'friends'`, [circleId, name]);
  },
  async setMemberFlags(circleId, userId, { paused, notifyStruggle, shareHabits, sharedHabits }) {
    await pool.query(
      `update circle_members set paused = coalesce($3, paused), notify_struggle = coalesce($4, notify_struggle),
              share_habits = coalesce($5, share_habits),
              shared_habits = case when $6::boolean then $7::uuid[] else shared_habits end
        where circle_id = $1 and user_id = $2`,
      [circleId, userId, paused ?? null, notifyStruggle ?? null, shareHabits ?? null, sharedHabits !== undefined, sharedHabits ?? null],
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
  // Bugun bana destek olan kisi sayisi (butun gruplar; ayni kisi bir kez)
  async supportersOf(userId, day) {
    const { rows } = await pool.query('select count(distinct from_user)::int as n from circle_supports where to_user = $1 and day = $2', [userId, day]);
    return rows[0].n;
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
          and (m.shared_habits is null or h.id = any(m.shared_habits))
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

  // Bu aliskanligi gormesine izin verilen kisiler (activityOn ile ayni gizlilik kurali) ve bildirim tercihleri.
  // Aralarinda engelleme olanlara gitmez. Ayni kisi birden fazla ortak gruptaysa bir kez. Ara veren (paused) uyeye gitmez.
  async habitAudience(userId, habitId) {
    const { rows } = await pool.query(
      `select distinct on (o.user_id) o.user_id, o.circle_id, u.name, h.name as habit, p.data as prefs
         from circle_members m
         join habits h on h.id = $2 and h.user_id = m.user_id
         join users u on u.id = m.user_id
         join circle_members o on o.circle_id = m.circle_id and o.user_id <> m.user_id and not o.paused
         left join user_prefs p on p.user_id = o.user_id
        where m.user_id = $1 and m.share_habits and not m.paused
          and (m.shared_habits is null or h.id = any(m.shared_habits))
          and h.kind = 'build' and h.measure <> 'max' and h.archived_at is null
          and not exists (select 1 from user_blocks b
               where (b.blocker_id = m.user_id and b.blocked_id = o.user_id) or (b.blocker_id = o.user_id and b.blocked_id = m.user_id))
        order by o.user_id, m.joined_at`,
      [userId, habitId],
    );
    return {
      name: rows[0]?.name ?? null,
      habit: rows[0]?.habit ?? null,
      people: rows.map((r) => ({ userId: r.user_id, circleId: r.circle_id, prefs: r.prefs ?? {} })),
    };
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
  async pokesSince(userId, since, limit) {
    const { rows } = await pool.query(
      `select p.id, p.circle_id, u.name, p.created_at, p.is_reply from circle_pokes p join users u on u.id = p.from_user
        where p.to_user = $1 and p.created_at >= $2 and p.hidden_at is null order by p.created_at desc limit $3`,
      [userId, since, limit],
    );
    return rows.map((r) => ({ id: r.id, circleId: r.circle_id, name: r.name, at: r.created_at, reply: r.is_reply }));
  },
  // id null ise hepsi. Silinen dürtme goruldu de sayilir. Donen: etkilenen kayit sayisi
  async hidePokes(userId, id) {
    if (id !== null && !okId(id)) return 0;
    const { rowCount } = await pool.query(
      `update circle_pokes set hidden_at = now(), seen_at = coalesce(seen_at, now())
        where to_user = $1 and ${id === null ? 'hidden_at is null' : 'id = $2'}`,
      id === null ? [userId] : [userId, id],
    );
    return rowCount;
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
