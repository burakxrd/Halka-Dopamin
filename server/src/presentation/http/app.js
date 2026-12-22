import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import { makeAuthRoutes } from './authRoutes.js';
import { makeCravingRoutes } from './cravingRoutes.js';
import { makeFocusRoutes } from './focusRoutes.js';
import { makeFocusTestRoutes } from './focusTestRoutes.js';
import { makeHabitRoutes } from './habitRoutes.js';
import { makeProgressRoutes } from './progressRoutes.js';
import { makeProfileRoutes } from './profileRoutes.js';
import { makeCircleRoutes } from './circleRoutes.js';
import { makeClassRoutes } from './classRoutes.js';
import { makePackageRoutes } from './packageRoutes.js';
import { makeGameRoutes } from './gameRoutes.js';
import { makeSafetyRoutes } from './safetyRoutes.js';
import { makeReminderRoutes } from './reminderRoutes.js';
import { makePaymentRoutes } from './paymentRoutes.js';
import { makePushRoutes } from './pushRoutes.js';
import { makeRequireAuth } from './requireAuth.js';
import { makeRateLimit, makeUserRateLimit } from './rateLimit.js';
import { LOGIN_EMAIL_LIMIT, NEW_EMAIL_TARGET_LIMIT, USER_RATE_LIMITS } from '../../domain/RateLimits.js';
import { makeClientIpCheck } from './clientIp.js';
import { errorHandler } from './errorHandler.js';
import { makeSecurityHeaders } from './securityHeaders.js';

/**
 * @param {object} o
 * @param {object} o.useCases
 * @param {() => Promise<void>} [o.ping]  Veritabani erisilebilir mi (saglik kontrolu icin)
 * @param {string} [o.staticDir]  Derlenmis web arayuzu (web/dist); varsa ayni sunucudan sunulur
 * @param {boolean|number|string} [o.trustProxy]  Sunucu bir vekilin (Render, Railway, Nginx) arkasindaysa
 * @param {object} [o.push]  Bildirim gonderici (publicKey icin)
 * @param {object} [o.pushSubscriptions]
 * @param {{windowMs: number, max: number}} [o.authLimit]
 * @param {object} [o.userLimits]  Kullanici basina sinirlar (varsayilan: domain/RateLimits.js)
 * @param {(msg: string) => void} [o.warn]  Yapilandirma uyarilari (varsayilan: console.warn)
 */
