import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poolSettings } from '../src/infrastructure/db/poolSettings.js';

test('canlida 10 kalici baglanti, havuz isitilir', () => {
  assert.deepEqual(poolSettings({ NODE_ENV: 'production' }), { max: 10, idleTimeoutMillis: 0, warm: true });
});

test('gelistirmede en fazla 2 baglanti, bostakiler birakilir, isitma yok', () => {
  // Canli sunucu (10) + gelistirici (2) Session pooler'in 15 sinirini asmaz
  assert.deepEqual(poolSettings({}), { max: 2, idleTimeoutMillis: 30_000, warm: false });
});

test('DB_POOL_MAX verilirse o kullanilir; gecersiz deger varsayilana duser', () => {
  assert.equal(poolSettings({ NODE_ENV: 'production', DB_POOL_MAX: '4' }).max, 4);
  assert.equal(poolSettings({ DB_POOL_MAX: '5' }).max, 5);
  assert.equal(poolSettings({ DB_POOL_MAX: '0' }).max, 2);
  assert.equal(poolSettings({ DB_POOL_MAX: 'abc' }).max, 2);
  assert.equal(poolSettings({ NODE_ENV: 'production', DB_POOL_MAX: '-3' }).max, 10);
});
