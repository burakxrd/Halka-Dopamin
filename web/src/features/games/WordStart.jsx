import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { gameApi } from '../../core/api.js';
import { Sheet } from '../../ui/components.jsx';

export const WORD_LENGTHS = [4, 5, 6, 7];

// Arkadas satirinin sagi: oyunlari kapatana oyun acilamaz
export const PlayLabel = ({ on }) =>
  on ? <span style={{ color: 'var(--acc)', fontWeight: 600 }}>Oyna</span> : <span className="small">Oyunları kapalı</span>;

// Gizli Kelime'yi baslatir: once harf sayisi secilir, sonra tek basina ya da bir arkadasla.
// from: oyundan donulecek sayfa (Arkadaslar)
export default function WordStartSheet({ friends = [], from, circleId, onClose }) {
  const navigate = useNavigate();
  const [length, setLength] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const start = async (friend) => {
    setBusy(true);
    setError('');
    try {
      const { id } = await gameApi.create('word', friend, friend ? { length, circleId } : { length, solo: true });
      navigate(`/oyun/${id}`, { state: { from } });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Sheet title="Gizli Kelime" action="Vazgeç" onClose={onClose}>
      <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
        Kelime kaç harfli olsun?
      </div>
      <div className="segmented" role="group" aria-label="Harf sayısı">
        {WORD_LENGTHS.map((n) => (
          <button key={n} type="button" aria-pressed={length === n} onClick={() => setLength(n)}>
            {n} harf
          </button>
        ))}
      </div>
      <button className="btn btn-primary" disabled={busy} onClick={() => start(null)}>
        Tek Başına Oyna
      </button>
      <div className="small" style={{ textAlign: 'center', marginTop: -8 }}>
        Tek başına 6 tahmin hakkın var.
      </div>
      {friends.length > 0 && (
        <>
          <div className="small">Ya da bir arkadaşınla sırayla tahmin edin:</div>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            {friends.map((m) => (
              <button key={m.id} className="list-row" disabled={busy || !m.gamesOn} onClick={() => start(m.id)}>
                <span style={{ flex: 1 }}>{m.name}</span>
                <PlayLabel on={m.gamesOn} />
              </button>
            ))}
          </div>
        </>
      )}
      {error && (
        <div className="small" role="alert" style={{ color: 'var(--red-text)' }}>
          {error}
        </div>
      )}
    </Sheet>
  );
}
