// Cam temada hareketli zemin ve sivi cam. Paletin renkleri secilen desende (core/flowGrounds.js) yavasca akar; kutular bu zemini kenarlarinda
// mercek gibi buker. backdrop-filter ile bukme iPhone'da yok, bu yuzden kutular da WebGL ile cizilir:
// kutunun yeri her karede olculur, cizgisi ve golgesi CSS'te kalir (theme.css [data-lens]).
// Iki tuval var: zemin ekrana sabit, mercekler sayfayla birlikte kayan ikinci tuvalde (.lens-layer). Telefon
// kaydirmayi JS'ten once kendisi yapar; mercekler sabit tuvalde olsaydi kutularin bir iki kare gerisinde kalirdi.
// Zemin tuvali sayfalarin disinda, body'nin basindaki sabit katmanda durur (base): sayfa degisince sokulmez ve sayfanin
// belirme gecisiyle solmaz, yoksa her geciste ekran titrer. Mercek tuvali yeni sayfaya tasinir, akis kaldigi yerden surer.
// Cizilemiyorsa eski sabit isiklar ve bulanik cam gorunur.
import { DEFAULT_GROUND, GROUNDS } from './flowGrounds.js';

const KEY = 'halka.flow'; // cihaza ozel: pil ve ekran karti telefona gore degisir, hesaba yazilmaz
const STYLE_KEY = 'halka.flowStyle'; // secilen zemin (flowGrounds.js); o da cihaza ozel
const FPS = 30; // yavas akista 60 ile fark gorunmez, pil yarisi
const MAX_PIXELS = 900_000; // kenarlar net kalsin ama buyuk ekranda ekran karti yorulmasin
const SPEED = 0.96;
const EDGE_MS = 10_000; // desen yavas akar, ust kenarin rengi bu surede az degisir
const LENS = '.glass, .card, .list-card, .banner, .mini-stat, .type-tile, .choice, .row-card, .tip, .stat, .game-tiles button';
const OVERLAY = '.sheet, .sheet-layer, .reminder-layer, .menu, .glass-tabbar, .ring-float'; // yazinin ustune gelen katmanlar bulanik cam kalir
const LENS_MARGIN = 160; // mercek tuvali ekranin ustune ve altina bu kadar tasar: hizli kaydirmada yeni gelen kutu bos kalmasin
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

