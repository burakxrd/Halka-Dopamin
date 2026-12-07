import { isDay } from './dates.js';
import { ValidationError } from './errors.js';

// Grubun ortak calisma alani: gruptaki herkesin katildigi ortak aktiviteler.
// daily:  her gun yapilan (or. "22:00'den sonra telefon yok"); herkes gunde bir kez "bugun yaptim" der
// target: toplam hedefli (or. "Bu ay 20 kitap"); herkes yaptigi miktari raporlar
// free:   hedefsiz ortak is (or. "Tasinma hazirligi"); herkes ne yaptigini yazar
export const ACTIVITY_KINDS = ['daily', 'target', 'free'];
export const ACTIVITY_MAX_ACTIVE = 10; // grupta ayni anda en fazla acik aktivite
export const TITLE_MAX = 80;
export const UNIT_MAX = 20;
export const NOTE_MAX = 200;
export const TASK_MAX = 80;
const AMOUNT_MAX = 100000;

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

// Pozitif sayi, en fazla iki ondalik (2,5 km gibi virgul de kabul edilir)
const amountOf = (v, label) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > AMOUNT_MAX) throw ValidationError(`${label} 0'dan büyük bir sayı olmalı.`);
  return Math.round(n * 100) / 100;
};

export const Activity = {
  validate(input = {}, today) {
    const title = clean(input.title);
    if (title.length < 3) throw ValidationError('Aktivitenin adı en az 3 karakter olmalı.');
    if (title.length > TITLE_MAX) throw ValidationError(`Aktivitenin adı en fazla ${TITLE_MAX} karakter olabilir.`);
    const kind = input.kind ?? 'target';
    if (!ACTIVITY_KINDS.includes(kind)) throw ValidationError('Geçersiz aktivite türü.');

    let target = null;
    let unit = null;
    if (kind === 'target') {
      target = amountOf(input.target, 'Hedef');
      unit = clean(input.unit);
      if (!unit) throw ValidationError('Hedefin birimini yaz (kitap, km, sayfa gibi).');
      if (unit.length > UNIT_MAX) throw ValidationError(`Birim en fazla ${UNIT_MAX} karakter olabilir.`);
    }

    let endsOn = null;
    if (input.endsOn) {
      if (!isDay(input.endsOn)) throw ValidationError('Geçersiz bitiş tarihi.');
      if (input.endsOn < today) throw ValidationError('Bitiş tarihi geçmişte olamaz.');
      endsOn = input.endsOn;
    }
    return { title, kind, target, unit, endsOn };
  },

  // Rapor: gunluk aktivitede miktar hep 1, hedefli aktivitede miktar sart, serbest aktivitede not sart
  validateReport(kind, { amount, note } = {}) {
    const n = clean(note);
    if (n.length > NOTE_MAX) throw ValidationError(`Not en fazla ${NOTE_MAX} karakter olabilir.`);
    if (kind === 'daily') return { amount: 1, note: n || null };
    if (kind === 'target') return { amount: amountOf(amount, 'Miktar'), note: n || null };
    if (n.length < 2) throw ValidationError('Ne yaptığını kısaca yaz.');
    return { amount: null, note: n };
  },

  // Uyenin bu aktivitedeki kendi gorevi. Bos gorev = gorevi kaldir.
  validateTask(kind, { task, amount, done } = {}) {
    const t = clean(task);
    if (t.length > TASK_MAX) throw ValidationError(`Görev en fazla ${TASK_MAX} karakter olabilir.`);
    if (done != null && typeof done !== 'boolean') throw ValidationError('Geçersiz değer.');
    const share = kind === 'target' && amount != null && amount !== '' ? amountOf(amount, 'Payın') : null;
    return { task: t || null, amount: share, done: Boolean(done) };
  },

  // Ilerleme. stats: o aktivite icin uye basina {userId, total, count, week, today}
  progress(a, stats, memberCount) {
    if (a.kind === 'daily') {
      const week = stats.reduce((s, x) => s + x.week, 0);
      const goal = memberCount * 7;
      return { done: week, goal, percent: goal ? Math.min(100, Math.round((week / goal) * 100)) : 0 };
    }
    if (a.kind === 'target') {
      const done = Math.round(stats.reduce((s, x) => s + x.total, 0) * 100) / 100;
      return { done, goal: a.target, percent: Math.min(100, Math.round((done / a.target) * 100)) };
    }
    return { done: stats.reduce((s, x) => s + x.count, 0), goal: null, percent: null };
  },
};
