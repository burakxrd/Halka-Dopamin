import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { useAuth } from '../../core/AuthContext.jsx';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { Alert, LogoMark, Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

const GOALS = [
  { id: 'screen', label: 'Telefonu daha az kullanmak', icon: 'iphone', color: '#5e5ce6' },
  { id: 'sleep', label: 'Daha iyi uyumak', icon: 'moon', color: '#8b5cf6' },
  { id: 'focus', label: 'Daha iyi odaklanmak', icon: 'target', color: '#ff9500' },
  { id: 'move', label: 'Daha çok hareket etmek', icon: 'figure.walk', color: '#30c48d' },
  { id: 'calm', label: 'Daha sakin olmak', icon: 'water.waves', color: '#20b8a0' },
  { id: 'read', label: 'Daha çok okumak', icon: 'book', color: '#ff375f' },
];

// Hedefe gore onerilen baslangic aliskanliklari
const SUGGEST = {
  screen: [{ name: 'Yatakta telefon yok', sub: 'Her gün', icon: 'phone', color: '#ff375f', kind: 'quit', categoryName: 'Telefon kullanımı' }],
  sleep: [{ name: '23:30’da ekranları kapat', sub: 'Her gün', icon: 'moon', color: '#8b5cf6', mini: 'telefonu başka odada şarj et', categoryName: 'Akşam' }],
  focus: [
    { name: '25 dk odaklanarak çalış', sub: 'Hafta içi her gün', icon: 'clock', color: '#5e5ce6', measure: 'duration', target: 25, unit: 'dk', frequency: 'days', freqDays: [0, 1, 2, 3, 4], mini: '5 dakika', categoryName: 'Zihin ve odak' },
    { name: 'Günün en önemli işini seç', sub: 'Her gün', icon: 'list', color: '#ff9500', categoryName: 'Sabah rutini' },
  ],
  move: [{ name: '10 dk yürüyüş', sub: 'Her gün', icon: 'walk', color: '#30c48d', measure: 'duration', target: 10, unit: 'dk', mini: '2 dakika', categoryName: 'Sağlık' }],
  calm: [{ name: '3 derin nefes al', sub: 'Her gün', icon: 'mind', color: '#20b8a0', categoryName: 'Zihin ve odak' }],
  read: [{ name: '20 sayfa kitap', sub: 'Her gün', icon: 'book', color: '#8b5cf6', measure: 'count', target: 20, unit: 'sayfa', mini: '1 sayfa', categoryName: 'Zihin ve odak' }],
};

// Gercek satirin aynisi: kullanici isaretlemeyi burada dener
function TryRow() {
  const [done, setDone] = useState(false);
  return (
    <>
      <div className={`habit-row ${done ? 'done' : ''}`} style={{ '--c': '#0a84ff' }}>
        <span className="fill" style={{ width: done ? '100%' : 0 }} />
        <span className="ic">
          <Sf name="drop" size={20} />
        </span>
        <span className="txt">
          <b>Bir bardak su iç</b>
          <span>{done ? 'tamamlandı' : 'yapınca yuvarlağa dokun'}</span>
        </span>
        <button className="tap" aria-label={done ? 'Geri al' : 'Tamamla'} onClick={() => {
          play(done ? 'undo' : 'done');
          setDone(!done);
        }}>
          {done ? (
            <span className="tick">
              <Sf name="checkmark" size={18} stroke={2.6} />
            </span>
          ) : (
            <span className="empty-circle" />
          )}
        </button>
      </div>
      <div className="small" aria-live="polite">
        {done ? 'Harika! İşaretlemek bu kadar kolay.' : 'Denemek için sağdaki yuvarlağa dokun.'}
      </div>
    </>
  );
}

const Badge = ({ color, children }) => (
  <span className="badge" style={{ background: color, width: 84, height: 84, borderRadius: 24, fontSize: 44 }}>
    {children}
  </span>
);

const intro = (name) => [
  { title: `Hoş geldin, ${name}!`, text: 'Halka, iyi alışkanlıklar kazanmana ve telefonda daha az vakit geçirmene yardım eder. Uygulamayı kısaca tanıyalım.', art: <LogoMark size={130} /> },
  { title: 'Alışkanlıklarını işaretle', text: 'Alışkanlıkların Bugün ekranında listelenir. Yaptıkça işaretlersin ve günlük halkan dolar.', art: <TryRow /> },
  {
    title: 'Zorlandığında yardım al',
    text: 'Canın telefona bakmak, atıştırmak ya da sigara içmek istediğinde “Canım Çekiyor” düğmesine dokun. 90 saniyelik nefes egzersizi sana yardım eder.',
    art: (
      <Badge color="#ff375f">
        <Sf name="water.waves" size={44} />
      </Badge>
    ),
  },
  {
    title: 'Arkadaşlarını davet et',
    text: 'Gruplar ekranında birbirinizin yaptıklarını görebilir, birbirinizi dürtebilir ve satranç gibi oyunlar oynayabilirsiniz.',
    art: (
      <div style={{ display: 'flex', gap: 14 }}>
        <Badge color="#20b8a0">
          <Sf name="hand.point" size={44} />
        </Badge>
        <Badge color="#5e5ce6">{'♞︎'}</Badge>
      </div>
    ),
  },
];

// Yeni hesap: hos geldin + tanitim, sonra hedef ve ilk aliskanliklar.
// ?bolum=tanitim yalnizca tanitimi (Profil), ?bolum=hedef yalnizca hedef secimini (Bugun) acar.
export default function OnboardingPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const part = params.get('bolum');
  const { user } = useAuth();
  const { prefs, update } = usePrefs();
  const slides = part === 'hedef' ? [] : intro(user.name.trim().split(/\s+/)[0]);
  const total = slides.length + (part === 'tanitim' ? 0 : 2);
  const [step, setStep] = useState(0);
  const [goals, setGoals] = useState([]);
  const [off, setOff] = useState([]); // kapatilan oneriler
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const slide = slides[step];
  const stage = step - slides.length; // 0: hedef, 1: oneriler
  const last = step === total - 1;

  const pickGoal = (id) =>
    setGoals((g) => {
      if (g.includes(id)) return g.filter((x) => x !== id);
      // En fazla iki: ucuncu secim eskisini sessizce dusurmesin, secimi kaldirmak gereksin
      return g.length >= 2 ? g : [...g, id];
    });
  const suggestions = goals.flatMap((g) => SUGGEST[g]);
  const chosen = suggestions.filter((s) => !off.includes(s.name));

  const leave = async () => {
    if (part === 'tanitim') return navigate('/profil', { replace: true });
    if (prefs.onboarded) {
      await update({ onboarded: true });
      return navigate('/', { replace: true });
    }
    // Ilk kez: Bugun bos baslar (kullanici bloklari kendi ekler), ardindan 1 dakikalik baslangic odak testi
    await update({ onboarded: true, todayLayout: [] });
    navigate('/odak-testi?baslangic=1', { replace: true });
  };

  const finish = async () => {
    setBusy(true);
    setError('');
    try {
      if (chosen.length) await habitApi.createMany(chosen.map(({ sub: _sub, ...h }) => h));
      await leave();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const next = () => {
    if (!last) return setStep(step + 1);
    return part === 'tanitim' ? leave() : finish();
  };

  return (
    <Screen className="craving">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="steps" aria-label={`Adım ${step + 1} / ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={i <= step ? 'on' : undefined} />
          ))}
        </div>
        <button className="nav-btn" onClick={() => (slide && part !== 'tanitim' ? setStep(slides.length) : leave())}>
          {part === 'tanitim' ? 'Kapat' : slide ? 'Tanıtımı Geç' : 'Atla'}
        </button>
      </div>

      {slide && (
        <div key={step} className="phase intro">
          <div className="intro-art">{slide.art}</div>
          <h1 className="h1" style={{ fontSize: 30 }}>
            {slide.title}
          </h1>
          <div className="sub">{slide.text}</div>
        </div>
      )}

      {stage === 0 && (
        <div className="phase">
          <div>
            <h1 className="h1" style={{ fontSize: 30 }}>
              Hedefin ne?
            </h1>
            <div className="sub" style={{ fontSize: 16, marginTop: 4 }}>
              Bir ya da iki hedef seç. Sana uygun alışkanlıklar önereceğiz.
            </div>
          </div>
          <div className="tile-grid">
            {GOALS.map((g) => (
              <button key={g.id} className="type-tile goal-tile" aria-pressed={goals.includes(g.id)} disabled={goals.length >= 2 && !goals.includes(g.id)} onClick={() => pickGoal(g.id)}>
                <span className="badge" style={{ background: g.color, width: 36, height: 36, borderRadius: 10 }}>
                  <Sf name={g.icon} size={19} />
                </span>
                {g.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {stage === 1 && (
        <div className="phase">
          <div>
            <h1 className="h1" style={{ fontSize: 30 }}>
              Sana önerdiğimiz alışkanlıklar
            </h1>
            <div className="sub" style={{ fontSize: 16, marginTop: 4 }}>
              İstemediğinin işaretini kaldır. Daha sonra yenilerini ekleyebilirsin.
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
        </div>
      )}

      <Alert>{error}</Alert>
      <button className="btn btn-primary" disabled={busy || (stage === 0 && !goals.length)} onClick={next}>
        {!last ? 'Devam' : part === 'tanitim' ? 'Bitti' : chosen.length ? 'Alışkanlıkları Ekle ve Başla' : 'Başla'}
      </button>
      {step > 0 && (
        <button className="nav-btn" style={{ alignSelf: 'center' }} onClick={() => setStep(step - 1)}>
          Geri
        </button>
      )}
    </Screen>
  );
}
