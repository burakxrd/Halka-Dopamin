import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { circleApi, gameApi } from '../../core/api.js';
import { NEWS_EVENT } from '../../core/events.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { useAction } from '../../core/useAction.js';
import { useQuery } from '../../core/useQuery.js';
import { Alert, Sheet, Skeleton } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { sinceText } from '../friends/names.js';
import { GAMES } from '../games/gameMeta.js';

const FIRST = 5; // ilk acilista gorunen kayit; gerisi "Tümünü Gör" ile
const none = (empty) => () => Promise.resolve(empty);

// Bugun'deki zil: sirasi bende olan oyunlar ve son 7 gunde gelen dürtmeler. Acilinca dürtmeler goruldu sayilir.
// Dürtmeler silinebilir; oyun satiri bildirim degil durumdur, hamle yapilinca kendiliginden kalkar.
export default function NewsSheet({ onClose }) {
  const { prefs } = usePrefs();
  const friends = prefs.modFriends !== false;
  const gamesOn = friends && prefs.modGames !== false;
  const { data: pokeData, error: pokeError, mutate: setPokes } = useQuery(friends ? 'pokes' : 'pokes:off', friends ? circleApi.pokes : none({ pokes: [] }));
  const { data: games, error: gameError } = useQuery(gamesOn ? 'games' : 'games:off', gamesOn ? gameApi.list : none([]));
  const [all, setAll] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const removeOne = useAction(async (id) => {
    await circleApi.hidePoke(id);
    setPokes((d) => ({ ...d, pokes: d.pokes.filter((x) => x.id !== id) }));
  });
  const removeAll = useAction(async () => {
    await circleApi.hidePokes();
    setPokes({ pokes: [] });
    setConfirm(false);
  });
  useEffect(() => {
    if (!friends) return;
    circleApi
      .seePokes()
      .then(() => window.dispatchEvent(new Event(NEWS_EVENT)))
      .catch(() => {}); // okundu isareti gitmezse nokta kalir, bir sonraki acilista yeniden denenir
  }, [friends]);

  const error = pokeError || gameError || removeOne.error;
  const rows = [
    ...(games ?? [])
      .filter((g) => g.active && g.myTurn)
      .map((g) => ({ id: g.id, to: `/oyun/${g.id}`, icon: 'gamecontroller', color: '#5e5ce6', title: 'Sıra sende', text: [GAMES[g.type]?.name, g.friend?.name].filter(Boolean).join(' · ') })),
    ...(pokeData?.pokes ?? []).map((p) => ({ id: p.id, poke: true, to: `/arkadaslar/grup/${p.circleId}`, icon: 'hand.wave', color: '#ffa057', title: `${p.name} seni ${p.reply ? 'geri ' : ''}dürttü`, text: sinceText(p.at) })),
  ];
  const loading = !error && (!pokeData || !games);

  const shown = all ? rows : rows.slice(0, FIRST);

  if (confirm)
    return (
      <Sheet title="Bildirimler silinsin mi?" action="Vazgeç" onClose={() => setConfirm(false)}>
        <div className="sub">Bütün dürtme bildirimlerin silinecek. Sıranın sende olduğu oyunlar listede kalır. Bu geri alınamaz.</div>
        <Alert>{removeAll.error}</Alert>
        <button className="btn btn-primary" style={{ background: 'var(--red)' }} disabled={removeAll.busy} onClick={removeAll.run}>
          Tümünü Sil
        </button>
      </Sheet>
    );

  return (
    <Sheet title="Bildirimler" action="Kapat" onClose={onClose}>
      <Alert>{error}</Alert>
      {loading && <Skeleton height={60} count={2} />}
      {!loading && rows.length > 0 && (
        <div className="list-card" style={{ background: 'var(--field)' }}>
          {shown.map((r) => (
            <div key={r.id} className="list-row news-row">
              <Link to={r.to}>
                <span className="badge badge-mono" style={{ flex: 'none' }}>
                  <Sf name={r.icon} size={19} stroke={2} />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{r.title}</span>
                  <span className="small">{r.text}</span>
                </span>
                {!r.poke && <Sf name="chevron.right" size={15} stroke={2.4} style={{ color: 'var(--sub2)' }} />}
              </Link>
              {r.poke && (
                <button className="icon-btn" aria-label={`Bildirimi sil: ${r.title}`} disabled={removeOne.busy} onClick={() => removeOne.run(r.id)}>
                  <Sf name="trash" size={18} stroke={2} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {!loading && (rows.length > FIRST || rows.some((r) => r.poke)) && (
        <div className="news-actions">
          {rows.length > FIRST && (
            <button className="link" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Daha Az Göster' : `Tümünü Gör (${rows.length})`}
            </button>
          )}
          {rows.some((r) => r.poke) && (
            <button className="link" style={{ color: 'var(--red-text)', marginLeft: 'auto' }} onClick={() => setConfirm(true)}>
              Tümünü Sil
            </button>
          )}
        </div>
      )}
      {!loading && !error && !rows.length && (
        <div className="sub" style={{ textAlign: 'center', padding: '16px 0' }}>
          Yeni bir şey yok. Dürtmeler ve sıranın sende olduğu oyunlar burada görünür.
        </div>
      )}
      <Link to="/bildirimler" className="link" style={{ alignSelf: 'center', minHeight: 44, display: 'flex', alignItems: 'center', fontSize: 'var(--fs-16)' }}>
        Bildirim Ayarları
      </Link>
    </Sheet>
  );
}
