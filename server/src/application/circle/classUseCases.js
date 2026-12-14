import {
  Classroom,
  CLASS_MAX_ACTIVE,
  CLASS_ROLES,
  FREE_MAX_GROUPS,
  FREE_MAX_MEMBERS,
  GROUP_MAX_MEMBERS,
  GROUP_SHARE_DEFAULT,
  MEMBER_MAX_GROUPS,
  OWNER_MAX_GROUPS,
} from '../../domain/Classroom.js';
import { ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError, ValidationError } from '../../domain/errors.js';
import { todayIn } from '../../domain/dates.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];
const notFound = () => NotFoundError('Grup bulunamadı.');
// Grubu kuranin paketi bitip grup ucretsiz sinirin disinda kalinca grup salt okunur:
// okunur, ayrilinir, silinir ama yeni bir sey eklenmez
export const CLASS_LOCKED = `Bu grup şu an yalnızca okunabilir: grubu kuranın Grup Paketi sona erdi. Paket yenilenince ya da grup ücretsiz sınıra (${FREE_MAX_GROUPS} grup, ${FREE_MAX_MEMBERS} üye) inince yeniden açılır.`;
const planOf = (paid) =>
  paid
    ? { paid: true, maxGroups: OWNER_MAX_GROUPS, maxMembers: GROUP_MAX_MEMBERS }
    : { paid: false, maxGroups: 0, maxMembers: FREE_MAX_MEMBERS };

