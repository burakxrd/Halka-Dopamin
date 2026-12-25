import { useEffect, useState } from 'react';
import { LogoMark } from './components.jsx';
import { GlowBackground } from './glass.jsx';
import { nextQuote } from './quotes.js';

const MIN_MS = 3500; // sozu okumaya yetecek sure

// Uygulama acilirken bir soz gosterir. Sure dolunca ve oturum hazir olunca kendiliginden gecer;
// dokunulursa (oturum hazirsa) hemen gecer.
export default function QuoteSplash({ ready, onDone }) {
  const [quote] = useState(nextQuote);
  const [timeUp, setTimeUp] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setTimeUp(true), MIN_MS);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (ready && timeUp) onDone();
  }, [ready, timeUp, onDone]);

  return (
    <>
      <GlowBackground flow />
      <button className="quote-splash" onClick={() => ready && onDone()} aria-label="Devam et">
        <LogoMark size={64} />
        <figure>
          <blockquote>“{quote.text}”</blockquote>
          {quote.author && <figcaption>{quote.author}</figcaption>}
        </figure>
        <span className="small">Devam etmek için dokun</span>
      </button>
    </>
  );
}
