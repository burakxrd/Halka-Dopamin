import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { progressApi } from '../../core/api.js';
import { useModule } from '../../core/PrefsContext.jsx';
import { useQuery } from '../../core/useQuery.js';
import { Screen, Sheet, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import PageHeader from './PageHeader.jsx';

const PERIODS = [
  { id: 'week', label: 'Hafta', noun: 'günün', title: 'BU HAFTA' },
  { id: 'month', label: 'Ay', noun: 'günün', title: 'BU AY' },
  { id: 'year', label: 'Yıl', noun: 'ayın', title: String(new Date().getFullYear()) },
];
const CRAVING_LABELS = { social: 'Sosyal medya', snack: 'Atıştırmalık', video: 'Video / oyun', shopping: 'Alışveriş', smoking: 'Sigara', other: 'Başka bir şey' };
const DISMISSED = 'halka.insightDismissed';
// "Gunu degerlendir"de o gun en son kaydedilen durum (gun bitince yazilir)
const MOODS = {
  hard: { color: '#ff453a', text: 'Zor geçti' },
  flat: { color: '#8e8e93', text: 'Normal geçti' },
  good: { color: '#30d158', text: 'İyi geçti' },
  great: { color: '#0A84FF', text: 'Harika geçti' },
};

const pctText = (v) => (v == null ? '—' : `%${v}`);
const change = (v) => (v == null ? '' : v > 0 ? `↑ +${v}` : v < 0 ? `↓ −${-v}` : '→ 0');

function Spark({ values, color }) {
  const pts = values.map((v, i) => `${((i * 56) / (values.length - 1)).toFixed(1)},${(26 - v * 0.24).toFixed(1)}`).join(' ');
  return (
    <svg width="56" height="28" viewBox="0 0 56 28" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Dakika: 45 dk · 2 sa 15 dk
const duration = (m) => (m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa${m % 60 ? ` ${m % 60} dk` : ''}`);
const PREV = { week: 'Geçen hafta', month: 'Geçen ay', year: 'Geçen yıl' };

// Odak seanslari: donemdeki toplam sure; cubuga dokununca o gunun (yilda ayin) suresi
function FocusSessions({ period, data }) {
  const lastIdx = data.bars.reduce((acc, b, i) => (b.future ? acc : i), 0);
  const [sel, setSel] = useState(lastIdx);
  const max = Math.max(1, ...data.bars.map((b) => b.minutes));
  if (!data.sessions) {
    return (
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="sub" style={{ fontSize: 15, lineHeight: 1.4 }}>
          {period === 'week' ? 'Bu hafta' : period === 'month' ? 'Bu ay' : 'Bu yıl'} henüz odak seansı yapmadın.
          {data.previous > 0 && ` ${PREV[period]} ${duration(data.previous)} odaklandın.`}
        </span>
        <Link to="/sakinles/odak" className="link" style={{ fontSize: 15, minHeight: 36, display: 'flex', alignItems: 'center' }}>
          Odak seansı başlat
        </Link>
      </div>
    );
  }
  const cur = data.bars[sel] ?? data.bars[lastIdx];
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: -1, lineHeight: 1 }}>{duration(data.minutes)}</span>
        <span className="sub">{data.sessions} seansta</span>
      </div>
      <div className="small">
        {PREV[period]}: {data.previous ? duration(data.previous) : 'seans yok'}
      </div>
      <div className="bars" style={{ gap: period === 'month' ? 3 : 8 }}>
        {data.bars.map((b, i) => (
          <button key={i} className="bar" disabled={b.future} aria-label={`${b.name}: ${duration(b.minutes)}`} onClick={() => setSel(i)}>
            <span
              style={{
                height: Math.max(4, Math.round((b.minutes / max) * 88)),
                background: b.future ? 'transparent' : i === sel ? 'linear-gradient(180deg, #20b8a0, #5ac8fa)' : b.minutes ? 'color-mix(in srgb, #20b8a0 45%, var(--track))' : 'var(--track)',
              }}
            />
            <em style={{ color: i === sel ? 'var(--text)' : 'var(--sub)', fontWeight: i === sel ? 700 : 500 }}>{b.label}</em>
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
        <span className="sub">{cur.name}</span>
        <b>{cur.minutes ? duration(cur.minutes) : 'seans yok'}</b>
      </div>
    </div>
  );
}

// Haftalik odak testi (pazar gunleri). Hafta: o haftanin tek sonucu. Ay / Yil: donemdeki testlerin cizgisi.
const shortDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const FOCUS_TEXT = {
  week: { empty: 'Bu haftanın odak testi pazar günü Bugün ekranında çıkar.', prev: 'geçen haftaya göre' },
  month: { empty: 'Bu ay henüz odak testi yapmadın. Test her pazar Bugün ekranında çıkar.', title: 'bu ayın son puanı', more: 'Ayın diğer pazarlarında da testi yaptıkça puanının ay içinde nasıl değiştiğini burada göreceksin.' },
  year: { empty: 'Bu yıl henüz odak testi yapmadın. Test her pazar Bugün ekranında çıkar.', title: 'bu yılın son puanı', more: 'Testi yaptıkça puanının yıl boyunca nasıl değiştiğini burada göreceksin.' },
};

function FocusDetail({ t }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, gap: 8 }}>
      <span className="sub">{shortDate(t.day)}</span>
      <span>
        <b>{t.score} puan</b>
        <span className="sub">
          {' '}
          · {t.medianRt} ms · {t.lapses} dalma
        </span>
      </span>
    </div>
  );
}

function FocusEmpty({ text }) {
  return (
    <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <span className="badge" style={{ background: '#5ac8fa', width: 32, height: 32, borderRadius: 9, flexShrink: 0 }}>
        <Sf name="target" size={18} stroke={2} />
      </span>
      <span className="sub" style={{ fontSize: 15, lineHeight: 1.4 }}>
        {text}
      </span>
    </div>
  );
}

// Hesap acilisindaki 1 dakikalik baslangic testi: gelisimin cikis noktasi. Yapilmadiysa sonradan yapilabilir.
function FocusBaseline({ baseline, last }) {
  if (!baseline) {
    return (
      <Link to="/odak-testi?baslangic=1" className="link" style={{ fontSize: 15, minHeight: 36, display: 'flex', alignItems: 'center' }}>
        Başlangıç testini yap (1 dakika)
      </Link>
    );
  }
  const diff = last ? last.score - baseline.score : null;
  return (
    <div className="small">
      Başlangıç puanın {baseline.score} ({shortDate(baseline.day)})
      {diff != null && <b style={{ color: diff > 0 ? 'var(--green)' : 'var(--sub)' }}> · başlangıçtan bu yana {diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : 'aynı'}</b>}
    </div>
  );
}

function FocusTestSection({ period, tests, prev, baseline }) {
  const text = FOCUS_TEXT[period];
  if (!tests.length) {
    return (
      <>
        <FocusEmpty text={text.empty} />
        <div style={{ padding: '0 4px' }}>
          <FocusBaseline baseline={baseline} />
        </div>
      </>
    );
  }
  const last = tests[tests.length - 1];
  // Karsilastirma: donemdeki bir onceki test, yoksa donemden onceki son test
  const before = tests.length > 1 ? tests[tests.length - 2] : prev;
  const diff = before ? last.score - before.score : null;

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: -1, lineHeight: 1 }}>{last.score}</span>
        <span className="sub">{period === 'week' ? 'bu haftanın odak puanı' : text.title}</span>
        <span style={{ flex: 1 }} />
        {diff != null && <span style={{ fontSize: 14, fontWeight: 600, color: diff > 0 ? 'var(--green)' : 'var(--sub)' }}>{change(diff)}</span>}
      </div>
      {period === 'week' ? (
        <>
          <FocusDetail t={last} />
          {before && <div className="small">Geçen testindeki puanın {before.score} ({shortDate(before.day)}).</div>}
        </>
      ) : tests.length > 1 ? (
        <FocusChart key={`${period}:${tests.length}`} tests={tests} />
      ) : (
        <>
          <FocusDetail t={last} />
          <div className="small">{text.more}</div>
        </>
      )}
      <FocusBaseline baseline={baseline} last={last} />
    </div>
  );
}

// Tek seri cizgi: noktaya dokununca o testin ayrintisi
function FocusChart({ tests }) {
  const [sel, setSel] = useState(tests.length - 1);
  const cur = tests[sel] ?? tests[tests.length - 1];
  const W = 320;
  const H = 120;
  const PAD = { l: 26, r: 16, t: 16, b: 22 };
  const lo = Math.max(0, Math.min(50, Math.floor((Math.min(...tests.map((t) => t.score)) - 10) / 10) * 10));
  const step = (W - PAD.l - PAD.r) / (tests.length - 1);
  const x = (i) => PAD.l + i * step;
  const y = (v) => PAD.t + ((100 - v) * (H - PAD.t - PAD.b)) / (100 - lo);
  const dense = tests.length > 16; // yilda ~52 nokta: yalnizca secili isaret cizilir
  const every = Math.ceil(tests.length / 6); // en fazla ~6 tarih etiketi
  const hit = Math.max(8, Math.min(28, step));

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Odak testi puanları: ${tests.map((t) => `${shortDate(t.day)} ${t.score}`).join(', ')}`}>
        {[lo, 100].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--track)" strokeWidth="1" />
            <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="var(--sub2)">
              {v}
            </text>
          </g>
        ))}
        <polyline points={tests.map((t, i) => `${x(i)},${y(t.score)}`).join(' ')} fill="none" stroke="var(--acc)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {tests.map((t, i) => (
          <g key={t.day} onClick={() => setSel(i)} style={{ cursor: 'pointer' }}>
            <rect x={x(i) - hit / 2} y={0} width={hit} height={H} fill="transparent" />
            {i === sel && <line x1={x(i)} x2={x(i)} y1={PAD.t - 6} y2={H - PAD.b} stroke="var(--track)" strokeWidth="1" />}
            {(i === sel || !dense) && (
              <circle cx={x(i)} cy={y(t.score)} r={i === sel ? 5.5 : 4} fill={i === sel ? 'var(--acc)' : 'var(--card)'} stroke="var(--acc)" strokeWidth="2" />
            )}
            {i === sel && (
              <text x={Math.min(W - 12, Math.max(PAD.l + 8, x(i)))} y={y(t.score) - 10} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text)">
                {t.score}
              </text>
            )}
            {(i % every === (tests.length - 1) % every || i === sel) && (
              <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill={i === sel ? 'var(--text)' : 'var(--sub2)'} fontWeight={i === sel ? 700 : 400}>
                {shortDate(t.day)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <FocusDetail t={cur} />
    </>
  );
}

function InfoSheet({ onClose }) {
  const rows = [
    ['Ortalama tamamlama', 'Yapman gereken alışkanlıkların ne kadarını yaptığını gösterir. Bir alışkanlığın kolay halini yaparsan yarım sayılır.'],
    ['Seri', 'Üst üste kaç gün en az bir alışkanlık yaptığını gösterir. Dün işaretlemeyi unuttuysan ayda bir kez sonradan işaretleyebilirsin.'],
    ['Odak seansları', 'Odak ekranında bitirdiğin seansların toplam süresidir. Bir dakikadan kısa seanslar kaydedilmez.'],
    ['Odak puanı', 'Pazar günleri yapılan 3 dakikalık tepki testinden (PVT-B) gelir. 355 ms ve üstü tepkiler ile erken dokunmalar puanı düşürür. Kendi haftalık değişimini görmen içindir, tanı aracı değildir.'],
    ['Canının çektiği zamanlar', '“Canım Çekiyor” düğmesini hangi gün ve saatte kullandığını ve kaç kez vazgeçtiğini gösterir.'],
  ];
  return (
    <Sheet title="Nasıl hesaplanıyor?" onClose={onClose}>
      {rows.map(([t, d]) => (
        <div key={t} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <b>{t}</b>
          <span className="sub">{d}</span>
        </div>
      ))}
    </Sheet>
  );
}

// Yil boyunca 366 soza kadar cikabilir: her grup once PROMISE_PAGE kadar gosterir
const PROMISE_PAGE = 10;

function PromiseGroup({ title, items, done }) {
  const [shown, setShown] = useState(PROMISE_PAGE);
  if (!items.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <b>
        {title} ({items.length})
      </b>
      {items.slice(0, shown).map((x) => (
        <div key={x.day} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
          <Sf name={done ? 'checkmark' : 'nosign'} size={14} stroke={2.4} style={{ color: done ? 'var(--green)' : 'var(--sub2)', flexShrink: 0 }} />
          <span className="sub" style={{ width: 52, flexShrink: 0 }}>
            {shortDate(x.day)}
          </span>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{x.text}</span>
        </div>
      ))}
      {items.length > shown && (
        <button className="nav-btn" style={{ alignSelf: 'flex-start', fontSize: 15 }} onClick={() => setShown((n) => n + PROMISE_PAGE * 3)}>
          Daha fazla göster ({items.length - shown})
        </button>
      )}
    </div>
  );
}

function PromisesSheet({ promises, title, onClose }) {
  // En yeni soz en ustte
  const items = [...(promises.items ?? [])].reverse();
  return (
    <Sheet title={`${title} sözleri`} onClose={onClose}>
      <PromiseGroup title="Tuttukların" items={items.filter((x) => x.done)} done />
      <PromiseGroup title="Tutmadıkların" items={items.filter((x) => !x.done)} done={false} />
    </Sheet>
  );
}

// Basliktaki iki dugme telefonda karismasin: indirmeden once ne inecegini anlatir, Paylas'tan farkini soyler
function ExportSheet({ busy, onExport, onClose }) {
  return (
    <Sheet title="Excel'e aktar" onClose={onClose}>
      <div style={{ fontSize: 16, lineHeight: 1.45 }}>Haftalık, aylık ve yıllık istatistiklerin grafikli bir Excel dosyası olarak cihazına iner.</div>
      <div className="sub" style={{ fontSize: 15, lineHeight: 1.45 }}>
        Dosyada her dönem için ayrı bir sayfa var: tamamlama oranların, alışkanlıkların, odak seansların, odak testi puanların, canının çektiği zamanlar ve sözlerin.
      </div>
      <div className="small" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <Sf name="square.and.arrow.up" size={15} stroke={2} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>Yalnızca ortalama tamamlama oranını arkadaşlarına göndermek istersen yanındaki Paylaş düğmesini kullan.</span>
      </div>
      <button className="btn btn-primary" disabled={busy} onClick={onExport}>
        {busy ? 'Hazırlanıyor…' : 'Excel dosyasını indir'}
      </button>
    </Sheet>
  );
}

function ShareSheet({ data, period, onClose, onShared }) {
  const text = `Halka · ${period.title}: alışkanlıklarımı ortalama ${pctText(data.average)} tamamladım.`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Halka', text });
      else {
        await navigator.clipboard.writeText(text);
        onShared('Panoya kopyalandı');
      }
      onClose();
    } catch {
      // kullanici paylasimi iptal etti
    }
  };
  return (
    <Sheet title="Paylaş" onClose={onClose}>
      <div className="share-card">
        <span className="eyebrow" style={{ color: 'rgba(255,255,255,.8)' }}>
          HALKA · {period.title}
        </span>
        <b style={{ fontSize: 48 }}>{pctText(data.average)}</b>
        <span>ortalama tamamlama</span>
        <span className="small" style={{ color: 'rgba(255,255,255,.7)' }}>
          Yalnızca bu oran paylaşılır.
        </span>
      </div>
      <button className="btn btn-primary" onClick={share}>
        Paylaş
      </button>
    </Sheet>
  );
}

