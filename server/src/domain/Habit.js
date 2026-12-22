import { ValidationError } from './errors.js';
import { addDays, diffDays, monthStart, weekday, weekStart } from './dates.js';

export const HABIT_ICONS = [
  'book', 'drop', 'walk', 'moon', 'sun', 'phone', 'mind', 'clock', 'list', 'pencil', 'leaf',
  'dumbbell', 'run', 'bike', 'heart', 'music', 'code', 'coffee', 'food', 'pill', 'bed', 'study', 'money', 'home', 'globe',
  'paint', 'star', 'nosign', 'game', 'tv', 'people', 'cart', 'calendar', 'smile', 'sparkles', 'flame', 'target', 'camera',
];
export const CATEGORY_LIMIT = 30; // kullanici basina en fazla kategori
export const HABIT_TOTAL_LIMIT = 100; // arsiv dahil toplam: arsivleyip yeniden acarak sinirsiz kayit olusmasin
export const HABIT_LIMIT = 10; // ayni anda en fazla aktif aliskanlik (arsivdekiler sayilmaz)
export const HABIT_KINDS = ['build', 'quit']; // kazanmak / birakmak
export const HABIT_MEASURES = ['check', 'count', 'duration', 'max', 'average']; // yaptim / miktar / sure / en fazla / ortalama
export const HABIT_FREQUENCIES = ['daily', 'days', 'weekly', 'monthly', 'interval']; // her gun / belirli gunler / haftada X / ayda X / X gunde bir
export const LOG_STATUSES = ['done', 'mini'];
export const OFF_MAX_DAYS = 30; // "Bugünü atla" ve tatil modu: bugun dahil en fazla bu kadar gun
export const REMINDER_WINDOW_DAYS = 14; // telefonda onceden kurulan aliskanlik bildirimleri
export const REMINDER_WINDOW_MAX = 60; // iPhone bekleyen bildirimi 64 ile sinirlar; odak ve erteleme icin pay kalir
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (v, max, label, required = false) => {
  const value = String(v ?? '').trim();
  if (required && !value) throw ValidationError(`${label} boş olamaz.`);
  if (value.length > max) throw ValidationError(`${label} en fazla ${max} karakter olabilir.`);
  return value || null;
};

const oneOf = (v, list, label) => {
  if (!list.includes(v)) throw ValidationError(`Geçersiz ${label}.`);
  return v;
};

