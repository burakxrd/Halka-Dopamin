import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { activityApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Sheet, Skeleton } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { DESCRIPTION_MAX, DESCRIPTION_MIN, IDEAS, endsLabel, progressText } from './activityMeta.js';

// Arkadaslar sayfasindaki "Ortak Projeler": grubun birlikte calistigi konular
export default function Workspace() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [creating, setCreating] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const load = useCallback(() => activityApi.list().then(setData).catch(() => {}), []);
  usePoll(load, 30_000);

  if (!data) return <Skeleton height={96} />;
  const open = data.activities.filter((a) => a.status === 'active');
  const done = data.activities.filter((a) => a.status !== 'active');

  return (
    <>
      <div className="section-label">ORTAK PROJELER</div>
      {open.length === 0 && (
        <div className="card sub" style={{ fontSize: 15 }}>
          Grupça bir konu üzerinde birlikte çalışın. Projeyi birkaç cümleyle anlatın, herkes kendi görevini üstlensin ve yaptığını paylaşsın.
        </div>
      )}
      {open.map((a) => (
        <ProjectCard key={a.id} a={a} onOpen={() => navigate(`/arkadaslar/aktivite/${a.id}`)} />
      ))}
      {open.length < data.maxActive ? (
        <button className="dashed-btn" onClick={() => setCreating(true)}>
          + Yeni Proje Başlat
        </button>
      ) : (
        <div className="small" style={{ textAlign: 'center' }}>
          Aynı anda en fazla {data.maxActive} proje açık olabilir. Yenisi için birini bitirin.
        </div>
      )}
      {done.length > 0 && (
        <button className="nav-btn" style={{ alignSelf: 'center', fontSize: 15 }} onClick={() => setShowDone(!showDone)}>
          {showDone ? 'Bitenleri gizle' : `Biten projeler (${done.length})`}
        </button>
      )}
      {showDone && (
        <div className="list-card">
          {done.map((a) => (
            <button key={a.id} className="list-row" onClick={() => navigate(`/arkadaslar/aktivite/${a.id}`)}>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block' }}>{a.title}</span>
                <span className="small">{progressText(a.progress)}</span>
              </span>
              <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
            </button>
          ))}
        </div>
      )}

      {creating && (
        <NewProjectSheet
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

function ProjectCard({ a, onOpen }) {
  const ends = endsLabel(a.endsOn);
  return (
    <button className="card activity-card" onClick={onOpen}>
      <span className="activity-head">
        <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
          <Sf name="lightbulb" size={16} stroke={2} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 17 }}>{a.title}</b>
          {ends && <span className="small">{ends}</span>}
        </span>
        <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
      </span>
      {a.description && <span className="activity-desc">{a.description}</span>}
      {a.progress.percent != null && (
        <span className="progress" aria-hidden="true">
          <span style={{ display: 'block', width: `${a.progress.percent}%` }} />
        </span>
      )}
      <span className="small">{progressText(a.progress)}</span>
    </button>
  );
}

function NewProjectSheet({ onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const short = description.trim().length < DESCRIPTION_MIN;
  const valid = title.trim().length >= 3 && !short;

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const { id } = await activityApi.create({ title, description, endsOn: endsOn || null });
      onCreated(id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Sheet title="Yeni Ortak Proje" action="Vazgeç" onClose={onClose}>
      <div className="sub" style={{ fontSize: 15 }}>
        Grupça üzerinde çalışacağınız bir konu seçin ve projeyi birkaç cümleyle anlatın. Sonra herkes kendi görevini üstlenir.
      </div>
      <input className="input-plain" aria-label="Projenin konusu" placeholder="Projenin konusu" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea
        className="input-plain"
        style={{ height: 120, padding: 12, resize: 'none', lineHeight: 1.35 }}
        aria-label="Projeyi birkaç cümleyle anlat"
        placeholder="Projeyi birkaç cümleyle anlat: ne yapacaksınız, amacınız ne?"
        maxLength={DESCRIPTION_MAX}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      {description && short && <div className="small">Biraz daha anlat; birkaç cümle yeterli.</div>}
      <div className="small" style={{ marginBottom: -4 }}>
        Fikir mi lazım?
      </div>
      <div className="chips">
        {IDEAS.map((i) => (
          <button
            key={i.title}
            type="button"
            className="chip"
            aria-pressed={title === i.title}
            onClick={() => {
              setTitle(i.title);
              setDescription(i.description);
            }}
          >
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
        Projeyi Başlat
      </button>
    </Sheet>
  );
}
