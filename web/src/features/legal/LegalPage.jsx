import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { BackLink, Screen } from '../../ui/components.jsx';
import { AYDINLATMA, GIZLILIK, HESAP_SILME, KOSULLAR, LEGAL_UPDATED } from './legalTexts.js';

const DOCS = { kvkk: AYDINLATMA, gizlilik: GIZLILIK, kosullar: KOSULLAR, 'hesap-silme': HESAP_SILME };

// Girissiz de acilir: kayit ve giris ekranlarindan, magaza sayfalarindan baglanir
export default function LegalPage({ doc }) {
  const { user } = useAuth();
  // Kayit formundan gelen geri dondugunde kayda doner, formu dolu bulur (UI-10)
  const from = useLocation().state?.from;
  const { title, intro, sections } = DOCS[doc];
  const others = Object.keys(DOCS).filter((d) => d !== doc);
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
      <nav aria-label="Diğer metinler" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingBottom: 24 }}>
        {others.map((d) => (
          <Link key={d} to={`/${d}`} state={from ? { from } : undefined} replace className="link" style={{ padding: '12px 16px' }}>
            {DOCS[d].title}
          </Link>
        ))}
      </nav>
    </Screen>
  );
}
