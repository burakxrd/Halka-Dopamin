import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { BackLink, Screen } from '../../ui/components.jsx';
import { AYDINLATMA, GIZLILIK, LEGAL_UPDATED } from './legalTexts.js';

const DOCS = { kvkk: AYDINLATMA, gizlilik: GIZLILIK };

// Girissiz de acilir: kayit ve giris ekranlarindan, magaza sayfalarindan baglanir
export default function LegalPage({ doc }) {
  const { user } = useAuth();
  // Kayit formundan gelen geri dondugunde kayda doner, formu dolu bulur (UI-10)
  const from = useLocation().state?.from;
  const { title, intro, sections } = DOCS[doc];
  const other = doc === 'kvkk' ? { to: '/gizlilik', label: 'Gizlilik Politikası' } : { to: '/kvkk', label: 'KVKK Aydınlatma Metni' };
  return (
    <Screen>
      {user ? <BackLink to="/profil">Profil</BackLink> : from === '/kayit' ? <BackLink to="/kayit">Kayıt</BackLink> : <BackLink />}
      <div>
        <h1 className="h1">{title}</h1>
        <div className="small">Son güncelleme: {LEGAL_UPDATED}</div>
      </div>
      <div className="sub">{intro}</div>
      {sections.map((s) => (
        <section key={s.title} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ fontSize: 'var(--fs-16)', fontWeight: 600 }}>{s.title}</h2>
          {s.body.map((p, i) =>
            Array.isArray(p) ? (
              <ul key={i} className="sub" style={{ paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {p.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p key={i} className="sub">
                {p}
              </p>
            ),
          )}
        </section>
      ))}
      <Link to={other.to} state={from ? { from } : undefined} replace className="link" style={{ textAlign: 'center', padding: '8px 0 24px' }}>
        {other.label}
      </Link>
    </Screen>
  );
}
