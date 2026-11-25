import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { circleApi } from '../../core/api.js';
import { Alert, BackLink, Screen, Sheet, Switch, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

export const MEMBER_COLORS = ['#ff375f', '#5e5ce6', '#20b8a0', '#ff9f0a', '#30b0c7', '#bf5af2'];
const STATUS_COLOR = { good: 'var(--green)', hard: '#F4A06B', quiet: 'var(--sub2)', paused: 'var(--sub2)' };

const initial = (name) => name.charAt(0).toLocaleUpperCase('tr-TR');
const inviteLink = (code) => `${location.origin}/cember/davet/${code}`;

function CodeBox({ code, onCopied }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    onCopied?.();
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Halka çemberi', text: `Küçük çemberime katıl: ${code}`, url: inviteLink(code) });
    } catch {
      copy();
    }
  };
  return (
    <>
      <div className="invite-code">{code}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" style={{ background: 'var(--field)', color: 'var(--text)' }} onClick={copy}>
          <Sf name="doc.on.doc" size={18} stroke={2} />
          {copied ? 'Kopyalandı' : 'Kodu Kopyala'}
        </button>
        {navigator.share && (
          <button className="btn btn-primary" onClick={share}>
            Paylaş
          </button>
        )}
      </div>
    </>
  );
}

// Cember yokken: tanitim + kur / katil
function Setup({ onChanged }) {
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(null);
  const [invite, setInvite] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const create = async () => {
    setError('');
    try {
      setInvite(await circleApi.create());
      setSheet('created');
    } catch (e) {
      setError(e.message);
    }
  };
  const goJoin = () => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    navigate(`/cember/davet/${clean}`);
  };

  return (
    <>
      <div className="circle-hero" aria-hidden="true">
        {MEMBER_COLORS.slice(0, 4).map((c, i) => (
          <span key={c} style={{ borderColor: c, width: 120 - i * 24, height: 120 - i * 24 }} />
        ))}
      </div>
      <div>
        <h1 className="h1">Küçük çember</h1>
        <div className="sub" style={{ fontSize: 16 }}>
          Tanıdığın 2–5 kişiyle sessiz bir destek çemberi. Birbirinizi izlemezsiniz, yanınızda olursunuz.
        </div>
      </div>
      <div className="list-card">
        {[
          ['target', 'Yalnızca gün durumu', 'Çemberin “dengede”, “zorlanıyor” ya da “sessiz” görür. Yüzde, alışkanlık, dürtü ya da not asla görünmez.'],
          ['heart', 'Mesaj yok, tek dokunuş', 'Destek bir “yanındayım”dır. Kişi başına günde bir kez gönderilir, cevap beklemez.'],
          ['rectangle.portrait.and.arrow.right', 'İstediğin an ayrıl', 'Tek dokunuşla çıkarsın. Kimseye haber gitmez, geçmişin seninle kalır.'],
        ].map(([icon, t, d]) => (
          <div key={t} className="list-row" style={{ alignItems: 'flex-start', padding: '14px 16px' }}>
            <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
              <Sf name={icon} size={16} stroke={2} />
            </span>
            <span>
              <span style={{ display: 'block', fontWeight: 600 }}>{t}</span>
              <span className="small">{d}</span>
            </span>
          </div>
        ))}
      </div>
      <Alert>{error}</Alert>
      <button className="btn btn-primary" onClick={create}>
        Çember Kur
      </button>
      <button className="btn" style={{ background: 'var(--card)', color: 'var(--acc)' }} onClick={() => setSheet('join')}>
        Davet Koduyla Katıl
      </button>

      {sheet === 'created' && invite && (
        <Sheet title="Çemberin hazır" onClose={onChanged}>
          <div className="sub">Bu kodu tanıdığın 1–4 kişiye gönder. 48 saat geçerli, tek kullanımlık.</div>
          <CodeBox code={invite.code} />
          <button className="nav-btn" style={{ alignSelf: 'center', fontWeight: 600 }} onClick={onChanged}>
            Çemberime Git
          </button>
        </Sheet>
      )}
      {sheet === 'join' && (
        <Sheet title="Davet Koduyla Katıl" action="Vazgeç" onClose={() => setSheet(null)}>
          <input className="input-plain" aria-label="Davet kodu" placeholder="HLK-0000" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button className="btn btn-primary" disabled={code.replace(/[^a-z0-9]/gi, '').length < 7} onClick={goJoin}>
            Devam
          </button>
        </Sheet>
      )}
    </>
  );
}

