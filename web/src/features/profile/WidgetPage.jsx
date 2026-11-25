import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { BackLink, Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { isSuccess } from '../habits/habitMeta.js';

const TABS = ['Ana ekran', 'Kilit ekranı', 'Dynamic Island'];

function MiniRing({ pct, size = 86, stroke = 10 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <defs>
        <linearGradient id="wg" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b46ef0" />
          <stop offset=".45" stopColor="#ff5f8f" />
          <stop offset="1" stopColor="#8b7cf6" />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="url(#wg)"
        strokeWidth={stroke}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct / 100)}
      />
    </svg>
  );
}

// iPhone widget'larinin onizlemesi; veriler kullanicinin bugunku gercek durumu.
export default function WidgetPage() {
  const [tab, setTab] = useState(0);
  const [today, setToday] = useState(null);

  useEffect(() => {
    habitApi.today().then(setToday).catch(() => {});
  }, []);

  const habits = today?.habits ?? [];
  const done = habits.filter((h) => isSuccess(h.log)).length;
  const pct = habits.length ? Math.round((done / habits.length) * 100) : 0;
  const next = habits.filter((h) => !isSuccess(h.log)).slice(0, 3);
  const now = new Date();

  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <h1 className="h1">Widget ve Kilit Ekranı</h1>
      <div className="segmented">
        {TABS.map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 0 && (
        <>
          <div className="widget-stage">
            <div className="widget small-w">
              <span className="w-label">BUGÜN</span>
              <div style={{ position: 'relative', alignSelf: 'center' }}>
                <MiniRing pct={pct} />
                <span className="w-center">
                  <b>%{pct}</b>
                  <span>{habits.length - done} kaldı</span>
                </span>
              </div>
            </div>
            <div className="widget medium-w">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="w-label">SIRADAKİLER</span>
                <span className="w-label">🔥 {today?.streak ?? 0}</span>
              </div>
              {next.length ? (
                next.map((h) => (
                  <div key={h.id} className="w-row">
                    <i style={{ borderColor: h.color }} />
                    <span>{h.name}</span>
                  </div>
                ))
              ) : (
                <div className="w-row">
                  <span>{habits.length ? 'Gün tamam ✓' : 'Henüz alışkanlık yok'}</span>
                </div>
              )}
            </div>
          </div>
          <div className="small" style={{ padding: '0 4px' }}>
            Küçük widget günün halkasını gösterir. Orta boy widget etkileşimlidir: uygulamayı açmadan dokunarak tamamlarsın; sayaçlı alışkanlıklarda her dokunuş +1.
          </div>
        </>
      )}

      {tab === 1 && (
        <>
          <div className="widget-stage lock">
            <span style={{ fontSize: 16, opacity: 0.85 }}>{now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            <b style={{ fontSize: 64, fontWeight: 600, lineHeight: 1 }}>{now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</b>
            <div style={{ display: 'flex', gap: 14, marginTop: 10 }}>
              <span className="lock-w">
                <MiniRing pct={pct} size={52} stroke={6} />
                <b className="w-center" style={{ fontSize: 12 }}>
                  %{pct}
                </b>
              </span>
              <span className="lock-w">
                <span style={{ fontSize: 13 }}>🔥</span>
                <b style={{ fontSize: 15 }}>{today?.streak ?? 0}</b>
              </span>
              <Link to="/canim-cekiyor" className="lock-w" aria-label="Canım çekiyor">
                <Sf name="water.waves" size={20} stroke={2} />
                <span style={{ fontSize: 8, fontWeight: 700 }}>ÇEKİYOR</span>
              </Link>
            </div>
            {next[0] && (
              <div className="lock-next">
                <span style={{ fontSize: 11, opacity: 0.7, fontWeight: 700 }}>SIRADAKİ</span>
                <span>{next[0].name}</span>
              </div>
            )}
          </div>
          <div className="small" style={{ padding: '0 4px' }}>
            Kilit ekranında üç yuvarlak widget (halka, seri, canım çekiyor) ve sıradaki alışkanlık. “Çekiyor”a dokununca 90 saniyelik dalga sayacı Canlı Etkinlik olarak kilit ekranında akar.
          </div>
        </>
      )}

      {tab === 2 && (
        <>
          <div className="widget-stage" style={{ alignItems: 'center' }}>
            <div className="island">
              <Sf name="water.waves" size={16} stroke={2} style={{ color: '#5ac8fa' }} />
              <b>1:24</b>
            </div>
            <div className="island wide">
              <Sf name="timer" size={18} stroke={1.8} style={{ color: '#7b7bff' }} />
              <span style={{ flex: 1 }}>Odak seansı</span>
              <b>18:42</b>
            </div>
          </div>
          <div className="small" style={{ padding: '0 4px' }}>
            Dalga sayacı ve odak seansı Dynamic Island’da akar; dokununca geniş görünüme geçer. Bu özellikler iPhone uygulamasında çalışır.
          </div>
        </>
      )}
    </Screen>
  );
}
