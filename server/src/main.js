// Composition root: tum bagimliliklar burada birbirine baglanir.
import { config } from './infrastructure/config.js';
import { pool, warmUp } from './infrastructure/db/pool.js';
import { makeUserRepository } from './infrastructure/repositories/PgUserRepository.js';
import { makePasswordResetRepository } from './infrastructure/repositories/PgPasswordResetRepository.js';
import { makeEmailCodeRepository } from './infrastructure/repositories/PgEmailCodeRepository.js';
import { makeTwoFactorRepository } from './infrastructure/repositories/PgTwoFactorRepository.js';
import { makeSecretBox } from './infrastructure/security/secretBox.js';
import { makeEmailCodeService } from './application/auth/emailCodes.js';
import { makeTwoFactor } from './application/auth/twoFactor.js';
import { bcryptHasher } from './infrastructure/security/bcryptHasher.js';
import { makeJwtTokenService } from './infrastructure/security/jwtTokenService.js';
import { makeMailer } from './infrastructure/mail/mailer.js';
import { makeCravingRepository } from './infrastructure/repositories/PgCravingRepository.js';
import { makeGetCravingSummary, makeLogCraving, makeSaveCravingNote } from './application/cravings/cravingUseCases.js';
import { makeFocusRepository } from './infrastructure/repositories/PgFocusRepository.js';
import { makeFocusTestRepository } from './infrastructure/repositories/PgFocusTestRepository.js';
import { makeFocusTestUseCases } from './application/focusTest/focusTestUseCases.js';
import { makeGetFocusSummary, makeLogFocusSession, makeSetFocusTaskDone } from './application/focus/focusUseCases.js';
import { makeHabitRepository } from './infrastructure/repositories/PgHabitRepository.js';
import { makePrefsRepository } from './infrastructure/repositories/PgPrefsRepository.js';
import { makeHabitNotifier } from './application/habits/habitNotifier.js';
import { makeHabitUseCases } from './application/habits/habitUseCases.js';
import { makeProgressUseCases } from './application/progress/progressUseCases.js';
import { makeProfileUseCases } from './application/profile/profileUseCases.js';
import { makeCircleRepository } from './infrastructure/repositories/PgCircleRepository.js';
import { makeActivityRepository } from './infrastructure/repositories/PgActivityRepository.js';
import { makeClassRepository } from './infrastructure/repositories/PgClassRepository.js';
import { makePackageRepository } from './infrastructure/repositories/PgPackageRepository.js';
import { makeGameRepository } from './infrastructure/repositories/PgGameRepository.js';
import { makeGameUseCases } from './application/games/gameUseCases.js';
import { makeSafetyRepository } from './infrastructure/repositories/PgSafetyRepository.js';
import { makeSafetyUseCases } from './application/circle/safetyUseCases.js';
import { makeCircleUseCases } from './application/circle/circleUseCases.js';
import { makeActivityUseCases } from './application/circle/activityUseCases.js';
import { makeClassUseCases } from './application/circle/classUseCases.js';
import { makePackageUseCases } from './application/packages/packageUseCases.js';
import { makeRegister } from './application/auth/register.js';
import { makeAuthenticate } from './application/auth/authenticate.js';
import { makeLogout } from './application/auth/logout.js';
import { makeLogin } from './application/auth/login.js';
import { makeGetCurrentUser } from './application/auth/getCurrentUser.js';
import { makeRequestPasswordReset, makeResetPassword } from './application/auth/passwordReset.js';
import { makePushRepository } from './infrastructure/repositories/PgPushRepository.js';
import { makePushSender } from './infrastructure/push/webPushSender.js';
import { makeReminderRepository } from './infrastructure/repositories/PgReminderRepository.js';
import { makeReminderUseCases } from './application/reminders/reminderUseCases.js';
import { makeReminderNotifier } from './application/reminders/reminderNotifier.js';
import { makePaymentRepository } from './infrastructure/repositories/PgPaymentRepository.js';
import { makePaymentUseCases } from './application/payments/paymentUseCases.js';
import { makePaymentNotifier } from './application/payments/paymentNotifier.js';
import { makeReportFileRepository } from './infrastructure/repositories/PgReportFileRepository.js';
import { makeSupabaseStorage } from './infrastructure/storage/supabaseStorage.js';
import { makeDeadlineNotifier } from './application/circle/deadlineNotifier.js';
import { makeFileSweeper } from './application/circle/fileSweeper.js';
import { createApp } from './presentation/http/app.js';

const pushSubscriptions = makePushRepository(pool);
const deps = {
  users: makeUserRepository(pool),
  resets: makePasswordResetRepository(pool),
  emailCodes: makeEmailCodeRepository(pool),
  totpState: makeTwoFactorRepository(pool),
  secretBox: makeSecretBox(config.totpKey),
  cravings: makeCravingRepository(pool, { timezone: config.timezone }),
  focus: makeFocusRepository(pool, { timezone: config.timezone }),
  focusTests: makeFocusTestRepository(pool),
  habits: makeHabitRepository(pool, { timezone: config.timezone }),
  prefs: makePrefsRepository(pool),
  circles: makeCircleRepository(pool),
  activities: makeActivityRepository(pool),
  reportFiles: makeReportFileRepository(pool),
  storage: makeSupabaseStorage(config.storage),
  safety: makeSafetyRepository(pool),
  classes: makeClassRepository(pool),
  packages: makePackageRepository(pool),
  games: makeGameRepository(pool),
  reminders: makeReminderRepository(pool),
  payments: makePaymentRepository(pool),
  push: makePushSender({ vapid: config.vapid, subscriptions: pushSubscriptions }),
  timezone: config.timezone,
  codeSecret: config.codeSecret,
  hasher: bcryptHasher,
  tokens: makeJwtTokenService({ secret: config.jwtSecret, expiresIn: config.jwtExpiresIn }),
  tickets: makeJwtTokenService({ secret: config.ticketSecret, expiresIn: '10m' }), // ikinci adim bileti
  mailer: makeMailer(config.smtp),
  appUrl: config.appUrl,
  complaintEmail: config.complaintEmail,
};

