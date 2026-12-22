import { useState } from 'react';
import { Link } from 'react-router-dom';
import { tokenStore } from '../../core/api.js';
import { useAuth } from '../../core/AuthContext.jsx';
import { Field, PasswordField, Reveal } from '../../ui/components.jsx';
import { CheckIcon, EnvelopeIcon } from '../../ui/icons.jsx';
import SocialLogin from './SocialLogin.jsx';
import SubmitButton from './SubmitButton.jsx';
import { emailProblem } from './emailProblem.js';
import { useSubmit } from './useSubmit.js';

// onStep: sifre dogruysa ikinci adimin bilgisi (kod ekrani)
export default function LoginForm({ onStep }) {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [missing, setMissing] = useState({}); // bos ya da hatali alanlarin yazilari
  const [keep, setKeep] = useState(true);
  const { run, state, error } = useSubmit(
    () => login(form),
    (next) => next && onStep(next),
  );
  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setMissing((m) => ({ ...m, [key]: '' }));
  };

  const submit = (e) => {
    e.preventDefault();
    const { email, password } = e.currentTarget.elements;
    const problems = { email: emailProblem(email), password: password.value ? '' : 'Şifreni yaz.' };
    setMissing(problems);
    if (problems.email) email.focus();
    else if (problems.password) password.focus();
    else {
      tokenStore.setKeep(keep);
      run();
    }
  };

  return (
    <form className="auth-form" noValidate onSubmit={submit}>
      <Field
        label="E-posta"
        name="email"
        icon={<EnvelopeIcon />}
        type="email"
        autoComplete="email"
        placeholder="E-posta adresi"
        value={form.email}
        onChange={set('email')}
        error={missing.email || ''}
        required
      />
      <PasswordField
        name="password"
        autoComplete="current-password"
        placeholder="Şifre"
        value={form.password}
        onChange={set('password')}
        error={missing.password || ''}
        required
      />
      <div className="auth-row">
        <label className="auth-keep">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          <i aria-hidden="true">
            <CheckIcon size={14} />
          </i>
          Oturumum açık kalsın
        </label>
        <Link to="/sifremi-unuttum" className="link auth-forgot">
          Şifremi unuttum
        </Link>
      </div>
      <Reveal gap={16}>{error}</Reveal>
      <SubmitButton state={state} busyLabel="Giriş yapılıyor…">
        Giriş Yap
      </SubmitButton>
      <SocialLogin />
      <div className="auth-switch">
        Halka’da yeni misin?{' '}
        <Link to="/kayit" replace className="link">
          Hesap oluştur
        </Link>
      </div>
      <div className="small auth-legal">
        <Link to="/kvkk" className="link">
          KVKK Aydınlatma Metni
        </Link>
        {' · '}
        <Link to="/gizlilik" className="link">
          Gizlilik Politikası
        </Link>
        {' · '}
        <Link to="/kosullar" className="link">
          Kullanım Koşulları
        </Link>
      </div>
    </form>
  );
}
