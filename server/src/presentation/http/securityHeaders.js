import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Apple ile giris: SDK bu adresten yuklenir, giris penceresi appleid.apple.com'da acilir
const APPLE_SDK = 'https://appleid.cdn-apple.com';
const APPLE_AUTH = 'https://appleid.apple.com';

// index.html'deki satir ici betiklerin (ilk boyamadan once tema) ozetleri. Dosyadan okunur ki betik
// degisince CSP elle guncellenmeden de dogru kalsin. 'unsafe-inline' yerine yalnizca bu betikler calisir.
export const inlineScriptHashes = (html) =>
  [...html.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .filter((code) => code.trim())
    .map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);

export const contentSecurityPolicy = (hashes = []) =>
  [
    "default-src 'self'",
    `script-src 'self' ${[...hashes, APPLE_SDK].join(' ')}`,
    // React'in style ozellikleri ve SVG ikonlarindaki satir ici stiller icin; betik calistiramaz
    "style-src 'self' 'unsafe-inline'",
    // Profil ve paylasim fotograflari data: adresi, yukleme onizlemesi blob: adresi
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' ${APPLE_AUTH}`,
    `frame-src ${APPLE_AUTH}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

// Butun cevaplara eklenen guvenlik basliklari. staticDir verilmisse index.html'den betik ozetleri alinir.
export const makeSecurityHeaders = ({ staticDir } = {}) => {
  const index = staticDir && join(staticDir, 'index.html');
  const hashes = index && existsSync(index) ? inlineScriptHashes(readFileSync(index, 'utf8')) : [];
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': contentSecurityPolicy(hashes),
    // Tarayici bu adrese 180 gun yalnizca HTTPS ile gelir. Alt alan adlari ve preload bilerek yok:
    // ayni alan adindaki baska servisler etkilenmesin. Duz HTTP'de (yerel gelistirme) tarayicilar yok sayar.
    'Strict-Transport-Security': 'max-age=15552000',
  };
  return (_req, res, next) => {
    res.set(headers);
    next();
  };
};
