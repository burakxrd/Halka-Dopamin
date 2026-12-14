import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { useAction } from '../../core/useAction.js';
import { Alert, AppleButton, Field, LogoMark, PasswordField, Screen } from '../../ui/components.jsx';
import { EnvelopeIcon } from '../../ui/icons.jsx';
import TwoFactorStep from './TwoFactorStep.jsx';

export default function LoginPage() {
  const { login, appleSignIn } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [step, setStep] = useState(null); // sifre dogruysa ikinci adim (kod)
  const { run, busy, error } = useAction(async () => {
    const next = await login(form);
    if (next) setStep(next);
  });
  const apple = useAction(appleSignIn);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <Screen className="center-stack">
      <LogoMark size={92} />
      <div className="wordmark">halka</div>
      <div className="sub" style={{ fontSize: 16 }}>İyi alışkanlıklar kazan, telefonda daha az vakit geçir.</div>

      {step ? (
        <TwoFactorStep
          step={step}
          onBack={() => {
            setStep(null);
            setForm((f) => ({ ...f, password: '' }));
          }}
        />
      ) : (
        <form
          className="card"
          style={{ alignSelf: 'stretch', marginTop: 14, padding: '22px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <div>
            <div className="title">Tekrar hoş geldin</div>
            <div className="sub" style={{ fontSize: 16, marginTop: 2 }}>Devam etmek için giriş yap.</div>
          </div>

          <Field
            label="E-posta"
            icon={<EnvelopeIcon />}
            type="email"
            autoComplete="email"
            placeholder="ornek@posta.com"
            value={form.email}
            onChange={set('email')}
            required
          />
          <PasswordField autoComplete="current-password" placeholder="••••••••" value={form.password} onChange={set('password')} required />

          <Link to="/sifremi-unuttum" className="link" style={{ alignSelf: 'flex-end', fontSize: 14, marginTop: -6, minHeight: 28, display: 'flex', alignItems: 'center' }}>
            Şifremi Unuttum
          </Link>

          <Alert>{error || apple.error}</Alert>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Giriş yapılıyor…' : 'Giriş Yap'}
          </button>
          <AppleButton busy={apple.busy} onClick={() => apple.run()} />
          <Link to="/kayit" className="btn btn-soft">
            Hesabın yok mu? <span style={{ color: 'var(--acc)' }}>Kayıt Ol</span>
          </Link>
        </form>
      )}
    </Screen>
  );
}
