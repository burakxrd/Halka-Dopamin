import { Activity, ACTIVITY_MAX_ACTIVE, TODO_MAX_OPEN } from '../../domain/Activity.js';
import { ConflictError, NotFoundError, TooManyRequestsError, ValidationError } from '../../domain/errors.js';
import { PREF_DEFAULTS, Prefs } from '../../domain/Prefs.js';
import { todayIn } from '../../domain/dates.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];

// Grubun ortak projeleri: proje, uyelerin rolleri, yapilacaklar ve paylasimlar.
// Her islem once "bu kisi bu grupta mi, proje bu grubun mu" diye bakar.
export const makeActivityUseCases = ({ circles, activities, prefs, push, timezone }) => {
  const today = () => todayIn(timezone);

  const requireMembership = async (userId) => {
    const m = await circles.membershipOf(userId);
    if (!m) throw ValidationError('Henüz bir arkadaş grubunda değilsin.');
    return m;
  };

  // Proje yalnizca kendi grubundan gorulur; baska grubun projesi "yok" sayilir
  const load = async (userId, id) => {
    const m = await requireMembership(userId);
    const a = await activities.get(id);
    if (!a || a.circleId !== m.circleId) throw ValidationError('Proje bulunamadı.');
    return { m, a };
  };

  // Acan kisi yonetir (bitirir, siler); o gruptan ayrildiysa gruptaki herkes yonetebilir
  const canManage = (a, userId, members) => a.createdBy === userId || !members.some((p) => p.userId === a.createdBy);
  const requireManager = async (userId, id) => {
    const { m, a } = await load(userId, id);
    if (!canManage(a, userId, await circles.members(m.circleId))) throw ValidationError('Bunu yalnızca projeyi açan kişi yapabilir.');
    return a;
  };
  const requireActive = (a) => {
    if (a.status !== 'active') throw ValidationError('Bu proje bitti. Önce yeniden aç.');
  };
  const limitError = () => TooManyRequestsError(`Grupta aynı anda en fazla ${ACTIVITY_MAX_ACTIVE} proje açık olabilir. Yenisi için birini bitir.`);

  // Paylasimi grubun diger uyelerinin telefonuna bildir. Beklenmez: gonderim hatasi paylasimi bozmaz.
  // Uyeler sirayla gezilir (en fazla 5 kisi): arka plan isi veritabani havuzunu doldurmasin.
  const notifyReport = async (a, userId, note) => {
    if (!push) return;
    const members = await circles.members(a.circleId);
    const author = firstName(members.find((p) => p.userId === userId)?.name ?? 'Bir arkadaşın');
    for (const { userId: to } of members) {
      if (to === userId) continue;
      try {
        const p = prefs ? Prefs.withDefaults(await prefs.get(to)) : PREF_DEFAULTS;
        if (!p.notifCircle) continue;
        await push.send(to, {
          title: `${author} projeye ekleme yaptı`,
          body: `${a.title}: ${note}`,
          url: `/arkadaslar/aktivite/${a.id}`,
          tag: `project-${a.id}`, // ayni projenin yeni bildirimi eskisinin yerine gecer
        });
      } catch (err) {
        console.error('Proje bildirimi:', err.message); // biri gitmezse digerlerine devam
      }
    }
  };

  // Rol ya da is verilen kisiye bildirim; kendine verene gitmez. Beklenmez, hatasi islemi bozmaz.
  const notifyAssigned = async (a, from, to, members, { what, text, tag }) => {
    if (!push || from === to) return;
    const p = prefs ? Prefs.withDefaults(await prefs.get(to)) : PREF_DEFAULTS;
    if (!p.notifCircle) return;
    const author = firstName(members.find((x) => x.userId === from)?.name ?? 'Bir arkadaşın');
    await push.send(to, { title: `${author} sana bir ${what} verdi`, body: `${a.title}: ${text}`, url: `/arkadaslar/aktivite/${a.id}`, tag });
  };
  const logPushError = (err) => console.error('Proje bildirimi:', err.message);

  const summarize = (a, { stats, todos }, members, userId) => ({
    id: a.id,
    title: a.title,
    description: a.description,
    endsOn: a.endsOn,
    status: a.status,
    canManage: canManage(a, userId, members),
    progress: Activity.progress(todos, stats.reduce((s, x) => s + x.count, 0)),
  });

  return {
    // Ortak projeler: once acik olanlar, sonra bitenler
    async list(userId) {
      const m = await requireMembership(userId);
      const [list, members] = await Promise.all([activities.list(m.circleId), circles.members(m.circleId)]);
      const ids = list.map((a) => a.id);
      const [stats, todos] = ids.length ? await Promise.all([activities.stats(ids), activities.todoCounts(ids)]) : [[], []];
      return {
        activities: list.map((a) =>
          summarize(a, { stats: stats.filter((s) => s.activityId === a.id), todos: todos.find((t) => t.activityId === a.id) }, members, userId),
        ),
        maxActive: ACTIVITY_MAX_ACTIVE,
      };
    },

    async create(userId, input) {
      const m = await requireMembership(userId);
      const data = Activity.validate(input, today());
      const id = await activities.create(m.circleId, userId, data, ACTIVITY_MAX_ACTIVE); // sayim kilit altinda
      if (!id) throw limitError();
      return { id };
    },

    // Proje sayfasi: tanim, roller, yapilacaklar, paylasimlar
    async get(userId, id) {
      const { m, a } = await load(userId, id);
      const [members, stats, roles, reports, todos, counts] = await Promise.all([
        circles.members(m.circleId),
        activities.stats([a.id]),
        activities.roles(a.id),
        activities.reports(a.id),
        activities.todos(a.id),
        activities.todoCounts([a.id]),
      ]);
      const names = new Map(members.map((p) => [p.userId, firstName(p.name)]));
      const manages = canManage(a, userId, members);
      return {
        ...summarize(a, { stats, todos: counts[0] }, members, userId),
        // Uyeler ve rolleri. Alanin adi eski: guncelleme aninda acik kalan sayfalar bozulmasin
        tasks: members.map((p) => {
          const s = stats.find((x) => x.userId === p.userId);
          return {
            id: p.userId,
            name: names.get(p.userId),
            avatarKey: p.avatarKey ?? null, // fotografin ozeti; kendisi /circle/avatars ucundan iner
            me: p.userId === userId,
            role: roles.find((x) => x.userId === p.userId)?.role ?? null,
            count: s?.count ?? 0,
          };
        }),
        // Yapilacaklar: ekleyen gruptan ayrildiysa adi gelmez
        todos: todos.map((t) => ({
          id: t.id,
          text: t.text,
          name: names.get(t.userId) ?? null,
          me: t.userId === userId,
          canRemove: manages || t.userId === userId,
          // Isi ustlenen; gruptan ayrildiysa is bosta sayilir
          assignee: names.has(t.assigneeId) ? { id: t.assigneeId, name: names.get(t.assigneeId), me: t.assigneeId === userId } : null,
        })),
        reports: reports.map((r) => ({
          id: r.id,
          userId: r.userId,
          name: names.get(r.userId) ?? firstName(r.name),
          me: r.userId === userId,
          day: r.day,
          note: r.note,
          hasPhoto: Boolean(r.hasPhoto ?? r.photo), // fotograf ayri yuklenir (sayfa hizli acilsin)
          createdAt: r.createdAt,
          editedAt: r.editedAt ? new Date(r.editedAt).toISOString() : null, // istemci fotografi buna gore yeniler
        })),
      };
    },

    // Konu, tanim ve bitis tarihini gruptaki herkes duzenler; durumu (bitir / yeniden ac) yalnizca yoneten degistirir
    async update(userId, id, { title, description, endsOn, status } = {}) {
      const a = status === undefined ? (await load(userId, id)).a : await requireManager(userId, id);
      const patch = {};
      if (title !== undefined || description !== undefined || endsOn !== undefined) {
        // Eski bitis tarihi gecmiste kalmis olabilir; yalnizca yeni verilen tarih denetlenir.
        // Eski projelerde tanim bos olabilir; bos kalabilir ama yazildiysa birkac cumle olmali.
        const v = Activity.validate(
          { title: title ?? a.title, description: description ?? a.description, endsOn: endsOn === undefined ? null : endsOn },
          today(),
          { requireDescription: Boolean(a.description) },
        );
        patch.title = v.title;
        patch.description = v.description;
        if (endsOn !== undefined) patch.endsOn = v.endsOn;
      }
      if (status !== undefined) {
        if (!['active', 'done'].includes(status)) throw ValidationError('Geçersiz durum.');
        patch.status = status;
      }
      if (!(await activities.update(a.id, patch, { maxActive: ACTIVITY_MAX_ACTIVE }))) throw limitError();
    },

    async remove(userId, id) {
      const a = await requireManager(userId, id);
      await activities.remove(a.id);
    },

    // Rol: gruptaki herkes kendine ya da baskasina verir; bos rol kaldirir
    async setRole(userId, id, to, input) {
      const { m, a } = await load(userId, id);
      requireActive(a);
      const role = Activity.validateRole(input);
      const members = await circles.members(m.circleId);
      if (!members.some((p) => p.userId === to)) throw ValidationError('Bu kişi arkadaş grubunda değil.');
      const changed = await activities.setRole(a.id, to, role);
      if (changed && role) notifyAssigned(a, userId, to, members, { what: 'rol', text: role, tag: `role-${a.id}` }).catch(logPushError);
    },

    // Yapilacagi birine verir (to: kendisi = ustlenme, null = bosa cikarma). Gruptaki herkes yapabilir.
    // from: istemcinin gordugu sahip. Bu arada degistiyse islem yapilmaz, baskasinin ustlendigi is sessizce alinmaz.
    async assignTodo(userId, id, todoId, { from = null, to } = {}) {
      const { m, a } = await load(userId, id);
      requireActive(a);
      if (to !== null && typeof to !== 'string') throw ValidationError('İşin kime verileceğini seç.');
      const members = await circles.members(m.circleId);
      const isMember = (x) => members.some((p) => p.userId === x);
      if (to !== null && !isMember(to)) throw ValidationError('Bu kişi arkadaş grubunda değil.');
      const t = await activities.getTodo(todoId);
      if (!t || t.activityId !== a.id) throw NotFoundError('Bu madde listede yok.');
      const seen = isMember(t.assigneeId) ? t.assigneeId : null; // ayrilanin isi bosta gorunur
      if (seen !== from || (to !== seen && !(await activities.assignTodo(t.id, t.assigneeId, to)))) {
        throw ConflictError('Bu işin sahibi az önce değişti. Listeye yeniden bak.');
      }
      if (to !== null && to !== seen) notifyAssigned(a, userId, to, members, { what: 'iş', text: t.text, tag: `todo-${t.id}` }).catch(logPushError);
    },

    // Yapilacaklar listesine fikir ekler: gruptaki herkes ekleyebilir
    async addTodo(userId, id, input) {
      const { a } = await load(userId, id);
      requireActive(a);
      const tid = await activities.addTodo(a.id, userId, Activity.validateTodo(input), TODO_MAX_OPEN); // sayim kilit altinda
      if (!tid) throw TooManyRequestsError(`Yapılacaklar listesinde en fazla ${TODO_MAX_OPEN} madde olabilir. Önce birini yap ya da sil.`);
      return { id: tid };
    },

    // Maddeyi ekleyen ya da projeyi yoneten siler
    async removeTodo(userId, id, todoId) {
      const { m, a } = await load(userId, id);
      const t = await activities.getTodo(todoId);
      if (!t || t.activityId !== a.id) throw NotFoundError('Bu madde listede yok.');
      if (t.userId !== userId && !canManage(a, userId, await circles.members(m.circleId))) {
        throw ValidationError('Bunu yalnızca ekleyen ya da projeyi açan kişi silebilir.');
      }
      await activities.removeTodo(t.id);
    },

    // Yaptigini paylasir. todoId verilirse o madde ayni islemde yapilacaklardan cikar (yapilanlara gecer).
    async report(userId, id, input) {
      const { a } = await load(userId, id);
      requireActive(a);
      const data = Activity.validateReport(input);
      const todoId = input.todoId ?? null;
      if (todoId !== null && typeof todoId !== 'string') throw ValidationError('Geçersiz değer.');
      const rid = await activities.addReport(a.id, userId, { ...data, day: today(), todoId });
      if (!rid) throw NotFoundError('Bu madde artık listede yok. Başka biri yapmış ya da silmiş olabilir.');
      notifyReport(a, userId, data.note).catch((err) => console.error('Proje bildirimi:', err.message));
      return { id: rid };
    },

    // Paylasimin fotografi: yalnizca grup uyeleri gorur
    async photo(userId, id, reportId) {
      const { a } = await load(userId, id);
      const r = await activities.getReport(reportId);
      if (!r || r.activityId !== a.id) throw ValidationError('Paylaşım bulunamadı.');
      const photo = await activities.reportPhoto(r.id);
      if (!photo) throw ValidationError('Bu paylaşımda fotoğraf yok.');
      return { photo };
    },

    // Yalnizca kendi paylasimini duzenler; kimseye bildirim gitmez. photo verilmezse fotograf kalir, null ise kalkar.
    async editReport(userId, id, reportId, { note, photo } = {}) {
      const { a } = await load(userId, id);
      const data = Activity.validateReport({ note, photo });
      const r = await activities.getReport(reportId);
      if (!r || r.activityId !== a.id || r.userId !== userId) throw NotFoundError('Paylaşım bulunamadı.');
      await activities.updateReport(r.id, photo === undefined ? { note: data.note } : data);
    },

    // Yalnizca kendi paylasimini silebilir
    async removeReport(userId, id, reportId) {
      const { a } = await load(userId, id);
      const r = await activities.getReport(reportId);
      if (!r || r.activityId !== a.id || r.userId !== userId) throw ValidationError('Paylaşım bulunamadı.');
      await activities.removeReport(r.id);
    },
  };
};
