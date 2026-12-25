import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { activityApi, progressApi } from '../../core/api.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { useQuery } from '../../core/useQuery.js';
import { Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import GroupProgress from '../progress/GroupProgress.jsx';
import PageHeader from './PageHeader.jsx';
import ProgressChart, { CHART_TYPES, Heat } from './ProgressChart.jsx';
import { DEFAULT_LAYOUT } from './todayLayout.jsx';
import { saveFile, saveMessage } from '../../core/saveFile.js';

const PERIODS = [
  { id: 'week', label: 'Hafta', noun: 'günün', title: 'BU HAFTA' },
  { id: 'month', label: 'Ay', noun: 'günün', title: 'BU AY' },
  { id: 'year', label: 'Yıl', noun: 'ayın', title: String(new Date().getFullYear()) },
];
const EXPORT_TITLES = { week: 'Bu hafta', month: 'Bu ay', year: PERIODS[2].title };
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

// 7 gunun dolulugu (0-100). null: plan disi ya da gelmemis gun; cizgi orada kesilir,
// tek kalan gun nokta olarak cizilir. origin: haftada cizgi (0;0)'dan baslar, pazartesi x=1'dedir;
// boylece haftanin ilk gunu de tek nokta degil, sifirdan cikan bir cizgi olur.
function Spark({ values, color, origin = false }) {
  const pts = origin ? [0, ...values] : values;
  const segments = [[]];
  pts.forEach((v, i) => {
    if (v == null) segments.push([]);
    else segments.at(-1).push([(i * 56) / (pts.length - 1), 26 - v * 0.24]);
  });
  // Pazartesi plan disiysa baslangic noktasi tek basina kalir; cizilmez
  if (origin && segments[0].length === 1) segments.shift();
  return (
    <svg width="56" height="28" viewBox="0 0 56 28" aria-hidden="true">
      {segments.filter((s) => s.length).map((s) =>
        s.length === 1 ? (
          <circle key={s[0][0]} cx={s[0][0]} cy={s[0][1]} r="1.5" fill={color} />
        ) : (
          <polyline key={s[0][0]} points={s.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        ),
      )}
    </svg>
  );
}

// Dakika: 45 dk · 2 sa 15 dk
const duration = (m) => (m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa${m % 60 ? ` ${m % 60} dk` : ''}`);
const THAN = { week: 'Geçen haftaya', month: 'Geçen aya', year: 'Geçen yıla' };
const PREV = { week: 'Geçen hafta', month: 'Geçen ay', year: 'Geçen yıl' };

// Yil gorunumu: saat, ondalik virgullu ("12,5 sa"); bir saatten kisa sure dakikayla
const hours = (m) => (m < 60 ? `${m} dk` : `${(m / 60).toFixed(1).replace(/\.0$/, '').replace('.', ',')} sa`);
const FROM = { week: 'Geçen haftadan', month: 'Geçen aydan', year: 'Geçen yıldan' };
const NOW = { week: 'bu hafta', month: 'bu ay', year: 'bu yıl' };
// Gecen donemle kiyas: dusus suclamadan yazilir, donem bitmedigi icin "simdiye kadar"
const compareText = (period, now, prev, fmt) => {
  if (!prev) return `${PREV[period]} odak seansı yoktu.`;
  if (now > prev) return `${FROM[period]} ${fmt(now - prev)} fazla odaklandın.`;
  if (now === prev) return `${PREV[period]} kadar odaklandın.`;
  return `${PREV[period]} ${fmt(prev)} odaklanmıştın, ${NOW[period]} şimdiye kadar ${fmt(now)}.`;
};

// Odak seanslari: donemdeki toplam sure; cubuga dokununca o gunun (yilda ayin) suresi
function FocusSessions({ period, data }) {
  const lastIdx = data.bars.reduce((acc, b, i) => (b.future ? acc : i), 0);
  const [sel, setSel] = useState(lastIdx);
  const max = Math.max(1, ...data.bars.map((b) => b.minutes));
  if (!data.sessions) {
    return (
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.4 }}>
          {period === 'week' ? 'Bu hafta' : period === 'month' ? 'Bu ay' : 'Bu yıl'} henüz odak seansı yapmadın.
          {data.previous > 0 && ` ${PREV[period]} ${duration(data.previous)} odaklandın.`}
        </span>
        <LastFocus last={data.last} />
        <ShortFocusLink />
      </div>
    );
  }
  const cur = data.bars[sel] ?? data.bars[lastIdx];
  const fmt = period === 'year' ? hours : duration; // yilda sureler saatle
  const top = data.bars.reduce((a, b) => (b.minutes > (a?.minutes ?? 0) ? b : a), null); // en cok odaklanilan gun / ay
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 'var(--fs-36)', fontWeight: 800, letterSpacing: -1, lineHeight: 1 }}>{fmt(data.minutes)}</span>
        <span className="sub">{data.sessions} seansta</span>
      </div>
      {top && period === 'week' && <div className="small">En çok {top.name.toLocaleLowerCase('tr-TR')} odaklandın ({duration(top.minutes)}).</div>}
      {top && period === 'year' && (
        <div className="small">
          Ayda ortalama {hours(Math.round(data.minutes / Math.max(1, data.bars.filter((b) => !b.future).length)))}. En çok {top.name.toLocaleLowerCase('tr-TR')} ayında odaklandın ({hours(top.minutes)}).
        </div>
      )}
      <div className="small">{compareText(period, data.minutes, data.previous, fmt)}</div>
      {period === 'month' ? (
        // Ay: her gun bir kutu olan takvim; ne kadar odaklandiysan o kadar koyu (en uzun gun en koyu)
        <Heat
          period="month"
          sel={sel}
          onSelect={(i) => !data.bars[i].future && setSel(i)}
          bars={data.bars.map((b) => ({
            ...b,
            value: b.future ? null : Math.round((b.minutes / max) * 100),
            aria: `${b.name}: ${b.minutes ? duration(b.minutes) : 'seans yok'}`,
          }))}
        />
      ) : (
      <div className="bars" style={{ gap: 8 }}>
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
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-16)' }}>
        <span className="sub">{cur.name}</span>
        <b>{cur.minutes ? fmt(cur.minutes) : 'seans yok'}</b>
      </div>
      <LastFocus last={data.last} />
      <ShortFocusLink />
    </div>
  );
}

// En son seans: toplamin altinda tek satir (donemden bagimsiz). Tarih yazilir, "bugun" cihaz saatinden hesaplanmaz.
function LastFocus({ last }) {
  if (!last) return null;
  const when = new Date(last.startedAt).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="small focus-last">
      Son seans: <b>{duration(last.minutes)}</b> · {when}
      {last.task && ` · ${last.task}`}
    </div>
  );
}

// Seans olsa da olmasa da durur: Gelisim'den hep kisa (5 dk) seans baslatilabilir; ayni odak ekrani, sure secili acilir
function ShortFocusLink() {
  return (
    <Link to="/odak-seansi?sure=5" state={{ from: '/gelisim' }} className="link focus-short">
      5 dakikalık odak seansı başlat
    </Link>
  );
}

// Odak kutusu Bugun'de yoksa: eklenebilecegini soyler. Ekle, Bugun'u duzenleme modunda ekleme listesi acik getirir.
// Kapatilinca bu cihazda bir daha cikmaz; kutu eklenince kendiliginden kaybolur.
const FOCUS_TIP_CLOSED = 'halka.focusTodayTipClosed';
function FocusTodayTip() {
  const { prefs, loaded } = usePrefs();
  const [closed, setClosed] = useState(() => localStorage.getItem(FOCUS_TIP_CLOSED) === '1');
  if (closed || !loaded || (prefs.todayLayout ?? DEFAULT_LAYOUT).includes('focus')) return null;
  return (
    <div className="tip" role="note">
      <Sf name="lightbulb" size={20} stroke={2} />
      <span>Odak seansını Bugün ekranına ekleyebilirsin.</span>
      <Link to="/?duzenle=ekle" className="nav-btn">
        Ekle
      </Link>
      <button
        className="nav-btn tip-x"
        aria-label="Bilgiyi kapat"
        onClick={() => {
          localStorage.setItem(FOCUS_TIP_CLOSED, '1');
          setClosed(true);
        }}
      >
        <Sf name="xmark" size={16} stroke={2.4} />
      </button>
    </div>
  );
}

// Haftalik odak testi (pazar gunleri). Hafta: o haftanin tek sonucu. Ay / Yil: donemdeki testlerin cizgisi.
const shortDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const FOCUS_TEXT = {
  week: { empty: 'Bu haftanın odak testi pazar günü Bugün ekranında çıkar.', prev: 'geçen haftaya göre' },
  month: { empty: 'Bu ay henüz odak testi yapmadın. Test her pazar Bugün ekranında çıkar.', title: 'bu ayın ortalama puanı', more: 'Ayın diğer pazarlarında da testi yaptıkça puanının ay içinde nasıl değiştiğini burada göreceksin.' },
  year: { empty: 'Bu yıl henüz odak testi yapmadın. Test her pazar Bugün ekranında çıkar.', title: 'bu yılın ortalama puanı', more: 'Testi yaptıkça puanının yıl boyunca nasıl değiştiğini burada göreceksin.' },
};

function FocusDetail({ t }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-16)', gap: 8 }}>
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
      <span className="badge badge-mono" style={{ width: 32, height: 32, borderRadius: 9, flexShrink: 0 }}>
        <Sf name="target" size={18} stroke={2} />
      </span>
      <span className="sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.4 }}>
        {text}
      </span>
    </div>
  );
}

// Hesap acilisindaki 1 dakikalik baslangic testi: yapildiysa sonucuna, yapilmadiysa teste gider.
// Bu teste baska bir yerden girilmez; puani donem kartlarinda gosterilmez (her donem kendi testleri).
function FocusBaseline({ baseline }) {
  return (
    <Link to="/odak-testi?baslangic=1" className="link" style={{ fontSize: 'var(--fs-16)', minHeight: 36, display: 'flex', alignItems: 'center' }}>
      {baseline ? 'Başlangıç testi sonucunu gör' : 'Başlangıç testini yap (1 dakika)'}
    </Link>
  );
}

function FocusTestSection({ period, tests, baseline }) {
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
  // Her donem yalnizca kendi testlerini gosterir: onceki donemle ve baslangic testiyle karsilastirma yok
  const last = tests[tests.length - 1];
  const avg = Math.round(tests.reduce((n, t) => n + t.score, 0) / tests.length);

  if (period === 'week') {
    return (
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 'var(--fs-36)', fontWeight: 800, letterSpacing: -1, lineHeight: 1 }}>{last.score}</span>
          <span className="sub">bu haftanın odak puanı</span>
        </div>
        <FocusDetail t={last} />
        <FocusBaseline baseline={baseline} />
      </div>
    );
  }

  if (period === 'month') return <FocusMonth tests={tests} avg={avg} baseline={baseline} />;
  return <FocusYear tests={tests} avg={avg} baseline={baseline} />;
}

// Ay ve yil ozet karti: dokununca ayrinti satirlari acilir
function FocusFold({ avg, title, hint, baseline, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <button
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{ display: 'flex', alignItems: 'baseline', gap: 8, border: 0, padding: 0, background: 'transparent', color: 'inherit', textAlign: 'left', font: 'inherit' }}
      >
        <span style={{ fontSize: 'var(--fs-36)', fontWeight: 800, letterSpacing: -1, lineHeight: 1 }}>{avg}</span>
        <span className="sub" style={{ flex: 1 }}>
          {title}
        </span>
        <Sf name="chevron.down" size={16} stroke={2.2} style={{ color: 'var(--sub)', alignSelf: 'center', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>
      {open ? children : <div className="small">{hint}</div>}
      <FocusBaseline baseline={baseline} />
    </div>
  );
}

// Ay: ayin haftalik testleri tek tek
function FocusMonth({ tests, avg, baseline }) {
  return (
    <FocusFold avg={avg} title={`${FOCUS_TEXT.month.title} · ${tests.length} test`} hint="Haftalık testlerini görmek için dokun." baseline={baseline}>
      {tests.map((t) => (
        <FocusDetail key={t.day} t={t} />
      ))}
    </FocusFold>
  );
}

const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Yil: her ayin o ay yapilan testlere gore ortalamasi; test yapilmayan ay listelenmez
function FocusYear({ tests, avg, baseline }) {
  const months = [];
  for (const t of tests) {
    const m = Number(t.day.slice(5, 7)) - 1;
    const row = months.find((x) => x.m === m) ?? (months.push({ m, sum: 0, n: 0 }), months[months.length - 1]);
    row.sum += t.score;
    row.n += 1;
  }
  return (
    <FocusFold avg={avg} title={`${FOCUS_TEXT.year.title} · ${tests.length} test`} hint="Aylık ortalamalarını görmek için dokun." baseline={baseline}>
      {months.map((x) => (
        <div key={x.m} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-16)', gap: 8 }}>
          <span className="sub">{MONTH_NAMES[x.m]}</span>
          <span>
            <b>{Math.round(x.sum / x.n)} puan</b>
            <span className="sub"> · {x.n} test</span>
          </span>
        </div>
      ))}
    </FocusFold>
  );
}

function InfoSheet({ onClose }) {
  const rows = [
    ['Ortalama tamamlama', 'Yapman gereken alışkanlıkların ne kadarını yaptığını gösterir. Bir alışkanlığın kolay halini yaparsan yarım sayılır.'],
    ['Seri', 'Üst üste kaç gün en az bir alışkanlık yaptığını gösterir. İşaretlemeyi unuttuysan son iki günü Bugün ekranından sonradan işaretleyebilirsin.'],
    ['Grup gelişimi', 'Seçtiğin projede her üyenin yaptığı paylaşımları sayar. Renkler paylaşımın başlığını, “iş” sayısı bunlardan kaçının yapılacaklar listesinden bitirildiğini gösterir. Üyeye dokununca çıkan pay, projedeki paylaşımların ne kadarını yaptığıdır. Etkin günler, en az bir paylaşım yaptığı günlerin oranıdır; gruba katılmadan ve proje açılmadan önceki günler sayılmaz.'],
    ['Odak seansları', 'Odak ekranında bitirdiğin seansların toplam süresidir. Bir dakikadan kısa seanslar kaydedilmez.'],
    ['Odak puanı', 'Pazar günleri yapılan 3 dakikalık tepki testinden (PVT-B) gelir. 355 ms ve üstü tepkiler ile erken dokunmalar puanı düşürür. Kendi haftalık değişimini görmen içindir, tanı aracı değildir.'],
  ];
  return (
    <Sheet title="Nasıl hesaplanıyor?" action="Kapat" onClose={onClose}>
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
        <div key={x.day} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-16)' }}>
          <Sf name={done ? 'checkmark' : 'nosign'} size={14} stroke={2.4} style={{ color: done ? 'var(--green)' : 'var(--sub2)', flexShrink: 0 }} />
          <span className="sub" style={{ width: 52, flexShrink: 0 }}>
            {shortDate(x.day)}
          </span>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{x.text}</span>
        </div>
      ))}
      {items.length > shown && (
        <button className="nav-btn" style={{ alignSelf: 'flex-start', fontSize: 'var(--fs-16)' }} onClick={() => setShown((n) => n + PROMISE_PAGE * 3)}>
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
    <Sheet title={`${title} sözleri`} action="Kapat" onClose={onClose}>
      <PromiseGroup title="Tuttukların" items={items.filter((x) => x.done)} done />
      <PromiseGroup title="Tutmadıkların" items={items.filter((x) => !x.done)} done={false} />
    </Sheet>
  );
}

// Basliktaki iki dugme telefonda karismasin: indirmeden once ne inecegini anlatir, Paylas'tan farkini soyler
function ExportSheet({ busy, onExport, onClose }) {
  return (
    <Sheet title="Excel'e aktar" action="Vazgeç" onClose={onClose}>
      <div style={{ fontSize: 'var(--fs-16)', lineHeight: 1.45 }}>Haftalık, aylık ve yıllık istatistiklerin grafikli bir Excel dosyası olarak cihazına iner.</div>
      <div className="sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.45 }}>
        Dosyada her dönem için ayrı bir sayfa var: tamamlama oranların, alışkanlıkların, odak seansların, odak testi puanların ve sözlerin. Grup gelişimi sayfasında ortak projelerde kimin neye katkı sağladığı da yer alır.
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
    <Sheet title="Paylaş" action="Kapat" onClose={onClose}>
      <div className="share-card">
        <span className="eyebrow">
          HALKA · {period.title}
        </span>
        <b style={{ fontSize: 48 }}>{pctText(data.average)}</b>
        <span>ortalama tamamlama</span>
        <span className="small">
          Yalnızca bu oran paylaşılır.
        </span>
      </div>
      <button className="btn btn-primary" onClick={share}>
        Paylaş
      </button>
    </Sheet>
  );
}

// Excel'in "Grup gelisimi" sayfasi: en son acilan projelerin hafta, ay ve yil katkilari.
// Proje basina 3 kucuk istek gider; sayi bu yuzden sinirli.
const EXPORT_PROJECTS = 5;
async function loadGroups() {
  const { projects } = await activityApi.contributions('week');
  const shown = projects.slice(0, EXPORT_PROJECTS);
  return {
    more: projects.length - shown.length,
    projects: await Promise.all(
      shown.map(async (x) => ({
        title: x.title,
        group: x.group,
        periods: await Promise.all(PERIODS.map(async (q) => ({ title: EXPORT_TITLES[q.id], data: await activityApi.contributions(q.id, x.id) }))),
      })),
    ),
  };
}

// Ay ve yilda donem icinde arsivlenen aliskanliklar: kapali tek satir, dokununca acilir.
// Oran arsivlendigi gune kadar (ustteki skorlar da onlari sayiyor).
function ArchivedHabits({ items, period }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="list-row" style={{ minHeight: 52, width: '100%', color: 'var(--sub)' }} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span style={{ flex: 1, textAlign: 'left' }}>
          {period === 'month' ? 'Bu ay' : 'Bu yıl'} arşivlediklerin ({items.length})
        </span>
        <Sf name="chevron.down" size={14} stroke={2.2} style={{ color: 'var(--sub2)', transform: open ? 'rotate(180deg)' : undefined }} />
      </button>
      {open &&
        items.map((h) => (
          <Link key={h.id} to={`/aliskanlik/${h.id}`} state={{ from: 'progress' }} className="list-row" style={{ minHeight: 60 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--sub)' }}>{h.name}</span>
              <span className="small" style={{ color: 'var(--sub)' }}>
                Arşivde · {shortDate(h.archivedDay)}
              </span>
            </span>
            <b style={{ minWidth: 44, textAlign: 'right', color: 'var(--sub)' }}>{pctText(h.rate)}</b>
            <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
          </Link>
        ))}
    </>
  );
}

// Donem sonu ozeti: biten haftanin / ayin / yilin orani ve sunucunun urettigi en fazla 3 oneri. Kapatilinca o donem
// (summary.key) bir daha gelmez; yenisi bitince cikar. Her donem ayri anahtarda (hafta ve ay ayni gun baslayabilir).
// Yalnizca bir gorunum tercihi, veri degil.
const SUMMARY_DISMISSED = (p) => `halka.summaryDismissed.${p}`;
const SUMMARY_WORDS = {
  week: { title: 'Geçen haftanın özeti', than: 'bir önceki haftaya göre', same: 'bir önceki haftayla aynı' },
  month: { title: 'Geçen ayın özeti', than: 'bir önceki aya göre', same: 'bir önceki ayla aynı' },
  year: { title: 'Geçen yılın özeti', than: 'bir önceki yıla göre', same: 'bir önceki yılla aynı' },
};

function PeriodSummary({ period, summary, onClose }) {
  const w = SUMMARY_WORDS[period];
  return (
    <section className="card period-summary" aria-labelledby="period-summary-title">
      <div className="period-summary-head">
        <div>
          <h2 id="period-summary-title" className="period-summary-title">
            {w.title}
          </h2>
          <span className="small">
            {shortDate(summary.from)} – {shortDate(summary.to)} {summary.to.slice(0, 4)}
          </span>
        </div>
        <button className="nav-btn period-summary-close" onClick={onClose}>
          Kapat
        </button>
      </div>
      <div className="period-summary-score">
        <b>%{summary.average}</b>
        <span className="sub">ortalama tamamlama</span>
        {summary.change != null && <span className="small">{summary.change ? `${w.than} ${change(summary.change)} puan` : w.same}</span>}
      </div>
      {summary.tips.length > 0 && (
        <ul className="period-summary-tips">
          {summary.tips.map((tip) => (
            <li key={tip.text}>
              <span className={`badge badge-mono period-summary-icon${tip.kind === 'good' ? ' is-good' : ''}`} role="img" aria-label={tip.kind === 'good' ? 'İyi giden' : 'Öneri'}>
                <Sf name={tip.kind === 'good' ? 'checkmark' : 'lightbulb'} size={16} stroke={2.2} />
              </span>
              <div className="period-summary-tip">
                <span>{tip.text}</span>
                {tip.action && tip.habitId && (
                  <Link to={`/aliskanlik/${tip.habitId}/duzenle`} className="btn btn-primary period-summary-action">
                    {tip.action}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ProgressPage() {
  // Secili donem gecmis kaydinda da tutulur: detaydan geri donunce ayni donem acilir (UI-10)
  const location = useLocation();
  const nav = useNavigate();
  const [period, setPeriodState] = useState(() => (['week', 'month', 'year'].includes(location.state?.period) ? location.state.period : 'week'));
  const setPeriod = (p) => {
    setPeriodState(p);
    nav('.', { replace: true, state: { ...location.state, period: p } });
  };
  const { data, error, reload } = useQuery(`progress:${period}`, () => progressApi.get(period));
  const [selected, setSelected] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED));
  const [summaryDismissed, setSummaryDismissed] = useState(() => Object.fromEntries(PERIODS.map((x) => [x.id, localStorage.getItem(SUMMARY_DISMISSED(x.id))])));
  const [toast, toastView] = useToast();

  const [exporting, setExporting] = useState(false);
  const [chart, setChart] = useState('bar'); // sayfa her acilista cubuk grafikle baslar

  useEffect(() => setSelected(null), [period]);

  // Hafta, ay ve yil istatistiklerini grafikli tek bir Excel dosyasi olarak indirir.
  // Dosyayi yazan kod yalnizca dugmeye basilinca yuklenir.
  const exportExcel = async () => {
    setExporting(true);
    try {
      const [{ buildProgressXlsx }, week, month, year, groups] = await Promise.all([
        import('./progressExcel.js'),
        progressApi.get('week'),
        progressApi.get('month'),
        progressApi.get('year'),
        loadGroups(),
      ]);
      const bytes = buildProgressXlsx([
        { name: 'Haftalık', title: EXPORT_TITLES.week, data: week },
        { name: 'Aylık', title: EXPORT_TITLES.month, data: month },
        { name: 'Yıllık', title: EXPORT_TITLES.year, data: year },
      ], groups);
      const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const msg = saveMessage(await saveFile('halka-gelisim.xlsx', blob), 'Excel dosyası');
      setSheet(null);
      if (msg) toast(msg);
    } catch (e) {
      toast.error(e.message || 'Dışa aktarılamadı, tekrar dene');
    } finally {
      setExporting(false);
    }
  };

  const p = PERIODS.find((x) => x.id === period);
  const bars = data?.bars ?? [];
  const lastIdx = bars.reduce((acc, b, i) => (b.value != null ? i : acc), bars.length - 1);
  const sel = selected ?? lastIdx;
  const hasMoods = bars.some((b) => b.mood);
  const insight = data?.insight && dismissed !== data.insight.text ? data.insight : null;
  const summary = data?.period === period && data.summary && summaryDismissed[period] !== data.summary.key ? data.summary : null;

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

      {summary && (
        <PeriodSummary
          period={period}
          summary={summary}
          onClose={() => {
            localStorage.setItem(SUMMARY_DISMISSED(period), summary.key);
            setSummaryDismissed((d) => ({ ...d, [period]: summary.key }));
          }}
        />
      )}

      {/* Veri yokken sayi yerine durum yazilir: bos kart "kayitlarim silindi" sandirmasin */}
      {!data && !error ? (
        <div role="status" aria-label="Gelişim yükleniyor" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Skeleton height={180} />
          <Skeleton height={96} count={2} />
        </div>
      ) : !data ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }} role="alert">
          <span className="sub">Gelişimin yüklenemedi. {error}</span>
          <button className="nav-btn" style={{ alignSelf: 'flex-start', fontSize: 'var(--fs-16)' }} onClick={reload}>
            Tekrar dene
          </button>
        </div>
      ) : (
        <div className="card" style={{ padding: '16px 16px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {error && <span className="small">Güncellenemedi: {error}</span>}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 48, fontWeight: 800, letterSpacing: -1.5, lineHeight: 1 }}>{pctText(data?.average)}</span>
            {/* dar ekranda alt satira gecebilsin: tek satirda kalinca grafik turu kutusu kartin disina tasiyordu */}
            <span className="sub" style={{ minWidth: 0 }}>
              ortalama tamamlama
            </span>
            {/* grafik turu: kartin sag ustunde kucuk acilir kutu */}
            <label className="chart-pick">
              <select aria-label="Grafik türü" value={chart} onChange={(e) => setChart(e.target.value)}>
                {CHART_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <Sf name="chevron.down" size={12} stroke={2.4} />
            </label>
          </div>
          {data.change != null && (
            <div className="small" style={{ marginTop: -4 }}>
              {THAN[period]} göre{' '}
              <b style={{ color: data.change > 0 ? 'var(--green)' : 'var(--sub)' }}>{data.change ? `${change(data.change)} puan` : 'değişmedi'}</b>
            </div>
          )}
          <div style={{ fontSize: 'var(--fs-16)', lineHeight: 1.4 }}>
            {data?.average == null ? 'Alışkanlıklarını işaretledikçe gelişimini burada göreceksin.' : `Alışkanlıklarını ortalama %${data.average} oranında tamamladın. En iyi ${p.noun} ${data.best?.toLocaleLowerCase('tr-TR')}.`}
          </div>
          <div className="small" style={{ marginTop: -8, color: 'var(--sub2)' }}>
            {period === 'year' ? 'Bir aya' : 'Bir güne'} ait oranı görmek için {CHART_TYPES.find((t) => t.id === chart).hint} dokun.
          </div>
          <ProgressChart type={chart} bars={bars} sel={sel} onSelect={setSelected} hasMoods={hasMoods} period={period} moods={MOODS} />
          {bars[sel] && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-16)' }}>
              <span className="sub">
                {bars[sel].name}
                {MOODS[bars[sel].mood] && <span style={{ color: MOODS[bars[sel].mood].color, fontWeight: 600 }}> · {MOODS[bars[sel].mood].text}</span>}
              </span>
              <b>{bars[sel].value == null ? 'veri yok' : `%${bars[sel].value} tamamlandı`}</b>
            </div>
          )}
          {bars[sel]?.promise && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-16)', marginTop: -4 }}>
              <Sf name="target" size={16} stroke={2} style={{ color: bars[sel].promise.done ? 'var(--green)' : 'var(--sub2)', flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{bars[sel].promise.text}</span>
              <b style={{ color: bars[sel].promise.done ? 'var(--green)' : 'var(--sub)' }}>{bars[sel].promise.done ? 'Sözünü tuttun' : 'Yapılmadı'}</b>
            </div>
          )}
          {data?.promises?.total > 0 && (
            <div className="small" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sf name="target" size={14} stroke={2} />
              <span style={{ flex: 1 }}>
                {period === 'week' ? 'Bu hafta' : period === 'month' ? 'Bu ay' : 'Bu yıl'} kendine verdiğin {data.promises.total} sözden {data.promises.kept} tanesini tuttun.
              </span>
              {period !== 'week' && data.promises.items && (
                <button className="nav-btn" style={{ fontSize: 'var(--fs-14)', fontWeight: 600, whiteSpace: 'nowrap' }} onClick={() => setSheet('promises')}>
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
      )}

      <GroupProgress period={period} />

      {data?.focusSessions && (
        <>
          <h2 className="h2">Odak seansları</h2>
          <FocusTodayTip />
          <FocusSessions key={period} period={period} data={data.focusSessions} />
        </>
      )}

      {data && (
        <>
          <h2 className="h2">Odak testi</h2>
          <FocusTestSection period={period} tests={data.focusTests ?? []} baseline={data.focusBaseline ?? null} />
        </>
      )}

      {insight && (
        <>
          <h2 className="h2">Öneri</h2>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              <span className="badge badge-mono" style={{ width: 32, height: 32, borderRadius: 9 }}>
                <Sf name="lightbulb" size={18} stroke={2} />
              </span>
              <div style={{ fontSize: 'var(--fs-16)', lineHeight: 1.4 }}>{insight.text}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Link to={`/aliskanlik/${insight.habitId}/duzenle`} className="btn btn-primary" style={{ height: 44, fontSize: 'var(--fs-16)' }}>
                {insight.action}
              </Link>
              <button
                className="btn"
                style={{ height: 44, fontSize: 'var(--fs-16)', background: 'var(--field)', color: 'var(--text)' }}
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

      {(data?.habits.length > 0 || data?.archivedHabits?.length > 0) && (
        <>
          <h2 className="h2">Alışkanlıklar</h2>
          <div className="list-card">
            {data.habits.map((h) => (
              <Link key={h.id} to={`/aliskanlik/${h.id}`} state={{ from: 'progress' }} className="list-row" style={{ minHeight: 60 }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name}</span>
                  {/* Son 7 gun / onceki 7 gun farki; ay ve yilda yuzde baska donemi gosterdigi icin gizli */}
                  {data.period === 'week' && h.trend != null && (
                    <span className="small" style={{ color: h.trend > 0 ? 'var(--green)' : 'var(--sub)' }}>
                      {change(h.trend)} bu hafta
                    </span>
                  )}
                </span>
                {/* Ay ve yilda gidisat ustteki buyuk grafikte; satirda yalnizca yuzde kalir */}
                {data.period === 'week' && <Spark values={h.spark} color={h.color} origin />}
                <b style={{ minWidth: 44, textAlign: 'right' }}>{pctText(h.rate)}</b>
                <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
              </Link>
            ))}
            {data.archivedHabits?.length > 0 && <ArchivedHabits key={data.period} items={data.archivedHabits} period={data.period} />}
          </div>
        </>
      )}

      {data?.mirror && (
        <>
          <h2 className="h2">Bu ayın özeti</h2>
          <div className="tile-grid">
            {[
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

      {data?.chain && (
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

      <button className="nav-btn" style={{ alignSelf: 'center', fontSize: 'var(--fs-16)' }} onClick={() => setSheet('info')}>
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
