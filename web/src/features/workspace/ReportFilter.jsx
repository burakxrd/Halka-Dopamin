import { useEffect, useRef, useState } from 'react';
import { activityApi } from '../../core/api.js';
import { Sheet } from '../../ui/components.jsx';
import DateSelect from '../../ui/DateSelect.jsx';
import { Sf } from '../../ui/sf.jsx';

export const EMPTY_FILTER = { user: '', q: '', topic: '', from: '', to: '' };
export const filterActive = (f) => Boolean(f.user || f.q.trim() || f.topic || f.from || f.to);

// Filtre aciksa yapilanlari sunucudan arar (proje sayfasindaki liste yalnizca son kayitlari tasir).
// Yazarken her harfte degil 300 ms bekleyip sorar. version degisince (sayfa yenilenince, paylasim
// eklenip silinince) ayni suzgecle yeniden sorar; bu yalnizca suzgec acikken olur, ek yoklama yok.
export function useReportSearch(activityId, filter, version) {
  const [state, setState] = useState({ list: null, more: false, busy: false, error: '' });
  const seq = useRef(0);
  const active = filterActive(filter);
  const params = { user: filter.user, q: filter.q.trim(), topic: filter.topic, from: filter.from, to: filter.to };
  const key = JSON.stringify(params);

  useEffect(() => {
    if (!active) return undefined;
    const n = ++seq.current;
    const timer = setTimeout(() => {
      setState((s) => ({ ...s, busy: true, error: '' }));
      activityApi
        .findReports(activityId, JSON.parse(key))
        .then((r) => n === seq.current && setState({ list: r.reports, more: r.more, busy: false, error: '' }))
        .catch((e) => n === seq.current && setState((s) => ({ ...s, busy: false, error: e.message })));
    }, 300);
    return () => clearTimeout(timer);
  }, [activityId, key, active, version]);

  const loadMore = async () => {
    const last = state.list?.[state.list.length - 1];
    if (!last) return;
    const n = seq.current;
    setState((s) => ({ ...s, busy: true, error: '' }));
    try {
      const r = await activityApi.findReports(activityId, { ...JSON.parse(key), before: last.createdAt });
      if (n === seq.current) setState((s) => ({ list: [...s.list, ...r.reports], more: r.more, busy: false, error: '' }));
    } catch (e) {
      if (n === seq.current) setState((s) => ({ ...s, busy: false, error: e.message }));
    }
  };

  return active ? { ...state, loadMore } : null;
}

// Gun dizgisi (YYYY-MM-DD) uzerinde gun ekleme; cihaz saatine bakmaz, sunucunun "bugun"unden hesaplanir
const shift = (day, n) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dmy = (day) => day.split('-').reverse().join('.');

// Hazir tarih secenekleri (today: sunucunun bugunu)
const presets = (today) => [
  { key: 'today', label: 'Bugün', from: today, to: today },
  { key: 'yesterday', label: 'Dün', from: shift(today, -1), to: shift(today, -1) },
  { key: 'week', label: 'Son 7 gün', from: shift(today, -6), to: today },
  { key: 'month', label: 'Son 30 gün', from: shift(today, -29), to: today },
  { key: 'thisMonth', label: 'Bu ay', from: `${today.slice(0, 8)}01`, to: today },
];

const dateLabel = (f, today) => {
  if (!f.from && !f.to) return 'Tüm tarihler';
  const p = presets(today).find((x) => x.from === f.from && x.to === f.to);
  if (p) return p.label;
  if (f.from && f.to) return f.from === f.to ? dmy(f.from) : `${dmy(f.from)} – ${dmy(f.to)}`;
  return f.from ? `${dmy(f.from)} sonrası` : `${dmy(f.to)} öncesi`;
};

// Yapilacaklardaki "Ata" dugmesi gibi: secili degeri gosterir, dokununca menu acilir
function Pill({ icon, label, onClick, ariaLabel }) {
  return (
    <button type="button" className="todo-who" aria-haspopup="dialog" aria-label={ariaLabel} onClick={onClick}>
      <span>
        {icon}
        <b>{label}</b>
        <Sf name="chevron.down" size={12} stroke={2.4} />
      </span>
    </button>
  );
}

function Choice({ current, onClick, icon, title, sub }) {
  return (
    <button className="list-row feed-row" aria-pressed={current} onClick={onClick}>
      {icon}
      <span style={{ flex: 1, minWidth: 0, textAlign: 'left', alignSelf: 'center' }}>
        <b style={{ display: 'block' }}>{title}</b>
        {sub && <span className="small">{sub}</span>}
      </span>
      {current && <Sf name="checkmark" size={17} stroke={2.6} style={{ color: 'var(--green)', alignSelf: 'center' }} />}
    </button>
  );
}

const plainIcon = (name) => (
  <span className="row-icon" style={{ background: 'var(--field)', color: 'var(--sub)', borderRadius: '50%' }}>
    <Sf name={name} size={16} stroke={2.2} />
  </span>
);

