import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { profileApi } from '../../core/api.js';
import { useAuth } from '../../core/AuthContext.jsx';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { getThemePref, setThemePref } from '../../core/theme.js';
import { Alert, Field, PasswordField, PasswordRule, Screen, Sheet, Switch, passwordReady, useToast } from '../../ui/components.jsx';
import { play } from '../../core/sound.js';
import { Sf } from '../../ui/sf.jsx';
import { PhotoCropper, PhotoViewer } from '../../ui/photo.jsx';
import PaletteSheet, { paletteLabel } from '../appearance/PaletteSheet.jsx';
import { EmailCodeField, codeReady } from './EmailCodeField.jsx';
import PageHeader from '../tabs/PageHeader.jsx';
import { NOTIF_KEYS } from './notifTypes.js';
import TwoFactorSheet from './TwoFactorSheet.jsx';
import EmailSheet from './EmailSheet.jsx';

// Henuz yapilmayan, planlanan ozellikler (Profil > Gelecekte planlananlar)
const PLANNED = [
  { icon: 'water.waves', title: 'Canım Çekiyor widget’ı', text: 'Telefonun ana ekranından tek dokunuşla nefes egzersizi.' },
  { icon: 'clock', title: 'Akıllı saat entegrasyonu', text: 'Alışkanlıklarını saatinden işaretle, hatırlatmaları bileğinde gör.' },
  { icon: 'heart', title: 'Sağlık entegrasyonu', text: 'Adım, uyku ve hareket verilerin alışkanlıklarına otomatik işlensin.' },
  { icon: 'iphone.slash', title: 'Ekran süresi bağlama', text: 'Seçtiğin uygulama açılmadan önce 5 saniye durup düşünürsün. Uygulamanın kaç kez açılıp kapandığı istatistiğe girer.' },
];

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
  const [removing, setRemoving] = useState(false); // kaldirma onayi acik mi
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
        <button className="text-btn" style={{ fontSize: 14, minHeight: 44, color: 'var(--sub)' }} disabled={busy} onClick={() => setRemoving(true)}>
          Fotoğrafı kaldır
        </button>
      )}
      {removing && (
        <Sheet title="Profil fotoğrafın kaldırılsın mı?" action="Vazgeç" onClose={() => setRemoving(false)}>
          <div className="sub">Fotoğrafın silinir, yerine adının baş harfi görünür. İstersen sonra yeni bir fotoğraf ekleyebilirsin.</div>
          <button
            className="btn"
            style={{ background: 'var(--red)', color: '#fff' }}
            disabled={busy}
            onClick={async () => {
              await save(null, 'Profil fotoğrafı kaldırıldı');
              setRemoving(false);
            }}
          >
            {busy ? 'Kaldırılıyor…' : 'Fotoğrafı Kaldır'}
          </button>
        </Sheet>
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
      {value != null && (
        <span className="sub" style={{ minWidth: 0, maxWidth: '55%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {value}
        </span>
      )}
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
  const [busy, setBusy] = useState(false);
  const trimmed = name.trim();
  const ready = trimmed.length > 0 && trimmed !== user.name;
  const save = async (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      onSaved((await profileApi.rename(trimmed)).user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Sheet title="Ad" action="Vazgeç" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'contents' }}>
        <input className="input-plain" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-label="Adın" autoComplete="name" />
        <Alert>{error}</Alert>
        <button type="submit" className="btn btn-primary" disabled={!ready || busy}>
          {busy ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </form>
    </Sheet>
  );
}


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
  const [busy, setBusy] = useState(false);
  const ready = passwordReady(next, confirm) && (hasPassword ? current.length > 0 : codeReady(code));
  const save = async (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await profileApi.changePassword(current, next, code);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Sheet title={hasPassword ? 'Şifreyi değiştir' : 'Şifre belirle'} action="Vazgeç" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'contents' }}>
        {hasPassword && <PasswordField label="Mevcut şifre" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}
        {/* Yalnizca Apple ile acilan hesap: ilk sifre e-postaya gelen kodla belirlenir */}
        {!hasPassword && <EmailCodeField purpose="set-password" value={code} onChange={(e) => setCode(e.target.value)} onError={setError} />}
        <PasswordField label="Yeni şifre" autoComplete="new-password" placeholder="En az 8 karakter" value={next} onChange={(e) => setNext(e.target.value)} />
        <PasswordField label="Yeni şifre (tekrar)" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <PasswordRule password={next} confirm={confirm} />
        <Alert>{error}</Alert>
        <button type="submit" className="btn btn-primary" disabled={!ready || busy}>
          {busy ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </form>
    </Sheet>
  );
}

// Geri alinamaz: hesap, gruplar ve ayarlar kalir; kisisel kayitlar silinir. Sunucu sifreyi ya da kodu kontrol eder.
function ResetSheet({ hasPassword, onClose }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = hasPassword ? value.length > 0 : codeReady(value);
  const reset = async () => {
    setBusy(true);
    setError('');
    try {
      await profileApi.resetData(hasPassword ? { password: value } : { code: value });
      // Bellekteki ve ekrandaki eski kayitlar kalmasin diye uygulama bastan yuklenir
      window.location.assign('/');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <Sheet title="Verilerin sıfırlansın mı?" action="Vazgeç" onClose={onClose}>
      <div className="sub">
        Alışkanlıkların ve kategorilerin, işaretleme geçmişin ve serilerin, gün notların, "canım çekiyor" kayıtların, odak seansların ve testlerin, hatırlatıcıların kalıcı olarak silinir. Bu geri alınamaz.
      </div>
      <div className="sub">Hesabın, arkadaş grupların, sınıfların, paketlerin ve ayarların kalır. İstersen önce verilerini indir.</div>
      {hasPassword ? (
        <PasswordField label="Onaylamak için şifren" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} />
      ) : (
        <EmailCodeField purpose="reset" value={value} onChange={(e) => setValue(e.target.value)} onError={setError} />
      )}
      <Alert>{error}</Alert>
      <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} disabled={!ready || busy} onClick={reset}>
        {busy ? 'Sıfırlanıyor…' : 'Verilerimi Sıfırla'}
      </button>
    </Sheet>
  );
}

