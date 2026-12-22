import { ValidationError } from './errors.js';

// Sikayet ve engelleme. Sinirlar ve nedenler schema.sql'deki CHECK'lerle ayni.
export const BLOCK_MAX = 100; // bir kisinin engelleyebilecegi en fazla kisi
export const COMPLAINT_MAX_PER_DAY = 20; // kisi basina son 24 saatte
export const COMPLAINT_DETAILS_MAX = 500;
export const COMPLAINT_REASONS = Object.freeze(['abuse', 'sexual', 'violence', 'spam', 'other']);

export const Safety = {
  validateComplaint({ reason, details } = {}) {
    if (!COMPLAINT_REASONS.includes(reason)) throw ValidationError('Şikâyet nedenini seç.');
    if (details != null && typeof details !== 'string') throw ValidationError('Geçersiz açıklama.');
    const text = (details ?? '').trim();
    if ([...text].length > COMPLAINT_DETAILS_MAX) throw ValidationError(`Açıklama en fazla ${COMPLAINT_DETAILS_MAX} karakter olabilir.`);
    if (reason === 'other' && !text) throw ValidationError('Neyi şikâyet ettiğini kısaca yaz.');
    return { reason, details: text || null };
  },
};
