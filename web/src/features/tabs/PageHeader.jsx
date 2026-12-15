import { Link } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { LogoMark } from '../../ui/components.jsx';

// Sekme ekranlarinin ortak basligi: ust yazi + logo ve buyuk baslik (Bugun'deki gibi) + (istege bagli dugmeler) + profil
export default function PageHeader({ eyebrow, title, actions, profile = true }) {
  const { user } = useAuth();
  return (
    <div className="page-head">
      <div>
        {eyebrow && <div className="sub">{eyebrow}</div>}
        <h1 className="h1 page-title">
          <span className="logo-tile">
            <LogoMark label="" />
          </span>
          {title}
        </h1>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {actions}
        {profile && (
          <Link to="/profil" className="avatar" aria-label="Profil">
            {user.avatar ? <img src={user.avatar} alt="" /> : user.name.charAt(0).toLocaleUpperCase('tr-TR')}
          </Link>
        )}
      </div>
    </div>
  );
}
