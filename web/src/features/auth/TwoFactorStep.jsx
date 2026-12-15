import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { authApi } from '../../core/api.js';
import { useAction } from '../../core/useAction.js';
import { Alert, Field } from '../../ui/components.jsx';

const RESEND_SECONDS = 60; // sunucu da dakikada bir kod gonderir

// Girisin ikinci adimi: dogrulama uygulamasindaki kod ya da e-postaya gelen kod.
// step: sunucunun login cevabindaki { ticket, methods, email }
// signup: kayittan gelindi (baslik ve alt baglantilar ona gore)
export default function TwoFactorStep({ step, onBack, signup = false }) {
  const { verify2fa } = useAuth();
  // Uygulamasi bagli olana once uygulama sorulur; e-posta yolu her zaman acik
  const [method, setMethod] = useState(step.methods.includes('totp') ? 'totp' : 'email');
  const [code, setCode] = useState('');
  // E-posta yolunda kod giriste zaten gonderildi: yeniden gonderme bir dakika sonra
  const [wait, setWait] = useState(method === 'email' ? RESEND_SECONDS : 0);
  const [note, setNote] = useState('');
  const submit = useAction(() => verify2fa({ ticket: step.ticket, method, code }));
  const send = useAction(async () => {
    await authApi.send2faEmail(step.ticket);
    setWait(RESEND_SECONDS);
    setNote(`${step.email} adresine yeni kod gönderdik.`);
  });

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const toEmail = async () => {
    setMethod('email');
    setCode('');
    await send.run();
  };
  const ready = /^\d{6}$/.test(code.replace(/\s+/g, ''));

  return (
    <form
      className="card"
      style={{ alignSelf: 'stretch', marginTop: 14, padding: '22px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) submit.run();
      }}
    >
      <div>
        <div className="title">{signup ? 'E-postanı doğrula' : 'Giriş kodu'}</div>
        <div className="sub" style={{ fontSize: 16, marginTop: 2 }}>
          {method === 'totp' ? 'Doğrulama uygulamandaki 6 haneli kodu yaz.' : note || (send.error ? 'Kod gönderilemedi. Biraz sonra yeniden iste.' : `${step.email} adresine 6 haneli bir kod gönderdik. Kod 10 dakika geçerli.`)}
        </div>
      </div>

      <Field
        label={method === 'totp' ? 'Uygulamadaki kod' : 'E-postadaki kod'}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />

      <Alert>{submit.error || send.error}</Alert>
      <button className="btn btn-primary" disabled={!ready || submit.busy}>
        {submit.busy ? 'Kontrol ediliyor…' : 'Devam Et'}
      </button>

      {method === 'totp' ? (
        <button type="button" className="btn btn-soft" disabled={send.busy} onClick={toEmail}>
          Kodu e-postama gönder
        </button>
      ) : (
        <button type="button" className="btn btn-soft" disabled={send.busy || wait > 0} onClick={() => send.run()}>
          {wait > 0 ? `Kodu yeniden gönder (${wait} sn)` : 'Kodu yeniden gönder'}
        </button>
      )}
      {signup && (
        <div className="small">
          Kod gelmediyse spam klasörüne bak. Bu adresle daha önce hesap açtıysan <Link to="/giris" className="link">giriş yap</Link> ya da{' '}
          <Link to="/sifremi-unuttum" className="link">şifreni yenile</Link>.
        </div>
      )}
      <button type="button" className="link" style={{ minHeight: 44 }} onClick={onBack}>
        {signup ? 'Bilgileri düzelt' : 'Başka bir hesapla giriş yap'}
      </button>
    </form>
  );
}
