import { useId, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { attachFlow } from '../core/flowGlow.js';

// Cam tasarim dili: Bugun panosunda baslayan, diger ekranlara da tasinabilecek ortak parcalar.
// Renkler ve olculer theme.css'teki --grad, --glass-*, --glow-* tokenlarindan gelir; burada sabit renk yok.

// Ekranin arkasindaki renkli bulanik isiklar. Sabit katman: icerikle birlikte kaymaz.
// Kullanim: <Screen glass> zaten ekler; tek basina gerekirse sayfanin en basina koy.
// flow: tercih aciksa isiklarin yerine renkler akar (core/flowGlow.js). Giris ekrani ve acilis dahil her yerde boyle.
// cover: zemin sayfanin ustunu kapatir (acilis animasyonu); alttaki ekran kurulsa da kivrimli zemin onda kalir
export function GlowBackground({ flow = false, cover = false }) {
  const ref = useRef(null);
  useLayoutEffect(() => (flow ? attachFlow(ref.current, cover) : undefined), [flow, cover]);
  return (
    <div ref={ref} className="glow-bg" aria-hidden="true">
      <i className="g1" />
      <i className="g2" />
      <i className="g3" />
      <i className="g4" />
    </div>
  );
}

// Buzlu cam kutu. as: 'div' | 'section' | Link gibi bir bilesen; pad=false icin ic bosluk yok.
export function GlassCard({ as: Tag = 'div', className = '', pad = true, children, ...rest }) {
  return (
    <Tag className={`glass ${pad ? '' : 'no-pad'} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

// Ilerleme halkasi: bos iz + logo gradyani. value 0..1; 0'da cizgi ucu nokta gostermez.
// children halkanin ortasina yazilir (yuzde, tik).
export function ProgressRing({ value, size = 84, stroke = 10, children, className = '' }) {
  const id = 'pr' + useId().replace(/[^a-zA-Z0-9]/g, ''); // url(#...) icin guvenli kimlik
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <span className={`pring ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--grad-a)" />
            <stop offset=".5" stopColor="var(--grad-b)" />
            <stop offset="1" stopColor="var(--grad-c)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          opacity={v > 0 ? 1 : 0}
          className="pring-arc"
        />
      </svg>
      {children != null && <span className="pring-in">{children}</span>}
    </span>
  );
}

// Alt menu: kenarlardan 16, 64 yukseklik; secili sekme dolu hap (ikon + ad), digerleri yalnizca ikon.
// items: [{ to, label, Icon, dot, active }]; dot: yeni bir sey var (sayi yerine gradyan nokta)
export function GlassTabBar({ items, label = 'Sekmeler' }) {
  return (
    <nav className="glass glass-tabbar no-pad" aria-label={label}>
      {items.map(({ to, label: text, Icon, dot, active }) => (
        <Link key={to} to={to} aria-label={dot ? `${text}, yeni` : text} aria-current={active ? 'page' : undefined} className={active ? 'active' : undefined}>
          <Icon />
          <span>{text}</span>
          {dot && <i className="tab-dot" aria-hidden="true" />}
        </Link>
      ))}
    </nav>
  );
}
