import { withLock } from '../db/locked.js';
const UUID_RE = /^[0-9a-f-]{36}$/i;
const okId = (id) => typeof id === 'string' && UUID_RE.test(id);

const HABIT_COLS = `h.id, h.category_id, h.name, h.icon, h.color, h.kind, h.measure, h.target, h.step, h.allow_over, h.unit, h.frequency,
  h.freq_days, h.freq_count, h.anchor, h.mini, h.reminder_time, h.archived_at, h.created_at`;

const toHabit = (r) => ({
  id: r.id,
  categoryId: r.category_id,
  name: r.name,
  icon: r.icon,
  color: r.color,
  kind: r.kind,
  measure: r.measure,
  target: r.target,
  step: r.step == null ? null : Number(r.step),
  allowOver: r.allow_over !== false,
  unit: r.unit,
  frequency: r.frequency,
  freqDays: r.freq_days,
  freqCount: r.freq_count,
  anchor: r.anchor,
  mini: r.mini,
  reminderTime: r.reminder_time,
  archivedAt: r.archived_at,
  createdAt: r.created_at,
  createdDay: r.created_day,
});

const toLog = (r) => ({ habitId: r.habit_id, day: r.day, value: r.value, status: r.status, updatedAt: r.updated_at });

/** @returns {import('../../application/ports.js').HabitRepository} */
class LimitFull extends Error {
  constructor(kind) {
    super(kind);
    this.kind = kind;
  }
}

// Tek aliskanlik ekler (db: havuz ya da transaction icindeki client)
const insertHabit = async (db, userId, d) => {
  const { rows } = await db.query(
    `insert into habits (user_id, category_id, name, icon, color, kind, measure, target, unit, frequency,
       freq_days, freq_count, anchor, mini, reminder_time, step, allow_over)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`,
    [userId, d.categoryId, d.name, d.icon, d.color, d.kind, d.measure, d.target, d.unit, d.frequency,
      d.freqDays, d.freqCount, d.anchor, d.mini, d.reminderTime, d.step ?? null, d.allowOver !== false],
  );
  return rows[0].id;
};

