import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { Alert, Screen, Switch } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { MODULES } from '../profile/ModulesPage.jsx';

const GOALS = [
  { id: 'screen', label: 'Daha az ekran', icon: 'iphone', color: '#5e5ce6' },
  { id: 'sleep', label: 'Daha iyi uyku', icon: 'moon', color: '#8b5cf6' },
  { id: 'focus', label: 'Odaklanmak', icon: 'target', color: '#ff9500' },
  { id: 'move', label: 'Daha hareketli', icon: 'figure.walk', color: '#30c48d' },
  { id: 'calm', label: 'Sakin bir zihin', icon: 'water.waves', color: '#20b8a0' },
  { id: 'read', label: 'Daha çok okumak', icon: 'book', color: '#ff375f' },
];

const HOURS = [
  ['morning', 'Sabah, uyanınca'],
  ['afternoon', 'Öğleden sonra'],
  ['evening', 'Akşam yemeğinden sonra'],
  ['night', '22:00 sonrası'],
];

// Hedefe gore onerilen baslangic aliskanliklari
const SUGGEST = {
  screen: [{ name: 'Yatakta telefon yok', sub: 'Bırakıyorum · 22:00 sonrası', icon: 'phone', color: '#ff375f', kind: 'quit', categoryName: 'Dijital denge' }],
  sleep: [{ name: '23:30’da ekranlar kapalı', sub: 'Her gün · mini: şarjı dışarıda bırak', icon: 'moon', color: '#8b5cf6', mini: 'şarjı dışarıda bırak', categoryName: 'Akşam' }],
  focus: [
    { name: '25 dk derin çalışma', sub: 'Hafta içi · mini: 5 dakika', icon: 'clock', color: '#5e5ce6', measure: 'duration', target: 25, unit: 'dk', frequency: 'days', freqDays: [0, 1, 2, 3, 4], mini: '5 dakika', categoryName: 'Zihin ve odak' },
    { name: 'Günün tek önceliği', sub: 'Her sabah · mini: bir cümle', icon: 'list', color: '#ff9500', mini: 'bir cümle', categoryName: 'Sabah rutini' },
  ],
  move: [{ name: '10 dk yürüyüş', sub: 'Her gün · mini: kapıya kadar', icon: 'walk', color: '#30c48d', measure: 'duration', target: 10, unit: 'dk', mini: 'kapıya kadar', categoryName: 'Sağlık' }],
  calm: [{ name: '3 nefes', sub: 'Her gün · öğleden sonra', icon: 'mind', color: '#20b8a0', categoryName: 'Zihin ve odak' }],
  read: [{ name: '20 sayfa kitap', sub: 'Her gün · mini: 1 sayfa', icon: 'book', color: '#8b5cf6', measure: 'count', target: 20, unit: 'sayfa', mini: '1 sayfa', categoryName: 'Zihin ve odak' }],
};

