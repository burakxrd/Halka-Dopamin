import { isIP } from 'node:net';

// Yerel ya da ozel ag adresi mi (127/8, 10/8, 172.16/12, 192.168/16, ::1, fc00::/7, IPv4-eslenmis IPv6)
export const isLocalAddress = (ip) => {
  const a = String(ip ?? '').replace(/^::ffff:/i, '');
  if (isIP(a) === 4) {
    const [x, y] = a.split('.').map(Number);
    return x === 127 || x === 10 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168);
  }
  if (isIP(a) === 6) return a === '::1' || /^f[cd]/i.test(a);
  return false;
};

// IP sinirlari (giris, kayit, kod denemesi) req.ip'ye dayanir. Istek bir vekilden geldigi halde
// (X-Forwarded-For var) req.ip yerel bir adresse, butun kullanicilar tek kisi sayilir: bir kisi
// herkesin girisini kilitleyebilir. Bu durumda loglara bir kez uyari yazilir (saatte en fazla bir).
export const makeClientIpCheck = ({ warn = console.warn, everyMs = 60 * 60_000, now = Date.now } = {}) => {
  let last = -Infinity;
  return (req, _res, next) => {
    if (req.headers['x-forwarded-for'] && isLocalAddress(req.ip) && now() - last >= everyMs) {
      last = now();
      warn(
        `UYARI: vekilden gelen istegin IP'si ${req.ip} gorunuyor; IP sinirlari tum kullanicilari tek kisi sayar. ` +
          'TRUST_PROXY ve nginx real_ip (Cloudflare: CF-Connecting-IP) ayarini kontrol et.',
      );
    }
    next();
  };
};
