import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { useAction } from '../../core/useAction.js';
import { Alert, AppleButton, BackLink, Divider, Field, PasswordField, PasswordRule, Screen, passwordReady } from '../../ui/components.jsx';

export default function RegisterPage() {
  const { register, appleSignIn } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const { run, busy, error } = useAction(() => register({ name: form.name, email: form.email, password: form.password }));
  const apple = useAction(appleSignIn);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const filled = form.name.trim() && form.email.includes('@') && passwordReady(form.password, form.confirm);

  return (
    <Screen>
      <BackLink />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 className="h1">Hesap Oluştur</h1>
        <div className="sub">Ücretsiz. Birkaç saniye sürer.</div>
      </div>

      <div style={{ marginTop: 6 }}>
        <AppleButton busy={apple.busy} onClick={() => apple.run()} />
      </div>
      <Alert>{apple.error}</Alert>
      <Divider>ya da e-posta ile</Divider>

      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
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
        <button className="btn btn-primary" style={{ marginTop: 6 }} disabled={!filled || busy}>
          {busy ? 'Oluşturuluyor…' : 'Hesap Oluştur'}
        </button>
      </form>

      <div className="small" style={{ textAlign: 'center' }}>
        Devam ederek <span style={{ color: 'var(--acc)' }}>Kullanım Koşulları</span> ve <span style={{ color: 'var(--acc)' }}>Gizlilik</span> metnini kabul etmiş olursun.
      </div>
      <div className="sub" style={{ fontSize: 16, textAlign: 'center', marginTop: 10 }}>
        Zaten hesabın var mı?{' '}
        <Link to="/giris" className="link" style={{ fontWeight: 600 }}>
          Giriş Yap
        </Link>
      </div>
    </Screen>
  );
}
