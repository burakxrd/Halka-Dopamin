import { chess } from './chess.js';
import { pairs } from './pairs.js';
import { word } from './word.js';

// Her oyun: create() · move(state, seat, hamle) -> { state, next } ya da { state, done, winner, reason } · view(state, seat, durum)
export const GAMES = { chess, pairs, word };
