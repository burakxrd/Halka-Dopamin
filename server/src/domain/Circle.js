import { randomInt } from 'node:crypto';
import { ValidationError } from './errors.js';

export const CIRCLE_MAX_MEMBERS = 6;
export const INVITE_TTL_MS = 48 * 60 * 60 * 1000; // 48 saat
export const GOAL_MAX = 80;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // karistirilabilen 0/O, 1/I/L yok

export const Circle = {
  newInviteCode: () => 'HLK-' + Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),

  normalizeCode: (code) => {
    const raw = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const body = raw.startsWith('HLK') ? raw.slice(3) : raw;
    return body.length === 4 ? `HLK-${body}` : null;
  },

  // Grubun ortak hedefi: bosluklar sadelesir, 3-80 karakter
  validateGoal(goal) {
    const g = typeof goal === 'string' ? goal.trim().replace(/\s+/g, ' ') : '';
    if (g.length < 3) throw ValidationError('Hedef en az 3 karakter olmalı.');
    if (g.length > GOAL_MAX) throw ValidationError(`Hedef en fazla ${GOAL_MAX} karakter olabilir.`);
    return g;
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
