import { useEffect, useState } from 'react';
import { safetyApi } from '../../core/api.js';
import { Alert, Sheet, Skeleton } from '../../ui/components.jsx';

// Profil > Engellenenler. Liste sunucuda en fazla 100 kisidir.
export default function BlockedSheet({ onClose }) {
  const [people, setPeople] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null); // engeli kaldirilan kisi

  useEffect(() => {
    safetyApi
      .blocks()
      .then((d) => setPeople(d.people))
      .catch((e) => setError(e.message));
  }, []);

  const unblock = async (id) => {
    setBusy(id);
    setError('');
    try {
      await safetyApi.unblock(id);
      setPeople((list) => list.filter((p) => p.id !== id));
    } catch (e) {
      setError(e.message);
    }
    setBusy(null);
  };

  return (
    <Sheet title="Engellenenler" action="Bitti" onClose={onClose}>
      <Alert>{error}</Alert>
      {!people && !error && <Skeleton height={44} />}
      {people?.length === 0 && <div className="sub">Kimseyi engellemedin. Bir kişiyi engellemek için grupta adının yanındaki üç noktaya dokun.</div>}
      {people?.length > 0 && (
        <div className="list-card" style={{ background: 'var(--field)' }}>
          {people.map((p) => (
            <div key={p.id} className="list-row">
              <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{p.name}</span>
              <button className="nav-btn" style={{ fontSize: 'var(--fs-16)' }} disabled={busy !== null} aria-label={`${p.name} engelini kaldır`} onClick={() => unblock(p.id)}>
                {busy === p.id ? 'Kaldırılıyor…' : 'Engeli kaldır'}
              </button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
