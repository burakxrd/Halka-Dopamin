// Uygulama katmaninin disariya bagimliliklari (port'lar).
// Altyapi katmani bu sozlesmeleri uygular; use-case'ler yalnizca bunlari bilir.

/**
 * @typedef {import('../domain/User.js').User} User
 *
 * @typedef {Object} UserRepository
 * @property {(email: string) => Promise<User|null>} findByEmail
 * @property {(id: string) => Promise<User|null>} findById
 * @property {(data: {name: string, email: string, passwordHash?: string|null, appleSub?: string|null}) => Promise<User>} create
 * @property {(id: string, passwordHash: string) => Promise<number>} updatePassword  Oturum surumunu de artirir, yenisini dondurur.
 * @property {(id: string) => Promise<void>} endSessions  Oturum surumunu artirir: butun oturumlar kapanir (cikis).
 * @property {(id: string, email: string) => Promise<number>} changeEmail  Tek transaction: adres degisir, oturum surumu artar, sifirlama baglantilari kapanir. Yeni surumu dondurur; adres doluysa 23505.
 *
 * @typedef {Object} CravingRepository
 * @property {(data: {userId: string, type: string, outcome: string, alternative: string|null, notifyCircle: boolean}) => Promise<void>} create
 * @property {(userId: string) => Promise<{weekPassed: number, total: number, passed: number}>} stats
 * @property {(userId: string) => Promise<string|null>} getNote
 * @property {(userId: string, note: string|null) => Promise<void>} setNote  null ise siler
 *
 * @typedef {Object} FocusRepository
 * @property {(data: {userId: string, task: string|null, plannedMinutes: number, actualMinutes: number, startedAt: Date}) => Promise<string>} create  id doner
 * @property {(userId: string, id: string, taskDone: boolean) => Promise<boolean>} setTaskDone  Seans bulunduysa true
 * @property {(userId: string) => Promise<{task: string|null, minutes: number, startedAt: Date}|null>} last  En son seans
 * @property {(userId: string) => Promise<{todayCount: number, todayMinutes: number, weekMinutes: number, bestHour: number|null, recent: Array<{id: string, task: string|null, minutes: number, startedAt: Date}>}>} summary
 *
 * @typedef {Object} HabitRepository  Aliskanliklar, kategoriler, gunluk kayitlar ve gun notlari
 *   (ayrintili imzalar: infrastructure/repositories/PgHabitRepository.js)
 * @property {Function} listCategories @property {Function} createCategory @property {Function} removeCategory @property {Function} categoryExists
 * @property {Function} list @property {Function} get @property {Function} create @property {Function} update
 * @property {Function} setArchived @property {Function} remove
 * @property {Function} logs @property {Function} upsertLog @property {Function} successLogs
 * @property {Function} dayNotes @property {Function} upsertDayNote @property {Function} repairsInMonth
 * @property {Function} offDays @property {Function} offDaysMany @property {Function} setDaysOff  Atlanan gunler
 *
 * @typedef {Object} ActivityRepository  Grubun ortak projeleri: projeler, roller, yapilacaklar, paylasimlar
 * @property {Function} list @property {Function} get @property {Function} create
 * @property {Function} update @property {Function} remove @property {Function} stats @property {Function} roles
 * @property {Function} setRole @property {Function} reports @property {Function} addReport
 * @property {Function} getReport @property {Function} updateReport @property {Function} removeReport
 * @property {Function} todos @property {Function} addTodo @property {Function} getTodo @property {Function} assignTodo @property {Function} updateTodoText @property {Function} removeTodo
 *
 * @typedef {Object} ReportFileRepository  Paylasimlara eklenen dosyalarin kaydi ve depolamadan silinecekler kuyrugu
 * @property {Function} add @property {Function} forReports @property {Function} get @property {Function} remove
 * @property {Function} trash @property {Function} clearTrash
 *
 * @typedef {Object} ReminderRepository
 * @property {Function} list @property {Function} create @property {Function} update @property {Function} remove
 * @property {Function} markSeen  Her gun tekrarlanan hatirlatma goruldu
 * @property {Function} claimDue  Bildirim vakti gelenleri alir ve bir sonraki asamaya gecirir
 *
 * @typedef {Object} GameRepository
 * @property {Function} listFor @property {Function} get @property {Function} findActive @property {Function} create
 * @property {Function} finishedBetween  Iki kisinin bir turdeki biten oyunlari (skor)
 * @property {Function} finishedIn  Grubun biten oyunlari (skor tablosu)
 * @property {Function} findActiveSolo  Suren tek basina oyun @property {Function} soloResults  Tek basina sonuclar (istatistik)
 * @property {(game: object) => Promise<boolean>} save  Surum eskiyse false
 *
 * @typedef {Object} PrefsRepository
 * @property {(userId: string) => Promise<object>} get
 * @property {(userId: string, patch: object) => Promise<object>} merge  Alanlari birlestirir
 *
 * @typedef {Object} PasswordResetRepository
 * @property {(tokenHash: string) => Promise<{userId: string}|null>} consume  Gecerli ve kullanilmamis token'i tuketir.
 * @property {(data: {tokenHash: string, userId: string, expiresAt: Date, max: number}) => Promise<boolean>} createLimited  Son 1 saatte max'tan az baglanti varsa ekler.
 * @property {(userId: string) => Promise<void>} revokeAll  Kullanilmamis tum baglantilari kapatir.
 *
 * @typedef {Object} PasswordHasher
 * @property {(plain: string) => Promise<string>} hash
 * @property {(plain: string, hash: string) => Promise<boolean>} compare
 *
 * @typedef {Object} TokenService
 * @property {(userId: string, version: number) => string} sign
 * @property {(token: string) => {userId: string, version: number}|null} verify  Gecerliyse kullanici ve oturum surumu.
 *
 * @typedef {Object} Mailer
 * @property {(to: string, link: string) => Promise<void>} sendPasswordReset
 * @property {(to: string, code: string, purpose: string) => Promise<void>} sendCode
 * @property {(to: string, newEmail: string) => Promise<void>} sendEmailChanged  Eski adrese: hesabin e-postasi degisti
 *
 * @typedef {Object} EmailCodeRepository
 * @property {(data: {userId: string, purpose: string, codeHash: string, expiresAt: Date, cooldownMs: number, maxPerDay: number, newEmail?: string|null}) => Promise<boolean>} save  Bekleme suresi dolmadiysa ya da gunluk sinir dolduysa false.
 * @property {(data: {userId: string, purpose: string, codeHash: string, maxAttempts: number}) => Promise<{newEmail: string|null}|null>} consume  Kod dogruysa siler ve { newEmail } doner, yanlista null.
 */

export {};