// Kisi, metin ve tarih araligi. avatar(p): uyenin fotografi ya da bas harfi (sayfadan gelir)
export function ReportFilterBar({ filter, onChange, people, avatar, today, topics = [] }) {
  const [menu, setMenu] = useState(null); // 'person' | 'topic' | 'date'
  const [range, setRange] = useState({ from: filter.from, to: filter.to });
  const set = (patch) => onChange({ ...filter, ...patch });
  const who = people.find((p) => p.id === filter.user);
  const pick = (patch) => {
    set(patch);
    setMenu(null);
  };
  const badRange = range.from && range.to && range.from > range.to;

  return (
    <div className="report-filter">
      <input
        className="input-plain"
        type="search"
        aria-label="Yapılanlarda ara"
        placeholder="Yapılanlarda ara"
        maxLength={60}
        enterKeyHint="search"
        value={filter.q}
        onChange={(e) => set({ q: e.target.value })}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Pill
          icon={who ? avatar(who) : <Sf name="person.2" size={16} />}
          label={who ? (who.me ? 'Sen' : who.name) : 'Herkes'}
          ariaLabel={`Kişi: ${who ? (who.me ? 'Sen' : who.name) : 'Herkes'}, değiştir`}
          onClick={() => setMenu('person')}
        />
        {(topics.length > 0 || filter.topic) && (
          <Pill
            icon={<Sf name="text.quote" size={16} />}
            label={filter.topic || 'Tüm başlıklar'}
            ariaLabel={`Başlık: ${filter.topic || 'Tüm başlıklar'}, değiştir`}
            onClick={() => setMenu('topic')}
          />
        )}
        <Pill
          icon={<Sf name="calendar" size={16} />}
          label={dateLabel(filter, today)}
          ariaLabel={`Tarih: ${dateLabel(filter, today)}, değiştir`}
          onClick={() => {
            setRange({ from: filter.from, to: filter.to });
            setMenu('date');
          }}
        />
        {filterActive(filter) && (
          <button type="button" className="nav-btn" style={{ fontSize: 'var(--fs-16)', marginLeft: 'auto' }} onClick={() => onChange(EMPTY_FILTER)}>
            Filtreyi temizle
          </button>
        )}
      </div>

      {menu === 'person' && (
        <Sheet title="Kimin yaptıkları?" action="Vazgeç" onClose={() => setMenu(null)}>
          <div className="list-card">
            <Choice current={!filter.user} onClick={() => pick({ user: '' })} icon={plainIcon('person.2')} title="Herkes" />
            {people.map((p) => (
              <Choice key={p.id} current={filter.user === p.id} onClick={() => pick({ user: p.id })} icon={avatar(p)} title={p.me ? 'Sen' : p.name} sub={p.role} />
            ))}
          </div>
        </Sheet>
      )}

      {menu === 'topic' && (
        <Sheet title="Hangi başlık?" action="Vazgeç" onClose={() => setMenu(null)}>
          <div className="list-card">
            <Choice current={!filter.topic} onClick={() => pick({ topic: '' })} icon={plainIcon('text.quote')} title="Tüm başlıklar" />
            {topics.map((t) => (
              <Choice key={t} current={filter.topic === t} onClick={() => pick({ topic: t })} icon={plainIcon('text.quote')} title={t} />
            ))}
          </div>
        </Sheet>
      )}

      {menu === 'date' && (
        <Sheet title="Ne zaman?" action="Vazgeç" onClose={() => setMenu(null)}>
          <div className="list-card">
            <Choice current={!filter.from && !filter.to} onClick={() => pick({ from: '', to: '' })} icon={plainIcon('calendar')} title="Tüm tarihler" />
            {presets(today).map((p) => (
              <Choice
                key={p.key}
                current={filter.from === p.from && filter.to === p.to}
                onClick={() => pick({ from: p.from, to: p.to })}
                icon={plainIcon('calendar')}
                title={p.label}
                sub={p.from === p.to ? dmy(p.from) : `${dmy(p.from)} – ${dmy(p.to)}`}
              />
            ))}
          </div>
          <div className="section-label" style={{ marginTop: 4 }}>
            TARİH ARALIĞI SEÇ
          </div>
          <div className="report-filter-dates">
            <span className="small" style={{ width: 70 }}>Başlangıç</span>
            <DateSelect label="Başlangıç tarihi" optional yearsAhead={0} min="2025-01-01" value={range.from} onChange={(from) => setRange((r) => ({ ...r, from }))} />
          </div>
          <div className="report-filter-dates">
            <span className="small" style={{ width: 70 }}>Bitiş</span>
            <DateSelect label="Bitiş tarihi" optional yearsAhead={0} min="2025-01-01" value={range.to} onChange={(to) => setRange((r) => ({ ...r, to }))} />
          </div>
          {badRange && (
            <div className="small" role="alert" style={{ color: 'var(--red-text)' }}>
              Başlangıç, bitişten sonra olamaz.
            </div>
          )}
          <button className="btn btn-primary" disabled={(!range.from && !range.to) || badRange} onClick={() => pick({ from: range.from, to: range.to })}>
            Uygula
          </button>
        </Sheet>
      )}
    </div>
  );
}
