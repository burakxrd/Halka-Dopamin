import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cravingApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { Alert, Screen, Switch } from '../../ui/components.jsx';
import {
  BagIcon,
  BookIcon,
  CheckIcon,
  DropIcon,
  EllipsisIcon,
  IphoneIcon,
  PlayRectIcon,
  SmokeIcon,
  WalkIcon,
} from '../../ui/icons.jsx';

const DURATION = 90; // Durtuler cogu zaman 90 saniye icinde soner

const TYPES = [
  { id: 'social', label: 'Sosyal medya', Icon: IphoneIcon },
  { id: 'snack', label: 'Atıştırmalık', Icon: BagIcon },
  { id: 'video', label: 'Video / oyun', Icon: PlayRectIcon },
  { id: 'shopping', label: 'Alışveriş', Icon: BagIcon },
  { id: 'smoking', label: 'Sigara', Icon: SmokeIcon },
  { id: 'other', label: 'Başka bir şey', Icon: EllipsisIcon },
];

const OUTCOMES = [
  { id: 'passed', label: 'Hayır, isteğim geçti' },
  { id: 'still', label: 'Evet, hâlâ istiyorum' },
  { id: 'did', label: 'İstediğim şeyi yaptım' },
];

const ALTERNATIVES = [
  { id: 'walk', label: '5 dakika yürü', color: '#30c48d', Icon: WalkIcon },
  { id: 'read', label: '1 sayfa kitap oku', color: '#8b5cf6', Icon: BookIcon },
  { id: 'water', label: 'Bir bardak su iç', color: '#0a84ff', Icon: DropIcon },
];

const Check = () => (
  <span className="check">
    <CheckIcon size={20} stroke={2.4} />
  </span>
);

// 1. adim: cani ne istiyor? + kendine not + haftalik ozet
function SelectPhase({ onPick }) {
  const [summary, setSummary] = useState(null);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    cravingApi
      .summary()
      .then((s) => {
        setSummary(s);
        setNote(s.note ?? '');
      })
      .catch(() => setSummary({ weekPassed: null, passRate: null }));
  }, []);

  const [noteError, setNoteError] = useState('');
  const toggleEdit = async () => {
    if (!editing) return setEditing(true);
    setNoteError('');
    try {
      await cravingApi.saveNote(note);
      setEditing(false);
    } catch (e) {
      setNoteError(e.message); // yazi kutuda kalir, yeniden denenebilir
    }
  };

  return (
    <div className="phase">
      <div style={{ marginTop: 8 }}>
        <h1 style={{ fontSize: 30, fontWeight: 700 }}>Şu an canın ne istiyor?</h1>
        <div className="sub" style={{ fontSize: 16, marginTop: 6 }}>
          Birini seç. Ardından 90 saniyelik nefes egzersizi başlar.
        </div>
      </div>

      <div className="note-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="eyebrow">KENDİME NOT</span>
          <button className="note-btn" onClick={toggleEdit}>
            {editing ? 'Bitti' : note ? 'Düzenle' : 'Ekle'}
          </button>
        </div>
        <Alert>{noteError}</Alert>
        {editing ? (
          <textarea
            aria-label="Kendine not"
            rows={2}
            maxLength={200}
            autoFocus
            placeholder="Örn. Telefonu bırakınca daha iyi uyuyorum."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        ) : note ? (
          <div className="note-text">“{note}”</div>
        ) : (
          <div className="sub">Canın bir şey çektiğinde okumak için kendine bir not yaz.</div>
        )}
      </div>

      <div className="tile-grid">
        {TYPES.map(({ id, label, Icon }) => (
          <button key={id} className="type-tile" onClick={() => onPick(id)}>
            <span className="icon-chip">
              <Icon />
            </span>
            {label}
          </button>
        ))}
      </div>

      <div className="tile-grid" style={{ marginTop: 6 }}>
        <div className="stat">
          <b style={{ color: 'var(--green)' }}>{summary?.weekPassed ?? '—'}</b>
          <span className="small">kez vazgeçtin (bu hafta)</span>
        </div>
        <div className="stat">
          <b>{summary?.passRate != null ? `%${summary.passRate}` : '—'}</b>
          <span className="small">vazgeçme oranın</span>
        </div>
      </div>
    </div>
  );
}

const hint = (t) =>
  t < 10
    ? 'İlk saniyeler en zorudur. Nefesine odaklan.'
    : t >= 35 && t <= 50
      ? 'Yarısına geldin. Böyle devam et.'
      : t > 50
        ? 'Az kaldı. Nefes almaya devam et.'
        : 'Yavaşça nefes al ve ver.';

