import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { focusTestApi } from '../../core/api.js';
import { Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// PVT-B (Basner, Mollicone & Dinges, 2011): 3 dakika, uyaran 1-4 sn aralikla.
// Hesap acilisindaki baslangic testi ayni olcumun 1 dakikalik hali.
// Esikler sunucudaki domain/FocusTest.js ile ayni olmali.
const DURATION = 180_000;
const BASELINE_DURATION = 60_000;
const MIN_ISI = 1000;
const MAX_ISI = 4000;
const FALSE_START = 100;
const LAPSE = 355;
const TIMEOUT = 10_000;
const FEEDBACK_MS = 800;

const isi = () => MIN_ISI + Math.random() * (MAX_ISI - MIN_ISI);

function Intro({ status, baseline, onStart }) {
  return (
    <>
      <Link to="/" className="nav-btn" style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center' }}>
        {baseline ? 'Sonra Yap' : 'Kapat'}
      </Link>
      <span className="badge badge-mono" style={{ width: 56, height: 56, borderRadius: 16 }}>
        <Sf name="target" size={30} />
      </span>
      <h1 style={{ fontSize: 'var(--fs-28)', fontWeight: 800 }}>{baseline ? 'Başlangıç Odak Testi' : 'Haftalık Odak Testi'}</h1>
      <div className="sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.45 }}>
        Ekranın ortasında bir sayaç belirecek. <b style={{ color: 'var(--text)' }}>Görür görmez ekrana dokun.</b> Sayaç belirmeden dokunma. Test {baseline ? '1 dakika' : '3 dakika'} sürer.
      </div>
      <div className="list-card">
        {[
          ['bell.slash', 'Bildirimleri sessize al'],
          ['iphone', 'Telefonu elinde tut, tek parmakla dokun'],
          baseline ? ['flame', 'Her pazar haftalık testle gelişimini göreceksin'] : ['clock', 'Testi her pazar aynı saatte yapmaya çalış'],
        ].map(([icon, text]) => (
          <div key={text} className="list-row" style={{ gap: 12 }}>
            <Sf name={icon} size={18} style={{ color: 'var(--sub)' }} />
            {text}
          </div>
        ))}
      </div>
      {!baseline && status?.previous && (
        <div className="small" style={{ textAlign: 'center' }}>
          Son testindeki puanın: <b>{status.previous.score}</b>
        </div>
      )}
      <button className="btn btn-primary" style={{ height: 56, borderRadius: 28, marginTop: 4 }} onClick={onStart}>
        Başla
      </button>
      <div className="small" style={{ textAlign: 'center', color: 'var(--sub2)' }}>
        Bilimsel bir dikkat testinin (PVT-B) kısa hâlidir. Tanı aracı değildir; yalnızca kendi {baseline ? 'başlangıç noktanı' : 'haftalık değişimini'} görmen içindir.
      </div>
    </>
  );
}

function Run({ duration, onDone, onAbort, onExit }) {
  const [elapsed, setElapsed] = useState(0);
  const [shownAt, setShownAt] = useState(null); // uyaran ekranda mi
  const [counter, setCounter] = useState(0);
  const [feedback, setFeedback] = useState(null); // { text, tone }
  const s = useRef({ rts: [], falseStarts: 0, start: 0, onset: null, timer: 0, raf: 0, fbTimer: 0, over: false });

  const flash = (text, tone) => {
    clearTimeout(s.current.fbTimer);
    setFeedback({ text, tone });
    s.current.fbTimer = setTimeout(() => setFeedback(null), FEEDBACK_MS);
  };

  const schedule = useCallback(() => {
    clearTimeout(s.current.timer);
    s.current.timer = setTimeout(() => {
      // Onset, uyaranin ekrana ciktigi kareden alinir
      requestAnimationFrame((ts) => {
        if (s.current.over) return;
        s.current.onset = ts;
        setShownAt(ts);
      });
    }, isi());
  }, []);

  const respond = useCallback(
    (now) => {
      const st = s.current;
      if (st.over) return;
      if (st.onset == null) {
        st.falseStarts++;
        flash('Erken dokundun', 'warn');
        schedule(); // erken basma bekleme suresini yeniden baslatir
        return;
      }
      const rt = now - st.onset;
      st.onset = null;
      setShownAt(null);
      if (rt < FALSE_START) {
        st.falseStarts++;
        flash('Erken dokundun', 'warn');
      } else {
        st.rts.push(Math.round(rt));
        flash(`${Math.round(rt)} ms`, rt >= LAPSE ? 'slow' : 'ok');
      }
      schedule();
    },
    [schedule],
  );

  // Ana dongu: sure, sayac, zaman asimi, bitis
  useEffect(() => {
    const st = s.current;
    // Her kurulumda sifirdan basla (StrictMode efekti sokup yeniden kurar; onceki temizlik over=true birakir)
    Object.assign(st, { rts: [], falseStarts: 0, onset: null, over: false, start: performance.now() });
    schedule();
    const tick = (ts) => {
      if (st.over) return;
      const el = ts - st.start;
      setElapsed(el);
      if (st.onset != null) {
        const rt = ts - st.onset;
        setCounter(Math.max(0, Math.round(rt)));
        if (rt >= TIMEOUT) {
          st.rts.push(TIMEOUT); // cevapsiz uyaran: kopma
          st.onset = null;
          setShownAt(null);
          flash('Kaçırdın', 'slow');
          schedule();
        }
      }
      if (el >= duration) {
        st.over = true;
        clearTimeout(st.timer);
        onDone({ rts: st.rts, falseStarts: st.falseStarts });
        return;
      }
      st.raf = requestAnimationFrame(tick);
    };
    st.raf = requestAnimationFrame(tick);

    // Uygulamadan cikilirsa olcum bozulur: test iptal
    const onHide = () => {
      if (document.hidden && !st.over) {
        st.over = true;
        onAbort();
      }
    };
    document.addEventListener('visibilitychange', onHide);
    const onKey = (e) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        respond(e.timeStamp); // olayin gercek zamani (performance.now ile ayni saat)
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      st.over = true;
      cancelAnimationFrame(st.raf);
      clearTimeout(st.timer);
      clearTimeout(st.fbTimer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('keydown', onKey);
    };
  }, [schedule, respond, onDone, onAbort, duration]);

  const left = Math.max(0, Math.ceil((duration - elapsed) / 1000));
  return (
    <div
      className="pvt-area"
      role="button"
      aria-label="Sayaç belirince dokun"
      onPointerDown={(e) => {
        e.preventDefault();
        respond(e.timeStamp);
      }}
    >
      {/* Yarida cikis: sonuc kaydedilmez, test gun bitene kadar tekrar yapilabilir. Dokunus olcume sayilmaz. */}
      <button
        className="nav-btn"
        style={{ alignSelf: 'flex-start' }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          s.current.over = true;
          onExit();
        }}
      >
        Testi Bitir
      </button>
      <div className="pvt-progress" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (elapsed / duration) * 100)}%` }} />
      </div>
      <div className="small" style={{ textAlign: 'center' }}>
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
      </div>
      <div className="pvt-stage">
        {shownAt != null ? (
          <span className="pvt-counter">{counter}</span>
        ) : feedback ? (
          <span className={`pvt-feedback ${feedback.tone}`}>{feedback.text}</span>
        ) : (
          <span className="pvt-dot" aria-hidden="true" />
        )}
      </div>
      <div className="small" style={{ textAlign: 'center', color: 'var(--sub2)' }}>
        Sayaç belirince ekranın herhangi bir yerine dokun
        <br />
        Bilgisayarda tıklayabilir ya da Boşluk tuşuna basabilirsin
      </div>
    </div>
  );
}

function Result({ status, baseline }) {
  const r = baseline ? status.baseline : status.done;
  // Haftalik testte onceki test yoksa baslangic testiyle karsilastirilir
  const prev = baseline ? null : (status.previous ?? status.baseline);
  const than = status.previous ? 'Geçen teste' : 'Başlangıç testine';
  const diff = prev ? r.score - prev.score : null;
  return (
    <>
      <h1 style={{ fontSize: 'var(--fs-28)', fontWeight: 800, marginTop: 24 }}>{baseline ? 'Başlangıç odak puanın' : 'Bu haftanın odak puanı'}</h1>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 24 }}>
        <b style={{ fontSize: 64, letterSpacing: -2, lineHeight: 1 }}>{r.score}</b>
        <span className="sub">100 üzerinden</span>
        {diff != null && (
          <span style={{ fontWeight: 600, color: diff > 0 ? 'var(--green)' : 'var(--sub)' }}>
            {diff > 0 ? `↑ ${than} göre +${diff}` : diff < 0 ? `↓ ${than} göre −${-diff}` : `→ ${than} göre aynı`}
          </span>
        )}
      </div>
      <div className="stat3">
        <div className="mini-stat">
          <b>{r.medianRt} ms</b>
          <span>ortanca tepki</span>
        </div>
        <div className="mini-stat">
          <b>{r.lapses}</b>
          <span>dalma</span>
        </div>
        <div className="mini-stat">
          <b>{r.falseStarts}</b>
          <span>erken dokunma</span>
        </div>
      </div>
      <div className="sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.45 }}>
        {r.stimuli} sayaçtan {r.lapses} tanesinde geç kaldın (355 ms ve üstü). Puan; geç kalma ve erken dokunmalar azaldıkça yükselir. Uykusuzluk ve yorgunluk puanı düşürür.
        {baseline && ' Bu senin başlangıç noktan; her pazar 3 dakikalık haftalık testle gelişimini Gelişim sayfasında göreceksin.'}
      </div>
      <Link to="/" className="btn btn-primary" style={{ height: 56, borderRadius: 28, marginTop: 8 }}>
        Bugün’e Dön
      </Link>
    </>
  );
}

export default function FocusTestPage() {
  const navigate = useNavigate();
  const baseline = useSearchParams()[0].has('baslangic');
  const [status, setStatus] = useState(null);
  const [phase, setPhase] = useState('intro'); // intro | closed (pazar degil) | run | saving | result | aborted | error
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(null);

  useEffect(() => {
    focusTestApi
      .status()
      .then((st) => {
        setStatus(st);
        if (!baseline && !st.available) return setPhase('closed');
        if (baseline ? st.baseline : st.done) setPhase('result');
      })
      .catch(() => navigate('/', { replace: true }));
  }, [navigate, baseline]);

  const save = useCallback(async (data) => {
    pending.current = data;
    setPhase('saving');
    try {
      setStatus(await (baseline ? focusTestApi.submitBaseline(data) : focusTestApi.submit(data)));
      setPhase('result');
    } catch (e) {
      setError(e.message);
      setPhase('error');
    }
  }, [baseline]);
  const [quit, setQuit] = useState(false); // kendisi mi bitirdi, uygulamadan mi cikti
  const abort = useCallback(() => {
    setQuit(false);
    setPhase('aborted');
  }, []);
  const exit = useCallback(() => {
    setQuit(true);
    setPhase('aborted');
  }, []);

  if (!status) return <Screen />;

  if (phase === 'run') return <Run key={attempt} duration={baseline ? BASELINE_DURATION : DURATION} onDone={save} onAbort={abort} onExit={exit} />;

  return (
    <Screen className="craving">
      {phase === 'intro' && (
        <Intro
          status={status}
          baseline={baseline}
          onStart={() => {
            setAttempt((a) => a + 1);
            setPhase('run');
          }}
        />
      )}
      {phase === 'closed' && (
        <>
          <h1 style={{ fontSize: 'var(--fs-28)', fontWeight: 800, marginTop: 40 }}>Odak testi pazar günü açılır</h1>
          <div className="sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.45 }}>
            Haftalar birbiriyle karşılaştırılabilsin diye test haftada bir, pazar günü yapılır. O gün Bugün ekranında kendiliğinden çıkar.
          </div>
          <Link to="/gelisim" className="btn btn-primary">
            Önceki Puanlarımı Gör
          </Link>
          <Link to="/" className="nav-btn" style={{ alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
            Bugün’e Dön
          </Link>
        </>
      )}
      {phase === 'saving' && <div className="sub" style={{ marginTop: 80, textAlign: 'center' }}>Sonuç hesaplanıyor…</div>}
      {phase === 'result' && <Result status={status} baseline={baseline} />}
      {phase === 'aborted' && (
        <>
          <h1 style={{ fontSize: 'var(--fs-28)', fontWeight: 800, marginTop: 40 }}>Test yarıda kaldı</h1>
          <div className="sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.45 }}>
            {quit ? 'Testi bitirmeden çıktın, sonuç kaydedilmedi.' : 'Uygulamadan çıktığın için ölçüm geçersiz oldu.'}{' '}
            {baseline ? 'Testi istediğin zaman baştan yapabilirsin.' : 'Bugün gün bitene kadar testi istediğin zaman baştan yapabilirsin.'}
          </div>
          <button className="btn btn-primary" onClick={() => setPhase('intro')}>
            Baştan Başla
          </button>
          <Link to="/" className="nav-btn" style={{ alignSelf: 'center' }}>
            Sonra Yaparım
          </Link>
        </>
      )}
      {phase === 'error' && (
        <>
          <h1 style={{ fontSize: 'var(--fs-28)', fontWeight: 800, marginTop: 40 }}>Sonuç kaydedilemedi</h1>
          <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>{error}</div>
          <button className="btn btn-primary" onClick={() => save(pending.current)}>
            Tekrar Dene
          </button>
          <Link to="/" className="nav-btn" style={{ alignSelf: 'center' }}>
            Bugün’e Dön
          </Link>
        </>
      )}
    </Screen>
  );
}
