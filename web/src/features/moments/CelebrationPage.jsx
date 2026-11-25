import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Screen } from '../../ui/components.jsx';

const MOMENTS = {
  day: { title: 'Gün tamam', text: 'Bugünkü halkan doldu. Gerisini yarına bırak.', button: 'Harika' },
  7: { title: 'Bir hafta', text: 'Yedi gündür kendine verdiğin sözü tutuyorsun.', button: 'Devam' },
  30: { title: 'Bir ay', text: 'Otuz gün. Artık bu bir deneme değil, senin bir parçan.', button: 'Devam' },
  100: { title: 'Yüz gün', text: 'Yüz gün boyunca küçük adımlar. Halkan yeni bir renge kavuştu.', button: 'Devam' },
};

// Gunu kapatinca gelen an. Seri 7 / 30 / 100 gune ulastiysa o kutlanir. Konfeti yok.
export default function CelebrationPage() {
  const [params] = useSearchParams();
  const streak = params.get('seri');
  const key = MOMENTS[streak] ? streak : 'day';
  const m = MOMENTS[key];

  useEffect(() => {
    navigator.vibrate?.(30); // tek, yumusak titresim
  }, []);

  return (
    <Screen className="center-stack">
      <div className="moment">
        <div className="moment-ring">
          <svg width="150" height="150" viewBox="0 0 150 150" aria-hidden="true">
            <defs>
              <linearGradient id="kg" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#b46ef0" />
                <stop offset=".45" stopColor="#ff5f8f" />
                <stop offset="1" stopColor="#8b7cf6" />
              </linearGradient>
            </defs>
            <circle cx="75" cy="75" r="62" fill="none" stroke="url(#kg)" strokeWidth="14" />
            {key === 'day' ? (
              <path className="moment-tick" d="M52 77l15 15 32-34" fill="none" stroke="var(--text)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <text x="75" y="90" textAnchor="middle" fontSize="44" fontWeight="700" fill="var(--text)">
                {key}
              </text>
            )}
          </svg>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700 }}>{m.title}</div>
        <div className="sub" style={{ fontSize: 17, textAlign: 'center', maxWidth: 300 }}>
          {m.text}
        </div>
        <Link to="/" className="btn btn-primary" style={{ marginTop: 16, height: 56, borderRadius: 28 }}>
          {m.button}
        </Link>
      </div>
      <div className="small" style={{ textAlign: 'center', marginTop: 'auto' }}>
        Halka %100 olunca bir kez yumuşakça parlar, telefon tek kez titrer. Konfeti yok.
      </div>
    </Screen>
  );
}
