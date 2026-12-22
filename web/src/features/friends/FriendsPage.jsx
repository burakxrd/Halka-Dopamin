import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { circleApi, gameApi, habitApi } from '../../core/api.js';
import { useModule, usePrefs } from '../../core/PrefsContext.jsx';
import { enablePush, pushPermission } from '../../core/push.js';
import { usePoll } from '../../core/usePoll.js';
import { play as playSound } from '../../core/sound.js';
import { Alert, BackLink, ConfirmSheet, Screen, Sheet, Skeleton, Switch, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import Tip, { useTips } from '../../ui/Tip.jsx';
import { PhotoViewer } from '../../ui/photo.jsx';
import { GAMES } from '../games/gameMeta.js';
import WordStartSheet, { PlayLabel } from '../games/WordStart.jsx';
import { ICONS } from '../habits/habitMeta.js';
import { useQuery } from '../../core/useQuery.js';
import PageHeader from '../tabs/PageHeader.jsx';
import Workspace from '../workspace/Workspace.jsx';
import { CIRCLE_NAME_MAX, NameSheet } from './AddGroupSheet.jsx';
import { useAvatar } from './useAvatar.js';
import SafetySheet from '../safety/SafetySheet.jsx';
import { haptic } from '../../core/haptic.js';

export const MEMBER_COLORS = ['#ff375f', '#5e5ce6', '#20b8a0', '#ff9f0a', '#30b0c7', '#bf5af2'];
const STATUS_COLOR = { good: 'var(--green)', hard: '#F4A06B', quiet: 'var(--sub2)', paused: 'var(--sub2)' };

const initial = (name) => name.charAt(0).toLocaleUpperCase('tr-TR');
// Davet bağlantı olarak paylaşılır; arkadaş dokununca katılma sayfası açılır, kod yazmaz.
// Telefon uygulamasında location.origin 'https://localhost' olduğu için sitenin adresi kullanılır.
const SITE = import.meta.env.VITE_API_URL || location.origin;
const inviteLink = (code) => `${SITE}/arkadaslar/davet/${code}`;

function CodeBox({ code }) {
  const [copied, setCopied] = useState(null); // 'ok' | 'fail' | null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink(code));
      setCopied('ok');
    } catch {
      // Kopyalanamazsa soyle: kod ekranda yazili, arkadas "Davet Koduyla Katil" ile yazabilir
      setCopied('fail');
    }
    setTimeout(() => setCopied(null), 2500);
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
          {copied === 'ok' ? 'Kopyalandı' : copied === 'fail' ? 'Kopyalanamadı, kodu yaz' : 'Bağlantıyı Kopyala'}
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

// Gizlilik: bu grupta hangi aliskanliklar gorunsun. value null: hepsi, dizi: yalnizca secilenler.
// Birakilan ve sinir konan aliskanliklar zaten hic gosterilmez, listede de yoklar.
function SharedHabits({ value, onSave }) {
  const { data, error } = useQuery('habits', habitApi.list);
  const [busy, setBusy] = useState(false); // iki hizli dokunus birbirinin secimini ezmesin
  const list = data?.habits.filter((h) => h.kind === 'build' && h.measure !== 'max');
  const save = async (next) => {
    setBusy(true);
    await onSave(next);
    setBusy(false);
  };
  if (!list) return error ? <Alert>{error}</Alert> : <Skeleton height={44} />;
  const on = (id) => value.includes(id);
  return (
    <>
      <div className="segmented" role="group" aria-label="Bu grupta görünen alışkanlıklar">
        <button aria-pressed={!value} disabled={busy} onClick={() => value && save(null)}>
          Hepsi
        </button>
        <button aria-pressed={Boolean(value)} disabled={busy} onClick={() => !value && save(list.map((h) => h.id))}>
          Seçtiklerim
        </button>
      </div>
      {value && (
        <>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            {list.map((h) => (
              <div key={h.id} className="setting-row" style={{ padding: '8px 16px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <span className="row-icon" style={{ background: h.color }}>
                    <Sf name={ICONS[h.icon]} size={17} />
                  </span>
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{h.name}</span>
                </span>
                <Switch checked={on(h.id)} label={`${h.name} bu grupta görünsün`} onChange={(v) => !busy && save(v ? [...value, h.id] : value.filter((x) => x !== h.id))} />
              </div>
            ))}
            {!list.length && <div className="sub" style={{ padding: 16 }}>Gösterilebilecek alışkanlığın yok.</div>}
          </div>
          <div className="small">Yeni eklediğin alışkanlıklar, sen burada açmadan bu grupta görünmez.</div>
        </>
      )}
      <div className="small">Burada görünen bir alışkanlığı tamamlayınca gruptakilere bildirim gider. Bırakmak istediklerin hiç gösterilmez.</div>
    </>
  );
}

const LONG_PRESS_MS = 450; // Bugun ekranindaki halkayla ayni

// Dokun: hemen durt (varsayilan metin gider). Basili tut ya da sag tikla: mesaj penceresi acilir.
function PokeButton({ m, onPoke, onMessage }) {
  const press = useRef({ timer: null, fired: false, at: 0 });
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
    haptic('tap');
    onMessage();
  };
  const down = (e) => {
    up();
    press.current.fired = false;
    press.current.at = e.timeStamp;
    if (e.button === 0) press.current.timer = setTimeout(openMessage, LONG_PRESS_MS);
  };
  const click = async (e) => {
    // Basili tutma islendi, parmak kalkinca gelen tiklama durtmesin. Klavye tiklamasinda detail 0'dir.
    if (press.current.fired && e.detail !== 0) return;
    // Telefon takilinca zamanlayici gec kalir ve tiklama once gelir: gercek sure uzunsa yine mesaj penceresi acilir
    if (e.detail !== 0 && e.timeStamp - press.current.at >= LONG_PRESS_MS) return openMessage();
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

function Friend({ m, color, onPoke, onMessage, onSupport, onMore }) {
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
          <span className="row-icon" style={{ background: color, borderRadius: '50%', fontWeight: 600, width: 38, height: 38 }}>
            {initial(m.name)}
          </span>
        )}
        {viewing && <PhotoViewer src={avatar} name={m.me ? 'Sen' : m.name} onClose={() => setViewing(false)} />}
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 'var(--fs-16)' }}>{m.me ? 'Sen' : m.name}</b>
          <span className="small" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <i className="dot" style={{ background: STATUS_COLOR[m.status.kind] }} />
            {m.status.label}
          </span>
        </span>
        {!m.me && (
          <button className="report-more" aria-haspopup="dialog" aria-label={`Seçenekler: ${m.name}`} onClick={onMore}>
            <Sf name="ellipsis" size={20} stroke={3} />
          </button>
        )}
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
      {!m.me && !m.contactOff && (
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

// Bir arkadas grubu: uyelerin gunu, durtme, ortak projeler, oyunlar
export default function FriendsPage() {
  const { id } = useParams();
  return <FriendGroup key={id} id={id} />;
}

function FriendGroup({ id }) {
  const navigate = useNavigate();
  const location = useLocation();
  const path = `/arkadaslar/grup/${id}`;
  const { refresh: refreshNews } = useOutletContext();
  const [c, setCircle] = useState(undefined); // undefined: yukleniyor, null: bu grupta degil
  const [games, setGames] = useState([]);
  const [scores, setScores] = useState([]);
  const [error, setError] = useState('');
  // Grup yeni kurulduysa davet kodu gelir: pencere hemen acilir
  const [invite, setInvite] = useState(location.state?.invite ?? null);
  const [sheet, setSheet] = useState(invite ? 'invite' : null); // 'invite' | 'rename' | 'privacy' | 'leave' | oyun turu
  const [toast, toastView] = useToast();
  const { prefs, update: updatePrefs } = usePrefs();
  const { markTip } = useTips();
  const gamesOn = useModule('modGames');
  const [perm, setPerm] = useState(pushPermission);

  const load = useCallback(async () => {
    try {
      const [d, g, s] = await Promise.all([circleApi.get(id), gameApi.list(), gameApi.scores(id)]);
      setCircle(d.circle);
      // Liste kisinin butun oyunlarini verir; burada yalnizca bu gruptakilerle olanlar
      setGames(g.filter((x) => d.circle?.members.some((m) => m.id === x.friend.id)));
      setScores(s.table);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, [id]);
  usePoll(load, 30_000);
  // Davet kodu gecmiste kalmasin: sayfa yenilenince pencere yeniden acilmasin
  useEffect(() => {
    if (location.state?.invite) navigate(path, { replace: true, state: null });
  }, [location.state, navigate, path]);

  const act = async (fn, msg, sound) => {
    try {
      await fn();
      if (sound) playSound(sound);
      if (msg) toast(msg);
    } catch (e) {
      toast.error(e.message);
    }
    await load();
    refreshNews();
  };

  const showInvite = (i) => {
    setInvite(i);
    setSheet('invite');
  };
  const openInvite = () => circleApi.newInvite(id).then(showInvite).catch((e) => toast.error(e.message));
  const play = (type, friend) =>
    gameApi
      .create(type, friend, { circleId: id })
      .then((g) => navigate(`/oyun/${g.id}`, { state: { from: path } }))
      .catch((e) => toast.error(e.message));

  const friends = c?.members.filter((m) => !m.me) ?? [];
  const [poking, setPoking] = useState(null); // mesaj yazilan arkadas
  const [person, setPerson] = useState(null); // sikayet ve engelleme penceresi acik olan arkadas
  const poke = (m, message) => act(() => circleApi.poke(m.id, message || undefined, id), `${m.name} dürtüldü`, 'pop');

  return (
    <Screen>
      <BackLink to="/arkadaslar">Gruplar</BackLink>
      <PageHeader
        profile={false}
        title={c?.name ?? 'Arkadaş grubu'}
        actions={
          c && (
            <>
              <button className="avatar" aria-label="Grubun adını düzenle" onClick={() => setSheet('rename')}>
                <Sf name="pencil" size={18} stroke={2} />
              </button>
              <button
                className="avatar"
                aria-label="Gizlilik"
                onClick={() => {
                  setSheet('privacy');
                  markTip('friend-privacy');
                }}
              >
                <Sf name="lock" size={19} stroke={2} />
              </button>
            </>
          )
        }
      />
      <Alert>{error}</Alert>
      {c === undefined && !error && <Skeleton height={110} count={3} />}
      {c === null && (
        <div className="card empty">
          <div style={{ fontSize: 'var(--fs-16)', fontWeight: 600 }}>Grup bulunamadı</div>
          <div className="sub">Bu gruptan ayrılmış olabilirsin.</div>
        </div>
      )}

      {c && (
        <>
          {prefs.notifPoke && perm === 'default' && (
            <div className="banner">
              <span>Dürtüldüğünde telefonuna bildirim gelsin mi?</span>
              <button className="nav-btn" style={{ fontSize: 'var(--fs-16)' }} onClick={() => enablePush().then(setPerm).catch((e) => toast.error(e.message))}>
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

          <Tip screen="friends" show={friends.length ? [friends.some((m) => !m.pokedByMe && !m.contactOff) && 'friend-poke', 'friend-privacy'].filter(Boolean) : []} />
          <div className="section-label">BUGÜN YAPILANLAR</div>
          <div className="list-card">
            {c.members.map((m, i) => (
              <Friend
                key={m.id}
                m={m}
                color={MEMBER_COLORS[i % MEMBER_COLORS.length]}
                onPoke={() => poke(m)}
                onMessage={() => {
                  setPoking(m);
                  markTip('friend-poke');
                }}
                onMore={() => setPerson(m)}
                onSupport={() => act(() => circleApi.support(m.id, !m.supportedByMe, id), null, m.supportedByMe ? null : 'pop')}
              />
            ))}
          </div>
          {c.spots > 0 && (
            <button className="dashed-btn" onClick={openInvite}>
              + Arkadaşını Davet Et
            </button>
          )}

          <Workspace circleId={id} />

          <div className="section-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>OYUNLAR</span>
            <Switch checked={gamesOn} onChange={(v) => updatePrefs({ modGames: v })} label="Oyunlar (tüm gruplarda)" />
          </div>
          {gamesOn ? (
            <>
              <div className="game-tiles">
                {Object.entries(GAMES).map(([type, g]) => (
                  <button key={type} onClick={() => (type !== 'word' && friends.length === 1 && friends[0].gamesOn ? play(type, friends[0].id) : setSheet(type))}>
                    <span className="badge badge-mono game-icon" aria-hidden="true">
                      {g.icon}
                    </span>
                    {g.name}
                  </button>
                ))}
              </div>
              {games.length > 0 && (
                <div className="list-card">
                  {games.map((g) => (
                    <button key={g.id} className="list-row" style={{ minHeight: 60 }} onClick={() => navigate(`/oyun/${g.id}`, { state: { from: path } })}>
                      <span style={{ flex: 1 }}>
                        <span style={{ display: 'block' }}>{GAMES[g.type].name}</span>
                        <span className="small">Rakibin: {g.friend.name}</span>
                      </span>
                      <span style={{ fontSize: 'var(--fs-16)', fontWeight: 600, color: g.myTurn ? 'var(--acc)' : 'var(--sub)' }}>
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
                        <span role="cell" style={{ textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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
            <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>
              Oyunlar tüm gruplarında kapalı. Arkadaşların sana yeni oyun açamaz, süren oyunlarınız onlardan da gizlenir. Hiçbir oyun ve skor silinmez, açınca geri gelir.
            </div>
          )}

          <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red-text)' }} onClick={() => setSheet('leave')}>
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
      {person && (
        <SafetySheet
          person={person}
          onClose={() => setPerson(null)}
          onDone={(msg) => {
            setPerson(null);
            toast(msg);
            load();
          }}
        />
      )}
      {sheet === 'invite' && invite && (
        <Sheet title="Arkadaşını Davet Et" action="Kapat" onClose={() => setSheet(null)}>
          <div className="sub">Bu bağlantıyı arkadaşına gönder. Dokununca gruba katılma sayfası açılır.</div>
          <CodeBox code={invite.code} />
        </Sheet>
      )}
      {sheet === 'word' && <WordStartSheet friends={friends} from={path} circleId={id} onClose={() => setSheet(null)} />}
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
      {sheet === 'rename' && c && (
        <NameSheet
          title="Grubun Adı"
          text="Yeni adı gruptaki herkes görür."
          sample="Örneğin: Ev arkadaşları"
          max={CIRCLE_NAME_MAX}
          initial={c.name ?? ''}
          button="Kaydet"
          onClose={() => setSheet(null)}
          onSave={async (name) => {
            await circleApi.rename(id, name);
            await load();
            setSheet(null);
            toast('Grubun adı değişti');
          }}
        />
      )}
      {sheet === 'privacy' && c && (
        <Sheet title="Gizlilik" action="Bitti" onClose={() => setSheet(null)}>
          <div className="sub">Bırakmak istediğin alışkanlıklar, sınır koyduğun alışkanlıklar, notların ve canının ne çektiği arkadaşlarına hiç gösterilmez.</div>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            {[
              ['shareHabits', 'Yaptığım alışkanlıkları göster', 'Arkadaşların bugün yaptığın alışkanlıkların adını görür.'],
              ['notifyStruggle', 'Zorlandığımı göster', 'Üst üste birkaç gün az alışkanlık yaparsan adının altında yazar.'],
              ['paused', 'Ara ver', 'Adının altında yalnızca “Ara verdi” yazar.'],
            ].map(([key, t, d]) => (
              <div key={key} className="setting-row" style={{ padding: '8px 16px' }}>
                <span>
                  <span style={{ display: 'block' }}>{t}</span>
                  <span className="small">{d}</span>
                </span>
                <Switch checked={c[key]} onChange={(v) => act(() => circleApi.updateMe(id, { [key]: v }))} label={t} />
              </div>
            ))}
          </div>
          {c.shareHabits && (
            <>
              <div className="section-label">BU GRUPTA GÖRÜNEN ALIŞKANLIKLARIM</div>
              <SharedHabits value={c.sharedHabits ?? null} onSave={(sharedHabits) => act(() => circleApi.updateMe(id, { sharedHabits }))} />
            </>
          )}
        </Sheet>
      )}
      {sheet === 'leave' && c && (
        <ConfirmSheet
          title={c.name ? `“${c.name}” grubundan ayrılmak istiyor musun?` : 'Gruptan ayrılmak istiyor musun?'}
          text={`Bu gruptaki süren oyunların biter; biten oyunlar ve skorlar kalır. Alışkanlıkların silinmez.${c.members.length === 1 ? ' Gruptaki son kişi sensin: ayrılınca grup tamamen silinir.' : ''}`}
          button="Gruptan Ayrıl"
          busyLabel="Ayrılıyor…"
          // Hata pencerede kalir; pencere yalnizca ayrilinca kapanir (UI-07)
          onYes={async () => {
            await circleApi.leave(id);
            refreshNews();
            navigate('/arkadaslar', { replace: true });
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {toastView}
    </Screen>
  );
}
