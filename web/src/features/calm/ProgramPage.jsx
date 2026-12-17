import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { BackLink, Screen, Sheet } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { EASIER, PROGRAM_DAYS, PROGRAM_WEEKS, programState } from './programData.js';
import { localDay } from '../../core/localTime.js';

// 21 gunluk dijital denge: her gun tek kucuk adim
export default function ProgramPage() {
  const navigate = useNavigate();
  const { prefs, update } = usePrefs();
  const [easier, setEasier] = useState(false);
  const [selected, setSelected] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const p = programState(prefs);
  const week = PROGRAM_WEEKS[Math.floor(p.index / 7)];
  const [title, text] = PROGRAM_DAYS[p.index];
  const c = 2 * Math.PI * 52;

  const markDone = () => update({ programDone: p.done + 1, programLastDay: localDay(), programPaused: false });
  const undo = () => update({ programDone: p.done - 1, programLastDay: '' });

  return (
    <Screen>
      <BackLink to="/">Bugün</BackLink>
      <div>
        <div className="sub">Program</div>
        <h1 className="h1" style={{ fontSize: 'var(--fs-28)' }}>
          21 günde daha az telefon
        </h1>
      </div>

      {p.paused && !p.finished && (
        <div className="banner">
          <span>Programa ara verdin. İlerlemen duruyor.</span>
          <button className="nav-btn" style={{ fontSize: 'var(--fs-16)' }} onClick={() => update({ programPaused: false })}>
            Devam Et
          </button>
        </div>
      )}

      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <span style={{ position: 'relative', width: 120, height: 120, flex: 'none' }}>
          <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" fill="none" stroke="var(--track)" strokeWidth="12" />
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="var(--green)"
              strokeWidth="12"
              strokeLinecap="round"
              transform="rotate(-90 60 60)"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - p.done / 21)}
              style={{ transition: 'stroke-dashoffset .6s' }}
            />
          </svg>
          <span style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <b style={{ fontSize: 'var(--fs-28)' }}>{p.finished ? 21 : p.index + 1}</b>
            <span className="small">/ 21 gün</span>
          </span>
        </span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="eyebrow" style={{ color: 'var(--acc)' }}>
            {week[0].toLocaleUpperCase('tr-TR')}
          </span>
          <b style={{ fontSize: 'var(--fs-20)' }}>{week[1]}</b>
          <span className="sub">{week[2]}</span>
        </span>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="eyebrow" style={{ color: 'var(--sub)' }}>
          {p.finished ? 'PROGRAM TAMAM' : `BUGÜN · GÜN ${p.index + 1}`}
        </span>
        <b style={{ fontSize: 'var(--fs-20)' }}>{p.finished ? 'Tebrikler' : title}</b>
        <span className="sub">{p.finished ? '21 günlük programı tamamladın.' : text}</span>
        {!p.finished && !p.doneToday && (
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button className="btn btn-primary" style={{ height: 46 }} onClick={markDone}>
              Yaptım
            </button>
            <button className="btn" style={{ height: 46, background: 'var(--field)', color: 'var(--text)' }} onClick={() => setEasier(!easier)}>
              Daha Kolay Görev
            </button>
          </div>
        )}
        {easier && !p.doneToday && (
          <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
            <b style={{ color: 'var(--text)' }}>Kolay görev:</b> {EASIER[p.index] ?? 'Görevin yarısını yapman yeterli.'}
          </div>
        )}
        {p.doneToday && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-16)' }}>
            <span style={{ color: 'var(--green)', display: 'flex' }}>
              <Sf name="checkmark" size={16} stroke={2.6} />
            </span>
            <span style={{ flex: 1 }}>
              Gün {p.index + 1} tamam.{p.done < 21 ? ` Yarın: ${PROGRAM_DAYS[p.done][0]}` : ''}
            </span>
            <button className="nav-btn" style={{ fontSize: 'var(--fs-16)', minHeight: 32 }} onClick={undo}>
              Geri Al
            </button>
          </div>
        )}
      </div>

      <h2 className="h2">Bütün günler</h2>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {PROGRAM_WEEKS.map((w, wi) => {
          const days = [0, 1, 2, 3, 4, 5, 6].map((j) => wi * 7 + j);
          return (
            <div key={w[0]} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <b>
                  {w[0]} · {w[1]}
                </b>
                <span className="small">{days.filter((i) => i < p.done).length}/7</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                {days.map((i) => {
                  const ok = i < p.done;
                  const now = i === p.index && !p.doneToday && !p.finished;
                  return (
                    <button
                      key={i}
                      className="day-pick"
                      aria-label={`Gün ${i + 1}: ${PROGRAM_DAYS[i][0]}`}
                      style={{
                        background: ok ? 'var(--green)' : now ? 'var(--acc)' : undefined,
                        color: ok || now ? '#fff' : undefined,
                        outline: selected === i ? '2px solid var(--acc)' : 'none',
                        outlineOffset: 2,
                      }}
                      onClick={() => setSelected(selected === i ? null : i)}
                    >
                      {ok ? <Sf name="checkmark" size={14} stroke={2.8} /> : i + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div className="small">Görevini görmek için bir güne dokun.</div>
      </div>

      {selected !== null && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4, animation: 'tin .3s ease both' }}>
          <span className="eyebrow" style={{ color: 'var(--sub)' }}>
            GÜN {selected + 1}
          </span>
          <b>{PROGRAM_DAYS[selected][0]}</b>
          <span className="sub">{PROGRAM_DAYS[selected][1]}</span>
        </div>
      )}

      {!p.paused && !p.finished && (
        <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red)' }} onClick={() => setConfirm(true)}>
          Programa Ara Ver
        </button>
      )}

      {confirm && (
        <Sheet title="Programa ara ver?" action="Vazgeç" onClose={() => setConfirm(false)}>
          <div className="sub">İlerlemen saklanır; istediğin zaman kaldığın günden devam edersin.</div>
          <button
            className="btn"
            style={{ background: 'var(--red)', color: '#fff' }}
            onClick={() => {
              update({ programPaused: true });
              navigate('/');
            }}
          >
            Ara Ver
          </button>
        </Sheet>
      )}
    </Screen>
  );
}
