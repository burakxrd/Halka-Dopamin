import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AppleLogo, CheckIcon, ChevronLeftIcon, EyeIcon, EyeSlashIcon, LockIcon } from './icons.jsx';
import { GlowBackground } from './glass.jsx';

export const PASSWORD_MIN = 8;

// halka logosu. `knockout`: acilis ekranindaki gibi kesisimde arka plan renginde bosluk birakir.
export function LogoMark({ size = 74, knockout = false }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" role="img" aria-label="halka">
      <defs>
        <linearGradient id={id} x1="0" y1="10" x2="0" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#C47BE0" />
          <stop offset=".5" stopColor="#FF6680" />
          <stop offset="1" stopColor="#FFA057" />
        </linearGradient>
      </defs>
      <rect x="16" y="12.9" width="9.4" height="20.4" rx="4.7" stroke={`url(#${id})`} strokeWidth="6" />
      {knockout && <path d="M26.1 44V29.5" style={{ stroke: 'var(--bg)' }} strokeWidth="9.5" strokeLinecap="round" />}
      <path
        d="M16 40V46.3a5.05 5.05 0 0 0 10.1 0V29.5M26.1 41C26.1 37 30.5 33.7 36.8 33.7C43.1 33.7 47.5 36.5 47.5 41V51.3"
        style={{ stroke: 'var(--logo-stroke)' }}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const LogoRing = () => (
  <div className="logo-ring">
    <LogoMark />
  </div>
);

export const Splash = () => (
  <div className="splash" role="status" aria-label="Yükleniyor">
    <LogoMark size={112} knockout />
    <div style={{ animationDelay: '.12s' }}>halka</div>
  </div>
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

export const BackLink = ({ to = '/giris', children = 'Giriş' }) => (
  <Link to={to} className="back">
    <ChevronLeftIcon />
    {children}
  </Link>
);

export function Field({ label, icon, trailing, ...inputProps }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input">
        {icon && <span style={{ display: 'flex' }}>{icon}</span>}
        <input id={id} {...inputProps} />
        {trailing}
      </div>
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

export const AppleButton = ({ busy, ...props }) => (
  <button type="button" className="btn btn-strong" disabled={busy} {...props}>
    <AppleLogo />
    {busy ? 'Apple bekleniyor…' : 'Apple ile Devam Et'}
  </button>
);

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
export function Sheet({ title, action = 'Bitti', onClose, children, dim = true }) {
  return createPortal(
    <div className={`sheet-layer ${dim ? '' : 'no-dim'}`}>
      {dim && <button className="sheet-scrim" aria-label="Kapat" onClick={onClose} />}
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="grabber" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{title}</div>
          <button className="nav-btn" style={{ fontWeight: 600 }} onClick={onClose}>
            {action}
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// 4 saniyelik bildirim; istenirse "Geri Al" dugmesiyle. Kullanim: const [toast, toastView] = useToast();
export function useToast({ low = false } = {}) {
  const [state, setState] = useState(null);
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (msg, undo) => {
    clearTimeout(timer.current);
    setState({ msg, undo, key: Date.now() });
    timer.current = setTimeout(() => setState(null), 4000);
  };

  const view = state && (
    <div key={state.key} className={`toast ${low ? 'low' : ''}`} role="status">
      <span>{state.msg}</span>
      {state.undo && (
        <button
          onClick={() => {
            clearTimeout(timer.current);
            setState(null);
            state.undo();
          }}
        >
          Geri Al
        </button>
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

export const Divider = ({ children }) => (
  <div className="divider">
    <span />
    {children}
    <span />
  </div>
);

export const Alert = ({ children }) =>
  children ? (
    <div className="alert" role="alert">
      {children}
    </div>
  ) : null;
