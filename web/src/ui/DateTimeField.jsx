import { Sf } from './sf.jsx';

// Tek alanli tarih-saat ya da yalnizca saat. Gorunen metin her cihazda Turkce ("21 Aralık 2026 12:39", "09:30");
// dokununca telefonun kendi secicisi (iOS carki, Android takvimi) acilir.
// Tarayicinin alani gorunmez olarak ustte durur: metni cihaz diline gore (aa/gg, AM/PM) yazdigi icin gizli.
// Deger yerel saatle "YYYY-MM-DDTHH:mm"; timeOnly ise "HH:mm".
const text = (v, timeOnly) => {
  if (timeOnly) return /^\d{2}:\d{2}$/.test(v || '') ? v : 'Seç';
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? 'Seç'
    : d.toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function DateTimeField({ label, value, onChange, min, max, timeOnly = false }) {
  const shown = text(value, timeOnly);
  return (
    <div className="input-plain dt-field">
      <span aria-hidden="true">{shown}</span>
      <Sf name={timeOnly ? 'clock' : 'calendar'} size={18} />
      <input
        type={timeOnly ? 'time' : 'datetime-local'}
        aria-label={`${label}: ${shown}`}
        value={value}
        min={min}
        max={max}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => e.currentTarget.showPicker?.()} // masaustunde de tek tiklamayla secici acilsin
      />
    </div>
  );
}
