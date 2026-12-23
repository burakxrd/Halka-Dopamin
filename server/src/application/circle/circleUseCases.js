import { Circle, CIRCLE_MAX_MEMBERS, CIRCLE_MAX_PER_USER, INVITE_MAX_OPEN, INVITE_TTL_MS, POKE_DEFAULT_MESSAGE, POKE_LIST_DAYS, POKE_LIST_MAX } from '../../domain/Circle.js';
import { ConflictError, NotFoundError, TooManyRequestsError, ValidationError } from '../../domain/errors.js';
import { PREF_DEFAULTS, Prefs } from '../../domain/Prefs.js';
import { HABIT_TOTAL_LIMIT } from '../../domain/Habit.js';
import { todayIn } from '../../domain/dates.js';
import { dayScoresMany } from '../habits/dayScores.js';
import { makeBlocks } from './blocks.js';

const tooManyGroups = () => TooManyRequestsError(`En fazla ${CIRCLE_MAX_PER_USER} arkadaş grubunda olabilirsin. Yenisi için birinden ayrıl.`);
const firstName = (name) => String(name).trim().split(/\s+/)[0];

export const makeCircleUseCases = ({ circles, habits, cravings, prefs, push, safety = null, timezone }) => {
  const blocks = makeBlocks(safety);
  const today = () => todayIn(timezone);

  // circleId verilmezse (eski istemciler) kisinin en eski grubu
  const requireMembership = async (userId, circleId) => {
    const m = await circles.membershipOf(userId, circleId ?? null);
    if (!m) throw circleId == null ? ValidationError('Henüz bir arkadaş grubunda değilsin.') : NotFoundError('Grup bulunamadı.');
    return m;
  };
  // Durtme ve destek kisiye gider: ekrandaki grup (circleId) ortaksa o, degilse herhangi bir ortak grup
  const requireShared = async (userId, to, circleId) => {
    const id = await circles.sharedCircle(userId, to, circleId ?? null);
    if (!id) throw ValidationError('Bu kişi arkadaş grubunda değil.');
    await blocks.requireContact(userId, to);
    return id;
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
  const notifyPoke = (circleId, to, from, fromName, message, reply) => {
    if (!push) return;
    (async () => {
      const p = prefs ? Prefs.withDefaults(await prefs.get(to)) : PREF_DEFAULTS;
      if (!p.notifPoke) return;
      // "Geri durt" eylemi destekleyen tarayicilarda bildirimin uzerinde cikar (sw.js). from: kime geri durtulecek
      await push.send(to, {
        title: `${firstName(fromName)} seni ${reply ? 'geri ' : ''}dürttü`,
        body: message ?? POKE_DEFAULT_MESSAGE,
        url: `/arkadaslar/grup/${circleId}`,
        tag: 'poke',
        from,
        actions: reply ? [] : [{ action: 'poke-back', title: 'Geri dürt' }],
      });
    })().catch((err) => console.error('Durtme bildirimi:', err.message));
  };

  const api = {
    // Cember ekrani: uyeler ve durumlari, yanindayim'lar (ortak aktiviteler activityUseCases'te)
    async get(userId, circleId) {
      const found = await circles.membershipWithMembers(userId, circleId ?? null); // uyelik + uyeler tek sorguda
      if (!found) return { circle: null };
      const { membership: m, members } = found;
      const t = today();
      const ids = members.map((p) => p.userId);
      // Uye sayisi kadar ayri sorgu yok: her bilgi tum uyeler icin tek sorguda, hepsi ayni anda
      const [scores, hardMoments, supports, activity, pokes, poked, { mine, theirs }] = await Promise.all([
        dayScoresMany(habits, ids, t, 4),
        cravings.notifiedOnMany(ids, t),
        circles.supportsOn(m.circleId, t),
        circles.activityOn(m.circleId, t),
        circles.unseenPokes(userId),
        circles.recentlyPoked(userId),
        blocks.of(userId),
      ]);

      const people = members.map((p) => {
        const blocked = mine.has(p.userId);
        // Engelleme iki yonlu kapanir: ne gun durumu ne fotograf gider. Karsi tarafa kimin engelledigi soylenmez.
        if (blocked || theirs.has(p.userId)) {
          return {
            id: p.userId,
            name: firstName(p.name),
            avatarKey: null,
            me: false,
            gamesOn: false,
            status: { kind: 'quiet', label: blocked ? 'Engelledin' : 'Durumu gizli' },
            blocked,
            contactOff: true,
            pokedByMe: false,
            done: [],
            supportedByMe: false,
          };
        }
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
          blocked: false,
          contactOff: false,
          status: Circle.status({ paused: p.paused, notifyStruggle: p.notifyStruggle, hardMoment, days }),
          ...closed,
          pokedByMe: poked.includes(p.userId),
          done: activity.filter((a) => a.userId === p.userId).map(({ userId: _u, ...a }) => a),
          supportedByMe: supports.some((s) => s.from === userId && s.to === p.userId),
        };
      });

      return {
        circle: {
          id: m.circleId,
          name: m.name ?? null,
          members: people,
          closedCount: people.filter((p) => p.closedToday).length, // ara verenlerde alan yok, sayilmaz
          supportReceived: supports.filter((s) => s.to === userId).length,
          paused: m.paused,
          notifyStruggle: m.notifyStruggle,
          shareHabits: m.shareHabits,
          sharedHabits: m.sharedHabits ?? null, // null: hepsi; yalnizca kisinin kendi secimi doner
          pokes: pokes.map((x) => ({ id: x.userId, name: firstName(x.name) })),
          spots: CIRCLE_MAX_MEMBERS - members.length,
        },
      };
    },

    // Gruplar ekrani ve Bugun'deki Cember kutusu: kisinin butun arkadas gruplari, ozet halinde.
    // Grup ya da uye basina sorgu yok; en fazla 5 x 6 uye.
    async groups(userId) {
      const list = await circles.groupsOf(userId);
      if (!list.length) return { groups: [], supportReceived: 0, max: CIRCLE_MAX_PER_USER };
      const t = today();
      const ids = [...new Set(list.flatMap((g) => g.members.map((p) => p.userId)))];
      const [scores, pokes, poked, supportReceived, { mine, theirs }] = await Promise.all([
        dayScoresMany(habits, ids, t, 1),
        circles.unseenPokes(userId),
        circles.recentlyPoked(userId),
        circles.supportersOf(userId, t),
        blocks.of(userId),
      ]);
      const off = (id) => mine.has(id) || theirs.has(id);
      // Ara veren uyenin bugun islerini kapatip kapatmadigi kimseye gitmez (get ile ayni kural); ara verme gruba ozeldir
      const closed = (p) => {
        if (p.paused || off(p.userId)) return false;
        const [s] = scores.get(p.userId);
        return s.total > 0 && s.done === s.total;
      };
      return {
        groups: list.map((g) => ({
          id: g.id,
          name: g.name ?? null,
          closedCount: g.members.filter(closed).length,
          pokes: pokes.filter((x) => g.members.some((p) => p.userId === x.userId)).map((x) => firstName(x.name)),
          members: g.members.map((p) => ({
            id: p.userId,
            name: firstName(p.name),
            avatarKey: off(p.userId) ? null : (p.avatarKey ?? null),
            me: p.userId === userId,
            contactOff: off(p.userId),
            closedToday: closed(p),
            pokedByMe: poked.includes(p.userId),
          })),
        })),
        supportReceived,
        max: CIRCLE_MAX_PER_USER,
      };
    },

    async create(userId, { name } = {}) {
      const circleId = await circles.createCircle(userId, Circle.validateName(name), CIRCLE_MAX_PER_USER); // sayim kilit altinda
      if (!circleId) throw tooManyGroups();
      return { id: circleId, ...(await createInvite(circleId, userId)) };
    },

    // Grubun adini gruptaki herkes degistirebilir (grubun yoneticisi yok)
    async rename(userId, { circleId, name } = {}) {
      const clean = Circle.validateName(name ?? '');
      const m = await requireMembership(userId, circleId);
      await circles.rename(m.circleId, clean);
    },

    async newInvite(userId, { circleId } = {}) {
      const m = await requireMembership(userId, circleId);
      if ((await circles.countMembers(m.circleId)) >= CIRCLE_MAX_MEMBERS) throw ValidationError('Grup dolu. En fazla 6 kişi olabilir.');
      return createInvite(m.circleId, userId);
    },

    // Davet sayfasi: kim davet etti, iceride kimler var
    // Ayni gruptaki bir uyenin fotografi (listede yalnizca ozeti gelir)
    async avatar(userId, memberId) {
      const avatar = (await blocks.between(userId, memberId)) ? null : await circles.memberAvatar(userId, memberId);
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
      const c = Circle.normalizeCode(code);
      // Kod kontrolu, sinirlar ve ekleme tek islemde: ayni anda gelen istekler 6 kisiyi ve 5 grubu asamaz,
      // katilma olmazsa kod harcanmaz
      const limits = { maxMembers: CIRCLE_MAX_MEMBERS, maxGroups: CIRCLE_MAX_PER_USER };
      const { result, id } = c ? await circles.joinWithInvite(c, userId, limits) : { result: 'invalid' };
      if (result === 'member') throw ConflictError('Zaten bu gruptasın.');
      if (result === 'limit') throw tooManyGroups();
      if (result === 'full') throw ValidationError('Bu grup dolu.');
      if (result !== 'ok') throw ValidationError('Bu davet kodu geçersiz ya da süresi dolmuş.');
      return { id };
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
    async poke(userId, { to, message, circleId } = {}) {
      const text = Circle.pokeMessage(message); // kayittan once dogrula
      if (to === userId) throw ValidationError('Kendini dürtemezsin.');
      const shared = await requireShared(userId, to, circleId);
      const members = await circles.members(shared);
      const sent = await circles.poke(shared, userId, to);
      if (!sent) throw ValidationError('Bu arkadaşını az önce dürttün. 30 dakikada bir dürtebilirsin.');
      notifyPoke(shared, to, userId, members.find((p) => p.userId === userId)?.name ?? 'Bir arkadaşın', text, sent.reply);
    },
    // Bugun'deki zil: son gunlerde gelen dürtmeler (gorulenler dahil)
    async recentPokes(userId) {
      const rows = await circles.pokesSince(userId, new Date(Date.now() - POKE_LIST_DAYS * 86_400_000), POKE_LIST_MAX);
      return { pokes: rows.map((x) => ({ id: x.id, circleId: x.circleId, name: firstName(x.name), at: new Date(x.at).toISOString(), reply: x.reply })) };
    },
    // Zildeki bildirimi silme: yalnizca alan kisinin listesinden kalkar
    async hidePoke(userId, id) {
      if (!(await circles.hidePokes(userId, id))) throw NotFoundError('Bildirim bulunamadı.');
    },
    async hidePokes(userId) {
      await circles.hidePokes(userId, null);
    },
    seePokes: (userId) => circles.seePokes(userId),

    // "Yanindayim": kisi basina gunde bir kez; geri alinabilir
    async support(userId, { to, on = true, circleId } = {}) {
      if (to === userId) throw ValidationError('Kendine destek gönderemezsin.');
      const shared = await requireShared(userId, to, circleId);
      await circles.setSupport(shared, userId, to, today(), Boolean(on));
    },

    async updateMe(userId, { paused, notifyStruggle, shareHabits, sharedHabits, circleId } = {}) {
      const m = await requireMembership(userId, circleId);
      if ([paused, notifyStruggle, shareHabits].some((v) => v != null && typeof v !== 'boolean')) {
        throw ValidationError('Geçersiz değer.');
      }
      // Bu grupta gorunecek aliskanliklar. undefined: degismez, null: hepsi, dizi: yalnizca bunlar (yenisi secilmeden gorunmez).
      let chosen = sharedHabits;
      if (sharedHabits != null) {
        if (!Array.isArray(sharedHabits) || sharedHabits.length > HABIT_TOTAL_LIMIT || sharedHabits.some((x) => typeof x !== 'string')) {
          throw ValidationError('Geçersiz alışkanlık seçimi.');
        }
        // Silinen, arsivlenen ya da baskasinin aliskanligi secimde kalmaz
        chosen = (await habits.list(userId)).map((h) => h.id).filter((x) => sharedHabits.includes(x));
      }
      await circles.setMemberFlags(m.circleId, userId, { paused, notifyStruggle, shareHabits, sharedHabits: chosen });
    },

    // Sessizce ayril: kimseye bildirim gitmez
    async leave(userId, circleId) {
      const m = await requireMembership(userId, circleId);
      await circles.removeMember(m.circleId, userId);
    },
  };
  return api;
};
