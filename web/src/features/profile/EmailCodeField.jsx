import { useState } from 'react';
import { profileApi } from '../../core/api.js';
import { Field } from '../../ui/components.jsx';

// E-postaya onay kodu gonderir ve kodu alir (Apple hesabinda silme/ilk sifre, dogrulama uygulamasini kaldirma)
export function EmailCodeField({ purpose, value, onChange, onError }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    onError('');
    try {
      await profileApi.sendCode(purpose);
      setSent(true);
    } catch (e) {
      onError(e.message);
    }
    setBusy(false);
  };
  return (
    <>
      <div className="sub">{sent ? 'E-postana 6 haneli bir kod gönderdik. Kod 10 dakika geçerli.' : 'Onaylamak için e-postana bir kod göndereceğiz.'}</div>
      {sent && <Field label="E-postadaki kod" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={value} onChange={onChange} />}
      <button type="button" className="btn" disabled={busy} onClick={send}>
        {busy ? 'Gönderiliyor…' : sent ? 'Kodu yeniden gönder' : 'Kodu gönder'}
      </button>
    </>
  );
}

export const codeReady = (v) => /^\d{6}$/.test(v.replace(/\s+/g, ''));
