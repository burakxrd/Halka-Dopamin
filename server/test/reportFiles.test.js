import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReportFile, FILE_MAX_BYTES } from '../src/domain/ReportFile.js';
import { makeFileSweeper } from '../src/application/circle/fileSweeper.js';
import { makeSupabaseStorage } from '../src/infrastructure/storage/supabaseStorage.js';
import { makeReportFiles, makeStorage } from './fakes.js';

const bytes = (...xs) => Buffer.from(xs.flat());
// Gercek zip yapisi: yerel basliklar, merkezi dizin, dizin sonu kaydi (icerik bos, sikistirma yok)
const zip = (names = ['[Content_Types].xml', 'ppt/presentation.xml']) => {
  const local = [];
  const central = [];
  let offset = 0;
  for (const n of names) {
    const name = Buffer.from(n);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    local.push(h, name);
    central.push(c, name);
    offset += 30 + name.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, dir, end]);
};
const docx = () => zip(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
const ole = () => bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0);

test('dosya turu icerikten bulunur, uzanti ona gore duzeltilir', () => {
  assert.equal(ReportFile.inspect(Buffer.from('%PDF-1.4'), 'odev.pdf').mime, 'application/pdf');
  assert.equal(ReportFile.inspect(Buffer.from('%PDF-1.4'), 'odev').name, 'odev.pdf');
  assert.equal(ReportFile.inspect(Buffer.from('%PDF-1.4'), 'odev.docx').name, 'odev.docx.pdf'); // ad yalan soyleyemez
  assert.equal(ReportFile.inspect(bytes(0xff, 0xd8, 0xff, 0xe0), 'foto.jpeg').name, 'foto.jpeg');
  assert.equal(ReportFile.inspect(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'a.png').ext, 'png');
  assert.equal(ReportFile.inspect(Buffer.from('RIFF....WEBPVP8 '), 'a.webp').ext, 'webp');
  assert.equal(ReportFile.inspect(zip(), 'sunum.pptx').ext, 'pptx');
  assert.equal(ReportFile.inspect(docx(), 'odev.docx').ext, 'docx');
  assert.equal(ReportFile.inspect(zip(['[Content_Types].xml', 'xl/workbook.xml']), 'tablo.xlsx').ext, 'xlsx');
  assert.equal(ReportFile.inspect(ole(), 'eski.doc').ext, 'doc');
});

test('izin verilmeyen turler reddedilir', () => {
  const no = (b, name) => assert.throws(() => ReportFile.inspect(b, name), /desteklenmiyor/);
  no(Buffer.from('<html><script>alert(1)</script>'), 'a.html');
  no(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'), 'a.svg');
  no(bytes(0x4d, 0x5a, 0x90, 0x00), 'oyun.exe');
  no(zip(['virus.js']), 'sunum.docx'); // Office olmayan zip
  no(zip(['[Content_Types].xml', 'word/document.xml']), 'tablo.xlsx'); // ici Word, adi Excel
  no(zip(['[Content_Types].xml', 'word/document.xml', 'word/ek.exe']), 'odev.docx'); // icinde calistirilabilir dosya
  // Office'in tur listesi yalnizca metin olarak geciyor, dizinde yok
  no(Buffer.concat([bytes(0x50, 0x4b, 0x03, 0x04), Buffer.from('evil.exe MZ [Content_Types].xml word/')]), 'rapor.docx');
  no(docx().subarray(0, 40), 'yarim.docx'); // dizini olmayan, kesilmis zip
  no(zip(), 'arsiv.zip'); // zip uzantisi kabul edilmez
  no(ole(), 'eski.msi');
  assert.throws(() => ReportFile.inspect(Buffer.alloc(0), 'a.pdf'), /boş/);
  assert.throws(() => ReportFile.inspect(Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(FILE_MAX_BYTES)]), 'a.pdf'), /10 MB/);
});

test('dosya adi temizlenir ve kisaltilir, uzanti korunur', () => {
  const pdf = Buffer.from('%PDF-1.4');
  assert.equal(ReportFile.inspect(pdf, '../../etc/x\u0000\u0007"y".pdf').name, 'xy.pdf');
  assert.equal(ReportFile.inspect(pdf, '').name, 'dosya.pdf');
  // Yon degistiren ve gorunmez karakterler atilir: "odev<RLO>fdp.exe" ters okunup yaniltmasin
  assert.equal(ReportFile.inspect(pdf, 'odev\u202efdp.exe').name, 'odevfdp.exe.pdf');
  assert.equal(ReportFile.inspect(pdf, 'a\u200bb\u2066c\u200fd.pdf').name, 'abcd.pdf');
  const long = ReportFile.inspect(pdf, `${'ç'.repeat(300)}.pdf`).name;
  assert.equal(long.length, 120);
  assert.match(long, /\.pdf$/);
});

test('silme kuyrugu depolamadan silinir; depolama hata verirse kuyruk kalir', async () => {
  const reportFiles = makeReportFiles();
  const storage = makeStorage();
  storage.objects.set('c/r/1', 'x');
  reportFiles.trashed.push({ id: 1, path: 'c/r/1' });
  storage.fail = true;
  await assert.rejects(makeFileSweeper({ reportFiles, storage })());
  assert.equal(reportFiles.trashed.length, 1);
  storage.fail = false;
  assert.equal(await makeFileSweeper({ reportFiles, storage })(), 1);
  assert.equal(reportFiles.trashed.length, 0);
  assert.equal(storage.objects.size, 0);
});

test('Supabase depolama: anahtar basligi, yol, imzali baglanti, alan kurulumu', async () => {
  const calls = [];
  const reply = { '/storage/v1/bucket': 409 };
  const fetch = async (url, init) => {
    calls.push({ url, ...init });
    const path = new URL(url).pathname;
    if (path.startsWith('/storage/v1/object/sign/')) return new Response(JSON.stringify({ signedURL: '/object/sign/teslimler/c/r/1?token=abc' }));
    return new Response('{}', { status: reply[path] ?? 200 });
  };
  const s = makeSupabaseStorage({ url: 'https://proje.supabase.co/', key: 'sb_secret_x', fetch });
  assert.equal(s.enabled, true);
  await s.put('c/r/1', Buffer.from('%PDF-'), 'application/pdf');
  assert.equal(calls[0].url, 'https://proje.supabase.co/storage/v1/object/teslimler/c/r/1');
  assert.equal(calls[0].headers.apikey, 'sb_secret_x');
  assert.equal(calls[0].headers.Authorization, undefined); // yeni anahtar JWT degil
  assert.equal(calls[0].headers['Content-Type'], 'application/pdf');

  const url = await s.signedUrl('c/r/1', 'ödev 1.pdf');
  assert.equal(url, 'https://proje.supabase.co/storage/v1/object/sign/teslimler/c/r/1?token=abc&download=%C3%B6dev%201.pdf');

  await s.ensureBucket(); // var: sinirlar guncellenir
  const [create, update] = calls.slice(-2);
  assert.equal(JSON.parse(create.body).public, false);
  assert.equal(update.method, 'PUT');

  await s.remove(['c/r/1']);
  assert.deepEqual(JSON.parse(calls.at(-1).body), { prefixes: ['c/r/1'] });

  const legacy = makeSupabaseStorage({ url: 'https://p.supabase.co', key: 'eyJhbGciOi', fetch });
  await legacy.put('a/b/c', Buffer.from('x'), 'image/png');
  assert.equal(calls.at(-1).headers.Authorization, 'Bearer eyJhbGciOi');
  assert.equal(makeSupabaseStorage({}).enabled, false);
});
