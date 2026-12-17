import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createApp } from '../src/presentation/http/app.js';
import { makeJwtTokenService } from '../src/infrastructure/security/jwtTokenService.js';
import { ValidationError } from '../src/domain/errors.js';
import { USER_RATE_LIMITS } from '../src/domain/RateLimits.js';

const tokens = makeJwtTokenService({ secret: 'test-secret-'.padEnd(40, 'x'), expiresIn: '1h' });
const USER = '11111111-1111-1111-1111-111111111111';
const auth = { Authorization: `Bearer ${tokens.sign(USER, 0)}` };

const staticDir = mkdtempSync(join(tmpdir(), 'halka-web-'));
const INLINE = "document.documentElement.dataset.theme = 'light';";
writeFileSync(join(staticDir, 'index.html'), `<!doctype html><title>halka</title><script>${INLINE}</script><script type="module" src="/a.js"></script>`);
mkdirSync(join(staticDir, 'assets'));
writeFileSync(join(staticDir, 'assets', 'index-abc123.js'), 'console.log(1)');
writeFileSync(join(staticDir, 'sw.js'), '// sw');
const loggedOut = [];

const useCases = {
  authenticate: async (t) => tokens.verify(t)?.userId ?? null,
  login: async ({ email }) => {
    if (email !== 'a@b.co') throw ValidationError('hayir');
    return { token: 't', user: { id: USER } };
  },
  getCurrentUser: async (id) => ({ id }),
  logout: async (id) => void loggedOut.push(id),
  habits: {
    create: async () => {
      throw Object.assign(new Error('fk'), { code: '23503', constraint: 'habits_user_id_fkey' });
    },
    list: async (userId) => ({ userId, habits: [] }),
    today: async () => {
      const err = new Error('invalid input syntax for type uuid');
      err.code = '22P02';
      throw err;
    },
  },
  progress: {},
  profile: {
    changePassword: async (userId) => ({ token: `yeni:${userId}` }),
    startEmailChange: async () => {},
    confirmEmailChange: async (userId) => ({ user: { id: userId, email: 'yeni@ornek.com' }, token: `yeni:${userId}` }),
  },
  circle: { poke: async () => {} },
};

let base;
let server;
let pingOk = true;
before(async () => {
  const app = createApp({
    useCases,
    staticDir,
    ping: async () => {
      if (!pingOk) throw new Error('baglanti yok');
    },
    authLimit: { windowMs: 60_000, max: 3 },
    userLimits: { ...USER_RATE_LIMITS, poke: { windowMs: 60_000, max: 3, perTarget: 2 } },
    emailTargetLimit: { windowMs: 60_000, max: 1 },
  });
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (path, opts = {}) =>
  fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...opts.headers } }).then(async (r) => ({
    status: r.status,
    headers: r.headers,
    body: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text(),
  }));

test('saglik kontrolu ve veritabani denemesi', async () => {
  assert.deepEqual((await call('/api/health')).body, { ok: true });
  assert.deepEqual((await call('/api/health?db=1')).body, { ok: true, db: true });
  pingOk = false;
  const down = await call('/api/health?db=1');
  assert.equal(down.status, 503);
  pingOk = true;
});

test('oturum: token yoksa ya da bozuksa 401', async () => {
  assert.equal((await call('/api/habits')).status, 401);
  assert.equal((await call('/api/habits', { headers: { Authorization: 'Bearer bozuk' } })).status, 401);
  const ok = await call('/api/habits', { headers: auth });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.userId, USER);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
});

test('hata eslemesi: bilinmeyen yol 404, bozuk JSON 400, pg gecersiz girdi 400', async () => {
  assert.equal((await call('/api/yok', { headers: auth })).status, 404);
  assert.equal((await call('/api/auth/login', { method: 'POST', body: '{bozuk' })).status, 400);
  const pg = await call('/api/habits/today', { headers: auth });
  assert.equal(pg.status, 400);
  assert.equal(pg.body.error, 'Geçersiz istek.');
});

test('govdesiz istek 400, silinmis hesabin tokeni 401', async () => {
  assert.equal((await call('/api/auth/login', { method: 'POST' })).status, 400);
  assert.equal((await call('/api/habits', { method: 'POST', headers: auth, body: '{}' })).status, 401);
});

