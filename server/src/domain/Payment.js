import { ValidationError } from './errors.js';
import { addDays, daysInMonth, diffDays, endOfDay, isDay, monthStart } from './dates.js';

// Duzenli odeme: her ay ayni gun odenen kalem (kira, fatura, taksit, aidat, abonelik).
// Sabitler schema.sql'deki CHECK'lerle ve web/src/features/payments/paymentData.js ile ayni olmali.
export const PAYMENT_LIMIT = 60; // kullanici basina
export const PAYMENT_NAME_MAX = 40;
export const PAYMENT_AMOUNT_MAX = 10_000_000;
export const PAYMENT_KINDS = Object.freeze(['rent', 'bill', 'installment', 'dues', 'subscription', 'other']);
export const PAYMENT_CATEGORIES = Object.freeze(['entertainment', 'music', 'storage', 'ai', 'other']); // yalnizca abonelikte
export const PAYMENT_SERVICES = Object.freeze(['spotify', 'netflix', 'youtube', 'disney', 'prime', 'apple', 'icloud', 'google', 'chatgpt', 'claude', 'gemini', 'copilot', 'perplexity', 'youtubemusic', 'deezer', 'amazonmusic', 'audible', 'hbo', 'exxen', 'tabii', 'gain', 'appletv', 'twitch', 'discord', 'xbox', 'playstation', 'duolingo', 'strava', 'linkedin', 'x', 'snapchat', 'microsoft365', 'dropbox', 'adobe', 'canva', 'notion']); // listede olmayan: bos
export const PAYMENT_LEADS = Object.freeze([0, 1, 2, 3, 7]); // kac gun once haber verilebilir (0: o gun)
export const DEFAULT_LEADS = Object.freeze([3, 1, 0]);
export const INSTALLMENT_MAX = 120; // kalan taksit sayisi
export const PAY_AHEAD_DAYS = 31; // en erken bu kadar gun kala "odendi" denebilir
export const NOTIFY_HOUR = 9; // bildirimler yerel saatle 09.00'da

const HOUR_MS = 3_600_000;

// Ayin gunu o ayda yoksa (31 Subat) ayin son gunu
export const dueIn = (day, ymd) => `${monthStart(ymd).slice(0, 8)}${String(Math.min(day, daysInMonth(ymd.slice(0, 7)))).padStart(2, '0')}`;

// today'den (dahil) sonraki ilk odeme gunu
export const nextDue = (day, today) => {
  const here = dueIn(day, today);
  return here >= today ? here : dueIn(day, addDays(monthStart(today), 32));
};

const month = (ymd) => ymd.slice(0, 7);
const shiftMonth = (ymd, n) => {
  const [y, m] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
};

// Odemenin siradaki gunu: odendi denen ay atlanir (paidOn), son taksitten sonra null (endsOn).
// Aylar karsilastirilir: ayin gunu sonradan degisse de odenen ay yeniden istenmez.
export const dueOf = ({ day, paidOn = null, endsOn = null }, today) => {
  let due = nextDue(day, today);
  if (paidOn && month(due) <= month(paidOn)) due = dueIn(day, shiftMonth(paidOn, 1));
  return endsOn && month(due) > month(endsOn) ? null : due;
};

// Kalan taksit sayisi (siradaki dahil); bitis yoksa null, bittiyse 0
export const remainingOf = (p, today) => {
  if (!p.endsOn) return null;
  const due = dueOf(p, today);
  if (!due) return 0;
  const [y1, m1] = due.split('-').map(Number);
  const [y2, m2] = p.endsOn.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
};

