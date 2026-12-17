import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { useAction } from '../../core/useAction.js';
import { Alert, BackLink, Field, PasswordField, PasswordRule, Screen, passwordReady } from '../../ui/components.jsx';
import TwoFactorStep from './TwoFactorStep.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [step, setStep] = useState(null); // kayit sonrasi e-posta kodu adimi
  const { run, busy, error } = useAction(async () => {
    const next = await register({ name: form.name, email: form.email, password: form.password });
    if (next) setStep(next);
  });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const filled = form.name.trim() && form.email.includes('@') && passwordReady(form.password, form.confirm);

  if (step) {
    return (
      <Screen>
        <TwoFactorStep signup step={step} onBack={() => setStep(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <BackLink />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 className="h1">Hesap Oluştur</h1>
        <div className="sub">Ücretsiz. Birkaç saniye sürer.</div>
      </div>

      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <Field label="Adın" autoComplete="given-name" placeholder="Yiğit" value={form.name} onChange={set('name')} required />
        <Field label="E-posta" type="email" autoComplete="email" placeholder="ornek@eposta.com" value={form.email} onChange={set('email')} required />
        <PasswordField withIcon={false} autoComplete="new-password" placeholder="En az 8 karakter" value={form.password} onChange={set('password')} required />
        <PasswordField label="Şifre (tekrar)" withIcon={false} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required />
        <PasswordRule password={form.password} confirm={form.confirm} />

        <Alert>{error}</Alert>
        <button className="btn btn-primary" style={{ marginTop: 8 }} disabled={!filled || busy}>
          {busy ? 'Oluşturuluyor…' : 'Hesap Oluştur'}
        </button>
      </form>

      <div className="small" style={{ textAlign: 'center' }}>
        Kişisel verilerinin nasıl işlendiği{' '}
        <Link to="/kvkk" className="link">
          KVKK Aydınlatma Metni
        </Link>{' '}
        ve{' '}
        <Link to="/gizlilik" className="link">
          Gizlilik Politikası
        </Link>
        ’nda. 18 yaşından küçüksen velinin onayıyla kullan.
      </div>
      <div className="sub" style={{ fontSize: 'var(--fs-16)', textAlign: 'center', marginTop: 8 }}>
        Zaten hesabın var mı?{' '}
        <Link to="/giris" className="link" style={{ fontWeight: 600 }}>
          Giriş Yap
        </Link>
      </div>
    </Screen>
  );
}
