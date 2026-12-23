// Cam temada kivrimli zemin ve sivi cam. Paletin renkleri yavasca kivrilir; kutular bu zemini kenarlarinda
// mercek gibi buker. backdrop-filter ile bukme iPhone'da yok, bu yuzden kutular da ayni WebGL tuvaline cizilir:
// kutunun yeri her karede olculur, cizgisi ve golgesi CSS'te kalir (theme.css [data-lens]).
// Tek tuval var; ekran degisince yeni ekranin zeminine tasinir, akis kaldigi yerden surer.
// Cizilemiyorsa eski sabit isiklar ve bulanik cam gorunur.
const KEY = 'halka.flow'; // cihaza ozel: pil ve ekran karti telefona gore degisir, hesaba yazilmaz
const FPS = 30; // yavas akista 60 ile fark gorunmez, pil yarisi
const MAX_PIXELS = 900_000; // kenarlar net kalsin ama buyuk ekranda ekran karti yorulmasin
const SPEED = 0.96;
const LENS = '.glass, .card, .list-card, .banner, .mini-stat, .type-tile, .choice, .row-card, .tip, .stat, .game-tiles button';
const OVERLAY = '.sheet, .sheet-layer, .reminder-layer, .menu, .glass-tabbar, .ring-float'; // yazinin ustune gelen katmanlar bulanik cam kalir
const STILL_PATHS = ['/odak-seansi', '/odak-testi']; // dikkat isteyen ekranlarda akis donar

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const opaque = window.matchMedia('(prefers-reduced-transparency: reduce)'); // cam ve isiklar CSS'te kapali: bosuna cizme
export const isMotionReduced = () => reduced.matches;

// Secim yoksa acik; Android'de kapali (kutular orada duz renk, akis yalnizca aralarda gorunur)
export const getFlow = () => {
  const saved = localStorage.getItem(KEY);
  return saved ? saved === '1' : !/Android/i.test(navigator.userAgent);
};
export function setFlow(on) {
  localStorage.setItem(KEY, on ? '1' : '0');
  update();
}

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FRAGMENT = `precision highp float;
uniform vec2 size; uniform float scale, t, dark, lens, radius; uniform vec4 box; uniform vec3 bg, c0, c1, c2, c3;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .68 + noise(p * 2.03 + 7.) * .32; }
float light(vec3 c) { return dot(pow(max(c, 0.), vec3(2.2)), vec3(.2126, .7152, .0722)); }
// Yazi her palette okunsun: koyuda cok parlak renk koyulasir, aydinlikta cok koyu renk acilir
vec3 readable(vec3 c) {
  float l = light(c);
  if (dark > .5) return c * pow(min(1., .13 / max(l, .001)), 1. / 2.2);
  return mix(c, vec3(1), clamp((.46 - l) / max(1. - l, .001), 0., 1.));
}
// Zemin: ust uste dort kivrim, her birinin ust kenari isikli
vec3 ground(vec2 x) {
  vec2 u = vec2(x.x / size.x, (1. - x.y / size.y) * 1.89);
  vec3 c = dark > .5 ? bg : mix(mix(bg, c2, .55), mix(bg, c0, .5), clamp(u.y * .55, 0., 1.));
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float slope = k == 1. || k == 3. ? -.75 : .8;
    float d = 1.75 - k * .52 + (u.x - .5) * slope + .2 * sin(u.x * 2.6 + t * .35 + k * 1.9) + .13 * sin(t * .27 + k * 2.4) - u.y;
    if (d <= 0.) continue;
    vec3 a = k < .5 ? c1 : k < 1.5 ? c2 : k < 2.5 ? c3 : c0;
    vec3 b = k < .5 ? c0 : k < 1.5 ? c3 : k < 2.5 ? c1 : c2;
    vec3 l = mix(a, b, .5 + .5 * sin(d * 5.5 + fbm(u * vec2(1.4, 2.2) + k * 3. + t * .12) * 4.2 - k));
    l = mix(l, bg, (1. - smoothstep(0., .75, d)) * .12 + (dark > .5 ? .88 * smoothstep(.02, .5, d) : .22 * smoothstep(.3, 1.3, d)));
    l += .38 * exp(-d * 170.) + .07 * exp(-d * 14.);
    c = mix(c, l, smoothstep(0., .005, d) * .96);
  }
  return c;
}
float edge(vec2 p) { vec2 d = abs(p - box.xy - box.zw * .5) - box.zw * .5 + radius; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - radius; }
void main() {
  vec2 x = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  if (lens < .5) { gl_FragColor = vec4(readable(ground(x)), 1.); return; }
  float d = edge(x);
  if (d > .5) discard;
  vec2 e = vec2(.7, 0);
  vec2 n = normalize(vec2(edge(x + e.xy) - edge(x - e.xy), edge(x + e.yx) - edge(x - e.yx)) + 1e-5);
  float k = clamp(1. + d / min(26., min(box.z, box.w) * .42), 0., 1.);
  float bend = (1. - sqrt(max(0., 1. - k * k))) * 158.;
  vec2 y = mix(x, box.xy + box.zw * .5, .08);
  vec3 c = ground(y - n * bend);
  if (k > .02) c = vec3(ground(y - n * bend * .78).r, c.g, ground(y - n * bend * 1.24).b); // kenarda renkler ayrisir
  float rim = abs(dot(n, vec2(-.6, -.8)));
  if (dark > .5) c = mix(c, vec3(.05, .06, .11), .12) + .035 + k * k * .1 * rim;
  else {
    c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.45);
    c = mix(c, vec3(1), .11 + .1 * (1. - k)) * (1. - .2 * k * k);
  }
  gl_FragColor = vec4(readable(c), clamp(.5 - d, 0., 1.));
}`;

