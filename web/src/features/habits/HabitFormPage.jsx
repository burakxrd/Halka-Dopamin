import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { notifyNative } from '../focus/focusNotify.js';
import { HabitNotifySetting } from './HabitReminders.jsx';
import { parseNumber } from '../../core/number.js';
import { habitApi } from '../../core/api.js';
import { Alert, Screen, Skeleton, Switch } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import Tip from '../../ui/Tip.jsx';
import TimeSelect from '../../ui/TimeSelect.jsx';
import { ANCHORS, FREQUENCIES, ICONS, MEASURES, PICKER, WEEKDAYS_LONG, WEEKDAYS_SHORT, frequencyText, suggestStep } from './habitMeta.js';

const TARGET_DEFAULT = { count: 20, duration: 25, max: 30, average: 7 };
const UNIT_DEFAULT = { count: '', duration: 'dk', max: 'dk', average: 'sa' };
const STEP = { count: 1, duration: 5, max: 5, average: 0.5 };
// Adim ve alt sinir tek kaynaktan: "en fazla … kez" 1'er artar ve 1'e iner (UI-12, UX-401)
const stepOf = (f) => (f.measure === 'max' && f.unit === 'kez' ? 1 : STEP[f.measure]);
const COUNT_DEFAULT = { weekly: 3, monthly: 10, interval: 2 };
const TARGET_LABEL = { count: 'Günlük hedef', duration: 'Günlük süre', max: 'Üst sınır', average: 'Haftalık ortalama' };
const MEASURE_HELP = {
  check: 'Tek dokunuşla tamamlanır.',
  count: 'Hedefe ulaşınca tamamlanır; sonra da saymaya devam eder.',
  duration: 'Süre dolunca alışkanlık tamamlanır; sonra da saymaya devam eder.',
  max: 'Bu sınırı aşmadığın günler başarılı sayılır.',
  average: 'Haftanın ortalaması hesaplanır.',
};
const QUIT_MEASURES = ['check', 'max']; // birakmakta digerlerinin Bugun'de etkisi yok (UX-414)
const FREQ_HELP = {
  daily: 'her gün listende görünür',
  days: 'yalnızca bu günlerde listende görünür',
  weekly: 'günlerini sen seçersin',
  monthly: 'günlerini sen seçersin',
  interval: 'zamanı gelince listende görünür',
};

// Isimden ikon tahmini: yeni alisanlikta ikon secmek zorunda kalinmasin
const KEYWORDS = [
  [/kitap|oku|sayfa/, 'book'], [/\bsu\b|bardak/, 'drop'], [/yürü|adım/, 'walk'], [/koş/, 'run'], [/bisiklet/, 'bike'],
  [/spor|egzersiz|antrenman|ağırlık|şınav/, 'dumbbell'], [/uyku|uyu\b/, 'moon'], [/yat(ak|ma)|erken yat/, 'bed'], [/sabah|güneş/, 'sun'],
  [/telefon|ekran|sosyal medya/, 'phone'], [/nefes|meditasyon|medit/, 'mind'], [/yemek|diyet|meyve|sebze|atıştır/, 'food'], [/kahve|çay/, 'coffee'],
  [/vitamin|ilaç/, 'pill'], [/ders|çalış|sınav/, 'study'], [/kod|yazılım/, 'code'], [/müzik|gitar|piyano/, 'music'], [/yaz|günlük|not/, 'pencil'],
  [/tasarruf|para|harcama|bütçe/, 'money'], [/ingilizce|almanca|dil\b|kelime/, 'globe'], [/temizlik|ev\b|ütü|bulaşık/, 'home'], [/arkadaş|aile/, 'people'],
];
const autoIcon = (name) => {
  const n = name.toLocaleLowerCase('tr-TR');
  const hit = KEYWORDS.find(([re]) => re.test(n));
  const pick = hit && PICKER.find((p) => p.icon === hit[1]);
  return pick ? { icon: pick.icon, color: pick.color } : null;
};

