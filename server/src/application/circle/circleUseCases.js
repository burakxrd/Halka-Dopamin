import { Circle, CIRCLE_MAX_MEMBERS, INVITE_TTL_MS } from '../../domain/Circle.js';
import { ValidationError } from '../../domain/errors.js';
import { addDays, todayIn, weekStart } from '../../domain/dates.js';
import { dayScores } from '../habits/dayScores.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];

export const makeCircleUseCases = ({ circles, habits, cravings, timezone }) => {
  const today = () => todayIn(timezone);

  const requireMembership = async (userId) => {
    const m = await circles.membershipOf(userId);
    if (!m) throw ValidationError('Henüz bir çemberde değilsin.');
    return m;
  };

  // Cakisma olursa (cok dusuk ihtimal) yeni kod dener
  const createInvite = async (circleId, userId) => {
    for (let i = 0; i < 5; i++) {
      const code = Circle.newInviteCode();
      try {
        const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
        await circles.createInvite(circleId, userId, code, expiresAt);
        return { code, expiresAt };
      } catch (e) {
        if (e.code !== '23505') throw e; // unique ihlali disinda hata
      }
    }
    throw new Error('Davet kodu üretilemedi');
  };

  const api = {
    // Cember ekrani: uyeler ve durumlari, yanindayim'lar, ortak hedef
    async get(userId) {
      const m = await circles.membershipOf(userId);
      if (!m) return { circle: null };
      const t = today();
      const ws = weekStart(t);
      const [members, supports, marks] = await Promise.all([
        circles.members(m.circleId),
        circles.supportsOn(m.circleId, t),
        circles.marksBetween(m.circleId, ws, addDays(ws, 6)),
      ]);

      const people = await Promise.all(
        members.map(async (p) => {
          const [days, hardMoment] = await Promise.all([dayScores(habits, p.userId, t, 4), cravings.notifiedOn(p.userId, t)]);
          const todayScore = days[0];
          return {
            id: p.userId,
            name: firstName(p.name),
            me: p.userId === userId,
            status: Circle.status({ paused: p.paused, hardMoment, days }),
            closedToday: todayScore.total > 0 && todayScore.done === todayScore.total,
            supportedByMe: supports.some((s) => s.from === userId && s.to === p.userId),
          };
        }),
      );

      return {
        circle: {
          goal: m.goal,
          members: people,
          closedCount: people.filter((p) => p.closedToday).length,
          supportReceived: supports.filter((s) => s.to === userId).length,
          goalMarks: marks.length,
          goalTotal: members.length * 7,
          markedToday: marks.some((x) => x.userId === userId && x.day === t),
          paused: m.paused,
          notifyStruggle: m.notifyStruggle,
          spots: CIRCLE_MAX_MEMBERS - members.length,
        },
      };
    },

    async create(userId) {
      if (await circles.membershipOf(userId)) throw ValidationError('Zaten bir çemberdesin.');
      const circleId = await circles.createCircle(userId);
      return createInvite(circleId, userId);
    },

    async newInvite(userId) {
      const m = await requireMembership(userId);
      if ((await circles.countMembers(m.circleId)) >= CIRCLE_MAX_MEMBERS) throw ValidationError('Çember dolu.');
      return createInvite(m.circleId, userId);
    },

    // Davet sayfasi: kim davet etti, iceride kimler var
    async invitePreview(code) {
      const c = Circle.normalizeCode(code);
      const invite = c && (await circles.findInvite(c));
      if (!invite || invite.usedAt || invite.expiresAt < new Date()) throw ValidationError('Bu davet kodu geçersiz ya da süresi dolmuş.');
      const members = await circles.members(invite.circleId);
      return { code: c, inviter: firstName(invite.inviter), members: members.map((p) => firstName(p.name)) };
    },

    async join(userId, { code } = {}) {
      if (await circles.membershipOf(userId)) throw ValidationError('Zaten bir çemberdesin. Önce ondan ayrılman gerekir.');
      const c = Circle.normalizeCode(code);
      const preview = c && (await circles.findInvite(c));
      if (preview && (await circles.countMembers(preview.circleId)) >= CIRCLE_MAX_MEMBERS) throw ValidationError('Bu çember dolu.');
      const circleId = c && (await circles.consumeInvite(c));
      if (!circleId) throw ValidationError('Bu davet kodu geçersiz ya da süresi dolmuş.');
      await circles.addMember(circleId, userId);
    },

    // "Yanindayim": kisi basina gunde bir kez; geri alinabilir
    async support(userId, { to, on = true } = {}) {
      const m = await requireMembership(userId);
      if (to === userId) throw ValidationError('Kendine gönderemezsin.');
      const members = await circles.members(m.circleId);
      if (!members.some((p) => p.userId === to)) throw ValidationError('Bu kişi çemberinde değil.');
      await circles.setSupport(m.circleId, userId, to, today(), Boolean(on));
    },

    // "Bu gece ben de yaptim"
    async mark(userId, { on = true } = {}) {
      const m = await requireMembership(userId);
      await circles.setMark(m.circleId, userId, today(), Boolean(on));
    },

    async updateMe(userId, { paused, notifyStruggle } = {}) {
      const m = await requireMembership(userId);
      if ((paused != null && typeof paused !== 'boolean') || (notifyStruggle != null && typeof notifyStruggle !== 'boolean')) {
        throw ValidationError('Geçersiz değer.');
      }
      await circles.setMemberFlags(m.circleId, userId, { paused, notifyStruggle });
    },

    // Sessizce ayril: kimseye bildirim gitmez
    async leave(userId) {
      const m = await requireMembership(userId);
      await circles.removeMember(m.circleId, userId);
    },
  };
  return api;
};
