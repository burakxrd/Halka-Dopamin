import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { remindersApi } from '../../core/api.js';
import { REMINDERS_EVENT } from '../../core/events.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { enablePush, PUSH_HINT, pushPermission } from '../../core/push.js';
import { play } from '../../core/sound.js';
import { useAction } from '../../core/useAction.js';
import { useQuery } from '../../core/useQuery.js';
import { Sheet, Switch } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import TimeSelect from '../../ui/TimeSelect.jsx';
import DateSelect from '../../ui/DateSelect.jsx';
import { inputToIso, nextDaily, quickTimes, reminderText, toInput, tomorrowSameTime } from './reminderTime.js';

// Hatirlat: kullanici notu ve zamanini secer, birden fazla olabilir. Vakti yaklastikca sunucu telefona bildirim
// gonderir; vakti gelince uygulama aciksa (ya da sonraki acilista) not ekranin ortasinda cikar.

const REMINDER_MAX = 140; // sunucudaki domain/Reminder.js ile ayni
const REMINDER_LIMIT = 20; // sunucudaki domain/Reminder.js ile ayni
const NO_POPUP = ['/odak-testi', '/baslangic']; // olcum ve ilk acilis akisi bolunmesin

const notifyChanged = () => window.dispatchEvent(new Event(REMINDERS_EVENT));

// Bugun'deki kart ve acilan pencere ayni listeyi okur; biri degistirince digeri yenilenir
function useReminders() {
  const { data, error, reload } = useQuery('reminders', remindersApi.list);
  useEffect(() => {
    window.addEventListener(REMINDERS_EVENT, reload);
    return () => window.removeEventListener(REMINDERS_EVENT, reload);
  }, [reload]);
  return { list: data?.reminders, error, reload };
}

const ErrorText = ({ children }) =>
  children ? (
    <div className="small" role="alert" style={{ color: 'var(--red)' }}>
      {children}
    </div>
  ) : null;

// Bugun ekranindaki kart: hatirlaticilar ve ekleme
export function ReminderBlock({ toast }) {
  const { list, error, reload } = useReminders();
  const [open, setOpen] = useState(null); // 'yeni' ya da duzenlenen hatirlatici
  const full = list?.length >= REMINDER_LIMIT;

  return (
    <div className="card reminder-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className="badge badge-mono">
          <Sf name="bell" size={20} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 'var(--fs-20)', fontWeight: 600 }}>Hatırlat</span>
          <span className="sub" style={{ display: 'block', fontSize: 'var(--fs-14)' }}>
            {full ? `En fazla ${REMINDER_LIMIT} hatırlatıcın olabilir` : 'Neyi, ne zaman hatırlamak istiyorsun?'}
          </span>
        </span>
      </div>

      {!list && error && (
        <>
          <ErrorText>{error}</ErrorText>
          <button className="btn reminder-btn" onClick={reload}>
            Tekrar dene
          </button>
        </>
      )}
      {list?.length > 0 && (
        <div className="reminder-list">
          {list.map((r) => (
            <button key={r.id} className="reminder-note reminder-row" onClick={() => setOpen(r)}>
              <span style={{ display: 'block' }}>{r.text}</span>
              <span className="small">{reminderText(r)}</span>
            </button>
          ))}
        </div>
      )}
      {list && !full && (
        <button className="btn reminder-btn" onClick={() => setOpen('yeni')}>
          Hatırlatıcı Ekle
        </button>
      )}
      {open && <ReminderSheet item={open === 'yeni' ? null : open} toast={toast} onClose={() => setOpen(null)} />}
    </div>
  );
}

