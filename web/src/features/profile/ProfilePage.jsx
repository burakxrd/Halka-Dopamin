import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { profileApi } from '../../core/api.js';
import { useAuth } from '../../core/AuthContext.jsx';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { getThemePref, setThemePref } from '../../core/theme.js';
import { Alert, BackLink, Field, PasswordField, PasswordRule, Screen, Sheet, Switch, passwordReady, useToast } from '../../ui/components.jsx';
import { play } from '../../core/sound.js';
import { Sf } from '../../ui/sf.jsx';
import { PhotoCropper, PhotoViewer } from '../../ui/photo.jsx';
import { CALM_MODULES, MODULES } from './ModulesPage.jsx';
import PaletteSheet, { paletteLabel } from '../appearance/PaletteSheet.jsx';

const THEMES = [
  { id: 'system', label: 'Sistemle aynı' },
  { id: 'light', label: 'Aydınlık' },
  { id: 'dark', label: 'Karanlık' },
];

// Fotografa dokununca buyuk hali acilir; kamera dugmesi yeni fotograf secer, secilen fotograf kirpilir
function AvatarPicker({ user, onSaved, toast }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null); // kirpilacak dosya
  const [viewing, setViewing] = useState(false);
  const save = async (image, message) => {
    setBusy(true);
    try {
      const { user: u } = await profileApi.setAvatar(image);
      onSaved(u);
      setFile(null);
      toast(message);
    } catch (e) {
      toast(e.message || 'Fotoğraf yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };
  const choose = () => input.current?.click();
  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) setFile(f);
  };
  const letter = user.name.charAt(0).toLocaleUpperCase('tr-TR');
  return (
    <>
      <span className="profile-avatar-btn">
        {user.avatar ? (
          <button className="avatar-open" aria-label="Profil fotoğrafını büyüt" onClick={() => setViewing(true)}>
            <span className="profile-avatar">
              <img src={user.avatar} alt="" />
            </span>
          </button>
        ) : (
          <button className="avatar-open" style={{ cursor: 'pointer' }} aria-label="Profil fotoğrafı ekle" onClick={choose}>
            <span className="profile-avatar">{letter}</span>
          </button>
        )}
        <button className="cam" disabled={busy} aria-label={user.avatar ? 'Profil fotoğrafını değiştir' : 'Profil fotoğrafı ekle'} onClick={choose}>
          <Sf name="camera" size={15} stroke={2.2} />
        </button>
      </span>
      <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
      {user.avatar && (
        <button className="text-btn" style={{ fontSize: 14, minHeight: 28, color: 'var(--sub)' }} disabled={busy} onClick={() => save(null, 'Profil fotoğrafı kaldırıldı')}>
          Fotoğrafı kaldır
        </button>
      )}
      {file && <PhotoCropper file={file} busy={busy} onCancel={() => setFile(null)} onSave={(img) => save(img, 'Profil fotoğrafın güncellendi')} />}
      {viewing && user.avatar && <PhotoViewer src={user.avatar} name={user.name} onClose={() => setViewing(false)} />}
    </>
  );
}

function Row({ icon, label, value, to, onClick, danger }) {
  const content = (
    <>
      <span className="row-icon" style={{ background: danger ? 'var(--red)' : 'var(--glass2)', color: danger ? '#fff' : 'var(--text)' }}>
        <Sf name={icon} size={16} stroke={2} />
      </span>
      <span style={{ flex: 1, color: danger ? 'var(--red)' : undefined }}>{label}</span>
      {value != null && <span className="sub">{value}</span>}
      <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
    </>
  );
  return to ? (
    <Link to={to} className="list-row">
      {content}
    </Link>
  ) : (
    <button className="list-row" onClick={onClick}>
      {content}
    </button>
  );
}

function NameSheet({ onClose, onSaved }) {
  const { user } = useAuth();
  const [name, setName] = useState(user.name);
  const [error, setError] = useState('');
  const save = async () => {
    try {
      onSaved((await profileApi.rename(name)).user);
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <Sheet title="Ad" action="Vazgeç" onClose={onClose}>
      <input className="input-plain" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-label="Adın" />
      <Alert>{error}</Alert>
      <button className="btn btn-primary" onClick={save}>
        Kaydet
      </button>
    </Sheet>
  );
}

// Yalnizca Apple ile acilan hesap: e-postaya onay kodu gonderir ve kodu alir
function EmailCodeField({ purpose, value, onChange, onError }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    onError('');
    try {
      await profileApi.sendCode(purpose);
      setSent(true);
    } catch (e) {
      onError(e.message);
    }
    setBusy(false);
  };
  return (
    <>
      <div className="sub">{sent ? 'E-postana 6 haneli bir kod gönderdik. Kod 10 dakika geçerli.' : 'Onaylamak için e-postana bir kod göndereceğiz.'}</div>
      {sent && <Field label="E-postadaki kod" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={value} onChange={onChange} />}
      <button type="button" className="btn" disabled={busy} onClick={send}>
        {busy ? 'Gönderiliyor…' : sent ? 'Kodu yeniden gönder' : 'Kodu gönder'}
      </button>
    </>
  );
}