export default function ProgressPage() {
  const [period, setPeriod] = useState('week');
  const { data } = useQuery(`progress:${period}`, () => progressApi.get(period));
  const [selected, setSelected] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED));
  const [toast, toastView] = useToast();
  const focusOn = useModule('modFocus');
  const detailed = useModule('modDetailed'); // kapaliysa yalnizca ana kart gorunur

  const [exporting, setExporting] = useState(false);

  useEffect(() => setSelected(null), [period]);

  // Hafta, ay ve yil istatistiklerini grafikli tek bir Excel dosyasi olarak indirir.
  // Dosyayi yazan kod yalnizca dugmeye basilinca yuklenir.
  const exportExcel = async () => {
    setExporting(true);
    try {
      const [{ buildProgressXlsx }, week, month, year] = await Promise.all([
        import('./progressExcel.js'),
        progressApi.get('week'),
        progressApi.get('month'),
        progressApi.get('year'),
      ]);
      const bytes = buildProgressXlsx([
        { name: 'Haftalık', title: 'Bu hafta', data: week },
        { name: 'Aylık', title: 'Bu ay', data: month },
        { name: 'Yıllık', title: PERIODS[2].title, data: year },
      ]);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'halka-gelisim.xlsx' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSheet(null);
      toast('Excel dosyası indirildi');
    } catch (e) {
      toast(e.message || 'Dışa aktarılamadı, tekrar dene');
    } finally {
      setExporting(false);
    }
  };

  const p = PERIODS.find((x) => x.id === period);
  const bars = data?.bars ?? [];
  const lastIdx = bars.reduce((acc, b, i) => (b.value != null ? i : acc), bars.length - 1);
  const sel = selected ?? lastIdx;
  const max = Math.max(1, ...bars.map((b) => b.value ?? 0));
  const hasMoods = bars.some((b) => b.mood);
  const insight = data?.insight && dismissed !== data.insight.text ? data.insight : null;
  const heatMax = Math.max(1, ...(data?.cravings.heat.flatMap((r) => r.cells) ?? [0]));
  const typeMax = Math.max(1, ...(data?.cravings.types.map((t) => t.count) ?? [0]));

  return (
    <Screen>
      <PageHeader
        profile={false}
        title="Gelişim"
        actions={
          <>
            <button className="avatar" aria-label="Excel'e aktar" onClick={() => setSheet('export')}>
              <Sf name="arrow.down.to.line" size={19} stroke={2} />
            </button>
            <button className="avatar" aria-label="Paylaş" onClick={() => data && setSheet('share')}>
              <Sf name="square.and.arrow.up" size={19} stroke={2} />
            </button>
          </>
        }
      />

      <div className="segmented">
        {PERIODS.map((x) => (
          <button key={x.id} aria-pressed={period === x.id} onClick={() => setPeriod(x.id)}>
            {x.label}
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: '18px 16px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span style={{ fontSize: 48, fontWeight: 700, letterSpacing: -1.5, lineHeight: 1 }}>{pctText(data?.average)}</span>
          <span className="sub" style={{ whiteSpace: 'nowrap' }}>
            ortalama tamamlama
          </span>
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 14, color: data?.change > 0 ? 'var(--green)' : 'var(--sub)', fontWeight: 600 }}>{change(data?.change)}</span>
        </div>
        <div style={{ fontSize: 16, lineHeight: 1.4 }}>
          {data?.average == null ? 'Alışkanlıklarını işaretledikçe gelişimini burada göreceksin.' : `Alışkanlıklarını ortalama %${data.average} oranında tamamladın. En iyi ${p.noun} ${data.best?.toLocaleLowerCase('tr-TR')}.`}
        </div>
        <div className="small" style={{ marginTop: -6, color: 'var(--sub2)' }}>
          Bir güne ait oranı görmek için çubuğuna dokun.
        </div>
        <div className="bars" style={{ gap: period === 'month' ? 3 : 8 }}>
          {bars.map((b, i) => (
            <button key={i} className="bar" aria-label={`${b.name} ${pctText(b.value)}${b.mood ? ` · ${MOODS[b.mood]?.text}` : ''}`} onClick={() => setSelected(i)}>
              <span
                style={{
                  height: Math.max(4, Math.round(((b.value ?? 0) / max) * (hasMoods ? 88 : 96))),
                  background: i === sel ? 'linear-gradient(180deg, #a855f7, #ff6fa8)' : b.future ? 'transparent' : 'var(--track)',
                }}
              />
              {hasMoods && <i className="bar-mood" style={{ background: MOODS[b.mood]?.color ?? 'transparent' }} />}
              <em style={{ color: i === sel ? 'var(--text)' : 'var(--sub)', fontWeight: i === sel ? 700 : 500 }}>{b.label}</em>
            </button>
          ))}
        </div>
        {bars[sel] && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
            <span className="sub">
              {bars[sel].name}
              {MOODS[bars[sel].mood] && <span style={{ color: MOODS[bars[sel].mood].color, fontWeight: 600 }}> · {MOODS[bars[sel].mood].text}</span>}
            </span>
            <b>{bars[sel].value == null ? 'veri yok' : `%${bars[sel].value} tamamlandı`}</b>
          </div>
        )}
        {bars[sel]?.promise && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, marginTop: -4 }}>
            <Sf name="target" size={16} stroke={2} style={{ color: bars[sel].promise.done ? 'var(--green)' : 'var(--sub2)', flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{bars[sel].promise.text}</span>
            <b style={{ color: bars[sel].promise.done ? 'var(--green)' : 'var(--sub)' }}>{bars[sel].promise.done ? 'Sözünü tuttun' : 'Yapılmadı'}</b>
          </div>
        )}
        {data?.promises?.total > 0 && (
          <div className="small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sf name="target" size={14} stroke={2} />
            <span style={{ flex: 1 }}>
              {period === 'week' ? 'Bu hafta' : period === 'month' ? 'Bu ay' : 'Bu yıl'} kendine verdiğin {data.promises.total} sözden {data.promises.kept} tanesini tuttun.
            </span>
            {period !== 'week' && data.promises.items && (
              <button className="nav-btn" style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }} onClick={() => setSheet('promises')}>
                Sözleri gör
              </button>
            )}
          </div>
        )}
        {hasMoods && (
          <div className="mood-legend">
            {Object.values(MOODS).map((m) => (
              <span key={m.text}>
                <i className="bar-mood" style={{ background: m.color }} />
                {m.text.replace(' geçti', '')}
              </span>
            ))}
          </div>
        )}
      </div>

      {detailed && focusOn && data?.focusSessions && (
        <>
          <h2 className="h2">Odak seansları</h2>
          <FocusSessions key={period} period={period} data={data.focusSessions} />
        </>
      )}

      {detailed && data && (
        <>
          <h2 className="h2">Odak testi</h2>
          <FocusTestSection period={period} tests={data.focusTests ?? []} prev={data.focusPrev ?? null} baseline={data.focusBaseline ?? null} />
        </>
      )}

      {detailed && insight && (
        <>
          <h2 className="h2">Öneri</h2>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              <span className="badge" style={{ background: '#a855f7', width: 32, height: 32, borderRadius: 9 }}>
                <Sf name="lightbulb" size={18} stroke={2} />
              </span>
              <div style={{ fontSize: 16, lineHeight: 1.4 }}>{insight.text}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Link to={`/aliskanlik/${insight.habitId}/duzenle`} className="btn btn-primary" style={{ height: 44, fontSize: 15 }}>
                {insight.action}
              </Link>
              <button
                className="btn"
                style={{ height: 44, fontSize: 15, background: 'var(--field)', color: 'var(--text)' }}
                onClick={() => {
                  localStorage.setItem(DISMISSED, insight.text);
                  setDismissed(insight.text);
                }}
              >
                Şimdi Değil
              </button>
            </div>
          </div>
        </>
      )}

      {detailed && data?.habits.length > 0 && (
        <>
          <h2 className="h2">Alışkanlıklar</h2>
          <div className="list-card">
            {data.habits.map((h) => (
              <Link key={h.id} to={`/aliskanlik/${h.id}`} className="list-row" style={{ minHeight: 60 }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name}</span>
                  {h.trend != null && (
                    <span className="small" style={{ color: h.trend > 0 ? 'var(--green)' : 'var(--sub)' }}>
                      {change(h.trend)} bu hafta
                    </span>
                  )}
                </span>
                <Spark values={h.spark} color={h.color} />
                <b style={{ minWidth: 44, textAlign: 'right' }}>{pctText(h.rate)}</b>
                <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
              </Link>
            ))}
          </div>
        </>
      )}

      {detailed && (
      <>
      <h2 className="h2">Canının çektiği zamanlar</h2>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 15, lineHeight: 1.45 }}>
          {data?.cravings.total ? (
            <>
              <b>Canın en çok {data.cravings.peak} bir şey çekiyor.</b>{' '}
              <span className="sub">
                {data.cravings.total} kez canın bir şey çekti, {data.cravings.passed} kez vazgeçtin.
              </span>
            </>
          ) : (
            <span className="sub">“Canım Çekiyor” düğmesini kullandıkça canının en çok ne zaman bir şey çektiğini burada göreceksin.</span>
          )}
        </div>
        <div className="heat">
          <span />
          {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((d) => (
            <span key={d} className="cal-head">
              {d}
            </span>
          ))}
          {(data?.cravings.heat ?? []).map((r) => (
            <HeatRow key={r.label} row={r} max={heatMax} />
          ))}
        </div>
        {data?.cravings.types.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {data.cravings.types.map((t) => (
              <div key={t.type} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                  <span>{CRAVING_LABELS[t.type]}</span>
                  <span className="sub">
                    {t.count} kez · {t.passed} kez vazgeçtin
                  </span>
                </div>
                <div className="split-bar">
                  <span style={{ width: `${(t.passed / typeMax) * 100}%`, background: 'var(--green)' }} />
                  <span style={{ width: `${((t.count - t.passed) / typeMax) * 100}%`, background: 'var(--off)' }} />
                </div>
              </div>
            ))}
            <div className="cal-legend" style={{ '--c': 'var(--green)' }}>
              <span className="done">vazgeçtin</span>
              <span>vazgeçmedin</span>
            </div>
          </div>
        )}
      </div>

      </>
      )}

      {detailed && data?.mirror && (
        <>
          <h2 className="h2">Bu ayın özeti</h2>
          <div className="tile-grid">
            {[
              [data.mirror.cravingsPassed, 'kez vazgeçtin'],
              [`${Math.round(data.mirror.focusMinutes / 6) / 10} sa`.replace('.', ','), 'odaklandın'],
              [data.mirror.pages, 'sayfa okudun'],
              [data.mirror.perfectDays, 'gün hepsini yaptın'],
            ].map(([v, l]) => (
              <div key={l} className="stat">
                <b>{v}</b>
                <span className="small">{l}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {detailed && data?.chain && (
        <>
          <h2 className="h2">Yılın günleri</h2>
          <Link to="/bahce" className="row-card">
            <span style={{ flex: 1 }}>
              <b style={{ display: 'block' }}>
                Bu yıl {data.chain.daysThisYear} gün · seri {data.chain.streak} gün
              </b>
              <span className="small">Alışkanlık yaptığın günleri takvimde gör</span>
            </span>
            <Sf name="chevron.right" size={16} stroke={2.2} style={{ color: 'var(--sub2)' }} />
          </Link>
        </>
      )}

      <button className="nav-btn" style={{ alignSelf: 'center', fontSize: 15 }} onClick={() => setSheet('info')}>
        Bu sayılar nasıl hesaplanıyor?
      </button>

      {sheet === 'info' && <InfoSheet onClose={() => setSheet(null)} />}
      {sheet === 'promises' && data?.promises && (
        <PromisesSheet promises={data.promises} title={period === 'month' ? 'Bu ayın' : `${p.title} yılının`} onClose={() => setSheet(null)} />
      )}
      {sheet === 'share' && <ShareSheet data={data} period={p} onClose={() => setSheet(null)} onShared={toast} />}
      {sheet === 'export' && <ExportSheet busy={exporting} onExport={exportExcel} onClose={() => setSheet(null)} />}
      {toastView}
    </Screen>
  );
}

function HeatRow({ row, max }) {
  return (
    <>
      <span className="small" style={{ textAlign: 'left' }}>
        {row.label}
      </span>
      {row.cells.map((n, i) => (
        <span
          key={i}
          role="img"
          aria-label={`${n} kez`}
          className="heat-cell"
          style={{ background: `rgba(90,200,250,${n === 0 ? 0.08 : Math.min(0.95, 0.15 + (n / max) * 0.8).toFixed(2)})`, color: n / max > 0.6 ? '#fff' : 'var(--text)' }}
        >
          {n || ''}
        </span>
      ))}
    </>
  );
}
