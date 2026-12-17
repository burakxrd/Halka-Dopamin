import { withLock } from '../db/locked.js';

const toPayment = (r) => ({ id: r.id, userId: r.user_id, name: r.name, amount: Number(r.amount), day: r.day, kind: r.kind, service: r.service, category: r.category, leads: r.leads, paidOn: r.paid_on, endsOn: r.ends_on });
const COLS = "id, user_id, name, amount, day, kind, service, category, leads, to_char(paid_on, 'YYYY-MM-DD') as paid_on, to_char(ends_on, 'YYYY-MM-DD') as ends_on";

export const makePaymentRepository = (pool) => ({
  // Sayi PAYMENT_LIMIT ile sinirli
  async list(userId) {
    const { rows } = await pool.query(`select ${COLS} from payments where user_id = $1 order by day, created_at`, [userId]);
    return rows.map(toPayment);
  },
  async create(userId, { name, amount, day, kind, service, category, leads, endsOn, nextNotifyAt }, max) {
    return withLock(pool, `payment|${userId}`, async (client) => {
      const { rows: [{ n }] } = await client.query('select count(*)::int as n from payments where user_id = $1', [userId]);
      if (n >= max) return null;
      const { rows } = await client.query(
        'insert into payments (user_id, name, amount, day, kind, service, category, leads, next_notify_at, ends_on) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id',
        [userId, name, amount, day, kind, service, category, leads, nextNotifyAt, endsOn],
      );
      return rows[0].id;
    });
  },
  async update(userId, id, { name, amount, day, kind, service, category, leads, endsOn, nextNotifyAt }) {
    const { rows } = await pool.query(
      'update payments set name = $3, amount = $4, day = $5, kind = $6, service = $7, category = $8, leads = $9, next_notify_at = $10, ends_on = $11 where id = $2 and user_id = $1 returning id',
      [userId, id, name, amount, day, kind, service, category, leads, nextNotifyAt, endsOn],
    );
    return rows.length > 0;
  },
  async setPaid(userId, id, paidOn, nextNotifyAt) {
    const { rows } = await pool.query('update payments set paid_on = $3, next_notify_at = $4 where id = $2 and user_id = $1 returning id', [userId, id, paidOn, nextNotifyAt]);
    return rows.length > 0;
  },
  async remove(userId, id) {
    const { rows } = await pool.query('delete from payments where id = $2 and user_id = $1 returning id', [userId, id]);
    return rows.length > 0;
  },
  // Bildirim vakti gelenleri kilitle, sonrakini hesaplayip yaz (tek transaction). skip locked: iki sunucu ayni kaydi almaz.
  async claimDue(now, limit, nextFn) {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const { rows } = await client.query(
        `select ${COLS} from payments where next_notify_at <= $1::timestamptz order by next_notify_at limit $2 for update skip locked`,
        [now, limit],
      );
      const list = rows.map(toPayment);
      for (const p of list) await client.query('update payments set next_notify_at = $2 where id = $1', [p.id, nextFn(p)]);
      await client.query('commit');
      return list;
    } catch (e) {
      await client.query('rollback').catch(() => {}); // asil hata asagida firlatilir
      throw e;
    } finally {
      client.release();
    }
  },
});
