import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { activityApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Alert, BackLink, Screen, Sheet, Skeleton, Switch, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { MEMBER_COLORS } from '../friends/FriendsPage.jsx';
import { KINDS, dayLabel, endsLabel, fmt, progressText } from './activityMeta.js';

const initial = (name) => name.charAt(0).toLocaleUpperCase('tr-TR');

// Bir ortak aktivite: ilerleme, herkesin kendi gorevi, rapor akisi
export default function ActivityPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [a, setA] = useState(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null);
  const [toast, toastView] = useToast();

  const load = useCallback(
    () =>
      activityApi
        .get(id)
        .then((d) => {
          setA(d);
          setError('');
        })
        .catch((e) => setError(e.message)),
    [id],
  );
  usePoll(load, 20_000);

  const act = async (fn, { msg, sound, close = true } = {}) => {
    try {
      await fn();
      if (sound) play(sound);
      if (msg) toast(msg);
      if (close) setSheet(null);
      await load();
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  };

  const active = a?.status === 'active';
  const me = a?.tasks.find((t) => t.me);
  const colorOf = (name) => MEMBER_COLORS[Math.max(0, a.tasks.findIndex((t) => t.name === name)) % MEMBER_COLORS.length];

  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to="/arkadaslar">Arkadaşlar</BackLink>
        {a?.canManage && (
          <button className="nav-btn" onClick={() => setSheet('manage')}>
            Düzenle
          </button>
        )}
      </div>
      <Alert>{error}</Alert>
      {!a && !error && <Skeleton height={140} count={2} />}
      {a && (
        <>
          <div>
            <div className="eyebrow">{KINDS[a.kind].label.toLocaleUpperCase('tr-TR')}</div>
            <h1 className="h1">{a.title}</h1>
            <div className="sub">{active ? (endsLabel(a.endsOn) ?? KINDS[a.kind].hint) : 'Bu aktivite bitti.'}</div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
              <b style={{ fontSize: 17 }}>{progressText(a)}</b>
              {a.progress.percent != null && <span className="sub">%{a.progress.percent}</span>}
            </div>
            {a.progress.percent != null && (
              <div className="progress" aria-hidden="true">
                <div style={{ width: `${a.progress.percent}%` }} />
              </div>
            )}
            {active &&
              (a.kind === 'daily' && a.reportedToday ? (
                <div className="small" style={{ color: 'var(--green)', textAlign: 'center' }}>
                  Bugün yaptın. Yarın tekrar raporlayabilirsin.
                </div>
              ) : (
                <button className="btn btn-primary" onClick={() => setSheet('report')}>
                  {a.kind === 'daily' ? 'Bugün Yaptım' : 'Yaptığımı Raporla'}
                </button>
              ))}
          </div>

          <div className="section-label">HERKESİN GÖREVİ</div>
          <div className="list-card">
            {a.tasks.map((t, i) => (
              <div key={t.id} className="list-row feed-row">
                <span className="row-icon" style={{ background: MEMBER_COLORS[i % MEMBER_COLORS.length], borderRadius: '50%', fontWeight: 700, color: '#fff' }}>
                  {initial(t.name)}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block' }}>
                    {t.me ? 'Sen' : t.name}
                    {t.done && <Sf name="checkmark" size={15} stroke={2.6} style={{ color: 'var(--green)', marginLeft: 6, verticalAlign: -2 }} />}
                  </b>
                  <span className="small" style={{ display: 'block', textDecoration: t.done ? 'line-through' : undefined }}>
                    {t.task ?? (t.me ? 'Kendine bir görev yaz' : 'Henüz görev yazmadı')}
                  </span>
                  <span className="small" style={{ display: 'block' }}>{contribution(a, t)}</span>
                </span>
                {t.me && active && (
                  <button className="nav-btn" style={{ fontSize: 15, minHeight: 32 }} onClick={() => setSheet('task')}>
                    {t.task ? 'Değiştir' : 'Yaz'}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="section-label">AKIŞ</div>
          {a.reports.length === 0 ? (
            <div className="card sub" style={{ fontSize: 15 }}>
              Henüz kimse raporlamadı. İlk sen başla.
            </div>
          ) : (
            <div className="list-card">
              {a.reports.map((r) => (
                <div key={r.id} className="list-row feed-row">
                  <span className="row-icon" style={{ background: colorOf(r.name), borderRadius: '50%', fontWeight: 700, color: '#fff' }}>
                    {initial(r.name)}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block' }}>
                      <b>{r.me ? 'Sen' : r.name}</b> {reportLine(a, r)}
                    </span>
                    {r.note && <span style={{ display: 'block', fontSize: 15, overflowWrap: 'anywhere' }}>“{r.note}”</span>}
                    <span className="small">{dayLabel(r.day)}</span>
                  </span>
                  {r.me ? (
                    <button className="nav-btn" style={{ fontSize: 14, minHeight: 32, color: 'var(--sub)' }} onClick={() => setSheet({ remove: r.id })}>
                      Sil
                    </button>
                  ) : (
                    <button
                      className="like-btn"
                      aria-pressed={r.likedByMe}
                      aria-label={r.likedByMe ? 'Beğeniyi geri al' : 'Beğen'}
                      onClick={() => act(() => activityApi.like(a.id, r.id, !r.likedByMe), { sound: r.likedByMe ? null : 'pop', close: false })}
                    >
                      <Sf name="heart" size={18} stroke={2} style={r.likedByMe ? { fill: 'currentColor' } : undefined} />
                      {r.likes > 0 && r.likes}
                    </button>
                  )}
                  {r.me && r.likes > 0 && (
                    <span className="small" style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#ff375f' }}>
                      <Sf name="heart" size={14} stroke={2} style={{ fill: 'currentColor' }} />
                      {r.likes}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {sheet === 'report' && a && <ReportSheet a={a} onClose={() => setSheet(null)} onSave={(d) => act(() => activityApi.report(a.id, d), { msg: 'Raporun eklendi', sound: 'done' })} />}
      {sheet === 'task' && me && <TaskSheet a={a} me={me} onClose={() => setSheet(null)} onSave={(d) => act(() => activityApi.setTask(a.id, d), { msg: 'Görevin kaydedildi', sound: 'tap' })} />}
      {sheet?.remove && (
        <Sheet title="Raporun silinsin mi?" action="Vazgeç" onClose={() => setSheet(null)}>
          <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} onClick={() => act(() => activityApi.removeReport(a.id, sheet.remove), { sound: 'undo' })}>
            Raporu Sil
          </button>
        </Sheet>
      )}
      {sheet === 'manage' && a && (
        <ManageSheet
          a={a}
          onClose={() => setSheet(null)}
          onSave={(patch, msg) => act(() => activityApi.update(a.id, patch), { msg })}
          onDelete={async () => {
            if (await act(() => activityApi.remove(a.id))) navigate('/arkadaslar', { replace: true });
          }}
        />
      )}
      {toastView}
    </Screen>
  );
}

function contribution(a, t) {
  if (a.kind === 'target') {
    const share = t.amount ? ` · hedefi ${fmt(t.amount)}` : '';
    return `${fmt(t.total)} ${a.unit} yaptı${share}`;
  }
  if (a.kind === 'daily') return t.count ? `Toplam ${t.count} gün yaptı` : 'Henüz yapmadı';
  return t.count ? `${t.count} paylaşım` : 'Henüz paylaşım yok';
}

function reportLine(a, r) {
  if (a.kind === 'target') return `${fmt(r.amount)} ${a.unit} ekledi`;
  if (a.kind === 'daily') return 'yaptı';
  return 'paylaştı';
}

function ReportSheet({ a, onSave, onClose }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = a.kind === 'target' ? Number(amount.replace(',', '.')) > 0 : a.kind === 'free' ? note.trim().length >= 2 : true;
  const save = async () => {
    setBusy(true);
    if (!(await onSave({ amount, note }))) setBusy(false);
  };
  return (
    <Sheet title={a.kind === 'daily' ? 'Bugün yaptım' : 'Ne yaptın?'} action="Vazgeç" onClose={onClose}>
      {a.kind === 'target' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input
            className="input-plain"
            style={{ flex: 1, minWidth: 0 }}
            aria-label={`Miktar (${a.unit})`}
            placeholder="Kaç?"
            inputMode="decimal"
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <span className="sub" style={{ fontSize: 17 }}>
            {a.unit}
          </span>
        </div>
      )}
      <textarea
        className="input-plain"
        style={{ height: 96, padding: 12, resize: 'none' }}
        aria-label="Not"
        placeholder={a.kind === 'free' ? 'Ne yaptığını kısaca yaz' : 'Kısa bir not (isteğe bağlı)'}
        maxLength={200}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <button className="btn btn-primary" disabled={!valid || busy} onClick={save}>
        Paylaş
      </button>
    </Sheet>
  );
}

function TaskSheet({ a, me, onSave, onClose }) {
  const [task, setTask] = useState(me.task ?? '');
  const [amount, setAmount] = useState(me.amount ? String(me.amount) : '');
  const [done, setDone] = useState(me.done);
  return (
    <Sheet title="Benim görevim" action="Vazgeç" onClose={onClose}>
      <div className="sub" style={{ fontSize: 15 }}>
        Bu aktivitede senin üstlendiğin kısım. Gruptaki herkes görür.
      </div>
      <input
        className="input-plain"
        aria-label="Görevin"
        placeholder={a.kind === 'target' ? `Örneğin: Ben 5 ${a.unit} yapacağım` : 'Örneğin: Kutuları ben toplayacağım'}
        maxLength={80}
        value={task}
        onChange={(e) => setTask(e.target.value)}
      />
      {a.kind === 'target' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input
            className="input-plain"
            style={{ flex: 1, minWidth: 0 }}
            aria-label={`Payın (${a.unit})`}
            placeholder="Payın (isteğe bağlı)"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <span className="sub" style={{ fontSize: 17 }}>
            {a.unit}
          </span>
        </div>
      )}
      {me.task && (
        <div className="setting-row" style={{ padding: 0, borderBottom: 0 }}>
          <span>Görevimi bitirdim</span>
          <Switch checked={done} onChange={setDone} label="Görevimi bitirdim" />
        </div>
      )}
      <button className="btn btn-primary" onClick={() => onSave({ task, amount: amount || null, done })}>
        {task.trim() || !me.task ? 'Kaydet' : 'Görevi Kaldır'}
      </button>
    </Sheet>
  );
}

function ManageSheet({ a, onSave, onDelete, onClose }) {
  const [title, setTitle] = useState(a.title);
  const [endsOn, setEndsOn] = useState(a.endsOn ?? '');
  const [confirm, setConfirm] = useState(false);
  const active = a.status === 'active';
  if (confirm) {
    return (
      <Sheet title="Aktivite silinsin mi?" action="Vazgeç" onClose={onClose}>
        <div className="sub">Herkesin görevleri ve raporları da silinir. Bu geri alınamaz.</div>
        <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} onClick={onDelete}>
          Aktiviteyi Sil
        </button>
      </Sheet>
    );
  }
  return (
    <Sheet title="Aktiviteyi düzenle" action="Vazgeç" onClose={onClose}>
      <input className="input-plain" aria-label="Aktivitenin adı" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      <label className="setting-row" style={{ padding: 0, borderBottom: 0 }}>
        <span>Bitiş tarihi</span>
        <input type="date" className="time-input" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
      </label>
      <button
        className="btn btn-primary"
        disabled={title.trim().length < 3}
        onClick={() => onSave({ title, ...(endsOn !== (a.endsOn ?? '') && { endsOn: endsOn || null }) }, 'Kaydedildi')}
      >
        Kaydet
      </button>
      <button className="btn" style={{ background: 'var(--field)', color: 'var(--text)' }} onClick={() => onSave({ status: active ? 'done' : 'active' }, active ? 'Aktivite bitti' : 'Aktivite yeniden açıldı')}>
        {active ? 'Aktiviteyi Bitir' : 'Yeniden Aç'}
      </button>
      <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red)' }} onClick={() => setConfirm(true)}>
        Aktiviteyi Sil
      </button>
    </Sheet>
  );
}
