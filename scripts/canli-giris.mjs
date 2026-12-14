// Canli sitede test hesabiyla giris (sifre + dogrulama uygulamasi kodu). Hesap bilgisi stdin'den JSON gelir
// (scripts/canli-giris.sh sifreli dosyayi acip buraya verir). Oturum anahtari dosyaya yazilir, ekrana basilmaz.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { Totp, totpAt } from '../server/src/domain/Totp.js';

const BASE = (process.env.HALKA_URL || 'https://halka.aegis.net.tr').replace(/\/+$/, '');
const OUT = process.env.HALKA_TOKEN_FILE || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'halka', 'canli-token');
const acc = JSON.parse(readFileSync(0, 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const post = async (path, body) => {
  const res = await fetch(`${BASE}/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

const login = await post('/auth/login', { email: acc.email, password: acc.password });
const ticket = login.data.twoFactor?.ticket;
if (!ticket) {
  console.error(`Giris olmadi (${login.status}): ${login.data.error ?? 'ikinci adim gelmedi'}`);
  process.exit(1);
}
if (!login.data.twoFactor.methods?.includes('totp')) {
  console.error('Hesapta dogrulama uygulamasi yok ya da kilitli (10 yanlis kod). Burak hesabi yeniden kurmali.');
  process.exit(1);
}
// Ayni 30 saniyelik kod iki kez kabul edilmez: hemen once giris yapildiysa bir sonraki kodu bekle
let r;
for (let i = 0; i < 2; i++) {
  r = await post('/auth/2fa', { ticket, method: 'totp', code: totpAt(acc.totpSecret, Totp.stepAt(Date.now())) });
  if (r.status === 200 || i === 1) break;
  await sleep(31_000 - (Date.now() % 30_000));
}
if (r.status !== 200 || !r.data.token) {
  console.error(`Ikinci adim olmadi (${r.status}): ${r.data.error ?? ''}`);
  process.exit(1);
}
mkdirSync(dirname(OUT), { recursive: true, mode: 0o700 });
writeFileSync(OUT, r.data.token, { mode: 0o600 });
console.log(`Giris tamam: ${r.data.user?.name ?? acc.email} (${BASE}). Oturum anahtari: ${OUT} (30 gun gecerli).`);
console.log(`Kullanim: curl -H "Authorization: Bearer $(cat ${OUT})" ${BASE}/api/auth/me`);

