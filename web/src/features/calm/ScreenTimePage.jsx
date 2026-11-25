import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { formatMinutes, screenTime, screenTimePlatform } from '../../core/screenTime.js';
import { Alert, BackLink, Screen, Sheet, Switch } from '../../ui/components.jsx';

const APPS = [
  ['pauseInstagram', 'Instagram'],
  ['pauseTiktok', 'TikTok'],
  ['pauseYoutube', 'YouTube'],
  ['pauseX', 'X'],
];

// Ekran Suresi telefonun kendi API'siyle okunur (Android: Kullanim erisimi, iPhone: Screen Time).
// Web'de baglanilamaz; ayarlar hesaba kaydedilir, telefon uygulamasi bunlari kullanir.
export default function ScreenTimePage() {
  const { prefs, update } = usePrefs();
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
      <BackLink to="/sakinles">Sakinleş</BackLink>
      <div>
        <h1 className="h1">Ekran Süresi</h1>
        <div className="sub">
          “Daha az ekran” hedefin için telefonunun ekran süresi verisini okuyabilir ve istediğin saatlerde uygulamaları kilitleyebiliriz. Veriler telefonda kalır.
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {usage && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="small">Bugünkü ekran süren</span>
          <span style={{ fontSize: 34, fontWeight: 700 }}>{formatMinutes(usage.totalMinutes)}</span>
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
            <div className="sub" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15 }}>
              <span>• Bugünkü ekran süreni ve en çok kullandığın uygulamaları görürsün.</span>
              <span>• Seçtiğin saatlerde uygulamalar kilitlenir; kilidi sen açarsın.</span>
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

      <div className="section-label">DURAKLAMA</div>
      <div className="small" style={{ padding: '0 4px', marginTop: -6 }}>
        Seçtiğin uygulamaları açmadan önce Halka araya girer: kısa bir nefes, sonra karar senin.
      </div>
      <div className="list-card">
        {APPS.map(([k, name]) => (
          <div key={k} className="setting-row">
            <span>{name}</span>
            <Switch checked={Boolean(prefs[k])} onChange={(v) => update({ [k]: v })} label={`${name} için duraklama`} />
          </div>
        ))}
        <div className="setting-row">
          <span>Bekleme süresi</span>
          <div className="segmented" style={{ width: 170 }}>
            {[3, 5, 10].map((s) => (
              <button key={s} style={{ height: 30, fontSize: 14 }} aria-pressed={prefs.pauseWait === s} onClick={() => update({ pauseWait: s })}>
                {s} sn
              </button>
            ))}
          </div>
        </div>
      </div>
      <Link to="/duraklama" className="nav-btn" style={{ alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
        Duraklamayı Önizle
      </Link>

      <div className="section-label">SINIRLAR</div>
      <div className="list-card">
        <div className="setting-row" style={{ padding: '10px 16px' }}>
          <span>
            <span style={{ display: 'block' }}>22:00 sonrası sosyal medya kilitli</span>
            <span className="small">“Yatakta telefon yok” alışkanlığına bağlı</span>
          </span>
          <Switch checked={Boolean(prefs.nightLock)} onChange={(v) => update({ nightLock: v })} label="Gece kilidi" />
        </div>
        <div className="setting-row" style={{ padding: '10px 16px' }}>
          <span>
            <span style={{ display: 'block' }}>Odak seansında bildirimleri sustur</span>
            <span className="small">Odak modunu Halka açıp kapatır</span>
          </span>
          <Switch checked={Boolean(prefs.focusMute)} onChange={(v) => update({ focusMute: v })} label="Odak modu" />
        </div>
      </div>
      <div className="small" style={{ padding: '0 4px' }}>
        Bu ayarlar hesabına kaydedilir; telefon uygulamasında Ekran Süresi’ne bağlandığında uygulanır.
      </div>

      {info && (
        <Sheet title="Telefon uygulaması gerekli" onClose={() => setInfo(false)}>
          <div className="sub">
            Ekran süresi telefonun kendi izniyle okunur; web’den bağlanılamaz. Halka’nın Android ya da iPhone uygulamasında bu düğme gerekli izni ister ve buradaki
            ayarlarını kullanır.
          </div>
        </Sheet>
      )}
    </Screen>
  );
}