const hosts = []; // ekrandaki zeminler; sonuncusu tuvali tasir
let canvas = null;
let gl = null;
let uniforms = null;
let failed = false;
let frame = 0;
let last = 0;
let time = 6;
let still = false; // zemin donuk; kutular yine de yerlerini izler
let scale = 1;
let lenses = []; // [{ el, radius }] ekrandaki mercek kutular
let stale = true; // sayfaya kutu eklendi ya da cikti: listeyi yenile
let drawn = ''; // son cizilen yerler; donukken degismediyse yeniden cizme

function build() {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  uniforms = Object.fromEntries(['size', 'scale', 't', 'dark', 'lens', 'radius', 'box', 'bg', 'c0', 'c1', 'c2', 'c3'].map((n) => [n, gl.getUniformLocation(program, n)]));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  return true;
}

function init() {
  canvas = document.createElement('canvas');
  gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  failed = !gl || !build();
  // Telefon bellegi geri alirsa sabit isiklara don, baglam gelince yeniden kur
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    failed = true;
    update();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    failed = !build();
    update();
  });
}

// CSS rengi (hex ya da hsl) -> 0..1 rgb. Tarayici fillStyle'i #rrggbb'ye cevirir
const probe = document.createElement('canvas').getContext('2d');
const rgb = (color) => {
  probe.fillStyle = color.trim();
  return [1, 3, 5].map((i) => parseInt(probe.fillStyle.slice(i, i + 2), 16) / 255);
};

function paintSetup() {
  const css = getComputedStyle(root);
  const dark = root.dataset.theme === 'dark';
  gl.uniform1f(uniforms.dark, dark ? 1 : 0);
  gl.uniform3fv(uniforms.bg, rgb(css.getPropertyValue('--bg')));
  [1, 2, 3, 4].forEach((n) => {
    const c = rgb(css.getPropertyValue(`--glow-${n}`));
    // Aydinlikta pastel renkler beyaz camin arkasinda kaybolur: koyu paletten biraz katilir
    const deep = dark ? c : rgb(css.getPropertyValue(`--glow-deep-${n}`));
    gl.uniform3fv(uniforms[`c${n - 1}`], c.map((v, i) => v * 0.62 + deep[i] * 0.38));
  });
  const { clientWidth: w, clientHeight: h } = canvas;
  scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / Math.max(w * h, 1)));
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(uniforms.size, w, h);
  gl.uniform1f(uniforms.scale, scale);
  stale = true;
  drawn = '';
}

const boxesChanged = new MutationObserver(() => (stale = true));
const clearLenses = () => {
  document.querySelectorAll('[data-lens]').forEach((el) => delete el.dataset.lens);
  lenses = [];
};

