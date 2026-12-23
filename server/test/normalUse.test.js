// Istek sinirlari normal kullanimi engellememeli: canlidaki varsayilan degerlerle denenir.
// Okul Wi-Fi'inda ve mobil operatorde cok kisi ayni IP'den cikar; IP siniri kalabaligi, hesap siniri tahmini hedefler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/presentation/http/app.js';
import { AUTH_IP_LIMIT, LOGIN_EMAIL_LIMIT, USER_RATE_LIMITS } from '../src/domain/RateLimits.js';

const ok = async () => ({});
async function withServer(run) {
  const app = createApp({
    useCases: {
      authenticate: async (t) => t, // anahtar = kullanici kimligi
      register: ok, login: ok, requestPasswordReset: ok, resetPassword: ok,
      twoFactor: { verify: ok, sendEmail: ok, startTotp: ok },
      profile: { changePassword: ok },
      circle: { invitePreview: ok, join: ok },
      classes: { join: ok },
    },
  });
  const server = await new Promise((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });
  const post = async (path, body, user) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(user && { Authorization: `Bearer ${user}` }) },
      body: JSON.stringify(body),
    });
    await res.text();
    return res.status;
  };
  try {
    await run(post);
  } finally {
    server.close();
  }
}

test('ayni agdaki 60 kisi arka arkaya kayit olur, kodu bir kez yanlis yazar, girer ve gruba katilir', () =>
  withServer(async (post) => {
    const blocked = [];
    const step = async (...a) => (await post(...a)) === 429 && blocked.push(a[0]);
    for (let i = 0; i < 60; i++) {
      const body = { email: `ogrenci${i}@ornek.com` };
      await step('/auth/register', body);
      await step('/auth/2fa', body); // yanlis kod
      await step('/auth/2fa', body);
      await step('/auth/login', body); // telefondan da girer
      await step('/auth/2fa', body);
      await step('/classes/join', {}, `u${i}`);
      await step('/circle/join', {}, `u${i}`);
    }
    assert.deepEqual(blocked, []);
  }));

test('sifresini 9 kez yanlis yazan kisi 10. denemede sifresini degistirebilir', () =>
  withServer(async (post) => {
    for (let i = 0; i < 10; i++) assert.notEqual(await post('/profile/password', {}, 'u1'), 429, `${i + 1}. deneme`);
  }));

test('tahmin saldirisi yine durur: tek hesaba, tek oturumdan ve tek IP den', () =>
  withServer(async (post) => {
    for (let i = 0; i < LOGIN_EMAIL_LIMIT.max; i++) assert.equal(await post('/auth/login', { email: 'ece@ornek.com' }), 200);
    assert.equal(await post('/auth/login', { email: 'ece@ornek.com' }), 429);

    for (let i = 0; i < USER_RATE_LIMITS.passwordConfirm.max; i++) await post('/profile/password', {}, 'u2');
    assert.equal(await post('/profile/password', {}, 'u2'), 429);

    for (let i = 0; i < AUTH_IP_LIMIT.max; i++) assert.equal(await post('/auth/reset-password', {}), 200);
    assert.equal(await post('/auth/reset-password', {}), 429);
  }));
