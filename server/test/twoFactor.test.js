// Iki adimli giris: e-posta kodu her zaman, dogrulama uygulamasi (TOTP) isteyene ek yol
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Totp, TOTP_MAX_FAILURES, base32Decode, base32Encode, totpAt } from '../src/domain/Totp.js';
import { makeLogin } from '../src/application/auth/login.js';
import { makeAuthenticate } from '../src/application/auth/authenticate.js';
import { makeRequestPasswordReset, makeResetPassword } from '../src/application/auth/passwordReset.js';
import { maskEmail } from '../src/application/auth/twoFactor.js';
import { makeProfileUseCases } from '../src/application/profile/profileUseCases.js';
import { makeSecretBox } from '../src/infrastructure/security/secretBox.js';
import { createApp } from '../src/presentation/http/app.js';
import { DomainError } from '../src/domain/errors.js';
import { TZ, fakeHasher, fakeTokens, makeEmailCodes, makeHabits, makeMailer, makeResets, makeUsers, withTwoFactor, signUp } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const EMAIL = 'ece@ornek.com';
const PASS = 'gizli-sifre';

function setup() {
  const clock = { t: 1_765_000_000_000 };
  const d = withTwoFactor(
    { users: makeUsers(), resets: makeResets(), emailCodes: makeEmailCodes(), mailer: makeMailer(), hasher: fakeHasher, tokens: fakeTokens, appUrl: 'http://app' },
    { now: () => clock.t },
  );
  const profile = makeProfileUseCases({ ...d, habits: makeHabits(), circles: { membershipOf: async () => null }, timezone: TZ });
  return { d, clock, profile, login: makeLogin(d), authenticate: makeAuthenticate(d) };
}
const lastCode = (d, purpose) => d.mailer.codes.filter((c) => c.purpose === purpose).at(-1)?.code;
const appCode = (secret, ms) => totpAt(secret, Totp.stepAt(ms));

// Kullaniciyi kaydedip dogrulama uygulamasini baglar; uygulamanin anahtarini doner
async function withApp(s) {
  const { user } = await signUp(s.d, { name: 'Ece', email: EMAIL, password: PASS });
  const { secret, uri } = await s.d.twoFactor.startTotp(user.id, { password: PASS });
  assert.match(uri, /^otpauth:\/\/totp\/Halka%3Aece%40ornek\.com\?secret=[A-Z2-7]+&issuer=Halka/);
  await s.d.twoFactor.confirmTotp(user.id, { code: appCode(secret, s.clock.t) });
  s.clock.t += 30_000; // onaylarken kullanilan kod girişte tekrar kullanilamaz
  return { user, secret };
}

test('TOTP: RFC 6238 test vektorleri (SHA-1, son 6 hane)', () => {
  const secret = base32Encode(Buffer.from('12345678901234567890'));
  for (const [sec, want] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [2000000000, '279037']]) {
    assert.equal(totpAt(secret, Math.floor(sec / 30)), want, `T=${sec}`);
  }
  assert.equal(base32Decode(secret).toString(), '12345678901234567890');
  assert.equal(Totp.newSecret().length, 32); // 160 bit
});

test('TOTP: bir onceki/sonraki adim kabul, daha eskisi ve kullanilmis adim reddedilir', () => {
  const secret = Totp.newSecret();
  const t = 1_765_000_000_000;
  const step = Totp.stepAt(t);
  assert.equal(Totp.match(secret, totpAt(secret, step - 1), t), step - 1);
  assert.equal(Totp.match(secret, totpAt(secret, step + 1), t), step + 1);
  assert.equal(Totp.match(secret, totpAt(secret, step - 2), t), null);
  assert.equal(Totp.match(secret, totpAt(secret, step), t, step), null); // ayni adim ikinci kez
  assert.equal(Totp.match(secret, '12345', t), null);
});

