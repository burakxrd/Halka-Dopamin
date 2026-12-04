import { Chess } from 'chess.js';
import { ValidationError } from '../errors.js';

// Hamleler bastan oynatilir; boylece uc kez tekrar gibi beraberlikler de dogru bulunur
const replay = (moves) => {
  const game = new Chess();
  for (const m of moves) game.move(m);
  return game;
};

export const chess = {
  create: () => ({ moves: [] }),

  // seat: 0 beyaz, 1 siyah
  move(state, seat, { from, to, promotion = 'q' } = {}) {
    const game = replay(state.moves);
    let played;
    try {
      played = game.move({ from: String(from), to: String(to), promotion: String(promotion) });
    } catch {
      throw ValidationError('Bu hamle yapılamaz.');
    }
    const next = { moves: [...state.moves, played.san], last: { from: played.from, to: played.to } };
    if (game.isCheckmate()) return { state: next, done: true, winner: seat, reason: 'Şah mat' };
    if (game.isDraw()) return { state: next, done: true, winner: null, reason: game.isStalemate() ? 'Pat' : 'Beraberlik' };
    return { state: next, next: 1 - seat };
  },

  view(state, seat, { active, myTurn }) {
    const game = replay(state.moves);
    return {
      board: game.board().map((row) => row.map((p) => (p ? p.color + p.type : null))),
      color: seat === 0 ? 'w' : 'b',
      check: game.isCheck() ? game.turn() : null,
      last: state.last ?? null,
      legal: active && myTurn ? game.moves({ verbose: true }).map((m) => ({ from: m.from, to: m.to, promotion: m.promotion ?? null })) : [],
    };
  },
};
