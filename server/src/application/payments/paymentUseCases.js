import { Payment, PAYMENT_LIMIT, dueOf, remainingOf } from '../../domain/Payment.js';
import { NotFoundError, TooManyRequestsError, ConflictError } from '../../domain/errors.js';
import { diffDays, todayIn } from '../../domain/dates.js';

const UNIQUE_VIOLATION = '23505'; // ayni ad iki kez (kucuk/buyuk harf fark etmez)

export const makePaymentUseCases = ({ payments, timezone }) => {
  // old: duzenlenen kayit (yeni odemede yok)
  const plan = (input, old) => {
    const { remaining, ...data } = Payment.validate(input);
    const paidOn = old?.paidOn ?? null;
    const endsOn = remaining === undefined ? (old?.endsOn ?? null) : remaining === null ? null : Payment.endsOn({ ...data, paidOn }, remaining, todayIn(timezone));
    return { ...data, endsOn, nextNotifyAt: Payment.nextNotifyAt({ ...data, paidOn, endsOn }, new Date(), timezone) };
  };
  const find = async (userId, id) => {
    const p = (await payments.list(userId)).find((x) => x.id === id); // en fazla PAYMENT_LIMIT satir
    if (!p) throw NotFoundError('Ödeme bulunamadı.');
    return p;
  };
  // Biten taksit en sonda
  const order = (a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || a.name.localeCompare(b.name, 'tr');
  const duplicate = (e) => {
    if (e.code !== UNIQUE_VIOLATION) throw e;
    throw ConflictError('Bu adla bir ödemen zaten var.');
  };

  return {
    // today sunucudan gelir: cihaz saati UTC kaymasi yapmasin
    async list(userId) {
      const today = todayIn(timezone);
      const list = await payments.list(userId);
      return {
        today,
        payments: list
          .map((p) => {
            const next = dueOf(p, today);
            return { ...p, nextDue: next, daysLeft: next && diffDays(next, today), remaining: remainingOf(p, today) };
          })
          .sort(order),
      };
    },
    async create(userId, input) {
      let id;
      try {
        id = await payments.create(userId, plan(input), PAYMENT_LIMIT); // sayim kilit altinda
      } catch (e) {
        duplicate(e);
      }
      if (!id) throw TooManyRequestsError(`En fazla ${PAYMENT_LIMIT} düzenli ödemen olabilir. Yenisi için birini sil.`);
      return { id };
    },
    async update(userId, id, input) {
      const old = await find(userId, id);
      let ok;
      try {
        ok = await payments.update(userId, id, plan(input, old));
      } catch (e) {
        duplicate(e);
      }
      if (!ok) throw NotFoundError('Ödeme bulunamadı.');
    },
    // Siradaki odemeyi odendi isaretle ya da geri al; bildirimi de sonraki aya gecer
    async pay(userId, id, input) {
      const p = await find(userId, id);
      const paidOn = Payment.pay(p, input, todayIn(timezone));
      if (paidOn === p.paidOn) return; // tekrarlanan istek
      if (!(await payments.setPaid(userId, id, paidOn, Payment.nextNotifyAt({ ...p, paidOn }, new Date(), timezone)))) throw NotFoundError('Ödeme bulunamadı.');
    },
    async remove(userId, id) {
      if (!(await payments.remove(userId, id))) throw NotFoundError('Ödeme bulunamadı.');
    },
  };
};