// Hedefe gore acilacak moduller
const GOAL_MODULES = {
  screen: ['modCraving', 'modPause'],
  sleep: ['modEvening'],
  focus: ['modFocus'],
  move: ['modCategories'],
  calm: ['modCraving'],
  read: ['modPrograms'],
};

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { update } = usePrefs();
  const [step, setStep] = useState(1);
  const [goals, setGoals] = useState(['screen', 'focus']);
  const [hour, setHour] = useState('night');
  const [off, setOff] = useState([]); // kapatilan oneriler
  const [modOverride, setModOverride] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pickGoal = (id) =>
    setGoals((g) => {
      if (g.includes(id)) return g.filter((x) => x !== id);
      const next = [...g, id];
      return next.length > 2 ? next.slice(1) : next; // en fazla iki
    });

  const suggestions = goals.flatMap((g) => SUGGEST[g]);
  const defaults = Object.fromEntries(MODULES.map(([k]) => [k, false]));
  goals.forEach((g) => GOAL_MODULES[g].forEach((k) => (defaults[k] = true)));
  defaults.modCategories ||= goals.length > 1;
  defaults.modDetailed = true; // Gelisim ekrani bos kalmasin
  const modules = { ...defaults, ...modOverride };

  const skip = async () => {
    await update({ onboarded: true });
    navigate('/', { replace: true });
  };

  const finish = async () => {
    setBusy(true);
    setError('');
    // Bildirim izni burada, baglamiyla birlikte istenir; reddedilirse uygulama yine calisir
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
    try {
      const items = suggestions.filter((s) => !off.includes(s.name)).map(({ sub, ...h }) => h);
      if (items.length) await habitApi.createMany(items);
      await update({ ...modules, hardHour: hour, onboarded: true });
      navigate('/', { replace: true });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Screen className="craving">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="steps" aria-label={`Adım ${step} / 3`}>
          {[1, 2, 3].map((i) => (
            <span key={i} className={i <= step ? 'on' : undefined} />
          ))}
        </div>
        <button className="nav-btn" onClick={skip}>
          Atla
        </button>
      </div>

      {step === 1 && (
        <div className="phase">
          <div>
            <h1 className="h1" style={{ fontSize: 30 }}>
              Neyi değiştirmek istiyorsun?
            </h1>
            <div className="sub" style={{ fontSize: 16, marginTop: 4 }}>
              En fazla iki tane seç. Sonra her zaman değiştirebilirsin.
            </div>
          </div>
          <div className="tile-grid">
            {GOALS.map((g) => (
              <button key={g.id} className="type-tile goal-tile" aria-pressed={goals.includes(g.id)} onClick={() => pickGoal(g.id)}>
                <span className="badge" style={{ background: g.color, width: 36, height: 36, borderRadius: 10 }}>
                  <Sf name={g.icon} size={19} />
                </span>
                {g.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="phase">
          <div>
            <h1 className="h1" style={{ fontSize: 30 }}>
              En zor saatin hangisi?
            </h1>
            <div className="sub" style={{ fontSize: 16, marginTop: 4 }}>
              O saatten 15 dakika önce nazikçe haber veririz.
            </div>
          </div>
          <div className="list-card">
            {HOURS.map(([id, label]) => (
              <button key={id} className="list-row" aria-pressed={hour === id} onClick={() => setHour(id)}>
                <span style={{ flex: 1 }}>{label}</span>
                <span className="check">
                  <Sf name="checkmark" size={18} stroke={2.4} />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="phase">
          <div>
            <h1 className="h1" style={{ fontSize: 30 }}>
              Senin için başlangıç
            </h1>
            <div className="sub" style={{ fontSize: 16, marginTop: 4 }}>
              Seçtiğin hedeflere göre küçük adımlar. İstemediğini kapat; sonra ekleyip çıkarabilirsin.
            </div>
          </div>
          <div className="list-card">
            {suggestions.map((s) => {
              const on = !off.includes(s.name);
              return (
                <button
                  key={s.name}
                  className="list-row"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setOff((o) => (on ? [...o, s.name] : o.filter((x) => x !== s.name)))}
                >
                  <span style={{ width: 4, alignSelf: 'stretch', margin: '8px 0', borderRadius: 2, background: s.color }} />
                  <span style={{ flex: 1, padding: '10px 0' }}>
                    <span style={{ display: 'block' }}>{s.name}</span>
                    <span className="small">{s.sub}</span>
                  </span>
                  <span className={`checkbox ${on ? 'on' : ''}`}>
                    <Sf name="checkmark" size={14} stroke={3} />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="banner" style={{ alignItems: 'flex-start' }}>
            <Sf name="water.waves" size={20} stroke={2} style={{ color: 'var(--acc)', flex: 'none' }} />
            <span>
              <b>Canım Çekiyor:</b> Bir dürtü geldiğinde Bugün ekranındaki bu butona dokun; 90 saniyede dalgayı birlikte geçiririz.
            </span>
          </div>
          <div className="section-label">UYGULAMANDA AÇIK OLACAKLAR</div>
          <div className="list-card">
            {MODULES.map(([k, t, d]) => (
              <div key={k} className="setting-row" style={{ padding: '10px 16px' }}>
                <span>
                  <span style={{ display: 'block' }}>{t}</span>
                  <span className="small">{d}</span>
                </span>
                <Switch checked={modules[k]} onChange={(v) => setModOverride((o) => ({ ...o, [k]: v }))} label={t} />
              </div>
            ))}
          </div>
          <div className="small">Hedeflerine göre seçildi. Profil › Uygulamanı düzenle’den istediğin zaman değiştirebilirsin.</div>
        </div>
      )}

      <Alert>{error}</Alert>
      {step < 3 ? (
        <button className="btn btn-primary" disabled={step === 1 && !goals.length} onClick={() => setStep(step + 1)}>
          Devam
        </button>
      ) : (
        <button className="btn btn-primary" disabled={busy} onClick={finish}>
          Bu Alışkanlıklarla Başla
        </button>
      )}
    </Screen>
  );
}
