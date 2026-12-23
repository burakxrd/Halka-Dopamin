import { useState } from 'react';
import { profileApi } from '../../core/api.js';
import { syncPush } from '../../core/push.js';
import { Alert, Field, PasswordField, Sheet } from '../../ui/components.jsx';
import { EmailCodeField, codeReady } from './EmailCodeField.jsx';

const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

// E-posta degisikligi iki adim: 1) yeni adres + kimlik (sifre ya da Apple hesabinda eski adrese gelen kod),
// 2) yeni adrese gelen kod. Sunucu ikisini de kontrol eder; adres kod girilince degisir.
export default function EmailSheet({ currentEmail, hasPassword, onClose, onSaved }) {
  const [step, setStep] = useState('address'); // address | code
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [proof, setProof] = useState(''); // Apple hesabi: eski adrese gelen kod
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const next = email.trim().toLowerCase();
  const same = next === currentEmail;
  const addressReady = looksLikeEmail(email) && !same && (hasPassword ? password.length > 0 : codeReady(proof));

  const start = async (e) => {
    e.preventDefault();
    if (!addressReady || busy) return;
    setBusy(true);
    setError('');
    try {
      await profileApi.startEmailChange(hasPassword ? { email: next, password } : { email: next, code: proof });
      setStep('code');
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const confirm = async (e) => {
    e.preventDefault();
    if (!codeReady(code) || busy) return;
    setBusy(true);
    setError('');
    try {
      const { user } = await profileApi.confirmEmailChange(code);
      // Sunucu butun bildirim aboneliklerini sildi; bu cihaz yeniden baglanir. Olmazsa sonraki acilista baglanir.
      syncPush().catch(() => {});
      onSaved(user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  // Yeni kod icin bastan: kimlik yeniden istenir (eski kod ve Apple kodu kullanildi)
  const back = () => {
    setStep('address');
    setPassword('');
    setProof('');
    setCode('');
    setError('');
  };

  return (
    <Sheet title="E-posta" action="Vazgeç" onClose={onClose}>
      {step === 'address' ? (
        <form onSubmit={start} style={{ display: 'contents' }}>
          <div className="sub">Şu anki adresin: {currentEmail}. Yeni adresine bir kod göndereceğiz; kodu girince adresin değişir.</div>
          <Field label="Yeni e-posta" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
          {same && <div className="small">Bu zaten e-posta adresin.</div>}
          {hasPassword ? (
            <PasswordField label="Onaylamak için şifren" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          ) : (
            <EmailCodeField purpose="email-change" value={proof} onChange={(e) => setProof(e.target.value)} onError={setError} />
          )}
          <Alert>{error}</Alert>
          <button type="submit" className="btn btn-primary" disabled={!addressReady || busy}>
            {busy ? 'Gönderiliyor…' : 'Yeni adrese kod gönder'}
          </button>
        </form>
      ) : (
        <form onSubmit={confirm} style={{ display: 'contents' }}>
          <div className="sub">
            {next} adresine 6 haneli bir kod gönderdik. Kod 10 dakika geçerli. Kod gelmezse adresi kontrol et; bu adres başka bir Halka hesabına bağlıysa kod gönderilmez.
          </div>
          <Field label="Yeni adrese gelen kod" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} />
          <div className="small">Onaylayınca diğer cihazlarda oturumun kapanır; oralarda yeni adresinle tekrar giriş yaparsın.</div>
          <Alert>{error}</Alert>
          <button type="submit" className="btn btn-primary" disabled={!codeReady(code) || busy}>
            {busy ? 'Kaydediliyor…' : 'Adresi değiştir'}
          </button>
          <button type="button" className="text-btn" style={{ minHeight: 44, color: 'var(--sub)' }} disabled={busy} onClick={back}>
            Kod gelmedi ya da adres yanlış
          </button>
        </form>
      )}
    </Sheet>
  );
}
