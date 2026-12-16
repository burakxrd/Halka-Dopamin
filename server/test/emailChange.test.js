// E-posta degisikligi: kimlik, yeni adrese kod, adres sizdirmama, oturumlarin kapanmasi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAuthenticate } from '../src/application/auth/authenticate.js';
import { makeRequestPasswordReset, makeResetPassword } from '../src/application/auth/passwordReset.js';
import { makeProfileUseCases } from '../src/application/profile/profileUseCases.js';
import { EMAIL_CODE_COOLDOWN_MS, EMAIL_CODE_MAX_ATTEMPTS, EMAIL_CODE_MAX_PER_DAY } from '../src/domain/EmailCode.js';
import { DomainError } from '../src/domain/errors.js';
import { maskEmail, emailChangedEmail } from '../src/infrastructure/mail/emailChangedEmail.js';
import { TZ, fakeHasher, fakeTokens, flushBackground, makeEmailCodes, makeHabits, makeMailer, makeResets, makeUsers, signIn, signUp, withTwoFactor } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const noCircle = { membershipOf: async () => null, removeMember: async () => {} };

function setup() {
  const resets = makeResets();
  const d = withTwoFactor({ users: makeUsers({ resets }), resets, emailCodes: makeEmailCodes(), mailer: makeMailer(), hasher: fakeHasher, tokens: fakeTokens, appUrl: 'http://app' });
  const profile = makeProfileUseCases({ ...d, habits: makeHabits(), circles: noCircle, timezone: TZ });
  return { d, profile, authenticate: makeAuthenticate(d) };
}

const newCodes = (d) => d.mailer.codes.filter((c) => c.purpose === 'email-new');
const other = (c) => (c === '000000' ? '111111' : '000000');
// Bekleme suresini gecir (sahte depo zamani Date.now ile tutar)
const skipCooldown = (d, userId, purpose) => {
  const r = d.emailCodes.rows.get(`${userId}|${purpose}`);
  r.createdAt -= EMAIL_CODE_COOLDOWN_MS;
};
// Arka planda giden e-posta bitsin, son yeni adres kodunu don
const lastNewCode = async (d) => {
  await flushBackground();
  return newCodes(d).at(-1);
};

test('e-posta degisikligi: sifre ister, kod yeni adrese gider, onaylaninca adres degisir', async () => {
  const { d, profile, authenticate } = setup();
  const { user, token: old } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });

  await assert.rejects(profile.startEmailChange(user.id, { email: 'yeni@ornek.com' }), code('VALIDATION'));
  await assert.rejects(profile.startEmailChange(user.id, { email: 'yeni@ornek.com', password: 'yanlis' }), code('VALIDATION'));
  await flushBackground();
  assert.equal(newCodes(d).length, 0); // kimlik dogrulanmadan kod gitmez

  await profile.startEmailChange(user.id, { email: ' Yeni@Ornek.com ', password: 'gizli-sifre' });
  const sent = await lastNewCode(d);
  assert.equal(sent.to, 'yeni@ornek.com');
  assert.match(sent.code, /^\d{6}$/);
  assert.equal(d.users.rows.get(user.id).email, 'ece@ornek.com'); // kod girilene kadar adres degismez

  await assert.rejects(profile.confirmEmailChange(user.id, { code: other(sent.code) }), code('VALIDATION'));
  const r = await profile.confirmEmailChange(user.id, { code: ` ${sent.code} ` });
  assert.equal(r.user.email, 'yeni@ornek.com');
  assert.equal(d.users.rows.get(user.id).email, 'yeni@ornek.com');

  // Diger cihazlar cikar, bu cihaz yeni anahtarla devam eder
  assert.equal(await authenticate(old), null);
  assert.equal(await authenticate(r.token), user.id);
  // Eski adrese bilgi gider; yeni adresle giris olur, eski adresle olmaz
  await flushBackground();
  assert.deepEqual(d.mailer.changed, [{ to: 'ece@ornek.com', newEmail: 'yeni@ornek.com' }]);
  assert.equal(await authenticate((await signIn(d, 'yeni@ornek.com', 'gizli-sifre')).token), user.id);
  // Kod tek kullanimlik
  await assert.rejects(profile.confirmEmailChange(user.id, { code: sent.code }), code('VALIDATION'));
});

test('e-posta degisikligi: eski adrese gitmis sifre sifirlama baglantilari kapanir', async () => {
  const { d, profile } = setup();
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await makeRequestPasswordReset(d)({ email: 'ece@ornek.com' });
  const link = new URL(d.mailer.sent[0].link).searchParams.get('token');

  await profile.startEmailChange(user.id, { email: 'yeni@ornek.com', password: 'gizli-sifre' });
  await profile.confirmEmailChange(user.id, { code: (await lastNewCode(d)).code });
  await assert.rejects(makeResetPassword(d)({ token: link, password: 'saldirgan1' }), code('VALIDATION'));
});

test('e-posta degisikligi: gecersiz ya da ayni adres reddedilir', async () => {
  const { d, profile } = setup();
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await assert.rejects(profile.startEmailChange(user.id, { email: 'adres-degil', password: 'gizli-sifre' }), code('VALIDATION'));
  await assert.rejects(profile.startEmailChange(user.id, { email: 'ECE@ornek.com', password: 'gizli-sifre' }), code('VALIDATION'));
  await assert.rejects(profile.startEmailChange(user.id, {}), code('VALIDATION'));
});