// Secilen arka plan animasyonu
export const getFlowStyle = () => {
  const saved = localStorage.getItem(STYLE_KEY);
  return GROUNDS.some((g) => g.id === saved) ? saved : DEFAULT_GROUND;
};
export function setFlowStyle(id) {
  localStorage.setItem(STYLE_KEY, id);
  if (canvas) {
    ground = build(canvas.getContext('webgl'));
    glass = build(lensCanvas.getContext('webgl'));
    setup = '';
    failed = !ground || !glass;
  }
  update();
}

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const fragment = (ground) => `precision highp float;
uniform vec2 size, origin; uniform float flip, scale, t, dark, lens, radius; uniform vec4 box; uniform vec3 bg, c0, c1, c2, c3;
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
${ground}
float edge(vec2 p) { vec2 d = abs(p - box.xy - box.zw * .5) - box.zw * .5 + radius; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - radius; }
void main() {
  vec2 x = origin + vec2(gl_FragCoord.x, flip - gl_FragCoord.y) / scale; // tuvalin noktasi -> zemin noktasi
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

const hosts = []; // ekrandaki zeminler; sonuncusunun sayfasinda mercekler durur
const base = document.createElement('div'); // zemin tuvalinin sayfalardan bagimsiz yeri; ortu zemininde tuval ortuye gecer
base.className = 'glow-bg';
base.setAttribute('aria-hidden', 'true');
const covers = new Set(); // sayfanin ustunu kapatan zeminler (acilis animasyonu): alttaki ekran sonradan kurulsa da tuval onlarda kalir
let bare = false; // tuval ortu zemininde: alttaki ekranin kutulari gizli, mercek cizilmez
let canvas = null; // zemin: ekrana sabit
let lensCanvas = null; // mercekler: sayfayla kayar
let layer = null; // mercek tuvalinin kabi; zeminin yanina, sayfanin icine girer
let ground = null; // { gl, uniforms }
let glass = null;
let failed = false;
let frame = 0;
let last = 0;
let time = 6;
let still = false; // zemin donuk; kutular yine de yerlerini izler
let scale = 1;
let lenses = []; // [{ el, radius }] ekrandaki mercek kutular
let stale = true; // sayfaya kutu eklendi ya da cikti: listeyi yenile
let setup = ''; // son kurulan boy, tema, palet ve desen; ayniysa tuval ve renkler yeniden kurulmaz
let edgeAt = 0;
let drawn = ''; // son cizilen yerler; donukken degismediyse yeniden cizme
// Zeminin ust kenarinin rengi. iOS 26 durum cubugunun altini ustteki tam genislikte sabit kutunun ya da sayfanin zemin
// renginden alinan duz renkle boyayabilir (tuvali okumaz). Saydam serit (index.html #status-clear) bunu onler; tutmazsa
// sayfa zemini ve acilis ekrani zeminin ust kenar renginde olsun ki boyanan yer kivrimlardan az ayrilsin.
let edge = null;
const edgeStyle = document.createElement('style');
document.head.append(edgeStyle);
export const flowEdgeColor = () => edge;
function setEdge(color) {
  if (color === edge) return;
  edge = color;
  edgeStyle.textContent = color ? `html, html.intro, html .intro-screen { background: ${color}; }` : '';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (color) {
    if (!meta.dataset.base) meta.dataset.base = meta.content; // tema rengi (core/theme.js); akis durunca geri gelir
    meta.content = color;
  } else if (meta.dataset.base) {
    meta.content = meta.dataset.base;
    delete meta.dataset.base;
  }
}
// Cizimden hemen sonra zemin tuvalinin sol ust noktasi okunur (tampon korunmaz, sonraki karede silinir)
function readEdge() {
  edgeAt = performance.now();
  const { gl } = ground;
  const px = new Uint8Array(4);
  gl.readPixels(0, canvas.height - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  setEdge(`rgb(${px[0]}, ${px[1]}, ${px[2]})`);
}

// Derlemeyi baslatir, bitmesini beklemez (ilk derleme desen basina yuzlerce ms surebilir)
function compile(gl, style) {
  const FRAGMENT = fragment(GROUNDS.find((g) => g.id === style).code);
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

// Tuvale zeminin programini kurar; zemin degisince ayni tuvalde oncekinin yerine gecer
function build(gl, style = getFlowStyle(), program = gl && compile(gl, style)) {
  if (!gl) return null;
  const old = [gl.getParameter(gl.CURRENT_PROGRAM), gl.getParameter(gl.ARRAY_BUFFER_BINDING)];
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.deleteProgram(old[0]);
  gl.deleteBuffer(old[1]);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const uniforms = Object.fromEntries(['size', 'origin', 'flip', 'scale', 't', 'dark', 'lens', 'radius', 'box', 'bg', 'c0', 'c1', 'c2', 'c3'].map((n) => [n, gl.getUniformLocation(program, n)]));
  // Mercek tuvali saydam: kenardaki yari saydam noktalar onceden carpilmis renkle yazilir
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  return { gl, uniforms };
}

function init() {
  canvas = document.createElement('canvas');
  lensCanvas = document.createElement('canvas');
  layer = document.createElement('div');
  layer.className = 'lens-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.append(lensCanvas);
  const open = (c, alpha) => build(c.getContext('webgl', { alpha, antialias: false, powerPreference: 'low-power' }));
  ground = open(canvas, false);
  glass = open(lensCanvas, true);
  failed = !ground || !glass;
  // Telefon bellegi geri alirsa sabit isiklara don, baglam gelince yeniden kur
  const lost = new Set();
  for (const c of [canvas, lensCanvas]) {
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      lost.add(c);
      failed = true;
      update();
    });
    c.addEventListener('webglcontextrestored', () => {
      lost.delete(c);
      if (c === canvas) ground = build(c.getContext('webgl'));
      else glass = build(c.getContext('webgl'));
      setup = '';
      failed = lost.size > 0 || !ground || !glass;
      update();
    });
  }
}

// CSS rengi (hex ya da hsl) -> 0..1 rgb. Tarayici fillStyle'i #rrggbb'ye cevirir
const probe = document.createElement('canvas').getContext('2d');
const rgb = (color) => {
  probe.fillStyle = color.trim();
  return [1, 3, 5].map((i) => parseInt(probe.fillStyle.slice(i, i + 2), 16) / 255);
};

// Secili temanin ve paletin renkleri programa yazilir
function setColors({ gl, uniforms }) {
  const css = getComputedStyle(root);
  const dark = root.dataset.theme === 'dark';
  const colors = [1, 2, 3, 4].map((n) => {
    const c = rgb(css.getPropertyValue(`--glow-${n}`));
    // Aydinlikta pastel renkler beyaz camin arkasinda kaybolur: koyu paletten biraz katilir
    const deep = dark ? c : rgb(css.getPropertyValue(`--glow-deep-${n}`));
    return c.map((v, i) => v * 0.62 + deep[i] * 0.38);
  });
  gl.uniform1f(uniforms.dark, dark ? 1 : 0);
  gl.uniform3fv(uniforms.bg, rgb(css.getPropertyValue('--bg')));
  colors.forEach((v, i) => gl.uniform3fv(uniforms[`c${i}`], v));
}

// Bir sey degistiyse true doner
function paintSetup() {
  const { clientWidth: w, clientHeight: h } = canvas;
  stale = true;
  drawn = '';
  const key = [w, h, window.devicePixelRatio, root.dataset.theme, root.style.cssText].join();
  if (key === setup) return false;
  setup = key;
  scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / Math.max(w * h, 1)));
  const width = Math.max(1, Math.round(w * scale));
  if (canvas.width !== width) canvas.width = width; // ayni boyu yazmak da tuvali siler
  const height = Math.max(1, Math.round(h * scale));
  if (canvas.height !== height) canvas.height = height;
  // Mercek tuvali zeminle ayni genislikte, ustten ve alttan LENS_MARGIN kadar uzun
  lensCanvas.style.width = `${w}px`;
  lensCanvas.style.height = `${h + LENS_MARGIN * 2}px`;
  lensCanvas.width = canvas.width;
  lensCanvas.height = Math.max(1, Math.round((h + LENS_MARGIN * 2) * scale));
  for (const [target, c, flip, origin] of [
    [ground, canvas, h * scale, 0],
    [glass, lensCanvas, lensCanvas.height, -LENS_MARGIN],
  ]) {
    const { gl, uniforms } = target;
    setColors(target);
    gl.viewport(0, 0, c.width, c.height);
    gl.uniform2f(uniforms.size, w, h);
    gl.uniform2f(uniforms.origin, 0, origin);
    gl.uniform1f(uniforms.flip, flip);
    gl.uniform1f(uniforms.scale, scale);
  }
  return true;
}

// Secim penceresinin kucuk resimleri: her zemin secili renklerle bir kez cizilir. canvases: { [id]: 2d canvas }
// Ilk derleme desen basina yuzlerce ms surebilir; altisi birden ekrani kilitliyordu. Sirayla ve (destek varsa) arka planda
// derlenir, biten cizilir. Donen islev yarida keser
export function paintFlowThumbs(canvases) {
  const work = document.createElement('canvas');
  const gl = work.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return undefined;
  const async = gl.getExtension('KHR_parallel_shader_compile');
  const queue = Object.entries(canvases);
  let program = null; // derlenmekte olan
  let stopped = false;
  const paint = () => {
    if (program && async && !gl.getProgramParameter(program, async.COMPLETION_STATUS_KHR)) return void requestAnimationFrame(paint);
    if (stopped || !queue.length) return void gl.getExtension('WEBGL_lose_context')?.loseContext(); // telefon ayni anda az sayida tuvale izin verir
    requestAnimationFrame(paint);
    const [id, out] = queue[0];
    if (!program) {
      program = compile(gl, id);
      return;
    }
    const target = build(gl, id, program);
    queue.shift();
    program = null;
    Object.assign(work, { width: out.width, height: out.height });
    if (!target) return;
    const { uniforms } = target;
    const wide = 375; // telefon genisliginde cizilip kucultulur
    setColors(target);
    gl.viewport(0, 0, out.width, out.height);
    gl.uniform2f(uniforms.size, wide, (wide * out.height) / out.width);
    gl.uniform2f(uniforms.origin, 0, 0);
    gl.uniform1f(uniforms.flip, out.height);
    gl.uniform1f(uniforms.scale, out.width / wide);
    gl.uniform1f(uniforms.t, 6);
    gl.uniform1f(uniforms.lens, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    out.getContext('2d').drawImage(work, 0, 0);
  };
  requestAnimationFrame(paint);
  return () => {
    stopped = true;
  };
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
  if (stale && !bare) findLenses();
  // Once butun olculer, sonra yazilanlar: tek yerlesim hesabi yeter
  const o = canvas.getBoundingClientRect();
  const l = layer.getBoundingClientRect();
  const boxes = [];
  for (const { el, radius } of lenses) {
    const b = el.getBoundingClientRect();
    if (b.width && b.height && b.bottom > o.top - LENS_MARGIN && b.top < o.bottom + LENS_MARGIN) boxes.push([b.left - o.left, b.top - o.top, b.width, b.height, Math.min(radius, b.height / 2, b.width / 2)]);
  }
  const key = still ? boxes.join() : '';
  if (still && drawn === key + time) return;
  drawn = key + time;
  ground.gl.uniform1f(ground.uniforms.t, time);
  ground.gl.uniform1f(ground.uniforms.lens, 0);
  ground.gl.drawArrays(ground.gl.TRIANGLES, 0, 3);
  // Mercek tuvali sayfanin icinde: bu karede zeminin LENS_MARGIN ustune oturur, sonra telefon onu kutularla birlikte kaydirir
  const at = `translate(${o.left - l.left}px, ${o.top - LENS_MARGIN - l.top}px)`;
  if (lensCanvas.style.transform !== at) lensCanvas.style.transform = at;
  const { gl, uniforms } = glass;
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1f(uniforms.t, time);
  gl.uniform1f(uniforms.lens, 1);
  gl.enable(gl.SCISSOR_TEST);
  for (const [x, y, w, h, radius] of boxes) {
    gl.uniform4f(uniforms.box, x, y, w, h);
    gl.uniform1f(uniforms.radius, radius);
    gl.scissor(Math.floor((x - 1) * scale), Math.floor(lensCanvas.height - (y + LENS_MARGIN + h + 1) * scale), Math.ceil((w + 2) * scale), Math.ceil((h + 2) * scale));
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
let leaving = false; // zemin kalkti, yenisi ayni anda gelebilir
function update() {
  leaving = false;
  cancelAnimationFrame(frame);
  const host = hosts.findLast((h) => covers.has(h)) ?? hosts.at(-1);
  const wanted = Boolean(host) && root.dataset.glass === 'on' && getFlow() && !opaque.matches;
  if (wanted && !canvas) init();
  const on = wanted && !failed;
  hosts.forEach((h) => h.classList.toggle('flowing', on && h === host));
  bare = on && covers.has(host);
  if (bare) clearLenses();
  if (on && !bare) root.dataset.lenses = 'on';
  else delete root.dataset.lenses;
  if (!on) {
    setEdge(null);
    clearLenses();
    canvas?.remove();
    base.remove();
    layer?.remove();
    return;
  }
  if (!bare && !base.isConnected) document.body.prepend(base); // merceklerden once: ayni katmanda (z -1) altta kalsin
  const place = bare ? host : base;
  if (canvas.parentNode !== place) place.append(canvas);
  if (bare) base.remove();
  // Mercek kabi zeminin kardesi olur ve sayfanin boyunca uzanir; kap konumsuzsa ona gore yerlesemez
  const page = host.parentElement;
  if (layer.parentNode !== page) {
    if (getComputedStyle(page).position === 'static') page.style.position = 'relative';
    page.append(layer);
  }
  still = reduced.matches || STILL_PATHS.some((p) => window.location.pathname.startsWith(p));
  const changed = paintSetup();
  draw();
  // Okumak ekran kartini bekletir: gorunum degismediyse en cok EDGE_MS'de bir
  if (changed || !edge || performance.now() - edgeAt > EDGE_MS) readEdge();
  if (!document.hidden) frame = requestAnimationFrame(tick);
}

// cover: zemin sayfanin ustunu kapatir (acilis animasyonu); kalkana kadar tuval onda kalir, mercek cizilmez
export function attachFlow(host, cover = false) {
  hosts.push(host);
  if (cover) covers.add(host);
  update();
  return () => {
    hosts.splice(hosts.indexOf(host), 1);
    covers.delete(host);
    // Sayfa degisirken yeni zemin hemen ardindan eklenir: arada tuvali sokup takma. Gelmezse boyamadan once kapanir
    leaving = true;
    queueMicrotask(() => leaving && update());
  };
}

new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-glass', 'style'] });
document.addEventListener('visibilitychange', update);
// iPhone'da adres cubugu kayarken art arda gelir; zeminin boyu degismediyse yapacak is yok (kutular zaten her karede olculur)
window.addEventListener('resize', () => {
  if (!canvas?.isConnected || !setup.startsWith(`${canvas.clientWidth},${canvas.clientHeight},${window.devicePixelRatio},`)) update();
  else stale = true;
});
window.addEventListener('scroll', () => (scrolled = true), { capture: true, passive: true });
// Kutu eklenince, cikinca ya da rengi degisince (class) liste yenilenir
boxesChanged.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
reduced.addEventListener('change', update);
opaque.addEventListener('change', update);
