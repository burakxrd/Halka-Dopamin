import { withLock } from '../db/locked.js';

const toReminder = (r) => ({ id: r.id, userId: r.user_id, text: r.text, remindAt: r.remind_at, daily: r.daily, seenAt: r.seen_at });

export const makeReminderRepository = (pool) => ({
  // Sayi REMINDER_LIMIT ile sinirli
  async list(userId) {
    const { rows } = await pool.query('select id, user_id, text, remind_at, daily, seen_at from reminders where user_id = $1 order by remind_at, created_at', [userId]);
    return rows.map(toReminder);
  },
  async create(userId, { text, remindAt, daily, nextNotifyAt }, max) {
    return withLock(pool, `reminder|${userId}`, async (client) => {
      const { rows: [{ n }] } = await client.query('select count(*)::int as n from reminders where user_id = $1', [userId]);
      if (n >= max) return null;
      const { rows } = await client.query(
        'insert into reminders (user_id, text, remind_at, next_notify_at, daily) values ($1, $2, $3, $4, $5) returning id',
        [userId, text, remindAt, nextNotifyAt, daily],
      );
      return rows[0].id;
    });
  },
  async update(userId, id, { text, remindAt, daily, nextNotifyAt }) {
    const { rows } = await pool.query(
      'update reminders set text = $3, remind_at = $4, next_notify_at = $5, daily = $6, seen_at = null where id = $2 and user_id = $1 returning id',
      [userId, id, text, remindAt, nextNotifyAt, daily],
    );
    return rows.length > 0;
  },
  // Yalnizca her gun tekrarlanan; greatest: gec gelen eski istek geri almasin
  async markSeen(userId, id, seenAt) {
    const { rows } = await pool.query(
      'update reminders set seen_at = greatest(seen_at, $3::timestamptz) where id = $2 and user_id = $1 and daily returning id',
      [userId, id, seenAt],
    );
    return rows.length > 0;
  },
  async remove(userId, id) {
    const { rows } = await pool.query('delete from reminders where id = $2 and user_id = $1 returning id', [userId, id]);
    return rows.length > 0;
  },
  // Bildirim vakti gelenleri al ve tek sorguda bir sonraki asamaya gecir (kalmadiysa null; her gun tekrarlanan ertesi gune kurulur).
  // skip locked: iki sunucu ayni anda calissa da ayni bildirimi ikisi birden almaz.
  async claimDue(now, leads, limit) {
    const { rows } = await pool.query(
      `update reminders r set next_notify_at = case when r.daily
         then r.remind_at + (floor(extract(epoch from $1::timestamptz - r.remind_at) / 86400) + 1) * interval '24 hours'
         else (select min(r.remind_at - l * interval '1 minute') from unnest($2::int[]) l
         where r.remind_at - l * interval '1 minute' > $1::timestamptz) end
       where r.id in (
         select id from reminders where next_notify_at <= $1::timestamptz
         order by next_notify_at limit $3 for update skip locked)
       returning r.id, r.user_id, r.text, r.remind_at, r.daily, r.seen_at`,
      [now, leads, limit],
    );
    return rows.map(toReminder);
  },
});
