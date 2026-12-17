import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../../core/api.js';
import { BackLink, Field, Reveal, Screen } from '../../ui/components.jsx';
import { EnvelopeIcon } from '../../ui/icons.jsx';
import SubmitButton from './SubmitButton.jsx';
import { emailProblem } from './emailProblem.js';
import { useSubmit } from './useSubmit.js';

const RESEND_SECONDS = 45;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [sentTo, setSentTo] = useState(''); // baglantinin gercekten gittigi adres
  const [left, setLeft] = useState(0);

  const [problem, setProblem] = useState('');
  const { run, state, error } = useSubmit(
    async () => {
      await authApi.forgotPassword({ email });
      return email;
    },
    (to) => {
      setSentTo(to);
      setSent(true);
      setLeft(RESEND_SECONDS);
    },
  );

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
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.email;
          const text = emailProblem(input);
          setProblem(text);
          if (text) input.focus();
          else if (left === 0) run();
        }}
      >
        <Field
          label="E-posta"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="ornek@eposta.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setProblem('');
          }}
          error={problem}
          required
        />
        <Reveal gap={16}>{error}</Reveal>
        {!sent && (
          <SubmitButton state={state} busyLabel="Gönderiliyor…">
            Bağlantı Gönder
          </SubmitButton>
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
          <button className="btn btn-plain" disabled={left > 0 || state !== 'idle'} onClick={() => run()}>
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
