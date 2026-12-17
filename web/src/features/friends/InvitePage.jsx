import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { circleApi } from '../../core/api.js';
import { Alert, BackLink, Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { MEMBER_COLORS } from './FriendsPage.jsx';

// Davetle gelen: kim davet etti, iceride kimler var, katil ya da reddet
export default function InvitePage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    circleApi
      .invite(code)
      .then(setInvite)
      .catch((e) => setError(e.message));
  }, [code]);

  const join = async () => {
    setBusy(true);
    try {
      const { id } = await circleApi.join(invite.code);
      navigate(`/arkadaslar/grup/${id}`, { replace: true });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const others = invite?.members.filter((m) => m !== invite.inviter) ?? [];

  return (
    <Screen>
      <BackLink to="/arkadaslar">Gruplar</BackLink>
      {error && !invite && (
        <div className="card empty">
          <div style={{ fontSize: 'var(--fs-16)', fontWeight: 600 }}>Davet açılamadı</div>
          <div className="sub">{error}</div>
        </div>
      )}
      {invite && (
        <>
          <div className="avatars" style={{ margin: '16px 0 4px' }} aria-hidden="true">
            {invite.members.slice(0, 4).map((m, i) => (
              <span key={m + i} style={{ width: 52, height: 52, fontSize: 'var(--fs-20)', background: MEMBER_COLORS[i] }}>
                {m.charAt(0).toLocaleUpperCase('tr-TR')}
              </span>
            ))}
            <span style={{ width: 52, height: 52, fontSize: 'var(--fs-20)', background: 'var(--glass2)', color: 'var(--text)' }}>+</span>
          </div>
          <h1 className="h1" style={{ fontSize: 'var(--fs-28)' }}>
            {invite.inviter} seni arkadaş grubuna davet etti
          </h1>
          <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
            Gruptakiler: {[invite.inviter, ...others].join(', ')}
          </div>
          <div className="list-card">
            {[
              ['Yaptıkların görünür', 'Arkadaşların bugün yaptığın alışkanlıkların adını ve gününün nasıl gittiğini görür. Hangilerinin görüneceğini Gizlilik bölümünden seçebilirsin.'],
              ['Birbirinizi dürtebilir ve oyun oynayabilirsiniz', 'Satranç, Kart Eşleştirme ve Gizli Kelime.'],
              ['Notların gizli kalır', 'Notların ve canının ne çektiği hiç gösterilmez.'],
            ].map(([t, d]) => (
              <div key={t} className="list-row" style={{ alignItems: 'flex-start', padding: '12px 16px' }}>
                <Sf name="checkmark" size={18} stroke={2.4} style={{ color: 'var(--green)', marginTop: 2 }} />
                <span>
                  <b style={{ display: 'block' }}>{t}</b>
                  <span className="small">{d}</span>
                </span>
              </div>
            ))}
          </div>
          <Alert>{error}</Alert>
          <button className="btn btn-primary" disabled={busy} onClick={join}>
            Gruba Katıl
          </button>
          <Link to="/" className="nav-btn" style={{ alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
            Daveti Reddet
          </Link>
        </>
      )}
    </Screen>
  );
}
