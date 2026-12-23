import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { profileApi } from '../../core/api.js';
import { useAuth } from '../../core/AuthContext.jsx';
import { pushPermission, syncPush } from '../../core/push.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { getThemePref, setThemePref } from '../../core/theme.js';
import { getFlow, isMotionReduced, setFlow } from '../../core/flowGlow.js';
import { isIosApp } from '../../core/screenTime.js';
import { Alert, ConfirmSheet, Field, PasswordField, PasswordRule, Screen, Sheet, Switch, passwordReady, useToast } from '../../ui/components.jsx';
import { play } from '../../core/sound.js';
import { Sf } from '../../ui/sf.jsx';
import { PhotoCropper, PhotoViewer } from '../../ui/photo.jsx';
import PaletteSheet, { paletteLabel } from '../appearance/PaletteSheet.jsx';
import { EmailCodeField, codeReady } from './EmailCodeField.jsx';
import PageHeader from '../tabs/PageHeader.jsx';
import { NOTIF_KEYS } from './notifTypes.js';
import TwoFactorSheet from './TwoFactorSheet.jsx';
import EmailSheet from './EmailSheet.jsx';
import { saveFile, saveMessage } from '../../core/saveFile.js';
import BlockedSheet from '../safety/BlockedSheet.jsx';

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
  // inline: hata onay penceresinde kalsin diye firlatilir (ConfirmSheet, UI-07)
  const save = async (image, message, { inline = false } = {}) => {
    setBusy(true);
    try {
      const { user: u } = await profileApi.setAvatar(image);
      onSaved(u);
      setFile(null);
      toast(message);
    } catch (e) {
      if (inline) throw e;
      toast.error(e.message || 'Fotoğraf yüklenemedi.');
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
        <button className="text-btn" style={{ fontSize: 'var(--fs-14)', minHeight: 44, color: 'var(--sub)' }} disabled={busy} onClick={() => setRemoving(true)}>
          Fotoğrafı kaldır
        </button>
      )}
      {removing && (
        <ConfirmSheet
          title="Profil fotoğrafın kaldırılsın mı?"
          text="Fotoğrafın silinir, yerine adının baş harfi görünür. İstersen sonra yeni bir fotoğraf ekleyebilirsin."
          button="Fotoğrafı Kaldır"
          busyLabel="Kaldırılıyor…"
          onYes={async () => {
            await save(null, 'Profil fotoğrafı kaldırıldı', { inline: true });
            setRemoving(false);
          }}
          onClose={() => setRemoving(false)}
        />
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
      <span style={{ flex: value != null ? 'none' : 1, whiteSpace: 'nowrap', color: danger ? 'var(--red-text)' : undefined }}>{label}</span>
      {value != null && (
        <span className="sub" style={{ flex: 1, minWidth: 0, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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
// Yedek alma pencerenin icinde (UI-09): silmeden once tek dokunusla verileri indirir
function BackupButton({ download, downloading }) {
  return (
    <button className="btn btn-soft" disabled={downloading} onClick={download}>
      {downloading ? 'Hazırlanıyor…' : 'Önce verilerimi indir'}
    </button>
  );
}

function DeleteSheet({ hasPassword, backup, onClose, onDeleted }) {
  const [value, setValue] = useState('');
  const [codeError, setCodeError] = useState(''); // kod gonderilemedi; silme hatasi ConfirmSheet'te
  const ready = hasPassword ? value.length > 0 : codeReady(value);
  return (
    <ConfirmSheet
      title="Hesap silinsin mi?"
      text="Hesabın, alışkanlıkların, geçmişin, oyunların ve arkadaş grubu üyeliğin kalıcı olarak silinir. Bu geri alınamaz."
      button="Hesabı Kalıcı Olarak Sil"
      disabled={!ready}
      onYes={async () => {
        await profileApi.remove(hasPassword ? { password: value } : { code: value });
        onDeleted();
      }}
      onClose={onClose}
    >
      <BackupButton {...backup} />
      {hasPassword ? (
        <PasswordField label="Onaylamak için şifren" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} />
      ) : (
        <EmailCodeField purpose="delete" value={value} onChange={(e) => setValue(e.target.value)} onError={setCodeError} />
      )}
      <Alert>{codeError}</Alert>
    </ConfirmSheet>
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
      // Sunucu butun bildirim aboneliklerini sildi; bu cihaz yeniden baglanir. Olmazsa sonraki acilista baglanir.
      syncPush().catch(() => {});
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
function ResetSheet({ hasPassword, backup, onClose }) {
  const [value, setValue] = useState('');
  const [codeError, setCodeError] = useState(''); // kod gonderilemedi; sifirlama hatasi ConfirmSheet'te
  const ready = hasPassword ? value.length > 0 : codeReady(value);
  return (
    <ConfirmSheet
      title="Verilerin sıfırlansın mı?"
      text={'Alışkanlıkların ve kategorilerin, işaretleme geçmişin ve serilerin, gün notların, "canım çekiyor" kayıtların, odak seansların ve testlerin, hatırlatıcıların kalıcı olarak silinir. Bu geri alınamaz.'}
      button="Verilerimi Sıfırla"
      busyLabel="Sıfırlanıyor…"
      disabled={!ready}
      onYes={async () => {
        await profileApi.resetData(hasPassword ? { password: value } : { code: value });
        // Bellekteki ve ekrandaki eski kayitlar kalmasin diye uygulama bastan yuklenir
        window.location.assign('/');
      }}
      onClose={onClose}
    >
      <div className="sub">Hesabın, arkadaş grupların, sınıfların, paketlerin ve ayarların kalır.</div>
      <BackupButton {...backup} />
      {hasPassword ? (
        <PasswordField label="Onaylamak için şifren" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} />
      ) : (
        <EmailCodeField purpose="reset" value={value} onChange={(e) => setValue(e.target.value)} onError={setCodeError} />
      )}
      <Alert>{codeError}</Alert>
    </ConfirmSheet>
  );
}

export default function ProfilePage() {
  const { user, logout, updateUser } = useAuth();
  const { prefs, update } = usePrefs();
  const [s, setS] = useState(null);
  const [sError, setSError] = useState(false); // ozet gelmediyse 0 degil '—' ve yeniden dene gorunur
  const [totp, setTotp] = useState(null); // dogrulama uygulamasi bagli mi (null: bilinmiyor)
  const [totpError, setTotpError] = useState('');
  // Durum alinamazsa "Yok" denmez: satir "—", pencere "Tekrar dene" gosterir (UI-06, UX-703)
  const loadTotp = () => {
    setTotpError('');
    return profileApi
      .twoFactor()
      .then((r) => setTotp(r.totp))
      .catch((e) => setTotpError(e.message));
  };
  const [theme, setTheme] = useState(getThemePref);
  const [flow, setFlowOn] = useState(getFlow);
  const [sheet, setSheet] = useState(null);
  const [toast, toastView] = useToast();

  useEffect(() => {
    profileApi.summary().then(setS).catch(() => setSError(true));
    loadTotp();
  }, []);

  const [downloading, setDownloading] = useState(false);
  const download = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const data = await profileApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      // Basari yalnizca dosya gercekten kaydedildiyse ya da indirme basladiysa soylenir (UI-07)
      const msg = saveMessage(await saveFile('halka-verilerim.json', blob), 'Verilerin');
      if (msg) toast(msg);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDownloading(false);
    }
  };

  const notifOn = NOTIF_KEYS.filter((k) => prefs[k]).length;

  return (
    <Screen>
      <PageHeader title="Profil" profile={false} />

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, margin: '8px 0' }}>
        <AvatarPicker user={user} onSaved={updateUser} toast={toast} />
        <div style={{ fontSize: 'var(--fs-24)', fontWeight: 800, marginTop: 8, maxWidth: '100%', overflowWrap: 'anywhere', textAlign: 'center' }}>{user.name}</div>
        <div className="sub" style={{ maxWidth: '100%', overflowWrap: 'anywhere', textAlign: 'center' }}>{user.email}</div>
        <Link to="/bahce" className="link" style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 36, fontSize: 'var(--fs-16)' }}>
          {s ? s.rings : '—'} gün alışkanlık yaptın
          <Sf name="chevron.right" size={14} stroke={2.2} />
        </Link>
      </div>

      {sError && !s && (
        <div className="small" role="alert" style={{ textAlign: 'center' }}>
          Özetin yüklenemedi.{' '}
          <button
            className="nav-btn"
            style={{ fontSize: 'var(--fs-14)' }}
            onClick={() => {
              setSError(false);
              profileApi.summary().then(setS).catch(() => setSError(true));
            }}
          >
            Tekrar dene
          </button>
        </div>
      )}

      <div className="list-card">
        <Row icon="list.bullet" label="Alışkanlıklar" value={s?.habitCount} to="/aliskanliklar" />
      </div>

      <div className="section-label">HESAP</div>
      <div className="list-card">
        <Row icon="person" label="Ad" value={user.name} onClick={() => setSheet('name')} />
        <Row icon="envelope" label="E-posta" value={user.email} onClick={() => setSheet('email')} />
        <Row icon="lock" label="Şifre" value={s?.hasPassword === false ? 'Yok' : '••••••••'} onClick={() => setSheet('password')} />
        <Row icon="shield" label="İki adımlı giriş" value={totp == null ? '—' : totp ? 'Uygulamalı' : 'E-posta'} onClick={() => setSheet('2fa')} />
        <Row icon="hand.raised" label="Engellenenler" onClick={() => setSheet('blocked')} />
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
        {prefs.glass && (
          <div className="list-row">
            <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
              <Sf name="water.waves" size={16} stroke={2} />
            </span>
            <span style={{ flex: 1 }}>
              Sıvı cam ve hareketli zemin
              {isMotionReduced() && <span className="small" style={{ display: 'block' }}>Telefonunda hareketi azaltma açık, renkler sabit duruyor.</span>}
            </span>
            <Switch
              checked={flow}
              label="Sıvı cam ve hareketli zemin"
              onChange={(v) => {
                setFlow(v);
                setFlowOn(v);
              }}
            />
          </div>
        )}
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
        <Row icon="bell" label="Bildirimler" value={!notifOn ? 'Kapalı' : pushPermission() === 'granted' ? `${notifOn} açık` : 'İzin verilmedi'} to="/bildirimler" />
        <Row icon="lightbulb" label="Uygulama tanıtımı" to="/rehber" />
        {!isIosApp && (
          <>
            <Row icon="star" label="Paketler" to="/paketler" />
            <Row icon="sparkles" label="Gelecekte planlananlar" to="/planlananlar" />
          </>
        )}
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
        <Row icon="list.bullet" label="Kullanım Koşulları" to="/kosullar" />
      </div>

      <div className="list-card">
        <Row icon="rectangle.portrait.and.arrow.right" label="Çıkış Yap" onClick={() => setSheet('logout')} />
      </div>
      <div className="small" style={{ textAlign: 'center' }}>
        Halka · sürüm 1.0
      </div>

      {sheet === 'blocked' && <BlockedSheet onClose={() => setSheet(null)} />}
      {sheet === 'palette' && <PaletteSheet onClose={() => setSheet(null)} />}
      {sheet === 'theme' && (
        <Sheet title="Görünüm" action="Bitti" onClose={() => setSheet(null)}>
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
          totp={totp}
          hasPassword={s?.hasPassword !== false}
          error={totpError}
          onRetry={loadTotp}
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
      {sheet === 'reset' && <ResetSheet hasPassword={s?.hasPassword !== false} backup={{ download, downloading }} onClose={() => setSheet(null)} />}
      {sheet === 'delete' && (
        <DeleteSheet hasPassword={s?.hasPassword !== false} backup={{ download, downloading }} onClose={() => setSheet(null)} onDeleted={logout} />
      )}
      {toastView}
    </Screen>
  );
}
