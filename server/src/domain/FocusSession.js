import { ValidationError } from './errors.js';

// Odak seansi: ne uzerinde, ne kadar planlandi, ne kadar odaklanildi.
export const FOCUS_DURATIONS = [5, 15, 25, 50]; // dakika; 5: Gelisim'den acilan kisa seans
export const FOCUS_TASK_MAX = 100;
export const FOCUS_MAX_PER_DAY = 50; // kullanici basina gunluk seans
const DAY_MS = 24 * 60 * 60 * 1000;

export const FocusSession = {
  validate({ task, plannedMinutes, actualMinutes, startedAt }) {
    const cleanTask = String(task ?? '').trim();
    if (cleanTask.length > FOCUS_TASK_MAX) throw ValidationError(`Görev en fazla ${FOCUS_TASK_MAX} karakter olabilir.`);
    if (!FOCUS_DURATIONS.includes(plannedMinutes)) throw ValidationError('Geçersiz seans süresi.');
    const started = new Date(startedAt);
    const age = Date.now() - started.getTime();
    // Seans en fazla bir gun once baslamis olabilir; ileri tarih (kucuk saat farki disinda) olamaz
    if (Number.isNaN(age) || age < -60_000 || age > DAY_MS) throw ValidationError('Geçersiz başlangıç zamanı.');
    // Odaklanilan sure planlanani ve baslangictan beri gecen zamani (1 dk pay) asamaz
    const elapsed = Math.ceil(age / 60_000) + 1;
    if (!Number.isInteger(actualMinutes) || actualMinutes < 1 || actualMinutes > plannedMinutes || actualMinutes > elapsed) {
      throw ValidationError('Geçersiz odak süresi.');
    }
    return { task: cleanTask || null, plannedMinutes, actualMinutes, startedAt: started };
  },
};
