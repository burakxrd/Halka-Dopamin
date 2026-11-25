import { usePrefs } from '../../core/PrefsContext.jsx';
import { BackLink, Screen, Switch } from '../../ui/components.jsx';
import { LogoMark } from '../../ui/components.jsx';

const TYPES = [
  ['notifMorning', 'Sabah niyeti', 'Her gün 08:00', 'Günaydın', 'Bugünün tek önceliği ne olsun?'],
  ['notifWarning', 'Önden uyarı', 'Zor saatinden 15 dk önce', 'Birazdan zor saatin', 'Telefonu şarja mutfakta bırakmaya ne dersin?'],
  ['notifStreak', 'Seriyi koru', '20:00 · yalnızca hiçbir şey yapılmadıysa', 'Mini hali bile sayılır', 'Bugün küçük bir adım yeter.'],
  ['notifEvening', 'Akşam kapanışı', 'Her gün 21:30', 'Günü kapatalım mı?', 'Bir dakika: bugün nasıldı, yarın için tek niyet.'],
  ['notifCircle', 'Çember', 'Biri “yanındayım” dediğinde', 'Biri yanında', 'Cevap beklemez. Sadece bil diye.'],
];

// Bildirim tercihleri. Tercihler hesaba kaydedilir; gonderim mobil uygulamada (push) yapilacak.
export default function NotificationsPage() {
  const { prefs, update } = usePrefs();
  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <div>
        <h1 className="h1">Bildirimler</h1>
        <div className="sub">Günde en fazla 2 bildirim. Hiçbiri suçlamaz, hiçbiri 22:30’dan sonra gelmez.</div>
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
      <div className="small" style={{ padding: '0 4px' }}>
        Açık olanlar arasından günde en çok 2 tanesi gelir; çember bildirimleri de bu sınıra dahildir.
      </div>
    </Screen>
  );
}
