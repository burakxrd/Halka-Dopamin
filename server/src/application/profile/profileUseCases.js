import { User } from '../../domain/User.js';
import { Habit, longestRun } from '../../domain/Habit.js';
import { UnauthorizedError, ValidationError } from '../../domain/errors.js';
import { PROFILE_CODE_PURPOSES } from '../../domain/EmailCode.js';
import { todayIn } from '../../domain/dates.js';

const EPOCH = '2000-01-01';

export const makeProfileUseCases = ({ users, resets, emailCodeService, habits, cravings, focus, circles, reminders, hasher, tokens, timezone }) => {
  // Token gecerli ama hesap silinmis olabilir
  const existing = async (userId) => {
    const user = await users.findById(userId);
    if (!user) throw UnauthorizedError('Oturum geçersiz.');
    return user;
  };

  // Gecerli kodu tuketir; yanlis, suresi dolmus ya da 5 kez yanlis denenmis kod hata verir
  const requireCode = (userId, purpose, code) => emailCodeService.require(userId, purpose, code);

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

  // Onay kodu e-postasi: sifresi olmayan (yalnizca Apple ile acilan) hesapta silme ve ilk sifre,
  // her hesapta dogrulama uygulamasini kaldirma. Giris kodu buradan istenemez.
  async sendCode(userId, { purpose } = {}) {
    if (!PROFILE_CODE_PURPOSES.includes(purpose)) throw ValidationError('Geçersiz istek.');
    const user = await existing(userId);
    if (user.passwordHash && purpose !== 'totp-off') throw ValidationError('Hesabının şifresi var; işlemi şifrenle onayla.');
    await emailCodeService.sendOrThrow(user, purpose);
  },

  async changePassword(userId, { current, next, code } = {}) {
    const user = await existing(userId);
    const plain = User.validatePassword(next);
    if (user.passwordHash) {
      if (!(await hasher.compare(String(current ?? ''), user.passwordHash))) throw ValidationError('Mevcut şifre hatalı.');
    } else {
      // Yalnizca Apple ile acilan hesap: ilk sifre e-postaya gelen kodla belirlenir
      await requireCode(userId, 'set-password', code);
    }
    // Diger cihazlardaki oturumlar kapanir; bu cihaz yeni anahtarla devam eder
    const version = await users.updatePassword(userId, await hasher.hash(plain));
    await resets.revokeAll(userId); // daha once istenmis sifirlama baglantilari da kapanir
    return { token: tokens.sign(userId, version) };
  },

  // Geri alinamaz: sifresi olan hesap mevcut sifreyle, yalnizca Apple ile acilan hesap e-postaya gelen kodla onaylar.
  // Calinan bir oturum anahtari tek basina hesabi silmeye yetmez.
  async deleteAccount(userId, { password, code } = {}) {
    const user = await existing(userId);
    if (user.passwordHash) {
      if (!(await hasher.compare(String(password ?? ''), user.passwordHash))) throw ValidationError('Şifre hatalı.');
    } else {
      await requireCode(userId, 'delete', code);
    }
    // Gruptan ayrilma ve hesap silme tek transaction'da (users.remove); son uyeysen grup da kalkar
    await users.remove(userId);
  },

  // "Verilerimi indir": kullanicinin tum verileri tek JSON
  async exportData(userId) {
    const t = todayIn(timezone);
    const user = await existing(userId);
    const [cats, active, archived, logs, notes, cravingList, focusList, reminderList] = await Promise.all([
      habits.listCategories(userId),
      habits.list(userId),
      habits.list(userId, { archived: true }),
      habits.logs(userId, EPOCH, t),
      habits.dayNotes(userId, EPOCH, t),
      cravings.listAll(userId),
      focus.listAll(userId),
      reminders.list(userId),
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
      reminders: reminderList.map(({ text, remindAt }) => ({ text, remindAt })),
    };
  },
};
};
