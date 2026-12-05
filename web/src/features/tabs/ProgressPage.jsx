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

function InfoSheet({ onClose }) {
  const rows = [
    ['Ortalama tamamlama', 'Yapman gereken alışkanlıkların ne kadarını yaptığını gösterir. Bir alışkanlığın kolay halini yaparsan yarım sayılır.'],
    ['Seri', 'Üst üste kaç gün en az bir alışkanlık yaptığını gösterir. Dün işaretlemeyi unuttuysan ayda bir kez sonradan işaretleyebilirsin.'],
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
  const detailed = useModule('modDetailed'); // kapaliysa yalnizca ana kart gorunur

  useEffect(() => setSelected(null), [period]);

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
    <Screen className="with-tabs">
      <PageHeader
        title="Gelişim"
        actions={
          <button className="avatar" aria-label="Paylaş" onClick={() => data && setSheet('share')}>
            <Sf name="square.and.arrow.up" size={19} stroke={2} />
          </button>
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
            {period === 'week' ? 'Bu hafta' : period === 'month' ? 'Bu ay' : 'Bu yıl'} kendine verdiğin {data.promises.total} sözden {data.promises.kept} tanesini tuttun.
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
      {sheet === 'share' && <ShareSheet data={data} period={p} onClose={() => setSheet(null)} onShared={toast} />}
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
