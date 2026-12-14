import { createHash, randomInt } from 'node:crypto';
import { ValidationError } from './errors.js';

// Ek paketler: hesaba lisans koduyla acilir. Paket acilmadikca o ozellik kullanilamaz.
export const PACKAGES = Object.freeze({
  // Anahtar eski adini korur: dagitilmis kodlar ve acik paketler calismaya devam etsin
  classroom: { name: 'Grup Paketi' },
});
export const PACKAGE_KEYS = Object.freeze(Object.keys(PACKAGES));

// Lisans kodu uretirken sinirlar (yonetici komutu)
export const LICENSE_MAX_SEATS = 1000; // bir kodla en fazla kac hesap acilir
export const LICENSE_MAX_DAYS = 3650; // paketin en uzun suresi (10 yil); bos = suresiz
export const LICENSE_LABEL_MAX = 80; // kodun kime verildigi (or. kurum adi)

// 8 karakter (XXXX-XXXX): elle yazmasi kolay. 31^8 ~ 852 milyar; kod denemesi IP ve kisi basina
// saatte 10 ile sinirli (licenseTry), tahminle bulunamaz.
const GROUPS = 2;
const GROUP_LEN = 4;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // karistirilabilen 0/O, 1/I/L yok
const DAY_MS = 24 * 60 * 60 * 1000;

export const Package = {
  isKnown: (key) => PACKAGE_KEYS.includes(key),

  newLicenseCode: () =>
    Array.from({ length: GROUPS }, () => Array.from({ length: GROUP_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')).join('-'),

  // Tire, bosluk ve kucuk harf onemsiz; eski bicimdeki "LIS-" on eki yazilirsa atilir
  normalizeLicense(code) {
    const raw = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const body = raw.length === GROUPS * GROUP_LEN + 3 && raw.startsWith('LIS') ? raw.slice(3) : raw;
    if (body.length !== GROUPS * GROUP_LEN || [...body].some((c) => !ALPHABET.includes(c))) return null;
    return body.match(new RegExp(`.{${GROUP_LEN}}`, 'g')).join('-');
  },

  // Veritabaninda kodun kendisi degil ozeti tutulur: tablo sizsa bile kodlar kullanilamaz
  hashLicense: (code) => createHash('sha256').update(code).digest('hex'),

  // Yonetici komutunun girdisi
  validateLicenseSpec({ pkg = 'classroom', seats = 1, days = null, label = '', validDays = null } = {}) {
    if (!Package.isKnown(pkg)) throw ValidationError(`Bilinmeyen paket: ${pkg}`);
    const n = Number(seats);
    if (!Number.isInteger(n) || n < 1 || n > LICENSE_MAX_SEATS) throw ValidationError(`Kişi sayısı 1-${LICENSE_MAX_SEATS} arasında olmalı.`);
    const d = days == null || days === '' ? null : Number(days);
    if (d !== null && (!Number.isInteger(d) || d < 1 || d > LICENSE_MAX_DAYS)) throw ValidationError(`Süre 1-${LICENSE_MAX_DAYS} gün arasında olmalı.`);
    const v = validDays == null || validDays === '' ? null : Number(validDays);
    if (v !== null && (!Number.isInteger(v) || v < 1 || v > LICENSE_MAX_DAYS)) throw ValidationError('Kodun geçerlilik süresi geçersiz.');
    const l = String(label ?? '').replace(/\s+/g, ' ').trim();
    if ([...l].length > LICENSE_LABEL_MAX) throw ValidationError(`Etiket en fazla ${LICENSE_LABEL_MAX} karakter olabilir.`);
    return { pkg, seats: n, days: d, label: l || null, validDays: v };
  },

  // Kod kullanilinca paketin yeni bitisi. current: hesabin simdiki bitisi (undefined: paket hic yok, null: suresiz).
  // Sonuc null ise suresiz. Uzatma degilse (kisaltiyorsa ya da zaten suresizse) false: kod harcanmaz.
  nextExpiry(current, days, now = new Date()) {
    if (current === null) return false; // zaten suresiz
    const fresh = days === null ? null : new Date(now.getTime() + days * DAY_MS);
    if (current === undefined || new Date(current) <= now) return fresh; // yok ya da bitmis
    if (fresh === null) return null;
    return fresh > new Date(current) ? fresh : false;
  },

  isActive: (p, now = new Date()) => Boolean(p) && (p.expiresAt === null || new Date(p.expiresAt) > now),
};
