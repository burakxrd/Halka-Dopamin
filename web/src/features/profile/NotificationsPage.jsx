import { useState } from 'react';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { enablePush, isIos, pushPermission } from '../../core/push.js';
import { BackLink, Screen, Switch } from '../../ui/components.jsx';
import { LogoMark } from '../../ui/components.jsx';

const TYPES = [
  ['notifMorning', 'Sabah hatırlatması', 'Her gün 08:00', 'Günaydın', 'Bugünkü alışkanlıklarına göz at.'],
  ['notifStreak', 'Seri hatırlatması', '20:00 · o gün hiçbir alışkanlık yapmadıysan', 'Serin bitmek üzere', 'Serini sürdürmek için bugün bir alışkanlık yap.'],
  ['notifEvening', 'Günü değerlendir', 'Her gün 21:30', 'Bugün nasıl geçti?', 'Gününü değerlendirmek 1 dakika sürer.'],
  ['notifCircle', 'Arkadaşlar', 'Biri seni dürttüğünde ya da ortak projeye ekleme yaptığında', 'Ayşe seni dürttü', 'Alışkanlıklarını yapma zamanı.'],
];

// Telefonun bildirim izni durumuna gore kisa aciklama
export const PUSH_HINT = {
  unsupported: () =>
    isIos() ? 'iPhone’da bildirim almak için önce Safari > Paylaş > Ana Ekrana Ekle ile uygulamayı kur, sonra oradan aç.' : 'Bu tarayıcı bildirimleri desteklemiyor.',
  denied: () => 'Bildirim izni kapalı. Telefonun Ayarlar > Bildirimler bölümünden Halka’ya izin ver.',
};

// Bildirim tercihleri. Arkadaslar bildirimi telefona gonderilir; digerleri henuz kaydedilir.
export default function NotificationsPage() {
  const { prefs, update } = usePrefs();
  const [perm, setPerm] = useState(pushPermission);

  const toggle = (key, v) => {
    update({ [key]: v });
    // Izin istegi dokunusla ayni anda olmali (iPhone baska turlu sormaz)
    if (key === 'notifCircle' && v && perm === 'default') enablePush().then(setPerm).catch(() => {});
  };

  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <div>
        <h1 className="h1">Bildirimler</h1>
        <div className="sub">Arkadaş bildirimleri telefonuna gelir. Diğer hatırlatmalar henüz hazır değil; seçimlerin kaydedilir.</div>
      </div>
      {TYPES.map(([key, name, when, title, text]) => (
        <div key={key} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <div style={{ fontSize: 17 }}>{name}</div>
              <div className="small">{when}</div>
            </div>
            <Switch checked={Boolean(prefs[key])} onChange={(v) => toggle(key, v)} label={name} />
          </div>
          {key === 'notifCircle' && prefs[key] && PUSH_HINT[perm] && <div className="small">{PUSH_HINT[perm]()}</div>}
          {key === 'notifCircle' && prefs[key] && perm === 'default' && (
            <button className="btn btn-primary" onClick={() => enablePush().then(setPerm).catch(() => {})}>
              Bildirimlere İzin Ver
            </button>
          )}
          {prefs[key] && (
            <div className="notif-preview">
              <span className="notif-icon">
                <LogoMark size={26} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }} className="small">
                  <span style={{ fontWeight: 600 }}>HALKA</span>
                  <span>şimdi</span>
                </div>
                <div style={{ fontWeight: 600, fontSize: 15 }}>{title}</div>
                <div style={{ fontSize: 15 }}>{text}</div>
              </div>
            </div>
          )}
        </div>
      ))}
    </Screen>
  );
}
