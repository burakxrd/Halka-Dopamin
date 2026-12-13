import { Circle, CIRCLE_MAX_MEMBERS, INVITE_MAX_OPEN, INVITE_TTL_MS, POKE_DEFAULT_MESSAGE } from '../../domain/Circle.js';
import { NotFoundError, ValidationError } from '../../domain/errors.js';
import { PREF_DEFAULTS, Prefs } from '../../domain/Prefs.js';
import { todayIn } from '../../domain/dates.js';
import { dayScoresMany } from '../habits/dayScores.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];

export const makeCircleUseCases = ({ circles, habits, cravings, prefs, push, timezone }) => {
  const today = () => todayIn(timezone);

  const requireMembership = async (userId) => {
    const m = await circles.membershipOf(userId);
    if (!m) throw ValidationError('Henüz bir arkadaş grubunda değilsin.');
    return m;
  };

  // Cakisma olursa (cok dusuk ihtimal) yeni kod dener
  const createInvite = async (circleId, userId) => {
    for (let i = 0; i < 5; i++) {
      const code = Circle.newInviteCode();
      try {
        const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
        await circles.createInvite(circleId, userId, code, expiresAt, INVITE_MAX_OPEN);
        return { code, expiresAt };
      } catch (e) {
        if (e.code !== '23505') throw e; // unique ihlali disinda hata
      }
    }
    throw new Error('Davet kodu üretilemedi');
  };

  // Durtulen kisinin telefonuna bildirim. Beklenmez: gonderim hatasi durtmeyi bozmaz.
  // Geri durtmeye "Geri durt" onerilmez: yoksa iki kisi birbirini sonsuza kadar durter.
  const notifyPoke = (to, from, fromName, message, reply) => {
    if (!push) return;
    (async () => {
      const p = prefs ? Prefs.withDefaults(await prefs.get(to)) : PREF_DEFAULTS;
      if (!p.notifCircle) return;
      // "Geri durt" eylemi destekleyen tarayicilarda bildirimin uzerinde cikar (sw.js). from: kime geri durtulecek
      await push.send(to, {
        title: `${firstName(fromName)} seni ${reply ? 'geri ' : ''}dürttü`,
        body: message ?? POKE_DEFAULT_MESSAGE,
        url: '/arkadaslar',
        tag: 'poke',
        from,
        actions: reply ? [] : [{ action: 'poke-back', title: 'Geri dürt' }],
      });
    })().catch((err) => console.error('Durtme bildirimi:', err.message));
  };

  const api = {
    // Cember ekrani: uyeler ve durumlari, yanindayim'lar (ortak aktiviteler activityUseCases'te)
    async get(userId) {
      const found = await circles.membershipWithMembers(userId); // uyelik + uyeler tek sorguda
      if (!found) return { circle: null };
      const { membership: m, members } = found;
      const t = today();
      const ids = members.map((p) => p.userId);
      // Uye sayisi kadar ayri sorgu yok: her bilgi tum uyeler icin tek sorguda, hepsi ayni anda
      const [scores, hardMoments, supports, activity, pokes, poked] = await Promise.all([
        dayScoresMany(habits, ids, t, 4),
        cravings.notifiedOnMany(ids, t),
        circles.supportsOn(m.circleId, t),
        circles.activityOn(m.circleId, t),
        circles.unseenPokes(userId),
        circles.recentlyPoked(userId),
      ]);

      const people = members.map((p) => {
        const days = scores.get(p.userId);
        const hardMoment = hardMoments.has(p.userId);
        const todayScore = days[0];
        // Ara veren uyenin bugun islerini kapatip kapatmadigi kimseye gitmez (ara verme durumu gizler)
        const closed = p.paused ? {} : { closedToday: todayScore.total > 0 && todayScore.done === todayScore.total };
        return {
          id: p.userId,
          name: firstName(p.name),
          avatarKey: p.avatarKey ?? null, // fotograf ayri uctan, degisince ozet de degisir
          me: p.userId === userId,
          gamesOn: p.gamesOn !== false, // kapaliysa bu kisiye oyun acilamaz
          status: Circle.status({ paused: p.paused, notifyStruggle: p.notifyStruggle, hardMoment, days }),
          ...closed,
          pokedByMe: poked.includes(p.userId),
          done: activity.filter((a) => a.userId === p.userId).map(({ userId: _u, ...a }) => a),
          supportedByMe: supports.some((s) => s.from === userId && s.to === p.userId),
        };
      });

      return {
        circle: {
          members: people,
          closedCount: people.filter((p) => p.closedToday).length, // ara verenlerde alan yok, sayilmaz
          supportReceived: supports.filter((s) => s.to === userId).length,
          paused: m.paused,
          notifyStruggle: m.notifyStruggle,
          shareHabits: m.shareHabits,
          pokes: pokes.map((x) => ({ id: x.userId, name: firstName(x.name) })),
          spots: CIRCLE_MAX_MEMBERS - members.length,
        },
      };
    },

    async create(userId) {
      if (await circles.membershipOf(userId)) throw ValidationError('Zaten bir arkadaş grubundasın.');
      const circleId = await circles.createCircle(userId);
      return createInvite(circleId, userId);
    },

    async newInvite(userId) {
      const m = await requireMembership(userId);
      if ((await circles.countMembers(m.circleId)) >= CIRCLE_MAX_MEMBERS) throw ValidationError('Grup dolu. En fazla 6 kişi olabilir.');
      return createInvite(m.circleId, userId);
    },

    // Davet sayfasi: kim davet etti, iceride kimler var
    // Ayni gruptaki bir uyenin fotografi (listede yalnizca ozeti gelir)
    async avatar(userId, memberId) {
      const m = await requireMembership(userId);
      const avatar = await circles.memberAvatar(m.circleId, memberId);
      if (!avatar) throw NotFoundError('Fotoğraf bulunamadı.');
      return { avatar };
    },

    async invitePreview(code) {
      const c = Circle.normalizeCode(code);
      const invite = c && (await circles.findInvite(c));
      if (!invite || invite.usedAt || invite.expiresAt < new Date()) throw ValidationError('Bu davet kodu geçersiz ya da süresi dolmuş.');
      const members = await circles.members(invite.circleId);
      return { code: c, inviter: firstName(invite.inviter), members: members.map((p) => firstName(p.name)) };
    },

    async join(userId, { code } = {}) {
      if (await circles.membershipOf(userId)) throw ValidationError('Zaten bir arkadaş grubundasın. Başka bir gruba katılmak için önce ondan ayrılmalısın.');
      const c = Circle.normalizeCode(code);
      // Kod kontrolu, sinir ve ekleme tek islemde: ayni anda gelen istekler 6 kisiyi asamaz,
      // katilma olmazsa kod harcanmaz
      const result = c ? await circles.joinWithInvite(c, userId, CIRCLE_MAX_MEMBERS) : 'invalid';
      if (result === 'full') throw ValidationError('Bu grup dolu.');
      if (result !== 'ok') throw ValidationError('Bu davet kodu geçersiz ya da süresi dolmuş.');
    },

    // Alt menudeki isaret ve ustteki bildirim icin hafif ozet
    async news(userId) {
      const [pokes, turns] = await Promise.all([circles.unseenPokes(userId), circles.gamesWaiting(userId)]);
      return {
        pokes: pokes.map((x) => firstName(x.name)),
        // Uygulama ici dürtü bildirimi: kim, fotograf ozeti (fotograf ayri uctan), ne zaman
        pokers: pokes.map((x) => ({ id: x.userId, name: firstName(x.name), avatarKey: x.avatarKey ?? null, at: new Date(x.at).toISOString(), reply: x.reply })),
        turns,
      };
    },

    // Mesaj yalnizca bildirimde gider, veritabanina yazilmaz
    async poke(userId, { to, message } = {}) {
      const text = Circle.pokeMessage(message); // kayittan once dogrula
      const m = await requireMembership(userId);
      if (to === userId) throw ValidationError('Kendini dürtemezsin.');
      const members = await circles.members(m.circleId);
      if (!members.some((p) => p.userId === to)) throw ValidationError('Bu kişi arkadaş grubunda değil.');
      const sent = await circles.poke(m.circleId, userId, to);
      if (!sent) throw ValidationError('Bu arkadaşını az önce dürttün. 30 dakikada bir dürtebilirsin.');
      notifyPoke(to, userId, members.find((p) => p.userId === userId)?.name ?? 'Bir arkadaşın', text, sent.reply);
    },
    seePokes: (userId) => circles.seePokes(userId),

    // "Yanindayim": kisi basina gunde bir kez; geri alinabilir
    async support(userId, { to, on = true } = {}) {
      const m = await requireMembership(userId);
      if (to === userId) throw ValidationError('Kendine destek gönderemezsin.');
      const members = await circles.members(m.circleId);
      if (!members.some((p) => p.userId === to)) throw ValidationError('Bu kişi arkadaş grubunda değil.');
      await circles.setSupport(m.circleId, userId, to, today(), Boolean(on));
    },

    async updateMe(userId, { paused, notifyStruggle, shareHabits } = {}) {
      const m = await requireMembership(userId);
      if ([paused, notifyStruggle, shareHabits].some((v) => v != null && typeof v !== 'boolean')) {
        throw ValidationError('Geçersiz değer.');
      }
      await circles.setMemberFlags(m.circleId, userId, { paused, notifyStruggle, shareHabits });
    },

    // Sessizce ayril: kimseye bildirim gitmez
    async leave(userId) {
      const m = await requireMembership(userId);
      await circles.removeMember(m.circleId, userId);
    },
  };
  return api;
};
