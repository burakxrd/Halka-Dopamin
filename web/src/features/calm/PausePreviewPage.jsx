import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { GlowBackground } from '../../ui/glass.jsx';
import { Sf } from '../../ui/sf.jsx';

const RESULTS = {
  skip: ['Vazgeçtin', 'Uygulama açılmaz. Vazgeçtiğin Gelişim ekranına kaydedilir.', '#30B0C7'],
  swap: ['Kitap okumayı seçtin', 'Uygulama açılmaz. Onun yerine seçtiğin alışkanlık açılır.', '#0A84FF'],
  open: ['5 dakikan başladı', 'Uygulama açılır. 5 dakika dolunca haber verilir.', 'rgba(142,142,147,.6)'],
};
const HINTS = ['Nefes al…', 'Nefes al…', 'Tut…', 'Ver…', 'Ver…'];

// Duraklama onizlemesi: secilen uygulama acilmadan once Halka'nin araya girdigi an.
// Onizleme oldugu icin hicbir sey kaydedilmez.
export default function PausePreviewPage() {
  const { prefs } = usePrefs();
  const wait = prefs.pauseWait ?? 5;
  const [t, setT] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (result || t >= wait) return;
    const id = setTimeout(() => setT((x) => x + 1), 1000);
    return () => clearTimeout(id);
  }, [t, wait, result]);

  const ready = t >= wait;
  const r = result && RESULTS[result];

  return (
    <div className="pause-screen">
      <GlowBackground flow />
      <div className="pause-app">
        <b>Instagram</b>
        <span>açılmak üzere · önizleme</span>
      </div>

      {!result && (
        <div className="pause-body">
          <div className="pause-orb" aria-hidden="true">
            <span />
          </div>
          <div style={{ fontSize: 'var(--fs-28)', fontWeight: 800, lineHeight: 1.2 }}>
            Bu uygulamayı açmak
            <br />
            istediğine emin misin?
          </div>
          <div className="sub" style={{ fontSize: 'var(--fs-16)', minHeight: 24 }} aria-live="polite">
            {ready ? 'Ne yapmak istersin?' : HINTS[Math.min(t, 4)]}
          </div>
          {!ready && (
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
              <div className="sub">Bir nefes al · {wait - t}</div>
              <div className="progress" style={{ width: '100%' }}>
                <div style={{ width: `${(t / wait) * 100}%` }} />
              </div>
            </div>
          )}
          {ready && (
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8, animation: 'tin .3s ease both' }}>
              <button className="btn btn-primary" onClick={() => setResult('skip')}>
                Açma
              </button>
              <button className="btn btn-glass" style={{ color: 'var(--text)' }} onClick={() => setResult('swap')}>
                Bunun Yerine 10 Sayfa Kitap Oku
              </button>
              <button className="btn" style={{ background: 'transparent', color: 'var(--sub)' }} onClick={() => setResult('open')}>
                5 Dakikalığına Aç
              </button>
            </div>
          )}
        </div>
      )}

      {r && (
        <div className="pause-body" style={{ animation: 'tin .3s ease both' }}>
          <span className="badge badge-mono" style={{ width: 64, height: 64, borderRadius: 20 }}>
            <Sf name="checkmark" size={30} stroke={2.6} />
          </span>
          <div style={{ fontSize: 'var(--fs-28)', fontWeight: 800 }}>{r[0]}</div>
          <div className="sub" style={{ fontSize: 'var(--fs-16)', textAlign: 'center' }}>
            {r[1]}
          </div>
          <Link to="/ekran-suresi" className="btn btn-primary" style={{ marginTop: 8 }}>
            Tamam
          </Link>
          <button
            className="nav-btn"
            onClick={() => {
              setT(0);
              setResult(null);
            }}
          >
            Önizlemeyi Baştan Oynat
          </button>
        </div>
      )}
    </div>
  );
}