test('giris: dogru sifre oturum degil bilet verir, kod e-postaya gider, bilet oturum yerine gecmez', async () => {
  const s = setup();
  const { user } = await signUp(s.d, { name: 'Ece', email: EMAIL, password: PASS });
  const r = await s.login({ email: EMAIL, password: PASS });
  assert.equal(r.token, undefined);
  assert.deepEqual(r.twoFactor.methods, ['email']);
  assert.equal(r.twoFactor.email, 'e***@o***.com');
  assert.equal(await s.authenticate(r.twoFactor.ticket), null);

  await assert.rejects(s.d.twoFactor.verify({ ticket: r.twoFactor.ticket, method: 'email', code: '000000' }), code('VALIDATION'));
  const ok = await s.d.twoFactor.verify({ ticket: r.twoFactor.ticket, method: 'email', code: lastCode(s.d, 'login') });
  assert.equal(await s.authenticate(ok.token), user.id);
  // Kod tek kullanimlik
  await assert.rejects(s.d.twoFactor.verify({ ticket: r.twoFactor.ticket, method: 'email', code: lastCode(s.d, 'login') }), code('VALIDATION'));
  // Sahte ya da oturum anahtariyla bilet olmaz
  await assert.rejects(s.d.twoFactor.verify({ ticket: ok.token, method: 'email', code: '123456' }), code('UNAUTHORIZED'));
});

test('giris: sifre bu arada degisirse bilet gecersiz; sifirlama ikinci adimi atlatmaz', async () => {
  const s = setup();
  await signUp(s.d, { name: 'Ece', email: EMAIL, password: PASS });
  const { twoFactor } = await s.login({ email: EMAIL, password: PASS });
  await makeRequestPasswordReset(s.d)({ email: EMAIL });
  const link = new URL(s.d.mailer.sent[0].link).searchParams.get('token');
  await makeResetPassword(s.d)({ token: link, password: 'yeni-sifre1' });
  await assert.rejects(s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'email', code: lastCode(s.d, 'login') }), code('UNAUTHORIZED'));

  const after = await s.login({ email: EMAIL, password: 'yeni-sifre1' });
  assert.ok(after.twoFactor.ticket);
  assert.equal(after.token, undefined);
});

test('giris kodu: yeniden gonderme dakikada bir; profil ekranindan giris kodu istenemez', async () => {
  const s = setup();
  const { user } = await signUp(s.d, { name: 'Ece', email: EMAIL, password: PASS });
  const { twoFactor } = await s.login({ email: EMAIL, password: PASS });
  await assert.rejects(s.d.twoFactor.sendEmail({ ticket: twoFactor.ticket }), code('TOO_MANY'));
  await assert.rejects(s.profile.sendCode(user.id, { purpose: 'login' }), code('VALIDATION'));
});

test('dogrulama uygulamasi: bagliysa once uygulama sorulur, e-posta yolu acik kalir', async () => {
  const s = setup();
  const { user, secret } = await withApp(s);
  assert.deepEqual(await s.d.twoFactor.status(user.id), { totp: true });

  const before = s.d.mailer.codes.length;
  const { twoFactor } = await s.login({ email: EMAIL, password: PASS });
  assert.deepEqual(twoFactor.methods, ['totp', 'email']);
  assert.equal(s.d.mailer.codes.length, before); // uygulamasi olana otomatik mail gitmez

  const ok = await s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: appCode(secret, s.clock.t) });
  assert.equal(await s.authenticate(ok.token), user.id);
  // Ayni kod ikinci kez kullanilamaz
  await assert.rejects(s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: appCode(secret, s.clock.t) }), code('VALIDATION'));

  // Telefon yoksa: e-postaya kod
  await s.d.twoFactor.sendEmail({ ticket: twoFactor.ticket });
  const byMail = await s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'email', code: lastCode(s.d, 'login') });
  assert.equal(await s.authenticate(byMail.token), user.id);
});

test('dogrulama uygulamasi: 10 yanlistan sonra yalnizca e-posta; e-postayla giris yolu yeniden acar', async () => {
  const s = setup();
  const { user, secret } = await withApp(s);
  const { twoFactor } = await s.login({ email: EMAIL, password: PASS });
  for (let i = 0; i < TOTP_MAX_FAILURES; i++) {
    await assert.rejects(s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: '000000' }), code('VALIDATION'));
  }
  await assert.rejects(s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: appCode(secret, s.clock.t) }), code('VALIDATION'));
  const locked = await s.login({ email: EMAIL, password: PASS });
  assert.deepEqual(locked.twoFactor.methods, ['email']); // kilitliyken e-posta kodu kendiliginden gider

  await s.d.twoFactor.verify({ ticket: locked.twoFactor.ticket, method: 'email', code: lastCode(s.d, 'login') });
  assert.equal((await s.d.totpState.get(user.id)).failures, 0);
  assert.deepEqual((await s.login({ email: EMAIL, password: PASS })).twoFactor.methods, ['totp', 'email']);
});

