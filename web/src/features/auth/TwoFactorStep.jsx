import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { authApi } from '../../core/api.js';
import { useAction } from '../../core/useAction.js';
import { Alert } from '../../ui/components.jsx';
import './twoFactor.css';

const RESEND_SECONDS = 60; // sunucu da dakikada bir kod gonderir
const CHECK_MS = 900; // donen daire en az bu kadar gorunur; cevap aninda gelirse ekran sicramasin
const BURST_MS = 1300; // yesil onay ve halkalar
const FAIL_MS = 1700; // kirmizi hali; sonra kutular bosalir
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const SHIELD = 'M48 6 82 19v27c0 23-14 37-34 46C28 83 14 69 14 46V19Z';

// Kalkan: kilit (bekliyor), onay (dogru) ya da carpi (yanlis). Renk .tf[data-state]'ten gelir
const Shield = () => (
  <div className="tf-shield" aria-hidden="true">
    <i className="tf-ring" />
    <i className="tf-ring late" />
    {Array.from({ length: 14 }, (_, i) => (
      <b key={i} className="tf-dot" style={{ '--a': `${i * 25.7}deg`, '--r': `${58 + (i % 3) * 16}px` }} />
    ))}
    <svg viewBox="0 0 96 96">
      <path className="tf-body" d={SHIELD} />
      <g className="tf-mark tf-lock">
        <rect x="36" y="44" width="24" height="19" rx="4" fill="#fff" />
        <path d="M41 44v-5a7 7 0 0 1 14 0v5" />
      </g>
      <path className="tf-mark tf-check" d="M34 49l10 10 19-20" />
      <path className="tf-mark tf-cross" d="M37 39l22 22M59 39 37 61" />
    </svg>
  </div>
);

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
  const [state, setState] = useState('idle'); // idle | checking | fail | ok | done
  const [error, setError] = useState('');
  const enter = useRef(null); // dogru koddan sonra uygulamaya gecis
  const input = useRef(null);
  const send = useAction(async () => {
    await authApi.send2faEmail(step.ticket);
    setWait(RESEND_SECONDS);
    setError('');
    setNote(`${step.email} adresine yeni kod gönderdik.`);
  });

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (state === 'ok') {
      const t = setTimeout(() => setState('done'), BURST_MS);
      return () => clearTimeout(t);
    }
    if (state === 'fail') {
      const t = setTimeout(() => {
        setCode('');
        setState('idle');
      }, FAIL_MS);
      return () => clearTimeout(t);
    }
    if (state === 'idle' && error) input.current?.focus();
    return undefined;
  }, [state, error]);

  const ready = code.length === 6;
  const submit = async () => {
    setState('checking');
    setError('');
    const [result] = await Promise.allSettled([verify2fa({ ticket: step.ticket, method, code }), pause(CHECK_MS)]);
    if (result.status === 'fulfilled') {
      enter.current = result.value;
      setState('ok');
    } else {
      setError(result.reason.message);
      setState('fail');
    }
  };

  const toEmail = async () => {
    setMethod('email');
    setCode('');
    setError('');
    await send.run();
  };

  const passed = state === 'ok' || state === 'done';
  const title = state === 'done' ? 'Kimliğin doğrulandı' : error ? 'Kod doğrulanamadı' : signup ? 'E-postanı doğrula' : 'Doğrulama kodu';
  const hint =
    state === 'done'
      ? 'Her şey hazır.'
      : method === 'totp'
        ? 'Doğrulama uygulamandaki 6 haneli kodu yaz.'
        : note || (send.error ? 'Kod gönderilemedi. Biraz sonra yeniden iste.' : `${step.email} adresine 6 haneli bir kod gönderdik. Kod 10 dakika geçerli.`);

  return (
    <form
      className="card tf"
      data-state={state}
      onSubmit={(e) => {
        e.preventDefault();
        if (state === 'done') enter.current();
        else if (ready && state === 'idle') submit();
      }}
    >
      <Shield />
      <div key={title} className="tf-head" aria-live="polite">
        <div className="title">{title}</div>
        <div className="sub">{hint}</div>
      </div>

      {state === 'done' ? (
        <>
          <div className="tf-accepted">
            <i aria-hidden="true">✓</i> Kod kabul edildi
          </div>
          <div className="small">İki adımlı doğrulama ile korunuyor</div>
          <button className="btn btn-primary tf-go" autoFocus>
            Devam Et
          </button>
        </>
      ) : (
        <>
          {/* Alti kutu yalnizca gorunum; ustlerindeki tek gorunmez alan yapistirmayi ve otomatik doldurmayi korur */}
          <div className="tf-code">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} aria-hidden="true" style={{ '--i': i }} className={`${code[i] ? 'full' : ''} ${i === code.length ? 'next' : ''}`}>
                {code[i]}
              </span>
            ))}
            <input
              ref={input}
              aria-label={method === 'totp' ? 'Uygulamadaki kod' : 'E-postadaki kod'}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              readOnly={state !== 'idle'}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </div>

          {state === 'checking' || passed ? (
            <div className="small">Kodun güvenle kontrol ediliyor…</div>
          ) : (
            <Alert>{error || send.error}</Alert>
          )}
          <button className="btn btn-primary tf-go" disabled={!ready && state === 'idle'} aria-label={state === 'idle' ? undefined : 'Kontrol ediliyor'}>
            {state === 'idle' ? 'Doğrula' : state === 'fail' ? '✕' : <i className="tf-spin" />}
          </button>

          {method === 'totp' ? (
            <button type="button" className="link tf-link" disabled={send.busy || state !== 'idle'} onClick={toEmail}>
              Kodu e-postama gönder
            </button>
          ) : (
            <button type="button" className="link tf-link" disabled={send.busy || wait > 0 || state !== 'idle'} onClick={() => send.run()}>
              {wait > 0 ? `Kod gelmedi mi? ${wait} sn sonra yeniden gönder` : 'Kodu yeniden gönder'}
            </button>
          )}
          {signup && (
            <div className="small">
              Kod gelmediyse spam klasörüne bak. Bu adresle daha önce hesap açtıysan <Link to="/giris" className="link">giriş yap</Link> ya da{' '}
              <Link to="/sifremi-unuttum" className="link">şifreni yenile</Link>.
            </div>
          )}
          <button type="button" className="link tf-link" disabled={state !== 'idle'} onClick={onBack}>
            {signup ? 'Bilgileri düzelt' : 'Başka bir hesapla giriş yap'}
          </button>
        </>
      )}
    </form>
  );
}
