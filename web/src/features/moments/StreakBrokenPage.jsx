import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { dayApi } from '../../core/api.js';
import { Screen, useToast } from '../../ui/components.jsx';

const REASONS = [
  { id: 'tired', label: 'Yorgundum' },
  { id: 'forgot', label: 'Unuttum' },
  { id: 'plans', label: 'Planım değişti' },
  { id: 'private', label: 'Söylemek istemiyorum' },
];

// Dun halka bos kaldiginda: suclamayan bir "kaldigin yerden devam" ani
export default function StreakBrokenPage() {
  const navigate = useNavigate();
  const [s, setS] = useState(null);
  const [repaired, setRepaired] = useState(null);
  const [reason, setReason] = useState(null);
  const [toast, toastView] = useToast({ low: true });

  useEffect(() => {
    dayApi
      .streak()
      .then((x) => {
        setS(x);
        setReason(x.missReason);
      })
      .catch(() => navigate('/', { replace: true }));
  }, [navigate]);

  const repair = async () => {
    try {
      const { streak } = await dayApi.repair();
      setRepaired(streak);
      toast(`Dün işaretlendi · serin ${streak} gün`);
    } catch (e) {
      toast(e.message);
    }
  };

  const pick = (id) => {
    setReason(id);
    dayApi.setReason(id).catch(() => {});
  };

  if (!s) return <Screen />;
  const prev = s.previous;

  return (
    <Screen className="craving">
      <Link to="/" className="nav-btn" style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center' }}>
        Kapat
      </Link>
      <div className="broken-ring" aria-hidden="true" />
      <h1 style={{ fontSize: 30, fontWeight: 700 }}>Dün halka boş kaldı.</h1>
      <div className="sub" style={{ fontSize: 17, lineHeight: 1.45 }}>
        Olur. {prev ? `${prev} günlük seri bitti ama o ${prev} gün hâlâ senin.` : 'Seri bitti ama emeğin hâlâ senin.'} Bugün tek bir mini adım, yeni bir başlangıç.
      </div>
      <Link to="/" className="btn btn-primary" style={{ height: 56, borderRadius: 28, marginTop: 6 }}>
        Mini Halle Başla
      </Link>
      {(s.canRepair || repaired) && (
        <>
          <button
            className="btn"
            style={{ background: 'var(--card)', color: repaired ? 'var(--green)' : 'var(--acc)' }}
            disabled={Boolean(repaired)}
            onClick={repair}
          >
            {repaired ? `Serin Kurtarıldı · ${repaired} Gün` : 'Dün Aslında Yaptım'}
          </button>
          <div className="small" style={{ textAlign: 'center' }}>
            Dün aslında yaptıysan ama işaretlemeyi unuttuysan. Ayda bir kez.
          </div>
        </>
      )}

      <div className="section-label" style={{ marginTop: 10 }}>
        İSTERSEN: NE OLDU?
      </div>
      <div className="chips">
        {REASONS.map((r) => (
          <button key={r.id} className="chip" aria-pressed={reason === r.id} onClick={() => pick(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      <div className="small">Yalnızca sen görürsün. Örüntüleri Gelişim’de gösteririz; kimseyle paylaşılmaz.</div>
      {toastView}
    </Screen>
  );
}
