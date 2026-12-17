import { PREF_DEFAULTS, Prefs } from '../../domain/Prefs.js';
import { Payment, dueOf } from '../../domain/Payment.js';
import { diffDays, todayIn } from '../../domain/dates.js';

const BATCH = 50;
const TTL_SECONDS = 12 * 60 * 60; // telefon kapaliysa gun icinde acilinca yine gelsin
const tl = (n) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺`;

// Odeme gunu yaklasan kalemlerin bildirimini gonderir; main.js belirli araliklarla cagirir.
// Kayit gonderimden once bir sonraki asamaya alinir (claimDue): ayni bildirim iki kez gitmez.
export const makePaymentNotifier = ({ payments, push, prefs, timezone }) =>
  async (now = new Date()) => {
    const today = todayIn(timezone, now);
    let due;
    do {
      due = await payments.claimDue(now, BATCH, (p) => Payment.nextNotifyAt(p, now, timezone));
      for (const p of due) {
        try {
          const pr = prefs ? Prefs.withDefaults(await prefs.get(p.userId)) : PREF_DEFAULTS;
          const next = dueOf(p, today);
          if (!pr.notifPayment || !next) continue;
          await push.send(p.userId, { title: Payment.title(diffDays(next, today)), body: `${p.name} · ${tl(p.amount)}`, url: '/odemeler', tag: `payment-${p.id}` }, { ttl: TTL_SECONDS });
        } catch (err) {
          console.error('Odeme bildirimi:', err.message); // biri gitmezse digerlerine devam
        }
      }
    } while (due.length === BATCH);
  };
