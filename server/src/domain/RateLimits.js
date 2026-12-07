// Oturum acmis kullanici basina istek sinirlari. Sunucu bu degerleri uclarda uygular.
// perTarget: ayni hedefe (ornegin ayni arkadasa) ayrica uygulanan daha dar sinir.
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const USER_RATE_LIMITS = Object.freeze({
  poke: { windowMs: HOUR, max: 20, perTarget: 3 },
  support: { windowMs: HOUR, max: 30, perTarget: 5 },
  export: { windowMs: HOUR, max: 5 },
  invite: { windowMs: HOUR, max: 10 },
  gameCreate: { windowMs: HOUR, max: 20 },
  gameMove: { windowMs: MINUTE, max: 120 },
  pushSubscribe: { windowMs: HOUR, max: 10 },
});
