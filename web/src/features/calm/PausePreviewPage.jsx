import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { Sf } from '../../ui/sf.jsx';

const RESULTS = {
  skip: ['Dürtüyü geçirdin', 'Birkaç saniyelik bir duraklama yetti. Gerçek uygulamada bu, Gelişim’e geçirilen dürtü olarak yazılır.', '#30B0C7'],
  swap: ['Harika bir takas', 'Gerçek uygulamada seçtiğin alışkanlık açılır; dürtü de geçirilmiş sayılır.', '#0A84FF'],
  open: ['5 dakikan başladı', 'Uygulama açılır. Süre dolunca nazikçe haber verilir; kararı yine sen verirsin.', 'rgba(142,142,147,.6)'],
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
      <div className="pause-app">
        <b>Instagram</b>
        <span>açılmak üzere · önizleme</span>
      </div>

      {!result && (
        <div className="pause-body">
          <div className="pause-orb" aria-hidden="true">
            <span />
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.2 }}>
            Şu an gerçekten
            <br />
            bunu mu istiyorsun?
          </div>
          <div className="sub" style={{ fontSize: 17, minHeight: 24 }} aria-live="polite">
            {ready ? 'Dalga geçti mi? Karar senin.' : HINTS[Math.min(t, 4)]}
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
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10, animation: 'tin .3s ease both' }}>
              <button className="btn btn-primary" onClick={() => setResult('skip')}>
                Vazgeçtim
              </button>
              <button className="btn" style={{ background: 'var(--card)', color: 'var(--text)' }} onClick={() => setResult('swap')}>
                Yerine: 10 sayfa kitap
              </button>
              <button className="btn" style={{ background: 'transparent', color: 'var(--sub)' }} onClick={() => setResult('open')}>
                5 dakikalığına aç
              </button>
            </div>
          )}
        </div>
      )}

      {r && (
        <div className="pause-body" style={{ animation: 'tin .3s ease both' }}>
          <span className="badge" style={{ background: r[2], width: 64, height: 64, borderRadius: 20 }}>
            <Sf name="checkmark" size={30} stroke={2.6} />
          </span>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{r[0]}</div>
          <div className="sub" style={{ fontSize: 16, textAlign: 'center' }}>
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
