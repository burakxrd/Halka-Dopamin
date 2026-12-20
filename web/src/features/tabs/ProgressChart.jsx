import { useId } from 'react';

// Gelisim ekranindaki "ortalama tamamlama" grafigi. Kullanici turunu kartin sag ustunden secer.
export const CHART_TYPES = [
  { id: 'bar', label: 'Çubuk', hint: 'çubuğuna' },
  { id: 'line', label: 'Çizgi', hint: 'noktasına' },
  { id: 'area', label: 'Alan', hint: 'noktasına' },
  { id: 'heat', label: 'Isı', hint: 'kutusuna' },
];

const pctText = (v) => (v == null ? '—' : `%${v}`);
const aria = (b, moods) => `${b.name} ${pctText(b.value)}${b.mood ? ` · ${moods[b.mood]?.text}` : ''}`;
const labelStyle = (on) => ({ color: on ? 'var(--text)' : 'var(--sub)', fontWeight: on ? 700 : 500 });

function Bars({ bars, sel, onSelect, hasMoods, period, moods }) {
  return (
    <div className="bars" style={{ gap: period === 'month' ? 3 : 8 }}>
      {bars.map((b, i) => (
        <button key={i} className="bar" aria-label={aria(b, moods)} onClick={() => onSelect(i)}>
          <span
            style={{
              height: Math.max(4, Math.round(((b.value ?? 0) / 100) * (hasMoods ? 88 : 96))), // tam boy = %100
              background: i === sel ? 'var(--grad-b)' : b.future ? 'transparent' : 'var(--track)',
            }}
          />
          {hasMoods && <i className="bar-mood" style={{ background: moods[b.mood]?.color ?? 'transparent' }} />}
          <em style={labelStyle(i === sel)}>{b.label}</em>
        </button>
      ))}
    </div>
  );
}

// Verisi olan ardisik gunler tek parca cizilir; bos gunde cizgi kopar
function segments(bars) {
  const out = [];
  let cur = [];
  bars.forEach((b, i) => {
    if (b.value == null) {
      if (cur.length) out.push(cur);
      cur = [];
    } else cur.push([((i + 0.5) / bars.length) * 100, 100 - b.value]);
  });
  if (cur.length) out.push(cur);
  return out;
}

