import { Activity, ACTIVITY_MAX_ACTIVE, MY_TODOS_MAX, TODO_MAX_OPEN } from '../../domain/Activity.js';
import { Classroom, CLASS_MAX_ACTIVE } from '../../domain/Classroom.js';
import { makeBlocks } from './blocks.js';
import { CLASS_LOCKED } from './classUseCases.js';
import { ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError, ValidationError } from '../../domain/errors.js';
import { PREF_DEFAULTS, Prefs } from '../../domain/Prefs.js';
import { diffDays, endOfDay, periodStart, todayIn } from '../../domain/dates.js';
import { ReportFile } from '../../domain/ReportFile.js';

const PERIODS = ['week', 'month', 'year'];

const firstName = (name) => String(name).trim().split(/\s+/)[0];

// Grubun ortak projeleri: proje, uyelerin rolleri, yapilacaklar ve paylasimlar.
// Ayni yapi gruplarda da calisir (sinif, ekip, kurs, topluluk): yapilacak = gorev/odev, paylasim = teslim.
// Her islem once "bu kisi bu grupta/sinifta mi, proje oranin mi" diye bakar.
// Dosyalar: reportFiles (kayit) ve storage (Supabase Storage). storage kapaliysa dosya eklenemez, var olanlar listelenir.
export const makeActivityUseCases = ({ circles, classes = null, activities, prefs, push, timezone, reportFiles = null, storage = null, safety = null }) => {
  const blocks = makeBlocks(safety);
  const today = () => todayIn(timezone);

  // circleId verilmezse (eski istemciler) kisinin en eski grubu
  const requireMembership = async (userId, circleId = null) => {
    const m = await circles.membershipOf(userId, circleId);
    if (!m) throw circleId == null ? ValidationError('Henüz bir arkadaş grubunda değilsin.') : NotFoundError('Grup bulunamadı.');
    return m;
  };

  // Baglam (s): { circleId, isClass, role }. role: 'member' (arkadas grubu), 'teacher' ya da 'student'
  const scopeFor = async (userId, classId, circleId) => {
    if (classId == null) {
      const m = await requireMembership(userId, circleId ?? null);
      return { circleId: m.circleId, isClass: false, role: 'member' };
    }
    const role = classes && typeof classId === 'string' ? await classes.roleIn(classId, userId) : null;
    if (!role) throw NotFoundError('Grup bulunamadı.');
    return { circleId: classId, isClass: true, role };
  };

  // Proje yalnizca kendi grubundan ya da sinifindan gorulur; baskasinin projesi "yok" sayilir
  const load = async (userId, id) => {
    const a = await activities.get(id);
    if (a) {
      const m = await circles.membershipOf(userId, a.circleId);
      if (m && m.circleId === a.circleId) return { s: { circleId: a.circleId, isClass: false, role: 'member' }, a };
      const role = classes ? await classes.roleIn(a.circleId, userId) : null;
      if (role) return { s: { circleId: a.circleId, isClass: true, role }, a };
    }
    throw NotFoundError('Proje bulunamadı.');
  };

  // Paylasimi gorebilir mi: grup uyeleri gorur. Gizli grupta uye yalnizca kendininkini ve yoneticilerinkini.
  // Fotograf ve dosyalar ayni kurala baglidir.
  const visibleReport = async (userId, id, reportId) => {
    const { s, a } = await load(userId, id);
    const r = await activities.getReport(reportId);
    if (!r || r.activityId !== a.id || (await blocks.of(userId)).mine.has(r.userId)) throw NotFoundError('Paylaşım bulunamadı.');
    if (
      isStudent(s) &&
      r.userId !== userId &&
      !(await classes.get(s.circleId))?.shareReports &&
      (await classes.roleIn(s.circleId, r.userId)) !== 'teacher'
    ) {
      throw NotFoundError('Paylaşım bulunamadı.');
    }
    return { s, a, r };
  };

  // Kisinin kendi paylasimi (duzenleme, dosya ekleme/silme)
  const ownReport = async (userId, id, reportId) => {
    const { s, a } = await load(userId, id);
    const r = await activities.getReport(reportId);
    if (!r || r.activityId !== a.id || r.userId !== userId) throw NotFoundError('Paylaşım bulunamadı.');
    return { s, a, r };
  };

  // Paylasimlarin istemciye giden hali (get ve findReports ayni bicimi dondurur). createdAt: saat ve tarih damgasi.
  const reportViews = async (s, userId, reports, names) => {
    const files = reportFiles && reports.length ? await reportFiles.forReports(reports.map((r) => r.id)) : [];
    return reports.map((r) => ({
      id: r.id,
      userId: r.userId,
      name: names.get(r.userId) ?? firstName(r.name),
      me: r.userId === userId,
      day: r.day,
      quote: r.todoText ?? null, // yapilacaklardan bitirilen isin ya da alintilanan paylasimin metni
      topic: r.topic ?? null,
      // Yapilanlardan alintiysa sahibi; bitirilen iste bos
      quotedBy: r.quotedUserId ? { name: names.get(r.quotedUserId) ?? firstName(r.quotedName), me: r.quotedUserId === userId } : null,
      note: r.note,
      hasPhoto: Boolean(r.hasPhoto ?? r.photo), // fotograf ayri yuklenir (sayfa hizli acilsin)
      createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
      editedAt: r.editedAt ? new Date(r.editedAt).toISOString() : null, // istemci fotografi buna gore yeniler
      files: files.filter((f) => f.reportId === r.id).map((f) => ({ id: f.id, name: f.name, size: f.size, mime: f.mime })),
      ...(s.isClass && { todoId: r.todoId ?? null }),
    }));
  };

  const membersOf = (s) => (s.isClass ? classes.members(s.circleId) : circles.members(s.circleId));
  const isTeacher = (s) => s.isClass && s.role === 'teacher';
  const isStudent = (s) => s.isClass && s.role === 'student';
  // Sinifta dersi, odevleri ve rolleri yalnizca ogretmen yonetir
  const teacherOnly = (s) => {
    if (isStudent(s)) throw ForbiddenError('Bunu yalnızca grubun yöneticileri yapabilir.');
  };

  // Arkadas grubunda acan kisi yonetir (bitirir, siler); o gruptan ayrildiysa gruptaki herkes yonetebilir.
  // Sinifta ogretmen yonetir.
  const canManage = (s, a, userId, members) =>
    s.isClass ? s.role === 'teacher' : a.createdBy === userId || !members.some((p) => p.userId === a.createdBy);
  const requireManager = async (userId, id) => {
    const { s, a } = await load(userId, id);
    teacherOnly(s);
    if (!s.isClass && !canManage(s, a, userId, await circles.members(s.circleId))) {
      throw ValidationError('Bunu yalnızca projeyi açan kişi yapabilir.');
    }
    return { s, a };
  };
  // Paketi biten sinifta yeni bir sey yazilmaz (okuma ve silme serbest)
  const requireOpen = async (s) => {
    if (s.isClass && !(await classes.isOpen(s.circleId))) throw ForbiddenError(CLASS_LOCKED);
  };
  const lockedOf = async (s) => s.isClass && !(await classes.isOpen(s.circleId));
  const requireActive = (a) => {
    if (a.status !== 'active') throw ValidationError('Bu proje bitti. Önce yeniden aç.');
  };
  const maxActive = (s) => (s.isClass ? CLASS_MAX_ACTIVE : ACTIVITY_MAX_ACTIVE);
  const limitError = (s) =>
    TooManyRequestsError(
      s.isClass
        ? `Grupta aynı anda en fazla ${CLASS_MAX_ACTIVE} proje açık olabilir. Yenisi için birini bitir.`
        : `Grupta aynı anda en fazla ${ACTIVITY_MAX_ACTIVE} proje açık olabilir. Yenisi için birini bitir.`,
    );

  // Paylasimi bildirir. Beklenmez: gonderim hatasi paylasimi bozmaz.
  // Arkadas grubunda diger uyelere (en fazla 5 kisi), sinifta yalnizca ogrencinin paylasimi ogretmene gider:
  // 40 ogrenciye tek tek bildirim yollanmaz. Alicilar sirayla gezilir: arka plan isi veritabani havuzunu doldurmasin.
  const notifyReport = async (s, a, userId, note) => {
    if (!push || isTeacher(s)) return;
    const [members, { mine, theirs }] = await Promise.all([membersOf(s), blocks.of(userId)]);
    const author = firstName(members.find((p) => p.userId === userId)?.name ?? 'Bir arkadaşın');
    const to = members.filter((p) => p.userId !== userId && !mine.has(p.userId) && !theirs.has(p.userId) && (!s.isClass || p.role === 'teacher'));
    for (const { userId: uid } of to) {
      try {
        const p = prefs ? Prefs.withDefaults(await prefs.get(uid)) : PREF_DEFAULTS;
        if (!p[s.isClass ? 'notifSubmission' : 'notifProject']) continue;
        await push.send(uid, {
          title: s.isClass ? `${author} teslim yaptı` : `${author} projeye ekleme yaptı`,
          body: s.isClass && note ? `${a.title}: ${note}` : a.title, // arkadas grubunda kisa: not ve alinti yazilmaz; notsuz teslimde yalnizca baslik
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
    if (!push || from === to || (await blocks.between(from, to))) return;
    const p = prefs ? Prefs.withDefaults(await prefs.get(to)) : PREF_DEFAULTS;
    if (!p.notifAssigned) return;
    const author = firstName(members.find((x) => x.userId === from)?.name ?? 'Bir arkadaşın');
    await push.send(to, { title: `${author} sana bir ${what} verdi`, body: `${a.title}: ${text}`, url: `/arkadaslar/aktivite/${a.id}`, tag });
  };
  const logPushError = (err) => console.error('Proje bildirimi:', err.message);

  // Teslim etmeyenlere hatirlatma. Alicilar sirayla gezilir (havuz dolmasin); biri gitmezse digerlerine devam.
  const notifyReminder = async (a, t, people) => {
    if (!push) return;
    for (const { userId: uid } of people) {
      try {
        const p = prefs ? Prefs.withDefaults(await prefs.get(uid)) : PREF_DEFAULTS;
        if (!p.notifHomework) continue;
        await push.send(uid, {
          title: `Hatırlatma: ${t.text}`,
          body: t.dueOn ? `${a.title} · teslim günü ${t.dueOn.split('-').reverse().join('.')}` : `${a.title} · henüz teslim etmedin`,
          url: `/arkadaslar/aktivite/${a.id}`,
          tag: `remind-${t.id}`,
        });
      } catch (err) {
        logPushError(err);
      }
    }
  };

  const summarize = (s, a, stats, members, userId) => ({
    id: a.id,
    title: a.title,
    description: a.description,
    endsOn: a.endsOn,
    endsAt: a.endsOn ? endOfDay(a.endsOn, timezone).toISOString() : null, // sayac bu ana sayar
    status: a.status,
    canManage: canManage(s, a, userId, members),
    progress: Activity.progress(stats, today()),
  });

  // Kisinin butun arkadas gruplarinin projeleri (Bugun ekranindaki proje kutulari): grup basina sorgu yok
  const listAll = async (userId) => {
    const groups = await circles.groupsOf(userId);
    if (!groups.length) return { locked: false, activities: [], maxActive: ACTIVITY_MAX_ACTIVE }; // grubu olmayanin projesi yok, hata degil
    const byId = new Map(groups.map((g) => [g.id, g.members]));
    const list = await activities.list([...byId.keys()]);
    const stats = list.length ? await activities.stats(list.map((a) => a.id)) : [];
    const s = { isClass: false, role: 'member' };
    return {
      locked: false,
      activities: list.map((a) => summarize(s, a, stats.filter((x) => x.activityId === a.id), byId.get(a.circleId), userId)),
      maxActive: ACTIVITY_MAX_ACTIVE,
    };
  };

  return {
    // Ortak projeler (circleId ya da classId ile tek grup, ikisi de yoksa butun arkadas gruplari): once acik olanlar, sonra bitenler
    async list(userId, { classId = null, circleId = null } = {}) {
      if (classId == null && circleId == null) return listAll(userId);
      const s = await scopeFor(userId, classId, circleId);
      const [list, members] = await Promise.all([activities.list(s.circleId), membersOf(s)]);
      const ids = list.map((a) => a.id);
      const [stats, locked] = await Promise.all([ids.length ? activities.stats(ids) : [], lockedOf(s)]);
      return {
        locked,
        activities: list.map((a) => summarize(s, a, stats.filter((x) => x.activityId === a.id), members, userId)),
        maxActive: maxActive(s),
      };
    },

    // Gelisim ekranindaki "Grup gelisimi": secilen projede kim, hangi basliga kac paylasim yapti.
    // projectId verilmezse en son paylasim yapilan proje. Uyelerin birbirini gormedigi gizli gruplar uyeye gelmez.
    async contributions(userId, { period = 'week', projectId = null } = {}) {
      if (!PERIODS.includes(period)) throw ValidationError('Geçersiz dönem.');
      const t = today();
      const [friends, others] = await Promise.all([circles.groupsOf(userId), classes ? classes.listFor(userId) : []]);
      const groups = new Map([
        ...friends.map((g) => [g.id, { name: g.name ?? null, members: g.members }]),
        ...others.filter((g) => g.role === 'teacher' || g.shareReports).map((g) => [g.id, { name: g.name, isClass: true }]),
      ]);
      const list = groups.size ? await activities.list([...groups.keys()]) : [];
      if (projectId != null && !list.some((a) => a.id === projectId)) throw NotFoundError('Proje bulunamadı.');
      const projects = list.map((a) => ({ id: a.id, title: a.title, group: groups.get(a.circleId).name }));
      if (!list.length) return { today: t, projects, projectId: null, total: 0, topics: [], members: [] };

      let current = list.find((a) => a.id === projectId);
      if (!current) {
        const last = new Map();
        for (const s of await activities.stats(list.map((a) => a.id))) if (s.lastDay > (last.get(s.activityId) ?? '')) last.set(s.activityId, s.lastDay);
        current = list.reduce((best, a) => ((last.get(a.id) ?? '') > (last.get(best.id) ?? '') ? a : best));
      }
      const group = groups.get(current.circleId);
      const start = periodStart(period, t);
      const dayOf = (at) => (at ? todayIn(timezone, new Date(at)) : null);
      const [rows, people] = await Promise.all([
        activities.contributions(current.id, start, t),
        group.members ?? classes.members(current.circleId),
      ]);

      const person = (p, left) => ({ id: p.userId, name: firstName(p.name), avatarKey: p.avatarKey ?? null, me: p.userId === userId, left, joined: dayOf(p.joinedAt), leftOn: left ? dayOf(p.leftAt) : null, count: 0, done: 0, days: 0, topics: [] });
      const members = new Map(people.map((p) => [p.userId, person(p, false)]));
      const topics = new Map();
      for (const r of rows) {
        // Basliklar butun zamanlardaki sayiya gore siralanir: donem degisince grafikte renkleri degismesin
        if (r.topic) topics.set(r.topic, (topics.get(r.topic) ?? 0) + r.total);
        if (!r.count) continue;
        if (!members.has(r.userId)) members.set(r.userId, person(r, true)); // gruptan ayrilanin katkisi kaybolmaz
        const m = members.get(r.userId);
        m.count += r.count;
        m.done += r.done;
        m.days = r.days;
        m.topics.push({ name: r.topic ?? null, count: r.count });
      }
      const out = [...members.values()]
        .filter((m) => m.count || !group.isClass) // kalabalik grupta yalnizca katki verenler
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr'));
      const total = out.reduce((n, m) => n + m.count, 0);
      const daysFrom = (from) => diffDays(t, from) + 1; // bugun dahil
      const opened = dayOf(current.createdAt);
      const pct = (n, of) => (n ? Math.max(1, Math.round((n / of) * 100)) : 0); // katki varsa %0 yazmasin
      for (const m of out) {
        m.topics.sort((a, b) => b.count - a.count);
        // Paylasim yapabilecegi gunler: donemin basi, projenin acilisi ve gruba katilmasindan en geci.
        // Ayrilip yeniden katilanin eski paylasimlari daha cok gun tutarsa donemin tamami sayilir.
        const from = [start, opened, m.joined].filter(Boolean).sort().at(-1);
        m.possibleDays = daysFrom(from) >= m.days ? daysFrom(from) : daysFrom(start);
        m.activePct = pct(m.days, m.possibleDays);
        m.sharePct = pct(m.count, total);
      }
      return {
        today: t,
        projects,
        projectId: current.id,
        total,
        topics: [...topics].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).map(([name]) => name),
        members: out,
      };
    },

    // Bana verilen isler (Bugun'deki kutu): butun arkadas gruplarinin suren projelerinden
    async myTodos(userId) {
      return { today: today(), todos: await activities.todosOf(userId, MY_TODOS_MAX) };
    },

    // classId verilirse sinifa ders acar (yalnizca ogretmen)
    async create(userId, input = {}) {
      const s = await scopeFor(userId, input.classId ?? null, input.circleId ?? null);
      teacherOnly(s);
      await requireOpen(s);
      const data = Activity.validate(input, today());
      const id = await activities.create(s.circleId, userId, data, maxActive(s)); // sayim kilit altinda
      if (!id) throw limitError(s);
      return { id };
    },

    // Proje sayfasi: tanim, roller, yapilacaklar, paylasimlar.
    // Sinifta ogrenci yalnizca kendi ve ogretmenin paylasimlarini, odevlerde yalnizca kendi teslimini gorur.
    async get(userId, id) {
      const { s, a } = await load(userId, id);
      const [members, { mine: blocked }] = await Promise.all([membersOf(s), blocks.of(userId)]);
      const exclude = [...blocked]; // engelledigim kisilerin paylasimlari bana gelmez
      const teacherIds = members.filter((p) => p.role === 'teacher').map((p) => p.userId);
      const group = s.isClass ? await classes.get(s.circleId) : null;
      // Gizli grupta (shareReports kapali) uye yalnizca kendi ve yoneticilerin paylasimlarini gorur
      const student = isStudent(s);
      const hidden = student && !group?.shareReports;
      const [stats, roles, reports, todos, subs, topics] = await Promise.all([

        activities.stats([a.id]),
        activities.roles(a.id),
        // Sinifta 40 kisinin teslimi 50'lik pencereye sigmaz; ogretmen daha fazlasini gorur
        activities.reports(a.id, { exclude, ...(hidden ? { users: [userId, ...teacherIds] } : s.isClass ? { limit: 200 } : {}) }),
        activities.todos(a.id),
        s.isClass ? activities.submissions(a.id) : [],
        s.isClass ? [] : activities.topics(a.id), // suzgec ve baslik secimi icin (sinifta baslik yok)
      ]);
      const reminded = isTeacher(s) ? await activities.remindedOn(a.id, today()) : [];
      // Teslim gunu gectikten sonra yapilan teslim gec sayilir (gun, sunucunun "bugun"uyle yazilir)
      const late = (t, x) => Boolean(t.dueOn && x.day && x.day > t.dueOn);
      const names = new Map(members.map((p) => [p.userId, firstName(p.name)]));
      const manages = canManage(s, a, userId, members);
      const visible = hidden ? members.filter((p) => p.role === 'teacher' || p.userId === userId) : members;
      return {
        ...summarize(s, a, stats, members, userId),
        topics,
        isClass: s.isClass,
        filesEnabled: Boolean(storage?.enabled), // dosya eklenebilir mi (depolama ayarli mi)
        ...(!s.isClass && { circleId: a.circleId }),
        ...(s.isClass && {
          locked: !group?.open,
          classId: a.circleId,
          type: group?.type ?? 'class',
          shareReports: Boolean(group?.shareReports),
          role: s.role,
          owner: group?.ownerId === userId, // paketi yenileyebilecek kisi
          students: members.filter((p) => !p.owner).length,
        }),
        // Uyeler ve rolleri. Alanin adi eski: guncelleme aninda acik kalan sayfalar bozulmasin
        tasks: visible.map((p) => {
          const x = stats.find((st) => st.userId === p.userId);
          return {
            id: p.userId,
            name: names.get(p.userId),
            avatarKey: p.avatarKey ?? null, // fotografin ozeti; kendisi /circle/avatars ucundan iner
            me: p.userId === userId,
            role: roles.find((r) => r.userId === p.userId)?.role ?? null,
            count: x?.count ?? 0,
            ...(s.isClass && { classRole: p.role }),
          };
        }),
        // Yapilacaklar: ekleyen gruptan ayrildiysa adi gelmez
        todos: todos.map((t) => ({
          id: t.id,
          text: t.text,
          topic: t.topic ?? null,
          name: names.get(t.userId) ?? null,
          me: t.userId === userId,
          canRemove: s.isClass ? manages : true, // arkadas grubunda herkes siler
          canEdit: s.isClass ? manages : manages || t.userId === userId,
          // Isi ustlenen; gruptan ayrildiysa is bosta sayilir. Sinifta odev herkese verilir, ustlenen olmaz.
          assignee: !s.isClass && names.has(t.assigneeId) ? { id: t.assigneeId, name: names.get(t.assigneeId), me: t.assigneeId === userId } : null,
          ...(s.isClass && { dueOn: t.dueOn ?? null }),
          ...(student && {
            submitted: subs.some((x) => x.todoId === t.id && x.userId === userId),
            late: subs.some((x) => x.todoId === t.id && x.userId === userId && late(t, x)),
          }),
          ...(isTeacher(s) && {
            submittedBy: subs.filter((x) => x.todoId === t.id).map((x) => x.userId),
            lateBy: subs.filter((x) => x.todoId === t.id && late(t, x)).map((x) => x.userId),
            remindedToday: reminded.includes(t.id), // bugun hatirlatildiysa dugme kapali
          }),
        })),
        reports: await reportViews(s, userId, reports, names),
      };
    },

    // Yapilanlarda arama: kisi, metin (not ya da bitirilen isin metni), gun araligi; 50'serlik sayfalar.
    // Gizli sinifta ogrenci yine yalnizca kendi ve ogretmenlerin paylasimlarini bulur.
    async findReports(userId, id, input = {}) {
      const f = Activity.validateReportFilter(input);
      const { s, a } = await load(userId, id);
      const [members, { mine: blocked }] = await Promise.all([membersOf(s), blocks.of(userId)]);
      const group = s.isClass ? await classes.get(s.circleId) : null;
      const hidden = isStudent(s) && !group?.shareReports;
      let users = hidden ? [userId, ...members.filter((p) => p.role === 'teacher').map((p) => p.userId)] : null;
      // Kisi grubun uyesi degilse (ya da gecersiz kimlikse) sorguya gitmeden bos doner
      if (f.user && !members.some((p) => p.userId === f.user)) return { reports: [], more: false };
      if (f.user) users = users ? users.filter((u) => u === f.user) : [f.user];
      if (users && !users.length) return { reports: [], more: false };
      const rows = await activities.reports(a.id, { users, exclude: [...blocked], q: f.q, topic: f.topic, from: f.from, to: f.to, before: f.before, limit: f.limit + 1 });
      const names = new Map(members.map((p) => [p.userId, firstName(p.name)]));
      return { reports: await reportViews(s, userId, rows.slice(0, f.limit), names), more: rows.length > f.limit };
    },

    // Arkadas grubunda konu, tanim ve bitis tarihini herkes duzenler; durumu (bitir / yeniden ac) yalnizca yoneten
    // degistirir. Sinifta hepsini ogretmen yapar.
    async update(userId, id, { title, description, endsOn, status } = {}) {
      const { s, a } = status === undefined ? await load(userId, id) : await requireManager(userId, id);
      teacherOnly(s);
      await requireOpen(s);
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
      if (!(await activities.update(a.id, patch, { maxActive: maxActive(s) }))) throw limitError(s);
    },

    async remove(userId, id) {
      const { a } = await requireManager(userId, id);
      await activities.remove(a.id);
    },

    // Rol: gruptaki herkes kendine ya da baskasina verir; bos rol kaldirir. Sinifta yalnizca ogretmen verir.
    async setRole(userId, id, to, input) {
      const { s, a } = await load(userId, id);
      teacherOnly(s);
      await requireOpen(s);
      requireActive(a);
      const role = Activity.validateRole(input);
      const members = await membersOf(s);
      if (!members.some((p) => p.userId === to)) throw ValidationError(s.isClass ? 'Bu kişi grupta değil.' : 'Bu kişi arkadaş grubunda değil.');
      const changed = await activities.setRole(a.id, to, role);
      if (changed && role) notifyAssigned(a, userId, to, members, { what: 'rol', text: role, tag: `role-${a.id}` }).catch(logPushError);
    },

    // Yapilacagi birine verir (to: kendisi = ustlenme, null = bosa cikarma). Gruptaki herkes yapabilir.
    // from: istemcinin gordugu sahip. Bu arada degistiyse islem yapilmaz, baskasinin ustlendigi is sessizce alinmaz.
    async assignTodo(userId, id, todoId, { from = null, to } = {}) {
      const { s, a } = await load(userId, id);
      if (s.isClass) throw ValidationError('Grupta görev bütün üyelere verilir.');
      requireActive(a);
      if (to !== null && typeof to !== 'string') throw ValidationError('İşin kime verileceğini seç.');
      const members = await circles.members(s.circleId);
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

    // Yapilacaklar listesine fikir ekler: gruptaki herkes ekleyebilir. Sinifta yalnizca ogretmen odev verir;
    // odevin istege bagli teslim gunu olur.
    async addTodo(userId, id, input = {}) {
      const { s, a } = await load(userId, id);
      teacherOnly(s);
      await requireOpen(s);
      requireActive(a);
      const text = Activity.validateTodo(input);
      const dueOn = s.isClass ? Classroom.validateDue(input.dueOn, today()) : null;
      const topic = s.isClass ? null : Activity.validateTopic(input);
      const tid = await activities.addTodo(a.id, userId, text, TODO_MAX_OPEN, dueOn, topic); // sayim kilit altinda
      if (!tid) throw TooManyRequestsError(`Yapılacaklar listesinde en fazla ${TODO_MAX_OPEN} madde olabilir. Önce birini yap ya da sil.`);
      return { id: tid };
    },

    // Arkadas grubunda maddeyi kim eklemis olursa olsun gruptaki herkes siler (sinifta ogretmen)
    async removeTodo(userId, id, todoId) {
      const { s, a } = await load(userId, id);
      teacherOnly(s);
      const t = await activities.getTodo(todoId);
      if (!t || t.activityId !== a.id) throw NotFoundError('Bu madde listede yok.');
      await activities.removeTodo(t.id);
    },

    // Maddenin metnini duzeltir: ekleyen ya da projeyi yoneten (sinifta ogretmen).
    // Yapilip listeden cikan madde artik yok sayilir (404).
    async editTodo(userId, id, todoId, input = {}) {
      const { s, a } = await load(userId, id);
      teacherOnly(s);
      await requireOpen(s);
      requireActive(a);
      const text = Activity.validateTodo(input);
      // Baslik gonderilmediyse oldugu gibi kalir (eski surumdeki istemci)
      const topic = s.isClass || input.topic === undefined ? undefined : Activity.validateTopic(input);
      const t = await activities.getTodo(todoId);
      if (!t || t.activityId !== a.id) throw NotFoundError('Bu madde listede yok.');
      if (!s.isClass && t.userId !== userId && !canManage(s, a, userId, await circles.members(s.circleId))) {
        throw ForbiddenError('Bunu yalnızca ekleyen ya da projeyi açan kişi düzenleyebilir.');
      }
      if (!(await activities.updateTodoText(t.id, text, topic))) throw NotFoundError('Bu madde listede yok.');
    },

    // Yaptigini paylasir. todoId verilirse o madde ayni islemde yapilacaklardan cikar, metni paylasimda alinti olarak kalir.
    // quoteId: yapilanlardan bir paylasimi alintilar (or. "Revize edildi"); metni kopyalanir, asil paylasim degismez. Yalnizca arkadas grubunda.
    // Sinifta todoId odev teslimidir: odev listede kalir, her ogrenci bir kez teslim eder (sonra duzenler).
    async report(userId, id, input = {}) {
      const { s, a } = await load(userId, id);
      await requireOpen(s);
      requireActive(a);
      const todoId = input.todoId ?? null;
      if (todoId !== null && typeof todoId !== 'string') throw ValidationError('Geçersiz değer.');
      const quoteId = input.quoteId ?? null;
      if (quoteId !== null && (typeof quoteId !== 'string' || todoId || s.isClass)) throw ValidationError('Geçersiz değer.');
      // Bitirilen is ya da teslim edilen odev paylasimin konusudur: not isteğe bağlı (UX-601)
      const data = Activity.validateReport(input, { quoted: Boolean(todoId) });
      // Istege bagli baslik. Verilmezse (eski istemciler) bitirilen isin ya da alintinin basligi gecer; bos ise basliksiz.
      const topic = s.isClass || input.topic === undefined ? undefined : Activity.validateTopic(input);
      let quoted = null;
      if (quoteId) {
        const q = await activities.getReport(quoteId);
        if (!q || q.activityId !== a.id) throw NotFoundError('Alıntıladığın paylaşım artık yok.');
        // Isin kendisi alintilanir: not "yapıldı" ya da "revize edildi" olabilir, tek basina bir sey anlatmaz.
        // Alintinin alintisinda da ilk is ve sahibi kalir. Serbest paylasimda notun kendisi.
        const text = q.todoText ?? q.note;
        if (!text) throw ValidationError('Bu paylaşımda alıntılanacak yazı yok.');
        quoted = { text, userId: q.quotedUserId ?? q.userId, topic: q.topic ?? null };
      }
      let saved;
      if (s.isClass && todoId) {
        if (isTeacher(s)) throw ForbiddenError('Görevi üyeler teslim eder; yöneticiler duyuru yazar.');
        const r = await activities.submit(a.id, userId, todoId, { ...data, day: today() });
        if (r.result === 'missing') throw NotFoundError('Bu görev artık listede yok.');
        if (r.result === 'duplicate') throw ConflictError('Bunu zaten teslim ettin. Teslimini düzenleyebilirsin.');
        saved = r;
      } else {
        saved = await activities.addReport(a.id, userId, { ...data, day: today(), todoId: s.isClass ? null : todoId, quoted, topic });
        if (!saved) throw NotFoundError('Bu madde artık listede yok. Başka biri yapmış ya da silmiş olabilir.');
      }
      notifyReport(s, a, userId, data.note).catch((err) => console.error('Proje bildirimi:', err.message));
      return { id: saved.id };
    },

    // Sikayet icin: gorebildigi paylasimin sahibi ve metni
    async postFor(userId, id, reportId) {
      const { a, r } = await visibleReport(userId, id, reportId);
      const text = [r.todoText, r.note].filter(Boolean).join('\n');
      return { id: r.id, userId: r.userId, circleId: a.circleId, text: text || null };
    },

    // Paylasimin fotografi: yalnizca grup uyeleri gorur. Gizli grupta uye yalnizca kendininkini ve yoneticilerinkini.
    async photo(userId, id, reportId) {
      const { r } = await visibleReport(userId, id, reportId);
      const photo = await activities.reportPhoto(r.id);
      if (!photo) throw ValidationError('Bu paylaşımda fotoğraf yok.');
      return { photo };
    },

    // Yalnizca kendi paylasimini duzenler; kimseye bildirim gitmez. photo verilmezse fotograf kalir, null ise kalkar.
    async editReport(userId, id, reportId, { note, photo } = {}) {
      const { s, a } = await load(userId, id);
      await requireOpen(s);
      const r = await activities.getReport(reportId);
      if (!r || r.activityId !== a.id || r.userId !== userId) throw NotFoundError('Paylaşım bulunamadı.');
      // Bitirilen is ve odev teslimi notsuz kalabilir; alintilayan paylasimin notu bos birakilamaz
      const data = Activity.validateReport({ note, photo }, { quoted: Boolean(r.todoText || r.todoId) && !r.quotedUserId });
      await activities.updateReport(r.id, photo === undefined ? { note: data.note } : data);
    },

    // Yonetici, gorevi henuz teslim etmeyen uyelere hatirlatma gonderir. Ayni gorev icin gunde bir kez
    // (veritabaninda birincil anahtar); herkes teslim ettiyse gonderilmez. Doner: kac kisiye gittigi.
    async remind(userId, id, todoId) {
      const { s, a } = await load(userId, id);
      if (!isTeacher(s)) throw ForbiddenError('Hatırlatmayı yalnızca grubun yöneticileri gönderebilir.');
      await requireOpen(s);
      requireActive(a);
      const t = typeof todoId === 'string' ? await activities.getTodo(todoId) : null;
      if (!t || t.activityId !== a.id) throw NotFoundError('Bu görev artık listede yok.');
      const [members, subs] = await Promise.all([membersOf(s), activities.submissions(a.id)]);
      const done = new Set(subs.filter((x) => x.todoId === t.id).map((x) => x.userId));
      const waiting = members.filter((p) => p.role === 'student' && !done.has(p.userId));
      if (!waiting.length) throw ValidationError('Herkes teslim etti; hatırlatacak kimse yok.');
      if (!(await activities.remindOnce(t.id, today(), userId))) {
        throw ConflictError('Bu görev için bugün zaten hatırlattın. Yarın yeniden gönderebilirsin.');
      }
      notifyReminder(a, t, waiting).catch(logPushError);
      return { count: waiting.length };
    },

    // Kendi paylasimina dosya ekler. bytes: Buffer (istek govdesi). Tur dosyanin iceriginden bulunur.
    // Once kayit (sinirlar kilit altinda), sonra depolamaya yukleme; yukleme olmazsa kayit geri alinir.
    async addFile(userId, id, reportId, { name, bytes } = {}) {
      if (!reportFiles || !storage?.enabled) throw ValidationError('Dosya yükleme şu an kapalı.');
      const { s, a, r } = await ownReport(userId, id, reportId);
      await requireOpen(s);
      requireActive(a); // bitmis projeye yeni dosya eklenmez (yeni paylasim gibi)
      const f = ReportFile.inspect(bytes, name);
      const saved = await reportFiles.add({ reportId: r.id, circleId: s.circleId, userId, name: f.name, mime: f.mime, size: f.size });
      if (saved.result === 'missing') throw NotFoundError('Paylaşım bulunamadı.');
      if (saved.result === 'tooMany') throw TooManyRequestsError('Bir paylaşıma en fazla 3 dosya eklenebilir.');
      if (saved.result === 'userQuota') throw TooManyRequestsError('Dosya alanın doldu (100 MB). Eski dosyalarından birkaçını sil.');
      if (saved.result === 'circleQuota') throw TooManyRequestsError('Grubun dosya alanı doldu (500 MB). Grup yöneticisine haber ver.');
      try {
        await storage.put(saved.path, bytes, f.mime);
      } catch (err) {
        await reportFiles.remove(saved.id); // yari kalan kayit kalmasin (yol silme kuyruguna duser)
        console.error('Dosya yukleme:', err.message);
        throw ValidationError('Dosya yüklenemedi. Biraz sonra tekrar dene.');
      }
      return { id: saved.id, name: f.name, size: f.size, mime: f.mime };
    },

    // Kendi paylasimindan dosya siler; dosya depolamadan birkac dakika icinde silinir
    async removeFile(userId, id, reportId, fileId) {
      const { s, r } = await ownReport(userId, id, reportId);
      await requireOpen(s);
      const f = reportFiles ? await reportFiles.get(fileId) : null;
      if (!f || f.reportId !== r.id) throw NotFoundError('Dosya bulunamadı.');
      await reportFiles.remove(f.id);
    },

    // Indirme baglantisi: paylasimi gorebilen herkes alir; baglanti 2 dakika gecerli, dosya indirilerek acilir
    async fileUrl(userId, id, reportId, fileId) {
      const { r } = await visibleReport(userId, id, reportId);
      const f = reportFiles ? await reportFiles.get(fileId) : null;
      if (!f || f.reportId !== r.id) throw NotFoundError('Dosya bulunamadı.');
      if (!storage?.enabled) throw ValidationError('Dosyalar şu an açılamıyor.');
      return { url: await storage.signedUrl(f.path, f.name, 120), name: f.name };
    },

    // Yalnizca kendi paylasimini silebilir
    // Sonradan baslik verme (bos: kaldirir): paylasimin sahibi ya da projeyi yoneten. Yalnizca arkadas grubunda.
    async setReportTopic(userId, id, reportId, input = {}) {
      const { s, a } = await load(userId, id);
      if (s.isClass) throw ForbiddenError('Başlık yalnızca arkadaş grubu projelerinde kullanılır.');
      const topic = Activity.validateTopic(input);
      const r = await activities.getReport(reportId);
      if (!r || r.activityId !== a.id) throw NotFoundError('Paylaşım bulunamadı.');
      if (r.userId !== userId && !canManage(s, a, userId, await circles.members(s.circleId))) {
        throw ForbiddenError('Bunu yalnızca paylaşan ya da projeyi açan kişi yapabilir.');
      }
      await activities.setReportTopic(r.id, topic);
    },

    // todo: 'restored' (is yapilacaklara dondu), 'full' (liste dolu, donemedi) ya da null
    async removeReport(userId, id, reportId) {
      const { a } = await load(userId, id);
      const r = await activities.getReport(reportId);
      if (!r || r.activityId !== a.id || r.userId !== userId) throw NotFoundError('Paylaşım bulunamadı.');
      return { todo: await activities.removeReport(r.id, a.id, TODO_MAX_OPEN) };
    },
  };
};