test('e-posta degisikligi: adres baska hesaptaysa cevap ayni, kod gitmez, degisiklik olmaz', async () => {
  const { d, profile } = setup();
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await signUp(d, { name: 'Can', email: 'can@ornek.com', password: 'can-sifre1' });

  await profile.startEmailChange(user.id, { email: 'can@ornek.com', password: 'gizli-sifre' }); // hata vermez
  await flushBackground();
  assert.equal(newCodes(d).length, 0);
  await assert.rejects(profile.confirmEmailChange(user.id, { code: '123456' }), code('VALIDATION'));
  assert.equal(d.users.rows.get(user.id).email, 'ece@ornek.com');
  // Sayac yine isler: hemen ikinci istek bekletilir
  await assert.rejects(profile.startEmailChange(user.id, { email: 'baska@ornek.com', password: 'gizli-sifre' }), code('TOO_MANY'));
});

test('e-posta degisikligi: kod gittikten sonra adres baska hesaba alindiysa CONFLICT, hicbir sey degismez', async () => {
  const { d, profile, authenticate } = setup();
  const { user, token } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await profile.startEmailChange(user.id, { email: 'yeni@ornek.com', password: 'gizli-sifre' });
  const sent = await lastNewCode(d);
  await d.users.create({ name: 'Can', email: 'yeni@ornek.com', passwordHash: 'hashed:x' });

  await assert.rejects(profile.confirmEmailChange(user.id, { code: sent.code }), code('CONFLICT'));
  assert.equal(d.users.rows.get(user.id).email, 'ece@ornek.com');
  assert.equal(await authenticate(token), user.id); // oturum kapanmadi
  assert.equal(d.mailer.changed.length, 0);
});

test('e-posta degisikligi: dakikada bir, gunde EMAIL_CODE_MAX_PER_DAY kod; yeni istek eski kodu ve adresi gecersiz kilar', async () => {
  const { d, profile } = setup();
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  const start = (email) => profile.startEmailChange(user.id, { email, password: 'gizli-sifre' });

  await start('ilk@ornek.com');
  const first = await lastNewCode(d);
  await assert.rejects(start('ilk@ornek.com'), code('TOO_MANY')); // dakikada bir

  skipCooldown(d, user.id, 'email-new');
  await start('ikinci@ornek.com');
  const second = await lastNewCode(d);
  assert.equal(second.to, 'ikinci@ornek.com');
  if (first.code !== second.code) await assert.rejects(profile.confirmEmailChange(user.id, { code: first.code }), code('VALIDATION'));

  for (let i = 2; i < EMAIL_CODE_MAX_PER_DAY; i++) {
    skipCooldown(d, user.id, 'email-new');
    await start(`adres${i}@ornek.com`); // N'ye kadar gider
  }
  skipCooldown(d, user.id, 'email-new');
  await assert.rejects(start('fazla@ornek.com'), code('TOO_MANY')); // N+1 gitmez

  // Son istenen kod son adrese baglidir
  const last = await lastNewCode(d);
  const r = await profile.confirmEmailChange(user.id, { code: last.code });
  assert.equal(r.user.email, last.to);
});

test('e-posta degisikligi: kod EMAIL_CODE_MAX_ATTEMPTS yanlis denemeden sonra yanar', async () => {
  const { d, profile } = setup();
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await profile.startEmailChange(user.id, { email: 'yeni@ornek.com', password: 'gizli-sifre' });
  const good = (await lastNewCode(d)).code;
  for (let i = 0; i < EMAIL_CODE_MAX_ATTEMPTS; i++) {
    await assert.rejects(profile.confirmEmailChange(user.id, { code: other(good) }), code('VALIDATION'));
  }
  await assert.rejects(profile.confirmEmailChange(user.id, { code: good }), code('VALIDATION'));
  assert.equal(d.users.rows.get(user.id).email, 'ece@ornek.com');
});

test('Apple hesabi: e-posta degisikligi eski adrese gelen kodla onaylanir', async () => {
  const { d, profile } = setup();
  const apple = await d.users.create({ name: 'Can', email: 'can@ornek.com', appleSub: 'a1' });
  await assert.rejects(profile.startEmailChange(apple.id, { email: 'yeni@ornek.com', code: '123456' }), code('VALIDATION')); // kod istenmedi

  // Baska amacla istenen kod gecmez
  await profile.sendCode(apple.id, { purpose: 'delete' });
  const deleteCode = d.mailer.codes.at(-1).code;
  await assert.rejects(profile.startEmailChange(apple.id, { email: 'yeni@ornek.com', code: deleteCode }), code('VALIDATION'));

  await profile.sendCode(apple.id, { purpose: 'email-change' });
  const proof = d.mailer.codes.at(-1);
  assert.equal(proof.to, 'can@ornek.com');
  assert.equal(proof.purpose, 'email-change');
  await profile.startEmailChange(apple.id, { email: 'yeni@ornek.com', code: proof.code });
  const sent = await lastNewCode(d);
  assert.equal(sent.to, 'yeni@ornek.com');
  const r = await profile.confirmEmailChange(apple.id, { code: sent.code });
  assert.equal(r.user.email, 'yeni@ornek.com');
  assert.equal(d.users.rows.get(apple.id).appleSub, 'a1'); // Apple ile giris aynen calisir
});

test('sifresi olan hesap e-posta degisikligi icin kod isteyemez; yeni adres kodu profilden istenemez', async () => {
  const { d, profile } = setup();
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await assert.rejects(profile.sendCode(user.id, { purpose: 'email-change' }), code('VALIDATION'));
  await assert.rejects(profile.sendCode(user.id, { purpose: 'email-new' }), code('VALIDATION'));
});

test('bilgi e-postasi yeni adresi tam yazmaz', () => {
  assert.equal(maskEmail('yenimail@ornek.com'), 'ye***@ornek.com');
  const { text, html } = emailChangedEmail('yenimail@ornek.com');
  assert.ok(!text.includes('yenimail@'));
  assert.ok(!html.includes('yenimail@'));
});
