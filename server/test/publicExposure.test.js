// Site Cloudflare Access olmadan herkese acildiginda gereken sertlestirmeler:
// veritabani saglik denemesine sinir, istemci IP'si uyarisi,
// JWT algoritmasinin sabitlenmesi ve Apple anahtar listesinin istekle zorla cekilememesi
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/presentation/http/app.js';
import { isLocalAddress } from '../src/presentation/http/clientIp.js';
import { makeJwtTokenService } from '../src/infrastructure/security/jwtTokenService.js';
import { makeAppleIdentityVerifier } from '../src/infrastructure/security/appleIdentityVerifier.js';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const warnings = [];
let base;
let server;
before(async () => {
  const app = createApp({
    useCases: {
      authenticate: async () => null,
    },
    ping: async () => {},
    authLimit: { windowMs: 60_000, max: 3 },
    warn: (msg) => warnings.push(msg),
  });
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...opts.headers } });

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

test('Apple: anahtar listesi cekilirken gelen istekler ayni cekimi bekler', async () => {
  const realFetch = globalThis.fetch;
  const { generateKeyPairSync } = await import('node:crypto');
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' };
  let fetches = 0;
  globalThis.fetch = async () => {
    fetches++;
    await new Promise((r) => setTimeout(r, 20)); // yavas cevap
    return { ok: true, json: async () => ({ keys: [jwk] }) };
  };
  try {
    const apple = makeAppleIdentityVerifier({ clientId: 'app' });
    const token = jwt.sign({ nonce: 'n', sub: 's1' }, privateKey, { algorithm: 'RS256', keyid: 'k1', issuer: 'https://appleid.apple.com', audience: 'app' });
    const [a, b] = await Promise.all([apple.verify(token, 'n'), apple.verify(token, 'n')]);
    assert.equal(a.sub, 's1');
    assert.equal(b.sub, 's1');
    assert.equal(fetches, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});
