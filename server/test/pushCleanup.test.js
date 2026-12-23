// Oturum surumu artan her islem (sifre, e-posta, cikis) bildirim aboneliklerini de ayni sorguda siler:
// calinmis bir oturumla eklenen abonelik, oturum kapandiktan sonra bildirim almaya devam etmesin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeUserRepository } from '../src/infrastructure/repositories/PgUserRepository.js';

const setup = () => {
  const calls = [];
  const query = async (sql, params) => {
    calls.push({ sql, params });
    return { rows: /returning id, token_version|returning token_version/.test(sql) ? [{ token_version: 7 }] : [], rowCount: 1 };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  return { users: makeUserRepository(pool), calls };
};

for (const [name, run, version] of [
  ['sifre degisikligi ve sifirlama', (u) => u.updatePassword('u1', 'ozet'), 7],
  ['e-posta degisikligi', (u) => u.changeEmail('u1', 'yeni@ornek.com'), 7],
  ['cikis', (u) => u.endSessions('u1'), undefined],
]) {
  test(`bildirim abonelikleri: ${name} hepsini siler`, async () => {
    const { users, calls } = setup();
    assert.equal(await run(users), version);
    const bump = calls.filter((c) => c.sql.includes('token_version = token_version + 1'));
    assert.equal(bump.length, 1);
    assert.match(bump[0].sql, /delete from push_subscriptions where user_id/);
    assert.equal(bump[0].params[0], 'u1');
  });
}
