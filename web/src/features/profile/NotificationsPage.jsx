import { usePrefs } from '../../core/PrefsContext.jsx';
import { BackLink, Screen, Switch } from '../../ui/components.jsx';
import { LogoMark } from '../../ui/components.jsx';

const TYPES = [
  ['notifMorning', 'Sabah hatırlatması', 'Her gün 08:00', 'Günaydın', 'Bugünkü alışkanlıklarına göz at.'],
  ['notifStreak', 'Seri hatırlatması', '20:00 · o gün hiçbir alışkanlık yapmadıysan', 'Serin bitmek üzere', 'Serini sürdürmek için bugün bir alışkanlık yap.'],
  ['notifEvening', 'Günü değerlendir', 'Her gün 21:30', 'Bugün nasıl geçti?', 'Gününü değerlendirmek 1 dakika sürer.'],
  ['notifCircle', 'Arkadaşlar', 'Biri seni dürttüğünde ya da oyunda sıra sana geldiğinde', 'Ayşe seni dürttü', 'Alışkanlıklarını yapma zamanı.'],
];

// Bildirim tercihleri. Tercihler hesaba kaydedilir; gonderim mobil uygulamada (push) yapilacak.
export default function NotificationsPage() {
  const { prefs, update } = usePrefs();
  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <div>
        <h1 className="h1">Bildirimler</h1>
        <div className="sub">Bildirim gönderme özelliği henüz hazır değil. Seçimlerin kaydedilir ve özellik hazır olunca kullanılır.</div>
      </div>
      {TYPES.map(([key, name, when, title, text]) => (
        <div key={key} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <div style={{ fontSize: 17 }}>{name}</div>
              <div className="small">{when}</div>
            </div>
            <Switch checked={Boolean(prefs[key])} onChange={(v) => update({ [key]: v })} label={name} />
          </div>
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
