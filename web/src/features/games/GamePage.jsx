import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { gameApi } from '../../core/api.js';
import { usePoll } from '../../core/usePoll.js';
import { play } from '../../core/sound.js';
import { Alert, BackLink, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { ChessBoard, PairsBoard, WordBoard } from './boards.jsx';
import { GAMES } from './gameMeta.js';

const BOARDS = { chess: ChessBoard, pairs: PairsBoard, word: WordBoard };
const RESULT = { won: 'Kazandın!', lost: 'Kaybettin', draw: 'Berabere' };
const SOLO_RESULT = { won: 'Buldun!', lost: 'Bulamadın' };

export default function GamePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [game, setGame] = useState(null);
  const [error, setError] = useState('');
  const [gone, setGone] = useState(false); // oyun silinmis ya da erisilemiyor: artik sorulmaz
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [toast, toastView] = useToast();
  const moves = useRef(0); // hamle sirasinda yola cikmis eski yanit tahtayi geri almasin

  const load = useCallback(() => {
    const seen = moves.current;
    gameApi
      .get(id)
      .then((g) => {
        if (seen !== moves.current) return;
        setGame(g);
        setError('');
      })
      .catch((e) => {
        setError(e.message);
        if (e.status >= 400 && e.status < 500 && e.status !== 429) setGone(true);
      });
  }, [id]);
  // Sira arkadasindayken hamlesini bekle: 3 sn'de bir, tek oyun ve karsilikli skor sorgusu
  usePoll(load, !gone && (!game || (game.active && !game.myTurn)) ? 3000 : 0);

  // Sira sana gecince ve oyun bitince ses
  const prevGame = useRef(null);
  useEffect(() => {
    const p = prevGame.current;
    prevGame.current = game;
    if (!game || !p || p.id !== game.id) return;
    if (p.active && !game.active) play(game.result === 'won' ? 'win' : game.result === 'lost' ? 'lose' : 'draw');
    else if (game.active && !p.myTurn && game.myTurn) play('turn');
  }, [game]);

  const act = async (fn) => {
    moves.current++;
    setBusy(true);
    try {
      setGame(await fn());
      play('move');
      return true;
    } catch (e) {
      toast(e.message);
      load();
      return false;
    } finally {
      moves.current++;
      setBusy(false);
    }
  };

  const again = async () => {
    if (busy) return; // cift dokunus iki oyun acmasin
    setBusy(true);
    try {
      const length = game.view.length;
      const next = game.solo ? await gameApi.create(game.type, null, { solo: true, length }) : await gameApi.create(game.type, game.friend.id, { length, circleId: game.circleId });
      navigate(`/oyun/${next.id}`, { replace: true, state: location.state });
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const meta = game && GAMES[game.type];
  // Oyun nereden acildiysa oraya donulur (tek basina oyun Sakinles'ten de acilir)
  const back = location.state?.from ?? (game?.solo ? '/sakinles' : '/arkadaslar');
  const Board = game && BOARDS[game.type];

  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to={back}>{back === '/sakinles' ? 'Sakinleş' : back === '/arkadaslar' ? 'Gruplar' : 'Grup'}</BackLink>
        {game?.active && (
          <button className="nav-btn" onClick={() => setLeaving(true)}>
            Oyunu Bırak
          </button>
        )}
      </div>
      <Alert>{error}</Alert>
      {!game && !error && <Skeleton height={320} />}
      {game && (
        <>
          <div>
            <h1 className="h1">{meta.name}</h1>
            <div className="sub">{game.solo ? meta.soloRule : meta.rule}</div>
          </div>
          {game.score && (
            <div className="vs-score" aria-label={`Skor: sen ${game.score.me}, ${game.friend.name} ${game.score.friend}, ${game.score.draws} beraberlik`}>
              <span>Sen</span>
              <b>
                {game.score.me} – {game.score.friend}
              </b>
              <span>{game.friend.name}</span>
              {game.score.draws > 0 && <small>{game.score.draws} berabere</small>}
            </div>
          )}
          {game.stats && (
            <div className="solo-stats" aria-label="Tek başına istatistiğin">
              <span>
                <b>{game.stats.played}</b>oyun
              </span>
              <span>
                <b>{game.stats.won}</b>buldun
              </span>
              <span>
                <b>{game.stats.streak}</b>seri
              </span>
              <span>
                <b>{game.stats.best}</b>en iyi seri
              </span>
            </div>
          )}
          <div className={`turn ${game.myTurn ? 'mine' : ''}`} role="status">
            {game.solo
              ? game.active
                ? `${game.view.length} harfli kelimeyi bul`
                : `${SOLO_RESULT[game.result]} · ${game.reason}`
              : game.active
                ? game.myTurn
                  ? 'Sıra sende'
                  : `Sıra rakibinde: ${game.friend.name}`
                : `${RESULT[game.result]} · ${game.reason}`}
          </div>
          <Board key={game.id} view={game.view} friend={game.friend?.name} disabled={busy || !game.myTurn} onMove={(m) => act(() => gameApi.move(id, m))} />
          {!game.active && (
            <button className="btn btn-primary" disabled={busy} onClick={again}>
              Yeniden Oyna
            </button>
          )}
        </>
      )}
      {leaving && (
        <Sheet title="Oyunu bırakmak istiyor musun?" action="Vazgeç" onClose={() => setLeaving(false)}>
          <div className="sub">
            {game.solo ? 'Oyunu bırakırsan kelimeyi bulamamış sayılırsın.' : `Oyunu bırakırsan ${game.friend.name} kazanır.`} Sonra devam etmek istiyorsan yalnızca bu
            ekrandan çıkman yeterli; oyun kaydedilir.
          </div>
          <button
            className="btn"
            style={{ background: 'var(--red)', color: '#fff' }}
            onClick={() => {
              setLeaving(false);
              act(() => gameApi.resign(id));
            }}
          >
            Oyunu Bırak
          </button>
        </Sheet>
      )}
      {toastView}
    </Screen>
  );
}
