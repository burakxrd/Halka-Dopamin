import { randomInt } from 'node:crypto';
import { ValidationError } from './errors.js';
import { isDay } from './dates.js';

// Sinif: ogretmenin actigi, ogrencilerin kodla katildigi grup. Projeleri ders, yapilacaklari odevdir.
export const CLASS_MAX_STUDENTS = 40; // bir sinifta en fazla ogrenci
export const TEACHER_MAX_CLASSES = 10; // bir kisinin ogretmeni oldugu en fazla sinif
export const STUDENT_MAX_CLASSES = 5; // bir kisinin ogrencisi oldugu en fazla sinif
export const CLASS_MAX_ACTIVE = 10; // bir sinifta ayni anda en fazla acik ders/proje
export const CLASS_NAME_MIN = 2;
export const CLASS_NAME_MAX = 60;
export const CLASS_ROLES = Object.freeze(['teacher', 'student']);

const CODE_LEN = 6; // 31^6 ~ 887 milyon: tahminle yabanci sinifa girilemesin
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // karistirilabilen 0/O, 1/I/L yok

export const Classroom = {
  // Arkadas davetlerinden (HLK-) ayirt edilsin diye SNF- ile baslar
  newCode: () => 'SNF-' + Array.from({ length: CODE_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),

  normalizeCode: (code) => {
    const raw = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const body = raw.startsWith('SNF') ? raw.slice(3) : raw;
    return body.length === CODE_LEN ? `SNF-${body}` : null;
  },

  validateName({ name } = {}) {
    const t = String(name ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim();
    const n = [...t].length;
    if (n < CLASS_NAME_MIN) throw ValidationError('Sınıfa bir ad ver.');
    if (n > CLASS_NAME_MAX) throw ValidationError(`Sınıf adı en fazla ${CLASS_NAME_MAX} karakter olabilir.`);
    return t;
  },

  // Odevin teslim gunu (istege bagli). Gecmis gun verilemez.
  validateDue(dueOn, today) {
    if (dueOn == null || dueOn === '') return null;
    if (!isDay(dueOn)) throw ValidationError('Geçersiz teslim tarihi.');
    if (dueOn < today) throw ValidationError('Teslim tarihi geçmişte olamaz.');
    return dueOn;
  },
};
