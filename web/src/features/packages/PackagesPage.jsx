import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { packageApi } from '../../core/api.js';
import { Alert, BackLink, Screen, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { PACKAGE_INFO, packageState } from './packageMeta.js';
import RedeemSheet from './RedeemSheet.jsx';

// Profil > Paketler: hesaptaki ek paketler, ne icerdikleri ve lisans koduyla acma
export default function PackagesPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [redeem, setRedeem] = useState(false);
  const [toast, toastView] = useToast();

  // Tek sorgu, paket basina bir satir; sayfa acilinca ve kod girilince yenilenir (yoklama yok)
  const load = useCallback(
    () =>
      packageApi
        .status()
        .then((d) => {
          setData(d);
          setError('');
        })
        .catch((e) => setError(e.message)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <div>
        <h1 className="h1">Paketler</h1>
        <div className="sub">Ek paketler Halka’ya yeni özellikler katar. Paket açılmadıkça uygulama bugünkü gibi çalışır.</div>
      </div>
      <Alert>{error}</Alert>
      {!data && !error && <Skeleton height={160} />}
      {data?.packages.map((p) => {
        const info = PACKAGE_INFO[p.key];
        if (!info) return null;
        return (
          <div key={p.key} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
                <Sf name={info.icon} size={16} stroke={2} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 'var(--fs-16)' }}>{info.name}</b>
                <span className="small" style={{ color: p.active ? 'var(--green)' : undefined }}>
                  {packageState(p)}
                </span>
              </span>
            </div>
            <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
              {info.pitch}
            </div>
            <ul className="small" style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
              {info.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <div className="small">{info.studentNote}</div>
            {p.active ? (
              <button className="btn" style={{ background: 'var(--field)', color: 'var(--text)' }} onClick={() => navigate('/arkadaslar')}>
                Gruplarıma Git
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => setRedeem(true)}>
                {p.owned ? 'Kodla Yenile' : 'Lisans Kodunu Gir'}
              </button>
            )}
            {p.active && p.expiresAt && (
              <button className="nav-btn" style={{ alignSelf: 'center', fontSize: 'var(--fs-16)' }} onClick={() => setRedeem(true)}>
                Süreyi yeni kodla uzat
              </button>
            )}
          </div>
        );
      })}
      {redeem && (
        <RedeemSheet
          onClose={() => setRedeem(false)}
          onDone={(r) => {
            setRedeem(false);
            toast(`${r.name} açıldı`);
            load();
          }}
        />
      )}
      {toastView}
    </Screen>
  );
}
