// Guvenlik duzeltmeleri: oturum iptali, hesap silmede yeniden dogrulama,
// grup uye siniri, sifre sifirlama sinirlamasi, bildirim adresi izin listesi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLogin } from '../src/application/auth/login.js';
import { makeAuthenticate } from '../src/application/auth/authenticate.js';
import { makeLogout } from '../src/application/auth/logout.js';
import { makeConsoleMailer } from '../src/infrastructure/mail/mailer.js';
import { makeRequestPasswordReset, makeResetPassword, RESET_MAX_PER_HOUR } from '../src/application/auth/passwordReset.js';
import { makeProfileUseCases } from '../src/application/profile/profileUseCases.js';
import { makeCircleUseCases } from '../src/application/circle/circleUseCases.js';
import { isAllowedPushEndpoint } from '../src/domain/PushEndpoint.js';
import { EMAIL_CODE_MAX_PER_DAY } from '../src/domain/EmailCode.js';
import { DomainError } from '../src/domain/errors.js';
import { TZ, fakeHasher, fakeTokens, signIn, withTwoFactor, makeEmailCodes, makeHabits, makeMailer, makeResets, makeUsers, signUp } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const noCircle = { membershipOf: async () => null, removeMember: async () => {} };

function setup() {
  const d = withTwoFactor({ users: makeUsers(), resets: makeResets(), emailCodes: makeEmailCodes(), mailer: makeMailer(), hasher: fakeHasher, tokens: fakeTokens, appUrl: 'http://app' });
  const profile = makeProfileUseCases({ ...d, habits: makeHabits(), circles: noCircle, timezone: TZ });
  return { d, profile, authenticate: makeAuthenticate(d) };
}

test('sifre degisince diger oturumlar kapanir, degistiren cihaz yeni oturum alir', async () => {
  const { d, profile, authenticate } = setup();
  const { user, token: old } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  assert.equal(await authenticate(old), user.id);

  const { token: fresh } = await profile.changePassword(user.id, { current: 'gizli-sifre', next: 'yeni-sifre1' });
  assert.equal(await authenticate(old), null);
  assert.equal(await authenticate(fresh), user.id);
  // Profilden degisen sifre, daha once istenmis sifirlama baglantilarini da kapatir
  await makeRequestPasswordReset(d)({ email: 'ece@ornek.com' });
  const link = new URL(d.mailer.sent[0].link).searchParams.get('token');
  await profile.changePassword(user.id, { current: 'yeni-sifre1', next: 'yeni-sifre2' });
  await assert.rejects(makeResetPassword(d)({ token: link, password: 'saldirgan1' }), code('VALIDATION'));
  assert.equal(await authenticate((await signIn(d, 'ece@ornek.com', 'yeni-sifre2')).token), user.id);
});

test('giris: hesap olsun olmasin sifre karsilastirmasi calisir (sure hesabi ele vermez)', async () => {
  const { d } = setup();
  await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  const compares = [];
  const hasher = { ...d.hasher, compare: async (p, h) => (compares.push(h), d.hasher.compare(p, h)) };
  const login = makeLogin({ ...d, hasher });
  for (const email of ['yok@ornek.com', 'ece@ornek.com']) {
    await assert.rejects(login({ email, password: 'yanlis' }), code('UNAUTHORIZED'));
  }
  assert.equal(compares.length, 2); // bilinmeyen e-postada da karsilastirma yapildi
  assert.ok(compares[0]); // sahte ozetle
  assert.ok((await login({ email: 'ece@ornek.com', password: 'gizli-sifre' })).twoFactor.ticket);
});

test('oturum kontrolu kullanicinin tum kaydini (fotograf dahil) okumaz', async () => {
  const { d, authenticate } = setup();
  const { user, token } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  d.users.findById = async () => assert.fail('her istekte findById cagrilmamali');
  assert.equal(await authenticate(token), user.id);
});

test('silinmis hesabin oturumu gecersiz', async () => {
  const { d, profile, authenticate } = setup();
  const { user, token } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await profile.deleteAccount(user.id, { password: 'gizli-sifre' });
  assert.equal(await authenticate(token), null);
  assert.equal(await authenticate('bozuk'), null);
});