// Ekle / duzenle / sil
function ReminderSheet({ item, toast, onClose }) {
  const [quick] = useState(() => quickTimes());
  const [text, setText] = useState(item?.text ?? '');
  const [when, setWhen] = useState(() => (item ? toInput(new Date(item.remindAt)) : quick[0].value));
  const [daily, setDaily] = useState(item?.daily ?? false);
  const [confirm, setConfirm] = useState(false);
  const [perm, setPerm] = useState(pushPermission);
  const { prefs } = usePrefs();

  const save = useAction(async () => {
    const body = { text, daily, remindAt: daily ? nextDaily(when.slice(11, 16)) : inputToIso(when) };
    // Izin istegi dokunusla ayni anda olmali (iPhone baska turlu sormaz); kayit izni beklemez
    if (perm === 'default') enablePush().then(setPerm).catch((e) => console.error('Bildirim izni:', e.message));
    await (item ? remindersApi.update(item.id, body) : remindersApi.create(body));
    notifyChanged();
    play('done');
    toast?.(`${reminderText(body)} hatırlatacağım`);
    onClose();
  });
  const remove = useAction(async () => {
    await remindersApi.remove(item.id);
    notifyChanged();
    play('undo');
    toast?.('Hatırlatıcı silindi');
    onClose();
  });

  if (confirm)
    return (
      <Sheet title="Hatırlatıcı silinsin mi?" action="Vazgeç" onClose={() => setConfirm(false)}>
        <div className="sub">“{item.text}” silinecek ve {item.daily ? 'artık her gün hatırlatılmayacak' : 'bildirimi gelmeyecek'}. Bu geri alınamaz.</div>
        <ErrorText>{remove.error}</ErrorText>
        <button className="btn btn-primary" style={{ background: 'var(--red)' }} disabled={remove.busy} onClick={remove.run}>
          Sil
        </button>
      </Sheet>
    );

  return (
    <Sheet title={item ? 'Hatırlatıcıyı düzenle' : 'Yeni hatırlatıcı'} action="Vazgeç" onClose={onClose}>
      <textarea
        className="input-plain"
        style={{ height: 76, padding: 12, resize: 'none', lineHeight: 1.35 }}
        aria-label="Hatırlamak istediğin şey"
        placeholder="Örn. Annemi ara"
        maxLength={REMINDER_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <span>
          <span style={{ display: 'block', fontSize: 'var(--fs-16)' }}>Her gün tekrarla</span>
          <span className="small">Sen silene kadar her gün aynı saatte</span>
        </span>
        <Switch checked={daily} onChange={setDaily} label="Her gün tekrarla" />
      </div>
      {!daily && (
        <div className="chips">
          {quick.map((q) => (
            <button key={q.label} className="chip" aria-pressed={when === q.value} onClick={() => setWhen(q.value)}>
              {q.label}
            </button>
          ))}
        </div>
      )}
      {/* Tarih gg.aa.yyyy, saat 24 saatlik: tarayici alanlari cihaz diline gore aa/gg ve AM/PM gosterebiliyor */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {!daily && <DateSelect label="Hatırlatma tarihi" value={when.slice(0, 10)} onChange={(d) => setWhen(`${d}T${when.slice(11, 16)}`)} />}
        <TimeSelect label="Hatırlatma saati" value={when.slice(11, 16)} onChange={(t) => setWhen(`${when.slice(0, 10)}T${t}`)} />
      </div>
      {prefs.notifReminder === false && <div className="small">Hatırlatıcı bildirimlerini kapattın; not yalnızca uygulama açıkken çıkar. Profil → Bildirimler’den açabilirsin.</div>}
      <div className="small">
        {PUSH_HINT[perm] ? PUSH_HINT[perm]() : daily ? 'Telefonuna her gün tam bu saatte bildirim gelir.' : 'Telefonuna 1 gün önce, 1 saat önce ve tam vaktinde bildirim gelir.'}
      </div>
      <ErrorText>{save.error}</ErrorText>
      <button className="btn btn-primary" disabled={!text.trim() || !when || save.busy} onClick={save.run}>
        {item ? 'Kaydet' : 'Hatırlat'}
      </button>
      {item && (
        <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red)' }} onClick={() => setConfirm(true)}>
          Sil
        </button>
      )}
    </Sheet>
  );
}

// Simdiki an; siradaki hatirlaticinin vaktinde ve uygulama one gelince yenilenir (aralikli yoklama yok)
function useNowUntil(next) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const onVis = () => !document.hidden && tick();
    document.addEventListener('visibilitychange', onVis);
    // setTimeout 24,8 gunden uzun bekleyemez; en fazla bir gun bekleyip yeniden kurulur
    const timer = next && setTimeout(tick, Math.min(Math.max(next - Date.now(), 0) + 500, 86_400_000));
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      clearTimeout(timer);
    };
  }, [next, now]);
  return now;
}