// Yumusak egri (monoton kubik): noktalar arasinda tasma yapmaz, %0-%100 disina cikmaz
function smoothPath(pts) {
  const n = pts.length;
  if (n < 2) return '';
  const m = [];
  for (let i = 0; i < n - 1; i++) m.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  const tg = pts.map((_, i) => (i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      tg[i] = 0;
      tg[i + 1] = 0;
      continue;
    }
    const a = tg[i] / m[i];
    const b = tg[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      tg[i] = k * a * m[i];
      tg[i + 1] = k * b * m[i];
    }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (pts[i + 1][0] - pts[i][0]) / 3;
    d += ` C${pts[i][0] + dx},${pts[i][1] + tg[i] * dx} ${pts[i + 1][0] - dx},${pts[i + 1][1] - tg[i + 1] * dx} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

// Kilavuz yazilari (%50, %100) cizimin sagindaki bu bosluga yazilir; cizgi onlara degmez
const GUTTER = 30;

function Trend({ bars, sel, onSelect, hasMoods, moods, area }) {
  const gid = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`; // url(#...) icinde ozel karakter olmasin
  const n = bars.length;
  const dense = n > 12;
  const parts = segments(bars);
  const cur = bars[sel];
  const x = (i) => `${((i + 0.5) / n) * 100}%`;
  // ayda yalnizca secili ve tek basina kalan gunun noktasi cizilir; kalabalik olmasin
  const lonely = (i) => bars[i].value != null && bars[i - 1]?.value == null && bars[i + 1]?.value == null;
  return (
    <div style={{ position: 'relative', height: 132 }}>
      <div style={{ position: 'absolute', left: 0, right: GUTTER, top: 20, bottom: hasMoods ? 38 : 23 }} aria-hidden="true">
        {/* kilavuz cizgiler: %100, %50, %0 */}
        {[100, 50, 0].map((g) => (
          <div key={g} style={{ position: 'absolute', left: 0, right: 0, bottom: `${g}%`, borderTop: g ? '1px dashed var(--track)' : '1px solid var(--track)' }}>
            {g > 0 && <span style={{ position: 'absolute', left: '100%', bottom: 0, transform: 'translateY(50%)', paddingLeft: 6, fontSize: 10, lineHeight: 1, color: 'var(--sub2)' }}>%{g}</span>}
          </div>
        ))}
        {/* secili gunun dikey cizgisi */}
        {cur?.value != null && <div style={{ position: 'absolute', left: x(sel), top: `${100 - cur.value}%`, bottom: 0, width: 0, borderLeft: '1px solid var(--grad-b)', opacity: 0.35 }} />}
        <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--grad-b)', stopOpacity: 0.32 }} />
              <stop offset="1" style={{ stopColor: 'var(--grad-b)', stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          {parts.map((pts, k) => {
            const d = smoothPath(pts);
            if (!d) return null;
            return (
              <g key={k}>
                {area && <path d={`${d} L${pts[pts.length - 1][0]},100 L${pts[0][0]},100 Z`} fill={`url(#${gid})`} />}
                <path d={d} fill="none" style={{ stroke: 'var(--grad-b)' }} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        {bars.map((b, i) => {
          if (b.value == null || (dense && i !== sel && !lonely(i))) return null;
          const on = i === sel;
          const size = on ? 12 : dense ? 6 : 8;
          return (
            <span
              key={i}
              style={{
                position: 'absolute',
                left: x(i),
                bottom: `${b.value}%`,
                width: size,
                height: size,
                transform: 'translate(-50%, 50%)',
                borderRadius: '50%',
                boxSizing: 'border-box',
                background: on ? 'var(--card)' : 'var(--grad-b)',
                border: on ? '3px solid var(--grad-b)' : '2px solid var(--card)',
              }}
            />
          );
        })}
        {/* secili gunun orani, noktanin ustunde */}
        {cur?.value != null && (
          <span
            style={{
              position: 'absolute',
              left: `clamp(18px, ${x(sel)}, calc(100% - 18px))`,
              bottom: `calc(${cur.value}% + 10px)`,
              transform: 'translateX(-50%)',
              padding: '1px 6px',
              borderRadius: 8,
              background: 'var(--grad-b)',
              color: 'var(--strong-fg)',
              fontSize: 11,
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            %{cur.value}
          </span>
        )}
      </div>
      {/* dokunma alanlari tum yuksekligi kaplar, cizimle ayni yatay konumda */}
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: GUTTER, display: 'flex' }}>
        {bars.map((b, i) => (
          <button key={i} className="bar" aria-label={aria(b, moods)} onClick={() => onSelect(i)}>
            {hasMoods && <i className="bar-mood" style={{ background: moods[b.mood]?.color ?? 'transparent' }} />}
            <em style={labelStyle(i === sel)}>{b.label}</em>
          </button>
        ))}
      </div>
    </div>
  );
}

const WEEK_HEAD = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
// "YYYY-MM-DD" -> pazartesi 0 ... pazar 6 (yalnizca takvim hesabi; "bugun" sunucudan gelir)
const weekdayOf = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
const heatFill = (v) => (v == null ? null : v === 0 ? 0.08 : 0.2 + (v / 100) * 0.8);

// b.aria: yuzde olmayan veri (odak dakikasi) hucrenin adini kendisi verir
function HeatCell({ b, i, on, onSelect, moods, ratio = 1 }) {
  const o = heatFill(b.value);
  return (
    <button
      aria-label={b.aria ?? aria(b, moods)}
      onClick={() => onSelect(i)}
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: ratio,
        border: 0,
        padding: 0,
        borderRadius: 7,
        background: 'transparent',
        boxShadow: on ? '0 0 0 2px var(--card), 0 0 0 4px var(--text)' : o == null && !b.future ? 'inset 0 0 0 1px var(--track)' : 'none',
      }}
    >
      {o != null && <span style={{ position: 'absolute', inset: 0, borderRadius: 7, background: 'var(--grad-b)', opacity: o }} />}
      {b.future && <span style={{ position: 'absolute', inset: 0, borderRadius: 7, background: 'var(--track)', opacity: 0.4 }} />}
      {b.mood && moods[b.mood] && <i className="bar-mood" style={{ position: 'absolute', top: 3, right: 3, width: 5, height: 5, margin: 0, background: moods[b.mood].color }} />}
    </button>
  );
}

// Odak seanslarinin ay takvimi de bunu kullanir (value: 0-100 yogunluk)
export function Heat({ bars, sel, onSelect, period, moods = {} }) {
  const legend = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4, fontSize: 11, color: 'var(--sub2)' }} aria-hidden="true">
      Az
      {[0, 25, 50, 75, 100].map((v) => (
        <span key={v} style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--grad-b)', opacity: heatFill(v) }} />
      ))}
      Çok
    </div>
  );
  // Ay: haftanin gunlerine hizali takvim; ilk satirdaki bosluklar ayin 1'inden onceki gunler
  if (period === 'month') {
    const lead = bars[0]?.date ? weekdayOf(bars[0].date) : 0;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: 260, alignSelf: 'center' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5 }}>
          {WEEK_HEAD.map((d) => (
            <span key={d} style={{ textAlign: 'center', fontSize: 'var(--fs-12)', color: 'var(--sub2)' }}>
              {d}
            </span>
          ))}
          {Array.from({ length: lead }, (_, k) => (
            <span key={`b${k}`} />
          ))}
          {bars.map((b, i) => (
            <HeatCell key={i} b={b} i={i} on={i === sel} onSelect={onSelect} moods={moods} />
          ))}
        </div>
        {legend}
      </div>
    );
  }
  // Hafta ve yil: tek satir, etiketler altta
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${bars.length}, 1fr)`, gap: period === 'year' ? 4 : 6 }}>
        {bars.map((b, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <HeatCell b={b} i={i} on={i === sel} onSelect={onSelect} moods={moods} ratio={period === 'year' ? 0.7 : 1} />
            <em style={{ fontStyle: 'normal', fontSize: 'var(--fs-12)', ...labelStyle(i === sel) }}>{b.label}</em>
          </div>
        ))}
      </div>
      {legend}
    </div>
  );
}

export default function ProgressChart({ type, ...props }) {
  if (type === 'line') return <Trend {...props} />;
  if (type === 'area') return <Trend {...props} area />;
  if (type === 'heat') return <Heat {...props} />;
  return <Bars {...props} />;
}
