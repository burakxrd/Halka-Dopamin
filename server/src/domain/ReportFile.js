import { ValidationError } from './errors.js';

// Teslim ve paylasimlara eklenen dosyalar (odev PDF'i, sunum, fotograf...).
// Sinirlar sunucuda denetlenir; sayim ve toplam boyut kilit altinda (PgReportFileRepository).
export const FILE_MAX_BYTES = 10 * 1024 * 1024; // dosya basina 10 MB
export const FILE_MAX_PER_REPORT = 3;
export const FILE_QUOTA_PER_USER = 100 * 1024 * 1024; // kisinin butun dosyalari
export const FILE_QUOTA_PER_CIRCLE = 500 * 1024 * 1024; // grubun butun dosyalari
export const FILE_NAME_MAX = 120;

// Izin verilen turler. Tur istemcinin soyledigine gore degil, dosyanin ilk baytlarina gore belirlenir.
// HTML, SVG gibi tarayicida kod calistirabilecek turler bilerek yok; dosyalar her zaman indirilerek acilir.
export const FILE_TYPES = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  doc: 'application/msword',
  xls: 'application/vnd.ms-excel',
  ppt: 'application/vnd.ms-powerpoint',
};
export const FILE_MIMES = Object.values(FILE_TYPES);

const starts = (b, bytes, at = 0) => bytes.every((x, i) => b[at + i] === x);
const extOf = (name) => (/\.([a-z0-9]{1,5})$/i.exec(name)?.[1] ?? '').toLowerCase();
const UNSUPPORTED = 'Bu dosya türü desteklenmiyor. PDF, fotoğraf ya da Word, Excel, PowerPoint dosyası yükle.';

// Ad: yol ve kontrol karakterleri atilir, uzunluk sinirlanir; bossa "dosya"
// eslint-disable-next-line no-control-regex -- kontrol karakterlerini atmak icin bilerek
const BAD_CHARS = /[\u0000-\u001f\u007f"<>|*?:]/g;
const cleanName = (name) => {
  const base = String(name ?? '')
    .split(/[\\/]/)
    .pop()
    .replace(BAD_CHARS, '')
    .replace(/\s+/g, ' ')
    .trim();
  return base || 'dosya';
};

// Uzantiyi koruyarak kisaltir
const fit = (name, ext) => {
  const stem = name.slice(0, name.length - (extOf(name) ? extOf(name).length + 1 : 0)) || 'dosya';
  return `${stem.slice(0, FILE_NAME_MAX - ext.length - 1).trim()}.${ext}`;
};

export const ReportFile = {
  // bytes: Buffer. Turu icerikten bulur; Office turlerinde (zip / eski OLE) hangisi oldugunu uzanti soyler.
  // Doner: { name, ext, mime, size }. Ad, bulunan turun uzantisiyla biter.
  inspect(bytes, name) {
    if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw ValidationError('Dosya boş.');
    if (bytes.length > FILE_MAX_BYTES) throw ValidationError('Dosya en fazla 10 MB olabilir.');
    const clean = cleanName(name);
    const given = extOf(clean);
    let ext = null;
    if (starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) ext = 'pdf'; // %PDF-
    else if (starts(bytes, [0xff, 0xd8, 0xff])) ext = 'jpg';
    else if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ext = 'png';
    else if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) ext = 'webp';
    else if (starts(bytes, [0x50, 0x4b, 0x03, 0x04])) {
      // docx/xlsx/pptx birer zip; icinde Office'in tur listesi olmayan zip kabul edilmez
      if (['docx', 'xlsx', 'pptx'].includes(given) && bytes.includes('[Content_Types].xml')) ext = given;
    } else if (starts(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
      if (['doc', 'xls', 'ppt'].includes(given)) ext = given;
    }
    if (!ext) throw ValidationError(UNSUPPORTED);
    const named = given === ext || (ext === 'jpg' && given === 'jpeg') ? clean : `${clean}.${ext}`;
    return { name: named.length > FILE_NAME_MAX ? fit(named, extOf(named)) : named, ext, mime: FILE_TYPES[ext], size: bytes.length };
  },
};
