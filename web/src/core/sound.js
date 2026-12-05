// Uygulama sesleri. Ses dosyasi yok: kisa, yumusak tonlar Web Audio ile aninda uretilir.
// Tarayicilar sesi ancak ilk dokunustan sonra acar; ilk dokunusta ses motoru hazirlanir.
// iPhone'da sessiz mod acikken ses cikmaz ve calan muzik kesilmez ("ambient").

let ctx = null;
let enabled = true;

try {
  if (navigator.audioSession) navigator.audioSession.type = 'ambient';
} catch {
  // desteklenmiyorsa onemli degil
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// Ilk dokunusta sesi ac (iPhone bunu sart kosar)
if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = audio();
    if (!c) return;
    const b = c.createBuffer(1, 1, 22050);
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(0);
    window.removeEventListener('pointerdown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
}

export function setSoundEnabled(v) {
  enabled = v;
}

// Tek nota: yumusak baslar, kendiliginden soner (zil / ksilofon hissi)
function note(c, { f, at = 0, dur = 0.25, vol = 0.18, type = 'sine', to }) {
  const t = c.currentTime + 0.01 + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// Hafif bir parlaklik icin her notaya bir oktav ustten cok kisik bir es eklenir
const bell = (c, f, at, dur = 0.5, vol = 0.16) => {
  note(c, { f, at, dur, vol });
  note(c, { f: f * 2, at, dur: dur * 0.6, vol: vol * 0.25 });
};

const SOUNDS = {
  // Sayac bir adim artti
  tap: (c) => note(c, { f: 880, dur: 0.09, vol: 0.12, type: 'triangle' }),
  // Aliskanlik tamamlandi: yukari cikan iki nota
  done: (c) => {
    bell(c, 659.25, 0, 0.3, 0.14);
    bell(c, 987.77, 0.08, 0.45, 0.14);
  },
  // Geri alindi: asagi inen tek ton
  undo: (c) => note(c, { f: 520, to: 330, dur: 0.16, vol: 0.1, type: 'triangle' }),
  // Gunun halkasi doldu: kucuk bir arpej
  ringFull: (c) => [1046.5, 1318.5, 1568, 2093].forEach((f, i) => bell(c, f, i * 0.07, 0.7, 0.12)),
  // Seri kutlamasi (7/30/100 gun)
  milestone: (c) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(c, f, i * 0.11, 0.8, 0.12));
    [1318.5, 1568].forEach((f) => bell(c, f, 0.5, 1.2, 0.08));
  },
  // Odak suresi / nefes egzersizi bitti: tek, uzun zil
  bell: (c) => {
    bell(c, 784, 0, 1.6, 0.16);
    note(c, { f: 1176, dur: 1.1, vol: 0.04 });
  },
  // Nefes al / ver isareti: cok kisik
  breathIn: (c) => note(c, { f: 392, to: 523, dur: 0.6, vol: 0.05 }),
  breathOut: (c) => note(c, { f: 523, to: 392, dur: 0.6, vol: 0.05 }),
  // Durt / destek ol
  pop: (c) => note(c, { f: 600, to: 1200, dur: 0.12, vol: 0.13 }),
  // Oyunda hamle
  move: (c) => note(c, { f: 300, to: 180, dur: 0.08, vol: 0.16, type: 'triangle' }),
  // Sira sana geldi
  turn: (c) => {
    bell(c, 880, 0, 0.25, 0.1);
    bell(c, 1174.7, 0.1, 0.35, 0.1);
  },
  win: (c) => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(c, f, i * 0.1, i === 3 ? 0.9 : 0.3, 0.13)),
  lose: (c) => [392, 349.23, 293.66].forEach((f, i) => note(c, { f, at: i * 0.16, dur: 0.4, vol: 0.1, type: 'triangle' })),
  draw: (c) => {
    bell(c, 659.25, 0, 0.4, 0.11);
    bell(c, 659.25, 0.16, 0.5, 0.11);
  },
};

export function play(name) {
  if (!enabled) return;
  try {
    const c = audio();
    if (c && SOUNDS[name]) SOUNDS[name](c);
  } catch {
    // ses calmazsa uygulama etkilenmesin
  }
}