// 2. adim: 90 saniyelik nefes (4 sn al, 4 sn ver)
function BreathePhase({ typeLabel, onDone }) {
  const [t, setT] = useState(0);

  useEffect(() => {
    if (t >= DURATION) return onDone();
    const id = setTimeout(() => setT((x) => x + 1), 1000);
    return () => clearTimeout(id);
  }, [t, onDone]);
  // Her 4 saniyede yumusak nefes isareti, sonunda zil
  useEffect(() => {
    if (t >= DURATION) play('bell');
    else if (t % 4 === 0) play(Math.floor(t / 4) % 2 === 0 ? 'breathIn' : 'breathOut');
  }, [t]);

  const peak = t >= 35 && t <= 50; // dalganin tepesi: halka hafifce titrer

  return (
    <div className="phase breathe">
      <div className="eyebrow" style={{ fontSize: 13, marginTop: 8 }}>
        {typeLabel.toLocaleUpperCase('tr-TR')}
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15 }}>Bu istek birazdan azalacak.</div>
      <div className="sub" style={{ fontSize: 14, marginTop: -6 }}>
        90 saniye boyunca ekrandaki yazıya göre nefes al.
      </div>
      <div className="sub" style={{ fontSize: 16, minHeight: 22 }} aria-live="polite">
        {hint(t)}
      </div>

      <div className={`breathe-wrap ${peak ? 'peak' : ''}`}>
        <div className="breathe-ring">
          <div className="breathe-hole" role="timer" aria-label={`${DURATION - t} saniye kaldı`}>
            <div style={{ fontSize: 22, fontWeight: 600 }}>{Math.floor(t / 4) % 2 === 0 ? 'Nefes al' : 'Nefes ver'}</div>
            <b>{DURATION - t}</b>
            <div className="sub" style={{ fontSize: 14 }}>
              saniye
            </div>
          </div>
        </div>
      </div>

      <div className="progress">
        <div style={{ width: `${Math.round((t / DURATION) * 100)}%` }} />
      </div>
      <div style={{ display: 'flex', gap: 10, alignSelf: 'stretch', marginTop: 8 }}>
        <button className="btn btn-glass" style={{ color: 'var(--text)' }} onClick={onDone}>
          Egzersizi Bitir
        </button>
      </div>
    </div>
  );
}

// 3. adim: istek gecti mi? + alternatifler + arkadaslara haber
function ResultPhase({ result, setResult, busy, onFinish }) {
  const set = (patch) => setResult((r) => ({ ...r, ...patch }));
  return (
    <div className="phase" style={{ gap: 12 }}>
      <h1 style={{ margin: '8px 0 0', fontSize: 30, fontWeight: 700 }}>Hâlâ istiyor musun?</h1>
      {OUTCOMES.map((o) => (
        <button key={o.id} className="choice" aria-pressed={result.outcome === o.id} onClick={() => set({ outcome: o.id })}>
          {o.label}
          <Check />
        </button>
      ))}

      {result.outcome && (
        <div className="phase" style={{ gap: 12 }}>
          <div className="section-label">BUNUN YERİNE YAPABİLECEKLERİN</div>
          <div className="list-card">
            {ALTERNATIVES.map(({ id, label, color, Icon }) => (
              <button key={id} className="list-row" aria-pressed={result.alternative === id} onClick={() => set({ alternative: id })}>
                <span className="row-icon" style={{ background: color }}>
                  <Icon />
                </span>
                <span style={{ flex: 1 }}>{label}</span>
                <Check />
              </button>
            ))}
          </div>

          <div className="card" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <div style={{ fontSize: 17 }}>Arkadaşlarıma haber ver</div>
              <div className="small">Yalnızca “Bugün zorlandı” yazısını görürler. Canının ne istediğini görmezler.</div>
            </div>
            <Switch checked={result.notifyCircle} onChange={(v) => set({ notifyCircle: v })} label="Arkadaşlarıma haber ver" />
          </div>

          <button className="btn btn-primary" style={{ height: 56, borderRadius: 28, marginTop: 4 }} disabled={busy} onClick={onFinish}>
            Bugün’e Dön
          </button>
        </div>
      )}
    </div>
  );
}

export default function CravingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [phase, setPhase] = useState('select');
  const [type, setType] = useState(null);
  const [result, setResult] = useState({ outcome: null, alternative: null, notifyCircle: false });
  const saved = useRef(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Sonuc secildiyse ekrandan cikarken bir kez kaydedilir. Kaydedilemezse ekranda kalinir: kayit sessizce kaybolmasin.
  const save = async () => {
    if (saved.current || !result.outcome) return true;
    setSaving(true);
    setError('');
    try {
      await cravingApi.log({ type, ...result });
      saved.current = true;
      return true;
    } catch (e) {
      setError(`Kaydedilemedi: ${e.message}`);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const close = async () => {
    // Ikinci "Kapat" kaydetmeden cikar: baglanti yokken ekranda mahsur kalinmasin
    if (!error && !(await save())) return;
    // Uygulama icinden gelindiyse geri don, dogrudan acildiysa Bugun'e git
    location.key !== 'default' ? navigate(-1) : navigate('/');
  };

  const typeLabel = TYPES.find((x) => x.id === type)?.label ?? '';

  return (
    <Screen className="craving">
      <div className="nav-bar">
        <button className="nav-btn" disabled={saving} onClick={close}>
          Kapat
        </button>
        <div className="nav-title">Canım çekiyor</div>
        <div />
      </div>

      <Alert>{error}</Alert>
      {phase === 'select' && (
        <SelectPhase
          onPick={(id) => {
            setType(id);
            setPhase('breathe');
          }}
        />
      )}
      {phase === 'breathe' && <BreathePhase typeLabel={typeLabel} onDone={() => setPhase('result')} />}
      {phase === 'result' && (
        <ResultPhase
          result={result}
          setResult={setResult}
          busy={saving}
          onFinish={async () => {
            if (await save()) navigate('/');
          }}
        />
      )}
    </Screen>
  );
}
