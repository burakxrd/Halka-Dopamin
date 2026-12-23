import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { profileApi } from '../../core/api.js';
import { Alert, Field, PasswordField, Sheet } from '../../ui/components.jsx';
import { EmailCodeField, codeReady } from './EmailCodeField.jsx';

// Telefonda kimse kendi ekranindaki QR'i okuyamaz: telefonda (uygulama ya da dokunmatik ekran) "uygulamada ac"
// baglantisi ve kopyalanan anahtar, bilgisayarda ek olarak QR. QR kutuphanesi yalnizca gerekince yuklenir.
const showQr = () => !Capacitor.isNativePlatform() && !window.matchMedia?.('(pointer: coarse)').matches;

function QrCode({ uri }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    import('qrcode-generator').then(({ default: qrcode }) => {
      const qr = qrcode(0, 'M');
      qr.addData(uri);
      qr.make();
      if (live) setSrc(qr.createDataURL(5, 2));
    });
    return () => {
      live = false;
    };
  }, [uri]);
  return src ? <img src={src} alt="Doğrulama uygulaması için QR kodu" width={180} height={180} style={{ alignSelf: 'center', borderRadius: 12, background: '#fff' }} /> : null;
}

// Anahtar 4'erli gruplar halinde gosterilir: elle yazmasi kolay olsun
const groups = (secret) => secret.match(/.{1,4}/g).join(' ');

function Setup({ hasPassword, onDone }) {
  const [setup, setSetup] = useState(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  // Anahtar ancak sifre dogrulaninca gelir: acik kalmis bir oturumla baskasi kendi uygulamasini baglayamasin
  const start = async (e) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError('');
    try {
      setSetup(await profileApi.startTotp(password));
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(setup.secret);
      setCopied(true);
    } catch {
      setError('Kopyalanamadı; anahtarı elle yaz.');
    }
  };
  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await profileApi.confirmTotp(code);
      onDone(true);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  if (!hasPassword) return <div className="sub">Doğrulama uygulaması bağlamak için önce Profil’den bir şifre belirle.</div>;
  if (!setup)
    return (
      <form onSubmit={start} style={{ display: 'contents' }}>
        <div className="sub">Hesabını senden başkası değiştiremesin diye önce şifreni soruyoruz.</div>
        <PasswordField label="Onaylamak için şifren" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Alert>{error}</Alert>
        <button type="submit" className="btn btn-primary" disabled={!password || busy}>
          {busy ? 'Kontrol ediliyor…' : 'Devam et'}
        </button>
      </form>
    );
  return (
    <>
      <div className="sub">1. Google Authenticator, 2FAS ya da benzeri bir doğrulama uygulamasına Halka'yı ekle.</div>
      <a className="btn btn-primary" href={setup.uri}>
        Doğrulama uygulamasında aç
      </a>
      {showQr() && <QrCode uri={setup.uri} />}
      <div className="small">Düğme uygulamayı açmazsa bu anahtarı uygulamaya elle ekle (dokununca kopyalanır):</div>
      <button type="button" className="btn btn-soft" onClick={copy} style={{ fontFamily: 'ui-monospace, monospace', letterSpacing: 1 }}>
        {copied ? 'Kopyalandı' : groups(setup.secret)}
      </button>
      <div className="sub">2. Uygulamanın gösterdiği 6 haneli kodu yaz.</div>
      <Field label="Uygulamadaki kod" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} />
      <Alert>{error}</Alert>
      <button className="btn btn-primary" disabled={!codeReady(code) || busy} onClick={confirm}>
        {busy ? 'Kontrol ediliyor…' : 'Bağla'}
      </button>
    </>
  );
}

function Remove({ onDone }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await profileApi.removeTotp(code);
      onDone(false);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <>
      <div className="sub">Kaldırırsan girişte yalnızca e-postana gelen kod sorulur.</div>
      <EmailCodeField purpose="totp-off" value={code} onChange={(e) => setCode(e.target.value)} onError={setError} />
      <Alert>{error}</Alert>
      <button className="btn btn-danger" disabled={!codeReady(code) || busy} onClick={remove}>
        {busy ? 'Kaldırılıyor…' : 'Doğrulama uygulamasını kaldır'}
      </button>
    </>
  );
}

// Iki adimli giris: e-posta kodu her zaman acik; dogrulama uygulamasi isteyene ek yol
// totp: true (bagli), false (yok), null (bilinmiyor: yukleniyor ya da alinamadi)
export default function TwoFactorSheet({ totp, hasPassword, error, onRetry, onClose, onChanged }) {
  const [mode, setMode] = useState(null); // null | 'setup' | 'remove'
  const done = (on) => {
    onChanged(on);
    setMode(null);
  };
  return (
    <Sheet title="İki adımlı giriş" action={mode ? 'Geri' : 'Kapat'} onAction={mode ? () => setMode(null) : undefined} onClose={onClose}>
      {mode === 'setup' && <Setup hasPassword={hasPassword} onDone={done} />}
      {mode === 'remove' && <Remove onDone={done} />}
      {!mode && (
        <>
          <div className="sub">
            Şifrenle her girişte e-postana bir kod gönderilir; şifren çalınsa bile hesabına girilemez.
            {totp ? ' Doğrulama uygulaman da bağlı: girişte önce onun kodu sorulur, e-posta yolu her zaman açık.' : ''}
          </div>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            <div className="list-row">
              <span style={{ flex: 1 }}>E-posta kodu</span>
              <span className="sub">Açık</span>
            </div>
            <div className="list-row">
              <span style={{ flex: 1 }}>Doğrulama uygulaması</span>
              <span className="sub">{totp == null ? (error ? 'Bilinmiyor' : 'Yükleniyor…') : totp ? 'Bağlı' : 'Yok'}</span>
            </div>
          </div>
          {totp == null ? (
            // Durum bilinmeden kurma dugmesi gosterilmez: bagli uygulamanin yerine yenisi kurulmasin
            error && (
              <>
                <Alert>{`Doğrulama uygulamasının durumu alınamadı: ${error}`}</Alert>
                <button className="btn btn-soft" onClick={onRetry}>
                  Tekrar dene
                </button>
              </>
            )
          ) : totp ? (
            <button className="btn btn-soft" onClick={() => setMode('remove')}>
              Doğrulama uygulamasını kaldır
            </button>
          ) : (
            <button className="btn btn-primary" onClick={() => setMode('setup')}>
              Doğrulama uygulaması bağla
            </button>
          )}
          <div className="small">Doğrulama uygulaması isteğe bağlı: e-posta beklemeden, internet olmadan da kod verir.</div>
        </>
      )}
    </Sheet>
  );
}
