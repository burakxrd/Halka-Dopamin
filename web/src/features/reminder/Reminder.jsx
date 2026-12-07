import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { play } from '../../core/sound.js';
import { Sf } from '../../ui/sf.jsx';

// Hatirlat: kullanici bir not yazar; uygulamayi bir dahaki acisinda not ekranin ortasinda bir kez cikar.
// Not hesap tercihlerinde durur (reminder, reminderAt, reminderAfter), boylece her cihazda calisir.

export const REMINDER_MAX = 140; // sunucudaki domain/Prefs.js ile ayni
const REOPEN_MS = 60_000; // arka planda en az bu kadar kalip geri gelinirse "yeniden acilis" sayilir
const NO_POPUP = ['/odak-testi', '/baslangic']; // olcum ve ilk acilis akisi bolunmesin

const localDay = (d = new Date()) => d.toLocaleDateString('en-CA');
const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return localDay(d);
};
const writtenAt = (iso) =>
  iso ? new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
const dayText = (day) => new Date(day + 'T12:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });

// Bugun ekranindaki blok: not yaz, degistir, sil
export function ReminderBlock({ toast }) {
  const { prefs: p, update } = usePrefs();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const has = Boolean(p.reminder);

  const save = async () => {
    const clean = text.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    await update({ reminder: clean, reminderAt: new Date().toISOString(), reminderAfter: '' });
    setEditing(false);
    setText('');
    play('done');
    toast?.('Uygulamayı bir dahaki açışında hatırlatacağım');
  };
  const remove = () => {
    update({ reminder: '', reminderAt: '', reminderAfter: '' });
    play('undo');
    toast?.('Hatırlatma silindi');
  };

  return (
    <div className="card reminder-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className="badge" style={{ background: '#ff9f0a' }}>
          <Sf name="bell" size={20} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 19, fontWeight: 600 }}>Hatırlat</span>
          <span className="sub" style={{ display: 'block', fontSize: 14 }}>
            {has && !editing
              ? p.reminderAfter
                ? `${dayText(p.reminderAfter)} açınca önüne çıkacak`
                : 'Uygulamayı bir dahaki açışında önüne çıkacak'
              : 'Bir dahaki açılışta neyi hatırlamak istiyorsun?'}
          </span>
        </span>
      </div>

      {has && !editing ? (
        <>
          <div className="reminder-note">{p.reminder}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn reminder-btn"
              onClick={() => {
                setText(p.reminder);
                setEditing(true);
              }}
            >
              Değiştir
            </button>
            <button className="btn reminder-btn" style={{ color: 'var(--red)' }} onClick={remove}>
              Sil
            </button>
          </div>
        </>
      ) : (
        <>
          <textarea
            className="input-plain"
            style={{ height: 76, padding: 12, resize: 'none', lineHeight: 1.35 }}
            aria-label="Hatırlamak istediğin şey"
            placeholder="Örn. Akşam annemi ara"
            maxLength={REMINDER_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="small" style={{ flex: 1 }}>
              {text.length}/{REMINDER_MAX}
            </span>
            {editing && (
              <button className="nav-btn" onClick={() => setEditing(false)}>
                Vazgeç
              </button>
            )}
            <button className="btn btn-primary" style={{ height: 44, padding: '0 22px', fontSize: 16 }} disabled={!text.trim()} onClick={save}>
              {editing ? 'Kaydet' : 'Hatırlat'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// Acilis ani: sayfa yuklenince ve uygulama arka plandan (en az 1 dk sonra) geri gelince yenilenir
function useOpenedAt() {
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  useEffect(() => {
    let hiddenAt = null;
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= REOPEN_MS) setOpenedAt(Date.now());
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  return openedAt;
}

// Acilista ekranin ortasinda cikan hatirlatma; Kapat ile biter
export function ReminderPopup() {
  const { prefs: p, loaded, update } = usePrefs();
  const { pathname } = useLocation();
  const openedAt = useOpenedAt();
  const due =
    loaded &&
    Boolean(p.reminder) &&
    (!p.reminderAt || Date.parse(p.reminderAt) < openedAt) && // yazildigi acilista cikmaz
    (!p.reminderAfter || p.reminderAfter <= localDay()) &&
    !NO_POPUP.includes(pathname);

  // Ses/titresim yok: tarayicilar dokunus olmadan izin vermez. Kapat dugmesi odakta gelir; Enter ile kapanir.
  if (!due) return null;
  const close = () => update({ reminder: '', reminderAt: '', reminderAfter: '' });
  const later = () => update({ reminderAfter: tomorrow() });

  return (
    <div className="reminder-layer">
      <div className="reminder-pop" role="alertdialog" aria-modal="true" aria-labelledby="hatirlat-baslik" aria-describedby="hatirlat-not">
        <span className="reminder-bell" aria-hidden="true">
          <Sf name="bell" size={30} stroke={2.2} />
        </span>
        <div id="hatirlat-baslik" className="small" style={{ fontWeight: 700, letterSpacing: 0.6, color: '#ff9f0a' }}>
          HATIRLATMA
        </div>
        <div id="hatirlat-not" className="reminder-pop-text">
          {p.reminder}
        </div>
        {p.reminderAt && <div className="small">{writtenAt(p.reminderAt)} tarihinde yazdın</div>}
        <button className="btn btn-primary reminder-close" autoFocus onClick={close}>
          Kapat
        </button>
        <button className="nav-btn" style={{ alignSelf: 'center' }} onClick={later}>
          Yarın da hatırlat
        </button>
      </div>
    </div>
  );
}
