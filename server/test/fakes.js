// Testler icin bellekte calisan port uygulamalari (veritabani gerekmez)
import { FILE_MAX_PER_REPORT, FILE_QUOTA_PER_CIRCLE, FILE_QUOTA_PER_USER } from '../src/domain/ReportFile.js';
import { randomUUID } from 'node:crypto';
import { makeEmailCodeService } from '../src/application/auth/emailCodes.js';
import { makeTwoFactor } from '../src/application/auth/twoFactor.js';
import { makeLogin } from '../src/application/auth/login.js';
import { makeRegister } from '../src/application/auth/register.js';
import { makeSecretBox } from '../src/infrastructure/security/secretBox.js';
import { Habit } from '../src/domain/Habit.js';
import { User } from '../src/domain/User.js';
import { addDays, todayIn } from '../src/domain/dates.js';
import { FREE_MAX_GROUPS, FREE_MAX_MEMBERS } from '../src/domain/Classroom.js';

export const TZ = 'Europe/Istanbul';

export const fakeHasher = {
  hash: async (p) => `hashed:${p}`,
  compare: async (p, h) => h === `hashed:${p}`,
};

export const fakeTokens = {
  sign: (id, v = 0) => `token:${id}:${v}`,
  verify: (t) => {
    const [kind, userId, v] = String(t ?? '').split(':');
    return kind === 'token' && userId ? { userId, version: Number(v) } : null;
  },
};

// resets verilirse changeEmail sifirlama baglantilarini da kapatir (PgUserRepository'de ayni transaction)
export function makeUsers({ resets } = {}) {
  const rows = new Map();
  return {
    rows,
    async findByEmail(email) {
      return [...rows.values()].find((u) => u.email === email) ?? null;
    },
    async findById(id) {
      return rows.get(id) ?? null;
    },
    async sessionVersion(id) {
      return rows.get(id)?.tokenVersion ?? null;
    },
    async create({ name, email, passwordHash = null, appleSub = null }) {
      const u = new User({ id: randomUUID(), name, email, passwordHash, appleSub, createdAt: new Date() });
      rows.set(u.id, u);
      return u;
    },
    async updatePassword(id, h) {
      const u = rows.get(id);
      u.passwordHash = h;
      return ++u.tokenVersion;
    },
    async endSessions(id) {
      const u = rows.get(id);
      if (u) u.tokenVersion++;
    },
    async changeEmail(id, email) {
      // users.email unique: baska hesaptaysa Postgres gibi 23505 verir, hicbir sey degismez
      if ([...rows.values()].some((u) => u.id !== id && u.email === email)) throw Object.assign(new Error('unique'), { code: '23505' });
      const u = rows.get(id);
      u.email = email;
      await resets?.revokeAll(id);
      return ++u.tokenVersion;
    },
    async updateName(id, name) {
      rows.get(id).name = name;
    },
    async updateAvatar(id, avatar) {
      rows.get(id).avatar = avatar;
    },
    async remove(id) {
      rows.delete(id);
    },
    // Verileri sifirlama: Pg'de kisisel kayit tablolari tek transaction'da silinir; burada yalnizca sayilir
    resets: new Map(),
    resetCount(id) {
      return this.resets.get(id) ?? 0;
    },
    async resetData(id) {
      this.resets.set(id, this.resetCount(id) + 1);
    },
  };
}

export function makeResets() {
  const rows = new Map();
  return {
    rows,
    async create({ tokenHash, userId, expiresAt }) {
      rows.set(tokenHash, { userId, expiresAt, usedAt: null, createdAt: new Date() });
    },
    async createLimited({ tokenHash, userId, expiresAt, max }) {
      const recent = [...rows.values()].filter((r) => r.userId === userId && r.expiresAt > new Date()).length;
      if (recent >= max) return false;
      await this.create({ tokenHash, userId, expiresAt });
      return true;
    },
    async revokeAll(userId) {
      for (const r of rows.values()) if (r.userId === userId && !r.usedAt) r.usedAt = new Date();
    },
    async consume(tokenHash) {
      const r = rows.get(tokenHash);
      if (!r || r.usedAt || r.expiresAt <= new Date()) return null;
      r.usedAt = new Date();
      return { userId: r.userId };
    },
  };
}

