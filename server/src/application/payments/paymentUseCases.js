import { Payment, PAYMENT_LIMIT, daysLeft, nextDue } from '../../domain/Payment.js';
import { NotFoundError, TooManyRequestsError, ConflictError } from '../../domain/errors.js';
import { todayIn } from '../../domain/dates.js';

const UNIQUE_VIOLATION = '23505'; // ayni ad iki kez (kucuk/buyuk harf fark etmez)

export const makePaymentUseCases = ({ payments, timezone }) => {
  const plan = (input) => {
    const data = Payment.validate(input);
    return { ...data, nextNotifyAt: Payment.nextNotifyAt(data, new Date(), timezone) };
  };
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
        payments: list.map((p) => ({ ...p, nextDue: nextDue(p.day, today), daysLeft: daysLeft(p.day, today) })).sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name, 'tr')),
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
      let ok;
      try {
        ok = await payments.update(userId, id, plan(input));
      } catch (e) {
        duplicate(e);
      }
      if (!ok) throw NotFoundError('Ödeme bulunamadı.');
    },
    async remove(userId, id) {
      if (!(await payments.remove(userId, id))) throw NotFoundError('Ödeme bulunamadı.');
    },
  };
};
