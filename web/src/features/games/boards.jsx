import { useEffect, useState } from 'react';
import { Sheet } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// ---- Satranc ----
const PIECES = { k: ['♚', 'şah'], q: ['♛', 'vezir'], r: ['♜', 'kale'], b: ['♝', 'fil'], n: ['♞', 'at'], p: ['♟', 'piyon'] };
const Piece = ({ code }) => <span className={code[0]}>{PIECES[code[1]][0] + '︎'}</span>;

export function ChessBoard({ view, disabled, onMove }) {
  const [selected, setSelected] = useState(null);
  const [promotion, setPromotion] = useState(null); // son siraya ulasan piyon icin tas secimi
  const order = view.color === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  const tap = (square, piece) => {
    const moves = view.legal.filter((m) => m.from === selected && m.to === square);
    if (moves.length) {
      setSelected(null);
      if (moves[0].promotion) setPromotion({ from: selected, to: square });
      else onMove({ from: selected, to: square });
    } else {
      setSelected(piece?.[0] === view.color && square !== selected ? square : null);
    }
  };

  return (
    <>
      <div className="chess">
        {order.flatMap((r) =>
          order.map((c) => {
            const piece = view.board[r][c];
            const square = 'abcdefgh'[c] + (8 - r);
            const target = selected && view.legal.some((m) => m.from === selected && m.to === square);
            const cls = [
              (r + c) % 2 && 'dark',
              (view.last?.from === square || view.last?.to === square) && 'last',
              view.check && piece === view.check + 'k' && 'check',
              selected === square && 'selected',
            ];
            const name = piece ? `${piece[0] === 'w' ? 'beyaz' : 'siyah'} ${PIECES[piece[1]][1]}` : 'boş';
            return (
              <button
                key={square}
                className={cls.filter(Boolean).join(' ')}
                disabled={disabled}
                aria-label={`${square} ${name}${target ? ', buraya oynayabilirsin' : ''}`}
                onClick={() => tap(square, piece)}
              >
                {piece && <Piece code={piece} />}
                {target && <i className="target" />}
              </button>
            );
          }),
        )}
      </div>
      {promotion && (
        <Sheet title="Piyonun hangi taşa dönüşsün?" action="Vazgeç" onClose={() => setPromotion(null)}>
          <div className="chips">
            {['q', 'r', 'b', 'n'].map((p) => (
              <button
                key={p}
                className="chip"
                onClick={() => {
                  setPromotion(null);
                  onMove({ ...promotion, promotion: p });
                }}
              >
                {PIECES[p][0] + '︎'} {PIECES[p][1]}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

// ---- Kart eslestirme ----
export function PairsBoard({ view, friend, disabled, onMove }) {
  const loose = view.cards.map((c, i) => (c.picture && !c.owner ? i : null)).filter((i) => i !== null);
  const missed = loose.length === 2 ? loose.join() : ''; // eslesmeyen iki kart 3 saniye gorunup kapanir
  const [hidden, setHidden] = useState('');
  useEffect(() => {
    setHidden('');
    if (!missed) return;
    const id = setTimeout(() => setHidden(missed), 3000);
    return () => clearTimeout(id);
  }, [missed]);

  return (
    <>
      <div className="stat3" style={{ gridTemplateColumns: '1fr 1fr' }}>
        {[['Sen', view.scores[0]], [friend, view.scores[1]]].map(([name, score], i) => (
          <div key={i} className="mini-stat">
            <b>{score}</b>
            <span>{name}</span>
          </div>
        ))}
      </div>
      <div className="pairs">
        {view.cards.map((c, i) => {
          const picture = missed && hidden === missed && loose.includes(i) ? null : c.picture;
          return (
            <button
              key={i}
              className={c.owner === 'me' ? 'me' : c.owner ? 'friend-card' : picture ? 'open' : undefined}
              disabled={disabled || Boolean(c.owner)}
              aria-label={`${i + 1}. kart${picture ? ` açık: ${picture}` : ' kapalı'}`}
              onClick={() => onMove({ card: i })}
            >
              {picture ? <Sf name={picture} size={34} /> : '?'}
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---- Gizli kelime ----
const MARKS = { here: 'doğru yerde', other: 'kelimede var, yeri farklı', none: 'kelimede yok' };

export function WordBoard({ view, friend, disabled, onMove }) {
  const [guess, setGuess] = useState('');
  const n = view.length ?? 5; // eski oyunlarda uzunluk gelmez: 5 harf
  return (
    <>
      <div className={`word-rows len${n}`}>
        {view.guesses.map((g) => (
          <div key={g.word} className="word-row">
            {friend && <span className="small who">{g.mine ? 'Sen' : friend}</span>}
            {[...g.word].map((l, i) => (
              <span key={i} className={`letter ${g.marks[i]}`} role="img" aria-label={`${l}: ${MARKS[g.marks[i]]}`}>
                {l}
              </span>
            ))}
          </div>
        ))}
      </div>
      {view.answer ? (
        <div className="card" style={{ textAlign: 'center' }}>
          Gizli kelime: <b>{view.answer}</b>
        </div>
      ) : (
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onMove({ guess })) setGuess('');
          }}
        >
          <input
            className="input-plain"
            aria-label="Tahminin"
            placeholder={`${n} harfli kelime yaz`}
            maxLength={n}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={guess}
            onChange={(e) => setGuess(e.target.value.toLocaleUpperCase('tr-TR'))}
          />
          <button className="btn btn-primary" disabled={disabled || guess.length !== n}>
            Tahmin Et
          </button>
          <div className="small" style={{ textAlign: 'center' }}>
            {friend ? 'Toplam ' : ''}
            {view.left} tahmin hakkı kaldı.
          </div>
        </form>
      )}
      <div className="card word-legend">
        {Object.entries(MARKS).map(([k, text]) => (
          <span key={k}>
            <i className={`letter ${k}`} style={{ fontStyle: 'normal' }}>
              A
            </i>
            Harf {text}
          </span>
        ))}
      </div>
    </>
  );
}
