import {
  Classroom,
  CLASS_MAX_ACTIVE,
  CLASS_MAX_STUDENTS,
  STUDENT_MAX_CLASSES,
  TEACHER_MAX_CLASSES,
} from '../../domain/Classroom.js';
import { ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError, ValidationError } from '../../domain/errors.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];
const notFound = () => NotFoundError('Sınıf bulunamadı.');
// Ogretmenin Sinif Paketi bitince sinif salt okunur: okunur, ayrilinir, silinir ama yeni bir sey eklenmez
export const CLASS_LOCKED = 'Bu sınıfın paketi sona erdi. Sınıf yalnızca okunabilir; öğretmen paketi yenileyince yeniden açılır.';
const NEED_PACKAGE = 'Sınıf kurmak için Sınıf Paketi gerekir. Profil > Paketler bölümünden lisans kodunu gir.';

// Siniflar: ogretmen kurar ve yonetir, ogrenciler kodla katilir.
// Uyelik arkadas grubundan ayri tutulur: durtme, destek, oyun ve kisisel aliskanliklar sinifa hic girmez.
export const makeClassUseCases = ({ classes, packages }) => {
  const requireOpen = async (id) => {
    if (!(await classes.isOpen(id))) throw ForbiddenError(CLASS_LOCKED);
  };
  const roleOf = async (userId, id) => {
    const role = typeof id === 'string' ? await classes.roleIn(id, userId) : null;
    if (!role) throw notFound(); // baska sinif "yok" sayilir
    return role;
  };
  const requireTeacher = async (userId, id) => {
    if ((await roleOf(userId, id)) !== 'teacher') throw ForbiddenError('Bunu yalnızca sınıfın öğretmeni yapabilir.');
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
    throw new Error('Sınıf kodu üretilemedi');
  };

  return {
    async list(userId) {
      const [rows, canCreate] = await Promise.all([classes.listFor(userId), packages.hasPackage(userId, 'classroom')]);
      return {
        canCreate, // Sinif Paketi acik mi (ogrenci olmak icin gerekmez)
        classes: rows.map((c) => ({
          id: c.id,
          name: c.name,
          role: c.role,
          students: c.students,
          locked: !c.open,
          ...(c.role === 'teacher' && { code: c.code }), // kod yalnizca ogretmene
        })),
        limits: { students: CLASS_MAX_STUDENTS, teach: TEACHER_MAX_CLASSES, learn: STUDENT_MAX_CLASSES, active: CLASS_MAX_ACTIVE },
      };
    },

    // Kuran kisi ogretmen olur. Sinir sayimi ve ekleme kilit altinda tek islemde.
    async create(userId, input) {
      const name = Classroom.validateName(input);
      if (!(await packages.hasPackage(userId, 'classroom'))) throw ForbiddenError(NEED_PACKAGE);
      return withFreshCode(async (code) => {
        const id = await classes.create(userId, { name, code }, TEACHER_MAX_CLASSES);
        if (!id) throw TooManyRequestsError(`En fazla ${TEACHER_MAX_CLASSES} sınıfın öğretmeni olabilirsin. Yenisi için birini sil.`);
        return { id, code };
      });
    },

    // Sinif sayfasi. Ogrenci, sinif arkadaslarinin listesini gormez: ogretmen ve kendisi.
    async get(userId, id) {
      const role = await roleOf(userId, id);
      const [c, members] = await Promise.all([classes.get(id), classes.members(id)]);
      if (!c) throw notFound();
      const teacher = role === 'teacher';
      return {
        id: c.id,
        name: c.name,
        role,
        students: c.students,
        locked: !c.open,
        maxStudents: CLASS_MAX_STUDENTS,
        ...(teacher && { code: c.code }),
        members: members
          .filter((m) => teacher || m.role === 'teacher' || m.userId === userId)
          .map((m) => ({ id: m.userId, name: firstName(m.name), role: m.role, me: m.userId === userId })),
      };
    },

    // Kod kontrolu, sinirlar ve ekleme tek islemde: ayni anda gelen istekler 40 ogrenciyi asamaz
    async join(userId, { code } = {}) {
      const c = Classroom.normalizeCode(code);
      const r = c ? await classes.join(c, userId, { maxStudents: CLASS_MAX_STUDENTS, maxClasses: STUDENT_MAX_CLASSES }) : { result: 'invalid' };
      if (r.result === 'invalid') throw NotFoundError('Bu sınıf kodu geçersiz. Öğretmeninden yeni kodu iste.');
      if (r.result === 'locked') throw ForbiddenError(CLASS_LOCKED);
      if (r.result === 'member') throw ConflictError('Zaten bu sınıftasın.');
      if (r.result === 'full') throw TooManyRequestsError(`Bu sınıf dolu. Bir sınıfta en fazla ${CLASS_MAX_STUDENTS} öğrenci olabilir.`);
      if (r.result === 'limit') throw TooManyRequestsError(`En fazla ${STUDENT_MAX_CLASSES} sınıfta öğrenci olabilirsin.`);
      return { id: r.id, name: r.name };
    },

    // Yeni kod: eskisi hemen gecersiz olur (kod disariya sizdiysa)
    async renewCode(userId, id) {
      await requireTeacher(userId, id);
      await requireOpen(id);
      return withFreshCode(async (code) => {
        await classes.setCode(id, code);
        return { code };
      });
    },

    // Ogretmen ogrenciyi cikarir; teslimleri derste kalir
    async removeStudent(userId, id, studentId) {
      await requireTeacher(userId, id);
      if (!(await classes.removeStudent(id, studentId))) throw NotFoundError('Bu öğrenci sınıfta değil.');
    },

    async leave(userId, id) {
      const role = await roleOf(userId, id);
      if (role === 'teacher') throw ValidationError('Öğretmen sınıftan ayrılamaz. Sınıfı kapatmak için sınıfı sil.');
      await classes.removeStudent(id, userId);
    },

    // Sinif, dersleri, odevleri ve teslimleriyle birlikte silinir (istemci once onay ister)
    async remove(userId, id) {
      await requireTeacher(userId, id);
      await classes.remove(id);
    },
  };
};
