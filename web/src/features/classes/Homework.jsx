import { useState } from 'react';
import { Sheet } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { TODO_MAX } from '../workspace/activityMeta.js';
import DateSelect from '../../ui/DateSelect.jsx';
import { lower, wordsFor } from './groupTypes.js';

// Odevler en fazla bu kadar gorunur, gerisi "+N daha" ile acilir
const PREVIEW = 8;

const dayNum = (d) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
// Teslim gunu, sunucunun "bugun"une gore (cihaz saatine bakilmaz)
export const dueLabel = (dueOn, today) => {
  if (!dueOn) return null;
  const left = dayNum(dueOn) - dayNum(today);
  if (left < 0) return { text: 'Teslim günü geçti', late: true };
  if (left === 0) return { text: 'Bugün teslim' };
  if (left === 1) return { text: 'Yarın teslim' };
  const date = new Date(`${dueOn}T12:00:00Z`).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  return { text: `Teslim: ${date} (${left} gün)` };
};

// Grup projesinin gorevleri (sinifta odev). Yonetici gorev verir ve kimin teslim ettigini gorur; uye teslim eder.
export default function Homework({ a, onAdd, onSubmit, onRemove, onRemind }) {
  const teacher = a.role === 'teacher';
  const w = wordsFor(a.type);
  const active = a.status === 'active' && !a.locked; // salt okunur grupta gorev verilmez, teslim edilmez
  const [all, setAll] = useState(false);
  const [who, setWho] = useState(null); // teslim listesi acik olan odev
  const shown = all ? a.todos : a.todos.slice(0, PREVIEW);
  const students = a.tasks.filter((p) => p.classRole === 'student');

  return (
    <div className="todo-block">
      {a.todos.length === 0 ? (
        <div className="card sub" style={{ fontSize: 15 }}>
          {teacher ? `Henüz ${lower(w.task)} yok. Aşağıdan ${lower(w.task)} ver; istersen teslim günü seç.` : `Henüz ${lower(w.task)} yok.`}
        </div>
      ) : (
        <div className="list-card">
          {shown.map((t) => {
            const due = dueLabel(t.dueOn, a.progress.today);
            return (
              <div key={t.id} className="list-row todo-row">
                <span style={{ flex: 1, minWidth: 0, paddingLeft: 8 }}>
                  <span
                    style={{
                      display: 'block',
                      fontSize: 16,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {t.text}
                  </span>
                  {due && (
                    <span className="small" style={due.late && !t.submitted ? { color: 'var(--red)' } : undefined}>
                      {due.text}
                    </span>
                  )}
                  <span className="todo-actions">
                    {teacher && (
                      <button className="nav-btn" aria-haspopup="dialog" onClick={() => setWho(t)}>
                        {t.submittedBy.length}/{students.length} teslim
                        {t.lateBy?.length > 0 && <span className="late-text"> · {t.lateBy.length} geç</span>}
                      </button>
                    )}
                    {!teacher &&
                      (t.submitted ? (
                        <span
                          className="small"
                          style={{
                            color: 'var(--green)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Sf name="checkmark" size={14} stroke={2.6} />
                          Teslim ettin
                          {t.late && <span className="late-text">· geç teslim</span>}
                        </span>
                      ) : (
                        active && (
                          <button className="nav-btn" aria-label={`Teslim et: ${t.text}`} onClick={() => onSubmit(t)}>
                            Teslim Et
                          </button>
                        )
                      ))}
                    {t.canRemove && (
                      <button className="nav-btn todo-remove" style={{ color: 'var(--sub)' }} aria-label={`Sil: ${t.text}`} onClick={() => onRemove(t)}>
                        Sil
                      </button>
                    )}
                  </span>
                </span>
              </div>
            );
          })}
          {a.todos.length > PREVIEW && (
            <button className="nav-btn" style={{ fontSize: 15, padding: '0 16px' }} onClick={() => setAll((v) => !v)}>
              {all ? 'Daha az göster' : `+${a.todos.length - PREVIEW} daha`}
            </button>
          )}
        </div>
      )}
      {teacher && active && <AddHomework word={w.task} today={a.progress.today} onAdd={onAdd} />}

      {who && (
        <Submissions
          todo={a.todos.find((t) => t.id === who.id) ?? who}
          students={students}
          canRemind={active}
          onRemind={onRemind}
          onClose={() => setWho(null)}
        />
      )}
    </div>
  );
}

function AddHomework({ word, today, onAdd }) {
  const [text, setText] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = text.trim().length >= 2 && !busy;
  const add = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    if (await onAdd(text, dueOn || null)) {
      setText('');
      setDueOn('');
    }
    setBusy(false);
  };
  return (
    <form style={{ display: 'flex', flexDirection: 'column', gap: 8 }} onSubmit={add}>
      <div className="todo-add">
        <input
          className="input-plain"
          aria-label={word}
          placeholder={`Yeni ${lower(word)}`}
          maxLength={TODO_MAX}
          enterKeyHint="done"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          Ver
        </button>
      </div>
      <div className="setting-row" style={{ padding: 0, borderBottom: 0, flexWrap: 'wrap', gap: 8 }}>
        <span className="small">Teslim günü (isteğe bağlı)</span>
        <DateSelect label="Teslim günü" optional min={today} value={dueOn} onChange={setDueOn} />
      </div>
    </form>
  );
}

// Yonetici: bu gorevi kim teslim etti (gec teslimler isaretli), kim etmedi; etmeyenlere hatirlatma
function Submissions({ todo, students, canRemind, onRemind, onClose }) {
  const done = students.filter((p) => todo.submittedBy.includes(p.id));
  const waiting = students.filter((p) => !todo.submittedBy.includes(p.id));
  const [busy, setBusy] = useState(false);
  const isLate = (p) => todo.lateBy?.includes(p.id);
  const list = (people, empty) =>
    people.length === 0 ? (
      <div className="small">{empty}</div>
    ) : (
      <div className="list-card" style={{ maxHeight: 240, overflowY: 'auto' }}>
        {people.map((p) => (
          <div key={p.id} className="list-row">
            <span style={{ flex: 1 }}>{p.name}</span>
            {isLate(p) && <span className="small late-text">geç teslim</span>}
          </div>
        ))}
      </div>
    );
  const remind = async () => {
    setBusy(true);
    await onRemind(todo);
    setBusy(false);
  };
  return (
    <Sheet title={`${done.length}/${students.length} teslim`} onClose={onClose}>
      <div className="sub" style={{ fontSize: 15, overflowWrap: 'anywhere' }}>
        {todo.text}
      </div>
      <div className="section-label">TESLİM EDENLER</div>
      {list(done, 'Henüz kimse teslim etmedi.')}
      <div className="section-label">HENÜZ ETMEYENLER</div>
      {list(waiting, 'Herkes teslim etti.')}
      {canRemind && waiting.length > 0 && (
        <>
          <button className="btn btn-primary" disabled={busy || todo.remindedToday} onClick={remind}>
            {todo.remindedToday ? 'Bugün hatırlatıldı' : busy ? 'Gönderiliyor…' : `${waiting.length} kişiye hatırlat`}
          </button>
          <div className="small" style={{ marginTop: -6 }}>
            Yalnızca henüz teslim etmeyenlere bildirim gider. Aynı görev için günde bir kez gönderilebilir.
          </div>
        </>
      )}
    </Sheet>
  );
}