test('sifre sifirlaninca oturumlar ve diger sifirlama baglantilari gecersiz olur', async () => {
  const { d, authenticate } = setup();
  const { user, token: old } = await signUp(d, { name: 'Ali', email: 'ali@ornek.com', password: 'eski-sifre1' });
  const request = makeRequestPasswordReset(d);
  await request({ email: 'ali@ornek.com' });
  await request({ email: 'ali@ornek.com' });
  const [a, b] = d.mailer.sent.map((m) => new URL(m.link).searchParams.get('token'));

  await makeResetPassword(d)({ token: a, password: 'yeni-sifre1' });
  assert.equal(await authenticate(old), null);
  await assert.rejects(makeResetPassword(d)({ token: b, password: 'yeni-sifre2' }), code('VALIDATION'));
  assert.equal(d.users.rows.get(user.id).passwordHash, 'hashed:yeni-sifre1');
});

test('sifre sifirlama: ayni hesaba saatte en fazla RESET_MAX_PER_HOUR e-posta', async () => {
  const { d } = setup();
  await signUp(d, { name: 'Ali', email: 'ali@ornek.com', password: 'eski-sifre1' });
  const request = makeRequestPasswordReset(d);
  for (let i = 0; i < RESET_MAX_PER_HOUR + 2; i++) await request({ email: 'ali@ornek.com' });
  assert.equal(d.mailer.sent.length, RESET_MAX_PER_HOUR);
});

test('hesap silme: sifresi olan hesap sifre ister', async () => {
  const { d, profile } = setup();
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await assert.rejects(profile.deleteAccount(user.id, {}), code('VALIDATION'));
  await assert.rejects(profile.deleteAccount(user.id, { confirm: true }), code('VALIDATION'));
  await assert.rejects(profile.deleteAccount(user.id, { password: 'yanlis' }), code('VALIDATION'));
  await assert.rejects(profile.deleteAccount(user.id, { confirmText: 'SİL' }), code('VALIDATION'));
  await profile.deleteAccount(user.id, { password: 'gizli-sifre' });
  assert.equal(d.users.rows.has(user.id), false);
});

const sentCode = (d) => d.mailer.codes.at(-1).code;

test('Apple hesabi: silme e-postaya gelen kodla onaylanir', async () => {
  const { d, profile } = setup();
  const apple = await d.users.create({ name: 'Can', email: 'can@ornek.com', appleSub: 'a1' });
  await assert.rejects(profile.deleteAccount(apple.id, { confirmText: 'SİL' }), code('VALIDATION'));
  await assert.rejects(profile.deleteAccount(apple.id, { code: '123456' }), code('VALIDATION')); // kod istenmedi

  await profile.sendCode(apple.id, { purpose: 'delete' });
  assert.equal(d.mailer.codes.at(-1).to, 'can@ornek.com');
  assert.match(sentCode(d), /^\d{6}$/);
  await assert.rejects(profile.sendCode(apple.id, { purpose: 'delete' }), code('TOO_MANY')); // dakikada bir

  const good = sentCode(d);
  const wrong = good === '000000' ? '111111' : '000000';
  await assert.rejects(profile.deleteAccount(apple.id, { code: wrong }), code('VALIDATION'));
  await profile.deleteAccount(apple.id, { code: ` ${good} ` });
  assert.equal(d.users.rows.has(apple.id), false);
});

test('Apple hesabi: kod tek kullanimlik, amaca ozel ve 5 yanlista yanar', async () => {
  const { d, profile } = setup();
  const apple = await d.users.create({ name: 'Can', email: 'can@ornek.com', appleSub: 'a1' });
  await profile.sendCode(apple.id, { purpose: 'set-password' });
  const c = sentCode(d);
  await assert.rejects(profile.deleteAccount(apple.id, { code: c }), code('VALIDATION')); // baska amac

  const wrong = c === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await assert.rejects(profile.changePassword(apple.id, { code: wrong, next: 'yeni-sifre1' }), code('VALIDATION'));
  await assert.rejects(profile.changePassword(apple.id, { code: c, next: 'yeni-sifre1' }), code('VALIDATION')); // yandi
  await assert.rejects(profile.sendCode(apple.id, { purpose: 'nope' }), code('VALIDATION'));
});

