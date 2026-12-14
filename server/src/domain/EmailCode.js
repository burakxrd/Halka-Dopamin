// E-postayla gelen tek kullanimlik onay kodu: sifresi olmayan (yalnizca Apple ile acilan) hesaplarda
// geri alinamaz islemleri onaylar. Calinan bir oturum anahtari tek basina yetmez; e-postaya da erisim gerekir.
// login: sifreyle giriste ikinci adim. totp-off: dogrulama uygulamasini kaldirma.
export const EMAIL_CODE_PURPOSES = ['delete', 'set-password', 'login', 'totp-off'];
// Profil ekranindan istenebilen amaclar (giris kodu yalnizca giris biletiyle gonderilir)
export const PROFILE_CODE_PURPOSES = ['delete', 'set-password', 'totp-off'];
export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000; // 10 dakika gecerli
export const EMAIL_CODE_MAX_ATTEMPTS = 5; // bu kadar yanlis denemeden sonra kod yanar
export const EMAIL_CODE_COOLDOWN_MS = 60 * 1000; // ayni amacla dakikada en fazla bir kod
export const EMAIL_CODE_MAX_PER_DAY = 5; // ayni amacla gunde en fazla bu kadar kod (en fazla 25 deneme)
// Giris kodu gunluk kullanimda: yazim hatasiyla kilitlenmesin diye daha genis (en fazla 50 deneme, 1 milyonda)
export const LOGIN_CODE_MAX_PER_DAY = 10;

export const EmailCode = {
  isPurpose: (p) => EMAIL_CODE_PURPOSES.includes(p),
  maxPerDay: (p) => (p === 'login' ? LOGIN_CODE_MAX_PER_DAY : EMAIL_CODE_MAX_PER_DAY),
  // Kullanicinin yazdigi kod: bosluklar atilir, tam 6 rakam olmali
  normalize: (code) => {
    const clean = String(code ?? '').replace(/\s+/g, '');
    return /^\d{6}$/.test(clean) ? clean : null;
  },
};
