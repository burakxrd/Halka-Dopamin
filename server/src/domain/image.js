import { ValidationError } from './errors.js';

// Istemcide kucultulmus resim: yalnizca JPEG/PNG/WebP veri adresi (SVG gibi kod tasiyabilen turler kabul edilmez)
const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

export function validateImage(image, max) {
  if (image == null || image === '') return null;
  const value = String(image);
  if (!IMAGE_RE.test(value)) throw ValidationError('Fotoğraf JPEG, PNG ya da WebP olmalı.');
  if (value.length > max) throw ValidationError('Fotoğraf çok büyük.');
  return value;
}
