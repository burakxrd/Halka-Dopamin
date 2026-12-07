import { ValidationError } from './errors.js';

export const CRAVING_MAX_PER_DAY = 50; // kullanici basina gunluk kriz kaydi

// "Canim cekiyor" kaydi: hangi durtu geldi, dalga nasil gecti, yerine ne yapildi.
export const CRAVING_TYPES = ['social', 'snack', 'video', 'shopping', 'smoking', 'other'];
export const CRAVING_OUTCOMES = ['passed', 'still', 'did']; // gecti / hala istiyorum / yaptim
export const CRAVING_ALTERNATIVES = ['walk', 'read', 'water'];
export const CRAVING_NOTE_MAX = 200;

export const Craving = {
  validate({ type, outcome, alternative, notifyCircle }) {
    if (!CRAVING_TYPES.includes(type)) throw ValidationError('Geçersiz istek türü.');
    if (!CRAVING_OUTCOMES.includes(outcome)) throw ValidationError('İsteğinin geçip geçmediğini seç.');
    if (alternative != null && !CRAVING_ALTERNATIVES.includes(alternative)) throw ValidationError('Geçersiz alternatif.');
    return { type, outcome, alternative: alternative ?? null, notifyCircle: Boolean(notifyCircle) };
  },

  validateNote(note) {
    const value = String(note ?? '').trim();
    if (value.length > CRAVING_NOTE_MAX) throw ValidationError(`Not en fazla ${CRAVING_NOTE_MAX} karakter olabilir.`);
    return value;
  },

  // Dalgayi gecirme orani: sonucu "gecti" olan kayitlarin yuzdesi. Kayit yoksa null.
  passRate: ({ total, passed }) => (total ? Math.round((passed / total) * 100) : null),
};
