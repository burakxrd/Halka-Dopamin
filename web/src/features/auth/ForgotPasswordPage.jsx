import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../../core/api.js';
import { useAction } from '../../core/useAction.js';
import { Alert, BackLink, Field, Screen } from '../../ui/components.jsx';
import { EnvelopeIcon } from '../../ui/icons.jsx';

const RESEND_SECONDS = 45;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [sentTo, setSentTo] = useState(''); // baglantinin gercekten gittigi adres
  const [left, setLeft] = useState(0);

  const { run, busy, error } = useAction(async () => {
    await authApi.forgotPassword({ email });
    setSentTo(email);
    setSent(true);
    setLeft(RESEND_SECONDS);
  });

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  return (
    <Screen>
      <BackLink />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 className="h1">Şifreni sıfırla</h1>
        <div className="sub">Hesabına bağlı e-postayı yaz, sıfırlama bağlantısı gönderelim.</div>
      </div>

      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (left === 0) run();
        }}
      >
        <Field label="E-posta" type="email" autoComplete="email" placeholder="ornek@eposta.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Alert>{error}</Alert>
        {!sent && (
          <button className="btn btn-primary" style={{ marginTop: 8 }} disabled={busy}>
            {busy ? 'Gönderiliyor…' : 'Bağlantı Gönder'}
          </button>
        )}
      </form>

      {sent && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, animation: 'tin .3s ease both' }}>
          <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }} role="status">
            <span className="badge" style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--green)' }}>
              <EnvelopeIcon stroke={2.1} />
            </span>
            <div>
              <div style={{ fontSize: 'var(--fs-16)', fontWeight: 600 }}>Bağlantı gönderildi</div>
              <div className="sub" style={{ marginTop: 2 }}>
                {sentTo} adresine bak. Gelmediyse spam klasörünü kontrol et.
              </div>
            </div>
          </div>
          <button className="btn btn-plain" disabled={left > 0 || busy} onClick={() => run()}>
            {left > 0 ? `Tekrar Gönder · ${left} sn` : 'Tekrar Gönder'}
          </button>
          <Link to="/giris" className="link" style={{ alignSelf: 'center', fontSize: 'var(--fs-16)', minHeight: 44, display: 'flex', alignItems: 'center' }}>
            Girişe Dön
          </Link>
        </div>
      )}
    </Screen>
  );
}
