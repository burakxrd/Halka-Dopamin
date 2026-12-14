import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { circleApi, classApi, gameApi } from '../../core/api.js';
import { useModule, usePrefs } from '../../core/PrefsContext.jsx';
import { enablePush, pushPermission } from '../../core/push.js';
import { usePoll } from '../../core/usePoll.js';
import { withReload } from '../../core/chunkReload.jsx';
import { play as playSound } from '../../core/sound.js';
import { Alert, Screen, Sheet, Skeleton, Switch, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { PhotoViewer } from '../../ui/photo.jsx';
import { GAMES } from '../games/gameMeta.js';
import WordStartSheet, { PlayLabel } from '../games/WordStart.jsx';
import { ICONS } from '../habits/habitMeta.js';
import PageHeader from '../tabs/PageHeader.jsx';
import Workspace from '../workspace/Workspace.jsx';
import { useAvatar } from './useAvatar.js';

// Siniflar ayri dosyada: yalnizca "Sınıflarım" acilinca iner
const Classes = lazy(withReload(() => import('../classes/Classes.jsx')));
const TAB_KEY = 'halka.friendsTab';

export const MEMBER_COLORS = ['#ff375f', '#5e5ce6', '#20b8a0', '#ff9f0a', '#30b0c7', '#bf5af2'];
const STATUS_COLOR = { good: 'var(--green)', hard: '#F4A06B', quiet: 'var(--sub2)', paused: 'var(--sub2)' };

const initial = (name) => name.charAt(0).toLocaleUpperCase('tr-TR');
// Davet bağlantı olarak paylaşılır; arkadaş dokununca katılma sayfası açılır, kod yazmaz.
// Telefon uygulamasında location.origin 'https://localhost' olduğu için sitenin adresi kullanılır.
const SITE = import.meta.env.VITE_API_URL || location.origin;
const inviteLink = (code) => `${SITE}/arkadaslar/davet/${code}`;

function CodeBox({ code }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink(code));
      setCopied(true);
    } catch {
      // kopyalanamazsa kod ekranda yazili; arkadas "Davet Koduyla Katil" ile yazabilir
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Halka', text: 'Halka’da arkadaş grubuma katıl:', url: inviteLink(code) });
    } catch {
      // paylasim iptal edildi
    }
  };
  return (
    <>
      <div className="invite-code">{code}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" style={{ background: 'var(--field)', color: 'var(--text)' }} onClick={copy}>
          <Sf name="doc.on.doc" size={18} stroke={2} />
          {copied ? 'Kopyalandı' : 'Bağlantıyı Kopyala'}
        </button>
        {navigator.share && (
          <button className="btn btn-primary" onClick={share}>
            Paylaş
          </button>
        )}
      </div>
      <div className="small">Bağlantı 48 saat geçerlidir ve bir kişi kullanabilir. Her arkadaşın için yeni bir davet oluştur.</div>
    </>
  );
}

