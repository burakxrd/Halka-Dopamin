import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useInverseTop } from '../../core/theme.js';
import { IntroMark } from '../../ui/Intro.jsx';
import { GlowBackground } from '../../ui/glass.jsx';
import LoginForm from './LoginForm.jsx';
import RegisterForm, { clearRegisterDraft } from './RegisterForm.jsx';
import TwoFactorStep from './TwoFactorStep.jsx';
import Welcome, { SCREENS } from './Welcome.jsx';
import './auth.css';

// Icerik degisince (sekme, kod adimi) oge yeni yerine ziplamaz, eski yerinden kayar
function useGlide(key) {
  const ref = useRef(null);
  const top = useRef(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const now = ref.current.offsetTop;
    const from = top.current;
    top.current = now;
    if (from === null || from === now || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current.animate([{ transform: `translateY(${from - now}px)` }, { transform: 'none' }], {
      duration: 450,
      easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
    });
  }, [key]);
  return ref;
}

// Giris ve kayit ayni sahnede: ustte baslik, altta form paneli. Adres (/giris, /kayit) hangi formun acik oldugunu soyler.
export default function AuthPage() {
  const { pathname } = useLocation();
  const signup = pathname === '/kayit';
  const [stepAt, setStepAt] = useState(null); // sifre ya da kayit tamamsa kod adimi; baska sekmeye gecilince gecersiz
  const step = stepAt?.pathname === pathname ? stepAt.step : null;
  const setStep = (next) => setStepAt(next && { pathname, step: next });
  const [enter, setEnter] = useState(null); // kayitta kod dogruysa once tanitim, sonra uygulama
  const view = `${signup}-${Boolean(step)}`;
  const head = useGlide(view);
  const panel = useGlide(view);
  useInverseTop(!enter || document.documentElement.dataset.theme === 'light'); // acik duz temada tanitim da siyah zeminde (auth.css)
  // Tanitim duvarinin goruntuleri kod adiminda iner: dogrulaninca duvar bos gorunmesin
  useEffect(() => {
    if (stepAt && signup) for (const src of SCREENS) new Image().src = src;
  }, [stepAt, signup]);

  if (enter) return <Welcome onStart={enter} />;

  const tab = (to, active, text) => (
    <Link to={to} replace aria-current={active ? 'page' : undefined}>
      {text}
    </Link>
  );

  return (
    <div className="auth">
      <GlowBackground flow />
      <header className="auth-top">
        <div className="auth-head" ref={head}>
          <div className="auth-brand">
            <div className="auth-logo">
              <i aria-hidden="true" />
              <i aria-hidden="true" />
              <i aria-hidden="true" />
              <IntroMark />
            </div>
            <div className="auth-name display">halka</div>
          </div>
          <h1 className="display">{signup ? 'Aramıza katıl.' : 'Tekrar hoş geldin.'}</h1>
          <div className="auth-sub">{signup ? 'Ücretsiz. Birkaç saniye sürer.' : 'İyi alışkanlıklar kazan, telefonda daha az vakit geçir.'}</div>
        </div>
      </header>

      <main className="auth-panel" ref={panel}>
        {step ? (
          <TwoFactorStep signup={signup} step={step} onBack={() => setStep(null)} onVerified={(go) => {
            clearRegisterDraft();
            return signup ? setEnter(() => go) : go();
          }} />
        ) : (
          <>
            <nav className="auth-tabs" data-on={signup ? 'right' : 'left'} aria-label="Giriş ya da kayıt">
              {tab('/giris', !signup, 'Giriş Yap')}
              {tab('/kayit', signup, 'Kayıt Ol')}
            </nav>
            {signup ? <RegisterForm key="signup" onStep={setStep} /> : <LoginForm key="login" onStep={setStep} />}
          </>
        )}
      </main>
    </div>
  );
}
