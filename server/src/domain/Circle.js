import { randomInt } from 'node:crypto';

export const CIRCLE_MAX_MEMBERS = 6;
export const INVITE_TTL_MS = 48 * 60 * 60 * 1000; // 48 saat
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // karistirilabilen 0/O, 1/I/L yok

export const Circle = {
  newInviteCode: () => 'HLK-' + Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),

  normalizeCode: (code) => {
    const raw = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const body = raw.startsWith('HLK') ? raw.slice(3) : raw;
    return body.length === 4 ? `HLK-${body}` : null;
  },

  // Uyenin cembere gorunen durumu. Yuzde, aliskanlik, durtu ya da not asla disari cikmaz; yalnizca etiket.
  // days: [{day, done, total}] bugunden geriye
  status({ paused, hardMoment, days }) {
    if (paused) return { kind: 'paused', label: 'ara veriyor' };
    if (hardMoment) return { kind: 'hard', label: 'zor bir an geçirdi' };
    // Ust uste zorlanilan gunler (bugun haric, dunden geriye): vadesi gelenlerin ucte birinden azi
    let hard = 0;
    for (const d of days.slice(1)) {
      if (d.total > 0 && d.done / d.total < 1 / 3) hard++;
      else break;
    }
    if (hard >= 2) return { kind: 'hard', label: `zorlanıyor · ${hard} gün` };
    const today = days[0];
    if (!today || today.done === 0) return { kind: 'quiet', label: 'bugün sessiz' };
    return { kind: 'good', label: 'dengede' };
  },
};
