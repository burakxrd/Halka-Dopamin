import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { circleApi, gameApi } from '../../core/api.js';
import { NEWS_EVENT } from '../../core/events.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { useQuery } from '../../core/useQuery.js';
import { Alert, Sheet, Skeleton } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { sinceText } from '../friends/names.js';
import { GAMES } from '../games/gameMeta.js';

const none = (empty) => () => Promise.resolve(empty);

// Bugun'deki zil: sirasi bende olan oyunlar ve son 7 gunde gelen dürtmeler. Acilinca dürtmeler goruldu sayilir.
export default function NewsSheet({ onClose }) {
  const { prefs } = usePrefs();
  const friends = prefs.modFriends !== false;
  const gamesOn = friends && prefs.modGames !== false;
  const { data: pokeData, error: pokeError } = useQuery(friends ? 'pokes' : 'pokes:off', friends ? circleApi.pokes : none({ pokes: [] }));
  const { data: games, error: gameError } = useQuery(gamesOn ? 'games' : 'games:off', gamesOn ? gameApi.list : none([]));
  useEffect(() => {
    if (!friends) return;
    circleApi
      .seePokes()
      .then(() => window.dispatchEvent(new Event(NEWS_EVENT)))
      .catch(() => {}); // okundu isareti gitmezse nokta kalir, bir sonraki acilista yeniden denenir
  }, [friends]);

  const error = pokeError || gameError;
  const rows = [
    ...(games ?? [])
      .filter((g) => g.active && g.myTurn)
      .map((g) => ({ id: g.id, to: `/oyun/${g.id}`, icon: 'gamecontroller', color: '#5e5ce6', title: 'Sıra sende', text: [GAMES[g.type]?.name, g.friend?.name].filter(Boolean).join(' · ') })),
    ...(pokeData?.pokes ?? []).map((p) => ({ id: p.id, to: `/arkadaslar/grup/${p.circleId}`, icon: 'hand.wave', color: '#ffa057', title: `${p.name} seni ${p.reply ? 'geri ' : ''}dürttü`, text: sinceText(p.at) })),
  ];
  const loading = !error && (!pokeData || !games);

  return (
    <Sheet title="Bildirimler" action="Kapat" onClose={onClose}>
      <Alert>{error}</Alert>
      {loading && <Skeleton height={60} count={2} />}
      {!loading && rows.length > 0 && (
        <div className="list-card" style={{ background: 'var(--field)' }}>
          {rows.map((r) => (
            <Link key={r.id} to={r.to} className="list-row" style={{ gap: 12, minHeight: 60 }}>
              <span className="badge" style={{ background: r.color, flex: 'none' }}>
                <Sf name={r.icon} size={19} stroke={2} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{r.title}</span>
                <span className="small">{r.text}</span>
              </span>
              <Sf name="chevron.right" size={15} stroke={2.4} style={{ color: 'var(--sub2)' }} />
            </Link>
          ))}
        </div>
      )}
      {!loading && !error && !rows.length && (
        <div className="sub" style={{ textAlign: 'center', padding: '16px 0' }}>
          Yeni bir şey yok. Dürtmeler ve sıranın sende olduğu oyunlar burada görünür.
        </div>
      )}
      <Link to="/bildirimler" className="link" style={{ alignSelf: 'center', minHeight: 44, display: 'flex', alignItems: 'center', fontSize: 16 }}>
        Bildirim Ayarları
      </Link>
    </Sheet>
  );
}
