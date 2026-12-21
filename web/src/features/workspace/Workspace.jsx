import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { activityApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Alert, Sheet, Skeleton } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { DESCRIPTION_MAX, DESCRIPTION_MIN, IDEAS, endsLabel, progressText } from './activityMeta.js';
import { CountdownText } from './Countdown.jsx';
import DateSelect from '../../ui/DateSelect.jsx';
import { lower, upper, wordsFor } from '../classes/groupTypes.js';

// Arkadas grubu sayfasindaki "Ortak Projeler" (circleId): grubun birlikte calistigi konular.
// classId verilirse grubun projeleri (turune gore Dersler, Projeler, Modüller, Etkinlikler): yalnizca yoneticiler acar.
export default function Workspace({ classId = null, circleId = null, type = 'class', teacher = false, locked = false }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const isClass = Boolean(classId);
  const canCreate = !isClass || (teacher && !locked); // salt okunur grupta proje acilmaz
  const w = wordsFor(type);

  const load = useCallback(
    () =>
      activityApi
        .list({ classId, circleId })
        .then((d) => {
          setData(d);
          setError('');
        })
        .catch((e) => setError(e.message)),
    [classId, circleId],
  );
  usePoll(load, 30_000);

  if (!data) return error ? <Alert>{error}</Alert> : <Skeleton height={96} />;
  const open = data.activities.filter((a) => a.status === 'active');
  const done = data.activities.filter((a) => a.status !== 'active');

  return (
    <>
      <div className="section-label">{isClass ? upper(w.projects) : 'ORTAK PROJELER'}</div>
      {open.length === 0 && (
        <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>
          {!isClass
            ? 'Grupça bir konu üzerinde birlikte çalışın. Projeyi birkaç cümleyle anlatın, herkes bir rol alsın ve yaptığını paylaşsın.'
            : locked
              ? `Bu grupta ${lower(w.project)} yok.`
              : teacher
                ? `${w.project} aç, teslim günüyle ${lower(w.task)} ver, duyuru yaz; kimin teslim ettiğini buradan gör.`
                : `Henüz ${lower(w.project)} açılmadı.`}
        </div>
      )}
      {open.map((a) => (
        <ProjectCard key={a.id} a={a} onOpen={() => navigate(`/arkadaslar/aktivite/${a.id}`)} />
      ))}
      {canCreate &&
        (open.length < data.maxActive ? (
          <button className="dashed-btn" onClick={() => setCreating(true)}>
            {isClass ? `+ Yeni ${w.project} Aç` : '+ Yeni Proje Başlat'}
          </button>
        ) : (
          <div className="small" style={{ textAlign: 'center' }}>
            Aynı anda en fazla {data.maxActive} {isClass ? lower(w.project) : 'proje'} açık olabilir. Yenisi için birini bitirin.
          </div>
        ))}
      {done.length > 0 && (
        <button className="nav-btn" style={{ alignSelf: 'center', fontSize: 'var(--fs-16)' }} onClick={() => setShowDone(!showDone)}>
          {showDone ? 'Bitenleri gizle' : `Biten ${isClass ? lower(w.projects) : 'projeler'} (${done.length})`}
        </button>
      )}
      {showDone && (
        <div className="list-card">
          {done.map((a) => (
            <button key={a.id} className="list-row" onClick={() => navigate(`/arkadaslar/aktivite/${a.id}`)}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', overflowWrap: 'anywhere' }}>{a.title}</span>
                <span className="small">{progressText(a.progress)}</span>
              </span>
              <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
            </button>
          ))}
        </div>
      )}

      {creating && (
        <NewProjectSheet
          classId={classId}
          circleId={circleId}
          w={w}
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
  const ends = endsLabel(a.endsOn, a.progress.today);
  return (
    <button className="card activity-card" onClick={onOpen}>
      <span className="activity-head">
        <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
          <Sf name="lightbulb" size={16} stroke={2} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 'var(--fs-16)', overflowWrap: 'anywhere' }}>{a.title}</b>
          {ends && (
            <span className="small">
              {ends}
              {a.endsOn >= a.progress.today && (
                <>
                  {' · '}
                  <CountdownText endsAt={a.endsAt} />
                </>
              )}
            </span>
          )}
        </span>
        <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
      </span>
      {a.description && <span className="activity-desc">{a.description}</span>}
      <span className="small">{progressText(a.progress)}</span>
    </button>
  );
}

function NewProjectSheet({ classId = null, circleId = null, w, onClose, onCreated }) {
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
      const { id } = await activityApi.create({ title, description, endsOn: endsOn || null, ...(classId ? { classId } : { circleId }) });
      onCreated(id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Sheet title={classId ? `Yeni ${w.project}` : 'Yeni Ortak Proje'} action="Vazgeç" onClose={onClose}>
      <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
        {classId
          ? `Konuyu yaz ve birkaç cümleyle anlat. ${w.tasks} buradan verilir.`
          : 'Grupça üzerinde çalışacağınız bir konu seçin ve projeyi birkaç cümleyle anlatın. Sonra herkes bir rol alır.'}
      </div>
      <input
        className="input-plain"
        aria-label={classId ? `${w.project} konusu` : 'Projenin konusu'}
        placeholder={classId ? `${w.project} konusu` : 'Projenin konusu'}
        maxLength={80}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <textarea
        className="input-plain"
        style={{ height: 120, padding: 12, resize: 'none', lineHeight: 1.35 }}
        aria-label={classId ? 'Birkaç cümleyle anlat' : 'Projeyi birkaç cümleyle anlat'}
        placeholder={classId ? 'Birkaç cümleyle anlat: ne yapacaksınız, amaç ne?' : 'Projeyi birkaç cümleyle anlat: ne yapacaksınız, amacınız ne?'}
        maxLength={DESCRIPTION_MAX}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      {description && short && <div className="small">Biraz daha anlat; birkaç cümle yeterli.</div>}
      {!classId && (
        <>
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
        </>
      )}
      <div className="setting-row" style={{ padding: 0, borderBottom: 0, flexWrap: 'wrap', gap: 8 }}>
        <span>Bitiş tarihi (isteğe bağlı)</span>
        <DateSelect label="Bitiş tarihi" optional value={endsOn} onChange={setEndsOn} />
      </div>
      {error && (
        <div className="small" role="alert" style={{ color: 'var(--red-text)' }}>
          {error}
        </div>
      )}
      <button className="btn btn-primary" disabled={!valid || busy} onClick={save}>
        {classId ? `${w.project} Aç` : 'Projeyi Başlat'}
      </button>
    </Sheet>
  );
}