test('Apple hesabi: gunde en fazla EMAIL_CODE_MAX_PER_DAY kod; ozet sunucu anahtariyla', async () => {
  const { d, profile } = setup();
  const apple = await d.users.create({ name: 'Can', email: 'can@ornek.com', appleSub: 'a1' });
  for (let i = 0; i < EMAIL_CODE_MAX_PER_DAY; i++) {
    await profile.sendCode(apple.id, { purpose: 'delete' });
    d.emailCodes.rows.get(`${apple.id}|delete`).createdAt -= 61_000; // bekleme suresi gecmis gibi
  }
  await assert.rejects(profile.sendCode(apple.id, { purpose: 'delete' }), code('TOO_MANY'));
  // Ozet yalnizca kullanici kimligi + koddan hesaplanamaz (veritabani kopyasi kodu vermez)
  const { createHash } = await import('node:crypto');
  const plain = createHash('sha256').update(`${apple.id}:delete:${sentCode(d)}`).digest('hex');
  assert.notEqual(d.emailCodes.rows.get(`${apple.id}|delete`).codeHash, plain);
});

test('Apple hesabi: ilk sifre kodla belirlenir, kod ikinci kez kullanilamaz', async () => {
  const { d, profile } = setup();
  const apple = await d.users.create({ name: 'Can', email: 'can@ornek.com', appleSub: 'a1' });
  await assert.rejects(profile.changePassword(apple.id, { next: 'yeni-sifre1' }), code('VALIDATION'));
  await profile.sendCode(apple.id, { purpose: 'set-password' });
  const c = sentCode(d);
  await profile.changePassword(apple.id, { code: c, next: 'yeni-sifre1' });
  assert.equal(d.users.rows.get(apple.id).passwordHash, 'hashed:yeni-sifre1');
  // Artik sifresi var: degistirmek icin mevcut sifre gerekir, kod yetmez
  await assert.rejects(profile.changePassword(apple.id, { code: c, next: 'yeni-sifre2' }), code('VALIDATION'));
});

test('gruba katilma: sinir ve kod kontrolu veritabaninda tek islemde yapilir', async () => {
  const calls = [];
  const outcome = { value: 'ok' };
  const circles = {
    joinWithInvite: async (c, userId, limits) => {
      calls.push({ c, userId, ...limits });
      return { result: outcome.value, ...(outcome.value === 'ok' && { id: 'c1' }) };
    },
  };
  const circle = makeCircleUseCases({ circles, users: makeUsers(), timezone: TZ });
  assert.deepEqual(await circle.join('u1', { code: 'HLK-AB12CD' }), { id: 'c1' });
  assert.equal(calls[0].c, 'HLK-AB12CD');
  assert.equal(calls[0].userId, 'u1');
  assert.equal(calls[0].maxMembers, 6);
  assert.equal(calls[0].maxGroups, 5);

  outcome.value = 'member';
  await assert.rejects(circle.join('u1', { code: 'HLK-AB12CD' }), code('CONFLICT'));
  outcome.value = 'limit';
  await assert.rejects(circle.join('u1', { code: 'HLK-AB12CD' }), code('TOO_MANY'));

  outcome.value = 'full';
  await assert.rejects(circle.join('u1', { code: 'HLK-AB12CD' }), code('VALIDATION'));
  outcome.value = 'invalid';
  await assert.rejects(circle.join('u1', { code: 'HLK-AB12CD' }), code('VALIDATION'));
  await assert.rejects(circle.join('u1', { code: '' }), code('VALIDATION'));
});

