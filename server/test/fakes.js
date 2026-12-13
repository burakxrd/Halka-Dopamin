// Testler icin bellekte calisan port uygulamalari (veritabani gerekmez)
import { randomUUID } from 'node:crypto';
import { Habit } from '../src/domain/Habit.js';
import { User } from '../src/domain/User.js';
import { todayIn } from '../src/domain/dates.js';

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

export function makeUsers() {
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
    async findByAppleSub(sub) {
      return [...rows.values()].find((u) => u.appleSub === sub) ?? null;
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
    async updateName(id, name) {
      rows.get(id).name = name;
    },
    async updateAvatar(id, avatar) {
      rows.get(id).avatar = avatar;
    },
    async remove(id) {
      rows.delete(id);
    },
    async linkApple(id, sub) {
      rows.get(id).appleSub = sub;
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
  };
}

// PgEmailCodeRepository ile ayni kurallar: (kullanici, amac) basina tek kod, bekleme suresi, deneme siniri
export function makeEmailCodes() {
  const rows = new Map();
  const key = (userId, purpose) => `${userId}|${purpose}`;
  return {
    rows,
    async save({ userId, purpose, codeHash, expiresAt, cooldownMs, maxPerDay }) {
      const r = rows.get(key(userId, purpose));
      const now = Date.now();
      const fresh = !r || now - r.windowStart >= 24 * 3600_000;
      if (r && now - r.createdAt < cooldownMs) return false;
      if (!fresh && r.sends >= maxPerDay) return false;
      rows.set(key(userId, purpose), {
        codeHash, expiresAt, attempts: 0, createdAt: now,
        sends: fresh ? 1 : r.sends + 1, windowStart: fresh ? now : r.windowStart,
      });
      return true;
    },
    async consume({ userId, purpose, codeHash, maxAttempts }) {
      const k = key(userId, purpose);
      const r = rows.get(k);
      if (!r || r.expiresAt <= new Date() || r.attempts >= maxAttempts) return false;
      r.attempts++;
      if (r.codeHash !== codeHash) return false;
      rows.delete(k);
      return true;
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
    async upsertLog(userId, habitId, day, { value, status }) {
      const l = { habitId, userId, day, value, status, updatedAt: new Date() };
      logs.set(`${habitId}|${day}`, l);
      const { userId: _u, ...rest } = l;
      return rest;
    },
    async dayNotes(userId, from, to) {
      return [...notes.values()].filter((n) => n.userId === userId && n.day >= from && n.day <= to);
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