export function makeMailer() {
  const sent = [];
  const codes = [];
  return {
    sent,
    codes,
    sendPasswordReset: async (to, link) => void sent.push({ to, link }),
    sendCode: async (to, code, purpose) => void codes.push({ to, code, purpose }),
    changed: [],
    async sendEmailChanged(to, newEmail) {
      this.changed.push({ to, newEmail });
    },
  };
}

// PgEmailCodeRepository ile ayni kurallar: (kullanici, amac) basina tek kod, bekleme suresi, deneme siniri
export function makeEmailCodes() {
  const rows = new Map();
  const key = (userId, purpose) => `${userId}|${purpose}`;
  return {
    rows,
    async save({ userId, purpose, codeHash, expiresAt, cooldownMs, maxPerDay, newEmail = null }) {
      const r = rows.get(key(userId, purpose));
      const now = Date.now();
      const fresh = !r || now - r.windowStart >= 24 * 3600_000;
      if (r && now - r.createdAt < cooldownMs) return false;
      if (!fresh && r.sends >= maxPerDay) return false;
      rows.set(key(userId, purpose), {
        codeHash, expiresAt, attempts: 0, createdAt: now, newEmail,
        sends: fresh ? 1 : r.sends + 1, windowStart: fresh ? now : r.windowStart,
      });
      return true;
    },
    async consume({ userId, purpose, codeHash, maxAttempts }) {
      const k = key(userId, purpose);
      const r = rows.get(k);
      if (!r || r.expiresAt <= new Date() || r.attempts >= maxAttempts) return null;
      r.attempts++;
      if (r.codeHash !== codeHash) return null;
      rows.delete(k);
      return { newEmail: r.newEmail };
    },
  };
}

export function makePrefs() {
  const rows = new Map();
  return {
    async get(userId) {
      return { ...(rows.get(userId) ?? {}) };
    },
    async merge(userId, patch) {
      rows.set(userId, { ...(rows.get(userId) ?? {}), ...patch });
      return { ...rows.get(userId) };
    },
  };
}