export const Payment = {
  validate(input = {}) {
    const name = typeof input.name === 'string' ? input.name.trim().replace(/\s+/g, ' ') : '';
    if (!name) throw ValidationError('Ödemenin adını yaz.');
    if ([...name].length > PAYMENT_NAME_MAX) throw ValidationError(`Ad en fazla ${PAYMENT_NAME_MAX} karakter olabilir.`);
    const amount = input.amount;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > PAYMENT_AMOUNT_MAX) throw ValidationError('Geçerli bir tutar yaz.');
    const day = input.day;
    if (!Number.isInteger(day) || day < 1 || day > 31) throw ValidationError('Ayın günü 1 ile 31 arasında olmalı.');
    if (!PAYMENT_KINDS.includes(input.kind)) throw ValidationError('Geçersiz ödeme türü.');
    const sub = input.kind === 'subscription';
    const service = sub ? input.service ?? null : null;
    if (service !== null && !PAYMENT_SERVICES.includes(service)) throw ValidationError('Geçersiz servis.');
    const category = sub ? input.category ?? null : null;
    if (sub && !PAYMENT_CATEGORIES.includes(category)) throw ValidationError('Abonelik için kategori seç.');
    const leads = input.leads === undefined ? [...DEFAULT_LEADS] : input.leads;
    if (!Array.isArray(leads) || leads.length > PAYMENT_LEADS.length || !leads.every((n) => PAYMENT_LEADS.includes(n)) || new Set(leads).size !== leads.length)
      throw ValidationError('Geçersiz hatırlatma seçimi.');
    // Yalnizca taksitte. undefined: eski surum gondermedi, kayittaki bitis korunur; null: bitis yok
    const remaining = input.kind === 'installment' ? input.remaining : null;
    if (remaining != null && (!Number.isInteger(remaining) || remaining < 1 || remaining > INSTALLMENT_MAX))
      throw ValidationError(`Kalan taksit 1 ile ${INSTALLMENT_MAX} arasında olmalı.`);
    return { name, amount: Math.round(amount * 100) / 100, day, kind: input.kind, service, category, leads: [...leads].sort((a, b) => b - a), remaining };
  },

  // Kalan taksit sayisindan son odeme gunu
  endsOn({ day, paidOn }, remaining, today) {
    return dueIn(day, shiftMonth(dueOf({ day, paidOn }, today), remaining - 1));
  },

  // "Odendi" isareti: due istemcinin gordugu odeme gunu. Yeni paidOn'u dondurur.
  // Ayni istek iki kez gelirse ikinci bir ay odenmis sayilmaz.
  pay(p, { due, paid } = {}, today) {
    if (!isDay(due) || typeof paid !== 'boolean') throw ValidationError('Geçersiz değer.');
    if (paid) {
      if (p.paidOn && month(due) <= month(p.paidOn)) return p.paidOn;
      if (due !== dueOf(p, today)) throw ValidationError('Bu ödeme değişmiş. Sayfayı yenileyip tekrar dene.');
      if (diffDays(due, today) > PAY_AHEAD_DAYS) throw ValidationError('Bu ödemenin günü henüz uzak.');
      return due;
    }
    // Geri al: yalnizca son isaretlenen ay. Onceki ay odenmis kalir.
    if (!p.paidOn || month(due) !== month(p.paidOn)) return p.paidOn;
    return dueIn(p.day, shiftMonth(due, -1));
  },

  // now'dan sonraki ilk bildirim ani (odeme gunundan lead gun once, yerel 09.00); hatirlatma kapaliysa ya da taksit bittiyse null
  nextNotifyAt({ day, leads, paidOn = null, endsOn = null }, now, timezone) {
    if (!leads.length) return null;
    const today = addDays(new Date(+now).toISOString().slice(0, 10), -1); // UTC'den en az bir gun geriden baslanir, yerel gun bunun ardindadir
    const at = (ymd) => new Date(+endOfDay(addDays(ymd, -1), timezone) + NOTIFY_HOUR * HOUR_MS); // ymd'nin yerel 09.00'u
    const times = [];
    for (let m = 0, base = monthStart(today); m < 4; m++, base = shiftMonth(base, 1)) {
      if ((paidOn && month(base) <= month(paidOn)) || (endsOn && month(base) > month(endsOn))) continue;
      for (const l of leads) times.push(+at(addDays(dueIn(day, base), -l)));
    }
    const next = times.filter((t) => t > +now);
    return next.length ? new Date(Math.min(...next)) : null;
  },

  title(left) {
    return left <= 0 ? 'Ödeme günü bugün' : left === 1 ? 'Ödeme yarın' : `Ödemeye ${left} gün var`;
  },
};
