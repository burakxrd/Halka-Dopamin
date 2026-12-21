import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { CheckIcon, ChevronLeftIcon, EyeIcon, EyeSlashIcon, LockIcon } from './icons.jsx';
import { GlowBackground } from './glass.jsx';

export const PASSWORD_MIN = 8;

// halka logosu: zincir halkalarindan "h". Tek renk, yazi rengini alir (aydinlikta siyah, koyuda beyaz), arkasi saydam.
// size: yukseklik
export const LogoMark = ({ size = 74, label = 'halka' }) => (
  <svg
    width={(size * 672) / 788}
    height={size}
    viewBox="176 118 672 788"
    fill="currentColor"
    style={{ flex: 'none' }}
    {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
  >
    <path d="M312 628A136 136 0 0 1 176 492V254A136 136 0 0 1 448 254V420.3A176 176 0 0 0 352 360.6V254A40 40 0 0 0 272 254V492A40 40 0 0 0 312 532Z" />
    <path d="M312 396A136 136 0 0 1 447.6 522A248 248 0 0 1 848 718V858A48 48 0 0 1 752 858V718A152 152 0 0 0 448 718V770A136 136 0 0 1 176 770V603.7A176 176 0 0 0 272 663.4V770A40 40 0 0 0 352 770V532A40 40 0 0 0 312 492Z" />
  </svg>
);

export const Splash = () => (
  <>
    <GlowBackground />
    <div className="splash" role="status" aria-label="Yükleniyor">
      <LogoMark size={104} />
      <div style={{ animationDelay: '.12s' }}>halka</div>
    </div>
  </>
);

// Butun ekranlar cam dilde: arkada renkli isiklar (GlowBackground). glass={false} duz zemin ister.
export function Screen({ children, className = '', glass = true }) {
  return (
    <div className={`screen ${glass ? 'glass-screen' : ''}`}>
      {glass && <GlowBackground />}
      <div className={`scroll ${className}`}>{children}</div>
      {!glass && <div className="top-fade" aria-hidden="true" />}
    </div>
  );
}

// onClick: gelinen sayfaya gecmisten donmek icin (to yalnizca yedek adres olur)
export const BackLink = ({ to = '/giris', children = 'Giriş', onClick }) => (
  <Link to={to} className="back" onClick={onClick}>
    <ChevronLeftIcon />
    {children}
  </Link>
);

// Acilip kapanan hata yazisi: yuksekligi yumusakca degisir, altindakiler sicramaz.
// Hep ekranda durur (ekran okuyucu degisikligi duyurur). gap: icinde durdugu kutunun araligi; kapaliyken bosluk birakmaz
export function Reveal({ children, gap = 8, id }) {
  const [last, setLast] = useState(children);
  if (children && children !== last) setLast(children); // kapanirken yazi hemen kaybolmasin
  return (
    <div id={id} className={`reveal ${children ? 'open' : ''}`} style={{ '--gap': `${gap}px` }} role="alert">
      <div>{children || last}</div>
    </div>
  );
}

// error verilirse (bos da olsa) alanin altinda hata yazisina yer acilir
export function Field({ label, icon, trailing, error, ...inputProps }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={`input ${error ? 'bad' : ''}`}>
        {icon && <span style={{ display: 'flex' }}>{icon}</span>}
        <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...inputProps} />
        {trailing}
      </div>
      {error !== undefined && <Reveal id={`${id}-error`}>{error}</Reveal>}
    </div>
  );
}

export function PasswordField({ label = 'Şifre', withIcon = true, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      label={label}
      icon={withIcon && <LockIcon />}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          className="icon-btn"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Şifreyi gizle' : 'Şifreyi göster'}
        >
          {visible ? <EyeSlashIcon /> : <EyeIcon />}
        </button>
      }
      {...props}
    />
  );
}

// confirm verilirse "tekrar" alaninin ayni olup olmadigini da gosterir
export const PasswordRule = ({ password, confirm }) => (
  <>
    <div className={`rule ${password.length >= PASSWORD_MIN ? 'ok' : ''}`}>
      <CheckIcon />
      En az {PASSWORD_MIN} karakter
    </div>
    {confirm !== undefined && (
      <div className={`rule ${confirm && confirm === password ? 'ok' : ''}`}>
        <CheckIcon />
        Şifreler aynı
      </div>
    )}
  </>
);

// Yeni sifre belirlenen her formda: en az PASSWORD_MIN karakter ve iki alan ayni
export const passwordReady = (password, confirm) => password.length >= PASSWORD_MIN && password === confirm;

// Baglanti koparsa ustte sakin bir uyari
export function OfflineBanner() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (online) return null;
  return (
    <div className="offline" role="status">
      <b>Çevrimdışısın.</b> Bağlantı gelince kaldığın yerden devam edebilirsin.
    </div>
  );
}

// Yuklenirken yer tutucu bloklar
export const Skeleton = ({ height = 72, count = 1 }) =>
  Array.from({ length: count }, (_, i) => <div key={i} className="skeleton" style={{ height }} aria-hidden="true" />);

