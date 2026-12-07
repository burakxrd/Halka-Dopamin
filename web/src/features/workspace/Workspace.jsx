import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { activityApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Sheet, Skeleton } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { IDEAS, KINDS, endsLabel, progressText } from './activityMeta.js';

// Arkadaslar sayfasindaki "Ortak Alan": grubun ortak aktiviteleri
export default function Workspace({ toast }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [creating, setCreating] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const load = useCallback(() => activityApi.list().then(setData).catch(() => {}), []);
  usePoll(load, 30_000);

  const reportToday = async (a) => {
    try {
      await activityApi.report(a.id, {});
      play('done');
      toast('Bugün yaptın olarak eklendi');
    } catch (e) {
      toast(e.message);
    }
    load();
  };

  if (!data) return <Skeleton height={96} />;
  const open = data.activities.filter((a) => a.status === 'active');
  const done = data.activities.filter((a) => a.status !== 'active');

  return (
    <>
      <div className="section-label">ORTAK ALAN</div>
      {open.length === 0 && (
        <div className="card sub" style={{ fontSize: 15 }}>
          Grupça birlikte yapacağınız bir şey belirleyin. Herkes kendi görevini yazar, yaptıkça buraya raporlar.
        </div>
      )}
      {open.map((a) => (
        <ActivityCard key={a.id} a={a} onOpen={() => navigate(`/arkadaslar/aktivite/${a.id}`)} onToday={() => reportToday(a)} />
      ))}
      {open.length < data.maxActive && (
        <button className="dashed-btn" onClick={() => setCreating(true)}>
          + Ortak Aktivite Başlat
        </button>
      )}
      {done.length > 0 && (
        <button className="nav-btn" style={{ alignSelf: 'center', fontSize: 15 }} onClick={() => setShowDone(!showDone)}>
          {showDone ? 'Bitenleri gizle' : `Biten aktiviteler (${done.length})`}
        </button>
      )}
      {showDone && (
        <div className="list-card">
          {done.map((a) => (
            <button key={a.id} className="list-row" onClick={() => navigate(`/arkadaslar/aktivite/${a.id}`)}>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block' }}>{a.title}</span>
                <span className="small">{progressText(a)}</span>
              </span>
              <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
            </button>
          ))}
        </div>
      )}

      {creating && (
        <NewActivitySheet
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            play('done');
            navigate(`/arkadaslar/aktivite/${id}`);
          }}
        />
      )}
    </>
  );
}

function ActivityCard({ a, onOpen, onToday }) {
  const ends = endsLabel(a.endsOn);
  return (
    <div className="card activity-card">
      <button className="activity-head" onClick={onOpen}>
        <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
          <Sf name={KINDS[a.kind].icon} size={16} stroke={2} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 17 }}>{a.title}</b>
          <span className="small">
            {KINDS[a.kind].label}
            {ends && ` · ${ends}`}
          </span>
        </span>
        <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
      </button>
      {a.progress.percent != null && (
        <div className="progress" aria-hidden="true">
          <div style={{ width: `${a.progress.percent}%` }} />
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="small" style={{ flex: 1 }}>
          {progressText(a)}
          {a.progress.percent != null && ` · %${a.progress.percent}`}
        </span>
        {a.kind === 'daily' ? (
          <button className="nav-btn" style={{ fontSize: 15, minHeight: 32, color: a.reportedToday ? 'var(--green)' : undefined }} disabled={a.reportedToday} onClick={onToday}>
            {a.reportedToday ? 'Bugün yaptın' : 'Bugün Yaptım'}
          </button>
        ) : (
          <button className="nav-btn" style={{ fontSize: 15, minHeight: 32 }} onClick={onOpen}>
            Raporla
          </button>
        )}
      </div>
    </div>
  );
}

function NewActivitySheet({ onClose, onCreated }) {
  const [kind, setKind] = useState('target');
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [unit, setUnit] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const valid = title.trim().length >= 3 && (kind !== 'target' || (Number(String(target).replace(',', '.')) > 0 && unit.trim()));

  const pick = (idea) => {
    setTitle(idea.title);
    if (idea.target) setTarget(String(idea.target));
    if (idea.unit) setUnit(idea.unit);
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const { id } = await activityApi.create({ title, kind, target, unit, endsOn: endsOn || null });
      onCreated(id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Sheet title="Ortak Aktivite" action="Vazgeç" onClose={onClose}>
      <div className="segmented" role="group" aria-label="Aktivite türü">
        {Object.entries(KINDS).map(([k, m]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="sub" style={{ fontSize: 15 }}>
        {KINDS[kind].hint}
      </div>
      <input className="input-plain" aria-label="Aktivitenin adı" placeholder="Aktivitenin adı" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      {kind === 'target' && (
        <div style={{ display: 'flex', gap: 10 }}>
          <input
            className="input-plain"
            style={{ flex: 1, minWidth: 0 }}
            aria-label="Hedef sayı"
            placeholder="Hedef (20)"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
          <input className="input-plain" style={{ flex: 1, minWidth: 0 }} aria-label="Birim" placeholder="Birim (kitap)" maxLength={20} value={unit} onChange={(e) => setUnit(e.target.value)} />
        </div>
      )}
      <div className="chips">
        {IDEAS[kind].map((i) => (
          <button key={i.title} type="button" className="chip" aria-pressed={title === i.title} onClick={() => pick(i)}>
            {i.title}
          </button>
        ))}
      </div>
      <label className="setting-row" style={{ padding: 0, borderBottom: 0 }}>
        <span>Bitiş tarihi (isteğe bağlı)</span>
        <input type="date" className="time-input" value={endsOn} min={new Date().toLocaleDateString('sv')} onChange={(e) => setEndsOn(e.target.value)} />
      </label>
      {error && (
        <div className="small" role="alert" style={{ color: 'var(--red)' }}>
          {error}
        </div>
      )}
      <button className="btn btn-primary" disabled={!valid || busy} onClick={save}>
        Başlat
      </button>
    </Sheet>
  );
}
