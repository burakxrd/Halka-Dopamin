import { ValidationError } from './errors.js';

// Odak seansi: ne uzerinde, ne kadar planlandi, ne kadar odaklanildi.
export const FOCUS_DURATIONS = [15, 25, 50]; // dakika
export const FOCUS_TASK_MAX = 100;
const MAX_MINUTES = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

export const FocusSession = {
  validate({ task, plannedMinutes, actualMinutes, startedAt }) {
    const cleanTask = String(task ?? '').trim();
    if (cleanTask.length > FOCUS_TASK_MAX) throw ValidationError(`Görev en fazla ${FOCUS_TASK_MAX} karakter olabilir.`);
    if (!FOCUS_DURATIONS.includes(plannedMinutes)) throw ValidationError('Geçersiz seans süresi.');
    if (!Number.isInteger(actualMinutes) || actualMinutes < 1 || actualMinutes > MAX_MINUTES) {
      throw ValidationError('Geçersiz odak süresi.');
    }
    const started = new Date(startedAt);
    const age = Date.now() - started.getTime();
    // Seans en fazla bir gun once baslamis olabilir; ileri tarih (kucuk saat farki disinda) olamaz
    if (Number.isNaN(age) || age < -60_000 || age > DAY_MS) throw ValidationError('Geçersiz başlangıç zamanı.');
    return { task: cleanTask || null, plannedMinutes, actualMinutes, startedAt: started };
  },
};
