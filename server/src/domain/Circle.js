import { randomInt } from 'node:crypto';
import { assertClean } from './contentFilter.js';
import { ValidationError } from './errors.js';

export const CIRCLE_MAX_MEMBERS = 6;
export const CIRCLE_MAX_PER_USER = 5; // bir kisinin ayni anda bulunabilecegi arkadas grubu
export const CIRCLE_NAME_MIN = 2;
export const POKE_LIST_DAYS = 7; // zilde gorunen dürtmeler: son 7 gun,
export const POKE_LIST_MAX = 20; // en fazla 20 kayit
export const CIRCLE_NAME_MAX = 30;
export const INVITE_TTL_MS = 48 * 60 * 60 * 1000; // 48 saat
// Bir grupta ayni anda gecerli en fazla davet kodu (fazlasi olusunca en eskisi silinir)
export const INVITE_MAX_OPEN = CIRCLE_MAX_MEMBERS - 1;
// Durtme bildirimine yazilan mesaj (istege bagli)
export const POKE_MESSAGE_MAX = 60;
export const POKE_DEFAULT_MESSAGE = 'Alışkanlıklarını yapma zamanı.';
const CODE_LEN = 6; // 31^6 ~ 887 milyon: tahminle yabanci gruba girilemesin
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // karistirilabilen 0/O, 1/I/L yok

export const Circle = {
  newInviteCode: () => 'HLK-' + Array.from({ length: CODE_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),

  // Grup adi. Eski istemciler ad gondermez: null kalir, ekranda "Arkadaş grubu" yazar.
  validateName(name) {
    if (name == null) return null;
    if (typeof name !== 'string') throw ValidationError('Geçersiz grup adı.');
    const t = name.replace(/[\p{Cc}\s]+/gu, ' ').trim();
    const n = [...t].length;
    if (n < CIRCLE_NAME_MIN) throw ValidationError('Gruba bir ad ver.');
    if (n > CIRCLE_NAME_MAX) throw ValidationError(`Grup adı en fazla ${CIRCLE_NAME_MAX} karakter olabilir.`);
    return assertClean(t);
  },

  // Bos ya da yoksa null (varsayilan metin gider). Satir sonu ve kontrol karakterleri tek bosluga iner.
  pokeMessage(raw) {
    if (raw == null) return null;
    if (typeof raw !== 'string') throw ValidationError('Geçersiz mesaj.');
    const text = raw.replace(/[\p{Cc}\s]+/gu, ' ').trim();
    if (!text) return null;
    if ([...text].length > POKE_MESSAGE_MAX) throw ValidationError(`Mesaj en fazla ${POKE_MESSAGE_MAX} karakter olabilir.`);
    return assertClean(text);
  },

  normalizeCode: (code) => {
    const raw = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const body = raw.startsWith('HLK') ? raw.slice(3) : raw;
    return body.length === CODE_LEN ? `HLK-${body}` : null;
  },

  // Uyenin cembere gorunen durumu. Yuzde, aliskanlik, durtu ya da not asla disari cikmaz; yalnizca etiket.
  // days: [{day, done, total}] bugunden geriye
  status({ paused, notifyStruggle = true, hardMoment, days }) {
    if (paused) return { kind: 'paused', label: 'Ara verdi' };
    if (hardMoment) return { kind: 'hard', label: 'Bugün zorlandı' };
    // Ust uste zorlanilan gunler (bugun haric, dunden geriye): vadesi gelenlerin ucte birinden azi
    let hard = 0;
    for (const d of days.slice(1)) {
      if (d.total > 0 && d.done / d.total < 1 / 3) hard++;
      else break;
    }
    if (notifyStruggle && hard >= 2) return { kind: 'hard', label: `${hard} gündür zorlanıyor` };
    const today = days[0];
    if (!today || today.done === 0) return { kind: 'quiet', label: 'Bugün henüz başlamadı' };
    return { kind: 'good', label: 'Bugün iyi gidiyor' };
  },
};
