// Kayit: oturum e-postaya gelen kod girilince acilir; cevap e-postanin kayitli olup olmadigini ele vermez
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRegister } from '../src/application/auth/register.js';
import { DomainError } from '../src/domain/errors.js';
import { LOGIN_EMAIL_LIMIT } from '../src/domain/RateLimits.js';
import { createApp } from '../src/presentation/http/app.js';
import { fakeHasher, fakeTokens, flushBackground, makeEmailCodes, makeMailer, makeResets, makeUsers, signUp, withTwoFactor } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const WRONG_CODE = /Kod hatalı/;

function setup() {
  return withTwoFactor({ users: makeUsers(), resets: makeResets(), emailCodes: makeEmailCodes(), mailer: makeMailer(), hasher: fakeHasher, tokens: fakeTokens, appUrl: 'http://app' });
}
const codesTo = (d, to) => d.mailer.codes.filter((c) => c.to === to);

test('kayit: oturum degil bilet verir; kod e-postaya gider, kodla oturum acilir', async () => {
  const d = setup();
  const r = await makeRegister(d)({ name: 'Ayşe', email: 'Ayse@Ornek.com', password: 'gizli-sifre' });
  assert.ok(!('token' in r) && !('user' in r));
  assert.deepEqual(r.twoFactor.methods, ['email']);
  assert.equal(r.twoFactor.email, 'a***@o***.com');

  await flushBackground();
  const [sent] = codesTo(d, 'ayse@ornek.com');
  assert.equal(sent.purpose, 'login');

  await assert.rejects(d.twoFactor.verify({ ticket: r.twoFactor.ticket, method: 'email', code: '000000' }), WRONG_CODE);
  const s = await d.twoFactor.verify({ ticket: r.twoFactor.ticket, method: 'email', code: sent.code });
  assert.equal(s.user.email, 'ayse@ornek.com');
  assert.equal(s.token, `token:${s.user.id}:0`);
});

test('kayit: kayitli e-posta + baska sifre ayni cevabi verir, hesap acilmaz, e-posta gitmez, kod hep "hatali"', async () => {
  const d = setup();
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  const mails = d.mailer.codes.length;
  const users = d.users.rows.size;

  const r = await makeRegister(d)({ name: 'Saldırgan', email: 'ECE@ornek.com', password: 'baska-sifre' });
  assert.deepEqual(Object.keys(r), ['twoFactor']);
  assert.deepEqual(r.twoFactor.methods, ['email']);
  assert.equal(r.twoFactor.email, 'e***@o***.com');
  await flushBackground();
  assert.equal(d.mailer.codes.length, mails);
  assert.equal(d.users.rows.size, users);
  assert.equal(d.users.rows.get(user.id).name, 'Ece');

  // Sahte bilet gercek yeni kayit biletiyle ayni hatalari verir; e-posta hic gitmez
  const real = await makeRegister(d)({ name: 'Yeni', email: 'yeni@ornek.com', password: 'gizli-sifre' });
  await flushBackground();
  const sentReal = d.mailer.codes.length;
  for (const t of [r.twoFactor.ticket, real.twoFactor.ticket]) {
    await assert.rejects(d.twoFactor.verify({ ticket: t, method: 'email', code: '123456' }), WRONG_CODE);
    await assert.rejects(d.twoFactor.verify({ ticket: t, method: 'totp', code: '123456' }), /kullanılamıyor/);
    await assert.rejects(d.twoFactor.sendEmail({ ticket: t }), code('TOO_MANY')); // ikisinde de bir dakika bekleme
  }
  await flushBackground();
  assert.equal(d.mailer.codes.length, sentReal);
  assert.equal(codesTo(d, 'ece@ornek.com').length, 1); // yalnizca Ece'nin kendi kaydindaki kod
});

