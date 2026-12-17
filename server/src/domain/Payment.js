import { ValidationError } from './errors.js';
import { addDays, daysInMonth, diffDays, endOfDay, monthStart } from './dates.js';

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
export const NOTIFY_HOUR = 9; // bildirimler yerel saatle 09.00'da

const HOUR_MS = 3_600_000;

// Ayin gunu o ayda yoksa (31 Subat) ayin son gunu
export const dueIn = (day, ymd) => `${monthStart(ymd).slice(0, 8)}${String(Math.min(day, daysInMonth(ymd.slice(0, 7)))).padStart(2, '0')}`;

// today'den (dahil) sonraki ilk odeme gunu
export const nextDue = (day, today) => {
  const here = dueIn(day, today);
  return here >= today ? here : dueIn(day, addDays(monthStart(today), 32));
};

export const daysLeft = (day, today) => diffDays(nextDue(day, today), today);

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
    return { name, amount: Math.round(amount * 100) / 100, day, kind: input.kind, service, category, leads: [...leads].sort((a, b) => b - a) };
  },

  // now'dan sonraki ilk bildirim ani (odeme gunundan lead gun once, yerel 09.00); hatirlatma kapaliysa null
  nextNotifyAt({ day, leads }, now, timezone) {
    if (!leads.length) return null;
    const today = addDays(new Date(+now).toISOString().slice(0, 10), -1); // UTC'den en az bir gun geriden baslanir, yerel gun bunun ardindadir
    const at = (ymd) => new Date(+endOfDay(addDays(ymd, -1), timezone) + NOTIFY_HOUR * HOUR_MS); // ymd'nin yerel 09.00'u
    const times = [];
    for (let m = 0, base = monthStart(today); m < 3; m++, base = addDays(base, 32).slice(0, 8) + '01')
      for (const l of leads) times.push(+at(addDays(dueIn(day, base), -l)));
    const next = times.filter((t) => t > +now);
    return new Date(Math.min(...next));
  },

  title(left) {
    return left <= 0 ? 'Ödeme günü bugün' : left === 1 ? 'Ödeme yarın' : `Ödemeye ${left} gün var`;
  },
};
