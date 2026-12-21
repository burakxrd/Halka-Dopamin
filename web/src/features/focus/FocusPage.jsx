import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { focusApi } from '../../core/api.js';
import { Alert, BackLink, Screen, Sheet } from '../../ui/components.jsx';
import { ChevronRightIcon, PauseIcon, PlayIcon } from '../../ui/icons.jsx';
import PageHeader from '../tabs/PageHeader.jsx';
import { useFocus, mmss } from './FocusProvider.jsx';
import { FOCUS_EVENT } from '../../core/events.js';
import { clockText as clock } from '../../core/localTime.js';

const DURATIONS = [5, 15, 25, 50]; // sunucudaki FOCUS_DURATIONS ile ayni
const R = 104;
const CIRC = 2 * Math.PI * R; // 653.5
const TASK_FALLBACK = 'Odak seansı';

const hours = (min) => (min < 60 ? `${min} dk` : `${(min / 60).toFixed(1).replace(/\.0$/, '').replace('.', ',')} sa`);

function Segmented({ value, onChange, options, tall }) {
  return (
    <div className={`segmented in-card ${tall ? 'tall' : ''}`} role="group">
      {options.map((o) => (
        <button key={o.value} type="button" disabled={o.disabled} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const durationOptions = DURATIONS.map((m) => ({ value: m, label: `${m} dk` }));

// Hazirlik: gorev + sure + istatistikler + son seanslar
// Sure bitince nasil haber verilecegi; her izin durumu kendi sozleriyle (UI-19). Soz verilmeyen sey yazilmaz (UI-17).
const NOTIFY_TEXT = {
  granted: 'Süre bitince sana bildirim göndeririz; uygulama kapalı olsa da gelir.',
  prompt: 'Süre bitince sana bildirim gönderebilmemiz için başlatınca bildirim izni isteyeceğiz.',
  denied: 'Bildirim izni kapalı: süre bitince yalnızca uygulama açıksa ses ve titreşimle haber veririz. İzni telefonun Ayarlar › Halka bölümünden açabilirsin.',
  web: 'Süre bitince, sayfa açıksa ses çalar.',
};

function ReadyView({ timer, notify, summary, summaryError, onRetry }) {
  return (
    <div className="phase" style={{ marginTop: 8 }}>
      <div className="card" style={{ padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <label htmlFor="gorev" style={{ fontSize: 'var(--fs-20)', fontWeight: 600 }}>
          Ne üzerinde çalışacaksın?
        </label>
        <input
          id="gorev"
          className="input-plain"
          maxLength={100}
          placeholder="Örn. Sunum taslağını bitir"
          value={timer.task}
          onChange={(e) => timer.setTask(e.target.value)}
        />
        <div className="sub">Süre</div>
        <Segmented value={timer.minutes} onChange={timer.setMinutes} options={durationOptions} />
        <div className="sub" style={{ fontSize: 'var(--fs-14)', lineHeight: 1.45 }}>
          {NOTIFY_TEXT[notify] ?? NOTIFY_TEXT.web}
        </div>
      </div>
      <button className="btn btn-indigo" onClick={timer.start}>
        Odaklanmayı Başlat
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
        <div className="stat3">
          <div className="mini-stat">
            <b>{summary ? `${summary.todayMinutes} dk` : '—'}</b>
            <span>bugün</span>
          </div>
          <div className="mini-stat">
            <b>{summary ? hours(summary.weekMinutes) : '—'}</b>
            <span>bu hafta</span>
          </div>
          <div className="mini-stat">
            <b>{summary?.bestHour != null ? `${String(summary.bestHour).padStart(2, '0')}:00` : '—'}</b>
            <span>en çok odaklandığın saat</span>
          </div>
        </div>

        <h2 className="h2" style={{ margin: '8px 0 0' }}>
          Son seanslar
        </h2>
        <div className="list-card">
          {summary?.recent.length ? (
            summary.recent.map((r) => (
              <div key={r.id} className="session-row">
                <span className="session-dot" />
                <span style={{ flex: 1, fontSize: 'var(--fs-16)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.task || TASK_FALLBACK}
                </span>
                <span style={{ fontSize: 'var(--fs-14)', color: 'var(--sub2)', whiteSpace: 'nowrap' }}>
                  {clock(r.startedAt)} · {r.minutes} dk
                </span>
              </div>
            ))
          ) : summaryError && !summary ? (
            <div className="session-row sub" role="alert" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
              <span>Seansların yüklenemedi. {summaryError}</span>
              <button className="nav-btn" onClick={onRetry}>
                Tekrar dene
              </button>
            </div>
          ) : summary ? (
            <div className="session-row sub">Henüz odak seansı yapmadın.</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// Seans suruyor: halka, gorev, duraklat/devam
function RunningView({ timer, sessionIndex, onEditTask, onFinish }) {
  const running = timer.status === 'running';
  const frac = 1 - timer.remaining / timer.total;
  const a = frac * 2 * Math.PI;

  return (
    <div className="phase" style={{ gap: 16 }}>
      <div className="card" style={{ padding: '24px 16px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, marginTop: 8 }}>
        <div className="focus-ring">
          <svg width="236" height="236" viewBox="0 0 236 236" aria-hidden="true">
            <defs>
              <linearGradient id="og" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#5e8bff" />
                <stop offset="1" stopColor="#2a5bff" />
              </linearGradient>
            </defs>
            <circle cx="118" cy="118" r={R} fill="none" stroke="var(--track)" strokeWidth="12" />
            <circle
              cx="118"
              cy="118"
              r={R}
              fill="none"
              stroke="url(#og)"
              strokeWidth="12"
              strokeLinecap="round"
              transform="rotate(-90 118 118)"
              strokeDasharray={CIRC}
              strokeDashoffset={CIRC * (1 - frac)}
              style={{ transition: 'stroke-dashoffset 1s linear' }}
            />
            <circle cx="118" cy="118" r="84" fill="var(--focus-inner)" stroke="var(--edge)" />
            <circle cx={118 + R * Math.sin(a)} cy={118 - R * Math.cos(a)} r="8" fill="#fff" style={{ transition: 'cx 1s linear, cy 1s linear' }} />
          </svg>
          <div className="focus-ring-label" role="timer" aria-label={`${mmss(timer.remaining)} kaldı`}>
            <b>{mmss(timer.remaining)}</b>
            <div className="sub">{running ? 'Odaklanma zamanı' : 'Duraklatıldı'}</div>
          </div>
        </div>

        {/* 4'lu seans dongusunde bugun kacinci seanstasin */}
        <div className="dots" aria-label={`Bugünün ${sessionIndex + 1}. seansı`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={i === sessionIndex % 4 ? 'on' : undefined} />
          ))}
        </div>

        <button className="text-btn" onClick={onEditTask}>
          Görev: <b style={{ color: 'var(--text)' }}>{timer.task || TASK_FALLBACK}</b>
          <ChevronRightIcon />
        </button>
      </div>

      <div style={{ alignSelf: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <button className="play-btn" aria-label={running ? 'Duraklat' : 'Devam et'} onClick={timer.toggle}>
          {running ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button className="text-btn" onClick={onFinish}>
          Seansı Bitir
        </button>
      </div>
    </div>
  );
}

// Seans bitti: ozet + gorev bitti mi?
function DoneView({ timer, onRetrySave }) {
  const r = timer.result ?? {};
  const { setResult } = timer;
  // Cevap, seans kaydi donmeden verilse de kaybolmaz: id gelince gonderilir
  useEffect(() => {
    if (!r.id || !r.answer || r.sent) return;
    focusApi
      .setTaskDone(r.id, r.answer === 'done')
      .then(() => setResult({ sent: true, error: '' }))
      .catch((e) => setResult({ error: e.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnizca id, cevap ya da "tekrar dene" degisince
  }, [r.id, r.answer, r.sent, r.retry]);
  const retry = () => (r.id ? setResult({ error: '', retry: (r.retry ?? 0) + 1 }) : onRetrySave(r.session));
  // Seans sunucuya yazilamadiysa yeni seans onaysiz silmez: ne kaybolacagini soyler (UI-15, UX-503)
  const unsaved = Boolean(r.error && !r.id);
  const [confirmReset, setConfirmReset] = useState(false);
  const reset = () => (unsaved && !confirmReset ? setConfirmReset(true) : timer.reset());
  return (
    <div className="card phase" style={{ padding: 24, marginTop: 8 }}>
      <div style={{ fontSize: 'var(--fs-14)', color: '#6f8cff', fontWeight: 600, letterSpacing: 0.4 }}>SEANS TAMAM</div>
      <div style={{ fontSize: 'var(--fs-28)', fontWeight: 800, lineHeight: 1.2 }}>{timer.result?.minutes} dakika odaklandın.</div>
      <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
        {timer.task ? `“${timer.task}” bitti mi?` : 'Görevin bitti mi?'}
      </div>
      <Segmented
        tall
        value={timer.result?.answer}
        onChange={timer.setAnswer}
        options={[
          { value: 'done', label: 'Bitti' },
          { value: 'later', label: 'Bitmedi' },
        ]}
      />
      {r.error && (
        <>
          <Alert>{r.id ? `Cevabın kaydedilemedi: ${r.error}` : `Seans kaydedilemedi: ${r.error}`}</Alert>
          <button className="btn" style={{ background: 'var(--field)', color: 'var(--text)' }} onClick={retry}>
            Tekrar Dene
          </button>
        </>
      )}
      {r.sent && (
        <div className="small" role="status">
          Cevabın kaydedildi.
        </div>
      )}
      {confirmReset && unsaved && (
        <Alert>{`${timer.result?.minutes} dakikalık seans kaydedilmedi. Yeni seans hazırlarsan bu seans silinir.`}</Alert>
      )}
      <button className="btn btn-indigo" style={{ marginTop: 4 }} onClick={reset}>
        {confirmReset && unsaved ? 'Yine de yeni seans hazırla' : 'Yeni Seans Hazırla'}
      </button>
      <Link to="/gelisim" className="link" style={{ alignSelf: 'center', fontSize: 'var(--fs-16)', minHeight: 40, display: 'flex', alignItems: 'center' }}>
        Gelişim’de Gör
      </Link>
    </div>
  );
}

// Seans sirasinda gorev ve sureyi degistirme penceresi
function TaskSheet({ timer, onClose }) {
  return (
    <Sheet title="Görev" action="Bitti" onClose={onClose}>
      <input
        aria-label="Görev"
        className="input-plain"
        maxLength={100}
        placeholder="Örn. Sunum taslağını bitir"
        value={timer.task}
        onChange={(e) => timer.setTask(e.target.value)}
      />
      <div className="sub">Süre</div>
      <Segmented
        value={timer.minutes}
        onChange={timer.setMinutes}
        options={durationOptions.map((o) => ({ ...o, disabled: o.value * 60 <= timer.elapsed }))}
      />
      <div className="small">Süreyi değiştirince geçen dakikaların silinmez.</div>
      <button className="btn btn-indigo" style={{ height: 54, borderRadius: 27 }} onClick={onClose}>
        Kaydet
      </button>
    </Sheet>
  );
}

// Elle bitirme onayi. Bir dakikadan kisa seans kaydedilmez, hazirliga donulur.
const MIN_SESSION_SEC = 60;
function FinishSheet({ timer, onClose }) {
  const short = timer.elapsed < MIN_SESSION_SEC;
  return (
    <Sheet title="Seans bitsin mi?" action="Vazgeç" onClose={onClose}>
      <div className="sub">
        {short ? 'Henüz bir dakika dolmadı. Şimdi bitirirsen bu seans kaydedilmez.' : `${Math.round(timer.elapsed / 60)} dakikan kaydedilir, kalan süre iptal olur.`}
      </div>
      <button
        className="btn btn-indigo"
        onClick={() => {
          onClose();
          if (short) timer.reset();
          else timer.finish();
        }}
      >
        {short ? 'Kaydetmeden Bitir' : 'Seansı Bitir'}
      </button>
    </Sheet>
  );
}

export default function FocusPage() {
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState('');
  const [sheet, setSheet] = useState(null); // 'task' | 'finish'
  // Geri: gelinen sekmeye (Gelisim baglantisi from ile gelir); dogrudan acilinca Bugun.
  const location = useLocation();
  const back = location.state?.from === '/gelisim' ? '/gelisim' : '/';

  const refresh = useCallback(
    () =>
      focusApi
        .summary()
        .then((d) => {
          setSummary(d);
          setSummaryError('');
        })
        .catch((e) => setSummaryError(e.message)),
    [],
  );
  useEffect(() => {
    refresh();
    window.addEventListener(FOCUS_EVENT, refresh); // seans baska ekrandayken kaydedildiyse de ozet guncellenir
    return () => window.removeEventListener(FOCUS_EVENT, refresh);
  }, [refresh]);

  // Sayac ve kayit uygulama duzeyinde (FocusProvider): sayfadan cikinca da seans surer ve biter
  const { timer, save, notify } = useFocus();

  const active = timer.status === 'running' || timer.status === 'paused';

  // Gelisim'deki kisa seans baglantisi ?sure=5 ile gelir: hazirliktaysa sure secili acilir (suren seansa dokunulmaz)
  const [params, setParams] = useSearchParams();
  const preset = Number(params.get('sure'));
  const { status, setMinutes } = timer;
  // Yalnizca bir kez: setMinutes her cizimde yenilenir ve adres temizligi (setParams) gecis olarak sonra islenir;
  // korumasiz efekt her cizimde sureyi yeniden kurup sonsuz donguye giriyordu
  const presetDone = useRef(false);
  useEffect(() => {
    if (presetDone.current || !params.has('sure')) return;
    presetDone.current = true;
    if (status === 'ready' && DURATIONS.includes(preset)) setMinutes(preset);
    setParams({}, { replace: true, state: location.state }); // geldigi ekran (from) korunur: yenilenince geri yine oraya gider
  }, [params, preset, status, setMinutes, setParams, location.state]);

  return (
    <Screen>
      {/* Yalnizca hazirlikta: seans surerken cikis "Seansi bitir" onayindan gecer */}
      {timer.status === 'ready' && <BackLink to={back}>{back === '/gelisim' ? 'Gelişim' : 'Bugün'}</BackLink>}
      <PageHeader eyebrow={`Bugün ${summary?.todayCount ?? 0} seans · ${summary?.todayMinutes ?? 0} dk`} title="Odak" />

      {timer.status === 'ready' && <ReadyView timer={timer} notify={notify} summary={summary} summaryError={summaryError} onRetry={refresh} />}
      {active && <RunningView timer={timer} sessionIndex={summary?.todayCount ?? 0} onEditTask={() => setSheet('task')} onFinish={() => setSheet('finish')} />}
      {timer.status === 'done' && <DoneView timer={timer} onRetrySave={save} />}

      {sheet === 'task' && active && <TaskSheet timer={timer} onClose={() => setSheet(null)} />}
      {sheet === 'finish' && active && <FinishSheet timer={timer} onClose={() => setSheet(null)} />}
    </Screen>
  );
}
