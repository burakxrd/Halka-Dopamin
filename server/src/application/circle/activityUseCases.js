import { Activity, ACTIVITY_MAX_ACTIVE } from '../../domain/Activity.js';
import { ValidationError } from '../../domain/errors.js';
import { todayIn, weekStart } from '../../domain/dates.js';

const firstName = (name) => String(name).trim().split(/\s+/)[0];

// Grubun ortak calisma alani: ortak aktiviteler, uyelerin kendi gorevleri ve raporlari.
// Her islem once "bu kisi bu grupta mi, aktivite bu grubun mu" diye bakar.
export const makeActivityUseCases = ({ circles, activities, timezone }) => {
  const today = () => todayIn(timezone);

  const requireMembership = async (userId) => {
    const m = await circles.membershipOf(userId);
    if (!m) throw ValidationError('Henüz bir arkadaş grubunda değilsin.');
    return m;
  };

  // Aktivite yalnizca kendi grubundan gorulur; baska grubun aktivitesi "yok" sayilir
  const load = async (userId, id) => {
    const m = await requireMembership(userId);
    const a = await activities.get(id);
    if (!a || a.circleId !== m.circleId) throw ValidationError('Aktivite bulunamadı.');
    return { m, a };
  };

  // Acan kisi yonetir; o gruptan ayrildiysa gruptaki herkes yonetebilir
  const canManage = (a, userId, members) => a.createdBy === userId || !members.some((p) => p.userId === a.createdBy);
  const requireManager = async (userId, id) => {
    const { m, a } = await load(userId, id);
    if (!canManage(a, userId, await circles.members(m.circleId))) throw ValidationError('Bunu yalnızca aktiviteyi açan kişi yapabilir.');
    return a;
  };
  const requireActive = (a) => {
    if (a.status !== 'active') throw ValidationError('Bu aktivite bitti. Önce yeniden aç.');
  };

  const summarize = (a, stats, members, userId) => {
    const mine = stats.find((s) => s.userId === userId);
    return {
      id: a.id,
      title: a.title,
      kind: a.kind,
      target: a.target,
      unit: a.unit,
      endsOn: a.endsOn,
      status: a.status,
      canManage: canManage(a, userId, members),
      progress: Activity.progress(a, stats, members.length),
      reportedToday: Boolean(mine?.today),
      people: members
        .map((p) => {
          const s = stats.find((x) => x.userId === p.userId);
          return { id: p.userId, name: firstName(p.name), me: p.userId === userId, total: s?.total ?? 0, count: s?.count ?? 0, week: s?.week ?? 0 };
        })
        .filter((p) => p.count > 0 || p.me),
    };
  };

  const statsFor = async (ids) => {
    const t = today();
    return ids.length ? activities.stats(ids, weekStart(t), t) : [];
  };

  return {
    // Ortak alan: once acik aktiviteler, sonra bitenler
    async list(userId) {
      const m = await requireMembership(userId);
      const [list, members] = await Promise.all([activities.list(m.circleId), circles.members(m.circleId)]);
      const stats = await statsFor(list.map((a) => a.id));
      return {
        activities: list.map((a) =>
          summarize(
            a,
            stats.filter((s) => s.activityId === a.id),
            members,
            userId,
          ),
        ),
        maxActive: ACTIVITY_MAX_ACTIVE,
      };
    },

    async create(userId, input) {
      const m = await requireMembership(userId);
      const data = Activity.validate(input, today());
      if ((await activities.countActive(m.circleId)) >= ACTIVITY_MAX_ACTIVE) {
        throw ValidationError(`Grupta en fazla ${ACTIVITY_MAX_ACTIVE} açık aktivite olabilir. Yenisi için birini bitir.`);
      }
      return { id: await activities.create(m.circleId, userId, data) };
    },

    // Aktivite sayfasi: ozet, herkesin gorevi, rapor akisi
    async get(userId, id) {
      const { m, a } = await load(userId, id);
      const [members, stats, tasks, reports] = await Promise.all([
        circles.members(m.circleId),
        statsFor([a.id]),
        activities.tasks(a.id),
        activities.reports(a.id, userId),
      ]);
      const names = new Map(members.map((p) => [p.userId, firstName(p.name)]));
      return {
        ...summarize(a, stats, members, userId),
        tasks: members.map((p) => {
          const t = tasks.find((x) => x.userId === p.userId);
          const s = stats.find((x) => x.userId === p.userId);
          return { id: p.userId, name: names.get(p.userId), me: p.userId === userId, task: t?.task ?? null, amount: t?.amount ?? null, done: t?.done ?? false, total: s?.total ?? 0, count: s?.count ?? 0 };
        }),
        reports: reports.map((r) => ({
          id: r.id,
          name: names.get(r.userId) ?? firstName(r.name),
          me: r.userId === userId,
          day: r.day,
          amount: r.amount,
          note: r.note,
          likes: r.likes,
          likedByMe: r.likedByMe,
          createdAt: r.createdAt,
        })),
      };
    },

    // Baslik, bitis tarihi ya da durum (bitir / yeniden ac)
    async update(userId, id, { title, endsOn, status } = {}) {
      const a = await requireManager(userId, id);
      const patch = {};
      if (title !== undefined || endsOn !== undefined) {
        // Eski bitis tarihi gecmiste kalmis olabilir; yalnizca yeni verilen tarih denetlenir
        const v = Activity.validate({ ...a, title: title ?? a.title, endsOn: endsOn === undefined ? null : endsOn }, today());
        patch.title = v.title;
        if (endsOn !== undefined) patch.endsOn = v.endsOn;
      }
      if (status !== undefined) {
        if (!['active', 'done'].includes(status)) throw ValidationError('Geçersiz durum.');
        if (status === 'active' && a.status !== 'active' && (await activities.countActive(a.circleId)) >= ACTIVITY_MAX_ACTIVE) {
          throw ValidationError(`Grupta en fazla ${ACTIVITY_MAX_ACTIVE} açık aktivite olabilir.`);
        }
        patch.status = status;
      }
      await activities.update(a.id, patch);
    },

    async remove(userId, id) {
      const a = await requireManager(userId, id);
      await activities.remove(a.id);
    },

    // Uyenin kendi gorevi: yalnizca kendisininkini yazar
    async setTask(userId, id, input) {
      const { a } = await load(userId, id);
      requireActive(a);
      await activities.setTask(a.id, userId, Activity.validateTask(a.kind, input));
    },

    async report(userId, id, input) {
      const { a } = await load(userId, id);
      requireActive(a);
      const r = Activity.validateReport(a.kind, input);
      const t = today();
      if (a.kind === 'daily' && (await activities.hasReportOn(a.id, userId, t))) throw ValidationError('Bugün zaten raporladın.');
      return { id: await activities.addReport(a.id, userId, { ...r, day: t }) };
    },

    // Yalnizca kendi raporunu silebilir
    async removeReport(userId, id, reportId) {
      const { a } = await load(userId, id);
      const r = await activities.getReport(reportId);
      if (!r || r.activityId !== a.id || r.userId !== userId) throw ValidationError('Rapor bulunamadı.');
      await activities.removeReport(r.id);
    },

    async like(userId, id, reportId, { on = true } = {}) {
      const { a } = await load(userId, id);
      const r = await activities.getReport(reportId);
      if (!r || r.activityId !== a.id) throw ValidationError('Rapor bulunamadı.');
      if (r.userId === userId) throw ValidationError('Kendi raporunu beğenemezsin.');
      await activities.setLike(r.id, userId, Boolean(on));
    },
  };
};