// createdDay: varsayilan olarak bugun; testler gecmise cekebilir
export function makeHabits() {
  const cats = [];
  const habits = [];
  const logs = new Map(); // `${habitId}|${day}`
  const notes = new Map(); // `${userId}|${day}`

  return {
    habits,
    async listCategories(userId) {
      return cats.filter((c) => c.userId === userId).map(({ id, name }) => ({ id, name }));
    },
    async createCategory(userId, name, max = Infinity) {
      let c = cats.find((x) => x.userId === userId && x.name === name);
      if (!c && cats.filter((x) => x.userId === userId).length >= max) return null;
      if (!c) cats.push((c = { id: randomUUID(), userId, name }));
      return { id: c.id, name: c.name };
    },
    async removeCategory(userId, id) {
      const i = cats.findIndex((c) => c.userId === userId && c.id === id);
      if (i < 0) return false;
      cats.splice(i, 1);
      for (const h of habits) if (h.categoryId === id) h.categoryId = null; // on delete set null
      return true;
    },
    async categoryExists(userId, id) {
      return cats.some((c) => c.userId === userId && c.id === id);
    },
    async list(userId, { archived = false } = {}) {
      return habits.filter((h) => h.userId === userId && Boolean(h.archivedAt) === archived).map(({ userId: _u, ...h }) => ({ ...h }));
    },
    async listMany(userIds) {
      return habits.filter((h) => userIds.includes(h.userId) && !h.archivedAt).map((h) => ({ ...h }));
    },
    async get(userId, id) {
      const h = habits.find((x) => x.userId === userId && x.id === id);
      if (!h) return null;
      const { userId: _u, ...rest } = h;
      return { ...rest };
    },
    async create(userId, d) {
      const id = randomUUID();
      habits.push({ id, userId, ...d, archivedAt: null, createdAt: new Date(), createdDay: todayIn(TZ) });
      return id;
    },
    async update(userId, id, d) {
      const h = habits.find((x) => x.userId === userId && x.id === id);
      if (!h) return false;
      Object.assign(h, d);
      return true;
    },
    // Gercek repo bunlari kilit altinda tek transaction'da yapar; burada ayni kurallar
    async insertHabits(userId, entries, { activeMax, totalMax, categoryMax }) {
      const mine = habits.filter((h) => h.userId === userId);
      if (mine.filter((h) => !h.archivedAt).length + entries.length > activeMax) return { full: 'active' };
      if (mine.length + entries.length > totalMax) return { full: 'total' };
      const ids = [];
      for (const { data, categoryName } of entries) {
        let categoryId = data.categoryId;
        if (categoryName) {
          const c = await this.createCategory(userId, categoryName, categoryMax);
          if (!c) return { full: 'category' };
          categoryId = c.id;
        }
        ids.push(await this.create(userId, { ...data, categoryId }));
      }
      return { ids };
    },
    async restoreHabit(userId, id, activeMax) {
      const h = habits.find((x) => x.userId === userId && x.id === id);
      if (!h) return 'missing';
      if (!h.archivedAt) return 'ok';
      if (habits.filter((x) => x.userId === userId && !x.archivedAt).length >= activeMax) return 'full';
      h.archivedAt = null;
      return 'ok';
    },
    async reorder(userId, arrange) {
      const mine = habits.filter((h) => h.userId === userId && !h.archivedAt);
      const order = arrange(mine.map((h) => h.id));
      const sorted = order.map((id) => mine.find((h) => h.id === id));
      const slots = habits.flatMap((h, i) => (mine.includes(h) ? [i] : []));
      slots.forEach((at, i) => (habits[at] = sorted[i]));
    },
    async setArchived(userId, id, archived) {
      const h = habits.find((x) => x.userId === userId && x.id === id);
      if (!h) return false;
      h.archivedAt = archived ? new Date() : null;
      return true;
    },
    async remove(userId, id) {
      const i = habits.findIndex((x) => x.userId === userId && x.id === id);
      if (i < 0) return false;
      habits.splice(i, 1);
      return true;
    },
    async removeMany(userId, ids) {
      const before = habits.length;
      for (let i = habits.length - 1; i >= 0; i--) if (habits[i].userId === userId && ids.includes(habits[i].id)) habits.splice(i, 1);
      return before - habits.length;
    },
    async logs(userId, from, to, habitId = null) {
      return [...logs.values()].filter((l) => l.userId === userId && l.day >= from && l.day <= to && (!habitId || l.habitId === habitId)).map(({ userId: _u, ...l }) => ({ ...l }));
    },
    async successLogs(userId, from, to) {
      return (await this.logs(userId, from, to)).filter(Habit.isSuccess).map(({ habitId, day, status }) => ({ habitId, day, status }));
    },
    async successLogsMany(userIds, from, to) {
      return [...logs.values()]
        .filter((l) => userIds.includes(l.userId) && l.day >= from && l.day <= to && Habit.isSuccess(l))
        .map(({ userId, habitId, day, status }) => ({ userId, habitId, day, status }));
    },
    async upsertLog(userId, habitId, day, { value, status }, at = null) {
      const k = `${habitId}|${day}`;
      if (at && logs.get(k)?.updatedAt > at) return (await this.logs(userId, day, day, habitId))[0];
      const l = { habitId, userId, day, value, status, updatedAt: at ?? new Date(), notified: logs.get(k)?.notified ?? false };
      logs.set(k, l);
      const { userId: _u, notified: _n, ...rest } = l;
      return rest;
    },
    async claimNotice(userId, habitId, day) {
      const l = logs.get(`${habitId}|${day}`);
      if (!l || l.userId !== userId || l.notified || !['done', 'mini'].includes(l.status)) return null;
      l.notified = true;
      return { status: l.status };
    },
    async dayNotes(userId, from, to) {
      return [...notes.values()].filter((n) => n.userId === userId && n.day >= from && n.day <= to);
    },
    async offDays(userId, from, to) {
      return [...notes.values()].filter((n) => n.userId === userId && n.off && n.day >= from && n.day <= to).map((n) => n.day);
    },
    async offDaysMany(userIds, from, to) {
      return [...notes.values()].filter((n) => userIds.includes(n.userId) && n.off && n.day >= from && n.day <= to).map(({ userId, day }) => ({ userId, day }));
    },
    async setDaysOff(userId, from, to, off) {
      for (let d = from; d <= to; d = addDays(d, 1)) await this.upsertDayNote(userId, d, { off });
    },
    async upsertDayNote(userId, day, patch) {
      const k = `${userId}|${day}`;
      notes.set(k, { userId, day, mood: null, intention: null, intentionDone: false, missReason: null, repaired: false, ...(notes.get(k) ?? {}), ...patch });
    },
    async repairsInMonth(userId, month) {
      return [...notes.values()].filter((n) => n.userId === userId && n.repaired && n.day.startsWith(month)).length;
    },
  };
}

