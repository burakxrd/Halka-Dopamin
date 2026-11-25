import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { Alert, Screen, Switch } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ANCHORS, FREQUENCIES, ICONS, MEASURES, PICKER, WEEKDAYS_LONG, WEEKDAYS_SHORT, frequencyText } from './habitMeta.js';

const TARGET_DEFAULT = { count: 20, duration: 25, max: 30, average: 7 };
const UNIT_DEFAULT = { count: '', duration: 'dk', max: 'dk', average: 'sa' };
const STEP = { count: 1, duration: 5, max: 5, average: 0.5 };
const COUNT_DEFAULT = { weekly: 3, monthly: 10, interval: 2 };
const TARGET_LABEL = { count: 'Günlük hedef', duration: 'Günlük süre', max: 'Üst sınır', average: 'Haftalık ortalama' };
const MEASURE_HELP = {
  check: 'Tek dokunuşla tamamlanır.',
  count: 'Kart, hedefe yaklaştıkça dolar. Her dokunuş +1.',
  duration: 'Her dokunuş +5 dk; süre dolunca kendiliğinden tamamlanır.',
  max: 'Sınırın altında kaldığın her gün başarı sayılır. Bırakmak istediklerin için ideal.',
  average: 'Tek bir gün değil, haftanın ortalaması önemli. Kötü bir gece seriyi bozmaz.',
};
const FREQ_HELP = {
  daily: 'Her gün · seri her gün sayılır',
  days: 'Seçtiğin günler · diğer günler seriyi bozmaz',
  weekly: 'İstediğin gün · hafta dolunca seri sürer',
  monthly: 'Ay içinde esnek',
  interval: 'Sonraki gün Bugün’de kendiliğinden belirir',
};

const EMPTY = {
  name: '',
  icon: 'book',
  color: '#8b5cf6',
  categoryId: null,
  kind: 'build',
  measure: 'check',
  target: null,
  unit: '',
  frequency: 'daily',
  freqDays: [0, 2, 4],
  freqCount: null,
  anchor: null,
  mini: '',
  reminderTime: null,
};

function Stepper({ label, value, onChange, step, min, max = 100000, suffix }) {
  const fmt = (v) => String(v).replace('.', ',');
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span className="sub" style={{ fontSize: 15 }}>
        {label}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <button className="step-btn" aria-label="Azalt" onClick={() => onChange(Math.max(min, +(value - step).toFixed(1)))}>
          −
        </button>
        <b style={{ minWidth: 52, textAlign: 'center', fontSize: 17 }}>
          {fmt(value)}
          {suffix ? ` ${suffix}` : ''}
        </b>
        <button className="step-btn" aria-label="Arttır" onClick={() => onChange(Math.min(max, +(value + step).toFixed(1)))}>
          +
        </button>
      </div>
    </div>
  );
}

const Chips = ({ options, value, onChange }) => (
  <div className="chips">
    {options.map((o) => (
      <button key={o.id ?? 'none'} type="button" className="chip" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
        {o.label}
      </button>
    ))}
  </div>
);

