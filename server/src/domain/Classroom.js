import { randomInt } from 'node:crypto';
import { assertClean } from './contentFilter.js';
import { ValidationError } from './errors.js';
import { isDay } from './dates.js';

// Grup: birinin kurdugu, digerlerinin kodla katildigi calisma grubu (sinif, is ekibi, kurs, topluluk).
// Tur yalnizca ekrandaki kelimeleri degistirir (ders/proje/modul, odev/gorev); kurallar hepsinde ayni.
// Icte rol adlari eski kaldi: 'teacher' = yonetici, 'student' = uye. Grubu kuran (circles.created_by) da yoneticidir.
export const GROUP_TYPES = Object.freeze(['class', 'team', 'course', 'community']);
// Uyeler birbirinin teslimlerini ve uye listesini gorsun mu: varsayilan ture gore, yoneticiler degistirir
export const GROUP_SHARE_DEFAULT = Object.freeze({ class: false, course: false, team: true, community: true });

// Grup kurmak Grup Paketi ister; kodla katilmak ucretsiz. Paketsiz kisinin eskiden kurdugu (ya da paketi bitince
// kalan) gruplari bu sinirlarin icindeyse acik kalir: 1 grup, en fazla 10 uye.
export const FREE_MAX_GROUPS = 1;
export const FREE_MAX_MEMBERS = 10;
export const OWNER_MAX_GROUPS = 10; // paketle bir kisinin kurabilecegi en fazla grup
export const GROUP_MAX_MEMBERS = 100; // paketle bir grupta en fazla uye (kuran haric, yoneticiler dahil)
export const MEMBER_MAX_GROUPS = 10; // bir kisinin uye oldugu (kurmadigi) en fazla grup
export const CLASS_MAX_ACTIVE = 10; // bir grupta ayni anda en fazla acik proje
export const CLASS_NAME_MIN = 2;
export const CLASS_NAME_MAX = 60;
export const CLASS_ROLES = Object.freeze(['teacher', 'student']);

const CODE_LEN = 6; // 31^6 ~ 887 milyon: tahminle yabanci gruba girilemesin
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // karistirilabilen 0/O, 1/I/L yok

export const Classroom = {
  // Arkadas davetlerinden (HLK-) ayirt edilsin diye GRP- ile baslar. Eski sinif kodlari SNF- ile baslar.
  newCode: () => 'GRP-' + Array.from({ length: CODE_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),

  // Girilen kodun olasi kayitli bicimleri (yeni GRP- ve eski SNF-); bozuksa null
  codeCandidates: (code) => {
    const raw = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const body = raw.length === CODE_LEN + 3 && /^(GRP|SNF)/.test(raw) ? raw.slice(3) : raw;
    return body.length === CODE_LEN ? [`GRP-${body}`, `SNF-${body}`] : null;
  },

  validateName({ name } = {}) {
    const t = String(name ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim();
    const n = [...t].length;
    if (n < CLASS_NAME_MIN) throw ValidationError('Gruba bir ad ver.');
    if (n > CLASS_NAME_MAX) throw ValidationError(`Grup adı en fazla ${CLASS_NAME_MAX} karakter olabilir.`);
    return assertClean(t);
  },

  // Verilmezse sinif (eski istemciler tur gondermez)
  validateType(type) {
    if (type == null || type === '') return 'class';
    if (!GROUP_TYPES.includes(type)) throw ValidationError('Geçersiz grup türü.');
    return type;
  },

  // Odevin teslim gunu (istege bagli). Gecmis gun verilemez.
  validateDue(dueOn, today) {
    if (dueOn == null || dueOn === '') return null;
    if (!isDay(dueOn)) throw ValidationError('Geçersiz teslim tarihi.');
    if (dueOn < today) throw ValidationError('Teslim tarihi geçmişte olamaz.');
    return dueOn;
  },
};