// Alttan acilan pencere (iOS sheet)
// Sayfanin en ust katmaninda cizilir (portal): cam kartlar kendi katmanini olusturdugu icin
// kartin icinde acilan pencere alt menunun ya da baska kartlarin altinda kalmasin.
// dim={false}: arka karartilmaz ve sayfa kullanilabilir kalir (degisiklik ustte canli gorulsun)
// action: ust sagdaki dugmenin adi. Varsayilan "Kapat"; girdi tutan pencere kaydetmeden kapaniyorsa "Vazgec",
// "Bitti" yalnizca degisiklikler zaten kaydediliyorsa (UI-05).
// onAction: ust sagdaki dugme kapatmak yerine baska is yapacaksa (or. "Geri"); arka plana dokunmak yine kapatir
export function Sheet({ title, action = 'Kapat', onClose, onAction, children, dim = true }) {
  // Basili tutunca acilan pencerede parmak kalkinca gelen tiklama arka plana duser ve pencereyi hemen kapatirdi:
  // yalnizca dokunusu da arka planda baslayan (ya da klavyeden gelen, detail 0) tiklama kapatir.
  const pressed = useRef(false);
  return createPortal(
    <div className={`sheet-layer ${dim ? '' : 'no-dim'}`}>
      {dim && (
        <button
          className="sheet-scrim"
          aria-label="Kapat"
          onPointerDown={() => (pressed.current = true)}
          onClick={(e) => {
            if (!pressed.current && e.detail !== 0) return;
            pressed.current = false;
            onClose();
          }}
        />
      )}
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grabber" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ fontSize: 'var(--fs-20)', fontWeight: 600, flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{title}</div>
          <button className="nav-btn" style={{ fontWeight: 600 }} onClick={onAction ?? onClose}>
            {action}
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const TOAST_MS = 4000;
const UNDO_TOAST_MS = 8000; // "Geri Al" en az 8 sn kalir (UI-07)

// 4 saniyelik bildirim (Geri Al varsa 8); istenirse "Geri Al" dugmesiyle. Kullanim: const [toast, toastView] = useToast();
export function useToast() {
  const [state, setState] = useState(null);
  const timer = useRef();
  const held = useRef(false); // parmak ya da odak bildirimin ustundeyken sure islemez (UI-07)
  useEffect(() => () => clearTimeout(timer.current), []);

  const arm = (ms) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => !held.current && setState(null), ms);
  };
  const show = (msg, undo) => {
    setState({ msg, undo, key: Date.now() });
    arm(undo ? UNDO_TOAST_MS : TOAST_MS);
  };
  const hold = () => {
    held.current = true;
    clearTimeout(timer.current);
  };
  const release = () => {
    held.current = false;
    if (!state?.error) arm(TOAST_MS);
  };
  // Hata kendiliginden kaybolmaz: kullanici "Kapat"a basana ya da yeni bir bildirim gelene kadar durur (UI-07)
  show.error = (msg) => {
    clearTimeout(timer.current);
    setState({ msg, error: true, key: Date.now() });
  };
  const dismiss = () => {
    clearTimeout(timer.current);
    held.current = false;
    setState(null);
  };

  // Canli bolge hep ekranda durur (bos); yeni mesaj sonradan eklenince ekran okuyucu okur
  const view = (
    <div role="status" className="toast-live">
      {state && (
        <div key={state.key} className="toast" onPointerEnter={hold} onPointerLeave={release} onFocus={hold} onBlur={release}>
          <span>{state.msg}</span>
          {state.undo && (
            <button
              onClick={() => {
                dismiss();
                state.undo();
              }}
            >
              Geri Al
            </button>
          )}
          {state.error && <button onClick={dismiss}>Kapat</button>}
        </div>
      )}
    </div>
  );
  return [show, view];
}

// iOS tarzi acik/kapali anahtar
export const Switch = ({ checked, onChange, label }) => (
  <button type="button" role="switch" className="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}>
    <span />
  </button>
);

export const Alert = ({ children }) =>
  children ? (
    <div className="alert" role="alert">
      {children}
    </div>
  ) : null;

// Yikici islem onayi, tek yol (UI-05, UI-09). title soru, text neyin kaybolacagini adiyla soyler;
// children yedek alma gibi satir ici ek islem icin. onYes basarisiz olursa hata pencerede kalir,
// dugme mesgulken ikinci dokunus yok sayilir (UI-07).
// disabled: onay icin gereken alan (sifre, kod) bos; nedeni children'daki alanin etiketinde yazar
export function ConfirmSheet({ title, text, button, busyLabel = 'Siliniyor…', disabled = false, onYes, onClose, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const yes = async () => {
    if (busy || disabled) return;
    setBusy(true);
    setError('');
    try {
      await onYes();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={title} action="Vazgeç" onClose={onClose}>
      <div className="sub" style={{ overflowWrap: 'anywhere' }}>
        {text}
      </div>
      {children}
      <Alert>{error}</Alert>
      <button className="btn btn-danger" disabled={busy || disabled} onClick={yes}>
        {busy ? busyLabel : button}
      </button>
    </Sheet>
  );
}
