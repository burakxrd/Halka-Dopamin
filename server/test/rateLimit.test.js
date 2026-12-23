// Kullanici basina istek siniri: ayni kullanici N kez gecer, N+1'de 429 alir;
// hedefli sinirda (durtme, destek) ayni kisiye ayri, daha dar bir sinir uygulanir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRateLimit, makeUserRateLimit } from '../src/presentation/http/rateLimit.js';
import { LOGIN_EMAIL_LIMIT, USER_RATE_LIMITS } from '../src/domain/RateLimits.js';

const run = (mw, req) => {
  try {
    let passed = false;
    mw({ ip: '1.1.1.1', baseUrl: '/api/x', path: '/', route: { path: '/' }, body: {}, ...req }, {}, () => (passed = true));
    return passed ? 200 : 0;
  } catch (err) {
    return err.code === 'TOO_MANY' ? 429 : 500;
  }
};

test('kullanici siniri: N istek gecer, N+1 reddedilir, baska kullanici etkilenmez', () => {
  let t = 0;
  const mw = makeUserRateLimit({ windowMs: 1000, max: 2, now: () => t });
  assert.equal(run(mw, { userId: 'a' }), 200);
  assert.equal(run(mw, { userId: 'a' }), 200);
  assert.equal(run(mw, { userId: 'a' }), 429);
  // ayni IP'den gelen baska kullanici kendi sayacini kullanir
  assert.equal(run(mw, { userId: 'b' }), 200);
  // pencere dolunca sayac sifirlanir
  t = 1000;
  assert.equal(run(mw, { userId: 'a' }), 200);
});

test('hedefli sinir: ayni kisiye perTarget, toplamda max', () => {
  const mw = makeUserRateLimit({ windowMs: 1000, max: 3, perTarget: 1, target: (req) => req.body.to, now: () => 0 });
  assert.equal(run(mw, { userId: 'a', body: { to: 'x' } }), 200);
  assert.equal(run(mw, { userId: 'a', body: { to: 'x' } }), 429);
  assert.equal(run(mw, { userId: 'a', body: { to: 'y' } }), 200);
  assert.equal(run(mw, { userId: 'a', body: { to: 'z' } }), 200);
  // toplam 3 hak doldu (hedef sinirina takilan istek toplami tuketmez)
  assert.equal(run(mw, { userId: 'a', body: { to: 'w' } }), 429);
});

test('hedef anahtarli sinir: ayni e-postaya farkli IP lerden gelen denemeler birlikte sayilir', () => {
  const mw = makeRateLimit({ windowMs: 1000, max: 2, key: (req) => String(req.body.email ?? '').trim().toLowerCase(), now: () => 0 });
  assert.equal(run(mw, { ip: '1.1.1.1', body: { email: 'Ece@Ornek.com' } }), 200);
  assert.equal(run(mw, { ip: '2.2.2.2', body: { email: 'ece@ornek.com ' } }), 200);
  assert.equal(run(mw, { ip: '3.3.3.3', body: { email: 'ece@ornek.com' } }), 429);
  assert.equal(run(mw, { ip: '3.3.3.3', body: { email: 'baska@ornek.com' } }), 200);
});

// Express rotalari buyuk/kucuk harf ayirmaz: /API/x ile /api/x ayni uca gider, sayaci da ayni olmali
test('sinir: adresin buyuk/kucuk harfini degistirmek yeni hak vermez', () => {
  const byIp = makeRateLimit({ windowMs: 1000, max: 2, now: () => 0 });
  assert.equal(run(byIp, { baseUrl: '/api/auth' }), 200);
  assert.equal(run(byIp, { baseUrl: '/API/auth' }), 200);
  assert.equal(run(byIp, { baseUrl: '/Api/Auth' }), 429);

  const byUser = makeUserRateLimit({ windowMs: 1000, max: 3, perTarget: 1, target: (req) => req.body.to, now: () => 0 });
  assert.equal(run(byUser, { userId: 'a', baseUrl: '/api/circle', body: { to: 'x' } }), 200);
  assert.equal(run(byUser, { userId: 'a', baseUrl: '/API/circle', body: { to: 'x' } }), 429); // ayni kisi
  assert.equal(run(byUser, { userId: 'a', baseUrl: '/api/CIRCLE', body: { to: 'y' } }), 200);
  assert.equal(run(byUser, { userId: 'a', baseUrl: '/Api/Circle', body: { to: 'z' } }), 200);
  assert.equal(run(byUser, { userId: 'a', baseUrl: '/api/circlE', body: { to: 'w' } }), 429); // toplam
});

test('sinirlar tanimli ve makul', () => {
  for (const name of ['poke', 'support', 'export', 'invite', 'inviteTry', 'circleWrite', 'pokeHide', 'reportCreate', 'habitLog', 'habitWrite', 'cravingWrite', 'focusWrite', 'focusTestWrite', 'gameCreate', 'gameMove', 'pushSubscribe', 'passwordConfirm', 'profileEdit']) {
    const l = USER_RATE_LIMITS[name];
    assert.ok(l && l.windowMs > 0 && l.max > 0, name);
    if (l.perTarget) assert.ok(l.perTarget < l.max, name);
  }
  assert.ok(LOGIN_EMAIL_LIMIT.max > 0 && LOGIN_EMAIL_LIMIT.windowMs > 0);
});