const codeReady = (v) => /^\d{6}$/.test(v.replace(/\s+/g, ''));

// Geri alinamaz: sunucu sifreyi (yalnizca Apple hesabinda e-postaya gelen kodu) kontrol eder
function DeleteSheet({ hasPassword, onClose, onDeleted }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = hasPassword ? value.length > 0 : codeReady(value);
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await profileApi.remove(hasPassword ? { password: value } : { code: value });
      onDeleted();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <Sheet title="Hesap silinsin mi?" action="Vazgeç" onClose={onClose}>
      <div className="sub">Hesabın, alışkanlıkların, geçmişin, oyunların ve arkadaş grubu üyeliğin kalıcı olarak silinir. Bu geri alınamaz. İstersen önce verilerini indir.</div>
      {hasPassword ? (
        <PasswordField label="Onaylamak için şifren" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} />
      ) : (
        <EmailCodeField purpose="delete" value={value} onChange={(e) => setValue(e.target.value)} onError={setError} />
      )}
      <Alert>{error}</Alert>
      <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} disabled={!ready || busy} onClick={remove}>
        {busy ? 'Siliniyor…' : 'Hesabı Kalıcı Olarak Sil'}
      </button>
    </Sheet>
  );
}

function PasswordSheet({ hasPassword, onClose, onSaved }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const save = async () => {
    try {
      await profileApi.changePassword(current, next, code);
      onSaved();
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <Sheet title={hasPassword ? 'Şifreyi değiştir' : 'Şifre belirle'} action="Vazgeç" onClose={onClose}>
      {hasPassword && <PasswordField label="Mevcut şifre" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}
      {/* Yalnizca Apple ile acilan hesap: ilk sifre e-postaya gelen kodla belirlenir */}
      {!hasPassword && <EmailCodeField purpose="set-password" value={code} onChange={(e) => setCode(e.target.value)} onError={setError} />}
      <PasswordField label="Yeni şifre" autoComplete="new-password" placeholder="En az 8 karakter" value={next} onChange={(e) => setNext(e.target.value)} />
      <PasswordField label="Yeni şifre (tekrar)" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      <PasswordRule password={next} confirm={confirm} />
      <Alert>{error}</Alert>
      <button className="btn btn-primary" disabled={!passwordReady(next, confirm) || (!hasPassword && !codeReady(code))} onClick={save}>
        Kaydet
      </button>
    </Sheet>
  );
}

export default function ProfilePage() {
  const { user, logout, updateUser } = useAuth();
  const { prefs, update } = usePrefs();
  const [s, setS] = useState(null);
  const [theme, setTheme] = useState(getThemePref);
  const [sheet, setSheet] = useState(null);
  const [toast, toastView] = useToast({ low: true });

  useEffect(() => {
    profileApi.summary().then(setS).catch(() => {});
  }, []);

  const download = async () => {
    try {
      const data = await profileApi.exportData();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'halka-verilerim.json' });
      a.click();
      URL.revokeObjectURL(url);
      toast('Verilerin indirildi');
    } catch (e) {
      toast(e.message);
    }
  };

  const modulesOn = MODULES.filter(([k]) => prefs[k] !== false).length;
  const calmOn = CALM_MODULES.some((k) => prefs[k] !== false);
  const notifOn = ['notifMorning', 'notifStreak', 'notifEvening', 'notifCircle'].filter((k) => prefs[k]).length;

  return (
    <Screen>
      <BackLink to="/">Bugün</BackLink>
      <h1 className="h1">Profil</h1>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, margin: '6px 0' }}>
        <AvatarPicker user={user} onSaved={updateUser} toast={toast} />
        <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{user.name}</div>
        <div className="sub">{user.email}</div>
        <Link to="/bahce" className="link" style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 36, fontSize: 15 }}>
          {s?.rings ?? 0} gün alışkanlık yaptın
          <Sf name="chevron.right" size={14} stroke={2.2} />
        </Link>
      </div>

      <Link to="/gelisim" className="stat3">
        <span className="mini-stat">
          <b>{s ? `${s.longestStreak} gün` : '—'}</b>
          <span>en uzun seri</span>
        </span>
        <span className="mini-stat">
          <b>{s ? `${Math.round(s.focusMinutes / 60)} sa` : '—'}</b>
          <span>toplam odak</span>
        </span>
        <span className="mini-stat">
          <b>{s?.cravingsPassed ?? '—'}</b>
          <span>kez vazgeçtin</span>
        </span>
      </Link>

      <div className="section-label">HESAP</div>
      <div className="list-card">
        <Row icon="person" label="Ad" value={user.name} onClick={() => setSheet('name')} />
        <Row icon="envelope" label="E-posta" value={user.email} onClick={() => toast('E-posta değişikliği yakında')} />
        <Row icon="lock" label="Şifre" value={s?.hasPassword === false ? 'Yok' : '••••••••'} onClick={() => setSheet('password')} />
        <Row icon="link" label="Bağlı hesaplar" value={s?.appleLinked ? 'Apple' : 'Yok'} onClick={() => toast(s?.appleLinked ? 'Apple ile bağlı' : 'Bağlı hesap yok')} />
      </div>

      <div className="section-label">TERCİHLER</div>
      <div className="list-card">
        <Row icon="list.bullet" label="Alışkanlıklar" value={s?.habitCount} to="/aliskanliklar" />
        {/* Sakinles sekmesi kalkti; araclara buradan da ulasilir */}
        {calmOn && <Row icon="water.waves" label="Sakinleş araçları" to="/sakinles" />}
        <Row icon="square.grid.2x2" label="Uygulamanı düzenle" value={`${modulesOn} bölüm`} to="/moduller" />
        <Row icon="sun.max" label="Görünüm" value={THEMES.find((t) => t.id === theme).label} onClick={() => setSheet('theme')} />
        <Row icon="paintpalette" label="Arka plan paleti" value={paletteLabel(prefs)} onClick={() => setSheet('palette')} />
        <div className="list-row">
          <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
            <Sf name={prefs.sounds === false ? 'speaker.slash' : 'speaker.wave.2'} size={16} stroke={2} />
          </span>
          <span style={{ flex: 1 }}>Sesler</span>
          <Switch
            checked={prefs.sounds !== false}
            label="Sesler"
            onChange={(v) => {
              update({ sounds: v });
              if (v) setTimeout(() => play('done'), 0);
            }}
          />
        </div>
        <Row icon="bell" label="Bildirimler" value={notifOn ? `${notifOn} açık` : 'Kapalı'} to="/bildirimler" />
        <Row icon="square.grid.2x2" label="Widget ve Kilit Ekranı" to="/widget" />
        <Row icon="lightbulb" label="Uygulama tanıtımı" to="/baslangic?bolum=tanitim" />
      </div>

      <div className="section-label">VERİ</div>
      <div className="list-card">
        <Row icon="arrow.down.to.line" label="Verilerimi indir" onClick={download} />
        <Row icon="rectangle.portrait.and.arrow.right" label="Çıkış Yap" onClick={() => setSheet('logout')} />
        <Row icon="hand.raised" label="Gizlilik Politikası" onClick={() => toast('Gizlilik politikası yakında burada')} />
        <Row icon="trash" label="Hesabı Sil" danger onClick={() => setSheet('delete')} />
      </div>
      <div className="small" style={{ textAlign: 'center' }}>
        Halka · sürüm 1.0
      </div>

      {sheet === 'palette' && <PaletteSheet onClose={() => setSheet(null)} />}
      {sheet === 'theme' && (
        <Sheet title="Görünüm" onClose={() => setSheet(null)}>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            {THEMES.map((t) => (
              <button
                key={t.id}
                className="list-row"
                aria-pressed={theme === t.id}
                onClick={() => {
                  setThemePref(t.id);
                  setTheme(t.id);
                }}
              >
                <span style={{ flex: 1 }}>{t.label}</span>
                <span className="check">
                  <Sf name="checkmark" size={18} stroke={2.4} />
                </span>
              </button>
            ))}
          </div>
          <div className="small">“Sistemle aynı” seçiliyken telefonunun aydınlık / karanlık ayarı kullanılır.</div>
        </Sheet>
      )}
      {sheet === 'name' && (
        <NameSheet
          onClose={() => setSheet(null)}
          onSaved={(u) => {
            updateUser(u);
            setSheet(null);
            toast('Adın güncellendi');
          }}
        />
      )}
      {sheet === 'password' && (
        <PasswordSheet
          hasPassword={s?.hasPassword !== false}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            setS((x) => ({ ...x, hasPassword: true }));
            toast('Şifren güncellendi');
          }}
        />
      )}
      {sheet === 'logout' && (
        <Sheet title="Çıkış yapılsın mı?" action="Vazgeç" onClose={() => setSheet(null)}>
          <div className="sub">Verilerin hesabında kalır; tekrar giriş yaptığında hepsini görürsün.</div>
          <button className="btn btn-primary" onClick={logout}>
            Çıkış Yap
          </button>
        </Sheet>
      )}
      {sheet === 'delete' && (
        <DeleteSheet hasPassword={s?.hasPassword !== false} onClose={() => setSheet(null)} onDeleted={logout} />
      )}
      {toastView}
    </Screen>
  );
}
