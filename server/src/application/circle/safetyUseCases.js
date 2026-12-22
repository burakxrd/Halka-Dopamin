import { sameId } from './blocks.js';
import { BLOCK_MAX, COMPLAINT_MAX_PER_DAY, Safety } from '../../domain/Safety.js';
import { ConflictError, NotFoundError, TooManyRequestsError, ValidationError } from '../../domain/errors.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];

// Sikayet (paylasim ya da kisi) ve engelleme. posts.postFor: paylasimi gorme yetkisini denetleyip dondurur.
export const makeSafetyUseCases = ({ safety, posts, mailer, complaintEmail }) => {
  // Yalnizca ortak grubu olan kisi: rastgele kimlikle hesap var mi diye bakilamaz
  const requirePeer = async (userId, other) => {
    if (sameId(other, userId)) throw ValidationError('Bunu kendin için yapamazsın.');
    if (typeof other !== 'string' || !(await safety.sharesGroup(userId, other))) throw NotFoundError('Bu kişi gruplarında değil.');
  };

  return {
    // { activityId, reportId } paylasimi, { userId } kisiyi sikayet eder
    async complain(userId, input = {}) {
      const data = Safety.validateComplaint(input);
      let target;
      if (input.reportId != null) {
        const p = await posts.postFor(userId, input.activityId, input.reportId);
        if (p.userId === userId) throw ValidationError('Kendi paylaşımını şikâyet edemezsin; silebilirsin.');
        // Metnin kopyasi: paylasim sonradan silinse ya da degisse de incelenebilsin
        target = { kind: 'post', reportedId: p.userId, postId: p.id, circleId: p.circleId, snapshot: p.text };
      } else {
        await requirePeer(userId, input.userId);
        target = { kind: 'user', reportedId: input.userId, postId: null, circleId: null, snapshot: null };
      }
      const r = await safety.createComplaint({ reporterId: userId, ...target, ...data }, COMPLAINT_MAX_PER_DAY);
      if (r.result === 'duplicate') throw ConflictError('Bunu zaten şikâyet ettin. İnceliyoruz.');
      if (r.result === 'limit') throw TooManyRequestsError('Bugün çok fazla şikâyet gönderdin. Yarın tekrar dene ya da bize e-posta yaz.');
      // Ekibe haber. Beklenmez: e-posta gitmezse sikayet yine kayitlidir. Icerik ve ad yazilmaz.
      Promise.resolve()
        .then(() => mailer.sendComplaint(complaintEmail, { id: r.id, kind: target.kind, reason: data.reason }))
        .catch((err) => console.error('Sikayet e-postasi:', err.message));
    },

    async blocked(userId) {
      const rows = await safety.listBlocked(userId, BLOCK_MAX);
      return { people: rows.map((p) => ({ id: p.userId, name: firstName(p.name) })) };
    },

    // Suren oyunlari kapanir, aralarindaki durtmeler silinir (ayni islemde). Karsi tarafa haber verilmez.
    async block(userId, other) {
      await requirePeer(userId, other);
      if (!(await safety.block(userId, other, BLOCK_MAX))) throw TooManyRequestsError(`En fazla ${BLOCK_MAX} kişiyi engelleyebilirsin.`);
    },

    unblock: (userId, other) => safety.unblock(userId, other),
  };
};
