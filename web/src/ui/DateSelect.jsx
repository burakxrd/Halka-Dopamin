import { useEffect, useState } from 'react';
import { pad2 as pad } from '../core/localTime.js';

// gg.aa.yyyy tarih secici. Tarayicinin <input type="date"> alani cihaz diline gore aa/gg/yyyy gosterebiliyor;
// bu bilesen her zaman gun.ay.yil sirasindadir. Deger "YYYY-MM-DD"; optional ise bos ("") olabilir.
// Gecmis tarih kontrolu sunucuda; min yalnizca yil listesinin nereden baslayacagini belirler.
const daysIn = (y, m) => (y && m ? new Date(Number(y), Number(m), 0).getDate() : 31);
const split = (v) => {
  const [y = '', m = '', d = ''] = (v || '').split('-');
  return { y, m, d };
};

export default function DateSelect({ value, onChange, min, optional = false, label = 'Tarih', yearsAhead = 3 }) {
  // Yarim secim (yalnizca gun ya da ay) icerde tutulur; uc parca da secilince disari bildirilir
  const [parts, setParts] = useState(() => split(value));
  useEffect(() => setParts(split(value)), [value]);

  // Yillar: min'in yilindan (yoksa bu yildan) bu yil + yearsAhead'e; secili yil her zaman listede
  const thisYear = new Date().getFullYear();
  const minYear = Number((min || '').slice(0, 4)) || thisYear;
  const startYear = Math.min(minYear, Number(parts.y) || Infinity);
  const endYear = Math.max(Math.max(minYear, thisYear) + yearsAhead, Number(parts.y) || 0);
  const years = Array.from({ length: endYear - startYear + 1 }, (_, i) => String(startYear + i));
  const days = Array.from({ length: daysIn(parts.y, parts.m) }, (_, i) => pad(i + 1));
  const months = Array.from({ length: 12 }, (_, i) => pad(i + 1));

  const set = (patch) => {
    const n = { ...parts, ...patch };
    if (n.d && Number(n.d) > daysIn(n.y, n.m)) n.d = pad(daysIn(n.y, n.m)); // 31 Subat olmasin
    setParts(n);
    if (n.y && n.m && n.d) onChange(`${n.y}-${n.m}-${n.d}`);
    else if (optional && !n.y && !n.m && !n.d) onChange('');
  };

  const box = (key, list, placeholder, name) => (
    <select className="time-input" aria-label={`${label}: ${name}`} value={parts[key]} onChange={(e) => set({ [key]: e.target.value })}>
      {(optional || !parts[key]) && <option value="">{placeholder}</option>}
      {list.map((x) => (
        <option key={x} value={x}>
          {x}
        </option>
      ))}
    </select>
  );

  return (
    <span className="time-select" role="group" aria-label={label}>
      {box('d', days, 'gg', 'gün')}
      <b aria-hidden="true">.</b>
      {box('m', months, 'aa', 'ay')}
      <b aria-hidden="true">.</b>
      {box('y', years, 'yyyy', 'yıl')}
      {optional && (parts.d || parts.m || parts.y) && (
        <button type="button" className="nav-btn" style={{ color: 'var(--sub)', fontSize: 'var(--fs-16)', minWidth: 32 }} aria-label={`${label}: temizle`} onClick={() => set({ d: '', m: '', y: '' })}>
          ✕
        </button>
      )}
    </span>
  );
}