export const makeHabitRepository = (pool, { timezone }) => {
  const createdDay = `(h.created_at at time zone '${timezone.replace(/'/g, '')}')::date as created_day`;

  return {
    // ---- Kategoriler ----
    async listCategories(userId) {
      const { rows } = await pool.query('select id, name from habit_categories where user_id = $1 order by sort, created_at', [userId]);
      return rows;
    },
    // Ayni ad varsa o doner; yoksa kategori sayisi max'in altindaysa eklenir, degilse null (kilit altinda)
    async createCategory(userId, name, max = Infinity) {
      return withLock(pool, `habit|${userId}`, async (client) => {
        const found = await client.query('select id, name from habit_categories where user_id = $1 and name = $2', [userId, name]);
        if (found.rows[0]) return found.rows[0];
        const { rows: [{ n }] } = await client.query('select count(*)::int as n from habit_categories where user_id = $1', [userId]);
        if (n >= max) return null;
        const { rows } = await client.query(
          `insert into habit_categories (user_id, name, sort)
           values ($1, $2, (select coalesce(max(sort), 0) + 1 from habit_categories where user_id = $1))
           returning id, name`,
          [userId, name],
        );
        return rows[0];
      });
    },
    // Aliskanliklarin category_id'si veritabaninda bosalir (on delete set null)
    async removeCategory(userId, id) {
      if (!okId(id)) return false;
      const { rowCount } = await pool.query('delete from habit_categories where id = $1 and user_id = $2', [id, userId]);
      return rowCount > 0;
    },
    async categoryExists(userId, id) {
      if (!okId(id)) return false;
      const { rowCount } = await pool.query('select 1 from habit_categories where id = $1 and user_id = $2', [id, userId]);
      return rowCount > 0;
    },

    // ---- Aliskanliklar ----
    async list(userId, { archived = false } = {}) {
      const { rows } = await pool.query(
        `select ${HABIT_COLS}, ${createdDay} from habits h
          where h.user_id = $1 and (h.archived_at is not null) = $2
          order by h.sort nulls last, h.created_at`,
        [userId, archived],
      );
      return rows.map(toHabit);
    },
    // Birden cok kullanicinin aktif aliskanliklari tek sorguda (Arkadaslar ekrani); her satirda userId var
    async listMany(userIds) {
      const { rows } = await pool.query(
        `select ${HABIT_COLS}, ${createdDay}, h.user_id from habits h
          where h.user_id = any($1::uuid[]) and h.archived_at is null
          order by h.created_at`,
        [userIds],
      );
      return rows.map((r) => ({ ...toHabit(r), userId: r.user_id }));
    },
    async get(userId, id) {
      if (!okId(id)) return null;
      const { rows } = await pool.query(`select ${HABIT_COLS}, ${createdDay} from habits h where h.id = $1 and h.user_id = $2`, [
        id,
        userId,
      ]);
      return rows[0] ? toHabit(rows[0]) : null;
    },
    // Aliskanlik ekleme: aktif ve toplam sayi kilit altinda sayilir, kategori adlari ayni islemde
    // bulunur ya da olusturulur, hepsi tek transaction'da eklenir. Sinir doluysa { full: 'active'|'total'|'category' }.
    // entries: [{ data, categoryName? }]
    async insertHabits(userId, entries, { activeMax, totalMax, categoryMax }) {
      return withLock(pool, `habit|${userId}`, async (client) => {
        const { rows: [c] } = await client.query(
          'select count(*) filter (where archived_at is null)::int as active, count(*)::int as total from habits where user_id = $1',
          [userId],
        );
        if (c.active + entries.length > activeMax) return { full: 'active' };
        if (c.total + entries.length > totalMax) return { full: 'total' };
        const catIds = new Map();
        for (const { categoryName } of entries) {
          if (!categoryName || catIds.has(categoryName)) continue;
          const found = await client.query('select id from habit_categories where user_id = $1 and name = $2', [userId, categoryName]);
          if (found.rows[0]) {
            catIds.set(categoryName, found.rows[0].id);
            continue;
          }
          const { rows: [{ n }] } = await client.query('select count(*)::int as n from habit_categories where user_id = $1', [userId]);
          if (n >= categoryMax) throw new LimitFull('category'); // withLock her seyi geri alir
          const { rows } = await client.query(
            `insert into habit_categories (user_id, name, sort)
             values ($1, $2, (select coalesce(max(sort), 0) + 1 from habit_categories where user_id = $1)) returning id`,
            [userId, categoryName],
          );
          catIds.set(categoryName, rows[0].id);
        }
        const ids = [];
        for (const { data, categoryName } of entries) {
          ids.push(await insertHabit(client, userId, { ...data, categoryId: categoryName ? catIds.get(categoryName) : data.categoryId }));
        }
        return { ids };
      }).catch((e) => {
        if (e instanceof LimitFull) return { full: e.kind };
        throw e;
      });
    },
    // Arsivden geri alma: aktif sayi kilit altinda sayilir. 'ok' | 'missing' | 'full'
    async restoreHabit(userId, id, activeMax) {
      if (!okId(id)) return 'missing';
      return withLock(pool, `habit|${userId}`, async (client) => {
        const { rows: [h] } = await client.query('select archived_at from habits where id = $1 and user_id = $2', [id, userId]);
        if (!h) return 'missing';
        if (!h.archived_at) return 'ok';
        const { rows: [{ n }] } = await client.query('select count(*)::int as n from habits where user_id = $1 and archived_at is null', [userId]);
        if (n >= activeMax) return 'full';
        // Arsivden donen, siralanmislarin altina gelir: eski yeri bu arada degismis olabilir
        await client.query('update habits set archived_at = null, sort = null where id = $1 and user_id = $2', [id, userId]);
        return 'ok';
      });
    },
    async update(userId, id, d) {
      if (!okId(id)) return false;
      const { rowCount } = await pool.query(
        `update habits set category_id=$3, name=$4, icon=$5, color=$6, kind=$7, measure=$8, target=$9, unit=$10,
           frequency=$11, freq_days=$12, freq_count=$13, anchor=$14, mini=$15, reminder_time=$16,
           step=$17, allow_over=$18
         where id = $1 and user_id = $2`,
        [id, userId, d.categoryId, d.name, d.icon, d.color, d.kind, d.measure, d.target, d.unit, d.frequency,
          d.freqDays, d.freqCount, d.anchor, d.mini, d.reminderTime, d.step ?? null, d.allowOver !== false],
      );
      return rowCount > 0;
    },
    // Aktif aliskanliklarin sirasi: arrange(simdiki kimlikler) yeni sirayi verir. Kilit altinda tek islemde,
    // ayni anda eklenen ya da tasinan aliskanlik kaybolmaz. Sira hic verilmemisse (null) eklenme sirasi gecerlidir.
    async reorder(userId, arrange) {
      await withLock(pool, `habit|${userId}`, async (client) => {
        const { rows } = await client.query('select id from habits where user_id = $1 and archived_at is null order by sort nulls last, created_at', [userId]);
        await client.query(
          `update habits h set sort = o.n from unnest($2::uuid[]) with ordinality o(id, n)
            where h.id = o.id and h.user_id = $1`,
          [userId, arrange(rows.map((r) => r.id))],
        );
      });
    },
    async setArchived(userId, id, archived) {
      if (!okId(id)) return false;
      const { rowCount } = await pool.query(
        `update habits set archived_at = ${archived ? 'now()' : 'null'} where id = $1 and user_id = $2`,
        [id, userId],
      );
      return rowCount > 0;
    },
    async remove(userId, id) {
      if (!okId(id)) return false;
      const { rowCount } = await pool.query('delete from habits where id = $1 and user_id = $2', [id, userId]);
      return rowCount > 0;
    },
    // Tek ifade: ya hepsi silinir ya hicbiri; kayitlar ve bagli satirlar cascade ile gider
    async removeMany(userId, ids) {
      const { rowCount } = await pool.query('delete from habits where user_id = $1 and id = any($2::uuid[])', [userId, ids]);
      return rowCount;
    },

    // ---- Gunluk kayitlar ----
    async logs(userId, from, to, habitId = null) {
      const { rows } = await pool.query(
        `select habit_id, day, value, status, updated_at from habit_logs
          where user_id = $1 and day between $2 and $3 and ($4::uuid is null or habit_id = $4)`,
        [userId, from, to, habitId],
      );
      return rows.map(toLog);
    },
    // at: baglantisizken yapilan isaretin ani; kayit ondan sonra degistiyse dokunulmaz, guncel hali doner
    async upsertLog(userId, habitId, day, { value, status }, at = null) {
      const { rows } = await pool.query(
        `insert into habit_logs (habit_id, user_id, day, value, status, updated_at) values ($1, $2, $3, $4, $5, coalesce($6::timestamptz, now()))
         on conflict (habit_id, day) do update set value = excluded.value, status = excluded.status, updated_at = excluded.updated_at
           where $6::timestamptz is null or habit_logs.updated_at <= $6::timestamptz
         returning habit_id, day, value, status, updated_at`,
        [habitId, userId, day, value, status, at],
      );
      return rows[0] ? toLog(rows[0]) : (await this.logs(userId, day, day, habitId))[0];
    },
    // Tamamlanan aliskanligin bildirimi: kayit hala tamamsa ve o gun daha once bildirilmediyse isaretler.
    // Tek ifade: ayni anda gelen iki istekten yalnizca biri alir. Donen: { status } ya da null
    async claimNotice(userId, habitId, day) {
      const { rows } = await pool.query(
        `update habit_logs set notified_at = now()
          where habit_id = $2 and user_id = $1 and day = $3 and status in ('done','mini') and notified_at is null
          returning status`,
        [userId, habitId, day],
      );
      return rows[0] ? { status: rows[0].status } : null;
    },
    // Yalnizca basarili (tamam/mini) kayitlar, yalnizca gereken kolonlar: seri ve vade hesaplari icin
    async successLogs(userId, from, to) {
      const { rows } = await pool.query(
        `select habit_id, day, status from habit_logs
          where user_id = $1 and day between $2 and $3 and status in ('done','mini')`,
        [userId, from, to],
      );
      return rows.map((r) => ({ habitId: r.habit_id, day: r.day, status: r.status }));
    },

    // successLogs'un birden cok kullanicili hali; her satirda userId var
    async successLogsMany(userIds, from, to) {
      const { rows } = await pool.query(
        `select user_id, habit_id, day, status from habit_logs
          where user_id = any($1::uuid[]) and day between $2 and $3 and status in ('done','mini')`,
        [userIds, from, to],
      );
      return rows.map((r) => ({ userId: r.user_id, habitId: r.habit_id, day: r.day, status: r.status }));
    },

    // ---- Gun notlari ----
    async dayNotes(userId, from, to) {
      const { rows } = await pool.query(
        'select day, mood, intention, intention_done, miss_reason, repaired, off from day_notes where user_id = $1 and day between $2 and $3',
        [userId, from, to],
      );
      return rows.map((r) => ({ day: r.day, mood: r.mood, intention: r.intention, intentionDone: r.intention_done, missReason: r.miss_reason, repaired: r.repaired, off: r.off }));
    },
    // Atlanan gunler (YYYY-AA-GG listesi); gelecek gunleri de icerebilir
    async offDays(userId, from, to) {
      const { rows } = await pool.query('select day from day_notes where user_id = $1 and off and day between $2 and $3', [userId, from, to]);
      return rows.map((r) => r.day);
    },
    async offDaysMany(userIds, from, to) {
      const { rows } = await pool.query(
        'select user_id, day from day_notes where user_id = any($1::uuid[]) and off and day between $2 and $3',
        [userIds, from, to],
      );
      return rows.map((r) => ({ userId: r.user_id, day: r.day }));
    },
    // Tek ifade: aralik ya butunuyle yazilir ya hic
    async setDaysOff(userId, from, to, off) {
      if (!off) {
        await pool.query('update day_notes set off = false, updated_at = now() where user_id = $1 and off and day between $2 and $3', [userId, from, to]);
        return;
      }
      await pool.query(
        `insert into day_notes (user_id, day, off)
         select $1::uuid, d::date, true from generate_series($2::date, $3::date, interval '1 day') d
         on conflict (user_id, day) do update set off = true, updated_at = now()`,
        [userId, from, to],
      );
    },
    async upsertDayNote(userId, day, patch) {
      const cols = { mood: 'mood', intention: 'intention', intentionDone: 'intention_done', missReason: 'miss_reason', repaired: 'repaired' };
      const keys = Object.keys(patch).filter((k) => k in cols);
      if (!keys.length) return;
      const names = keys.map((k) => cols[k]);
      await pool.query(
        `insert into day_notes (user_id, day, ${names.join(', ')}) values ($1, $2, ${keys.map((_, i) => '$' + (i + 3)).join(', ')})
         on conflict (user_id, day) do update set ${names.map((n) => `${n} = excluded.${n}`).join(', ')}, updated_at = now()`,
        [userId, day, ...keys.map((k) => patch[k])],
      );
    },
    async repairsInMonth(userId, month) {
      const { rows } = await pool.query(
        `select count(*)::int as n from day_notes where user_id = $1 and repaired and to_char(day, 'YYYY-MM') = $2`,
        [userId, month],
      );
      return rows[0].n;
    },
  };
};
