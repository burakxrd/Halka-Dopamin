import { createPublicKey } from 'node:crypto';
import jwt from 'jsonwebtoken';

const ISSUER = 'https://appleid.apple.com';
const KEYS_URL = 'https://appleid.apple.com/auth/keys';
const CACHE_MS = 60 * 60 * 1000;
// Bilinmeyen anahtar kimligi gelince liste en fazla dakikada bir yeniden cekilir:
// sahte token'larla sunucu Apple'a istek yagdirmaya zorlanamasin
const REFETCH_MIN_MS = 60 * 1000;

/**
 * Apple'in verdigi id_token'i (JWT) Apple'in acik anahtarlariyla dogrular.
 * @returns {import('../../application/ports.js').AppleIdentityVerifier}
 */
export const makeAppleIdentityVerifier = ({ clientId, now = Date.now }) => {
  let keys = new Map();
  let fetchedAt = -Infinity;
  let inFlight = null; // suren cekim: ayni anda gelen istekler ayni cevabi bekler

  const refresh = async () => {
    const res = await fetch(KEYS_URL);
    if (!res.ok) throw new Error('Apple anahtarlari alinamadi');
    const { keys: list } = await res.json();
    keys = new Map(list.map((jwk) => [jwk.kid, createPublicKey({ key: jwk, format: 'jwk' })]));
  };

  const getKey = async (kid) => {
    if (inFlight) await inFlight.catch(() => {}); // hata asagida "bilinmeyen anahtar" olarak doner
    const age = now() - fetchedAt;
    if ((!keys.has(kid) && age >= REFETCH_MIN_MS) || age > CACHE_MS) {
      fetchedAt = now(); // basarisiz cekim de sayilir: Apple'a hata halinde de yuklenilmez
      inFlight = refresh().finally(() => (inFlight = null));
      await inFlight;
    }
    const key = keys.get(kid);
    if (!key) throw new Error('Bilinmeyen Apple anahtari');
    return key;
  };

  return {
    enabled: Boolean(clientId),
    async verify(idToken, nonce) {
      const header = jwt.decode(idToken, { complete: true })?.header;
      if (!header?.kid) throw new Error('Gecersiz token');

      const payload = jwt.verify(idToken, await getKey(header.kid), {
        algorithms: ['RS256'],
        issuer: ISSUER,
        audience: clientId,
      });
      // Istemcinin urettigi tek kullanimlik deger: token'in baska bir oturumdan tasinmadigini gosterir
      if (!nonce || payload.nonce !== nonce) throw new Error('Nonce eslesmedi');

      const verified = payload.email_verified === true || payload.email_verified === 'true';
      return { sub: payload.sub, email: payload.email && verified ? payload.email.toLowerCase() : null };
    },
  };
};
