import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { useAction } from '../../core/useAction.js';
import { Alert, Field, LogoMark, PasswordField, Screen } from '../../ui/components.jsx';
import { EnvelopeIcon } from '../../ui/icons.jsx';
import TwoFactorStep from './TwoFactorStep.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [step, setStep] = useState(null); // sifre dogruysa ikinci adim (kod)
  const { run, busy, error } = useAction(async () => {
    const next = await login(form);
    if (next) setStep(next);
  });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <Screen className="center-stack">
      {!step && (
        <>
          <LogoMark size={92} />
          <div className="wordmark">halka</div>
          <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>İyi alışkanlıklar kazan, telefonda daha az vakit geçir.</div>
        </>
      )}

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
          style={{ alignSelf: 'stretch', marginTop: 16, padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <div>
            <div className="title">Tekrar hoş geldin</div>
            <div className="sub" style={{ fontSize: 'var(--fs-16)', marginTop: 2 }}>Devam etmek için giriş yap.</div>
          </div>

          <Field
            label="E-posta"
            icon={<EnvelopeIcon />}
            type="email"
            autoComplete="email"
            placeholder="ornek@eposta.com"
            value={form.email}
            onChange={set('email')}
            required
          />
          <PasswordField autoComplete="current-password" placeholder="••••••••" value={form.password} onChange={set('password')} required />

          <Link to="/sifremi-unuttum" className="link" style={{ alignSelf: 'flex-end', fontSize: 'var(--fs-14)', marginTop: -16, marginBottom: -8, minHeight: 44, display: 'flex', alignItems: 'center' }}>
            Şifremi Unuttum
          </Link>

          <Alert>{error}</Alert>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Giriş yapılıyor…' : 'Giriş Yap'}
          </button>
          <Link to="/kayit" className="btn btn-soft">
            Hesabın yok mu? <span style={{ color: 'var(--acc)' }}>Kayıt Ol</span>
          </Link>
        </form>
      )}
      <div className="small" style={{ textAlign: 'center' }}>
        <Link to="/kvkk" className="link">
          KVKK Aydınlatma Metni
        </Link>
        {' · '}
        <Link to="/gizlilik" className="link">
          Gizlilik Politikası
        </Link>
      </div>
    </Screen>
  );
}
