import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../../core/api.js';
import { Alert, BackLink, PasswordField, PasswordRule, Reveal, Screen, passwordReady } from '../../ui/components.jsx';
import { CheckIcon } from '../../ui/icons.jsx';
import SubmitButton from './SubmitButton.jsx';
import { useSubmit } from './useSubmit.js';

// E-postadaki baglanti buraya gelir: /sifre-yenile?token=...
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const { run, state, error } = useSubmit(
    () => authApi.resetPassword({ token, password }),
    () => setDone(true),
  );

  return (
    <Screen>
      <BackLink />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 className="h1">Yeni şifre belirle</h1>
        <div className="sub">Hesabın için yeni bir şifre seç.</div>
      </div>

      {!token && <Alert>Bağlantı geçersiz. Lütfen e-postadaki bağlantıyı yeniden aç.</Alert>}

      {token && !done && (
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <PasswordField label="Yeni şifre" autoComplete="new-password" placeholder="En az 8 karakter" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <PasswordField label="Yeni şifre (tekrar)" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          <PasswordRule password={password} confirm={confirm} />
          <Reveal gap={16}>{error}</Reveal>
          <SubmitButton state={state} busyLabel="Kaydediliyor…" disabled={!passwordReady(password, confirm)}>
            Şifreyi Güncelle
          </SubmitButton>
        </form>
      )}

      {done && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, animation: 'tin .3s ease both' }}>
          <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'center' }} role="status">
            <span className="badge" style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--green)' }}>
              <CheckIcon size={19} />
            </span>
            <div style={{ fontSize: 'var(--fs-16)', fontWeight: 600 }}>Şifren güncellendi</div>
          </div>
          <Link to="/giris" className="btn btn-primary">
            Giriş Yap
          </Link>
        </div>
      )}
    </Screen>
  );
}
