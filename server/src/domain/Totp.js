import { createHmac, randomBytes } from 'node:crypto';

// Dogrulama uygulamasi (Google Authenticator, 2FAS...) kodlari: RFC 6238, SHA-1, 30 saniye, 6 hane.
export const TOTP_STEP_MS = 30_000;
export const TOTP_DIGITS = 6;
export const TOTP_WINDOW = 1; // saat kaymasi icin onceki ve sonraki adim da kabul edilir
export const TOTP_MAX_FAILURES = 10; // ust uste bu kadar yanlistan sonra yalnizca e-posta kodu calisir

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; // base32 (RFC 4648)

export const base32Encode = (buf) => {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
};

export const base32Decode = (text) => {
  const clean = String(text).toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) throw new Error('Gecersiz base32');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
};

// Belirli bir zaman adimindaki kod (RFC 4226 dinamik kesme)
export const totpAt = (secret, step, digits = TOTP_DIGITS) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  const bin = mac.readUInt32BE(offset) & 0x7fffffff;
  return String(bin % 10 ** digits).padStart(digits, '0');
};

export const Totp = {
  newSecret: () => base32Encode(randomBytes(20)), // 160 bit, uygulamalarin bekledigi uzunluk

  stepAt: (ms) => Math.floor(ms / TOTP_STEP_MS),

  // Kullanicinin yazdigi kod: bosluklar atilir, tam 6 rakam olmali
  normalize: (code) => {
    const clean = String(code ?? '').replace(/\s+/g, '');
    return /^\d{6}$/.test(clean) ? clean : null;
  },

  // Kod tutuyorsa tuttugu adimi, tutmuyorsa null doner. lastStep ve oncesi kabul edilmez: ayni kod iki kez kullanilamaz.
  match(secret, code, nowMs, lastStep = -1) {
    const clean = Totp.normalize(code);
    if (!clean) return null;
    const now = Totp.stepAt(nowMs);
    for (let d = -TOTP_WINDOW; d <= TOTP_WINDOW; d++) {
      const step = now + d;
      if (step > lastStep && totpAt(secret, step) === clean) return step;
    }
    return null;
  },

  // Dogrulama uygulamasini acan baglanti (telefonda dokununca uygulama acilir; masaustunde QR'a cevrilir)
  uri: (secret, email) =>
    `otpauth://totp/${encodeURIComponent(`Halka:${email}`)}?secret=${secret}&issuer=Halka&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_MS / 1000}`,
};
