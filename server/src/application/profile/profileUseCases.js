import { User } from '../../domain/User.js';
import { Habit, longestRun, restDays, successByHabit } from '../../domain/Habit.js';
import { ConflictError, TooManyRequestsError, UnauthorizedError, ValidationError } from '../../domain/errors.js';
import { PROFILE_CODE_PURPOSES } from '../../domain/EmailCode.js';
import { BLOCK_MAX } from '../../domain/Safety.js';
import { todayIn } from '../../domain/dates.js';

const EPOCH = '2000-01-01';
const EXPORT_POSTS_MAX = 5000; // veri indirmede en fazla paylasim

const UNIQUE_VIOLATION = '23505'; // Postgres: yeni adres ayni anda baska hesaba alindi
const WRONG_CODE = 'Kod hatalı ya da süresi dolmuş. Yeni kod iste.';

export const makeProfileUseCases = ({ users, resets, emailCodeService, mailer, habits, cravings, focus, circles, classes, activities, safety, reminders, payments, focusTests, prefs, packages, hasher, tokens, timezone }) => {
  // Token gecerli ama hesap silinmis olabilir
  const existing = async (userId) => {
    const user = await users.findById(userId);
    if (!user) throw UnauthorizedError('Oturum geçersiz.');
    return user;
  };

  // Gecerli kodu tuketir; yanlis, suresi dolmus ya da 5 kez yanlis denenmis kod hata verir
  const requireCode = (userId, purpose, code) => emailCodeService.require(userId, purpose, code);

  // Hesap duzeyindeki islemlerde kimlik: sifresi olan hesap mevcut sifreyle, yalnizca Apple ile acilan hesap
  // e-postaya gelen kodla. Calinan bir oturum anahtari tek basina yetmez.
  const confirmIdentity = async (user, { password, code }, purpose) => {
    if (user.passwordHash) {
      if (!(await hasher.compare(String(password ?? ''), user.passwordHash))) throw ValidationError('Şifre hatalı.');
    } else {
      await requireCode(user.id, purpose, code);
    }
  };

  return {
  // Profil ekranindaki sayilar
  async summary(userId) {
    const t = todayIn(timezone);
    const [user, active, archived, logs, cravingList, focusList, offList] = await Promise.all([
      users.findById(userId),
      habits.list(userId),
      habits.list(userId, { archived: true }),
      habits.logs(userId, EPOCH, t),
      cravings.listAll(userId),
      focus.listAll(userId),
      habits.offDays(userId, EPOCH, t),
    ]);
    const counted = new Set(logs.filter(Habit.isSuccess).map((l) => l.day));
    return {
      rings: counted.size,
      longestStreak: longestRun(counted, restDays([...active, ...archived], successByHabit(logs), new Set(offList))),
      focusMinutes: focusList.reduce((s, f) => s + f.actual_minutes, 0),
      cravingsPassed: cravingList.filter((c) => c.outcome === 'passed').length,
      habitCount: active.length,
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

  // Onay kodu e-postasi: sifresi olmayan (yalnizca Apple ile acilan) hesapta silme, ilk sifre ve e-posta degisikligi,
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

  // E-posta degisikligi, 1. adim: kimlik dogrulanir, yeni adrese 6 haneli kod gider (10 dk gecerli).
  // Yeni adres baska bir hesaptaysa kod gonderilmez ama cevap ve sure ayni: adresin kayitli olup olmadigi ogrenilemez.
  // Sayaclar (dakikada bir, gunde 5) her durumda isler.
  async startEmailChange(userId, { email, password, code } = {}) {
    const next = User.normalizeEmail(email);
    const user = await existing(userId);
    if (next === user.email) throw ValidationError('Bu zaten e-posta adresin.');
    await confirmIdentity(user, { password, code }, 'email-change');
    const taken = Boolean(await users.findByEmail(next));
    const saved = await emailCodeService.send(user, 'email-new', { newEmail: next, deliver: !taken, background: true });
    if (!saved) throw TooManyRequestsError('Şu an yeni kod gönderemiyoruz. Bir dakika sonra tekrar dene; bugün çok kod istediysen yarın dene.');
  },

  // E-posta degisikligi, 2. adim: yeni adrese gelen kod girilir. Adres degisir, diger cihazlar cikar, eski adrese
  // gonderilmis sifre sifirlama baglantilari kapanir (tek transaction, users.changeEmail). Bu cihaz yeni anahtarla devam eder.
  async confirmEmailChange(userId, { code } = {}) {
    const { email: oldEmail } = await existing(userId);
    const next = await emailCodeService.consumeNewEmail(userId, code);
    if (!next) throw ValidationError(WRONG_CODE);
    let version;
    try {
      version = await users.changeEmail(userId, next);
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw ConflictError('Bu e-posta adresi başka bir hesapta kullanılıyor.');
      throw err;
    }
    // Eski adrese bilgi: hesabi ele geciren biri adresi degistirdiyse asil sahip haberdar olur.
    // Beklenmez; gonderilemezse degisiklik yine gecerlidir (adres zaten degisti), yalnizca loglanir.
    mailer.sendEmailChanged(oldEmail, next).catch((err) => console.error('E-posta degisikligi bilgisi:', err.message));
    return { user: (await existing(userId)).toPublic(), token: tokens.sign(userId, version) };
  },

  // Geri alinamaz: sifresi olan hesap mevcut sifreyle, yalnizca Apple ile acilan hesap e-postaya gelen kodla onaylar.
  // Calinan bir oturum anahtari tek basina hesabi silmeye yetmez.
  async deleteAccount(userId, { password, code } = {}) {
    const user = await existing(userId);
    await confirmIdentity(user, { password, code }, 'delete');
    // Gruptan ayrilma ve hesap silme tek transaction'da (users.remove); son uyeysen grup da kalkar
    await users.remove(userId);
  },

  // "Verilerimi sifirla": hesap, gruplar, tercihler ve paketler kalir; "Verilerimi indir"deki kisisel kayitlar
  // (aliskanliklar, gecmis, notlar, durtuler, odak, hatirlaticilar) tek transaction'da silinir. Geri alinamaz:
  // hesap silme gibi sifre ya da e-postaya gelen kodla onaylanir; kod amaca ozel, silme kodu burada gecmez.
  async resetData(userId, { password, code } = {}) {
    const user = await existing(userId);
    await confirmIdentity(user, { password, code }, 'reset');
    await users.resetData(userId);
  },

  // "Verilerimi indir": kullanicinin tum verileri tek JSON
  async exportData(userId) {
    const t = todayIn(timezone);
    const user = await existing(userId);
    const [
      cats, active, archived, logs, notes, cravingList, focusList, reminderList,
      paymentList, tests, baseline, preferences, owned, friendGroups, otherGroups, posts, blockedPeople,
    ] = await Promise.all([
      habits.listCategories(userId),
      habits.list(userId),
      habits.list(userId, { archived: true }),
      habits.logs(userId, EPOCH, t),
      habits.dayNotes(userId, EPOCH, t),
      cravings.listAll(userId),
      focus.listAll(userId),
      reminders.list(userId),
      payments.list(userId),
      focusTests.listAll(userId),
      focusTests.getBaseline(userId),
      prefs.get(userId), // sigarasiz sayac da burada
      packages.get(userId),
      circles.groupsOf(userId),
      classes.listFor(userId),
      activities.reportsOf(userId, EXPORT_POSTS_MAX),
      safety.listBlocked(userId, BLOCK_MAX),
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
      reminders: reminderList.map(({ text, remindAt, daily }) => ({ text, remindAt, daily })),
      payments: paymentList.map(({ id: _id, userId: _u, ...p }) => p),
      focusTests: tests,
      focusBaseline: baseline,
      preferences,
      packages: owned,
      // Yalnizca kisinin kendi uyelikleri: diger uyelerin adi ve kaydi baskasinin verisidir
      groups: [...friendGroups.map((g) => ({ name: g.name ?? null, type: 'friends' })), ...otherGroups.map((g) => ({ name: g.name, type: g.type, role: g.role }))],
      posts,
      blockedPeople: blockedPeople.length,
    };
  },
};
};
