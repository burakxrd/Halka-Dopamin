// Site Cloudflare Access olmadan herkese acildiginda gereken sertlestirmeler:
// kayit icin gunluk IP siniri, veritabani saglik denemesine sinir, istemci IP'si uyarisi,
// JWT algoritmasinin sabitlenmesi ve Apple anahtar listesinin istekle zorla cekilememesi
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/presentation/http/app.js';
import { isLocalAddress } from '../src/presentation/http/clientIp.js';
import { makeJwtTokenService } from '../src/infrastructure/security/jwtTokenService.js';
import { makeAppleIdentityVerifier } from '../src/infrastructure/security/appleIdentityVerifier.js';
import { REGISTER_IP_DAILY_LIMIT } from '../src/domain/RateLimits.js';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const warnings = [];
let base;
let server;
before(async () => {
  const app = createApp({
    useCases: {
      authenticate: async () => null,
      register: async () => ({ token: 't', user: {} }),
    },
    ping: async () => {},
    authLimit: { windowMs: 60_000, max: 3 },
    registerLimit: { windowMs: 60_000, max: 2 },
    warn: (msg) => warnings.push(msg),
  });
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...opts.headers } });
const register = () => call('/api/auth/register', { method: 'POST', body: JSON.stringify({ name: 'A', email: 'a@b.co', password: 'gizli-sifre' }) });

test('kayit: ayni IP den gunluk sinirin ustu 429', async () => {
  assert.equal((await register()).status, 201);
  assert.equal((await register()).status, 201);
  assert.equal((await register()).status, 429);
});

test('kayit icin gunluk IP siniri tanimli ve makul', () => {
  assert.equal(REGISTER_IP_DAILY_LIMIT.windowMs, 24 * 60 * 60_000);
  assert.ok(REGISTER_IP_DAILY_LIMIT.max >= 5 && REGISTER_IP_DAILY_LIMIT.max <= 20);
});

test('saglik: veritabani denemesi IP basina sinirli, duz kontrol (docker) hic sinirlanmaz', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await call('/api/health?db=1')).status, 200);
  assert.equal((await call('/api/health?db=1')).status, 429);
  for (let i = 0; i < 5; i++) assert.equal((await call('/api/health')).status, 200);
});

test('istemci IP si: vekilden gelen istek yerel IP ile gorunuyorsa bir kez uyarilir', async () => {
  const before = warnings.length;
  await call('/api/health'); // vekilsiz istek (docker saglik kontrolu): uyari yok
  assert.equal(warnings.length, before);
  await call('/api/health', { headers: { 'X-Forwarded-For': '198.51.100.9' } });
  await call('/api/health', { headers: { 'X-Forwarded-For': '198.51.100.9' } });
  assert.equal(warnings.length, before + 1);
  assert.match(warnings.at(-1), /TRUST_PROXY/);
});

test('yerel/ozel adres tanima', () => {
  for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '10.0.0.4', '172.17.0.1', '192.168.1.5', 'fd00::1']) assert.ok(isLocalAddress(ip), ip);
  for (const ip of ['198.51.100.9', '203.0.113.7', '172.32.0.1', '2001:db8::1']) assert.ok(!isLocalAddress(ip), ip);
});

test('JWT: yalnizca HS256 kabul edilir', () => {
  const svc = makeJwtTokenService({ secret: SECRET, expiresIn: '1h' });
  assert.equal(svc.verify(svc.sign('u1', 0))?.userId, 'u1');
  const hs512 = jwt.sign({ v: 0 }, SECRET, { subject: 'u1', algorithm: 'HS512' });
  assert.equal(svc.verify(hs512), null);
});

test('Apple: bilinmeyen anahtar kimligi her istekte Apple a yeniden istek attirmaz', async () => {
  const realFetch = globalThis.fetch;
  let fetches = 0;
  globalThis.fetch = async () => {
    fetches++;
    return { ok: true, json: async () => ({ keys: [] }) };
  };
  try {
    let t = 0;
    const apple = makeAppleIdentityVerifier({ clientId: 'app', now: () => t });
    const fake = (kid) => jwt.sign({}, 'x', { header: { kid, alg: 'HS256' } });
    await assert.rejects(apple.verify(fake('k1'), 'n'));
    await assert.rejects(apple.verify(fake('k2'), 'n'));
    await assert.rejects(apple.verify(fake('k3'), 'n'));
    assert.equal(fetches, 1);
    t += 61_000; // bir dakika sonra yeni anahtar yayinlanmis olabilir: tekrar bakilir
    await assert.rejects(apple.verify(fake('k4'), 'n'));
    assert.equal(fetches, 2);
  } finally {
    globalThis.fetch = realFetch;
  }
});
