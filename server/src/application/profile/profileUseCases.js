import { User } from '../../domain/User.js';
import { Habit, longestRun } from '../../domain/Habit.js';
import { UnauthorizedError, ValidationError } from '../../domain/errors.js';
import { todayIn } from '../../domain/dates.js';

const EPOCH = '2000-01-01';

export const makeProfileUseCases = ({ users, resets, habits, cravings, focus, circles, hasher, tokens, timezone }) => {
  // Token gecerli ama hesap silinmis olabilir
  const existing = async (userId) => {
    const user = await users.findById(userId);
    if (!user) throw UnauthorizedError('Oturum geçersiz.');
    return user;
  };

  return {
  // Profil ekranindaki sayilar
  async summary(userId) {
    const t = todayIn(timezone);
    const [user, active, logs, cravingList, focusList] = await Promise.all([
      users.findById(userId),
      habits.list(userId),
      habits.logs(userId, EPOCH, t),
      cravings.listAll(userId),
      focus.listAll(userId),
    ]);
    const counted = new Set(logs.filter(Habit.isSuccess).map((l) => l.day));
    return {
      rings: counted.size,
      longestStreak: longestRun(counted),
      focusMinutes: focusList.reduce((s, f) => s + f.actual_minutes, 0),
      cravingsPassed: cravingList.filter((c) => c.outcome === 'passed').length,
      habitCount: active.length,
      appleLinked: Boolean(user?.appleSub),
      hasPassword: Boolean(user?.passwordHash),
    };
  },

  async rename(userId, { name } = {}) {
    const clean = User.validateName(name);
    await existing(userId);
    await users.updateName(userId, clean);
    return (await existing(userId)).toPublic();
  },

  async setAvatar(userId, { image } = {}) {
    const clean = User.validateAvatar(image);
    await existing(userId);
    await users.updateAvatar(userId, clean);
    return (await existing(userId)).toPublic();
  },

  async changePassword(userId, { current, next } = {}) {
    const user = await existing(userId);
    // Yalnizca Apple ile acilan hesap ilk sifresini mevcut sifre sormadan belirler
    if (user.passwordHash && !(await hasher.compare(String(current ?? ''), user.passwordHash))) {
      throw ValidationError('Mevcut şifre hatalı.');
    }
    const plain = User.validatePassword(next);
    // Diger cihazlardaki oturumlar kapanir; bu cihaz yeni anahtarla devam eder
    const version = await users.updatePassword(userId, await hasher.hash(plain));
    await resets.revokeAll(userId); // daha once istenmis sifirlama baglantilari da kapanir
    return { token: tokens.sign(userId, version) };
  },

  // Geri alinamaz: sifresi olan hesap mevcut sifreyi, yalnizca Apple ile acilan hesap "SİL" yazmayi onaylar.
  // Calinan bir oturum anahtari tek basina hesabi silmeye yetmez.
  async deleteAccount(userId, { password, confirmText } = {}) {
    const user = await existing(userId);
    if (user.passwordHash) {
      if (!(await hasher.compare(String(password ?? ''), user.passwordHash))) throw ValidationError('Şifre hatalı.');
    } else if (String(confirmText ?? '').trim().toLocaleUpperCase('tr') !== 'SİL') {
      throw ValidationError('Onaylamak için SİL yaz.');
    }
    // Once cemberden ayril: son uyeysen cember de kalkar, geride bos cember kalmaz
    const m = await circles.membershipOf(userId);
    if (m) await circles.removeMember(m.circleId, userId);
    await users.remove(userId);
  },

  // "Verilerimi indir": kullanicinin tum verileri tek JSON
  async exportData(userId) {
    const t = todayIn(timezone);
    const user = await existing(userId);
    const [cats, active, archived, logs, notes, cravingList, focusList] = await Promise.all([
      habits.listCategories(userId),
      habits.list(userId),
      habits.list(userId, { archived: true }),
      habits.logs(userId, EPOCH, t),
      habits.dayNotes(userId, EPOCH, t),
      cravings.listAll(userId),
      focus.listAll(userId),
    ]);
    const strip = ({ createdDay, ...h }) => h;
    return {
      exportedAt: new Date().toISOString(),
      user: user.toPublic(),
      categories: cats,
      habits: [...active, ...archived].map(strip),
      habitLogs: logs,
      dayNotes: notes,
      cravings: cravingList,
      focusSessions: focusList,
    };
  },
};
};