// Hak koddan once tek sorguda dusulur: ayni anda gelen istekler siniri asamaz
test('dogrulama uygulamasi: ayni anda gelen denemelerde de en fazla 10 kod kontrol edilir', async () => {
  const s = setup();
  const { user, secret } = await withApp(s);
  const { twoFactor } = await s.login({ email: EMAIL, password: PASS });
  const good = appCode(secret, s.clock.t);
  const wrong = ['000000', '111111'].find((c) => c !== good);
  const tries = [...Array(TOTP_MAX_FAILURES).fill(wrong), good]; // dogru kod sinirdan sonra gelir
  const results = await Promise.allSettled(tries.map((c) => s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: c })));
  assert.deepEqual(results.map((r) => r.status), tries.map(() => 'rejected'));
  assert.equal((await s.d.totpState.get(user.id)).failures, TOTP_MAX_FAILURES);
});

test('dogrulama uygulamasi: 9 yanlistan sonra dogru kod girer ve sayaci sifirlar', async () => {
  const s = setup();
  const { user, secret } = await withApp(s);
  const { twoFactor } = await s.login({ email: EMAIL, password: PASS });
  const good = appCode(secret, s.clock.t);
  const wrong = ['000000', '111111'].find((c) => c !== good);
  for (let i = 0; i < TOTP_MAX_FAILURES - 1; i++) {
    await assert.rejects(s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: wrong }), code('VALIDATION'));
  }
  assert.ok((await s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: good })).token);
  assert.equal((await s.d.totpState.get(user.id)).failures, 0);
});

// Calinan bir oturum tek basina ikinci adimi kendi uygulamasina baglayamasin
test('dogrulama uygulamasi: baglamak mevcut sifreyi ister; sifresiz hesap once sifre belirler', async () => {
  const s = setup();
  const { user } = await signUp(s.d, { name: 'Ece', email: EMAIL, password: PASS });
  await assert.rejects(s.d.twoFactor.startTotp(user.id), code('VALIDATION'));
  await assert.rejects(s.d.twoFactor.startTotp(user.id, { password: 'yanlis-sifre' }), code('VALIDATION'));
  assert.equal((await s.d.totpState.get(user.id)).pending, null);
  assert.ok((await s.d.twoFactor.startTotp(user.id, { password: PASS })).secret);

  const apple = await s.d.users.create({ name: 'Ali', email: 'ali@ornek.com', appleSub: 'x' });
  await assert.rejects(s.d.twoFactor.startTotp(apple.id, { password: '' }), code('VALIDATION'));
});

test('dogrulama uygulamasi: yanlis kodla baglanmaz; kaldirmak e-posta kodu ister', async () => {
  const s = setup();
  const { user } = await signUp(s.d, { name: 'Ece', email: EMAIL, password: PASS });
  await s.d.twoFactor.startTotp(user.id, { password: PASS });
  await assert.rejects(s.d.twoFactor.confirmTotp(user.id, { code: '000000' }), code('VALIDATION'));
  assert.deepEqual(await s.d.twoFactor.status(user.id), { totp: false });

  const t = setup(); // ayri kurulum: bagli hesap
  const linked = await withApp(t);
  await assert.rejects(t.d.twoFactor.removeTotp(linked.user.id, { code: '123456' }), code('VALIDATION'));
  await t.profile.sendCode(linked.user.id, { purpose: 'totp-off' }); // sifreli hesapta da gonderilir
  await t.d.twoFactor.removeTotp(linked.user.id, { code: lastCode(t.d, 'totp-off') });
  assert.deepEqual(await t.d.twoFactor.status(linked.user.id), { totp: false });
});

// Bagli uygulamanin yerine e-posta kodu istemeden yenisi kurulamaz: calinan bir oturum ikinci adimi
// kendi uygulamasina tasiyamasin. Once kaldirmak (e-posta kodu) gerekir (UX-703).
test('dogrulama uygulamasi: bagliyken yenisi kurulamaz; kaldirinca kurulur', async () => {
  const s = setup();
  const { user, secret } = await withApp(s);
  await assert.rejects(s.d.twoFactor.startTotp(user.id, { password: PASS }), code('CONFLICT'));
  await assert.rejects(s.d.twoFactor.startTotp(user.id, { password: PASS }), code('CONFLICT')); // tekrar istek de ayni
  // eski uygulama girişte hala gecerli
  const { twoFactor } = await s.login({ email: EMAIL, password: PASS });
  const ok = await s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: appCode(secret, s.clock.t) });
  assert.equal(await s.authenticate(ok.token), user.id);

  await s.profile.sendCode(user.id, { purpose: 'totp-off' });
  await s.d.twoFactor.removeTotp(user.id, { code: lastCode(s.d, 'totp-off') });
  const fresh = await s.d.twoFactor.startTotp(user.id, { password: PASS });
  assert.ok(fresh.secret && fresh.secret !== secret);
});

