import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { tokenStore } from '../../core/api.js';
import { useAuth } from '../../core/AuthContext.jsx';
import { Field, PasswordField, PasswordRule, Reveal, passwordReady } from '../../ui/components.jsx';
import { EnvelopeIcon, PersonIcon } from '../../ui/icons.jsx';
import SocialLogin from './SocialLogin.jsx';
import SubmitButton from './SubmitButton.jsx';
import { useSubmit } from './useSubmit.js';

const EMPTY = { name: '', email: '', password: '', confirm: '' };
// Yasal metne gidip donen kullanicinin yazdiklari kaybolmasin (UI-08). Yalnizca bellekte durur:
// sayfa yenilenince ya da kayit kod adimina gecince silinir, sifre hicbir depoya yazilmaz.
let draft = null;
export const clearRegisterDraft = () => {
  draft = null;
};

// onStep: kayit sonrasi e-posta kodu adiminin bilgisi
export default function RegisterForm({ onStep }) {
  const { register } = useAuth();
  const [form, setForm] = useState(() => draft ?? EMPTY);
  const latest = useRef(form);
  latest.current = form;
  useEffect(() => () => void (draft = latest.current), []);
  const { run, state, error } = useSubmit(
    () => register({ name: form.name, email: form.email, password: form.password }),
    (next) => {
      if (!next) return;
      // Kod adiminda "Bilgileri duzelt" formu dolu bulsun (UI-08); kayit dogrulaninca taslak silinir.
      // Yazilan e-posta kod ekraninda acik gosterilir: yazim hatasi gorulsun (UI-12, UX-204)
      onStep({ ...next, typedEmail: form.email });
    },
  );
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const filled = form.name.trim() && form.email.includes('@') && passwordReady(form.password, form.confirm);

  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        tokenStore.setKeep(true);
        run();
      }}
    >
      <Field label="Adın" icon={<PersonIcon />} autoComplete="given-name" placeholder="Adın" value={form.name} onChange={set('name')} required />
      <Field label="E-posta" icon={<EnvelopeIcon />} type="email" autoComplete="email" placeholder="E-posta adresi" value={form.email} onChange={set('email')} required />
      <PasswordField autoComplete="new-password" placeholder="Şifre" value={form.password} onChange={set('password')} required />
      <PasswordField label="Şifre (tekrar)" autoComplete="new-password" placeholder="Şifre (tekrar)" value={form.confirm} onChange={set('confirm')} required />
      <PasswordRule password={form.password} confirm={form.confirm} />

      <Reveal gap={16}>{error}</Reveal>
      <SubmitButton state={state} busyLabel="Oluşturuluyor…" disabled={!filled}>
        Hesap Oluştur
      </SubmitButton>
      <SocialLogin />
      <div className="auth-switch">
        Hesabın var mı?{' '}
        <Link to="/giris" replace className="link">
          Giriş yap
        </Link>
      </div>
      <div className="small auth-legal">
        Hesap oluşturarak{' '}
        <Link to="/kosullar" state={{ from: '/kayit' }} className="link">
          Kullanım Koşulları
        </Link>
        ’nı kabul edersin. Kişisel verilerinin nasıl işlendiği{' '}
        <Link to="/kvkk" state={{ from: '/kayit' }} className="link">
          KVKK Aydınlatma Metni
        </Link>{' '}
        ve{' '}
        <Link to="/gizlilik" state={{ from: '/kayit' }} className="link">
          Gizlilik Politikası
        </Link>
        ’nda. 18 yaşından küçüksen velinin onayıyla kullan.
      </div>
    </form>
  );
}
