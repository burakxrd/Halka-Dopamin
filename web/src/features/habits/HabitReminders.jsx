import { useEffect, useState } from 'react';
import { tokenStore } from '../../core/api.js';
import { HABITS_EVENT } from '../../core/events.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { Switch } from '../../ui/components.jsx';
import { askNotifyPermission, notifyNative, notifyPermission } from '../focus/focusNotify.js';
import { clearHabitReminders, listenHabitActions, syncHabitReminders } from './habitReminders.js';

const SETTLE_MS = 1500; // art arda isaretlemede tek yenileme
const log = (e) => console.error('Alışkanlık bildirimleri:', e.message); // ekranda yeri yok; sonraki acilista yeniden kurulur

// Uygulama duzeyinde: aliskanlik degisince ve uygulama one gelince telefondaki bildirimleri yeniler.
// Maliyet: /habits/reminders, yalnizca telefon uygulamasinda ve bildirim acikken.
export function HabitReminders() {
  const { prefs, loaded } = usePrefs();
  const on = prefs.notifHabitTime === true;
  useEffect(() => {
    if (!notifyNative) return;
    let stop = () => {};
    let gone = false;
    listenHabitActions()
      .then((off) => (gone ? off() : (stop = off)))
      .catch(log);
    return () => {
      gone = true;
      stop();
      if (!tokenStore.get()) clearHabitReminders().catch(log); // cikis: onceki hesabin bildirimleri gelmesin
    };
  }, []);
  useEffect(() => {
    if (!notifyNative || !loaded) return;
    let timer;
    const sync = () => {
      clearTimeout(timer);
      timer = setTimeout(() => syncHabitReminders(on).catch(log), SETTLE_MS);
    };
    const onVisible = () => document.visibilityState === 'visible' && sync();
    sync();
    window.addEventListener(HABITS_EVENT, sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(HABITS_EVENT, sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [on, loaded]);
  return null;
}

// Ayar: aliskanlik formunda (saat secilince) ve Profil › Bildirimler'de ayni anahtar
export function HabitNotifySetting() {
  const { prefs, update } = usePrefs();
  const on = prefs.notifHabitTime === true;
  const [perm, setPerm] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    notifyPermission().then(setPerm).catch(() => setFailed(true));
  }, []);
  const ask = () => {
    setFailed(false);
    askNotifyPermission()
      .then((p) => {
        setPerm(p);
        window.dispatchEvent(new Event(HABITS_EVENT)); // izin yeni geldi: bildirimler kurulsun
      })
      .catch(() => setFailed(true));
  };
  const toggle = (v) => {
    update({ notifHabitTime: v });
    if (v && perm === 'prompt') ask();
  };
  return (
    <>
      <div className="setting-row notify-setting">
        <span>
          <span className="notify-name">Alışkanlık saatinde bildirim</span>
          <span className="small">Saat seçtiğin bütün alışkanlıklar için. Bildirimin üzerinden tamamlayabilir ya da 1 saat erteleyebilirsin.</span>
        </span>
        <Switch checked={on} onChange={toggle} label="Alışkanlık saatinde bildirim" />
      </div>
      {on && perm === 'prompt' && (
        <button type="button" className="btn btn-glass" onClick={ask}>
          İzin ver
        </button>
      )}
      {on && perm === 'denied' && <div className="small">Bildirim izni kapalı. Telefonun Ayarlar › Bildirimler bölümünden Halka’ya izin ver.</div>}
      {failed && (
        <div className="small" role="alert">
          Bildirim izni alınamadı. Anahtarı kapatıp yeniden aç.
        </div>
      )}
    </>
  );
}
