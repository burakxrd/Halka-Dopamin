import { ValidationError } from './errors.js';
import { addDays, todayIn } from './dates.js';

// Hatirlatici: kullanicinin yazdigi not ve hatirlatilacagi an. Vakti yaklastikca telefona bildirim gider.
export const REMINDER_TEXT_MAX = 140; // schema.sql'deki CHECK ile ayni
export const REMINDER_LIMIT = 20; // kullanici basina
export const REMINDER_LEADS = Object.freeze([24 * 60, 60, 0]); // bildirimler: kac dakika once (1 gun, 1 saat, tam vakti)

const MINUTE = 60_000;
export const DAY_MS = 24 * 60 * MINUTE; // her gun tekrar; Turkiye'de yaz saati yok, saat kaymaz
const MAX_AHEAD_MS = 366 * 24 * 60 * MINUTE;

export const Reminder = {
  validate({ text, remindAt, daily = false } = {}, now = new Date()) {
    const clean = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '';
    if (!clean) throw ValidationError('Neyi hatırlamak istediğini yaz.');
    if ([...clean].length > REMINDER_TEXT_MAX) throw ValidationError(`Hatırlatıcı en fazla ${REMINDER_TEXT_MAX} karakter olabilir.`);
    const at = new Date(typeof remindAt === 'string' ? remindAt : NaN);
    if (Number.isNaN(+at)) throw ValidationError('Ne zaman hatırlatılacağını seç.');
    if (at <= now) throw ValidationError('Geçmiş bir zaman seçilemez.');
    if (at - now > MAX_AHEAD_MS) throw ValidationError('En fazla bir yıl sonrası seçilebilir.');
    if (typeof daily !== 'boolean') throw ValidationError('Geçersiz tekrar seçimi.');
    return { text: clean, remindAt: at, daily };
  },

  // Kapatilan hatirlatmanin ani; cihaz saati biraz ileri olabilir, bir gunden fazlasi gecersiz
  validateSeen({ remindAt } = {}, now = new Date()) {
    const at = new Date(typeof remindAt === 'string' ? remindAt : NaN);
    if (Number.isNaN(+at) || at - now > DAY_MS) throw ValidationError('Geçersiz hatırlatma zamanı.');
    return at;
  },

  // Gosterilecek an. Her gun tekrarlananda: gorulmemis son hatirlatma, hepsi gorulduyse siradaki gun.
  // remindAt ilk gun olarak kalir; gunler ondan sayilir.
  occurrence({ remindAt, daily, seenAt }, now) {
    const first = +new Date(remindAt);
    if (!daily) return new Date(first);
    const daysUntil = (t) => Math.floor((+t - first) / DAY_MS);
    const day = Math.max(0, daysUntil(now), seenAt ? daysUntil(new Date(seenAt)) + 1 : 0);
    return new Date(first + day * DAY_MS);
  },

  // now'dan sonraki ilk bildirim ani; kalmadiysa null. Gecmiste kalan asamalar atlanir.
  // Her gun tekrarlananda yalnizca tam vakti: 1 gun ve 1 saat oncesi her gun uc bildirim demek olurdu.
  nextNotifyAt(remindAt, now, daily = false) {
    if (daily) return new Date(+remindAt + Math.max(0, Math.floor((now - remindAt) / DAY_MS) + 1) * DAY_MS);
    const next = REMINDER_LEADS.map((m) => +remindAt - m * MINUTE).filter((t) => t > +now);
    return next.length ? new Date(Math.min(...next)) : null;
  },

  // Bildirim basligi: ne kadar kaldigini soyler
  title(remindAt, now, timezone) {
    const minutes = Math.round((remindAt - now) / MINUTE);
    if (minutes <= 0) return 'Hatırlatma';
    if (minutes < 59) return `Hatırlatma · ${minutes} dakika sonra`;
    if (minutes <= 61) return 'Hatırlatma · 1 saat sonra';
    const time = new Intl.DateTimeFormat('tr-TR', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(remindAt);
    const today = todayIn(timezone, now);
    const day = todayIn(timezone, remindAt);
    return `Hatırlatma · ${day === today ? 'bugün' : day === addDays(today, 1) ? 'yarın' : day} ${time}`;
  },
};
