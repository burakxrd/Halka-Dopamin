import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { gameApi } from '../../core/api.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { PROGRAM_DAYS, programState } from '../calm/programData.js';
import { GAMES } from '../games/gameMeta.js';
import WordStartSheet from '../games/WordStart.jsx';
import PageHeader from './PageHeader.jsx';

function ProgramRing({ done, label }) {
  const c = 2 * Math.PI * 20;
  return (
    <span style={{ position: 'relative', width: 48, height: 48, flex: 'none' }}>
      <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="20" fill="none" stroke="var(--track)" strokeWidth="5" />
        <circle
          cx="24"
          cy="24"
          r="20"
          fill="none"
          stroke="var(--green)"
          strokeWidth="5"
          strokeLinecap="round"
          transform="rotate(-90 24 24)"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - done / 21)}
        />
      </svg>
      <b style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>{label}</b>
    </span>
  );
}

export default function CalmPage() {
  const { prefs } = usePrefs();
  const on = (k) => prefs[k] !== false;
  const tools = [
    on('modCraving') && { title: 'Canım çekiyor', desc: '90 saniye nefes egzersizi', color: '#ff375f', icon: 'water.waves', to: '/canim-cekiyor' },
    on('modFocus') && { title: 'Odak seansı', desc: 'Süre tut ve çalış', color: '#20b8a0', icon: 'sunrise', to: '/sakinles/odak' },
  ].filter(Boolean);
  const p = programState(prefs);
  const navigate = useNavigate();
  const [solo, setSolo] = useState(null);
  const [wordSheet, setWordSheet] = useState(false);
  useEffect(() => {
    gameApi.solo().then(setSolo).catch(() => {});
  }, []);
  // Suren oyun varsa ona devam edilir, yoksa harf sayisi secilir
  const openWord = () => (solo?.active ? navigate(`/oyun/${solo.active.id}`, { state: { from: '/sakinles' } }) : setWordSheet(true));

  return (
    <Screen className="with-tabs">
      <PageHeader eyebrow="Sana yardım edecek bir araç seç" title="Sakinleş" />

      {tools.length > 0 && (
        <>
          <h2 className="h2">Hemen başla</h2>
          <div className="tile-grid">
            {tools.map((t) => (
              <Link key={t.title} to={t.to} className="card tile">
                <span className="badge" style={{ background: t.color }}>
                  <Sf name={t.icon} size={22} stroke={2.1} />
                </span>
                <span>
                  <span className="tile-title">{t.title}</span>
                  <span className="small">{t.desc}</span>
                </span>
              </Link>
            ))}
          </div>
        </>
      )}

      {on('modPrograms') && (
        <Link to="/program" className="row-card" style={{ padding: '14px 16px' }}>
          <ProgramRing done={p.done} label={p.finished ? '✓' : p.index + 1} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--acc)' }}>
              {p.finished ? 'PROGRAM · TAMAMLANDI' : p.paused ? 'PROGRAM · ARA VERİLDİ' : `PROGRAM · GÜN ${p.index + 1} / 21`}
            </span>
            <span style={{ display: 'block', fontSize: 17, fontWeight: 600 }}>21 günde daha az telefon</span>
            <span className="small" style={{ color: 'var(--sub2)' }}>
              {p.finished ? '21 günü tamamladın' : p.doneToday ? 'Bugünkü görevi yaptın' : `Bugün: ${PROGRAM_DAYS[p.index][0]}`}
            </span>
          </span>
          <Sf name="chevron.right" size={16} stroke={2.2} style={{ color: 'var(--sub2)' }} />
        </Link>
      )}

      <h2 className="h2">Zihnini dinlendir</h2>
      <button className="row-card" style={{ padding: '14px 16px', width: '100%', border: 0, font: 'inherit', textAlign: 'left', color: 'var(--text)' }} onClick={openWord}>
        <span className="badge game-icon" style={{ background: GAMES.word.color, width: 48, height: 48, flex: 'none' }} aria-hidden="true">
          {GAMES.word.icon}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 17, fontWeight: 600 }}>Gizli Kelime</span>
          <span className="small" style={{ color: 'var(--sub2)' }}>
            {solo?.active
              ? `${solo.active.length} harfli oyunun sürüyor · devam et`
              : solo?.stats.played
                ? `${solo.stats.played} oyunda ${solo.stats.won} kelime buldun${solo.stats.streak > 1 ? ` · ${solo.stats.streak} seri` : ''}`
                : 'Tek başına 4–7 harfli kelimeyi bul'}
          </span>
        </span>
        <Sf name="chevron.right" size={16} stroke={2.2} style={{ color: 'var(--sub2)' }} />
      </button>

      {on('modPause') && (
        <>
          <h2 className="h2">Telefon kullanımı</h2>
          <div className="list-card">
            <Link to="/ekran-suresi" className="list-row" style={{ minHeight: 64 }}>
              <span className="row-icon" style={{ background: '#5e5ce6' }}>
                <Sf name="hourglass" size={17} />
              </span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block' }}>Ekran Süresi</span>
                <span className="small">Telefonda geçirdiğin süreyi gör ve sınırla</span>
              </span>
              <Sf name="chevron.right" size={16} stroke={2.2} style={{ color: 'var(--sub2)' }} />
            </Link>
          </div>
        </>
      )}

      {wordSheet && <WordStartSheet from="/sakinles" onClose={() => setWordSheet(false)} />}

      {!tools.length && !on('modPrograms') && !on('modPause') && (
        <div className="card empty">
          <div className="sub">Bu ekrandaki bölümlerin hepsi kapalı.</div>
          <Link to="/moduller" className="nav-btn" style={{ alignSelf: 'center' }}>
            Bölümleri Aç
          </Link>
        </div>
      )}
    </Screen>
  );
}