export const Habit = {
  validate(input) {
    const measure = oneOf(input.measure ?? 'check', HABIT_MEASURES, 'ölçüm');
    const frequency = oneOf(input.frequency ?? 'daily', HABIT_FREQUENCIES, 'sıklık');
    const target = measure === 'check' ? null : Number(input.target);
    if (target !== null && !(target > 0 && target <= 100_000)) throw ValidationError('Hedef sıfırdan büyük olmalı.');
    // Her dokunusta eklenen miktar (or. 100 sinav icin 10). Bos ise olcume gore varsayilan kullanilir.
    let step = null;
    if (['count', 'duration'].includes(measure) && input.step != null && input.step !== '') {
      step = Number(input.step);
      if (!(step > 0 && step <= target)) throw ValidationError('Her dokunuştaki artış sıfırdan büyük ve hedeften küçük olmalı.');
    }

    // Sayili aliskanlikta hedef dolunca sayim surer mi? Yalnizca false kapatir; digerlerinde anlamsiz, hep true.
    const allowOver = !(measure === 'count' || measure === 'duration') || input.allowOver !== false;

    let freqDays = null;
    if (frequency === 'days') {
      freqDays = [...new Set(Array.isArray(input.freqDays) ? input.freqDays : [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
      if (!freqDays.length) throw ValidationError('En az bir gün seç.');
    }
    let freqCount = null;
    if (['weekly', 'monthly', 'interval'].includes(frequency)) {
      freqCount = Number(input.freqCount);
      const max = frequency === 'monthly' ? 30 : 7;
      if (!Number.isInteger(freqCount) || freqCount < 1 || freqCount > max) throw ValidationError('Geçersiz sıklık sayısı.');
    }

    const color = String(input.color ?? '');
    const reminder = input.reminderTime ?? null;
    if (reminder !== null && !TIME_RE.test(reminder)) throw ValidationError('Geçersiz hatırlatma saati.');

    return {
      name: text(input.name, 60, 'Ad', true),
      icon: oneOf(input.icon ?? 'book', HABIT_ICONS, 'ikon'),
      color: COLOR_RE.test(color) ? color : '#8b5cf6',
      categoryId: input.categoryId ?? null,
      kind: oneOf(input.kind ?? 'build', HABIT_KINDS, 'tür'),
      measure,
      target,
      unit: measure === 'check' ? null : text(input.unit, 20, 'Birim'),
      step,
      allowOver,
      frequency,
      freqDays,
      freqCount,
      anchor: text(input.anchor, 40, 'Ne zaman'),
      mini: text(input.mini, 60, 'Kolay hali'),
      reminderTime: reminder,
    };
  },

  validateLog({ value, status }) {
    const v = Number(value ?? 0);
    if (!(v >= 0 && v <= 100_000)) throw ValidationError('Geçersiz değer.');
    if (status != null && !LOG_STATUSES.includes(status)) throw ValidationError('Geçersiz durum.');
    return { value: v, status: status ?? null };
  },

  // Hedefi asma kapaliysa sayili aliskanligin miktari hedefte durur (istemci ne gonderirse gondersin)
  capValue: (habit, value) =>
    habit.kind === 'build' && (habit.measure === 'count' || habit.measure === 'duration') && habit.allowOver === false && habit.target != null
      ? Math.min(value, Number(habit.target))
      : value,

  // Tekrar kontrolu icin isim anahtari: bosluk ve buyuk/kucuk harf farki yok sayilir
  nameKey: (name) => String(name ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr'),

  // Yeni sira: wanted'daki kimlikler, current'ta tuttuklari yerlere istenen sirayla oturur; digerleri yerinde kalir
  // (Bugun ekrani yalnizca o gunun aliskanliklarini bilir). Bilinmeyen kimlik yok sayilir.
  reorder(current, wanted) {
    const queue = wanted.filter((id) => current.includes(id));
    const moving = new Set(queue);
    return current.map((id) => (moving.has(id) ? queue.shift() : id));
  },

  isSuccess: (log) => log?.status === 'done' || log?.status === 'mini',

  // O gun Bugun ekraninda gorunmeli mi? successDays: alışkanligin basarili oldugu gunler (Set)
  // off: atlanan gunler (Set). Verilirse atlanan gun beklenmez; yine de yapildiysa sayilir.
  isDue(habit, day, successDays, off) {
    if (day < habit.createdDay) return false;
    if (off?.has(day) && !successDays.has(day)) return false;
    switch (habit.frequency) {
      case 'daily':
        return true;
      case 'days':
        return habit.freqDays.includes(weekday(day));
      case 'weekly':
      case 'monthly': {
        // Kota dolana kadar her gun gorunur; doldugu gun de (tamamlandi olarak) gorunur
        const start = habit.frequency === 'weekly' ? weekStart(day) : monthStart(day);
        let count = 0;
        for (const d of successDays) if (d >= start && d < day) count++;
        return count < habit.freqCount || successDays.has(day);
      }
      case 'interval': {
        // Son basaridan bu yana N gun gectiyse gorunur
        for (let i = 1; i < habit.freqCount; i++) if (successDays.has(addDays(day, -i))) return successDays.has(day);
        return true;
      }
      default:
        return true;
    }
  },

  // Guncel seri 'from' gunune kadar kesintisiz uzaniyor mu? Oyleyse daha eski gecmise bakmak gerekir.
  streakReaches(habit, successDays, from, today, off) {
    if (!['daily', 'days'].includes(habit.frequency) || habit.createdDay >= from) return false;
    const due = (d) => habit.frequency === 'daily' || habit.freqDays.includes(weekday(d));
    for (let d = addDays(today, -1); d >= from; d = addDays(d, -1)) if (due(d) && !off?.has(d) && !successDays.has(d)) return false;
    return true;
  },

  // Seri yalnizca gunluk ve belirli gunlerde anlamli; digerlerinde null
  streaks(habit, successDays, today, off) {
    if (!['daily', 'days'].includes(habit.frequency)) return { current: null, longest: null };
    const due = (d) => (habit.frequency === 'daily' || habit.freqDays.includes(weekday(d))) && (!off?.has(d) || successDays.has(d));

    let current = 0;
    for (let d = today; d >= habit.createdDay; d = addDays(d, -1)) {
      if (!due(d)) continue;
      if (successDays.has(d)) current++;
      else if (d !== today) break; // bugun henuz bitmedi, seriyi bozmaz
    }

    let longest = 0;
    let run = 0;
    const span = Math.min(diffDays(today, habit.createdDay), 800);
    for (let i = span; i >= 0; i--) {
      const d = addDays(today, -i);
      if (!due(d)) continue;
      if (successDays.has(d)) longest = Math.max(longest, ++run);
      else if (d !== today) run = 0;
    }
    return { current, longest };
  },
};

// habitId -> basarili gunler (Set)
export function successByHabit(logs) {
  const map = new Map();
  for (const l of logs) {
    if (!Habit.isSuccess(l)) continue;
    if (!map.has(l.habitId)) map.set(l.habitId, new Set());
    map.get(l.habitId).add(l.day);
  }
  return map;
}

// Bos gun: o gun aliskanligi vardi ama hicbirinin vadesi gelmemisti (or. yalnizca hafta ici planlayanin hafta sonu).
// Genel seriyi bozmaz, seriye gun de eklemez. Hic aliskanligin olmadigi gun bos gun degildir, yoksa seri donup kalirdi.
// habits arsivdekileri de icermeli: gecmis gunun plani o gunku aliskanliklara bakar.
// off: kullanicinin atladigi gunler (Set); onlar da bos gundur.
export function restDays(habits, success, off) {
  const none = new Set();
  return (day) => {
    const then = habits.filter((h) => h.createdDay <= day && (!h.archivedAt || h.archivedAt.toISOString().slice(0, 10) > day));
    return then.length > 0 && !then.some((h) => Habit.isDue(h, day, success.get(h.id) ?? none, off));
  };
}
const noRest = () => false;

// Sayilan gunlerdeki en uzun seri; aradaki bos gunler (isRest) seriyi bozmaz
export function longestRun(countedDays, isRest = noRest) {
  const days = [...countedDays].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of days) {
    let next = prev && addDays(prev, 1);
    while (next && next < d && isRest(next)) next = addDays(next, 1);
    run = next === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

// 'end' gununden geriye seri: count sayilan gunler, stop serinin bittigi (yapilmamis) gun
export function streakBack(countedDays, end, isRest = noRest) {
  let count = 0;
  let d = end;
  for (; ; d = addDays(d, -1)) {
    if (countedDays.has(d)) count++;
    else if (!isRest(d)) return { count, stop: d };
  }
}

// Genel seri: en az bir alışkanlığın yapildigi (ya da "dun aslinda yaptim" ile kurtarilan) ardisik gunler.
// Bugun henuz bitmedi: yapilmadiysa seri dunden sayilir.
export function overallStreak(countedDays, today, isRest = noRest) {
  return streakBack(countedDays, countedDays.has(today) ? today : addDays(today, -1), isRest).count;
}
