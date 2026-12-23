// Cam temada akan arka plan: paletin dort rengi sivi gibi karisir. Tek WebGL tuvali var; ekran degisince
// yeni ekranin zeminine tasinir, boylece akis kaldigi yerden surer. Cizilemiyorsa alttaki sabit isiklar gorunur.
const KEY = 'halka.flow'; // cihaza ozel: pil ve ekran karti telefona gore degisir, hesaba yazilmaz
const FPS = 30; // yavas akista 60 ile fark gorunmez, pil yarisi
const LONG_SIDE = 320; // tuval kucuk cizilir, CSS buyutur: desen zaten yumusak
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
uniform vec2 size; uniform float t, alpha; uniform vec3 bg, c0, c1, c2, c3;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .68 + noise(p * 2.03 + 7.) * .32; }
void main() {
  vec2 p = gl_FragCoord.xy / min(size.x, size.y) * 1.35 + vec2(t * .10, -t * .22);
  vec2 w = vec2(fbm(p + vec2(0., t * .30)), fbm(p + vec2(5.2, 1.3 - t * .26)));
  vec2 z = vec2(fbm(p + 2.4 * w + vec2(1.7, 9.2) + t * .18), fbm(p + 2.4 * w + vec2(8.3, 2.8) - t * .15));
  vec3 c = mix(c0, c1, smoothstep(.25, .7, w.x));
  c = mix(c, c2, smoothstep(.35, .75, z.x));
  c = mix(c, c3, smoothstep(.4, .8, z.y));
  gl_FragColor = vec4(mix(bg, c, smoothstep(.22, .62, fbm(p + 2.2 * z)) * alpha), 1.);
}`;

const hosts = []; // ekrandaki zeminler; sonuncusu tuvali tasir
let canvas = null;
let gl = null;
let uniforms = null;
let failed = false;
let frame = 0;
let last = 0;
let time = 3;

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
  uniforms = Object.fromEntries(['size', 't', 'alpha', 'bg', 'c0', 'c1', 'c2', 'c3'].map((n) => [n, gl.getUniformLocation(program, n)]));
  return true;
}

function init() {
  canvas = document.createElement('canvas');
  gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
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
  gl.uniform3fv(uniforms.bg, rgb(css.getPropertyValue('--bg')));
  [1, 2, 3, 4].forEach((n) => gl.uniform3fv(uniforms[`c${n - 1}`], rgb(css.getPropertyValue(`--glow-${n}`))));
  gl.uniform1f(uniforms.alpha, Number(css.getPropertyValue('--flow-alpha')));
  const k = LONG_SIDE / Math.max(window.innerWidth, window.innerHeight, 1);
  canvas.width = Math.max(1, Math.round(window.innerWidth * k));
  canvas.height = Math.max(1, Math.round(window.innerHeight * k));
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(uniforms.size, canvas.width, canvas.height);
}

function draw() {
  gl.uniform1f(uniforms.t, time);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function tick(now) {
  frame = requestAnimationFrame(tick);
  const passed = now - last;
  if (passed < 1000 / FPS - 2) return;
  last = now;
  time += Math.min(passed, 50) / 1000; // sekme geri gelince ziplamasin
  draw();
}

// Tema, palet, cam, tercih ya da ekran degisince: dogru zemine tasi, renkleri yenile, akisi baslat ya da durdur
function update() {
  cancelAnimationFrame(frame);
  const host = hosts.at(-1);
  const wanted = Boolean(host) && root.dataset.glass === 'on' && getFlow() && !reduced.matches && !opaque.matches;
  if (wanted && !canvas) init();
  const on = wanted && !failed;
  hosts.forEach((h) => h.classList.toggle('flowing', on && h === host));
  if (!on) {
    canvas?.remove();
    return;
  }
  if (canvas.parentNode !== host) host.append(canvas);
  paintSetup();
  draw();
  if (!document.hidden && !STILL_PATHS.some((p) => window.location.pathname.startsWith(p))) frame = requestAnimationFrame(tick);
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
reduced.addEventListener('change', update);
opaque.addEventListener('change', update);