// Bellekte calisan grup deposu (PgClassRepository ile ayni sozlesme).
// closed: elle kilitlenen gruplar. paid: Grup Paketi acik olan kullanicilar.
// Acik olma kurali SQL'deki gibi: kuranin paketi var ya da grup ucretsiz sinirin (1 grup, 10 uye) icinde.
export function makeClasses(names = {}, closed = new Set(), paid = new Set()) {
  const classes = []; // { id, name, code, type, ownerId, shareReports }
  const members = []; // { circleId, userId, role }
  let n = 0;
  const count = (f) => members.filter(f).length;
  const memberCount = (c) => count((m) => m.circleId === c.id && m.userId !== c.ownerId);
  const owned = (userId) => classes.filter((c) => c.ownerId === userId).length;
  const open = (c) =>
    !closed.has(c.id) && (paid.has(c.ownerId) || (owned(c.ownerId) <= FREE_MAX_GROUPS && memberCount(c) <= FREE_MAX_MEMBERS));
  const byId = (id) => classes.find((x) => x.id === id);
  const store = {
    allClasses: classes,
    allMembers: members,
    closed,
    paid,
    // Odev takibi ozeti (PgClassRepository.taskProgress); testler satirlari dogrudan verir
    progressRows: [],
    taskProgress: async () => store.progressRows,
    isOpen: async (circleId) => Boolean(byId(circleId)) && open(byId(circleId)),
    roleIn: async (circleId, userId) => members.find((m) => m.circleId === circleId && m.userId === userId)?.role ?? null,
    members: async (circleId) =>
      members
        .filter((m) => m.circleId === circleId)
        .sort((a, b) => (a.role === b.role ? 0 : a.role === 'teacher' ? -1 : 1))
        .map((m) => ({ userId: m.userId, name: names[m.userId] ?? m.userId, role: m.role, owner: byId(circleId)?.ownerId === m.userId })),
    get: async (circleId) => {
      const c = byId(circleId);
      return c ? { ...c, open: open(c), paid: paid.has(c.ownerId), students: memberCount(c) } : null;
    },
    listFor: async (userId) =>
      members
        .filter((m) => m.userId === userId)
        .map((m) => {
          const c = byId(m.circleId);
          return { id: c.id, name: c.name, code: c.code, type: c.type, shareReports: Boolean(c.shareReports), role: m.role, owner: c.ownerId === userId, open: open(c), students: memberCount(c) };
        }),
    create: async (userId, { name, code, type, shareReports }, maxGroups) => {
      if (classes.some((c) => c.code === code)) throw Object.assign(new Error('dup'), { code: '23505' });
      if (owned(userId) >= maxGroups) return null;
      const id = `k${++n}`;
      classes.push({ id, name, code, type, ownerId: userId, shareReports });
      members.push({ circleId: id, userId, role: 'teacher' });
      return id;
    },
    join: async (codes, userId, { maxFree, maxPaid, maxGroups }) => {
      const c = classes.find((x) => codes.includes(x.code));
      if (!c) return { result: 'invalid' };
      if (!open(c)) return { result: 'locked' };
      if (members.some((m) => m.circleId === c.id && m.userId === userId)) return { result: 'member' };
      if (memberCount(c) >= (paid.has(c.ownerId) ? maxPaid : maxFree)) return { result: 'full', paid: paid.has(c.ownerId) };
      if (count((m) => m.userId === userId && byId(m.circleId).ownerId !== userId) >= maxGroups) return { result: 'limit' };
      members.push({ circleId: c.id, userId, role: 'student' });
      return { result: 'ok', id: c.id, name: c.name };
    },
    setCode: async (circleId, code) => {
      if (classes.some((c) => c.code === code)) throw Object.assign(new Error('dup'), { code: '23505' });
      byId(circleId).code = code;
    },
    // Kuranin rolu degismez
    setRole: async (circleId, userId, role) => {
      const m = members.find((x) => x.circleId === circleId && x.userId === userId && byId(circleId).ownerId !== userId);
      if (!m) return false;
      m.role = role;
      return true;
    },
    removeMember: async (circleId, userId, { managers = false } = {}) => {
      const i = members.findIndex(
        (m) => m.circleId === circleId && m.userId === userId && byId(circleId).ownerId !== userId && (managers || m.role === 'student'),
      );
      if (i < 0) return false;
      members.splice(i, 1);
      return true;
    },
    update: async (circleId, patch) => {
      Object.assign(byId(circleId), patch);
    },
    remove: async (circleId) => {
      classes.splice(classes.findIndex((c) => c.id === circleId), 1);
      for (let i = members.length - 1; i >= 0; i--) if (members[i].circleId === circleId) members.splice(i, 1);
    },
  };
  return store;
}