const EMPTY = {
  name: '',
  icon: 'book',
  color: '#8b5cf6',
  categoryId: null,
  kind: 'build',
  measure: 'check',
  target: null,
  step: null,
  allowOver: true,
  unit: '',
  frequency: 'daily',
  freqDays: [0, 2, 4],
  freqCount: null,
  anchor: null,
  mini: '',
  reminderTime: null,
};

// Deger elle de yazilabilir (or. 1000 sayfa); kutudan cikinca sinirlara cekilir
const HOLD_MS = 400; // bu kadar basili kalinca saymaya baslar
const holdDelay = (n) => Math.max(30, 120 - n * 4); // gittikce hizlanir: 1'den 100'e yaklasik 4 saniye

// Dokununca bir adim, basili tutunca parmak cekilene (ya da sinira gelene) kadar sayar
function HoldButton({ label, onStep, disabled, children }) {
  const step = useRef(onStep);
  const timer = useRef();
  const held = useRef(false); // sayma basladiysa birakinca gelen tiklama fazladan adim atmasin
  useEffect(() => {
    step.current = onStep;
  });
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);

  const start = (e) => {
    if (e.button !== 0) return;
    // Basamak sayisi degisince dugme yana kayar; yakalama olmazsa fare disinda kalip sayma kesilir
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = false;
    stop();
    const tick = (n) => {
      if (document.hidden) return;
      held.current = true;
      step.current();
      timer.current = setTimeout(tick, holdDelay(n), n + 1);
    };
    timer.current = setTimeout(tick, HOLD_MS, 0);
  };

  return (
    <button
      type="button"
      className="step-btn"
      aria-label={label}
      aria-disabled={disabled}
      onPointerDown={start}
      onPointerUp={stop}
      onLostPointerCapture={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()} // telefonda uzun basma menusu acilmasin
      onClick={() => {
        if (!held.current) onStep();
        held.current = false;
      }}
    >
      {children}
    </button>
  );
}