// Ic ice halkalar: her uye bir halka; gunu kapatanin halkasi dolu
function Rings({ members, closed }) {
  const size = 220;
  return (
    <div className="circle-rings" role="img" aria-label={`${members.length} kişiden ${closed} kişi bugün halkasını kapattı`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {members.map((m, i) => {
          const r = 100 - i * 16;
          return (
            <circle
              key={m.id}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={MEMBER_COLORS[i % MEMBER_COLORS.length]}
              strokeWidth="10"
              opacity={m.closedToday ? 1 : 0.28}
            />
          );
        })}
      </svg>
      <div className="circle-rings-label">
        <b>
          {closed}/{members.length}
        </b>
        <span className="small">kapattı</span>
      </div>
    </div>
  );
}

export default function CirclePage() {
  const navigate = useNavigate();
  const [data, setData] = useState(undefined);
  const [sheet, setSheet] = useState(null);
  const [invite, setInvite] = useState(null);
  const [toast, toastView] = useToast({ low: true });

  const load = useCallback(() => {
    circleApi
      .get()
      .then((d) => setData(d.circle))
      .catch(() => setData(null));
  }, []);
  useEffect(load, [load]);

  const c = data;
  const act = async (fn, msg) => {
    try {
      await fn();
      if (msg) toast(msg);
      load();
    } catch (e) {
      toast(e.message);
    }
  };

  const openInvite = async () => {
    try {
      setInvite(await circleApi.newInvite());
      setSheet('invite');
    } catch (e) {
      toast(e.message);
    }
  };

  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to="/">Bugün</BackLink>
        {c && (
          <button className="nav-btn" style={{ display: 'flex', alignItems: 'center', gap: 4 }} onClick={() => setSheet('privacy')}>
            <Sf name="lock" size={16} stroke={2} />
            Gizlilik
          </button>
        )}
      </div>

      {data === null && (
        <Setup
          onChanged={() => {
            setSheet(null);
            load();
          }}
        />
      )}

      {c && (
        <>
          <div>
            <h1 className="h1">Çemberim</h1>
            <div className="sub">
              {c.members
                .filter((m) => !m.me)
                .map((m) => m.name)
                .join(', ') || 'Henüz yalnızsın'}
              {c.members.length > 1 ? ' ve sen.' : '.'} Birbirinizin yalnızca gün durumunu görürsünüz.
            </div>
          </div>

          <Rings members={c.members} closed={c.closedCount} />
          {c.supportReceived > 0 && (
            <div className="banner" style={{ justifyContent: 'center' }}>
              <Sf name="heart" size={16} stroke={2} style={{ color: '#ff375f' }} />
              Bugün {c.supportReceived} kişi “yanındayım” dedi.
            </div>
          )}

          <div className="section-label">KİŞİLER</div>
          <div className="list-card">
            {c.members.map((m, i) => (
              <div key={m.id} className="list-row" style={{ minHeight: 62 }}>
                <span className="row-icon" style={{ background: MEMBER_COLORS[i % MEMBER_COLORS.length], borderRadius: '50%', fontWeight: 700 }}>
                  {initial(m.name)}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block' }}>{m.me ? 'Sen' : m.name}</span>
                  <span className="small" style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                    <i className="dot" style={{ background: STATUS_COLOR[m.status.kind] }} />
                    {m.status.label}
                  </span>
                </span>
                {!m.me && (
                  <button
                    className="shield"
                    style={{ border: 0, color: m.supportedByMe ? 'var(--green)' : 'var(--acc)', background: m.supportedByMe ? 'transparent' : undefined, gap: 4 }}
                    aria-label={m.supportedByMe ? `${m.name}: gönderildi, geri al` : `${m.name}: yanındayım`}
                    onClick={() => act(() => circleApi.support(m.id, !m.supportedByMe), m.supportedByMe ? null : `${m.name} bilecek`)}
                  >
                    <Sf name={m.supportedByMe ? 'checkmark' : 'heart'} size={14} stroke={2.2} />
                    {m.supportedByMe ? 'Gönderildi' : 'Yanındayım'}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="section-label">BU HAFTANIN ORTAK HEDEFİ</div>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <GoalRing value={c.goalMarks} total={c.goalTotal} />
              <div>
                <div style={{ fontSize: 17, fontWeight: 600 }}>{c.goal}</div>
                <div className="small">Birlikte {c.goalMarks} gece. Kimin işaretlediği görünmez.</div>
              </div>
            </div>
            <button
              className="btn"
              style={{ background: 'var(--field)', color: c.markedToday ? 'var(--green)' : 'var(--acc)' }}
              onClick={() => act(() => circleApi.mark(!c.markedToday))}
            >
              {c.markedToday ? 'İşaretlendi · Geri Al' : 'Bu Gece Ben de Yaptım'}
            </button>
          </div>

          {c.spots > 0 && (
            <button className="dashed-btn" onClick={openInvite}>
              Birini Davet Et
            </button>
          )}
        </>
      )}

      {sheet === 'invite' && invite && (
        <Sheet title="Birini Davet Et" onClose={() => setSheet(null)}>
          <div className="sub">
            Çemberler en fazla 6 kişiliktir; bunda {c.spots} yer daha var. Kod 48 saat geçerli, tek kullanımlık.
          </div>
          <CodeBox code={invite.code} />
        </Sheet>
      )}
      {sheet === 'privacy' && c && (
        <Sheet title="Gizlilik" onClose={() => setSheet(null)}>
          <div className="sub">Çemberin yalnızca gün durumunu görür. Yüzde, alışkanlık, dürtü ve notların asla paylaşılmaz. Liste sırası sabittir; sıralama yok.</div>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            <div className="setting-row" style={{ padding: '10px 16px' }}>
              <span>
                <span style={{ display: 'block' }}>Zorlanırsam haber ver</span>
                <span className="small">Üst üste zorlanırsan durumun “zorlanıyor” görünür.</span>
              </span>
              <Switch checked={c.notifyStruggle} onChange={(v) => act(() => circleApi.updateMe({ notifyStruggle: v }))} label="Zorlanırsam haber ver" />
            </div>
            <div className="setting-row" style={{ padding: '10px 16px' }}>
              <span>
                <span style={{ display: 'block' }}>Bu hafta ara veriyorum</span>
                <span className="small">Durumun “ara veriyor” görünür; açıklama istenmez, seri bozulmaz.</span>
              </span>
              <Switch checked={c.paused} onChange={(v) => act(() => circleApi.updateMe({ paused: v }))} label="Bu hafta ara veriyorum" />
            </div>
          </div>
          <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red)' }} onClick={() => setSheet('leave')}>
            Çemberden Sessizce Ayrıl
          </button>
        </Sheet>
      )}
      {sheet === 'leave' && (
        <Sheet title="Çemberden ayrıl?" action="Vazgeç" onClose={() => setSheet(null)}>
          <div className="sub">Kimseye bildirim gitmez. Geçmişin seninle kalır.</div>
          <button
            className="btn"
            style={{ background: 'var(--red)', color: '#fff' }}
            onClick={async () => {
              await circleApi.leave().catch(() => {});
              setSheet(null);
              navigate('/cember', { replace: true });
              load();
            }}
          >
            Ayrıl
          </button>
        </Sheet>
      )}
      {toastView}
    </Screen>
  );
}

function GoalRing({ value, total }) {
  const c = 2 * Math.PI * 31;
  return (
    <span style={{ position: 'relative', width: 72, height: 72, flex: 'none' }}>
      <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
        <circle cx="36" cy="36" r="31" fill="none" stroke="var(--track)" strokeWidth="7" />
        <circle
          cx="36"
          cy="36"
          r="31"
          fill="none"
          stroke="#5e5ce6"
          strokeWidth="7"
          strokeLinecap="round"
          transform="rotate(-90 36 36)"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (total ? value / total : 0))}
        />
      </svg>
      <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>
        {value}/{total}
      </span>
    </span>
  );
}
