import { ValidationError } from './errors.js';

// Haftalik odak testi: PVT-B (Basner, Mollicone & Dinges, 2011).
// 3 dakika; uyaran 1-4 sn arasi rastgele aralikla gelir. PVT-B'ye ozgu esikler:
//   kopma (lapse)      : tepki >= 355 ms
//   erken basma        : uyaran yokken ya da < 100 ms'de dokunma
//   performans skoru   : 1 - (kopma + erken basma) / (gecerli uyaran + erken basma)
export const FOCUS_TEST = {
  durationMs: 180_000,
  minIsiMs: 1000,
  maxIsiMs: 4000,
  falseStartMs: 100,
  lapseMs: 355,
  timeoutMs: 10_000, // bu kadar beklenirse tepki "kopma" sayilir ve test devam eder
};

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const FocusTest = {
  // Istemciden gelen ham tepki sureleri dogrulanir, olcumler sunucuda hesaplanir
  score({ rts, falseStarts } = {}) {
    if (!Array.isArray(rts) || rts.length < 10 || rts.length > 200) throw ValidationError('Test tamamlanmadı.');
    if (!rts.every((x) => Number.isFinite(x) && x >= FOCUS_TEST.falseStartMs && x <= FOCUS_TEST.timeoutMs)) {
      throw ValidationError('Geçersiz tepki süresi.');
    }
    if (!Number.isInteger(falseStarts) || falseStarts < 0 || falseStarts > 500) throw ValidationError('Geçersiz değer.');

    const lapses = rts.filter((x) => x >= FOCUS_TEST.lapseMs).length;
    const score = 1 - (lapses + falseStarts) / (rts.length + falseStarts);
    return {
      score: Math.max(0, Math.round(score * 100)), // 0-100 odak puani
      medianRt: Math.round(median(rts)),
      speed: Math.round((rts.reduce((s, x) => s + 1000 / x, 0) / rts.length) * 100) / 100, // ortalama 1/RT (saniyede)
      lapses,
      falseStarts,
      stimuli: rts.length,
    };
  },
};
