import { TooManyRequestsError } from '../../domain/errors.js';

// Basit, bellekte tutulan sabit pencereli sayac (tek sunucu icin yeterli).
const makeCounter = ({ windowMs, now }) => {
  const hits = new Map();
  let lastSweep = now();
  // Sayaci bir artirir; sinir asildiysa true doner
  const over = (key, max) => {
    const t = now();
    // Suresi dolan kayitlari ara ara temizle; bellek sismesin
    if (t - lastSweep > windowMs) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
      lastSweep = t;
    }
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(key, entry);
    }
    return ++entry.count > max;
  };
  // Sayaci artirmadan: hak bitmis mi
  over.full = (key, max) => {
    const e = hits.get(key);
    return !!e && e.resetAt > now() && e.count >= max;
  };
  return over;
};

// baseUrl istekte yazildigi gibi gelir, rota ise buyuk/kucuk harf ayirmaz: /API/auth ayri sayac acmasin
const routeOf = (req) => `${req.baseUrl.toLowerCase()}${req.route?.path ?? req.path.toLowerCase()}`;

// IP basina sinir: giris, kayit ve sifre sifirlama gibi tahmin saldirisina acik uclari korur.
// key verilirse sayac IP yerine ona gore tutulur (or. giriste e-posta: farkli IP'lerden tek hesaba deneme)
// scope verilirse sayac rotaya gore degil o adla tutulur: ayni ara birden cok rotada ortak sayar
export const makeRateLimit = ({ windowMs, max, key, scope, now = Date.now }) => {
  const over = makeCounter({ windowMs, now });
  return (req, _res, next) => {
    const k = key ? `key:${key(req)}` : req.ip;
    if (over(`${k}|${scope ?? routeOf(req)}`, max)) throw TooManyRequestsError('Çok fazla deneme yaptın. Birkaç dakika sonra tekrar dene.');
    next();
  };
};

// Kullanici basina sinir (requireAuth'tan sonra calisir). target verilirse ayni hedefe
// ayrica perTarget siniri uygulanir; hedef sinirina takilan istek genel hakki tuketmez.
export const makeUserRateLimit = ({ windowMs, max, perTarget, target, now = Date.now }) => {
  const over = makeCounter({ windowMs, now });
  return (req, _res, next) => {
    const who = `${req.userId ?? `ip:${req.ip}`}|${routeOf(req)}`;
    const to = target && perTarget ? target(req) : undefined;
    const busy = () => TooManyRequestsError('Çok sık istek gönderdin. Biraz sonra tekrar dene.');
    // Once genel hak: dolmussa yeni hedef kaydi acilmaz (bellek sismesin)
    if (over.full(who, max)) throw busy();
    if (typeof to === 'string' && to && to.length <= 64 && over(`${who}|${to}`, perTarget)) throw busy();
    if (over(who, max)) throw busy();
    next();
  };
};
