import { ValidationError } from './errors.js';
import { addDays, todayIn } from './dates.js';

// Hatirlatici: kullanicinin yazdigi not ve hatirlatilacagi an. Vakti yaklastikca telefona bildirim gider.
export const REMINDER_TEXT_MAX = 140; // schema.sql'deki CHECK ile ayni
export const REMINDER_LIMIT = 20; // kullanici basina
export const REMINDER_LEADS = Object.freeze([24 * 60, 60, 0]); // bildirimler: kac dakika once (1 gun, 1 saat, tam vakti)

const MINUTE = 60_000;
const MAX_AHEAD_MS = 366 * 24 * 60 * MINUTE;

export const Reminder = {
  validate({ text, remindAt } = {}, now = new Date()) {
    const clean = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '';
    if (!clean) throw ValidationError('Neyi hatırlamak istediğini yaz.');
    if ([...clean].length > REMINDER_TEXT_MAX) throw ValidationError(`Hatırlatıcı en fazla ${REMINDER_TEXT_MAX} karakter olabilir.`);
    const at = new Date(typeof remindAt === 'string' ? remindAt : NaN);
    if (Number.isNaN(+at)) throw ValidationError('Ne zaman hatırlatılacağını seç.');
    if (at <= now) throw ValidationError('Geçmiş bir zaman seçilemez.');
    if (at - now > MAX_AHEAD_MS) throw ValidationError('En fazla bir yıl sonrası seçilebilir.');
    return { text: clean, remindAt: at };
  },

  // now'dan sonraki ilk bildirim ani; kalmadiysa null. Gecmiste kalan asamalar atlanir.
  nextNotifyAt(remindAt, now) {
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