// Gruplar (sinif, is ekibi, kurs, topluluk): Grup Paketi olan kurar, digerleri kodla katilir.
// Kuran kisi grubun sahibidir; uyeleri yonetici yapabilir. Yoneticiler grubu yonetir, yalnizca kuran siler.
// Uyelik arkadas grubundan ayri tutulur: durtme, destek, oyun ve kisisel aliskanliklar gruba hic girmez.
export const makeClassUseCases = ({ classes, packages, timezone }) => {
  const requireOpen = async (id) => {
    if (!(await classes.isOpen(id))) throw ForbiddenError(CLASS_LOCKED);
  };
  const roleOf = async (userId, id) => {
    const role = typeof id === 'string' ? await classes.roleIn(id, userId) : null;
    if (!role) throw notFound(); // baska grup "yok" sayilir
    return role;
  };
  const requireManager = async (userId, id) => {
    if ((await roleOf(userId, id)) !== 'teacher') throw ForbiddenError('Bunu yalnızca grubun yöneticileri yapabilir.');
  };
  const requireOwner = async (userId, id) => {
    await roleOf(userId, id);
    const c = await classes.get(id);
    if (!c) throw notFound();
    if (c.ownerId !== userId) throw ForbiddenError('Bunu yalnızca grubu kuran kişi yapabilir.');
    return c;
  };

  // Cakisma olursa (cok dusuk ihtimal) yeni kod dener
  const withFreshCode = async (fn) => {
    for (let i = 0; i < 5; i++) {
      const code = Classroom.newCode();
      try {
        return await fn(code);
      } catch (e) {
        if (e.code !== '23505') throw e; // unique ihlali disinda hata
      }
    }
    throw new Error('Grup kodu üretilemedi');
  };

  return {
    async list(userId) {
      const [rows, paid] = await Promise.all([classes.listFor(userId), packages.hasPackage(userId, 'classroom')]);
      const groups = rows.filter((c) => c.owner).length;
      const plan = { ...planOf(paid), groups };
      return {
        canCreate: groups < plan.maxGroups,
        plan, // ucretsiz mi paketli mi, kac grup kurdu ve sinirlar
        classes: rows.map((c) => ({
          id: c.id,
          name: c.name,
          type: c.type,
          role: c.role,
          owner: c.owner,
          students: c.students,
          locked: !c.open,
          ...(c.role === 'teacher' && { code: c.code }), // kod yalnizca yoneticilere
        })),
        limits: { students: GROUP_MAX_MEMBERS, teach: OWNER_MAX_GROUPS, learn: MEMBER_MAX_GROUPS, active: CLASS_MAX_ACTIVE },
      };
    },

    // Kuran kisi yonetici olur. Sinir sayimi ve ekleme kilit altinda tek islemde.
    async create(userId, input = {}) {
      const name = Classroom.validateName(input);
      const type = Classroom.validateType(input.type);
      const { paid, maxGroups } = planOf(await packages.hasPackage(userId, 'classroom'));
      if (!paid) throw ForbiddenError('Bu tür bir grup kurmak için Grup Paketi gerekir.');
      return withFreshCode(async (code) => {
        const id = await classes.create(userId, { name, code, type, shareReports: GROUP_SHARE_DEFAULT[type] }, maxGroups);
        if (!id) {
          throw TooManyRequestsError(`En fazla ${OWNER_MAX_GROUPS} grup kurabilirsin. Yenisi için birini sil.`);
        }
        return { id, code };
      });
    },

    // Grup sayfasi. Gizli grupta (shareReports kapali) uye, diger uyelerin listesini gormez: yoneticiler ve kendisi.
    async get(userId, id) {
      const role = await roleOf(userId, id);
      const [c, members] = await Promise.all([classes.get(id), classes.members(id)]);
      if (!c) throw notFound();
      const manager = role === 'teacher';
      // Yoneticiye uye basina gorev ozeti: kac gorev, kaci teslim, kaci gec, teslim gunu gecip yapilmayan
      const progress = manager ? new Map((await classes.taskProgress(id, todayIn(timezone))).map((r) => [r.userId, r])) : new Map();
      const summary = (r) => r && { total: r.total, submitted: r.submitted, late: r.late, missed: r.missed };
      return {
        id: c.id,
        name: c.name,
        type: c.type,
        role,
        owner: c.ownerId === userId,
        shareReports: c.shareReports,
        students: c.students,
        locked: !c.open,
        maxStudents: planOf(c.paid).maxMembers,
        ...(manager && { code: c.code }),
        members: members
          .filter((m) => manager || c.shareReports || m.role === 'teacher' || m.userId === userId)
          .map((m) => ({
            id: m.userId,
            name: firstName(m.name),
            role: m.role,
            owner: m.userId === c.ownerId,
            me: m.userId === userId,
            ...(manager && m.role === 'student' && progress.has(m.userId) && { progress: summary(progress.get(m.userId)) }),
          })),
      };
    },

    // Kod kontrolu, sinirlar ve ekleme tek islemde: ayni anda gelen istekler uye sinirini asamaz
    async join(userId, { code } = {}) {
      const codes = Classroom.codeCandidates(code);
      const r = codes
        ? await classes.join(codes, userId, { maxFree: FREE_MAX_MEMBERS, maxPaid: GROUP_MAX_MEMBERS, maxGroups: MEMBER_MAX_GROUPS })
        : { result: 'invalid' };
      if (r.result === 'invalid') throw NotFoundError('Bu grup kodu geçersiz. Grubun yöneticisinden yeni kodu iste.');
      if (r.result === 'locked') throw ForbiddenError(CLASS_LOCKED);
      if (r.result === 'member') throw ConflictError('Zaten bu gruptasın.');
      if (r.result === 'full') {
        throw TooManyRequestsError(
          r.paid
            ? `Bu grup dolu. Bir grupta en fazla ${GROUP_MAX_MEMBERS} üye olabilir.`
            : `Bu grup dolu. Ücretsiz planda bir grupta en fazla ${FREE_MAX_MEMBERS} üye olabilir; grubu kuran Grup Paketi ile büyütebilir.`,
        );
      }
      if (r.result === 'limit') throw TooManyRequestsError(`En fazla ${MEMBER_MAX_GROUPS} grupta üye olabilirsin.`);
      return { id: r.id, name: r.name };
    },

    // Yeni kod: eskisi hemen gecersiz olur (kod disariya sizdiysa)
    async renewCode(userId, id) {
      await requireManager(userId, id);
      await requireOpen(id);
      return withFreshCode(async (code) => {
        await classes.setCode(id, code);
        return { code };
      });
    },

    // Ad ve gizlilik ayari (uyeler birbirinin teslimlerini ve listesini gorsun mu). Yoneticiler degistirir.
    async update(userId, id, input = {}) {
      await requireManager(userId, id);
      const patch = {};
      if (input.name !== undefined) patch.name = Classroom.validateName(input);
      if (input.shareReports !== undefined) {
        if (typeof input.shareReports !== 'boolean') throw ValidationError('Geçersiz değer.');
        patch.shareReports = input.shareReports;
      }
      if (Object.keys(patch).length) await classes.update(id, patch);
    },

    // Kuran kisi bir uyeyi yonetici yapar ya da yoneticiligini alir. Kendi rolu degismez.
    async setRole(userId, id, memberId, { role } = {}) {
      await requireOwner(userId, id);
      if (!CLASS_ROLES.includes(role)) throw ValidationError('Geçersiz rol.');
      if (memberId === userId) throw ForbiddenError('Grubu kuranın rolü değişmez.');
      if (!(await classes.setRole(id, memberId, role))) throw NotFoundError('Bu kişi grupta değil.');
    },

    // Yoneticiler uye cikarir; yoneticiyi yalnizca kuran cikarir, kuran cikarilamaz. Teslimler projede kalir.
    async removeStudent(userId, id, memberId) {
      await requireManager(userId, id);
      const c = await classes.get(id);
      if (!c) throw notFound();
      const owner = c.ownerId === userId;
      if (memberId === c.ownerId) throw ForbiddenError('Grubu kuran kişi çıkarılamaz.');
      const target = typeof memberId === 'string' ? await classes.roleIn(id, memberId) : null;
      if (target === 'teacher' && !owner) throw ForbiddenError('Yöneticileri yalnızca grubu kuran kişi çıkarabilir.');
      if (!(await classes.removeMember(id, memberId, { managers: owner }))) throw NotFoundError('Bu kişi grupta değil.');
    },

    async leave(userId, id) {
      await roleOf(userId, id);
      const c = await classes.get(id);
      if (c?.ownerId === userId) throw ValidationError('Grubu kuran kişi ayrılamaz. Grubu kapatmak için grubu sil.');
      await classes.removeMember(id, userId, { managers: true });
    },

    // Grup, projeleri, gorevleri ve teslimleriyle birlikte silinir (istemci once onay ister)
    async remove(userId, id) {
      await requireOwner(userId, id);
      await classes.remove(id);
    },
  };
};
