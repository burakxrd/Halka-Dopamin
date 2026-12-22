import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMinutes, isIosApp, screenTime, screenTimePlatform } from '../../core/screenTime.js';
import { Alert, BackLink, Screen, Sheet } from '../../ui/components.jsx';

const SOON = [
  ['Uygulama açılmadan önce bekleme', 'Seçtiğin uygulamadan önce birkaç saniye durup açıp açmayacağına karar verirsin.'],
  ['Gece kilidi', '22:00’den sonra sosyal medya sabaha kadar kilitli kalır.'],
  ['Odakta sessizlik', 'Odak seansı sürerken bildirimler susar.'],
];

// Ekran Suresi telefonun kendi API'siyle okunur (Android: Kullanim erisimi, iPhone: Screen Time).
// Web'de baglanilamaz.
export default function ScreenTimePage() {
  const [info, setInfo] = useState(false);
  const [granted, setGranted] = useState(false);
  const [usage, setUsage] = useState(null); // yalnizca Android
  const [error, setError] = useState('');
  const native = screenTimePlatform !== 'web';

  const refresh = useCallback(async () => {
    if (!native) return;
    try {
      const { granted: ok } = await screenTime.status();
      setGranted(ok);
      if (ok && screenTimePlatform === 'android') setUsage(await screenTime.today());
    } catch {
      setError('Ekran süresi okunamadı. Biraz sonra tekrar dene.');
    }
  }, [native]);

  // Android'de izin Ayarlar'dan verilir: kullanici uygulamaya donunce tekrar bakilir
  useEffect(() => {
    refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  async function onConnect() {
    if (!native) return setInfo(true);
    setError('');
    try {
      if (granted && screenTimePlatform === 'ios') return await screenTime.showReport();
      const res = await screenTime.connect();
      if (res.supported === false) return setError('Ekran Süresi için iOS 16 veya üstü gerekli.');
      await refresh();
    } catch {
      setError('Bağlanılamadı. Biraz sonra tekrar dene.');
    }
  }

  const buttonLabel = !granted ? 'Ekran Süresi’ne Bağlan' : screenTimePlatform === 'ios' ? 'Bugünkü Raporu Aç' : null;

  return (
    <Screen>
      <BackLink to="/rehber">Uygulama tanıtımı</BackLink>
      <div>
        <h1 className="h1">Ekran Süresi</h1>
        <div className="sub">
          Telefonda ne kadar vakit geçirdiğini gör. Bu bilgi telefonunda kalır.
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {usage && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="small">Bugünkü ekran süren</span>
          <span style={{ fontSize: 'var(--fs-36)', fontWeight: 800 }}>{formatMinutes(usage.totalMinutes)}</span>
        </div>
      )}
      {usage?.apps.length > 0 && (
        <>
          <div className="section-label">EN ÇOK KULLANILANLAR</div>
          <div className="list-card">
            {usage.apps.slice(0, 8).map((a) => (
              <div key={a.id} className="setting-row">
                <span>{a.name}</span>
                <span className="small">{formatMinutes(a.minutes)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {buttonLabel && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!granted && (
            <div className="sub" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 'var(--fs-16)' }}>
              <span>• Bugünkü ekran süreni ve en çok kullandığın uygulamaları görürsün.</span>
              <span>• Halka hangi uygulamayı ne kadar kullandığını sunucuya göndermez.</span>
              {screenTimePlatform === 'android' && (
                <span>• Açılan listede Halka’yı bul ve “Kullanım erişimi”ne izin ver, sonra geri dön.</span>
              )}
            </div>
          )}
          <button className="btn btn-primary" onClick={onConnect}>
            {buttonLabel}
          </button>
        </div>
      )}

      {/* Telefon tarafi henuz yok: calismayan anahtar gosterilmez. Hazir olunca prefs.pause*, nightLock, focusMute kullanilir. */}
      {!isIosApp && (
        <>
          <div className="section-label">YAKINDA</div>
          <div className="list-card">
            {SOON.map(([title, text]) => (
              <div key={title} className="setting-row" style={{ padding: '8px 16px' }}>
                <span>
                  <span style={{ display: 'block' }}>{title}</span>
                  <span className="small">{text}</span>
                </span>
              </div>
            ))}
          </div>
          <Link to="/duraklama" className="nav-btn" style={{ alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
            Beklemenin Örneğini Gör
          </Link>
        </>
      )}

      {info && (
        <Sheet title="Telefon uygulaması gerekli" action="Kapat" onClose={() => setInfo(false)}>
          <div className="sub">
            Ekran süresi telefonun kendi izniyle okunur; web’den bağlanılamaz. Halka’nın Android ya da iPhone uygulamasında bu düğme gerekli izni ister.
          </div>
        </Sheet>
      )}
    </Screen>
  );
}
