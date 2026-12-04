import { randomInt } from 'node:crypto';
import { ValidationError } from '../errors.js';

const PICTURES = ['sun.max', 'moon', 'drop', 'leaf', 'book', 'heart', 'flame', 'bell'];

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Kart eslestirme: sirayla iki kart acilir. Ayniysa kartlar acanin olur ve o kisi devam eder.
export const pairs = {
  create: () => ({ deck: shuffle([...PICTURES, ...PICTURES]), owner: Array(16).fill(null), open: null, missed: [] }),

  move(state, seat, { card } = {}) {
    if (!Number.isInteger(card) || card < 0 || card >= state.deck.length || state.owner[card] !== null || state.open === card) {
      throw ValidationError('Bu kart açılamaz.');
    }
    if (state.open === null) return { state: { ...state, open: card, missed: [] }, next: seat };
    if (state.deck[state.open] !== state.deck[card]) {
      return { state: { ...state, open: null, missed: [state.open, card] }, next: 1 - seat };
    }
    const owner = state.owner.map((o, i) => (i === card || i === state.open ? seat : o));
    const next = { ...state, owner, open: null, missed: [] };
    if (owner.includes(null)) return { state: next, next: seat };
    const diff = owner.filter((o) => o === 0).length - owner.filter((o) => o === 1).length;
    return { state: next, done: true, winner: diff === 0 ? null : diff > 0 ? 0 : 1, reason: 'Bütün kartlar bulundu' };
  },

  // Kapali kartlarin resmi istemciye hic gonderilmez
  view(state, seat) {
    const visible = (i) => state.owner[i] !== null || state.open === i || state.missed.includes(i);
    return {
      cards: state.deck.map((picture, i) => ({
        picture: visible(i) ? picture : null,
        owner: state.owner[i] === null ? null : state.owner[i] === seat ? 'me' : 'friend',
      })),
      scores: [seat, 1 - seat].map((s) => state.owner.filter((o) => o === s).length / 2),
    };
  },
};