test('CORS: yalnizca Capacitor kokenleri', async () => {
  const pre = await call('/api/habits', { method: 'OPTIONS', headers: { Origin: 'capacitor://localhost' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), 'capacitor://localhost');
  const evil = await call('/api/health', { headers: { Origin: 'https://kotu.site' } });
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
});

test('guvenlik basliklari', async () => {
  const r = await call('/api/health');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-powered-by'), null);
});

test('web arayuzu: SPA yonlendirmeleri index.htmle duser', async () => {
  const r = await call('/aliskanlik/123');
  assert.equal(r.status, 200);
  assert.match(r.body, /halka/);
});

test('giris denemeleri sinirlanir (en son calisir)', async () => {
  const body = JSON.stringify({ email: 'x@y.co', password: 'p' });
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await call('/api/auth/login', { method: 'POST', body })).status);
  // sinir 3: dorduncu deneme reddedilir (bozuk JSON govde okunurken elendigi icin sayilmaz)
  assert.equal(statuses.at(-1), 429);
});

test('durtme kullanici ve hedef basina sinirlanir', async () => {
  const poke = (to) => call('/api/circle/poke', { method: 'POST', headers: auth, body: JSON.stringify({ to }) });
  assert.equal((await poke('x')).status, 200);
  assert.equal((await poke('x')).status, 200);
  const third = await poke('x');
  assert.equal(third.status, 429); // ayni arkadasa 2 sinir
  assert.match(third.body.error, /Çok sık/);
  assert.equal((await poke('y')).status, 200); // baska arkadas: toplam 3. hak
  assert.equal((await poke('z')).status, 429); // toplam sinir doldu
});

test('sifre degistirme yeni oturum anahtarini dondurur', async () => {
  const r = await call('/api/profile/password', { method: 'POST', headers: auth, body: JSON.stringify({ current: 'a', next: 'b' }) });
  assert.equal(r.status, 200);
  assert.equal(r.body.token, `yeni:${USER}`);
});

test('e-posta degisikligi: ayni yeni adrese sinir, onay yeni oturum anahtarini dondurur', async () => {
  const start = (email) => call('/api/profile/email', { method: 'POST', headers: auth, body: JSON.stringify({ email, password: 'x' }) });
  assert.equal((await start('hedef@ornek.com')).status, 200);
  assert.equal((await start(' HEDEF@ornek.com ')).status, 429); // ayni adres, buyuk harf ve bosluk farki sayilmaz
  assert.equal((await start('baska@ornek.com')).status, 200);
  assert.equal((await call('/api/profile/email', { method: 'POST', body: '{}' })).status, 401);
  const r = await call('/api/profile/email/confirm', { method: 'POST', headers: auth, body: JSON.stringify({ code: '123456' }) });
  assert.equal(r.status, 200);
  assert.equal(r.body.token, `yeni:${USER}`);
  assert.equal(r.body.user.email, 'yeni@ornek.com');
});

test('cikis: oturumlu istek sunucuda oturumu kapatir, oturumsuz istek 401', async () => {
  assert.equal((await call('/api/auth/logout', { method: 'POST' })).status, 401);
  const r = await call('/api/auth/logout', { method: 'POST', headers: auth });
  assert.equal(r.status, 204);
  assert.deepEqual(loggedOut, [USER]);
});

test('guvenlik basliklari: CSP satir ici tema betigine yalnizca ozetiyle izin verir, HSTS var', async () => {
  const page = await call('/giris');
  const csp = page.headers.get('content-security-policy');
  const hash = createHash('sha256').update(INLINE).digest('base64');
  assert.ok(csp.includes(`script-src 'self' 'sha256-${hash}'`), csp);
  assert.equal(/script-src[^;]*'unsafe-inline'/.test(csp), false);
  assert.equal(csp.includes('apple'), false); // Apple ile giris kaldirildi: dis kaynak yok
  assert.ok(csp.includes("frame-src 'none'"), csp);
  for (const d of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"]) assert.ok(csp.includes(d), d);
  assert.match(page.headers.get('strict-transport-security'), /^max-age=\d+/);
  // API cevaplarinda da ayni basliklar
  const api = await call('/api/health');
  assert.ok(api.headers.get('content-security-policy'));
  assert.ok(api.headers.get('strict-transport-security'));
});

test('onbellek: adi ozetli /assets dosyalari bir yil degismez, digerleri kisa sure saklanir', async () => {
  const asset = await call('/assets/index-abc123.js');
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('cache-control'), /max-age=31536000.*immutable/);
  const sw = await call('/sw.js');
  assert.equal(sw.headers.get('cache-control'), 'public, max-age=3600');
  // Olmayan bir asset uzun sure saklanmamali (eski surumden kalan istek index.html'e duser)
  const missing = await call('/assets/yok.js');
  assert.doesNotMatch(missing.headers.get('cache-control') ?? '', /immutable/);
});