function Stepper({ label, value, onChange, step, min, max = 100000, suffix, integer }) {
  const fmt = (v) => String(v).replace('.', ',');
  const [draft, setDraft] = useState(null);
  const commit = () => {
    const v = parseNumber(draft);
    if (draft != null && Number.isFinite(v)) onChange(Math.min(max, Math.max(min, +v.toFixed(integer ? 0 : 1))));
    setDraft(null);
  };
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span className="sub" style={{ fontSize: 'var(--fs-16)' }}>
        {label}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <HoldButton label="Azalt" disabled={value <= min} onStep={() => onChange(Math.max(min, +(value - step).toFixed(1)))}>
          −
        </HoldButton>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
          <input
            className="step-input"
            inputMode={integer ? 'numeric' : 'decimal'}
            aria-label={label}
            value={draft ?? fmt(value)}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
            style={{ width: `${Math.max(2, String(draft ?? fmt(value)).length) + 1}ch` }}
          />
          {suffix && <b style={{ fontSize: 'var(--fs-16)' }}>{suffix}</b>}
        </span>
        <HoldButton label="Arttır" disabled={value >= max} onStep={() => onChange(Math.min(max, +(value + step).toFixed(1)))}>
          +
        </HoldButton>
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
  const [more, setMore] = useState(false);
  const [newCat, setNewCat] = useState(null); // yaziliyorsa metin
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(!editing); // duzenlemede kayit gelmeden form cizilmez (UI-06)
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    habitApi.categories().then(setCategories).catch((e) => setError(`Kategoriler yüklenemedi: ${e.message}`));
  }, []);
  const load = useCallback(() => {
    if (!id) return;
    setLoadError('');
    habitApi
      .detail(id)
      .then(({ habit }) => {
        setF({ ...EMPTY, ...habit, unit: habit.unit ?? '', mini: habit.mini ?? '', freqDays: habit.freqDays ?? EMPTY.freqDays });
        setLoaded(true);
      })
      .catch((e) => setLoadError(e.message));
  }, [id]);
  useEffect(load, [load]);

  const [iconPicked, setIconPicked] = useState(false); // elle ikon secildiyse isimden otomatik secme
  const setName = (name) => {
    const auto = !editing && !iconPicked ? autoIcon(name) : null;
    setF((x) => ({ ...x, name, ...(auto ?? (!editing && !iconPicked && !name.trim() ? { icon: EMPTY.icon, color: EMPTY.color } : {})) }));
  };
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  // Secili olana yeniden dokunmak bir sey degistirmez; baska olcume gecip donunce eski hedef geri gelir (UI-08)
  const kept = useRef({});
  const setMeasure = (measure, patch) => {
    if (measure === f.measure) return set({ ...patch });
    kept.current[f.measure] = { target: f.target, unit: f.unit, step: f.step };
    const fresh = { target: measure === 'check' ? null : TARGET_DEFAULT[measure], unit: UNIT_DEFAULT[measure] ?? '', step: null };
    set({ measure, ...(kept.current[measure] ?? fresh), ...patch });
  };
  const buildMeasure = useRef(null); // "Yapmak"tan "Bırakmak"a gecerken birakilan olcum; donunce geri gelir
  const setKind = (kind) => {
    if (kind === f.kind) return;
    if (kind === 'quit' && !QUIT_MEASURES.includes(f.measure)) {
      buildMeasure.current = f.measure;
      setMeasure('check', { kind });
    } else {
      setMeasure((kind === 'build' && buildMeasure.current) || f.measure, { kind });
      buildMeasure.current = null;
    }
  };
  const setFrequency = (frequency) => frequency !== f.frequency && set({ frequency, freqCount: COUNT_DEFAULT[frequency] ?? null });

  const toggleReminder = (on) => set({ reminderTime: on ? '21:30' : null });

  const [adding, setAdding] = useState(false);
  const addCategory = async () => {
    const name = (newCat ?? '').trim();
    if (!name || adding) return;
    setAdding(true);
    setError('');
    try {
      const c = await habitApi.createCategory(name);
      setCategories((list) => (list.some((x) => x.id === c.id) ? list : [...list, c]));
      set({ categoryId: c.id });
      setNewCat(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setAdding(false);
    }
  };

  // Sayili aliskanlikta her dokunusta eklenen miktar: secilmediyse hedefe gore onerilir (100 -> 10)
  const hasStep = f.kind === 'build' && (f.measure === 'count' || f.measure === 'duration');
  const target = f.target ?? TARGET_DEFAULT[f.measure];
  const stepValue = Math.min(target, f.step ?? suggestStep(target, f.measure));

  const save = async () => {
    setBusy(true);
    setError('');
    const body = { ...f, target: f.measure === 'check' ? null : f.target, unit: f.unit || null, mini: f.mini || null, step: hasStep ? stepValue : null, allowOver: hasStep ? f.allowOver : true };
    try {
      if (editing) await habitApi.update(id, body);
      else await habitApi.create(body);
      navigate(-1);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const noDay = f.frequency === 'days' && !f.freqDays.length; // sunucu da reddeder; nedeni gunlerin altinda yazar
  const quit = f.kind === 'quit';
  const summary = [frequencyText(f), f.anchor?.toLocaleLowerCase('tr-TR'), quit ? 'bırakıyorum' : f.mini ? `kolay hali: ${f.mini}` : null]
    .filter(Boolean)
    .join(' · ');

  // Kapali bolumde ne secili oldugu, acmadan gorunsun
  const extras = [
    f.measure !== 'check' && `${TARGET_LABEL[f.measure]}: ${String(target).replace('.', ',')}${f.unit ? ` ${f.unit}` : ''}`,
    !quit && f.mini && `Kolay hali: ${f.mini}`,
    f.anchor,
    categories.find((c) => c.id === f.categoryId)?.name,
  ].filter(Boolean);
  const missing = !f.name.trim() ? 'Kaydetmek için alışkanlığa bir ad yaz.' : noDay ? 'Kaydetmek için en az bir gün seç.' : '';

  return (
    <Screen className="craving">
      <div className="nav-bar">
        <button className="nav-btn" onClick={() => navigate(-1)}>
          Vazgeç
        </button>
        <div className="nav-title">{editing ? 'Alışkanlığı Düzenle' : 'Yeni Alışkanlık'}</div>
        <span />
      </div>

      {!loaded && (loadError ? (
        <>
          <Alert>{loadError}</Alert>
          <button className="btn btn-glass" onClick={load}>
            Tekrar dene
          </button>
        </>
      ) : (
        <Skeleton height={120} count={3} />
      ))}

      {loaded && (
        <>
          <div className="card form-card">
            <label htmlFor="ad" className="form-label">
              Ad
            </label>
            <input id="ad" className="input-plain" maxLength={60} placeholder="Örn. 20 sayfa kitap" value={f.name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="segmented in-card" role="group" aria-label="Tür">
            {[
              ['build', 'Yapmak istiyorum'],
              ['quit', 'Bırakmak istiyorum'],
            ].map(([k, label]) => (
              <button key={k} aria-pressed={f.kind === k} onClick={() => setKind(k)}>
                {label}
              </button>
            ))}
          </div>

          {!editing && !f.name.trim() && (
            <Link to="/kutuphane" className="row-card">
              <span className="badge badge-mono">
                <Sf name="book" size={20} />
              </span>
              <span style={{ flex: 1 }}>
                <b>Hazır alışkanlıklardan seç</b> <span className="sub">· 34 öneri</span>
              </span>
              <Sf name="chevron.right" size={16} stroke={2.2} style={{ color: 'var(--sub2)' }} />
            </Link>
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
                integer
                onChange={(v) => set({ freqCount: v })}
              />
            )}
            <div className="sub" style={{ fontSize: 'var(--fs-14)' }}>
              {noDay ? 'En az bir gün seç.' : `${frequencyText(f)} · ${FREQ_HELP[f.frequency]}`}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span className="form-label">Saat</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {f.reminderTime && (
                  <TimeSelect value={f.reminderTime} onChange={(t) => set({ reminderTime: t })} />
                )}
                <Switch checked={Boolean(f.reminderTime)} onChange={toggleReminder} label="Saat" />
              </span>
            </div>
            <div className="sub" style={{ fontSize: 'var(--fs-14)' }}>
              {notifyNative
                ? 'Seçtiğin saat Bugün ekranında yazar.'
                : 'Seçtiğin saat Bugün ekranında yazar. Bu saatte bildirim yalnızca Halka’nın telefon uygulamasında gelir; tarayıcıda istersen Bugün ekranına “Hatırlat” kutusunu ekleyip her gün tekrarlanan bir hatırlatıcı kur.'}
            </div>
            {notifyNative && f.reminderTime && <HabitNotifySetting />}
          </div>

          <button type="button" className="row-card" aria-expanded={more} aria-controls={more ? 'diger-ayarlar' : undefined} onClick={() => setMore(!more)}>
            <span className="form-more">
              <b>Diğer ayarlar</b>
              <span className="sub">{extras.length ? extras.join(' · ') : 'Ölçüm, kolay hali, ikon ve kategori'}</span>
            </span>
            <Sf name={more ? 'chevron.up' : 'chevron.down'} size={16} stroke={2.2} />
          </button>

          {more && (
            <div id="diger-ayarlar" className="form-extra">
              <div className="section-label">ÖLÇÜM</div>
              <div className="card form-card">
                <Chips options={quit ? MEASURES.filter((m) => QUIT_MEASURES.includes(m.id) || m.id === f.measure) : MEASURES} value={f.measure} onChange={(m) => setMeasure(m)} />
                {f.measure !== 'check' && (
                  <>
                    <Tip screen="habit-form" show={['habit-hold']} />
                    <Stepper
                      label={TARGET_LABEL[f.measure]}
                      value={f.target ?? TARGET_DEFAULT[f.measure]}
                      step={stepOf(f)}
                      min={stepOf(f)}
                      suffix={f.unit}
                      onChange={(v) => set({ target: v })}
                    />
                    {f.measure !== 'duration' && (
                      <input className="input-plain" maxLength={20} placeholder="Birim (örn. sayfa, bardak, dk)" value={f.unit} onChange={(e) => set({ unit: e.target.value })} />
                    )}
                    {hasStep && (
                      <Stepper
                        label="Her dokunuşta"
                        value={stepValue}
                        step={f.measure === 'duration' ? 5 : 1}
                        min={1}
                        max={target}
                        suffix={f.unit}
                        onChange={(v) => set({ step: v })}
                      />
                    )}
                    {hasStep && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                        <span className="form-label">Hedefi aşınca saymaya devam et</span>
                        <Switch checked={f.allowOver} onChange={(on) => set({ allowOver: on })} label="Hedefi aşınca saymaya devam et" />
                      </div>
                    )}
                  </>
                )}
                <div className="sub" style={{ fontSize: 'var(--fs-14)' }}>
                  {MEASURE_HELP[f.measure]}
                  {hasStep && (f.allowOver ? ' Hedef dolunca da sayım sürer (30 / 20 gibi).' : ' Hedef dolunca alışkanlık tamamlanır, sayım orada durur.')}
                </div>
              </div>

              <div className="card form-card">
                <label htmlFor="mini" className="form-label">
                  Zor günler için kolay hali
                </label>
                <input id="mini" className="input-plain" maxLength={60} placeholder="Örn. 1 sayfa" value={f.mini} onChange={(e) => set({ mini: e.target.value })} />

                <span className="form-label">Ne zaman yapacaksın?</span>
                <Chips options={[...ANCHORS.map((a) => ({ id: a, label: a })), { id: null, label: 'Yok' }]} value={f.anchor} onChange={(a) => set({ anchor: a })} />
                {f.anchor && (
                  <>
                    <div className="chain-preview">
                      <span>{f.anchor}</span>
                      <span>→</span>
                      <span>{f.name || 'bu alışkanlık'}</span>
                    </div>
                    <div className="sub" style={{ fontSize: 'var(--fs-14)' }}>
                      Alışkanlıkların Bugün ekranında bu sıraya göre dizilir.
                    </div>
                  </>
                )}
              </div>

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

              <div className="section-label">İKON</div>
              <div className="card form-card">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {PICKER.map((p) => (
                    <button
                      key={p.icon}
                      type="button"
                      className="icon-pick"
                      aria-label={p.icon}
                      aria-pressed={f.icon === p.icon}
                      style={{ background: p.color }}
                      onClick={() => {
                        setIconPicked(true);
                        set({ icon: p.icon, color: p.color });
                      }}
                    >
                      <Sf name={ICONS[p.icon]} size={20} />
                    </button>
                  ))}
                </div>
              </div>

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
            </div>
          )}

          {/* Kaydet hep elin altinda; neden kapali oldugu ve hata yaninda yazar (UI-07, UI-12) */}
          <div className="form-save">
            <Alert>{error}</Alert>
            {missing && <div className="small">{missing}</div>}
            <button className="btn btn-primary" disabled={busy || Boolean(missing)} onClick={save}>
              {busy ? 'Kaydediliyor…' : editing ? 'Kaydet' : 'Alışkanlığı ekle'}
            </button>
          </div>
        </>
      )}
    </Screen>
  );
}
