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
  const [reason, setReason] = useState(null);
  const [toast, toastView] = useToast();

  useEffect(() => {
    dayApi
      .streak()
      .then((x) => {
        setS(x);
        setReason(x.missReason);
      })
      .catch(() => navigate('/', { replace: true }));
  }, [navigate]);

  const pick = (id) => {
    const prev = reason;
    setReason(id);
    dayApi.setReason(id).catch((e) => {
      setReason(prev);
      toast.error(e.message);
    });
  };

  const [skipping, setSkipping] = useState(false);
  const skip = async () => {
    setSkipping(true);
    try {
      await dayApi.setOff(s.yesterday, s.yesterday, true);
      navigate('/', { replace: true });
    } catch (e) {
      setSkipping(false);
      toast.error(e.message);
    }
  };

  if (!s) return <Screen />;
  const prev = s.previous;

  return (
    <Screen className="craving">
      <Link to="/" replace className="nav-btn" style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center' }}>
        Kapat
      </Link>
      <div className="broken-ring" aria-hidden="true" />
      <h1 style={{ fontSize: 'var(--fs-28)', fontWeight: 800 }}>Dün hiçbir alışkanlığını işaretlemedin.</h1>
      <div className="sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.45 }}>
        Sorun değil. {prev ? `${prev} günlük serin bitti.` : 'Serin bitti.'} Bugün bir alışkanlığını yaparsan yeni bir seri başlar.
      </div>
      <Link to="/" replace className="btn btn-primary" style={{ height: 56, borderRadius: 28, marginTop: 8 }}>
        Bugünden Başla
      </Link>
      <Link to={`/?gun=${s.yesterday}`} replace className="btn btn-glass" style={{ color: 'var(--acc)' }}>
        Dünü Aç ve İşaretle
      </Link>
      <button className="btn btn-glass" disabled={skipping} onClick={skip}>
        {skipping ? 'Kaydediliyor…' : 'Dünü atla'}
      </button>
      <div className="small" style={{ textAlign: 'center' }}>
        Dün yaptıysan ama işaretlemeyi unuttuysan dünü aç. Hastaysan ya da günün uygun değilse atla. İkisinde de serin kaldığı yerden sürer.
      </div>

      <div className="section-label" style={{ marginTop: 8 }}>
        NEDEN YAPAMADIN? (İSTEĞE BAĞLI)
      </div>
      <div className="chips">
        {REASONS.map((r) => (
          <button key={r.id} className="chip" aria-pressed={reason === r.id} onClick={() => pick(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      <div className="small">Cevabını yalnızca sen görürsün.</div>
      {toastView}
    </Screen>
  );
}
