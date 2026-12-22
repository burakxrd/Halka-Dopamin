import { useState } from 'react';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { enablePush, PUSH_HINT, pushPermission } from '../../core/push.js';
import { isIosApp } from '../../core/screenTime.js';
import { Alert, BackLink, Screen, Switch } from '../../ui/components.jsx';
import { notifyNative } from '../focus/focusNotify.js';
import { HabitNotifySetting } from '../habits/HabitReminders.jsx';
import { NOTIF_GROUPS, NOTIF_KEYS, NOTIF_SOON } from './notifTypes.js';

// Bildirim tercihleri: her bildirimin kendi anahtari. Telefonun izni cihaz basina tektir, ilk acilan anahtarda sorulur.
export default function NotificationsPage() {
  const { prefs, update } = usePrefs();
  const [perm, setPerm] = useState(pushPermission);
  const [pushError, setPushError] = useState('');
  const askPush = () => {
    setPushError('');
    enablePush()
      .then(setPerm)
      .catch(() => setPushError('Bildirim izni alınamadı. Tekrar dene.'));
  };

  const toggle = (key, v) => {
    update({ [key]: v });
    // Izin istegi dokunusla ayni anda olmali (iPhone baska turlu sormaz)
    if (NOTIF_KEYS.includes(key) && v && perm === 'default') askPush();
  };

  const section = (title, items) => (
    <div key={title}>
      <div className="section-label" style={{ paddingBottom: 8 }}>
        {title}
      </div>
      <div className="list-card">
        {items.map(([key, name, when]) => (
          <div key={key} className="setting-row" style={{ padding: '8px 16px' }}>
            <span>
              <span style={{ display: 'block' }}>{name}</span>
              <span className="small">{when}</span>
            </span>
            <Switch checked={Boolean(prefs[key])} onChange={(v) => toggle(key, v)} label={name} />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <div>
        <h1 className="h1">Bildirimler</h1>
        <div className="sub">Hangi bildirimlerin telefonuna geleceğini tek tek seç.</div>
      </div>
      {perm !== 'granted' && NOTIF_KEYS.some((k) => prefs[k]) && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="sub">{PUSH_HINT[perm]?.() ?? 'Seçtiklerinin gelmesi için telefonun bildirim izni gerekiyor.'}</div>
          {perm === 'default' && (
            <button className="btn btn-primary" onClick={askPush}>
              Bildirimlere İzin Ver
            </button>
          )}
        </div>
      )}
      <Alert>{pushError}</Alert>
      {notifyNative && (
        <div className="card notify-card">
          <HabitNotifySetting />
        </div>
      )}
      {NOTIF_GROUPS.map((g) => section(g.title, g.items))}
      {!isIosApp && (
        <>
          {section('YAKINDA', NOTIF_SOON)}
          <div className="small">Yakında bölümündekiler henüz gönderilmiyor; seçimin kaydedilir.</div>
        </>
      )}
    </Screen>
  );
}
