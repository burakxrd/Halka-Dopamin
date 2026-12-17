import { pad2 as pad } from '../core/localTime.js';

// 24 saatlik saat secici. Tarayicinin <input type="time"> alani cihaz diline gore AM/PM gosterebiliyor;
// bu bilesen her zaman 00-23 saat ve dakika gosterir. Deger "HH:mm".
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const STEP_MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));

export default function TimeSelect({ value, onChange, label = 'Saat', className = '' }) {
  const [h = '09', m = '00'] = (value || '').split(':');
  // Dakikalar 5'er; hizli secimden gelen 5'in kati olmayan dakika da listede kalir
  const minutes = STEP_MINUTES.includes(m) ? STEP_MINUTES : [...STEP_MINUTES, m].sort();
  return (
    <span className={`time-select ${className}`} role="group" aria-label={label}>
      <select className="time-input" aria-label={`${label}: saat`} value={h} onChange={(e) => onChange(`${e.target.value}:${m}`)}>
        {HOURS.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
      <b aria-hidden="true">:</b>
      <select className="time-input" aria-label={`${label}: dakika`} value={m} onChange={(e) => onChange(`${h}:${e.target.value}`)}>
        {minutes.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
    </span>
  );
}
