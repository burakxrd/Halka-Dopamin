import { Sf } from '../../ui/sf.jsx';
import { KINDS, SERVICES } from './paymentData.js';

// Kendi cizdigimiz sade simgeler (resmi logo degil): markanin renginde rozet, ustunde beyaz sekil.
const S = { fill: 'none', stroke: '#fff', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const T = { fill: '#fff', fontWeight: 800, textAnchor: 'middle', fontFamily: 'Onest, system-ui, sans-serif' };

const GLYPHS = {
  spotify: () => (
    <>
      <path d="M5 9.2c4.8-1.5 9.6-1 14 1.4" {...S} strokeWidth={2.4} />
      <path d="M6.2 13c3.8-1 7.4-.7 10.8 1.1" {...S} strokeWidth={2.2} />
      <path d="M7.4 16.5c2.7-.7 5.1-.4 7.4.9" {...S} strokeWidth={2} />
    </>
  ),
  netflix: () => (
    <>
      <rect x="6.5" y="4" width="3.2" height="16" rx=".6" fill="#fff" />
      <rect x="14.3" y="4" width="3.2" height="16" rx=".6" fill="#fff" />
      <path d="M6.5 4h3.2l7.8 16h-3.2z" fill="#fff" opacity=".85" />
    </>
  ),
  youtube: (c) => (
    <>
      <rect x="3" y="6" width="18" height="12" rx="4" fill="#fff" />
      <path d="M10.2 9.3v5.4l4.8-2.7z" fill={c} />
    </>
  ),
  disney: () => (
    <text x="12" y="15.5" fontSize="10.5" {...T}>
      D+
    </text>
  ),
  prime: () => (
    <>
      <text x="12" y="13" fontSize="7.2" {...T}>
        prime
      </text>
      <path d="M6.5 16c3.4 2.2 7.6 2.2 11 0" {...S} strokeWidth={1.8} />
      <path d="M15.8 14.8l1.9 1-.9 2" {...S} strokeWidth={1.6} />
    </>
  ),
  apple: () => (
    <>
      <path d="M9.5 17V7l8-1.8v10.3" {...S} />
      <circle cx="7.4" cy="17.2" r="2.4" fill="#fff" />
      <circle cx="15.4" cy="15.4" r="2.4" fill="#fff" />
    </>
  ),
  icloud: () => <path d="M7.3 18.5h9.4a4 4 0 0 0 .5-7.97A5.6 5.6 0 0 0 6.6 9.4a4.6 4.6 0 0 0 .7 9.1z" fill="#fff" />,
  google: () => (
    <>
      <circle cx="12" cy="12" r="8" {...S} />
      <text x="12" y="15.8" fontSize="10.5" {...T}>
        1
      </text>
    </>
  ),
  chatgpt: () => (
    <>
      <path d="M12 3.6l7.3 4.2v8.4L12 20.4l-7.3-4.2V7.8z" {...S} />
      <path d="M12 8.2l3.3 1.9v3.8L12 15.8l-3.3-1.9v-3.8z" {...S} strokeWidth={1.7} />
    </>
  ),
};


// Metin simgesi: kisa ad ya da harf
const tx = (text, size, ink = '#fff') => () => (
  <text x="12" y="12" dy=".35em" fontSize={size} {...T} fill={ink}>
    {text}
  </text>
);
const star = (d) => () => <path d={d} fill="#fff" />;
const SPARK = 'M12 3c.6 5 3.9 8.4 9 9-5.1.6-8.4 3.9-9 9-.6-5.1-3.9-8.4-9-9 5.1-.6 8.4-3.9 9-9z';

Object.assign(GLYPHS, {
  claude: () => (
    <g {...S} strokeWidth={2.4}>
      <path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6L6 18" />
    </g>
  ),
  gemini: star(SPARK),
  copilot: tx('AI', 10),
  perplexity: tx('p', 14),
  youtubemusic: () => (
    <>
      <circle cx="12" cy="12" r="8" {...S} />
      <path d="M10.3 8.9v6.2l5-3.1z" fill="#fff" />
    </>
  ),
  deezer: () => (
    <g fill="#fff">
      <rect x="4" y="15" width="3" height="3" />
      <rect x="8" y="15" width="3" height="3" />
      <rect x="12" y="15" width="3" height="3" />
      <rect x="16" y="15" width="3" height="3" />
      <rect x="16" y="11" width="3" height="3" />
      <rect x="16" y="7" width="3" height="3" />
    </g>
  ),
  amazonmusic: () => <path d="M9.5 17V7l8-1.8v10.3" {...S} stroke="#1a1a1a" />,
  audible: () => <path d="M4 15a8 8 0 0 1 16 0M8.2 15a3.8 3.8 0 0 1 7.6 0" {...S} strokeWidth={2.2} />,
  hbo: tx('max', 8.5),
  exxen: tx('EX', 10, '#1a1a1a'),
  tabii: tx('tabii', 7),
  gain: tx('GAIN', 6.5),
  appletv: tx('tv+', 9),
  twitch: () => (
    <>
      <path d="M5 4h14v10l-4 4h-3l-2.5 2.5V18H5z" {...S} />
      <path d="M11 8v4M15 8v4" {...S} />
    </>
  ),
  discord: () => (
    <>
      <path d="M5 8c2-1.4 4-2 7-2s5 .6 7 2c1 3 1.4 6 1 9-1.5 1-3 1.6-4.5 2l-1-1.500M5 8c-1 3-1.4 6-1 9 1.5 1 3 1.6 4.5 2l1-1.5" {...S} strokeWidth={1.8} />
      <circle cx="9.2" cy="12.5" r="1.2" fill="#fff" />
      <circle cx="14.8" cy="12.5" r="1.2" fill="#fff" />
    </>
  ),
  xbox: () => (
    <>
      <circle cx="12" cy="12" r="8" {...S} />
      <path d="M8.5 8.500l7 7M15.5 8.500l-7 7" {...S} />
    </>
  ),
  playstation: tx('PS+', 9),
  duolingo: () => (
    <>
      <circle cx="12" cy="12" r="7" fill="#fff" />
      <circle cx="9.8" cy="11" r="1.3" fill="#58cc02" />
      <circle cx="14.2" cy="11" r="1.3" fill="#58cc02" />
      <path d="M11 13.500h2l-1 1.200z" fill="#58cc02" />
    </>
  ),
  strava: () => <path d="M8 18l4-9 4 9M13 13l3 6 3-6" {...S} strokeWidth={2.2} />,
  linkedin: tx('in', 12),
  x: () => <path d="M5 5l14 14M19 5L5 19" {...S} strokeWidth={2.4} />,
  snapchat: () => <path d="M12 4c3 0 4.5 2 4.5 4.500v2.500l2 1-1.5 1.5 1 3.5-3 .500-3 1.5-3-1.5-3-.500 1-3.500L5.5 12l2-1V8.500C7.5 6 9 4 12 4z" fill="#fff" stroke="#1a1a1a" strokeWidth={1.6} strokeLinejoin="round" />,
  microsoft365: () => (
    <g fill="#fff">
      <rect x="5" y="5" width="6.5" height="6.5" />
      <rect x="12.5" y="5" width="6.5" height="6.5" />
      <rect x="5" y="12.5" width="6.5" height="6.5" />
      <rect x="12.5" y="12.5" width="6.5" height="6.5" />
    </g>
  ),
  dropbox: () => (
    <g fill="#fff">
      <path d="M7 5l5 3.200L7 11.4 2.2 8.200zM17 5l4.8 3.2-4.8 3.2-5-3.200zM7 12.200l5 3.2-5 3.2-4.8-3.200zM17 12.200l4.8 3.2-4.8 3.2-5-3.200z" transform="translate(0 .5) scale(.92)" />
    </g>
  ),
  adobe: () => <path d="M3.5 19L10 5h4l6.5 14h-3.500L12 8.5 7 19zM9.5 15h5l1 2.500h-7z" fill="#fff" fillRule="evenodd" />,
  canva: tx('C', 14),
  notion: tx('N', 13),
});

const KIND_ICON = { rent: 'house', bill: 'lightbulb', installment: 'banknote', dues: 'person.2', subscription: 'star', other: 'ellipsis' };

// item: { service, kind, name } ya da yalnizca { service } (secim listesi); size px
export function ServiceIcon({ service, kind, name = '', size = 40 }) {
  const known = service && SERVICES[service];
  const color = known ? SERVICES[service].color : KINDS[kind]?.color ?? '#8e8e93';
  const style = { '--c': color, width: size, height: size, fontWeight: 800 };
  if (known)
    return (
      <span className="ic-box" style={{ ...style, background: color, color: '#fff', borderRadius: size * 0.3 }} aria-hidden="true">
        <svg width={size * 0.65} height={size * 0.65} viewBox="0 0 24 24">
          {(GLYPHS[service] ?? tx(SERVICES[service].name.slice(0, 1), 13))(color)}
        </svg>
      </span>
    );
  return (
    <span className="ic-box" style={style} aria-hidden="true">
      {kind === 'subscription' && name ? name.slice(0, 1).toLocaleUpperCase('tr') : <Sf name={KIND_ICON[kind] ?? 'ellipsis'} size={size * 0.5} />}
    </span>
  );
}