// Kendi basina kayan ya da sabit duran bir kutunun icindekiler tuvalle birlikte gitmez: onlar bulanik cam kalir
const movesAlone = (el) => {
  for (let p = el; p && p !== document.body; p = p.parentElement) {
    const { position, overflowX, overflowY } = getComputedStyle(p);
    if (position === 'fixed' || position === 'sticky') return true;
    if (p !== el && /auto|scroll/.test(overflowX + overflowY)) return true;
  }
  return false;
};

// Yalnizca siradan cam zeminli, baska camin icinde olmayan kutular mercek olur; ozel renkli kutular kendi renginde kalir
function findLenses() {
  stale = false;
  clearLenses();
  const sample = document.createElement('div');
  sample.className = 'glass';
  sample.style.display = 'none';
  canvas.parentNode.append(sample);
  const fill = (el) => {
    const c = getComputedStyle(el);
    return c.backgroundColor + c.backgroundImage;
  };
  const plain = fill(sample);
  sample.remove();
  const found = [...document.querySelectorAll(LENS)].filter((el) => !el.closest(OVERLAY) && !el.parentElement.closest(LENS) && fill(el) === plain && !movesAlone(el));
  lenses = found.map((el) => ({ el, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 }));
  found.forEach((el) => (el.dataset.lens = ''));
  boxesChanged.takeRecords(); // ornek kutunun girip cikmasi listeyi yeniden bayatlatmasin
}

function draw() {
  if (stale) findLenses();
  const o = canvas.getBoundingClientRect();
  const boxes = [];
  for (const { el, radius } of lenses) {
    const b = el.getBoundingClientRect();
    if (b.width && b.height && b.bottom > o.top && b.top < o.bottom) boxes.push([b.left - o.left, b.top - o.top, b.width, b.height, Math.min(radius, b.height / 2, b.width / 2)]);
  }
  const key = still ? boxes.join() : '';
  if (still && drawn === key + time) return;
  drawn = key + time;
  gl.uniform1f(uniforms.t, time);
  gl.uniform1f(uniforms.lens, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.uniform1f(uniforms.lens, 1);
  gl.enable(gl.SCISSOR_TEST);
  for (const [x, y, w, h, radius] of boxes) {
    gl.uniform4f(uniforms.box, x, y, w, h);
    gl.uniform1f(uniforms.radius, radius);
    gl.scissor(Math.floor((x - 1) * scale), Math.floor(canvas.height - (y + h + 1) * scale), Math.ceil((w + 2) * scale), Math.ceil((h + 2) * scale));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.disable(gl.SCISSOR_TEST);
}

let scrolled = false; // kaydirirken her karede ciz: cam kutunun gerisinde kalmasin
function tick(now) {
  frame = requestAnimationFrame(tick);
  const passed = now - last;
  if (!scrolled && passed < 1000 / FPS - 2) return;
  scrolled = false;
  last = now;
  if (!still) time += (Math.min(passed, 50) / 1000) * SPEED; // sekme geri gelince ziplamasin
  draw();
}

// Tema, palet, cam, tercih ya da ekran degisince: dogru zemine tasi, renkleri yenile, akisi baslat ya da durdur
function update() {
  cancelAnimationFrame(frame);
  const host = hosts.at(-1);
  const wanted = Boolean(host) && root.dataset.glass === 'on' && getFlow() && !opaque.matches;
  if (wanted && !canvas) init();
  const on = wanted && !failed;
  hosts.forEach((h) => h.classList.toggle('flowing', on && h === host));
  if (on) root.dataset.lenses = 'on';
  else delete root.dataset.lenses;
  if (!on) {
    clearLenses();
    canvas?.remove();
    return;
  }
  if (canvas.parentNode !== host) host.append(canvas);
  still = reduced.matches || STILL_PATHS.some((p) => window.location.pathname.startsWith(p));
  paintSetup();
  draw();
  if (!document.hidden) frame = requestAnimationFrame(tick);
}

export function attachFlow(host) {
  hosts.push(host);
  update();
  return () => {
    hosts.splice(hosts.indexOf(host), 1);
    update();
  };
}

new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-glass', 'style'] });
document.addEventListener('visibilitychange', update);
window.addEventListener('resize', update);
window.addEventListener('scroll', () => (scrolled = true), { capture: true, passive: true });
// Kutu eklenince, cikinca ya da rengi degisince (class) liste yenilenir
boxesChanged.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
reduced.addEventListener('change', update);
opaque.addEventListener('change', update);