// Vakti gelen hatirlatma ekranin ortasinda cikar. Birden fazlaysa sirayla gosterilir.
export function ReminderPopup() {
  const { prefs: p, loaded, update } = usePrefs();
  const { pathname } = useLocation();
  const { list = [], reload } = useReminders();
  // Kapatilan hatirlatma ekrandan hemen kalkar; sunucuya yazma arkadan gider (UI-20). Baglanti yoksa
  // yazma basarisiz olur ve hatirlatma sunucuda durdugu icin bir sonraki acilista yeniden cikar.
  const [gone, setGone] = useState(() => new Set());
  const keyOf = (r) => `${r.id ?? 'eski'}|${r.remindAt ?? ''}`;
  const waiting = list.filter((r) => !gone.has(keyOf(r)));
  const first = waiting[0] ? Date.parse(waiting[0].remindAt) : null; // sunucu zamana gore sirali verir
  const now = useNowUntil(first);

  // Baska cihazda kapatilan ya da ertelenen burada eski haliyle cikmasin
  const onVisible = useCallback(() => !document.hidden && reload(), [reload]);
  useEffect(() => {
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [onVisible]);

  // Eski surumde yazilmis, zamani olmayan not: bir kez gosterilir
  const oldNote = loaded && p.reminder ? { text: p.reminder } : null;
  const old = oldNote && !gone.has(keyOf(oldNote)) ? oldNote : null;
  const due = old ?? (first && first <= now ? waiting[0] : null);

  const save = async (due, remindAt) => {
    if (remindAt) {
      const body = { text: due.text, remindAt };
      await (due.id ? remindersApi.update(due.id, body) : remindersApi.create(body));
    } else if (due.daily) await remindersApi.seen(due.id, due.remindAt); // silinmez, siradaki gune gecer
    else if (due.id) await remindersApi.remove(due.id);
    if (!due.id) await update({ reminder: '', reminderAt: '', reminderAfter: '' });
    notifyChanged();
  };
  const finish = (remindAt) => {
    setGone((g) => new Set(g).add(keyOf(due)));
    // Hata ekrana gelmez: pencere kapandi; hatirlatma sunucuda kaldigi icin sonraki acilista yeniden cikar
    save(due, remindAt).catch((e) => console.error('Hatirlatma kaydedilemedi:', e.message));
  };

  // Escape de kapatir
  useEffect(() => {
    if (!due || NO_POPUP.includes(pathname)) return;
    const onKey = (e) => e.key === 'Escape' && finish();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Ses/titresim yok: tarayicilar dokunus olmadan izin vermez. Kapat dugmesi odakta gelir; Enter ile kapanir.
  if (!due || NO_POPUP.includes(pathname)) return null;

  return (
    <div className="reminder-layer" key={due.id ?? 'eski'}>
      <div className="reminder-pop" role="alertdialog" aria-modal="true" aria-labelledby="hatirlat-baslik" aria-describedby="hatirlat-not">
        <span className="reminder-bell" aria-hidden="true">
          <Sf name="bell" size={30} stroke={2.2} />
        </span>
        <div id="hatirlat-baslik" className="small" style={{ fontWeight: 600, letterSpacing: 0.6, color: '#ff9f0a' }}>
          HATIRLATMA
        </div>
        <div id="hatirlat-not" className="reminder-pop-text">
          {due.text}
        </div>
        {due.remindAt && <div className="small">{reminderText(due)}</div>}
        <button className="btn btn-primary reminder-close" autoFocus onClick={() => finish()}>
          Kapat
        </button>
        {/* Her gun tekrarlananda erteleme yok: saatini kalici degistirirdi */}
        {due.daily ? (
          <div className="small">Her gün bu saatte hatırlatmaya devam edeceğim.</div>
        ) : (
          <div style={{ display: 'flex', gap: 16, justifyContent: 'center' }}>
            <button className="nav-btn" onClick={() => finish(new Date(Date.now() + 3_600_000).toISOString())}>
              1 saat sonra
            </button>
            <button className="nav-btn" onClick={() => finish(tomorrowSameTime())}>
              Yarın bu saatte
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
