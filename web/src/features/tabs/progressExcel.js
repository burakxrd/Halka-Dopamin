// Gelisim istatistiklerini grafikli bir Excel (.xlsx) dosyasina cevirir.
// Kutuphane eklememek icin dosya elle yazilir: .xlsx, icinde XML dosyalari olan bir zip'tir.
// Zip sikistirmasiz ("store") yazilir; dosya birkac yuz KB'yi gecmez.
// Saf JS'dir (DOM yok): sayfa yalnizca dugmeye basilinca import eder.

const CRAVING_LABELS = { social: 'Sosyal medya', snack: 'Atıştırmalık', video: 'Video / oyun', shopping: 'Alışveriş', smoking: 'Sigara', other: 'Başka bir şey' };
const MOOD_TEXT = { hard: 'Zor geçti', flat: 'Normal geçti', good: 'İyi geçti', great: 'Harika geçti' };
const DAYS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// Kullanicinin yazdigi metin (aliskanlik adi, soz) XML'i bozmasin: kacis + XML'de yasak kontrol karakterleri
const esc = (s) =>
  String(s)
    // eslint-disable-next-line no-control-regex -- amac tam olarak kontrol karakterlerini silmek
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const colName = (i) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

// Hucre stilleri (styles.xml'deki cellXfs sirasi)
const S = { title: 1, head: 2, bold: 3 };

// ---------- Sayfa icerigi ----------

// Bir donemin verisinden satirlari ve grafikleri cikarir. Satir: hucre dizisi; hucre: metin, sayi, null ya da { v, s }.
function buildSheet(name, title, data) {
  const rows = [];
  const charts = [];
  const add = (...cells) => rows.push(cells);
  const blank = () => rows.push([]);
  const head = (...cells) => add(...cells.map((v) => ({ v, s: S.head })));
  const section = (text) => {
    blank();
    add({ v: text, s: S.bold });
  };
  // Tablonun ilk iki sutunundan (kategori, deger) grafik
  const chartOf = (kind, chartTitle, firstRow, items, color, max) => {
    if (!items.length) return;
    const last = firstRow + items.length - 1;
    charts.push({
      kind,
      title: chartTitle,
      max,
      color,
      cat: { ref: `'${name}'!$A$${firstRow}:$A$${last}`, values: items.map((x) => x[0]) },
      val: { ref: `'${name}'!$B$${firstRow}:$B$${last}`, values: items.map((x) => x[1]) },
    });
  };

  add({ v: `Halka · ${title}`, s: S.title });
  blank();
  add({ v: 'Ortalama tamamlama (%)', s: S.bold }, data.average);
  add({ v: 'Önceki döneme göre (puan)', s: S.bold }, data.change);
  if (data.best) add({ v: 'En iyi', s: S.bold }, data.best);

  // Tamamlama: gun (hafta, ay) ya da ay (yil) bazinda
  const bars = (data.bars ?? []).filter((b) => !b.future);
  const hasDaily = bars.some((b) => b.mood || b.promise);
  section('Tamamlama');
  head('Dönem', 'Tamamlama (%)', ...(hasDaily ? ['Gün nasıl geçti', 'Söz', 'Söz tutuldu mu'] : []));
  const barStart = rows.length + 1;
  for (const b of bars) {
    add(b.name, b.value, ...(hasDaily ? [MOOD_TEXT[b.mood] ?? null, b.promise?.text ?? null, b.promise ? (b.promise.done ? 'Evet' : 'Hayır') : null] : []));
  }
  chartOf('col', 'Tamamlama (%)', barStart, bars.map((b) => [b.name, b.value]), 'A855F7', 100);

  if (data.habits?.length) {
    section('Alışkanlıklar');
    head('Alışkanlık', 'Tamamlama (%)', 'Son 7 gün değişim (puan)');
    const start = rows.length + 1;
    for (const h of data.habits) add(h.name, h.rate, h.trend);
    chartOf('bar', 'Alışkanlık bazında tamamlama (%)', start, data.habits.map((h) => [h.name, h.rate]), '30D158', 100);
  }

  const fs = data.focusSessions;
  section('Odak seansları');
  if (fs?.sessions) {
    add({ v: 'Toplam (dk)', s: S.bold }, fs.minutes);
    add({ v: 'Seans', s: S.bold }, fs.sessions);
    add({ v: 'Önceki dönem (dk)', s: S.bold }, fs.previous);
    blank();
    head('Dönem', 'Odak (dk)');
    const past = fs.bars.filter((b) => !b.future);
    const start = rows.length + 1;
    for (const b of past) add(b.name, b.minutes);
    chartOf('col', 'Odak süresi (dk)', start, past.map((b) => [b.name, b.minutes]), '20B8A0');
  } else add('Bu dönemde odak seansı yok.');

  section('Odak testi');
  const tests = data.focusTests ?? [];
  if (tests.length) {
    head('Tarih', 'Puan', 'Ortalama tepki (ms)', 'Dalma');
    const start = rows.length + 1;
    for (const t of tests) add(t.day, t.score, t.medianRt, t.lapses);
    if (tests.length > 1) chartOf('line', 'Odak puanı', start, tests.map((t) => [t.day, t.score]), '0A84FF', 100);
  } else add('Bu dönemde odak testi yok.');
  if (data.focusBaseline) add({ v: 'Başlangıç puanı', s: S.bold }, data.focusBaseline.score, data.focusBaseline.day);

  const cr = data.cravings;
  section('Canının çektiği zamanlar');
  if (cr?.total) {
    add({ v: 'Toplam', s: S.bold }, cr.total);
    add({ v: 'Vazgeçtin', s: S.bold }, cr.passed);
    if (cr.peak) add({ v: 'En çok', s: S.bold }, cr.peak);
    blank();
    head('Tür', 'Kez', 'Vazgeçtin');
    for (const t of cr.types) add(CRAVING_LABELS[t.type] ?? t.type, t.count, t.passed);
    blank();
    head('Saat', ...DAYS);
    for (const r of cr.heat) add(r.label, ...r.cells);
  } else add('Bu dönemde kayıt yok.');

  const pr = data.promises;
  if (pr?.total) {
    section('Sözler');
    add({ v: 'Verilen', s: S.bold }, pr.total);
    add({ v: 'Tutulan', s: S.bold }, pr.kept);
    if (!hasDaily && pr.items?.length) {
      blank();
      head('Tarih', 'Söz', 'Tutuldu mu');
      for (const x of pr.items) add(x.day, x.text, x.done ? 'Evet' : 'Hayır');
    }
  }

  if (data.mirror) {
    section('Bu ayın özeti');
    add({ v: 'Vazgeçtiğin', s: S.bold }, data.mirror.cravingsPassed);
    add({ v: 'Odak süresi (dk)', s: S.bold }, data.mirror.focusMinutes);
    add({ v: 'Okunan sayfa', s: S.bold }, data.mirror.pages);
    add({ v: 'Hepsini yaptığın gün', s: S.bold }, data.mirror.perfectDays);
  }
  if (data.chain) {
    section('Yılın günleri');
    add({ v: 'Alışkanlık yapılan gün', s: S.bold }, data.chain.daysThisYear);
    add({ v: 'Seri (gün)', s: S.bold }, data.chain.streak);
  }

  return { name, rows, charts };
}