deps.emailCodeService = makeEmailCodeService(deps);
deps.twoFactor = makeTwoFactor(deps);

const packageUseCases = makePackageUseCases(deps);
const activityUseCases = makeActivityUseCases(deps);
const useCases = {
  authenticate: makeAuthenticate(deps),
  logout: makeLogout(deps),
  register: makeRegister(deps),
  login: makeLogin(deps),
  getCurrentUser: makeGetCurrentUser(deps),
  requestPasswordReset: makeRequestPasswordReset(deps),
  resetPassword: makeResetPassword(deps),
  twoFactor: deps.twoFactor,
  logCraving: makeLogCraving(deps),
  getCravingSummary: makeGetCravingSummary(deps),
  saveCravingNote: makeSaveCravingNote(deps),
  logFocusSession: makeLogFocusSession(deps),
  setFocusTaskDone: makeSetFocusTaskDone(deps),
  getFocusSummary: makeGetFocusSummary(deps),
  focusTest: makeFocusTestUseCases(deps),
  habits: makeHabitUseCases({ ...deps, notifyDone: makeHabitNotifier(deps) }),
  progress: makeProgressUseCases(deps),
  profile: makeProfileUseCases(deps),
  circle: makeCircleUseCases(deps),
  activities: activityUseCases,
  safety: makeSafetyUseCases({ ...deps, posts: activityUseCases }),
  // Grup Paketi grup sinirlarini buyutur: gruplar paketlerin use case'ini kullanir
  classes: makeClassUseCases({ ...deps, packages: packageUseCases }),
  packages: packageUseCases,
  games: makeGameUseCases(deps),
  reminders: makeReminderUseCases(deps),
  payments: makePaymentUseCases(deps),
};

const app = createApp({
  useCases,
  push: deps.push,
  pushSubscriptions,
  ping: () => pool.query('select 1').then(() => {}),
  staticDir: config.staticDir,
  trustProxy: config.trustProxy,
});

const server = app.listen(config.port, config.host, () => {
  console.log(`Halka API: http://localhost:${config.port}`);
});

// Acilista veritabanini dene: Supabase ayarlari yanlissa hemen ve anlasilir sekilde soyle
pool
  .query("select to_regclass('public.habits') is not null as migrated")
  .then(({ rows }) => {
    console.log('Veritabani baglantisi tamam.');
    if (!rows[0].migrated) console.warn('Tablolar henuz yok. Bir kez calistir: npm run db:migrate');
    return warmUp();
  })
  .catch((err) => {
    console.error(`Veritabanina baglanilamadi: ${err.message}`);
    console.error('.env icindeki DATABASE_URL ve DB_PASSWORD degerlerini kontrol et (Supabase > Connect > Session pooler).');
  });

// Hatirlatici bildirimleri: 30 saniyede bir vakti gelenlere bakilir (kismi index, tek kisa sorgu).
// Yalnizca canlida: gelistirici bilgisayari ayni veritabanina bagliyken bildirimi alip gondermeden tuketmesin.
if (process.env.NODE_ENV === 'production' && deps.push.publicKey) {
  const notify = makeReminderNotifier(deps);
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await notify();
    } catch (err) {
      console.error('Hatirlatici taramasi:', err.message); // sonraki turda yeniden denenir
    }
    running = false;
  }, 30_000).unref();
}

// Duzenli odeme bildirimleri: 5 dakikada bir bakilir (kismi index, tek kisa sorgu). Yalnizca canlida, ayni nedenle.
if (process.env.NODE_ENV === 'production' && deps.push.publicKey) {
  const notify = makePaymentNotifier(deps);
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await notify();
    } catch (err) {
      console.error('Odeme taramasi:', err.message); // sonraki turda yeniden denenir
    }
    running = false;
  }, 5 * 60_000).unref();
}

// Proje son gunu bildirimleri: 5 dakikada bir bakilir (kismi index, tek kisa sorgu). Yalnizca canlida, ayni nedenle.
if (process.env.NODE_ENV === 'production' && deps.push.publicKey) {
  const notify = makeDeadlineNotifier(deps);
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await notify();
    } catch (err) {
      console.error('Son tarih taramasi:', err.message); // sonraki turda yeniden denenir
    }
    running = false;
  }, 5 * 60_000).unref();
}

// Teslim dosyalari: alan sunucu acilirken kurulur; silinen kayitlarin dosyalari 5 dakikada bir depolamadan silinir.
// Kuyruk bir kisi tarafindan bosaltilsin diye silme yalnizca canlida calisir.
if (deps.storage.enabled) {
  deps.storage.ensureBucket().catch((err) => console.error('Dosya alani kurulamadi:', err.message));
  if (process.env.NODE_ENV === 'production') {
    const sweep = makeFileSweeper(deps);
    let sweeping = false;
    setInterval(async () => {
      if (sweeping) return;
      sweeping = true;
      try {
        await sweep();
      } catch (err) {
        console.error('Dosya silme kuyrugu:', err.message); // sonraki turda yeniden denenir
      }
      sweeping = false;
    }, 5 * 60_000).unref();
  }
} else {
  console.warn('SUPABASE_URL / SUPABASE_SECRET_KEY yok: teslimlere dosya eklenemeyecek (.env).');
}

// Duzgun kapanis: acik istekler bitsin, baglanti havuzu kapansin
const shutdown = () => {
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
