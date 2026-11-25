import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { BackLink, Screen, Sheet, Switch } from '../../ui/components.jsx';

const APPS = [
  ['pauseInstagram', 'Instagram'],
  ['pauseTiktok', 'TikTok'],
  ['pauseYoutube', 'YouTube'],
  ['pauseX', 'X'],
];

// Ekran Suresi yalnizca iPhone'da (Apple'in Screen Time API'si) baglanabilir.
// Web'de ayarlar hesaba kaydedilir; iPhone uygulamasi baglandiginda bunlari uygular.
export default function ScreenTimePage() {
  const { prefs, update } = usePrefs();
  const [info, setInfo] = useState(false);

  return (
    <Screen>
      <BackLink to="/sakinles">Sakinleş</BackLink>
      <div>
        <h1 className="h1">Ekran Süresi</h1>
        <div className="sub">
          “Daha az ekran” hedefin için iPhone’un Ekran Süresi verisini okuyabilir ve istediğin saatlerde uygulamaları kilitleyebiliriz. Veriler telefonda kalır.
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="sub" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15 }}>
          <span>• Bugünkü ekran süreni Bugün ekranında görürsün.</span>
          <span>• Seçtiğin saatlerde uygulamalar kilitlenir; kilidi sen açarsın.</span>
          <span>• Halka hangi uygulamayı ne kadar kullandığını sunucuya göndermez.</span>
        </div>
        <button className="btn btn-primary" onClick={() => setInfo(true)}>
          Ekran Süresi’ne Bağlan
        </button>
      </div>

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
        Bu ayarlar hesabına kaydedilir; iPhone uygulamasında Ekran Süresi’ne bağlandığında uygulanır.
      </div>

      {info && (
        <Sheet title="iPhone gerekli" onClose={() => setInfo(false)}>
          <div className="sub">
            Ekran Süresi bağlantısı Apple’ın iPhone’a özel izniyle çalışır; web’den bağlanılamaz. Halka’nın iPhone uygulamasında bu düğme Ekran Süresi iznini ister ve
            buradaki ayarlarını kullanır.
          </div>
        </Sheet>
      )}
    </Screen>
  );
}
