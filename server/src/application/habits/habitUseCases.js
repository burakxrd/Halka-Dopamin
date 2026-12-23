import { CATEGORY_LIMIT, HABIT_LIMIT, HABIT_TOTAL_LIMIT, Habit, OFF_MAX_DAYS, REMINDER_WINDOW_DAYS, REMINDER_WINDOW_MAX, overallStreak, restDays, streakBack, successByHabit } from '../../domain/Habit.js';
import { Prefs } from '../../domain/Prefs.js';
import { ConflictError, NotFoundError, TooManyRequestsError, ValidationError } from '../../domain/errors.js';
import { addDays, daysInMonth, diffDays, isDay, monthStart, todayIn, weekday } from '../../domain/dates.js';

const EDITABLE_DAYS_BACK = 2; // "Unuttugun bir gunu 2 gun icinde duzeltebilirsin"
const LATE_DAYS_BACK = 7; // cevrimdisi isaretlenip sonradan gonderilen kayit bu kadar geriye yazilabilir
const WEEK_DAYS = 7; // "Bu hafta" penceresi ve halka dolunca gorunen gunler
const LATER_DAYS = 7; // Bugun cevabindaki sonraki gunler: telefon baglantisizken gun donerse listeyi buradan kurar
const DAY_MS = 86_400_000;
export const HISTORY_DAYS = 400; // seri hesaplari icin geriye bakilan en uzun sure
export const SHORT_DAYS = 62; // haftalik/aylik/aralikli vade icin yeterli; seriler cogu zaman bundan kisa
const DEFAULT_CATEGORIES = ['Sabah rutini', 'Sağlık', 'Zihin ve odak', 'Telefon kullanımı', 'Akşam'];
const MOODS = ['hard', 'flat', 'good', 'great']; // Zor / Durgun / Iyi / Harika
const MISS_REASONS = ['tired', 'forgot', 'plans', 'private']; // Yorgundum / Unuttum / Planim degisti / Soylemek istemiyorum

const UUID_RE = /^[0-9a-f-]{36}$/i;
const notFound = () => ValidationError('Alışkanlık bulunamadı.');

const publicHabit = (h) => {
  const { createdDay, ...rest } = h;
  return rest;
};