// ---------- XML parcalari ----------

function sheetXml(sheet, hasDrawing) {
  const rowXml = sheet.rows
    .map((cells, r) => {
      const cs = cells
        .map((cell, c) => {
          const { v, s } = cell != null && typeof cell === 'object' ? cell : { v: cell };
          if (v == null || v === '') return '';
          const ref = `${colName(c)}${r + 1}`;
          const st = s ? ` s="${s}"` : '';
          if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
          return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
        })
        .join('');
      return `<row r="${r + 1}">${cs}</row>`;
    })
    .join('');
  const cols = '<cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="3" width="16" customWidth="1"/><col min="4" max="4" width="40" customWidth="1"/><col min="5" max="8" width="14" customWidth="1"/></cols>';
  return `${XML}<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">${cols}<sheetData>${rowXml}</sheetData>${hasDrawing ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
}

// Grafikler tablolarin sagina, alt alta
function drawingXml(count) {
  const anchors = Array.from({ length: count }, (_, i) => {
    const top = i * 20;
    return `<xdr:twoCellAnchor><xdr:from><xdr:col>9</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${top}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>18</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${top + 18}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Grafik ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" xmlns:r="${NS_REL}" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
  }).join('');
  return `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="${NS_A}">${anchors}</xdr:wsDr>`;
}