// Bellekte calisan paket deposu (PgPackageRepository ile ayni sozlesme).
// owners: Grup Paketi suresiz acik olan kullanicilar
export function makePackages(owners = []) {
  const grants = new Map(owners.map((u) => [`${u}|classroom`, { expiresAt: null }]));
  const codes = []; // { hash, pkg, seats, used, days, validUntil, revoked, users: Set }
  return {
    grants,
    codes,
    get: async (userId) =>
      [...grants].filter(([k]) => k.startsWith(`${userId}|`)).map(([k, v]) => ({ pkg: k.split('|')[1], expiresAt: v.expiresAt })),
    redeem: async (hash, userId, decide) => {
      const c = codes.find((x) => x.hash === hash);
      if (!c || c.revoked || (c.validUntil && c.validUntil <= new Date())) return { result: 'invalid' };
      if (c.users.has(userId)) return { result: 'used' };
      if (c.used >= c.seats) return { result: 'full' };
      const k = `${userId}|${c.pkg}`;
      const next = decide(grants.has(k) ? grants.get(k).expiresAt : undefined, c.days);
      if (next === false) return { result: 'noextend', pkg: c.pkg };
      grants.set(k, { expiresAt: next });
      c.used++;
      c.users.add(userId);
      return { result: 'ok', pkg: c.pkg, expiresAt: next };
    },
  };
}

// Ikinci adim bileti: oturum anahtarindan farkli bicimde (fakeTokens.verify bileti reddeder)
export const fakeTickets = {
  sign: (id, v = 0) => `ticket:${id}:${v}`,
  verify: (t) => {
    const [kind, userId, v] = String(t ?? '').split(':');
    return kind === 'ticket' && userId ? { userId, version: Number(v) } : null;
  },
};

// PgTwoFactorRepository ile ayni kurallar (users tablosundaki totp_* kolonlari)
export function makeTotpState() {
  const rows = new Map();
  const row = (id) => {
    if (!rows.has(id)) rows.set(id, { secret: null, pending: null, lastStep: null, failures: 0 });
    return rows.get(id);
  };
  return {
    rows,
    async get(id) {
      return { ...row(id) };
    },
    async setPending(id, sealed) {
      row(id).pending = sealed;
    },
    async activate(id, step) {
      const r = row(id);
      if (!r.pending || r.secret) return false;
      Object.assign(r, { secret: r.pending, pending: null, lastStep: step, failures: 0 });
      return true;
    },
    async remove(id) {
      Object.assign(row(id), { secret: null, pending: null, lastStep: null, failures: 0 });
    },
    async useStep(id, step) {
      const r = row(id);
      if (r.lastStep !== null && r.lastStep >= step) return false;
      Object.assign(r, { lastStep: step, failures: 0 });
      return true;
    },
    async takeAttempt(id, max) {
      const r = row(id);
      return r.failures < max ? ++r.failures : null;
    },
    async resetFailures(id) {
      row(id).failures = 0;
    },
  };
}

// Giris ve profil icin iki adimli giris bagimliliklari (e-posta kodu servisi, TOTP durumu, bilet, sifreleme)
export function withTwoFactor(d, { now } = {}) {
  d.codeSecret ??= 'test-kod-anahtari';
  d.emailCodeService = makeEmailCodeService(d);
  d.totpState ??= makeTotpState();
  d.tickets ??= fakeTickets;
  d.secretBox ??= makeSecretBox('test-totp');
  d.registerMinMs ??= 0; // testlerde kayit cevabi beklemez
  d.twoFactor = makeTwoFactor({ ...d, ...(now && { now }) });
  return d;
}

// Arka planda gonderilen e-postalar (kayit kodu) bitsin
export const flushBackground = () => new Promise((resolve) => setImmediate(resolve));