// notifyDone: bugunku aliskanlik tamamlaninca arkadaslara haber verir (habitNotifier); verilmezse bildirim yok
export const makeHabitUseCases = ({ habits, prefs, timezone, notifyDone = null }) => {
  const today = () => todayIn(timezone);

  const assertEditableDay = (day, t, back = EDITABLE_DAYS_BACK) => {
    if (!isDay(day) || day > t || diffDays(t, day) > back) {
      throw ValidationError('Yalnızca son 2 günü düzenleyebilirsin.');
    }
  };

  // Yeni kullaniciya varsayilan kategoriler bir kez eklenir (silerse geri gelmez)
  const categories = async (userId) => {
    const list = await habits.listCategories(userId);
    if (list.length) return list;
    const p = await prefs.get(userId);
    if (p.categoriesSeeded) return list;
    for (const name of DEFAULT_CATEGORIES) await habits.createCategory(userId, name);
    await prefs.merge(userId, { categoriesSeeded: true });
    return habits.listCategories(userId);
  };

  const validated = async (userId, input) => {
    const data = Habit.validate(input ?? {});
    if (data.categoryId && !(await habits.categoryExists(userId, data.categoryId))) throw ValidationError('Kategori bulunamadı.');
    return data;
  };

  // Seri hesaplari icin basari gecmisi. Once kisa pencere okunur; bir seri pencerenin basina
  // dayaniyorsa (genel seri 'starts' gunlerinden ya da aliskanlik serisi) uzun pencere okunur.
  // counted: genel seri icin sayilan gunler (basarili kaydi olan ya da kurtarilan gunler)
  // isRest: planli aliskanligin olmadigi gunler; genel seriyi bozmaz
  // list bir dizi ya da onun sozu olabilir: gecmis istekleri listeyi beklemeden yola cikar
  const successHistory = async (userId, t, pendingList, starts) => {
    const pendingArchived = habits.list(userId, { archived: true });
    for (const back of [SHORT_DAYS, HISTORY_DAYS]) {
      const from = addDays(t, -back);
      const [logs, notes, offList, list, archived] = await Promise.all([
        habits.successLogs(userId, from, t),
        habits.dayNotes(userId, from, t),
        habits.offDays(userId, from, addDays(t, OFF_MAX_DAYS)),
        pendingList,
        pendingArchived,
      ]);
      const success = successByHabit(logs);
      const counted = new Set(logs.map((l) => l.day));
      for (const n of notes) if (n.repaired) counted.add(n.day);
      const all = [...list, ...archived];
      const off = new Set(offList);
      const isRest = restDays(all, success, off);
      // Haftalik/aylik kota pencerenin basinda eksik sayilir: seri o ayda bitiyorsa da uzun pencereye bakilir
      const quota = all.some((h) => !['daily', 'days'].includes(h.frequency));
      const reaches =
        starts.some((s) => {
          const { stop } = streakBack(counted, counted.has(s) ? s : addDays(s, -1), isRest);
          return (quota ? monthStart(stop) : stop) < from;
        }) ||
        list.some((h) => Habit.streakReaches(h, success.get(h.id) ?? new Set(), from, t, off));
      if (!reaches || back === HISTORY_DAYS) return { success, counted, isRest, off };
    }
  };

  // Bir gunun yuzdesi: o gun vadesi gelen aliskanliklardan kaci yapildi
  const dayProgress = (list, success, day, off) => {
    const due = list.filter((h) => Habit.isDue(h, day, success.get(h.id) ?? new Set(), off));
    const done = due.filter((h) => success.get(h.id)?.has(day)).length;
    return { done, total: due.length };
  };

  // Ayni anda en fazla HABIT_LIMIT aktif aliskanlik. Sinirin ustundeki eski hesaplarda hicbir sey silinmez; yalnizca yenisi eklenemez.
  // Ayni isimde iki aktif aliskanlik olmaz (buyuk/kucuk harf ve bosluk farki sayilmaz). Arsivdekiler engel olmaz.
  const assertRoom = async (userId, names, { exceptId } = {}) => {
    const list = await habits.list(userId);
    const taken = new Set(list.filter((h) => h.id !== exceptId).map((h) => Habit.nameKey(h.name)));
    for (const name of names) {
      const key = Habit.nameKey(name);
      if (taken.has(key)) throw ConflictError(`"${String(name).trim()}" adında bir alışkanlığın zaten var.`);
      taken.add(key);
    }
    if (exceptId) return; // duzenleme sayiyi degistirmez
    const active = list.length;
    const adding = names.length;
    if (active + adding > HABIT_LIMIT) {
      const left = Math.max(0, HABIT_LIMIT - active);
      throw TooManyRequestsError(
        left
          ? `En fazla ${HABIT_LIMIT} alışkanlık takip edebilirsin. Şu an ${left} yerin var.`
          : `En fazla ${HABIT_LIMIT} alışkanlık takip edebilirsin. Yenisini eklemek için birini arşivle.`,
      );
    }
  };

  // Sinirlar veritabaninda kilit altinda tekrar sayilir (ayni anda gelen istekler asamaz);
  // yukaridaki assertRoom yalnizca anlasilir mesaj icin on kontrol.
  const LIMITS = { activeMax: HABIT_LIMIT, totalMax: HABIT_TOTAL_LIMIT, categoryMax: CATEGORY_LIMIT };
  const fullError = (kind) =>
    TooManyRequestsError(
      kind === 'active'
        ? `En fazla ${HABIT_LIMIT} alışkanlık takip edebilirsin. Yenisini eklemek için birini arşivle.`
        : kind === 'total'
          ? `En fazla ${HABIT_TOTAL_LIMIT} alışkanlık oluşturabilirsin (arşivdekiler dahil). Yer açmak için arşivden sil.`
          : `En fazla ${CATEGORY_LIMIT} kategori oluşturabilirsin.`,
    );
  const categoryName = (name) => {
    const value = String(name ?? '').trim();
    if (!value || value.length > 30) throw ValidationError('Kategori adı 1-30 karakter olmalı.');
    return value;
  };

  const api = {
    // ---- Bugun ----
    async today(userId, day) {
      const t = today();
      const d = day || t;
      assertEditableDay(d, t);
      const prev = addDays(d, -1);
      const pendingList = habits.list(userId);
      const [cats, list, dayLogs, p, notes, { success, counted, isRest, off }] = await Promise.all([
        categories(userId),
        pendingList,
        habits.logs(userId, d, d),
        prefs.get(userId),
        habits.dayNotes(userId, prev, d),
        successHistory(userId, t, pendingList, [t]),
      ]);
      const note = notes.find((n) => n.day === d);
      const promise = notes.find((n) => n.day === prev && n.intention);
      const logOf = new Map(dayLogs.map((l) => [l.habitId, l]));

      const items = list
        .filter((h) => Habit.isDue(h, d, success.get(h.id) ?? new Set()))
        .map((h) => {
          const s = success.get(h.id) ?? new Set();
          const log = logOf.get(h.id);
          return {
            ...publicHabit(h),
            log: log ? { value: log.value, status: log.status, updatedAt: log.updatedAt } : null,
            streak: Habit.streaks(h, s, t, off).current,
          };
        });

      // Atlanan gunlerin sonu: bugunden kesintisiz uzanan son gun
      let offUntil = null;
      for (let x = t; off.has(x); x = addDays(x, 1)) offUntil = x;
      const laterDays = {};
      if (d === t) {
        for (let i = 1; i <= LATER_DAYS; i++) {
          const x = addDays(t, i);
          laterDays[x] = list.filter((h) => Habit.isDue(h, x, success.get(h.id) ?? new Set())).map((h) => h.id);
        }
      }
      const shown = new Set(items.map((h) => h.id));

      return {
        day: d,
        today: t,
        categories: cats,
        habits: items,
        streak: overallStreak(counted, t, isRest),
        off: { day: off.has(d), until: offUntil }, // day: gosterilen gun atlandi mi
        // Yalnizca bugunde: sonraki gunlerin plani ve bugun gorunmeyen aliskanliklar
        later: d === t ? { days: laterDays, habits: list.filter((h) => !shown.has(h.id)).map((h) => ({ ...publicHabit(h), streak: null })) } : null,
        prefs: Prefs.withDefaults(p),
        // "Gunu degerlendir": gun icinde her kayitta degisir, gun bitince son hali kalir
        dayNote: note && (note.mood || note.intention) ? { mood: note.mood, intention: note.intention } : null,
        // Bir onceki gun "yarin yapmak istedigin" diye yazilan; bu gun isaretlenir
        promise: promise ? { text: promise.intention, done: promise.intentionDone } : null,
      };
    },

    // ageMs: baglantisizken isaretlenen kayit ne kadar once yapildi (telefonun saati yanlis olsa da dogru kalir).
    // Bu arada baska cihazdan yazilan daha yeni kayit ezilmez.
    async setLog(userId, habitId, { day, value, status, ageMs } = {}) {
      const t = today();
      const d = day || t;
      if (ageMs != null && !(Number.isFinite(ageMs) && ageMs >= 0)) throw ValidationError('Geçersiz kayıt zamanı.');
      assertEditableDay(d, t, ageMs == null ? EDITABLE_DAYS_BACK : LATE_DAYS_BACK);
      const at = ageMs == null ? null : new Date(Date.now() - Math.min(ageMs, (LATE_DAYS_BACK + 1) * DAY_MS));
      const habit = await habits.get(userId, habitId);
      if (!habit || habit.archivedAt) throw notFound();
      if (d < habit.createdDay) throw ValidationError('Bu alışkanlık o günden sonra eklendi.');
      const valid = Habit.validateLog({ value, status });
      const log = await habits.upsertLog(userId, habitId, d, { ...valid, value: Habit.capValue(habit, valid.value) }, at);
      if (d === t && Habit.isSuccess(log)) notifyDone?.(userId, habitId, d); // gecmis gunu duzeltmek haber degildir
      return { value: log.value, status: log.status, updatedAt: log.updatedAt };
    },

    // "Bu hafta" penceresi: son 5 gunun yuzdesi
    async week(userId) {
      const t = today();
      // Yalnizca vade hesabi: kisa pencere yeter
      const [list, logs, offList] = await Promise.all([
        habits.list(userId),
        habits.successLogs(userId, addDays(t, -SHORT_DAYS), t),
        habits.offDays(userId, addDays(t, 1 - WEEK_DAYS), t),
      ]);
      const success = successByHabit(logs);
      const off = new Set(offList);
      return Array.from({ length: WEEK_DAYS }, (_, i) => {
        const d = addDays(t, -i);
        const { done, total } = dayProgress(list, success, d, off);
        return { day: d, done, total, off: off.has(d), editable: i > 0 && i <= EDITABLE_DAYS_BACK };
      });
    },

    // ---- Aliskanlik yonetimi ----
    categories,
    async createCategory(userId, { name } = {}) {
      const value = categoryName(name);
      const c = await habits.createCategory(userId, value, CATEGORY_LIMIT);
      if (!c) throw TooManyRequestsError(`En fazla ${CATEGORY_LIMIT} kategori oluşturabilirsin.`);
      return c;
    },
    // Icindeki aliskanliklar silinmez, kategorisiz kalir
    async removeCategory(userId, id) {
      if (!(await habits.removeCategory(userId, id))) throw NotFoundError('Kategori bulunamadı.');
      await prefs.merge(userId, { categoriesSeeded: true }); // son kategori silinince varsayilanlar geri gelmesin
    },

    async list(userId) {
      const [cats, list] = await Promise.all([categories(userId), habits.list(userId)]);
      return { categories: cats, habits: list.map(publicHabit) };
    },

    async archived(userId) {
      const list = await habits.list(userId, { archived: true });
      const logs = list.length ? await habits.logs(userId, addDays(today(), -HISTORY_DAYS * 3), today()) : [];
      const success = successByHabit(logs);
      return list.map((h) => ({ ...publicHabit(h), successDays: success.get(h.id)?.size ?? 0 }));
    },

    // Detay: seriler + secilen ayin takvimi
    async detail(userId, id, month) {
      const habit = await habits.get(userId, id);
      if (!habit) throw notFound();
      const t = today();
      const m = /^\d{4}-\d{2}$/.test(month ?? '') ? month : t.slice(0, 7);
      const [logs, offList] = await Promise.all([
        habits.logs(userId, addDays(t, -HISTORY_DAYS * 2), t, id),
        habits.offDays(userId, addDays(t, -HISTORY_DAYS * 2), t),
      ]);
      const off = new Set(offList);
      const success = successByHabit(logs).get(id) ?? new Set();
      const status = new Map(logs.map((l) => [l.day, l.status]));

      const days = [];
      let due = 0;
      let hit = 0;
      let mini = 0;
      const missByWeekday = Array(7).fill(0);
      for (let i = 1; i <= daysInMonth(m); i++) {
        const d = `${m}-${String(i).padStart(2, '0')}`;
        const future = d > t;
        const st = future ? 'future' : status.get(d) === 'done' ? 'done' : status.get(d) === 'mini' ? 'mini' : 'none';
        const planned = !future && Habit.isDue(habit, d, success, off);
        // 'off': planda olmayan ya da eklenmeden onceki gun ve henuz bitmemis bugun; "Yapilmadi" sayilmaz
        const open = st === 'none' && (!planned || d === t);
        const skipped = open && off.has(d) && Habit.isDue(habit, d, success); // planliydi ama gun atlandi
        days.push({ day: d, status: open ? 'off' : st, ...(skipped ? { skipped } : {}) });
        if (!planned || open) continue;
        due++;
        if (st === 'done' || st === 'mini') hit++;
        else missByWeekday[weekday(d)]++;
        if (st === 'mini') mini++;
      }
      const worst = Math.max(...missByWeekday);

      return {
        habit: publicHabit(habit),
        ...Habit.streaks(habit, success, t, off),
        month: m,
        days,
        monthRate: due ? Math.round((hit / due) * 100) : null,
        miniCount: mini,
        weakestWeekday: worst > 0 ? missByWeekday.indexOf(worst) : null,
      };
    },

    async create(userId, input) {
      const data = await validated(userId, input);
      await assertRoom(userId, [data.name]);
      const r = await habits.insertHabits(userId, [{ data }], LIMITS);
      if (r.full) throw fullError(r.full);
      return { id: r.ids[0] };
    },

    // Kutuphaneden toplu ekleme: kategori adiyla gelir, yoksa olusturulur
    async createMany(userId, { items } = {}) {
      if (!Array.isArray(items) || !items.length || items.length > 40) throw ValidationError('Geçersiz liste.');
      // Once hepsi dogrulanir (kategori adi dahil); biri gecersizse hicbir sey yazilmaz
      const entries = items.map((item) => ({
        data: Habit.validate({ ...(item ?? {}), categoryId: null }),
        categoryName: item?.categoryName ? categoryName(item.categoryName) : null,
      }));
      await assertRoom(userId, entries.map((e) => e.data.name));
      await categories(userId); // varsayilan kategoriler (bir kez)
      // Kategoriler ve aliskanliklar tek transaction'da: yarida kalirsa hicbiri eklenmez
      const r = await habits.insertHabits(userId, entries, LIMITS);
      if (r.full) throw fullError(r.full);
      return { ids: r.ids };
    },

    async update(userId, id, input) {
      const data = await validated(userId, input);
      await assertRoom(userId, [data.name], { exceptId: id });
      if (!(await habits.update(userId, id, data))) throw notFound();
    },
    // Aliskanliklarin sirasi. ids: ekrandaki aliskanliklar, istenen sirayla
    async reorder(userId, { ids } = {}) {
      if (!Array.isArray(ids) || !ids.length || ids.length > HABIT_TOTAL_LIMIT || !ids.every((id) => typeof id === 'string' && UUID_RE.test(id)) || new Set(ids).size !== ids.length) {
        throw ValidationError('Geçersiz sıra.');
      }
      await habits.reorder(userId, (current) => Habit.reorder(current, ids));
    },
    async archive(userId, id) {
      if (!(await habits.setArchived(userId, id, true))) throw notFound();
    },
    async restore(userId, id) {
      const h = await habits.get(userId, id);
      if (h?.archivedAt) await assertRoom(userId, [h.name]);
      const r = await habits.restoreHabit(userId, id, HABIT_LIMIT);
      if (r === 'missing') throw notFound();
      if (r === 'full') throw fullError('active');
    },
    async remove(userId, id) {
      if (!(await habits.remove(userId, id))) throw notFound();
    },
    // Toplu kalici silme: tek sorguda, yalnizca kullanicinin kendi aliskanliklari. Liste toplam sinirdan uzun olamaz.
    // Baskasinin ya da zaten silinmis kimlik hata vermez, yalnizca sayilmaz (tekrarlanan istek guvenli).
    async removeMany(userId, { ids } = {}) {
      if (!Array.isArray(ids) || !ids.length || ids.length > HABIT_TOTAL_LIMIT || !ids.every((id) => typeof id === 'string' && UUID_RE.test(id))) {
        throw ValidationError('Geçersiz liste.');
      }
      return { removed: await habits.removeMany(userId, [...new Set(ids)]) };
    },

    // ---- Gunu kapat, seri ----
    async closeDay(userId, { day, mood, intention } = {}) {
      const t = today();
      const d = day || t;
      assertEditableDay(d, t);
      if (mood != null && !MOODS.includes(mood)) throw ValidationError('Geçersiz ruh hali.');
      const clean = String(intention ?? '').trim();
      if (clean.length > 100) throw ValidationError('Niyet en fazla 100 karakter olabilir.');
      await habits.upsertDayNote(userId, d, { mood: mood ?? null, intention: clean || null });
    },

    // "Bugünü atla" ve tatil modu: from-to arasi gunler seriyi bozmaz, yuzdeye girmez. off false ise geri alinir.
    // Tekrarlanan istek ayni sonucu verir. Son 2 gun de atlanabilir (dun hastaydim).
    async setDaysOff(userId, { from, to, off } = {}) {
      const t = today();
      const start = from || t;
      const end = to || start;
      assertEditableDay(start, t);
      if (typeof off !== 'boolean') throw ValidationError('Geçersiz değer.');
      if (!isDay(end) || end < start) throw ValidationError('Geçersiz tarih aralığı.');
      if (diffDays(end, t) >= OFF_MAX_DAYS) throw ValidationError(`En fazla ${OFF_MAX_DAYS} gün ara verebilirsin.`);
      await habits.setDaysOff(userId, start, end, off);
    },

    // Telefonun kuracagi aliskanlik bildirimleri: saati secilmis, o gun beklenen ve henuz yapilmamis olanlar.
    // Atlanan gunlerde bildirim yok. Sirali; en yakin REMINDER_WINDOW_MAX tanesi.
    async reminders(userId) {
      const t = today();
      const [list, logs, offList] = await Promise.all([
        habits.list(userId),
        habits.successLogs(userId, addDays(t, -SHORT_DAYS), t),
        habits.offDays(userId, t, addDays(t, REMINDER_WINDOW_DAYS)),
      ]);
      const success = successByHabit(logs);
      const off = new Set(offList);
      const timed = list.filter((h) => h.reminderTime);
      const items = [];
      for (let i = 0; i < REMINDER_WINDOW_DAYS; i++) {
        const day = addDays(t, i);
        for (const h of timed) {
          const s = success.get(h.id) ?? new Set();
          if (s.has(day) || !Habit.isDue(h, day, s, off)) continue;
          const counter = h.kind === 'build' && (h.measure === 'count' || h.measure === 'duration');
          items.push({ habitId: h.id, name: h.name, day, time: h.reminderTime, mini: h.mini, doneValue: counter ? Number(h.target) : 0 });
        }
      }
      return items.sort((a, b) => `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`)).slice(0, REMINDER_WINDOW_MAX);
    },

    // "Dun kendine soz verdin": day gunu, bir onceki gun yazilan hedefi yapti mi
    async setPromiseDone(userId, { day, done } = {}) {
      const t = today();
      const d = day || t;
      assertEditableDay(d, t);
      if (typeof done !== 'boolean') throw ValidationError('Geçersiz değer.');
      const prev = addDays(d, -1);
      const [note] = await habits.dayNotes(userId, prev, prev);
      if (!note?.intention) throw ValidationError('O gün için yazılmış bir hedef yok.');
      await habits.upsertDayNote(userId, prev, { intentionDone: done });
    },

    // Dun halka bos kaldiysa ve oncesinde seri varsa "seri kirildi" ani
    async streakStatus(userId) {
      const t = today();
      const y = addDays(t, -1);
      // Hem bugunku seri hem de dunden onceki (kirilan) seri pencereye sigmali
      const [{ counted, isRest }, notes, repairs] = await Promise.all([
        successHistory(userId, t, habits.list(userId), [t, addDays(y, -1)]),
        habits.dayNotes(userId, y, y),
        habits.repairsInMonth(userId, y.slice(0, 7)) /* hak, kurtarilan gunun ayindan duser */,
      ]);
      const before = streakBack(counted, addDays(y, -1), isRest).count;
      const broken = !counted.has(y) && !isRest(y) && before > 0;
      return {
        current: overallStreak(counted, t, isRest),
        broken,
        yesterday: y, // istemci bu gunu acip isaretletir
        previous: broken ? before : 0,
        canRepair: broken && repairs < 1, // ayda bir kez
        missReason: notes[0]?.missReason ?? null,
      };
    },

    // Yalnizca eski surumu acik kalan istemciler cagirir: yeni surum dunu acip isaretletir (ayda bir siniri olmadan)
    async repairYesterday(userId) {
      const s = await api.streakStatus(userId);
      if (!s.canRepair) throw ValidationError('Dünü yalnızca ayda bir kez sonradan işaretleyebilirsin.');
      await habits.upsertDayNote(userId, addDays(today(), -1), { repaired: true });
      return { streak: s.previous + 1 };
    },

    async setMissReason(userId, { reason } = {}) {
      if (!MISS_REASONS.includes(reason)) throw ValidationError('Geçersiz seçim.');
      await habits.upsertDayNote(userId, addDays(today(), -1), { missReason: reason });
    },

    // ---- Tercihler ----
    async getPrefs(userId) {
      return Prefs.withDefaults(await prefs.get(userId));
    },
    async updatePrefs(userId, patch) {
      return Prefs.withDefaults(await prefs.merge(userId, Prefs.validatePatch(patch)));
    },
  };
  return api;
};
