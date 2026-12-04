import { TooManyRequestsError } from '../../domain/errors.js';

// Basit, bellekte tutulan sabit pencereli sinirlayici (tek sunucu icin yeterli).
// Giris, kayit ve sifre sifirlama gibi tahmin saldirisina acik uclari korur.
export const makeRateLimit = ({ windowMs, max, now = Date.now }) => {
  const hits = new Map();
  let lastSweep = now();

  return (req, _res, next) => {
    const t = now();
    // Suresi dolan kayitlari ara ara temizle; bellek sismesin
    if (t - lastSweep > windowMs) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
      lastSweep = t;
    }
    const key = `${req.ip}|${req.baseUrl}${req.route?.path ?? req.path}`;
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(key, entry);
    }
    if (++entry.count > max) throw TooManyRequestsError('Çok fazla deneme yaptın. Birkaç dakika sonra tekrar dene.');
    next();
  };
};