test('kayit: ayni e-posta ve ayni sifreyle tekrar kayit girise doner (kod yarida kalan kayda gelir)', async () => {
  const d = setup();
  await makeRegister(d)({ name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await flushBackground();
  const users = d.users.rows.size;

  // Ilk kod kullanilmadan ikinci kayit: hesap ikinci kez acilmaz, gecerli kod ayni hesaba aittir
  const again = await makeRegister(d)({ name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await flushBackground();
  assert.equal(d.users.rows.size, users);
  const sent = codesTo(d, 'ece@ornek.com').at(-1);
  const s = await d.twoFactor.verify({ ticket: again.twoFactor.ticket, method: 'email', code: sent.code });
  assert.equal(s.user.name, 'Ece');
});

test('kayit: gecersiz girdi yine hemen ValidationError; tekrar kayit ConflictError vermez', async () => {
  const d = setup();
  const register = makeRegister(d);
  await assert.rejects(register({ name: 'B', email: 'b@ornek.com', password: 'kisa' }), code('VALIDATION'));
  await assert.rejects(register({ name: 'B', email: 'gecersiz', password: 'gizli-sifre' }), code('VALIDATION'));
  await register({ name: 'B', email: 'b@ornek.com', password: 'gizli-sifre' });
  await register({ name: 'B', email: 'b@ornek.com', password: 'gizli-sifre-2' }); // CONFLICT yok
});

test('kayit: cevap en erken sabit sureden sonra doner (hesap var/yok sureden anlasilmasin)', async () => {
  const d = setup();
  const waits = [];
  const register = makeRegister({ ...d, registerMinMs: 900, sleep: async (ms) => void waits.push(ms) });
  await register({ name: 'A', email: 'a@ornek.com', password: 'gizli-sifre' });
  await register({ name: 'A', email: 'a@ornek.com', password: 'baska-sifre' });
  assert.equal(waits.length, 2);
  assert.ok(waits.every((ms) => ms > 0 && ms <= 900));
});

test('HTTP: kayit 201 ve bilet doner; kayit ve giris ayni e-posta sayacini paylasir (sifre tahmini kayittan da sinirli)', async () => {
  const app = createApp({
    useCases: { register: async () => ({ twoFactor: { ticket: 't' } }), login: async () => ({ twoFactor: { ticket: 't' } }) },
    authLimit: { windowMs: 60_000, max: 1000 },
  });
  const server = await new Promise((r) => {
    const x = app.listen(0, '127.0.0.1', () => r(x));
  });
  const post = (p, body) =>
    fetch(`http://127.0.0.1:${server.address().port}/api/auth${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const first = await post('/register', { email: 'ece@ornek.com' });
    assert.equal(first.status, 201);
    assert.deepEqual(await first.json(), { twoFactor: { ticket: 't' } });
    for (let i = 1; i < LOGIN_EMAIL_LIMIT.max; i++) assert.equal((await post('/register', { email: 'Ece@ornek.com' })).status, 201);
    assert.equal((await post('/login', { email: 'ece@ornek.com' })).status, 429);
    assert.equal((await post('/register', { email: 'baska@ornek.com' })).status, 201);
  } finally {
    server.close();
  }
});

test('kayit: ayni anda iki kayitta tekil e-posta ihlali 409 degil ayni cevap (yaris hesap varligini ele vermesin)', async () => {
  const d = setup();
  const raced = { ...d, users: { ...d.users, findByEmail: async () => null, create: async () => Promise.reject(Object.assign(new Error('duplicate key'), { code: '23505' })) } };
  const r = await makeRegister(raced)({ name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  assert.deepEqual(r.twoFactor.methods, ['email']);
  assert.equal(r.twoFactor.email, 'e***@o***.com');
  await assert.rejects(d.twoFactor.verify({ ticket: r.twoFactor.ticket, method: 'email', code: '123456' }), WRONG_CODE);

  // Baska veritabani hatalari yutulmaz
  const broken = { ...d, users: { ...d.users, findByEmail: async () => null, create: async () => Promise.reject(new Error('baglanti koptu')) } };
  await assert.rejects(makeRegister(broken)({ name: 'Ece', email: 'x@ornek.com', password: 'gizli-sifre' }), /baglanti koptu/);
});
