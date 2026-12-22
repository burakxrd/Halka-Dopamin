import { GAMES } from '../../domain/games/index.js';
import { ConflictError, ValidationError } from '../../domain/errors.js';
import { Prefs } from '../../domain/Prefs.js';
import { makeBlocks } from '../circle/blocks.js';
import { headToHead, scoreboard, soloStats } from '../../domain/games/score.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];

const SOLO_TYPES = ['word']; // tek basina oynanabilen oyunlar
const isSolo = (g) => g.players[1] === null;

export const makeGameUseCases = ({ games, circles, prefs, safety = null }) => {
  const blocks = makeBlocks(safety);
  const load = async (userId, id) => {
    const g = await games.get(id);
    const seat = g ? g.players.indexOf(userId) : -1;
    if (seat < 0) throw ValidationError('Oyun bulunamadı.');
    return { g, seat };
  };

  const summary = (g, seat) => {
    const active = g.status === 'active';
    const me = g.players[seat];
    const solo = isSolo(g);
    return {
      id: g.id,
      type: g.type,
      circleId: g.circleId ?? null, // "Yeniden Oyna" ayni grupta acilsin, skor baska gruba yazilmasin
      solo,
      active,
      myTurn: active && g.turn === me,
      friend: solo ? null : { id: g.players[1 - seat], name: firstName(g.names[1 - seat]) },
      // Tek basina oyunda bulamamak kaybetmektir (beraberlik yok)
      result: active ? null : g.winner === me ? 'won' : g.winner === null && !solo ? 'draw' : 'lost',
      reason: g.reason,
    };
  };
  const gamesOn = async (userId) => Prefs.withDefaults(await prefs.get(userId)).modGames;
  const stats = async (userId) => soloStats(await games.soloResults(userId, 'word'));

  // Oyun ekrani: tahta + iki kisilikte birbirine karsi skor, tek basina kisisel istatistik
  const present = async (g, seat) => {
    const s = summary(g, seat);
    const view = GAMES[g.type].view(g.state, seat, s);
    if (s.solo) return { ...s, score: null, stats: await stats(g.players[0]), view };
    const score = headToHead(await games.finishedBetween(g.players[0], g.players[1], g.type), g.players[seat], g.players[1 - seat]);
    return { ...s, score, view };
  };

  const save = async (g, seat, patch) => {
    const next = { ...g, ...patch };
    // Iki hamle ayni anda gelirse yalnizca ilki kaydedilir
    if (!(await games.save(next))) throw ConflictError('Oyun az önce değişti. Tekrar dene.');
    return present(next, seat);
  };

  return {
    // Arkadaslarla oynanan oyunlar (tek basina oyunlar burada gorunmez)
    list: async (userId) => (await games.listFor(userId)).filter((g) => !isSolo(g)).map((g) => summary(g, g.players.indexOf(userId))),

    // Tek basina: suren oyun ve kisisel istatistik
    async solo(userId) {
      const id = await games.findActiveSolo('word', userId);
      const g = id && (await games.get(id));
      return { active: g ? { ...summary(g, 0), length: g.state.answer.length } : null, stats: await stats(userId) };
    },

    // Ayni arkadasla ayni oyun zaten suruyorsa o acilir. solo: tek basina (grup gerekmez)
    async create(userId, { type, friend, solo = false, length, circleId } = {}) {
      if (!Object.hasOwn(GAMES, String(type))) throw ValidationError('Geçersiz oyun.');
      if (solo) {
        if (!SOLO_TYPES.includes(type)) throw ValidationError('Bu oyun tek başına oynanamaz.');
        const state = GAMES[type].create({ length, solo: true });
        const currentId = await games.findActiveSolo(type, userId);
        if (currentId) {
          const current = await games.get(currentId);
          if (current.state.answer.length === state.answer.length) return { id: currentId };
          // Baska uzunluk secildi: suren oyun biter (bulunamamis sayilir)
          await games.save({ ...current, turn: null, status: 'finished', winner: null, reason: 'Yeni oyun başlatıldı' });
        }
        return { id: await games.create({ circleId: null, type, players: [userId, null], state }) };
      }
      // Ekrandaki grup (circleId) ortaksa o, degilse herhangi bir ortak grup
      const shared = friend === userId ? null : await circles.sharedCircle(userId, friend, circleId ?? null);
      const members = shared ? await circles.members(shared) : [];
      const other = members.find((p) => p.userId === friend);
      if (!other) throw ValidationError('Bu kişi arkadaş grubunda değil.');
      await blocks.requireContact(userId, friend);
      // Oyunlari kapatan kisiyle yeni oyun acilmaz, suren oyuna da girilmez; oyun silinmez, acinca surer
      const [mine, theirs] = await Promise.all([gamesOn(userId), gamesOn(friend)]);
      if (!mine) throw ConflictError('Oyunların kapalı. Oynamak için önce aç.');
      if (!theirs) throw ConflictError(`${firstName(other.name)} oyunları kapattı.`);
      const current = await games.findActive(type, userId, friend);
      if (current) return { id: current };
      return { id: (await games.create({ circleId: shared, type, players: [userId, friend], state: GAMES[type].create({ length }) })) };
    },

    // Grup ici skor tablosu (yalnizca su an grupta olanlar). Oyunlari kapatan satir olarak gorunmez;
    // ona karsi oynanan oyunlar digerlerinin puaninda kalir.
    async scores(userId, circleId) {
      const m = await circles.membershipOf(userId, circleId ?? null);
      if (!m) return { table: [] };
      const [finished, members] = await Promise.all([games.finishedIn(m.circleId), circles.members(m.circleId)]);
      const named = members.map((p) => ({ userId: p.userId, name: firstName(p.name) }));
      const off = new Set(members.filter((p) => p.gamesOn === false).map((p) => p.userId));
      return { table: scoreboard(finished, named).filter((r) => !off.has(r.id)).map((r) => ({ ...r, me: r.id === userId })) };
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
        turn: r.done ? null : isSolo(g) ? userId : g.players[r.next],
        status: r.done ? 'finished' : 'active',
        winner: r.done && r.winner !== null ? g.players[r.winner] : null,
        reason: r.reason ?? null,
      });
    },

    async resign(userId, id) {
      const { g, seat } = await load(userId, id);
      if (g.status !== 'active') throw ValidationError('Bu oyun bitti.');
      return save(g, seat, { turn: null, status: 'finished', winner: isSolo(g) ? null : g.players[1 - seat], reason: 'Oyundan çıkıldı' });
    },
  };
};