test('bildirim adresi: yalnizca bilinen push servisleri', () => {
  for (const ok of [
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QAbc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ]) assert.equal(isAllowedPushEndpoint(ok), true, ok);
  for (const bad of [
    'http://fcm.googleapis.com/x',
    'https://169.254.169.254/latest',
    'https://localhost/x',
    'https://fcm.googleapis.com.evil.com/x',
    'https://evilfcm.googleapis.com/x',
    'https://user:pw@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://notify.windows.com.evil.com/x',
    'nonsense',
    null,
  ]) assert.equal(isAllowedPushEndpoint(bad), false, String(bad));
});

test('cikis: sunucu oturumu kapatir, eski anahtar bir daha kabul edilmez', async () => {
  const { d, authenticate } = setup();
  const { user, token } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  assert.equal(await authenticate(token), user.id);
  await makeLogout(d)(user.id);
  assert.equal(await authenticate(token), null);
  // Yeniden giris yeni surumle imzalanir ve calisir
  const again = await signIn(d, 'ece@ornek.com', 'gizli-sifre');
  assert.equal(await authenticate(again.token), user.id);
});

test('e-posta: uretimde SMTP yoksa baglanti ve kod loglara yazilmaz', async () => {
  const logs = [];
  const orig = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(orig)) console[k] = (...a) => logs.push(a.join(' '));
  try {
    const mailer = makeConsoleMailer({ production: true });
    await mailer.sendPasswordReset('ece@ornek.com', 'http://app/sifre-yenile?token=GIZLI-TOKEN');
    await assert.rejects(mailer.sendCode('ece@ornek.com', '123456', 'delete'));
  } finally {
    Object.assign(console, orig);
  }
  const all = logs.join('\n');
  for (const secret of ['GIZLI-TOKEN', '123456', 'ece@ornek.com']) assert.equal(all.includes(secret), false, secret);
  assert.ok(logs.length > 0); // SMTP'nin eksik oldugu yine de soylenir
});

test('e-posta: gelistirmede SMTP yoksa baglanti konsola yazilir', async () => {
  const logs = [];
  const orig = console.log;
  console.log = (...a) => logs.push(a.join(' '));
  try {
    await makeConsoleMailer({ production: false }).sendPasswordReset('ece@ornek.com', 'http://app/x?token=T1');
  } finally {
    console.log = orig;
  }
  assert.ok(logs.join('\n').includes('token=T1'));
});

test('verileri sifirlama: sifre ister, hesap kalir, kayitlar silinir', async () => {
  const { d, profile, authenticate } = setup();
  const { user, token } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await assert.rejects(profile.resetData(user.id, {}), code('VALIDATION'));
  await assert.rejects(profile.resetData(user.id, { confirm: true }), code('VALIDATION'));
  await assert.rejects(profile.resetData(user.id, { password: 'yanlis' }), code('VALIDATION'));
  assert.equal(d.users.resetCount(user.id), 0);

  await profile.resetData(user.id, { password: 'gizli-sifre' });
  assert.equal(d.users.resetCount(user.id), 1);
  assert.equal(d.users.rows.has(user.id), true); // hesap yerinde
  assert.equal(await authenticate(token), user.id); // oturum acik kalir
});

test('Apple hesabi: sifirlama kendi koduyla onaylanir, silme kodu sifirlamaya yaramaz', async () => {
  const { d, profile } = setup();
  const apple = await d.users.create({ name: 'Can', email: 'can@ornek.com', appleSub: 'a1' });
  await profile.sendCode(apple.id, { purpose: 'delete' });
  await assert.rejects(profile.resetData(apple.id, { code: sentCode(d) }), code('VALIDATION'));

  await profile.sendCode(apple.id, { purpose: 'reset' });
  const good = sentCode(d);
  await assert.rejects(profile.deleteAccount(apple.id, { code: good }), code('VALIDATION')); // sifirlama kodu hesabi silmez
  await profile.resetData(apple.id, { code: good });
  assert.equal(d.users.resetCount(apple.id), 1);
  assert.equal(d.users.rows.has(apple.id), true);
  await assert.rejects(profile.resetData(apple.id, { code: good }), code('VALIDATION')); // tek kullanimlik
});
