// Veritabani TLS: CA sertifikasi varsa sunucu sertifikasi ve adi dogrulanir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readCa, sslSettings, withoutSslParams } from '../src/infrastructure/db/sslSettings.js';

const PEM = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n';
const dir = mkdtempSync(join(tmpdir(), 'halka-ca-'));
const missing = pathToFileURL(join(dir, 'yok.crt'));

test('CA varsa dogrulama acik, yoksa kapali kalir', () => {
  assert.deepEqual(sslSettings(PEM), { ca: PEM, rejectUnauthorized: true });
  assert.deepEqual(sslSettings(''), { rejectUnauthorized: false });
});

test('CA: once DB_SSL_CA (metin ya da dosya yolu), sonra depodaki dosya', () => {
  const file = join(dir, 'ca.crt');
  writeFileSync(file, PEM);
  assert.equal(readCa({ DB_SSL_CA: PEM }, missing), PEM.trim());
  assert.equal(readCa({ DB_SSL_CA: file }, missing), PEM);
  assert.equal(readCa({}, pathToFileURL(file)), PEM);
  assert.equal(readCa({}, missing), '');
  assert.throws(() => readCa({ DB_SSL_CA: join(dir, 'yok.pem') }, missing)); // yanlis yol sessizce gecilmez
});

test("adresteki sslmode ayari kodun TLS ayarini ezemez", () => {
  const base = 'postgresql://postgres.ref:p%40ss@aws-1-eu.pooler.supabase.com:5432/postgres';
  assert.equal(withoutSslParams(`${base}?sslmode=no-verify`), base);
  assert.equal(withoutSslParams(`${base}?sslmode=require&application_name=halka`), `${base}?application_name=halka`);
  assert.equal(withoutSslParams(base), base);
});