export const createApp = ({ useCases, ping, staticDir, trustProxy, push, pushSubscriptions, authLimit = { windowMs: 15 * 60_000, max: 20 }, userLimits = USER_RATE_LIMITS, emailTargetLimit = NEW_EMAIL_TARGET_LIMIT, warn }) => {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy !== undefined && trustProxy !== false) app.set('trust proxy', trustProxy);

  app.use(makeClientIpCheck({ warn })); // IP sinirlari gercek istemci IP'sini goruyor mu
  app.use(makeSecurityHeaders({ staticDir })); // CSP, HSTS ve digerleri (bkz. securityHeaders.js)
  // Profil fotografi istemcide kucultulur; yalnizca bu adres icin daha buyuk govde kabul edilir
  app.use('/api/profile/avatar', express.json({ limit: '256kb' }));
  // Ortak proje paylasimi (yeni ya da duzenleme) fotografla gelebilir
  app.use(/^\/api\/circle\/activities\/[^/]+\/reports(\/[^/]+)?$/, express.json({ limit: '640kb' }));
  app.use(express.json({ limit: '20kb' }));
  app.use((req, _res, next) => {
    req.body ??= {}; // govdesiz istek 500 degil, dogrulama hatasi versin
    next();
  });

  // Android/iPhone uygulamasi (Capacitor) web gorunumunden istek atar; yalnizca bu kokenlere izin verilir
  const NATIVE_ORIGINS = ['https://localhost', 'capacitor://localhost'];
  app.use('/api', (req, res, next) => {
    if (!NATIVE_ORIGINS.includes(req.headers.origin)) return next();
    res.set({
      'Access-Control-Allow-Origin': req.headers.origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // kisisel veri; vekiller ve tarayici saklamasin
    next();
  });

  const limit = makeRateLimit(authLimit);
  // ?db=1 ile veritabani baglantisi da denenir (Supabase'i bagladiktan sonra kontrol icin).
  // Duz kontrol (docker saglik kontrolu) sinirsiz; veritabanina giden deneme IP basina sinirli.
  const dbProbeLimit = (req, res, next) => (req.query.db === undefined ? next() : limit(req, res, next));
  app.get('/api/health', dbProbeLimit, async (req, res) => {
    if (req.query.db === undefined || !ping) return res.json({ ok: true });
    try {
      await ping();
      res.json({ ok: true, db: true });
    } catch (err) {
      console.error('Saglik kontrolu:', err.message); // ayrinti disariya verilmez
      res.status(503).json({ ok: false, db: false });
    }
  });

  const requireAuth = makeRequireAuth(useCases.authenticate);
  // Kullanici basina sinirlar; durtme ve destekte ayni arkadasa ayrica dar sinir
  const toFriend = (req) => req.body.to;
  const userLimit = (name, target) => makeUserRateLimit({ ...userLimits[name], target });
  const limits = {
    poke: userLimit('poke', toFriend),
    support: userLimit('support', toFriend),
    // Kendine rol ya da is almak bildirim gondermez: yalnizca genel sinira girer
    projectRole: userLimit('projectAssign', (req) => (req.params.uid === req.userId ? undefined : req.params.uid)),
    projectAssign: userLimit('projectAssign', (req) => (req.body.to === req.userId ? undefined : req.body.to)),
    export: userLimit('export'),
    invite: userLimit('invite'),
    inviteTry: userLimit('inviteTry'),
    licenseTry: userLimit('licenseTry'),
    complaint: userLimit('complaint', (req) => req.body.reportId ?? req.body.userId),
    blockWrite: userLimit('blockWrite', (req) => req.params.uid),
    circleWrite: userLimit('circleWrite'),
    pokeHide: userLimit('pokeHide'),
    reportCreate: userLimit('reportCreate'),
    fileUpload: userLimit('fileUpload'),
    remind: userLimit('remind'),
    fileOpen: userLimit('fileOpen'),
    reminderWrite: userLimit('reminderWrite'),
    paymentWrite: userLimit('paymentWrite'),
    habitLog: userLimit('habitLog'),
    habitWrite: userLimit('habitWrite'),
    cravingWrite: userLimit('cravingWrite'),
    focusWrite: userLimit('focusWrite'),
    focusTestWrite: userLimit('focusTestWrite'),
    gameCreate: userLimit('gameCreate'),
    gameMove: userLimit('gameMove'),
    pushSubscribe: userLimit('pushSubscribe'),
    passwordConfirm: userLimit('passwordConfirm'),
    logout: userLimit('logout'),
    profileEdit: userLimit('profileEdit'),
    twoFactor: userLimit('twoFactor'),
    // E-posta degisikliginde yeni adres basina (kullanicidan ve IP'den bagimsiz) sinir
    emailTarget: makeRateLimit({ ...emailTargetLimit, scope: 'email-change-target', key: (req) => String(req.body.email ?? '').trim().toLowerCase() }),
  };
  // Giris ve kayit: IP sinirinin yaninda ayni e-postaya gelen sifre denemeleri de sayilir (dagitik sifre tahmini).
  // Kayit da kayitli e-postada sifreyi karsilastirdigi icin iki rota tek sayac paylasir.
  const loginEmail = makeRateLimit({ ...LOGIN_EMAIL_LIMIT, scope: 'password-by-email', key: (req) => String(req.body.email ?? '').trim().toLowerCase() });
  app.use('/api/auth', makeAuthRoutes({ useCases, requireAuth, limit, loginEmail, logoutLimit: limits.logout }));
  app.use('/api/cravings', requireAuth, makeCravingRoutes({ useCases, limits }));
  app.use('/api/focus', requireAuth, makeFocusRoutes({ useCases, limits }));
  app.use('/api/focus-tests', requireAuth, makeFocusTestRoutes({ useCases, limits }));
  app.use('/api/circle', requireAuth, makeCircleRoutes({ circle: useCases.circle, activities: useCases.activities, limit, limits }));
  if (useCases.packages) app.use('/api/packages', requireAuth, makePackageRoutes({ packages: useCases.packages, limit, limits }));
  if (useCases.classes) app.use('/api/classes', requireAuth, makeClassRoutes({ classes: useCases.classes, limit, limits }));
  if (useCases.safety) app.use('/api/safety', requireAuth, makeSafetyRoutes({ safety: useCases.safety, limits }));
  app.use('/api/games', requireAuth, makeGameRoutes({ games: useCases.games, limits }));
  app.use('/api/profile', requireAuth, makeProfileRoutes({ profile: useCases.profile, twoFactor: useCases.twoFactor, limit, limits }));
  if (push && pushSubscriptions) app.use('/api/push', requireAuth, makePushRoutes({ push, subscriptions: pushSubscriptions, limits }));
  app.use('/api/reminders', requireAuth, makeReminderRoutes({ reminders: useCases.reminders, limits }));
  app.use('/api/payments', requireAuth, makePaymentRoutes({ payments: useCases.payments, limits }));
  app.use('/api/progress', requireAuth, makeProgressRoutes({ progress: useCases.progress }));
  app.use('/api', requireAuth, makeHabitRoutes({ habits: useCases.habits, limits }));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Bulunamadı.' }));

  // Uretimde: web arayuzu ayni adresten sunulur; React yonlendirmeleri icin bilinmeyen yollar index.html'e duser
  if (staticDir && existsSync(join(staticDir, 'index.html'))) {
    // Vite /assets altindaki dosyalarin adina icerik ozeti koyar: ad degismeden icerik degismez, bir yil saklanabilir
    app.use('/assets', express.static(join(staticDir, 'assets'), { index: false, maxAge: '1y', immutable: true }));
    app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(join(staticDir, 'index.html')));
  }

  app.use(errorHandler);
  return app;
};