export default function HabitFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const editing = Boolean(id);
  const [f, setF] = useState({ ...EMPTY, categoryId: params.get('kategori') });
  const [categories, setCategories] = useState([]);
  const [more, setMore] = useState(editing);
  const [newCat, setNewCat] = useState(null); // yaziliyorsa metin
  const [notifDenied, setNotifDenied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    habitApi.categories().then(setCategories).catch(() => {});
    if (editing) {
      habitApi
        .detail(id)
        .then(({ habit }) => setF({ ...EMPTY, ...habit, unit: habit.unit ?? '', mini: habit.mini ?? '', freqDays: habit.freqDays ?? EMPTY.freqDays }))
        .catch((e) => setError(e.message));
    }
  }, [id, editing]);

  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const setMeasure = (measure) =>
    set({ measure, target: measure === 'check' ? null : TARGET_DEFAULT[measure], unit: UNIT_DEFAULT[measure] ?? '' });
  const setFrequency = (frequency) => set({ frequency, freqCount: COUNT_DEFAULT[frequency] ?? null });

  const toggleReminder = async (on) => {
    if (!on) return set({ reminderTime: null });
    // Hatirlatma icin tarayicinin bildirim iznini iste; reddedilirse aliskanlik yine de hatirlatmasiz calisir
    if ('Notification' in window && Notification.permission === 'default') {
      const r = await Notification.requestPermission();
      if (r !== 'granted') return setNotifDenied(true);
    } else if ('Notification' in window && Notification.permission === 'denied') {
      return setNotifDenied(true);
    }
    setNotifDenied(false);
    set({ reminderTime: '21:30' });
  };

  const addCategory = async () => {
    const name = (newCat ?? '').trim();
    if (!name) return;
    try {
      const c = await habitApi.createCategory(name);
      setCategories((list) => (list.some((x) => x.id === c.id) ? list : [...list, c]));
      set({ categoryId: c.id });
      setNewCat(null);
    } catch (e) {
      setError(e.message);
    }
  };

  const save = async () => {
    setBusy(true);
    setError('');
    const body = { ...f, target: f.measure === 'check' ? null : f.target, unit: f.unit || null, mini: f.mini || null };
    try {
      if (editing) await habitApi.update(id, body);
      else await habitApi.create(body);
      navigate(-1);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const quit = f.kind === 'quit';
  const summary = [frequencyText(f), f.anchor?.toLocaleLowerCase('tr-TR'), quit ? 'bırakıyorum' : f.mini ? `mini: ${f.mini}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen className="craving">
      <div className="nav-bar">
        <button className="nav-btn" onClick={() => navigate(-1)}>
          Vazgeç
        </button>
        <div className="nav-title">{editing ? 'Alışkanlığı Düzenle' : 'Yeni Alışkanlık'}</div>
        <button className="nav-btn" style={{ justifySelf: 'end', fontWeight: 600 }} disabled={busy || !f.name.trim()} onClick={save}>
          {editing ? 'Kaydet' : 'Ekle'}
        </button>
      </div>

      {!editing && (
        <Link to="/kutuphane" className="row-card">
          <span style={{ fontSize: 22 }}>📚</span>
          <span style={{ flex: 1 }}>
            <b>Hazır alışkanlıklar</b> <span className="sub">· 34 öneri</span>
          </span>
          <Sf name="chevron.right" size={16} stroke={2.2} style={{ color: 'var(--sub2)' }} />
        </Link>
      )}

      <div className="section-label">BUGÜN EKRANINDA BÖYLE GÖRÜNECEK</div>
      <div className="habit-row" style={{ '--c': f.color }}>
        <span className="ic">
          <Sf name={ICONS[f.icon]} size={20} />
        </span>
        <div className="txt">
          <b>{f.name || 'Alışkanlık adı'}</b>
          <span>{summary}</span>
        </div>
      </div>

      <Alert>{error}</Alert>

      <div className="card form-card">
        <label htmlFor="ad" className="form-label">
          Ad
        </label>
        <input id="ad" className="input-plain" maxLength={60} placeholder="Örn. 20 sayfa kitap" value={f.name} onChange={(e) => set({ name: e.target.value })} />
        <span className="form-label">İkon</span>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {PICKER.map((p) => (
            <button
              key={p.icon}
              type="button"
              className="icon-pick"
              aria-label={p.icon}
              aria-pressed={f.icon === p.icon}
              style={{ background: p.color }}
              onClick={() => set({ icon: p.icon, color: p.color })}
            >
              <Sf name={ICONS[p.icon]} size={20} />
            </button>
          ))}
        </div>
      </div>

      {more && (
        <>
          <div className="section-label">KATEGORİ</div>
          <div className="chips">
            {categories.map((c) => (
              <button key={c.id} className="chip" aria-pressed={f.categoryId === c.id} onClick={() => set({ categoryId: f.categoryId === c.id ? null : c.id })}>
                {c.name}
              </button>
            ))}
            <button className="chip" onClick={() => setNewCat(newCat === null ? '' : null)}>
              + Yeni
            </button>
          </div>
          {newCat !== null && (
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input-plain" style={{ flex: 1 }} maxLength={30} placeholder="Kategori adı" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <button className="btn btn-primary" style={{ width: 'auto', padding: '0 20px' }} onClick={addCategory}>
                Ekle
              </button>
            </div>
          )}

          <div className="section-label">TÜR</div>
          <div className="segmented in-card">
            {[
              ['build', 'Kazanmak istiyorum'],
              ['quit', 'Bırakmak istiyorum'],
            ].map(([k, label]) => (
              <button key={k} aria-pressed={f.kind === k} onClick={() => set({ kind: k })}>
                {label}
              </button>
            ))}
          </div>

          <div className="section-label">ÖLÇÜM</div>
          <div className="card form-card">
            <Chips options={MEASURES} value={f.measure} onChange={setMeasure} />
            {f.measure !== 'check' && (
              <>
                <Stepper
                  label={TARGET_LABEL[f.measure]}
                  value={f.target ?? TARGET_DEFAULT[f.measure]}
                  step={f.measure === 'max' && f.unit === 'kez' ? 1 : STEP[f.measure]}
                  min={STEP[f.measure]}
                  suffix={f.unit}
                  onChange={(v) => set({ target: v })}
                />
                {f.measure !== 'duration' && (
                  <input className="input-plain" maxLength={20} placeholder="Birim (örn. sayfa, bardak, dk)" value={f.unit} onChange={(e) => set({ unit: e.target.value })} />
                )}
              </>
            )}
            <div className="sub" style={{ fontSize: 14 }}>
              {MEASURE_HELP[f.measure]}
            </div>
          </div>
        </>
      )}

      <div className="section-label">PLAN</div>
      <div className="card form-card">
        <span className="form-label">Ne sıklıkla</span>
        <Chips options={FREQUENCIES} value={f.frequency} onChange={setFrequency} />
        {f.frequency === 'days' && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            {WEEKDAYS_SHORT.map((d, i) => (
              <button
                key={d}
                className="day-pick"
                aria-label={WEEKDAYS_LONG[i]}
                aria-pressed={f.freqDays.includes(i)}
                onClick={() => set({ freqDays: f.freqDays.includes(i) ? f.freqDays.filter((x) => x !== i) : [...f.freqDays, i].sort() })}
              >
                {d.charAt(0)}
              </button>
            ))}
          </div>
        )}
        {['weekly', 'monthly', 'interval'].includes(f.frequency) && (
          <Stepper
            label={{ weekly: 'Haftada kaç kez', monthly: 'Ayda kaç kez', interval: 'Kaç günde bir' }[f.frequency]}
            value={f.freqCount ?? COUNT_DEFAULT[f.frequency]}
            step={1}
            min={1}
            max={f.frequency === 'monthly' ? 30 : 7}
            onChange={(v) => set({ freqCount: v })}
          />
        )}
        <div className="sub" style={{ fontSize: 14 }}>
          {frequencyText(f)} · {FREQ_HELP[f.frequency]}
        </div>

        {more && (
          <>
            <span className="form-label">Şundan sonra yap</span>
            <Chips options={[...ANCHORS.map((a) => ({ id: a, label: a })), { id: null, label: 'Yok' }]} value={f.anchor} onChange={(a) => set({ anchor: a })} />
            {f.anchor && (
              <>
                <div className="chain-preview">
                  <span style={{ color: 'var(--acc)', fontWeight: 700 }}>⛓ Zincir</span>
                  <span>{f.anchor}</span>
                  <span>→</span>
                  <span>{f.name || 'bu alışkanlık'}</span>
                </div>
                <div className="sub" style={{ fontSize: 14 }}>
                  Önceki halka tamamlanınca bu alışkanlık Bugün’de hemen altında belirir.
                </div>
              </>
            )}

            <label htmlFor="mini" className="form-label">
              Mini hali
            </label>
            <input id="mini" className="input-plain" maxLength={60} placeholder="Örn. 1 sayfa" value={f.mini} onChange={(e) => set({ mini: e.target.value })} />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span className="form-label">Hatırlat</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {f.reminderTime && (
                  <input type="time" className="time-input" aria-label="Hatırlatma saati" value={f.reminderTime} onChange={(e) => set({ reminderTime: e.target.value || null })} />
                )}
                <Switch checked={Boolean(f.reminderTime)} onChange={toggleReminder} label="Hatırlat" />
              </span>
            </div>
            {notifDenied && (
              <div className="sub" style={{ fontSize: 14 }}>
                Bildirim izni kapalı. Tarayıcı ayarlarından açabilirsin; alışkanlık hatırlatmasız da çalışır.
              </div>
            )}
          </>
        )}
      </div>

      <button className="nav-btn" style={{ alignSelf: 'center', fontWeight: 600 }} aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? 'Daha Az Seçenek' : 'Daha Fazla Seçenek'}
      </button>
    </Screen>
  );
}
