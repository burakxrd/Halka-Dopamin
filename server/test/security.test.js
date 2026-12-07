// Guvenlik duzeltmeleri: oturum iptali, hesap silmede yeniden dogrulama,
// grup uye siniri, sifre sifirlama sinirlamasi, bildirim adresi izin listesi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRegister } from '../src/application/auth/register.js';
import { makeLogin } from '../src/application/auth/login.js';
import { makeAuthenticate } from '../src/application/auth/authenticate.js';
import { makeRequestPasswordReset, makeResetPassword, RESET_MAX_PER_HOUR } from '../src/application/auth/passwordReset.js';
import { makeProfileUseCases } from '../src/application/profile/profileUseCases.js';
import { makeCircleUseCases } from '../src/application/circle/circleUseCases.js';
import { isAllowedPushEndpoint } from '../src/domain/PushEndpoint.js';
import { DomainError } from '../src/domain/errors.js';
import { TZ, fakeHasher, fakeTokens, makeHabits, makeMailer, makeResets, makeUsers } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;
const noCircle = { membershipOf: async () => null, removeMember: async () => {} };

function setup() {
  const d = { users: makeUsers(), resets: makeResets(), mailer: makeMailer(), hasher: fakeHasher, tokens: fakeTokens, appUrl: 'http://app' };
  const profile = makeProfileUseCases({ ...d, habits: makeHabits(), circles: noCircle, timezone: TZ });
  return { d, profile, authenticate: makeAuthenticate(d) };
}

test('sifre degisince diger oturumlar kapanir, degistiren cihaz yeni oturum alir', async () => {
  const { d, profile, authenticate } = setup();
  const { user, token: old } = await makeRegister(d)({ name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  assert.equal(await authenticate(old), user.id);

  const { token: fresh } = await profile.changePassword(user.id, { current: 'gizli-sifre', next: 'yeni-sifre1' });
  assert.equal(await authenticate(old), null);
  assert.equal(await authenticate(fresh), user.id);
  // Profilden degisen sifre, daha once istenmis sifirlama baglantilarini da kapatir
  await makeRequestPasswordReset(d)({ email: 'ece@ornek.com' });
  const link = new URL(d.mailer.sent[0].link).searchParams.get('token');
  await profile.changePassword(user.id, { current: 'yeni-sifre1', next: 'yeni-sifre2' });
  await assert.rejects(makeResetPassword(d)({ token: link, password: 'saldirgan1' }), code('VALIDATION'));
  assert.equal(await authenticate((await makeLogin(d)({ email: 'ece@ornek.com', password: 'yeni-sifre2' })).token), user.id);
});

test('silinmis hesabin oturumu gecersiz', async () => {
  const { d, profile, authenticate } = setup();
  const { user, token } = await makeRegister(d)({ name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await profile.deleteAccount(user.id, { password: 'gizli-sifre' });
  assert.equal(await authenticate(token), null);
  assert.equal(await authenticate('bozuk'), null);
});

test('sifre sifirlaninca oturumlar ve diger sifirlama baglantilari gecersiz olur', async () => {
  const { d, authenticate } = setup();
  const { user, token: old } = await makeRegister(d)({ name: 'Ali', email: 'ali@ornek.com', password: 'eski-sifre1' });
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
  await makeRegister(d)({ name: 'Ali', email: 'ali@ornek.com', password: 'eski-sifre1' });
  const request = makeRequestPasswordReset(d);
  for (let i = 0; i < RESET_MAX_PER_HOUR + 2; i++) await request({ email: 'ali@ornek.com' });
  assert.equal(d.mailer.sent.length, RESET_MAX_PER_HOUR);
});

test('hesap silme: sifre ister; yalnizca Apple hesabi SIL yazarak onaylar', async () => {
  const { d, profile } = setup();
  const { user } = await makeRegister(d)({ name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  await assert.rejects(profile.deleteAccount(user.id, {}), code('VALIDATION'));
  await assert.rejects(profile.deleteAccount(user.id, { confirm: true }), code('VALIDATION'));
  await assert.rejects(profile.deleteAccount(user.id, { password: 'yanlis' }), code('VALIDATION'));
  await assert.rejects(profile.deleteAccount(user.id, { confirmText: 'SİL' }), code('VALIDATION'));
  await profile.deleteAccount(user.id, { password: 'gizli-sifre' });
  assert.equal(d.users.rows.has(user.id), false);

  const apple = await d.users.create({ name: 'Can', email: 'can@ornek.com', appleSub: 'a1' });
  await assert.rejects(profile.deleteAccount(apple.id, { confirmText: 'sil değil' }), code('VALIDATION'));
  await profile.deleteAccount(apple.id, { confirmText: ' sil ' });
  assert.equal(d.users.rows.has(apple.id), false);
});

test('gruba katilma: sinir ve kod kontrolu veritabaninda tek islemde yapilir', async () => {
  const calls = [];
  const outcome = { value: 'ok' };
  const circles = {
    membershipOf: async () => null,
    joinWithInvite: async (c, userId, max) => {
      calls.push({ c, userId, max });
      return outcome.value;
    },
  };
  const circle = makeCircleUseCases({ circles, users: makeUsers(), timezone: TZ });
  await circle.join('u1', { code: 'HLK-AB12' });
  assert.equal(calls[0].c, 'HLK-AB12');
  assert.equal(calls[0].userId, 'u1');
  assert.equal(calls[0].max, 6);

  outcome.value = 'full';
  await assert.rejects(circle.join('u1', { code: 'HLK-AB12' }), code('VALIDATION'));
  outcome.value = 'invalid';
  await assert.rejects(circle.join('u1', { code: 'HLK-AB12' }), code('VALIDATION'));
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
