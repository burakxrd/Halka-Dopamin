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
// Yon degistiren ve gorunmez Unicode karakterleri de (U+200B-200F, U+202A-202E, U+2066-2069): ad ters okunup yaniltmasin
const BAD_CHARS = /[\u0000-\u001f\u007f"<>|*?:\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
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

// Zip'in merkezi dizinindeki dosya adlari; dizin okunamazsa null. Dizin sonu kaydi dosyanin son 64 KB'indadir.
const zipNames = (b) => {
  const from = Math.max(0, b.length - 22 - 0xffff);
  let end = -1;
  for (let i = b.length - 22; i >= from; i--) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) return null;
  const count = b.readUInt16LE(end + 10);
  let p = b.readUInt32LE(end + 16);
  const names = [];
  for (let k = 0; k < count; k++) {
    if (p + 46 > end || b.readUInt32LE(p) !== 0x02014b50) return null;
    const len = b.readUInt16LE(p + 28);
    const skip = 46 + len + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
    if (p + skip > end) return null;
    names.push(b.toString('utf8', p + 46, p + 46 + len));
    p += skip;
  }
  return names;
};

// Office belgesi: tur listesi var, belgenin kendi klasoru var, icinde calistirilabilir dosya yok
const OFFICE_DIR = { docx: 'word/', xlsx: 'xl/', pptx: 'ppt/' };
const RUNNABLE = /\.(exe|dll|com|scr|bat|cmd|ps1|vbs|vbe|js|jse|wsf|hta|msi|jar|sh|lnk|app)$/i;
const isOffice = (b, ext) => {
  const names = zipNames(b);
  return Boolean(
    names &&
      names.includes('[Content_Types].xml') &&
      names.some((n) => n.startsWith(OFFICE_DIR[ext])) &&
      !names.some((n) => RUNNABLE.test(n)),
  );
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
      if (['docx', 'xlsx', 'pptx'].includes(given) && isOffice(bytes, given)) ext = given;
    } else if (starts(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
      if (['doc', 'xls', 'ppt'].includes(given)) ext = given;
    }
    if (!ext) throw ValidationError(UNSUPPORTED);
    const named = given === ext || (ext === 'jpg' && given === 'jpeg') ? clean : `${clean}.${ext}`;
    return { name: named.length > FILE_NAME_MAX ? fit(named, extOf(named)) : named, ext, mime: FILE_TYPES[ext], size: bytes.length };
  },
};