// Kayit + e-postaya gelen kodla dogrulama (testlerde): { token, user }
export async function signUp(d, body) {
  const { twoFactor } = await makeRegister(d)(body);
  await flushBackground();
  const sent = d.mailer.codes.filter((c) => c.purpose === 'login' && c.to === User.normalizeEmail(body.email)).at(-1);
  return d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'email', code: sent.code });
}

// Sifre + e-postaya gelen kodla tam giris (testlerde): { token, user }
export async function signIn(d, email, password) {
  const { twoFactor } = await makeLogin(d)({ email, password });
  const sent = d.mailer.codes.filter((c) => c.purpose === 'login').at(-1);
  return d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'email', code: sent.code });
}

// Paylasim dosyalarinin kaydi (PgReportFileRepository ile ayni sozlesme ve sinirlar)
export function makeReportFiles() {
  const rows = [];
  const trashed = [];
  let n = 0;
  return {
    rows,
    trashed,
    add: async ({ reportId, circleId, userId, name, mime, size }) => {
      const sum = (pick) => rows.filter(pick).reduce((t, f) => t + f.size, 0);
      if (rows.filter((f) => f.reportId === reportId).length >= FILE_MAX_PER_REPORT) return { result: 'tooMany' };
      if (sum((f) => f.userId === userId) + size > FILE_QUOTA_PER_USER) return { result: 'userQuota' };
      if (sum((f) => f.circleId === circleId) + size > FILE_QUOTA_PER_CIRCLE) return { result: 'circleQuota' };
      const id = `f${++n}`;
      const path = `${circleId}/${reportId}/${id}`;
      rows.push({ id, reportId, circleId, userId, path, name, mime, size });
      return { result: 'ok', id, path };
    },
    forReports: async (ids) => rows.filter((f) => ids.includes(f.reportId)),
    get: async (id) => rows.find((f) => f.id === id) ?? null,
    remove: async (id) => {
      const i = rows.findIndex((f) => f.id === id);
      if (i >= 0) trashed.push({ id: trashed.length + 1, path: rows.splice(i, 1)[0].path }); // tetikleyicinin yaptigi
    },
    trash: async (limit = 100) => trashed.slice(0, limit),
    clearTrash: async (ids) => {
      for (const id of ids) trashed.splice(trashed.findIndex((t) => t.id === id), 1);
    },
  };
}

// Depolama: yuklenenler bellekte; fail = true iken her istek hata verir
export function makeStorage({ enabled = true } = {}) {
  const objects = new Map();
  const s = {
    enabled,
    fail: false,
    objects,
    put: async (path, bytes) => {
      if (s.fail) throw new Error('depolama kapali');
      objects.set(path, bytes);
    },
    signedUrl: async (path, name) => `https://depo.test/${path}?token=x&download=${encodeURIComponent(name)}`,
    remove: async (paths) => {
      if (s.fail) throw new Error('depolama kapali');
      for (const p of paths) objects.delete(p);
    },
  };
  return s;
}

// Sikayet ve engelleme (PgSafetyRepository ile ayni sozlesme). 'yabanci' ile kimsenin ortak grubu yoktur.
export function makeSafety() {
  const blocks = [];
  const complaints = [];
  return {
    complaints,
    involving: async (id) => ({
      mine: new Set(blocks.filter((b) => b.from === id).map((b) => b.to)),
      theirs: new Set(blocks.filter((b) => b.to === id).map((b) => b.from)),
    }),
    sharesGroup: async (_a, b) => b !== 'yabanci',
    block: async (from, to, max) => {
      const mine = blocks.filter((b) => b.from === from);
      if (mine.some((b) => b.to === to)) return true;
      if (mine.length >= max) return false;
      blocks.push({ from, to });
      return true;
    },
    unblock: async (from, to) => {
      const i = blocks.findIndex((b) => b.from === from && b.to === to);
      if (i >= 0) blocks.splice(i, 1);
    },
    listBlocked: async (id) => blocks.filter((b) => b.from === id).map((b) => ({ userId: b.to, name: b.to })),
    createComplaint: async (c, max) => {
      if (complaints.filter((x) => x.reporterId === c.reporterId).length >= max) return { result: 'limit' };
      if (complaints.some((x) => x.reporterId === c.reporterId && x.reportedId === c.reportedId && x.postId === c.postId)) return { result: 'duplicate' };
      complaints.push(c);
      return { result: 'ok', id: `s${complaints.length}` };
    },
  };
}
