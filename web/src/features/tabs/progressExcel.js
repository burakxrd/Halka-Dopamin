// Gelisim istatistiklerini grafikli bir Excel (.xlsx) dosyasina cevirir.
// Kutuphane eklememek icin dosya elle yazilir: .xlsx, icinde XML dosyalari olan bir zip'tir.
// Zip sikistirmasiz ("store") yazilir; dosya birkac yuz KB'yi gecmez.
// Saf JS'dir (DOM yok): sayfa yalnizca dugmeye basilinca import eder.

const MOOD_TEXT = { hard: 'Zor geçti', flat: 'Normal geçti', good: 'İyi geçti', great: 'Harika geçti' };
// Grup gelisimi: ekrandaki renkler (theme.css .contrib); en cok kullanilan 5 baslik, kalani gri
const TOPIC_COLORS = ['257DE0', 'F47230', '00B894', 'F2A600', 'EE7FAC'];
const REST_COLOR = 'A1A1AA';
const CHART_MEMBERS = 15; // kalabalik grupta grafik okunur kalsin; tabloda herkes var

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
  const chartOf = (kind, chartTitle, firstRow, items, color, opts = {}) => {
    if (!items.length) return;
    const last = firstRow + items.length - 1;
    charts.push({
      kind,
      title: chartTitle,
      ...opts,
      cat: { ref: `'${name}'!$A$${firstRow}:$A$${last}`, values: items.map((x) => x[0]) },
      series: [{ name: chartTitle, color, ref: `'${name}'!$B$${firstRow}:$B$${last}`, values: items.map((x) => x[1]) }],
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
  chartOf('col', 'Tamamlama (%)', barStart, bars.map((b) => [b.name, b.value]), 'A855F7', { percent: true });

  if (data.habits?.length) {
    section('Alışkanlıklar');
    head('Alışkanlık', 'Tamamlama (%)', 'Son 7 gün değişim (puan)');
    const start = rows.length + 1;
    for (const h of data.habits) add(h.name, h.rate, h.trend);
    chartOf('bar', 'Alışkanlık bazında tamamlama (%)', start, data.habits.map((h) => [h.name, h.rate]), '30D158', { percent: true });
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
    if (tests.length > 1) chartOf('line', 'Odak puanı', start, tests.map((t) => [t.day, t.score]), '0A84FF', { max: 100 });
  } else add('Bu dönemde odak testi yok.');
  if (data.focusBaseline) add({ v: 'Başlangıç puanı', s: S.bold }, data.focusBaseline.score, data.focusBaseline.day);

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

// Ortak projelerde kim, hangi basliga kac paylasim yapti. Her proje ve donem icin bir tablo ve yigilmis cubuk grafik.
// groups: { more, projects: [{ title, group, periods: [{ title, data }] }] }; data /circle/contributions yanitidir.
function buildGroupSheet(name, groups) {
  const rows = [[{ v: 'Halka · Grup gelişimi', s: S.title }]];
  const charts = [];
  const head = (cells) => rows.push(cells.map((v) => ({ v, s: S.head })));
  if (!groups.projects.length) rows.push([], ['Grubunla ortak bir projen olduğunda kimin neye katkı sağladığı burada görünür.']);
  if (groups.more) rows.push([`En son açılan ${groups.projects.length} proje gösteriliyor; ${groups.more} proje daha var.`]);

  for (const p of groups.projects) {
    rows.push([], [{ v: p.group ? `${p.title} · ${p.group}` : p.title, s: S.title }]);
    for (const { title, data } of p.periods) {
      rows.push([], [{ v: title, s: S.bold }]);
      const anchor = rows.length - 1;
      if (!data.total) {
        rows.push(['Bu dönemde paylaşım yok.']);
        continue;
      }
      rows.push([{ v: 'Toplam paylaşım', s: S.bold }, data.total]);
      head(['Üye', 'Paylaşım', 'Biten iş', 'Payı (%)', 'Etkin gün', 'Etkinlik (%)', 'Gruba katıldı', 'Gruptan ayrıldı']);
      const label = (m) => `${m.name}${m.me ? ' (sen)' : ''}${m.left ? ' (ayrıldı)' : ''}`;
      for (const m of data.members) rows.push([label(m), m.count, m.done, m.sharePct, `${m.days} / ${m.possibleDays}`, m.activePct, m.joined, m.left ? m.leftOn ?? 'Tarih bilinmiyor' : null]);

      // Neye katki sagladi: uye x baslik. Renk basliga bagli, donem degisince ayni kalir.
      const colored = data.topics.slice(0, TOPIC_COLORS.length);
      const countOf = (m, match) => m.topics.reduce((n, t) => n + (match(t.name) ? t.count : 0), 0);
      const active = data.members.filter((m) => m.count);
      const series = [
        ...colored.map((t, i) => ({ name: t, color: TOPIC_COLORS[i], of: (m) => countOf(m, (x) => x === t) })),
        {
          name: data.topics.length > colored.length ? 'Diğer' : colored.length ? 'Başlıksız' : 'Paylaşım',
          color: colored.length ? REST_COLOR : TOPIC_COLORS[0],
          of: (m) => countOf(m, (x) => !colored.includes(x)),
        },
      ].filter((x) => active.some((m) => x.of(m)));
      rows.push([]);
      head(['Neye katkı sağladı', ...series.map((x) => x.name)]);
      const first = rows.length + 1;
      for (const m of active) rows.push([label(m), ...series.map((x) => x.of(m))]);
      const shown = active.slice(0, CHART_MEMBERS);
      const last = first + shown.length - 1;
      charts.push({
        kind: 'bar',
        stacked: true,
        anchor,
        title: `${p.title} · ${title}: kim neye katkı sağladı`,
        cat: { ref: `'${name}'!$A$${first}:$A$${last}`, values: shown.map(label) },
        series: series.map((x, i) => {
          const col = colName(i + 1);
          return { name: x.name, color: x.color, ref: `'${name}'!$${col}$${first}:$${col}$${last}`, values: shown.map(x.of) };
        }),
      });
    }
  }
  return { name, rows, charts, cols: [30, 16, 16, 16, 16, 16, 16, 18] };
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
  const widths = sheet.cols ?? [30, 16, 16, 40, 14, 14, 14, 14];
  const cols = `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
  return `${XML}<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">${cols}<sheetData>${rowXml}</sheetData>${hasDrawing ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
}

// Grafigin satir olarak yuksekligi: yatay cubukta kategori sayisina gore, cubuklar hep ayni kalinlikta dursun
const chartRows = (ch) => (ch.kind === 'bar' ? Math.ceil(ch.cat.values.length * 1.7) + (ch.stacked ? 7 : 4) : 16);

// Grafikler tablolarin sagina, alt alta. anchor verilirse kendi tablosunun hizasindan once baslamaz.
function drawingXml(charts) {
  let next = 0;
  const anchors = charts.map((ch, i) => {
    const top = Math.max(next, ch.anchor ?? 0);
    const bottom = top + chartRows(ch);
    next = bottom + 2;
    return `<xdr:twoCellAnchor><xdr:from><xdr:col>9</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${top}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>18</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${bottom}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Grafik ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" xmlns:r="${NS_REL}" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
  }).join('');
  return `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="${NS_A}">${anchors}</xdr:wsDr>`;
}

const solid = (hex) => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;
const NO_LINE = '<a:ln><a:noFill/></a:ln>';
// Rengi beyaza dogru acar (amount: 0-1)
const lighten = (hex, amount) =>
  [0, 2, 4]
    .map((i) => parseInt(hex.slice(i, i + 2), 16))
    .map((v) => Math.round(v + (255 - v) * amount).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
const textPr = (size, color, bold = false) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="${bold ? 1 : 0}">${solid(color)}</a:defRPr></a:pPr><a:endParaRPr lang="tr-TR"/></a:p></c:txPr>`;

const INK = '3A3A3C';
const MUTED = '8E8E93';
const GRID = 'ECECF0';
const TRACK = 'F1F0F5'; // %100'u gosteren soluk zemin
const LABEL_MAX = 12; // bundan cok sutunda degerler ust uste biner; yerine eksen gosterilir
const PLOT_WIDTH = 520; // grafigin yaklasik cizim genisligi (px)

// ch: { kind: col | bar | line, title, cat, series, percent?, max?, stacked? }
// percent: 0-100 arasi; her cubugun arkasinda %100'luk soluk bir zemin durur.
function chartXml(ch) {
  const n = ch.cat.values.length;
  const isLine = ch.kind === 'line';
  const horiz = ch.kind === 'bar'; // kategori ekseni solda, deger ekseni altta
  const labelled = !ch.stacked && (horiz || n <= LABEL_MAX);
  const format = ch.percent ? '&quot;%&quot;0' : 'General';
  const cat = `<c:cat><c:strRef><c:f>${esc(ch.cat.ref)}</c:f><c:strCache><c:ptCount val="${n}"/>${ch.cat.values.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v ?? '')}</c:v></c:pt>`).join('')}</c:strCache></c:strRef></c:cat>`;
  const points = (values) => `<c:formatCode>General</c:formatCode><c:ptCount val="${n}"/>${values.map((v, i) => (v == null ? '' : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`)).join('')}`;
  const labels = labelled
    ? `<c:dLbls><c:numFmt formatCode="${format}" sourceLinked="0"/><c:spPr><a:noFill/>${NO_LINE}</c:spPr>${textPr(900, INK, true)}<c:dLblPos val="${isLine ? 't' : 'outEnd'}"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`
    : '';
  // Cubuk tabandan uca dogru koyulasir; yigilmis parcalar duz renk ve beyaz araliklidir
  const barFill = (color) =>
    ch.stacked
      ? `${solid(color)}<a:ln w="19050">${solid('FFFFFF')}</a:ln>`
      : `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="${horiz ? lighten(color, 0.35) : color}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${horiz ? color : lighten(color, 0.35)}"/></a:gs></a:gsLst><a:lin ang="${horiz ? 0 : 5400000}" scaled="0"/></a:gradFill>${NO_LINE}`;

  const track = ch.percent
    ? `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>Hedef</c:v></c:tx><c:spPr>${solid(TRACK)}${NO_LINE}</c:spPr><c:invertIfNegative val="0"/>${cat}<c:val><c:numLit>${points(ch.cat.values.map(() => 100))}</c:numLit></c:val></c:ser>`
    : '';
  const series = ch.series
    .map((x, i) => {
      const no = i + (track ? 1 : 0);
      const look = isLine
        ? `<c:spPr><a:ln w="28575" cap="rnd">${solid(x.color)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="8"/><c:spPr>${solid(x.color)}<a:ln w="19050">${solid('FFFFFF')}</a:ln></c:spPr></c:marker>`
        : `<c:spPr>${barFill(x.color)}</c:spPr><c:invertIfNegative val="0"/>`;
      return `<c:ser><c:idx val="${no}"/><c:order val="${no}"/><c:tx><c:v>${esc(x.name)}</c:v></c:tx>${look}${labels}${cat}<c:val><c:numRef><c:f>${esc(x.ref)}</c:f><c:numCache>${points(x.values)}</c:numCache></c:numRef></c:val>${isLine ? '<c:smooth val="0"/>' : ''}</c:ser>`;
    })
    .join('');

  // Az sutun varsa kalinlasmasin: cubuk en fazla ~28 px, kalani bosluk
  const slot = PLOT_WIDTH / n;
  const bar = Math.min(28, slot * 0.68);
  const gap = horiz ? 110 : Math.min(500, Math.round(((slot - bar) / bar) * 100));
  const axes = '<c:axId val="1"/><c:axId val="2"/>';
  const plot = isLine
    ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:marker val="1"/>${axes}</c:lineChart>`
    : `<c:barChart><c:barDir val="${ch.kind}"/><c:grouping val="${ch.stacked ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${track}${series}<c:gapWidth val="${gap}"/>${track || ch.stacked ? '<c:overlap val="100"/>' : ''}${axes}</c:barChart>`;

  // Degerler cubugun ucunda yaziyorsa deger ekseni ve cizgileri gereksiz
  const hideValues = labelled && !isLine;
  const max = ch.percent ? (hideValues ? 112 : 100) : ch.max ? ch.max + 10 : null; // %100 etiketi tasmasin
  const ticks = (pos) => `<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="${pos}"/>`;
  const catAx = `<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="${horiz ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/>${ticks('low')}<c:spPr>${horiz || track ? NO_LINE : `<a:ln w="9525">${solid('D1D1D6')}</a:ln>`}</c:spPr>${textPr(900, horiz ? INK : MUTED)}<c:crossAx val="2"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/>${!horiz && n > LABEL_MAX ? `<c:tickLblSkip val="${Math.ceil(n / 7)}"/>` : ''}<c:noMultiLvlLbl val="0"/></c:catAx>`;
  const grid = hideValues ? '' : `<c:majorGridlines><c:spPr><a:ln w="9525">${solid(GRID)}</a:ln></c:spPr></c:majorGridlines>`;
  // Paylasim sayisi tam sayidir: az paylasimda eksen 0,5 gibi ara deger yazmasin
  const biggest = ch.stacked ? Math.max(...ch.cat.values.map((_, i) => ch.series.reduce((sum, x) => sum + x.values[i], 0))) : 0;
  const unit = ch.percent || ch.max ? 25 : ch.stacked && biggest <= 8 ? 1 : null;
  const valAx = `<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/>${max ? `<c:max val="${max}"/>` : ''}<c:min val="0"/></c:scaling><c:delete val="${hideValues ? 1 : 0}"/><c:axPos val="${horiz ? 'b' : 'l'}"/>${grid}<c:numFmt formatCode="${format}" sourceLinked="0"/>${ticks('nextTo')}<c:spPr>${NO_LINE}</c:spPr>${textPr(900, MUTED)}<c:crossAx val="1"/><c:crosses val="${horiz ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/>${unit ? `<c:majorUnit val="${unit}"/>` : ''}</c:valAx>`;

  const titleXml = `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1300" b="1">${solid(INK)}</a:defRPr></a:pPr><a:r><a:rPr lang="tr-TR" sz="1300" b="1">${solid(INK)}</a:rPr><a:t>${esc(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
  const legend = ch.series.length > 1 ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${textPr(900, INK)}</c:legend>` : '';
  const frame = `<c:spPr>${solid('FFFFFF')}<a:ln w="9525">${solid('E5E5EA')}</a:ln></c:spPr>`;
  return `${XML}<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="${NS_REL}"><c:roundedCorners val="1"/><c:chart>${titleXml}<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}${catAx}${valAx}<c:spPr><a:noFill/>${NO_LINE}</c:spPr></c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>${frame}</c:chartSpace>`;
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
    put(`xl/drawings/drawing${n}.xml`, drawingXml(s.charts), 'officedocument.drawing+xml');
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

// periods: [{ name: 'Haftalık', title: 'Bu hafta', data }], groups: buildGroupSheet'e bakin -> .xlsx baytlari
export function buildProgressXlsx(periods, groups = null) {
  const sheets = periods.map((p) => buildSheet(p.name, p.title, p.data));
  if (groups) sheets.push(buildGroupSheet('Grup gelişimi', groups));
  return zip(packageFiles(sheets));
}