function chartXml(ch) {
  const n = ch.cat.values.length;
  const strPts = ch.cat.values.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v ?? '')}</c:v></c:pt>`).join('');
  const numPts = ch.val.values.map((v, i) => (v == null ? '' : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`)).join('');
  const fill = `<a:solidFill><a:srgbClr val="${ch.color}"/></a:solidFill>`;
  const isLine = ch.kind === 'line';
  const ser =
    `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${esc(ch.title)}</c:v></c:tx>` +
    (isLine ? `<c:spPr><a:ln w="28575">${fill}</a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${fill}</c:spPr></c:marker>` : `<c:spPr>${fill}</c:spPr><c:invertIfNegative val="0"/>`) +
    `<c:cat><c:strRef><c:f>${esc(ch.cat.ref)}</c:f><c:strCache><c:ptCount val="${n}"/>${strPts}</c:strCache></c:strRef></c:cat>` +
    `<c:val><c:numRef><c:f>${esc(ch.val.ref)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${n}"/>${numPts}</c:numCache></c:numRef></c:val>` +
    (isLine ? '<c:smooth val="0"/>' : '') +
    '</c:ser>';
  const axes = '<c:axId val="1"/><c:axId val="2"/>';
  const plot = isLine
    ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/>${axes}</c:lineChart>`
    : `<c:barChart><c:barDir val="${ch.kind}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="60"/>${axes}</c:barChart>`;
  // Yatay cubukta (bar) kategori ekseni solda, deger ekseni altta
  const horiz = ch.kind === 'bar';
  const tick = '<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>';
  const catAx = `<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="${horiz ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/>${tick}<c:crossAx val="2"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`;
  const valAx = `<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/>${ch.max ? `<c:max val="${ch.max}"/>` : ''}<c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln><a:solidFill><a:srgbClr val="E5E5EA"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="0"/>${tick}<c:crossAx val="1"/><c:crosses val="${horiz ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
  const titleXml = `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="tr-TR" sz="1200" b="1"/><a:t>${esc(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
  return `${XML}<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="${NS_REL}"><c:roundedCorners val="0"/><c:chart>${titleXml}<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}${catAx}${valAx}</c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}

const STYLES =
  `${XML}<styleSheet xmlns="${NS_MAIN}">` +
  '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="15"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE4FB"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function packageFiles(sheets) {
  const files = [];
  const overrides = [];
  const put = (path, body, type) => {
    files.push([path, body]);
    if (type) overrides.push(`<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-${type}"/>`);
  };
  const rels = (list) => `${XML}<Relationships xmlns="${NS_PKG}">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${NS_REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

  put('_rels/.rels', rels([['rId1', 'officeDocument', 'xl/workbook.xml']]));
  put('xl/workbook.xml', `${XML}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`, 'officedocument.spreadsheetml.sheet.main+xml');
  put('xl/_rels/workbook.xml.rels', rels([...sheets.map((_, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), [`rId${sheets.length + 1}`, 'styles', 'styles.xml']]));
  put('xl/styles.xml', STYLES, 'officedocument.spreadsheetml.styles+xml');

  let chartNo = 0;
  sheets.forEach((s, i) => {
    const n = i + 1;
    const has = s.charts.length > 0;
    put(`xl/worksheets/sheet${n}.xml`, sheetXml(s, has), 'officedocument.spreadsheetml.worksheet+xml');
    if (!has) return;
    put(`xl/worksheets/_rels/sheet${n}.xml.rels`, rels([['rId1', 'drawing', `../drawings/drawing${n}.xml`]]));
    put(`xl/drawings/drawing${n}.xml`, drawingXml(s.charts.length), 'officedocument.drawing+xml');
    const chartRels = s.charts.map((ch) => {
      chartNo++;
      put(`xl/charts/chart${chartNo}.xml`, chartXml(ch), 'officedocument.drawingml.chart+xml');
      return `chart${chartNo}.xml`;
    });
    put(`xl/drawings/_rels/drawing${n}.xml.rels`, rels(chartRels.map((f, k) => [`rId${k + 1}`, 'chart', `../charts/${f}`])));
  });

  files.unshift([
    '[Content_Types].xml',
    `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.join('')}</Types>`,
  ]);
  return files;
}

// ---------- Zip (sikistirmasiz) ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function zip(entries) {
  const enc = new TextEncoder();
  const DOS_TIME = 0;
  const DOS_DATE = (1 << 5) | 1; // 1980-01-01: tarih Excel icin onemsiz
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [path, body] of entries) {
    const name = enc.encode(path);
    const data = enc.encode(body);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 dosya adi
    local.setUint16(8, 0, true); // store
    local.setUint16(10, DOS_TIME, true);
    local.setUint16(12, DOS_DATE, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, DOS_TIME, true);
    cd.setUint16(14, DOS_DATE, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);

  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// periods: [{ name: 'Haftalık', title: 'Bu hafta', data }] -> .xlsx baytlari
export function buildProgressXlsx(periods) {
  const sheets = periods.map((p) => buildSheet(p.name, p.title, p.data));
  return zip(packageFiles(sheets));
}
