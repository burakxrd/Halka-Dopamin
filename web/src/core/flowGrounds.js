// Cam temanin hareketli zeminleri (Profil > Arka plan animasyonu). Cizen: core/flowGlow.js
// code: vec3 ground(vec2 x) yazan GLSL. x zemindeki nokta (px, sol ust kose 0,0); renkler c0..c3 ve bg, zaman t, koyu tema dark.
// Yeni zemin: buraya ekle; yazinin okunurlugunu flowGlow.js readable() saglar. Mercekler zemini kutu basina bir kez daha
// (kenarda uc kez) cizer: dongu ve noise sayisini az tut.

// Kivrim disindaki zeminlerin ortak parcalari. u: x 0..1 soldan saga, y 0..1.89 asagidan yukari
const SHARED = `vec3 pal(float s) {
  s = fract(s) * 4.;
  float f = smoothstep(0., 1., fract(s));
  return s < 1. ? mix(c0, c1, f) : s < 2. ? mix(c1, c2, f) : s < 3. ? mix(c2, c3, f) : mix(c3, c0, f);
}
vec2 place(vec2 x) { return vec2(x.x / size.x, (1. - x.y / size.y) * 1.89); }
vec3 base(vec2 u) { return dark > .5 ? bg : mix(mix(bg, c2, .55), mix(bg, c0, .5), clamp(u.y * .55, 0., 1.)); }
`;

export const DEFAULT_GROUND = 'fold';

export const GROUNDS = [
  {
    // Ust uste dort kivrim, her birinin ust kenari isikli
    id: 'fold',
    name: 'Kıvrım',
    code: `vec3 ground(vec2 x) {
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
}`,
  },
  {
    // Lav lambasi gibi: damlalar yavasca yukselir, birlesir, ayrilir
    id: 'drops',
    name: 'Damla',
    code: `${SHARED}vec3 ground(vec2 x) {
  vec2 u = place(x); vec3 c = base(u), mixd = vec3(0); float f = 0.;
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    vec2 p = vec2(.5 + .42 * sin(k * 2.4 + t * .07), .945 + 1.0 * sin(t * (.09 + .012 * k) + k * 1.9));
    float r = .2 + .05 * sin(k * 3.7), g = r * r / (dot(u - p, u - p) + .002);
    f += g; mixd += pal(k * .27) * g;
  }
  mixd /= f;
  float d = f - 1.;
  if (d > 0.) {
    vec3 l = mix(mixd, bg, dark > .5 ? .62 * smoothstep(0., 1.6, d) : .3 * smoothstep(0., 1.6, d));
    l += .32 * exp(-d * 26.) + .06 * exp(-d * 5.);
    c = mix(c, l, smoothstep(0., .03, d));
  } else c = mix(c, mixd, (dark > .5 ? .2 : .28) * exp(d * 4.));
  return c;
}`,
  },
  {
    // Dalgalanan isik perdeleri: alt kenar parlak, yukari dogru soner
    id: 'aurora',
    name: 'Kutup ışığı',
    code: `${SHARED}vec3 ground(vec2 x) {
  vec2 u = place(x); vec3 c = base(u);
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float y = 1.42 - k * .44 + .13 * sin(u.x * 3.1 + t * .22 + k * 2.1) + .07 * sin(u.x * 6.7 - t * .17 + k) ;
    float d = u.y - y;
    if (d < -.2) continue; // perdenin alti: isik sonmus, hesaplama
    float ray = .55 + .45 * noise(vec2(u.x * 9. + sin(u.y * 1.5 + k) * .8 + t * .12, k * 7. + t * .16));
    float glow = d > 0. ? exp(-d * (dark > .5 ? 3.4 : 2.6)) : exp(d * 34.);
    vec3 col = mix(pal(k * .25 + u.x * .18), pal(k * .25 + .3), clamp(d * 1.6, 0., 1.));
    c = mix(c, col, glow * ray * (dark > .5 ? .92 : .85));
    c += (dark > .5 ? .16 : .2) * exp(-abs(d) * 60.) * ray;
  }
  return c;
}`,
  },
  {
    // Havuz dibine vuran gunes: titresen isik agi
    id: 'water',
    name: 'Su',
    code: `${SHARED}vec3 ground(vec2 x) {
  vec2 u = place(x); vec2 p = u * 5. - 250., q = p; float a = 1., s = t * .32;
  for (int n = 1; n < 6; n++) {
    float v = s * (1. - 3.5 / float(n));
    q = p + vec2(cos(v - q.x) + sin(v + q.y), sin(v - q.y) + cos(v + q.x));
    a += 1. / length(vec2(p.x / (sin(q.x + v) / .005), p.y / (cos(q.y + v) / .005)));
  }
  a = 1.17 - pow(a / 5., 1.4); a = clamp(pow(abs(a), 8.), 0., 1.);
  vec3 col = pal(u.y * .3 + .25 * fbm(u * 1.3 + t * .03));
  vec3 c = dark > .5 ? mix(bg, col, .34) : mix(base(u), col, .62);
  return c + a * (dark > .5 ? mix(col, vec3(1), .25) * .55 : vec3(.42));
}`,
  },
  {
    // Harita egrileri gibi kesilmis, ust uste duran renkli katmanlar
    id: 'paper',
    name: 'Katman',
    code: `${SHARED}vec3 ground(vec2 x) {
  vec2 u = place(x);
  float h = 3.4 + 1.5 * sin(u.x * 2.3 + 1.1 * sin(u.y * 1.9 + t * .09) + t * .05) + 1.5 * sin(u.y * 2.1 - u.x * 1.3 + .8 * sin(u.x * 2.7 - t * .07) + 1.);
  float k = floor(h), f = fract(h);
  vec3 col = pal(k * .19 + .1);
  vec3 c = dark > .5 ? mix(bg, col, .2 + .075 * k) : mix(mix(bg, col, .72), vec3(1), .05 * k);
  c *= 1. - (dark > .5 ? .5 : .16) * smoothstep(.72, 1., f);
  return c + (dark > .5 ? .13 : .2) * (1. - smoothstep(0., .045, f));
}`,
  },
  {
    // Saten kumas: keskin kenar yok, yumusak parlamalar
    id: 'silk',
    name: 'İpek',
    code: `${SHARED}vec3 ground(vec2 x) {
  vec2 u = place(x);
  vec2 v = u + .38 * vec2(sin(u.y * 2.3 + t * .13), sin(u.x * 2.9 - t * .11)) + .22 * noise(u * 1.4 + t * .05);
  float w = v.x * 5.2 + v.y * 3.4 + 1.6 * sin(v.y * 1.9 - v.x * 1.3 + t * .1), s = .5 + .5 * sin(w);
  vec3 col = pal(v.y * .34 + v.x * .22 + t * .008);
  vec3 c = dark > .5 ? mix(bg, col, .1 + .62 * pow(s, 2.2)) : mix(mix(bg, col, .85), vec3(1), .42 * s);
  return c + (dark > .5 ? .2 : .22) * pow(s, 14.);
}`,
  },
];
