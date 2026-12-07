import { GAMES } from '../../domain/games/index.js';
import { ConflictError, ValidationError } from '../../domain/errors.js';
import { headToHead, scoreboard } from '../../domain/games/score.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];

export const makeGameUseCases = ({ games, circles }) => {
  const load = async (userId, id) => {
    const g = await games.get(id);
    const seat = g ? g.players.indexOf(userId) : -1;
    if (seat < 0) throw ValidationError('Oyun bulunamadı.');
    return { g, seat };
  };

  const summary = (g, seat) => {
    const active = g.status === 'active';
    const me = g.players[seat];
    return {
      id: g.id,
      type: g.type,
      active,
      myTurn: active && g.turn === me,
      friend: { id: g.players[1 - seat], name: firstName(g.names[1 - seat]) },
      result: active ? null : g.winner === null ? 'draw' : g.winner === me ? 'won' : 'lost',
      reason: g.reason,
    };
  };

  // Oyun ekrani: tahta + bu oyunda ikisinin birbirine karsi skoru
  const present = async (g, seat) => {
    const s = summary(g, seat);
    const score = headToHead(await games.finishedBetween(g.players[0], g.players[1], g.type), g.players[seat], g.players[1 - seat]);
    return { ...s, score, view: GAMES[g.type].view(g.state, seat, s) };
  };

  const save = async (g, seat, patch) => {
    const next = { ...g, ...patch };
    // Iki hamle ayni anda gelirse yalnizca ilki kaydedilir
    if (!(await games.save(next))) throw ConflictError('Oyun az önce değişti. Tekrar dene.');
    return present(next, seat);
  };

  return {
    list: async (userId) => (await games.listFor(userId)).map((g) => summary(g, g.players.indexOf(userId))),

    // Ayni arkadasla ayni oyun zaten suruyorsa o acilir
    async create(userId, { type, friend } = {}) {
      if (!Object.hasOwn(GAMES, String(type))) throw ValidationError('Geçersiz oyun.');
      const m = await circles.membershipOf(userId);
      const members = m ? await circles.members(m.circleId) : [];
      if (friend === userId || !members.some((p) => p.userId === friend)) throw ValidationError('Bu kişi arkadaş grubunda değil.');
      const current = await games.findActive(type, userId, friend);
      return { id: current ?? (await games.create({ circleId: m.circleId, type, players: [userId, friend], state: GAMES[type].create() })) };
    },

    // Grup ici skor tablosu (yalnizca su an grupta olanlar)
    async scores(userId) {
      const m = await circles.membershipOf(userId);
      if (!m) return { table: [] };
      const [finished, members] = await Promise.all([games.finishedIn(m.circleId), circles.members(m.circleId)]);
      const named = members.map((p) => ({ userId: p.userId, name: firstName(p.name) }));
      return { table: scoreboard(finished, named).map((r) => ({ ...r, me: r.id === userId })) };
    },

    async get(userId, id) {
      const { g, seat } = await load(userId, id);
      return present(g, seat);
    },

    async move(userId, id, move) {
      const { g, seat } = await load(userId, id);
      if (g.status !== 'active') throw ValidationError('Bu oyun bitti.');
      if (g.turn !== userId) throw ValidationError('Sıra arkadaşında.');
      const r = GAMES[g.type].move(g.state, seat, move ?? {});
      return save(g, seat, {
        state: r.state,
        turn: r.done ? null : g.players[r.next],
        status: r.done ? 'finished' : 'active',
        winner: r.done && r.winner !== null ? g.players[r.winner] : null,
        reason: r.reason ?? null,
      });
    },

    async resign(userId, id) {
      const { g, seat } = await load(userId, id);
      if (g.status !== 'active') throw ValidationError('Bu oyun bitti.');
      return save(g, seat, { turn: null, status: 'finished', winner: g.players[1 - seat], reason: 'Oyundan çıkıldı' });
    },
  };
};