// Grup yokken: tanitim + kur / katil
function Setup({ onCreated }) {
  const navigate = useNavigate();
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const create = async () => {
    setError('');
    try {
      onCreated(await circleApi.create());
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <>
      <div className="sub" style={{ fontSize: 16 }}>
        En fazla 6 kişilik bir arkadaş grubu kur.
      </div>
      <div className="list-card">
        {[
          ['checkmark', 'Birbirinizi takip edin', 'Arkadaşlarının bugün hangi alışkanlıklarını yaptığını gör.'],
          ['hand.point', 'Birbirinizi dürtün', 'Alışkanlıklarını yapmayı unutan arkadaşını dürt.'],
          ['square.grid.2x2', 'Birlikte oynayın', 'Satranç, Kart Eşleştirme ve Gizli Kelime oyna.'],
          ['lock', 'Neyi göstereceğini seç', 'Alışkanlıklarını istediğin zaman gizleyebilirsin. Notların ve “Canım Çekiyor” seçimlerin hiç görünmez.'],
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
        Grup Kur
      </button>
      <button className="btn btn-glass" style={{ color: 'var(--acc)' }} onClick={() => setJoining(true)}>
        Davet Koduyla Katıl
      </button>
      {joining && (
        <Sheet title="Davet Koduyla Katıl" action="Vazgeç" onClose={() => setJoining(false)}>
          <input className="input-plain" aria-label="Davet kodu" placeholder="HLK-000000" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button
            className="btn btn-primary"
            disabled={code.replace(/[^a-z0-9]/gi, '').replace(/^HLK/i, '').length !== 6}
            onClick={() => navigate(`/arkadaslar/davet/${code.replace(/[^A-Z0-9]/g, '')}`)}
          >
            Devam
          </button>
        </Sheet>
      )}
    </>
  );
}

const fmtAmount = (v) => String(+(+v).toFixed(1)).replace('.', ',');

// Bir kisinin "bugun yaptiklari" en fazla bu kadar gorunur, gerisi "+N daha" ile acilir
const DONE_PREVIEW = 6;

// Sunucudaki POKE_MESSAGE_MAX ile ayni. Emoji tek karakter sayilir (sunucu da boyle sayar).
const POKE_MESSAGE_MAX = 60;
const cutChars = (s, n) => [...s].slice(0, n).join('');

// Durt'e basili tutunca acilir: istege bagli mesaj bildirimde gorunur, bos ise varsayilan metin gider
function PokeSheet({ friend, onSend, onClose }) {
  const [text, setText] = useState('');
  const send = () => onSend(text.trim());
  return (
    <Sheet title={`${friend.name} adlı arkadaşını dürt`} action="Vazgeç" onClose={onClose}>
      <div className="sub">Yazdığın mesaj bildirimde görünür. Boş bırakırsan “Alışkanlıklarını yapma zamanı.” gider.</div>
      <input
        className="input-plain"
        aria-label="Dürtme mesajı"
        placeholder="Örn. Hadi, yürüyüş zamanı!"
        autoFocus
        enterKeyHint="send"
        value={text}
        onChange={(e) => setText(cutChars(e.target.value, POKE_MESSAGE_MAX))}
        onKeyDown={(e) => e.key === 'Enter' && send()}
      />
      <div className="small" style={{ textAlign: 'right' }} aria-live="polite">
        {[...text].length}/{POKE_MESSAGE_MAX}
      </div>
      <button className="btn btn-primary" onClick={send}>
        <Sf name="hand.point" size={17} />
        Dürt
      </button>
    </Sheet>
  );
}

const LONG_PRESS_MS = 450; // Bugun ekranindaki halkayla ayni

// Dokun: hemen durt (varsayilan metin gider). Basili tut ya da sag tikla: mesaj penceresi acilir.
function PokeButton({ m, onPoke, onMessage }) {
  const press = useRef({ timer: null, fired: false });
  const [busy, setBusy] = useState(false); // cift dokunus ikinci istek gondermesin
  useEffect(() => {
    const p = press.current;
    return () => clearTimeout(p.timer);
  }, []);
  const up = () => clearTimeout(press.current.timer);
  const openMessage = () => {
    up();
    if (press.current.fired) return;
    press.current.fired = true;
    navigator.vibrate?.(15);
    onMessage();
  };
  const down = (e) => {
    up();
    press.current.fired = false;
    if (e.button === 0) press.current.timer = setTimeout(openMessage, LONG_PRESS_MS);
  };
  const click = async (e) => {
    // Basili tutma islendi, parmak kalkinca gelen tiklama durtmesin. Klavye tiklamasinda detail 0'dir.
    if (press.current.fired && e.detail !== 0) return;
    setBusy(true);
    await onPoke();
    setBusy(false);
  };
  return (
    <button
      className={`btn poke-btn ${m.pokedByMe ? 'sent' : ''}`}
      disabled={m.pokedByMe || busy}
      onClick={click}
      onPointerDown={down}
      onPointerUp={up}
      onPointerLeave={up}
      onPointerCancel={up}
      onContextMenu={(e) => {
        e.preventDefault();
        openMessage();
      }}
    >
      <Sf name={m.pokedByMe ? 'checkmark' : 'hand.point'} size={17} />
      {m.pokedByMe ? 'Dürttün' : 'Dürt'}
    </button>
  );
}

function Friend({ m, color, onPoke, onMessage, onSupport }) {
  const avatar = useAvatar(m.id, m.avatarKey);
  const [viewing, setViewing] = useState(false); // fotografin buyuk hali
  const [allDone, setAllDone] = useState(false);
  const shownDone = allDone ? m.done : m.done.slice(0, DONE_PREVIEW);
  return (
    <div className="friend">
      <div className="friend-head">
        {avatar ? (
          <button className="avatar-open" aria-label={`${m.me ? 'Profil' : m.name} fotoğrafını büyüt`} onClick={() => setViewing(true)}>
            <span className="row-icon" style={{ borderRadius: '50%', width: 38, height: 38, overflow: 'hidden' }}>
              <img className="friend-photo" src={avatar} alt="" />
            </span>
          </button>
        ) : (
          <span className="row-icon" style={{ background: color, borderRadius: '50%', fontWeight: 700, width: 38, height: 38 }}>
            {initial(m.name)}
          </span>
        )}
        {viewing && <PhotoViewer src={avatar} name={m.me ? 'Sen' : m.name} onClose={() => setViewing(false)} />}
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 17 }}>{m.me ? 'Sen' : m.name}</b>
          <span className="small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <i className="dot" style={{ background: STATUS_COLOR[m.status.kind] }} />
            {m.status.label}
          </span>
        </span>
      </div>
      {m.done.length > 0 && (
        <div className="done-list" aria-label="Bugün yaptıkları">
          {shownDone.map((h, i) => (
            // Sayili aliskanliklarda yapilan miktar: tamamlanmasa da gorunur
            <span key={i} className={h.complete === false ? 'partial' : undefined}>
              <Sf name={ICONS[h.icon] ?? 'checkmark'} size={15} style={{ color: h.color }} />
              {h.name}
              {h.value != null && (
                <span className="amount">
                  {fmtAmount(h.value)}/{fmtAmount(h.target)}
                  {h.unit ? ` ${h.unit}` : ''}
                </span>
              )}
            </span>
          ))}
          {m.done.length > DONE_PREVIEW && (
            <button type="button" className="done-more" onClick={() => setAllDone((v) => !v)}>
              {allDone ? 'Daha az göster' : `+${m.done.length - DONE_PREVIEW} daha`}
            </button>
          )}
        </div>
      )}
      {!m.me && (
        <div className="friend-actions">
          <PokeButton m={m} onPoke={onPoke} onMessage={onMessage} />
          <button className={`btn ${m.supportedByMe ? 'sent' : ''}`} aria-pressed={m.supportedByMe} onClick={onSupport}>
            <Sf name={m.supportedByMe ? 'checkmark' : 'heart'} size={17} />
            {m.supportedByMe ? 'Destek Oldun' : 'Destek Ol'}
          </button>
        </div>
      )}
    </div>
  );
}

// Ust kisimdaki secim: arkadas grubu ya da siniflar. Secim bu oturum boyunca hatirlanir (?sekme=siniflar ile de acilir).
// Sinif Paketi yoksa ve hicbir sinifta degilse "Sınıflarım" kilitli gorunur; dokununca paketi anlatan sayfa acilir.
export default function FriendsPage() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(() => (params.get('sekme') === 'siniflar' ? 'classes' : (sessionStorage.getItem(TAB_KEY) ?? 'friends')));
  const [locked, setLocked] = useState(false);
  const pick = (t) => {
    sessionStorage.setItem(TAB_KEY, t);
    setTab(t);
  };
  // Tek istek, yalnizca sayfa acilinca (kilit simgesi icin); sinif listesinin kendisi Classes'ta yenilenir
  useEffect(() => {
    classApi
      .list()
      .then((d) => setLocked(!d.canCreate && d.classes.length === 0))
      .catch(() => {}); // kilit simgesi yalnizca bir ipucu: alinamazsa sekme kilitsiz gorunur, Classes kendi hatasini gosterir
  }, []);
  const seg = (
    <div className="segmented" role="group" aria-label="Arkadaşlar ya da sınıflar">
      <button aria-pressed={tab === 'friends'} onClick={() => pick('friends')}>
        Arkadaşlarım
      </button>
      <button aria-pressed={tab === 'classes'} onClick={() => pick('classes')}>
        {locked && <Sf name="lock" size={14} stroke={2.2} style={{ marginRight: 4, verticalAlign: -2 }} />}
        Sınıflarım
      </button>
    </div>
  );
  if (tab !== 'classes') return <FriendsTab seg={seg} />;
  return (
    <Screen className="with-tabs">
      <PageHeader title="Arkadaşlar" />
      {seg}
      <Suspense fallback={<Skeleton height={96} count={2} />}>
        <Classes onChange={(d) => setLocked(!d.canCreate && d.classes.length === 0)} />
      </Suspense>
    </Screen>
  );
}

