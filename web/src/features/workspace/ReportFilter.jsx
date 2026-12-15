import { useEffect, useRef, useState } from 'react';
import { activityApi } from '../../core/api.js';
import DateSelect from '../../ui/DateSelect.jsx';

export const EMPTY_FILTER = { user: '', q: '', from: '', to: '' };
export const filterActive = (f) => Boolean(f.user || f.q.trim() || f.from || f.to);

// Suzgec aciksa yapilanlari sunucudan arar (proje sayfasindaki liste yalnizca son kayitlari tasir).
// Yazarken her harfte degil 300 ms bekleyip sorar. version degisince (sayfa yenilenince, paylasim
// eklenip silinince) ayni suzgecle yeniden sorar; bu yalnizca suzgec acikken olur, ek yoklama yok.
export function useReportSearch(activityId, filter, version) {
  const [state, setState] = useState({ list: null, more: false, busy: false, error: '' });
  const seq = useRef(0);
  const active = filterActive(filter);
  const params = { user: filter.user, q: filter.q.trim(), from: filter.from, to: filter.to };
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

// Kisi, metin ve tarih araligi
export function ReportFilterBar({ filter, onChange, people }) {
  const set = (patch) => onChange({ ...filter, ...patch });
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
      <div className="chips" role="group" aria-label="Kişi">
        <button type="button" className="chip" aria-pressed={!filter.user} onClick={() => set({ user: '' })}>
          Herkes
        </button>
        {people.map((p) => (
          <button key={p.id} type="button" className="chip" aria-pressed={filter.user === p.id} onClick={() => set({ user: filter.user === p.id ? '' : p.id })}>
            {p.me ? 'Sen' : p.name}
          </button>
        ))}
      </div>
      <div className="report-filter-dates">
        <span className="small">Tarih</span>
        <DateSelect label="Başlangıç tarihi" optional yearsAhead={0} min="2025-01-01" value={filter.from} onChange={(from) => set({ from })} />
        <span className="small">–</span>
        <DateSelect label="Bitiş tarihi" optional yearsAhead={0} min="2025-01-01" value={filter.to} onChange={(to) => set({ to })} />
      </div>
      {filterActive(filter) && (
        <button type="button" className="nav-btn" style={{ alignSelf: 'flex-start', fontSize: 15 }} onClick={() => onChange(EMPTY_FILTER)}>
          Süzgeci temizle
        </button>
      )}
    </div>
  );
}
