import { useState } from 'react';
import { packageApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { Sheet } from '../../ui/components.jsx';

// Lisans koduyla paket acma penceresi. Hata pencerede gorunur, pencere kapanmaz.
export default function RedeemSheet({ onDone, onClose }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = code.replace(/[^A-Za-z0-9]/g, '').length >= 8 && !busy; // kod 8 karakter (XXXX-XXXX)

  const save = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    try {
      const r = await packageApi.redeem(code);
      play('done');
      onDone(r);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Sheet title="Lisans Kodu" action="Vazgeç" onClose={onClose}>
      <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={save}>
        <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
          Kurumundan ya da satın alımdan sonra sana verilen kodu yaz. Kod hesabına bağlanır ve paket hemen açılır.
        </div>
        <input
          className="input-plain"
          aria-label="Lisans kodu"
          placeholder="XXXX-XXXX"
          maxLength={16}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        {error && (
          <div className="small" role="alert" style={{ color: 'var(--red-text)' }}>
            {error}
          </div>
        )}
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          {busy ? 'Açılıyor…' : 'Paketi Aç'}
        </button>
      </form>
    </Sheet>
  );
}