function FriendsTab({ seg }) {
  const navigate = useNavigate();
  const { refresh: refreshNews } = useOutletContext();
  const [c, setCircle] = useState(undefined); // undefined: yukleniyor, null: grup yok
  const [games, setGames] = useState([]);
  const [scores, setScores] = useState([]);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null); // 'invite' | 'privacy' | 'leave' | oyun turu
  const [invite, setInvite] = useState(null);
  const [toast, toastView] = useToast();
  const { prefs, update: updatePrefs } = usePrefs();
  const gamesOn = useModule('modGames');
  const [perm, setPerm] = useState(pushPermission);

  const load = useCallback(async () => {
    try {
      const [d, g, s] = await Promise.all([circleApi.get(), gameApi.list(), gameApi.scores()]);
      setCircle(d.circle);
      setGames(g);
      setScores(s.table);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);
  usePoll(load, 30_000);

  const act = async (fn, msg, sound) => {
    try {
      await fn();
      if (sound) playSound(sound);
      if (msg) toast(msg);
    } catch (e) {
      toast(e.message);
    }
    await load();
    refreshNews();
  };

  const showInvite = (i) => {
    setInvite(i);
    setSheet('invite');
  };
  const openInvite = () => circleApi.newInvite().then(showInvite).catch((e) => toast(e.message));
  const play = (type, friend) =>
    gameApi
      .create(type, friend)
      .then((g) => navigate(`/oyun/${g.id}`))
      .catch((e) => toast(e.message));

  const friends = c?.members.filter((m) => !m.me) ?? [];
  const [poking, setPoking] = useState(null); // mesaj yazilan arkadas
  const poke = (m, message) => act(() => circleApi.poke(m.id, message || undefined), `${m.name} dürtüldü`, 'pop');

  return (
    <Screen className="with-tabs">
      <PageHeader
        title="Arkadaşlar"
        actions={
          c && (
            <button className="avatar" aria-label="Gizlilik" onClick={() => setSheet('privacy')}>
              <Sf name="lock" size={19} stroke={2} />
            </button>
          )
        }
      />
      {seg}
      <Alert>{error}</Alert>
      {c === undefined && !error && <Skeleton height={110} count={3} />}
      {c === null && (
        <Setup
          onCreated={(i) => {
            showInvite(i);
            load();
          }}
        />
      )}

      {c && (
        <>
          {prefs.notifCircle && perm === 'default' && (
            <div className="banner">
              <span>Dürtüldüğünde telefonuna bildirim gelsin mi?</span>
              <button className="nav-btn" style={{ fontSize: 15, minHeight: 32 }} onClick={() => enablePush().then(setPerm).catch((e) => toast(e.message))}>
                İzin Ver
              </button>
            </div>
          )}
          {c.supportReceived > 0 && (
            <div className="banner">
              <span>Bugün {c.supportReceived} arkadaşın sana destek oldu.</span>
              <Sf name="heart" size={18} stroke={2} style={{ color: '#ff375f' }} />
            </div>
          )}

          <div className="section-label">BUGÜN YAPILANLAR</div>
          <div className="list-card">
            {c.members.map((m, i) => (
              <Friend
                key={m.id}
                m={m}
                color={MEMBER_COLORS[i % MEMBER_COLORS.length]}
                onPoke={() => poke(m)}
                onMessage={() => setPoking(m)}
                onSupport={() => act(() => circleApi.support(m.id, !m.supportedByMe), null, m.supportedByMe ? null : 'pop')}
              />
            ))}
          </div>
          {friends.some((m) => !m.pokedByMe) && <div className="small">İpucu: mesajla dürtmek için Dürt’e basılı tut.</div>}
          {c.spots > 0 && (
            <button className="dashed-btn" onClick={openInvite}>
              + Arkadaşını Davet Et
            </button>
          )}

          <Workspace />

          <div className="section-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>OYUNLAR</span>
            <Switch checked={gamesOn} onChange={(v) => updatePrefs({ modGames: v })} label="Oyunlar" />
          </div>
          {gamesOn ? (
            <>
              <div className="game-tiles">
                {Object.entries(GAMES).map(([type, g]) => (
                  <button key={type} onClick={() => (type !== 'word' && friends.length === 1 && friends[0].gamesOn ? play(type, friends[0].id) : setSheet(type))}>
                    <span className="badge game-icon" style={{ background: g.color }} aria-hidden="true">
                      {g.icon}
                    </span>
                    {g.name}
                  </button>
                ))}
              </div>
              {games.length > 0 && (
                <div className="list-card">
                  {games.map((g) => (
                    <button key={g.id} className="list-row" style={{ minHeight: 60 }} onClick={() => navigate(`/oyun/${g.id}`)}>
                      <span style={{ flex: 1 }}>
                        <span style={{ display: 'block' }}>{GAMES[g.type].name}</span>
                        <span className="small">Rakibin: {g.friend.name}</span>
                      </span>
                      <span style={{ fontSize: 15, fontWeight: 600, color: g.myTurn ? 'var(--acc)' : 'var(--sub)' }}>
                        {g.active ? (g.myTurn ? 'Sıra sende' : 'Sıra rakibinde') : { won: 'Kazandın', lost: 'Kaybettin', draw: 'Berabere' }[g.result]}
                      </span>
                      <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
                    </button>
                  ))}
                </div>
              )}

              {scores.some((r) => r.played > 0) && (
                <>
                  <div className="section-label">SKOR TABLOSU</div>
                  <div className="list-card score-table" role="table" aria-label="Skor tablosu">
                    <div className="score-row head" role="row">
                      <span role="columnheader">#</span>
                      <span role="columnheader" style={{ textAlign: 'left' }}>
                        Oyuncu
                      </span>
                      <span role="columnheader" title="Galibiyet">
                        G
                      </span>
                      <span role="columnheader" title="Beraberlik">
                        B
                      </span>
                      <span role="columnheader" title="Mağlubiyet">
                        M
                      </span>
                      <span role="columnheader">Puan</span>
                    </div>
                    {scores.map((r, i) => (
                      <div key={r.id} className={`score-row ${r.me ? 'me' : ''}`} role="row">
                        <span role="cell">{i + 1}</span>
                        <span role="cell" style={{ textAlign: 'left' }}>
                          {r.me ? 'Sen' : r.name}
                        </span>
                        <span role="cell">{r.won}</span>
                        <span role="cell">{r.drawn}</span>
                        <span role="cell">{r.lost}</span>
                        <b role="cell">{r.points}</b>
                      </div>
                    ))}
                  </div>
                  <div className="small" style={{ textAlign: 'center' }}>
                    Galibiyet 3, beraberlik 1 puan.
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="card sub" style={{ fontSize: 15 }}>
              Oyunlar kapalı. Arkadaşların sana yeni oyun açamaz, süren oyunlarınız onlardan da gizlenir. Hiçbir oyun ve skor silinmez, açınca geri gelir.
            </div>
          )}

          <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red)' }} onClick={() => setSheet('leave')}>
            Gruptan Ayrıl
          </button>
        </>
      )}

      {poking && (
        <PokeSheet
          friend={poking}
          onClose={() => setPoking(null)}
          onSend={(message) => {
            setPoking(null);
            poke(poking, message);
          }}
        />
      )}
      {sheet === 'invite' && invite && (
        <Sheet title="Arkadaşını Davet Et" onClose={() => setSheet(null)}>
          <div className="sub">Bu bağlantıyı arkadaşına gönder. Dokununca gruba katılma sayfası açılır.</div>
          <CodeBox code={invite.code} />
        </Sheet>
      )}
      {sheet === 'word' && <WordStartSheet friends={friends} from="/arkadaslar" onClose={() => setSheet(null)} />}
      {GAMES[sheet] && sheet !== 'word' && (
        <Sheet title={GAMES[sheet].name} action="Vazgeç" onClose={() => setSheet(null)}>
          <div className="sub">{GAMES[sheet].rule}</div>
          {friends.length ? (
            <div className="list-card" style={{ background: 'var(--field)' }}>
              {friends.map((m) => (
                <button key={m.id} className="list-row" disabled={!m.gamesOn} onClick={() => play(sheet, m.id)}>
                  <span style={{ flex: 1 }}>{m.name}</span>
                  <PlayLabel on={m.gamesOn} />
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="sub">Oynamak için önce bir arkadaşını gruba davet et.</div>
              <button className="btn btn-primary" onClick={openInvite}>
                Arkadaşını Davet Et
              </button>
            </>
          )}
        </Sheet>
      )}
      {sheet === 'privacy' && c && (
        <Sheet title="Gizlilik" onClose={() => setSheet(null)}>
          <div className="sub">Bırakmak istediğin alışkanlıklar, sınır koyduğun alışkanlıklar, notların ve canının ne çektiği arkadaşlarına hiç gösterilmez.</div>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            {[
              ['shareHabits', 'Yaptığım alışkanlıkları göster', 'Arkadaşların bugün yaptığın alışkanlıkların adını görür.'],
              ['notifyStruggle', 'Zorlandığımı göster', 'Üst üste birkaç gün az alışkanlık yaparsan adının altında yazar.'],
              ['paused', 'Ara ver', 'Adının altında yalnızca “Ara verdi” yazar.'],
            ].map(([key, t, d]) => (
              <div key={key} className="setting-row" style={{ padding: '10px 16px' }}>
                <span>
                  <span style={{ display: 'block' }}>{t}</span>
                  <span className="small">{d}</span>
                </span>
                <Switch checked={c[key]} onChange={(v) => act(() => circleApi.updateMe({ [key]: v }))} label={t} />
              </div>
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'leave' && (
        <Sheet title="Gruptan ayrılmak istiyor musun?" action="Vazgeç" onClose={() => setSheet(null)}>
          <div className="sub">Bu gruptaki oyunların silinir. Alışkanlıkların silinmez.</div>
          <button
            className="btn"
            style={{ background: 'var(--red)', color: '#fff' }}
            onClick={() => {
              setSheet(null);
              act(circleApi.leave);
            }}
          >
            Gruptan Ayrıl
          </button>
        </Sheet>
      )}
      {toastView}
    </Screen>
  );
}
