import { useEffect, useState } from 'react';
import { profileApi } from '../../core/api.js';
import { Field } from '../../ui/components.jsx';

// E-postaya onay kodu gonderir ve kodu alir (Apple hesabinda silme/ilk sifre, dogrulama uygulamasini kaldirma)
export function EmailCodeField({ purpose, value, onChange, onError }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0); // giristeki gibi: kod gidince 60 sn yeniden gonderilmez
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const send = async () => {
    setBusy(true);
    onError('');
    try {
      await profileApi.sendCode(purpose);
      setSent(true);
      setWait(60);
    } catch (e) {
      onError(e.message);
    }
    setBusy(false);
  };
  return (
    <>
      <div className="sub">{sent ? 'E-postana 6 haneli bir kod gönderdik. Kod 10 dakika geçerli.' : 'Onaylamak için e-postana bir kod göndereceğiz.'}</div>
      {sent && <Field label="E-postadaki kod" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={value} onChange={onChange} />}
      <button type="button" className="btn" disabled={busy || wait > 0} onClick={send}>
        {busy ? 'Gönderiliyor…' : !sent ? 'Kodu gönder' : wait > 0 ? `Kodu yeniden gönder (${wait} sn)` : 'Kodu yeniden gönder'}
      </button>
    </>
  );
}

export const codeReady = (v) => /^\d{6}$/.test(v.replace(/\s+/g, ''));