// Ayni anda iki istek: kontrolden sonra bir bekleyen anahtar araya girse de veritabani bagli olanin
// ustune yazmaz (etkinlestirme yalnizca bagli uygulama yokken olur)
test('dogrulama uygulamasi: araya giren bekleyen anahtar bagli olanin yerine gecmez', async () => {
  const s = setup();
  const { user, secret } = await withApp(s);
  const other = Totp.newSecret();
  await s.d.totpState.setPending(user.id, s.d.secretBox.seal(other)); // yarisi taklit eder
  await assert.rejects(s.d.twoFactor.confirmTotp(user.id, { code: appCode(other, s.clock.t) }), code('CONFLICT'));
  const { twoFactor } = await s.login({ email: EMAIL, password: PASS });
  const ok = await s.d.twoFactor.verify({ ticket: twoFactor.ticket, method: 'totp', code: appCode(secret, s.clock.t) });
  assert.equal(await s.authenticate(ok.token), user.id);
});

test('anahtar sifreli saklanir; cozulemezse uygulama yok sayilir, e-posta calisir', async () => {
  const s = setup();
  const { user, secret } = await withApp(s);
  const stored = (await s.d.totpState.get(user.id)).secret;
  assert.ok(!stored.includes(secret));
  assert.equal(makeSecretBox('baska-anahtar').open(stored), null);

  // JWT_SECRET degisti: ayni veri yeni anahtarla cozulemiyor
  const moved = withTwoFactor({ ...s.d, secretBox: makeSecretBox('baska-anahtar'), mailer: s.d.mailer }, { now: () => s.clock.t });
  const { twoFactor } = await makeLogin(moved)({ email: EMAIL, password: PASS });
  assert.deepEqual(twoFactor.methods, ['email']);

  // Cozulemeyen eski anahtar yeni kurulumu engellemez: yerine yenisi baglanabilir
  const { secret: next } = await moved.twoFactor.startTotp(user.id, { password: PASS });
  await moved.twoFactor.confirmTotp(user.id, { code: appCode(next, s.clock.t) });
  assert.deepEqual(await moved.twoFactor.status(user.id), { totp: true });
});

test('e-posta maskesi', () => {
  assert.equal(maskEmail('burak@gmail.com'), 'b***@g***.com');
  assert.equal(maskEmail('a@b.co.uk'), 'a***@b***.uk');
});

test('HTTP: /api/auth/2fa ve profil uclari bagli', async () => {
  const calls = [];
  const twoFactor = {
    verify: async (b) => (calls.push(['verify', b.method]), { token: 't', user: {} }),
    sendEmail: async () => void calls.push(['send']),
    status: async () => ({ totp: false }),
    startTotp: async (_id, b) => (calls.push(['startTotp', b.password]), { secret: 'S', uri: 'otpauth://x' }),
    confirmTotp: async () => ({ totp: true }),
    removeTotp: async () => ({ totp: false }),
  };
  const app = createApp({
    useCases: { authenticate: async (t) => (t === 'ok' ? 'u1' : null), twoFactor, profile: {} },
  });
  const server = await new Promise((r) => {
    const x = app.listen(0, '127.0.0.1', () => r(x));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = (p, body, auth) =>
    fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: 'Bearer ok' }) }, body: JSON.stringify(body) });
  try {
    assert.equal((await post('/auth/2fa', { method: 'email' })).status, 200);
    assert.equal((await post('/auth/2fa/email', {})).status, 200);
    assert.equal((await fetch(`${base}/profile/2fa`)).status, 401);
    assert.deepEqual(await (await fetch(`${base}/profile/2fa`, { headers: { Authorization: 'Bearer ok' } })).json(), { totp: false });
    assert.equal((await post('/profile/2fa/totp', { password: 'p' }, true)).status, 200);
    assert.deepEqual(calls, [['verify', 'email'], ['send'], ['startTotp', 'p']]);
  } finally {
    server.close();
  }
});