export default function ProfilePage() {
  const { user, logout, updateUser } = useAuth();
  const { prefs, update } = usePrefs();
  const [s, setS] = useState(null);
  const [totp, setTotp] = useState(null); // dogrulama uygulamasi bagli mi (null: bilinmiyor)
  const [theme, setTheme] = useState(getThemePref);
  const [sheet, setSheet] = useState(null);
  const [toast, toastView] = useToast();

  useEffect(() => {
    profileApi.summary().then(setS).catch(() => {});
    // Hata olursa satir "—" gosterir; sheet acilinca durum yine dogru yazar
    profileApi
      .twoFactor()
      .then((r) => setTotp(r.totp))
      .catch(() => {});
  }, []);

  const [downloading, setDownloading] = useState(false);
  const download = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const data = await profileApi.exportData();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'halka-verilerim.json' });
      a.click();
      URL.revokeObjectURL(url);
      toast('Verilerin indirildi');
    } catch (e) {
      toast(e.message);
    } finally {
      setDownloading(false);
    }
  };

  const notifOn = NOTIF_KEYS.filter((k) => prefs[k]).length;

  return (
    <Screen>
      <PageHeader title="Profil" profile={false} />

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, margin: '6px 0' }}>
        <AvatarPicker user={user} onSaved={updateUser} toast={toast} />
        <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6, maxWidth: '100%', overflowWrap: 'anywhere', textAlign: 'center' }}>{user.name}</div>
        <div className="sub" style={{ maxWidth: '100%', overflowWrap: 'anywhere', textAlign: 'center' }}>{user.email}</div>
        <Link to="/bahce" className="link" style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 36, fontSize: 15 }}>
          {s?.rings ?? 0} gün alışkanlık yaptın
          <Sf name="chevron.right" size={14} stroke={2.2} />
        </Link>
      </div>

      <Link to="/gelisim" className="stat3" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <span className="mini-stat">
          <b>{s ? `${s.longestStreak} gün` : '—'}</b>
          <span>en uzun seri</span>
        </span>
        <span className="mini-stat">
          <b>{s ? `${Math.round(s.focusMinutes / 60)} sa` : '—'}</b>
          <span>toplam odak</span>
        </span>
      </Link>

      <div className="list-card">
        <Row icon="list.bullet" label="Alışkanlıklar" value={s?.habitCount} to="/aliskanliklar" />
      </div>

      <div className="section-label">HESAP</div>
      <div className="list-card">
        <Row icon="person" label="Ad" value={user.name} onClick={() => setSheet('name')} />
        <Row icon="envelope" label="E-posta" value={user.email} onClick={() => setSheet('email')} />
        <Row icon="lock" label="Şifre" value={s?.hasPassword === false ? 'Yok' : '••••••••'} onClick={() => setSheet('password')} />
        <Row icon="shield" label="İki adımlı giriş" value={totp == null ? '—' : totp ? 'E-posta + uygulama' : 'E-posta'} onClick={() => setSheet('2fa')} />
      </div>

      <div className="section-label">GÖRÜNÜM VE SES</div>
      <div className="list-card">
        <Row icon="sun.max" label="Görünüm" value={THEMES.find((t) => t.id === theme).label} onClick={() => setSheet('theme')} />
        <div className="list-row">
          <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
            <Sf name="sparkles" size={16} stroke={2} />
          </span>
          <span style={{ flex: 1 }}>Cam efekti</span>
          <Switch checked={Boolean(prefs.glass)} label="Cam efekti" onChange={(v) => update({ glass: v })} />
        </div>
        {prefs.glass && <Row icon="paintpalette" label="Renk paleti" value={paletteLabel(prefs)} onClick={() => setSheet('palette')} />}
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
      </div>

      <div className="section-label">UYGULAMA</div>
      <div className="list-card">
        <Row icon="bell" label="Bildirimler" value={notifOn ? `${notifOn} açık` : 'Kapalı'} to="/bildirimler" />
        <Row icon="lightbulb" label="Uygulama tanıtımı" to="/rehber" />
        <Row icon="star" label="Paketler" to="/paketler" />
      </div>

      <div className="section-label">GELECEKTE PLANLANANLAR</div>
      <div className="list-card">
        {PLANNED.map((x) => (
          <div key={x.title} className="list-row" style={{ alignItems: 'flex-start', cursor: 'default' }}>
            <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
              <Sf name={x.icon} size={16} stroke={2} />
            </span>
            <span style={{ flex: 1, padding: '2px 0' }}>
              <span style={{ display: 'block' }}>{x.title}</span>
              <span className="small">{x.text}</span>
            </span>
            <span className="small" style={{ flex: 'none' }}>Yakında</span>
          </div>
        ))}
      </div>

      <div className="section-label">VERİ</div>
      <div className="list-card">
        <Row icon="arrow.down.to.line" label="Verilerimi indir" value={downloading ? 'Hazırlanıyor…' : null} onClick={download} />
        <Row icon="archivebox" label="Verilerimi sıfırla" danger onClick={() => setSheet('reset')} />
        <Row icon="trash" label="Hesabı Sil" danger onClick={() => setSheet('delete')} />
      </div>

      <div className="section-label">YASAL</div>
      <div className="list-card">
        <Row icon="hand.raised" label="Gizlilik Politikası" to="/gizlilik" />
        <Row icon="book" label="KVKK Aydınlatma Metni" to="/kvkk" />
      </div>

      <div className="list-card">
        <Row icon="rectangle.portrait.and.arrow.right" label="Çıkış Yap" onClick={() => setSheet('logout')} />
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
      {sheet === 'email' && (
        <EmailSheet
          currentEmail={user.email}
          hasPassword={s?.hasPassword !== false}
          onClose={() => setSheet(null)}
          onSaved={(u) => {
            updateUser(u);
            setSheet(null);
            toast('E-posta adresin güncellendi');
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
      {sheet === '2fa' && (
        <TwoFactorSheet
          totp={Boolean(totp)}
          onClose={() => setSheet(null)}
          onChanged={(on) => {
            setTotp(on);
            toast(on ? 'Doğrulama uygulaması bağlandı' : 'Doğrulama uygulaması kaldırıldı');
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
      {sheet === 'reset' && <ResetSheet hasPassword={s?.hasPassword !== false} onClose={() => setSheet(null)} />}
      {sheet === 'delete' && (
        <DeleteSheet hasPassword={s?.hasPassword !== false} onClose={() => setSheet(null)} onDeleted={logout} />
      )}
      {toastView}
    </Screen>
  );
}
