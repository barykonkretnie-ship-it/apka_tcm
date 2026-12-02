import { Renderer, Geometry, Program, Mesh, Transform, RenderTarget, Triangle } from './vendor/ogl/index.js';
import { CONFIG } from './config.js';
import { buildBundle, assignReflexes, toRibbonBuffers } from './fibers.js';

const params = new URLSearchParams(location.search);
const W = CONFIG.width, H = CONFIG.height;

// ---------- Ustawienia z adresu (do porównań i nagrań) ----------
const state = {
  showTitle: params.has('title') ? params.get('title') !== '0' : CONFIG.showTitle,
  paused: params.has('t'),
  time: params.has('t') ? parseFloat(params.get('t')) || 0 : 0,
  reflex: params.has('reflex') ? parseFloat(params.get('reflex')) : CONFIG.reflexIntensity,
  showReference: params.get('ref') === '1',
};

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const P = Object.fromEntries(Object.entries(CONFIG.palette).map(([k, v]) => [k, hex(v)]));

// ---------- Renderer ----------
const canvas = document.getElementById('scene');
const renderer = new Renderer({ canvas, dpr: Math.min(window.devicePixelRatio || 1, 2), alpha: false, antialias: false, premultipliedAlpha: false });
const gl = renderer.gl;
gl.clearColor(0, 0, 0, 1);

const floatOK = renderer.isWebgl2 && !!renderer.getExtension('EXT_color_buffer_float');
const rtOptions = floatOK
  ? { type: gl.HALF_FLOAT, format: gl.RGBA, internalFormat: gl.RGBA16F, depth: false }
  : { depth: false };

// ---------- Wspólne fragmenty shaderów ----------
const COMMON = /* glsl */ `
precision highp float;
uniform vec3 uNavyDeep, uNavy, uCobalt, uBlue, uSky, uTeal, uTurquoise, uIce;
uniform vec2 uHot, uBlueGlow;
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float vnoise(float x){ float i = floor(x), f = fract(x); float u = f*f*(3.0-2.0*f); return mix(hash11(i), hash11(i+1.0), u); }
float g2(vec2 p, vec2 c, float s){ vec2 d = p - c; return exp(-dot(d,d) / (2.0*s*s)); }
`;

const ribbonVertex = /* glsl */ `
precision highp float;
attribute vec2 center;
attribute vec2 normal;
attribute float side;
attribute vec4 track;   // t (długość znorm.), u (0 wejście / .5 zakręt / 1 wyjście), s (px), local
attribute vec4 fiber;   // seed, jasność, grubość px, pas (0 wewn. – 1 zewn.)
attribute vec4 reflex;  // zdarzenie, opóźnienie fazy, wzmocnienie, długość włókna px
uniform float uScale;   // piksele urządzenia na piksel projektu
uniform float uPad;     // dodatkowy margines wstęgi (rozmycie) w px projektu
uniform vec2 uView;
varying vec4 vTrack; varying vec4 vFiber; varying vec4 vReflex;
varying vec2 vPos; varying float vAcross; varying float vHalf; varying float vCov; varying float vGeomHalf;
void main(){
  float px = 1.0 / uScale;
  float w = max(fiber.z, px);           // linia cieńsza niż piksel: rysuj 1 px, przyciemnij
  vCov = fiber.z / w;
  vHalf = 0.5 * w;
  vGeomHalf = vHalf + px + uPad;
  vec2 p = center + normal * side * vGeomHalf;
  vAcross = side * vGeomHalf;
  vPos = p; vTrack = track; vFiber = fiber; vReflex = reflex;
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}`;

// Kolor i oświetlenie wspólne dla planów środkowego i pierwszego.
const LIGHT = /* glsl */ `
uniform float uBend;
vec3 fiberColor(float u, float lane, vec2 pos, out float illum){
  float gH = g2(pos, uHot, 125.0);
  float gHwide = g2(pos, uHot, 380.0);
  float gB = g2(pos, uBlueGlow, 260.0);
  float inner = 1.0 - smoothstep(0.0, 0.5, lane);
  vec3 inflow = mix(uTeal, uCobalt, smoothstep(0.25, 0.95, lane));
  vec3 rise = mix(uBlue, uCobalt, smoothstep(0.45, 1.0, lane) * 0.8 + smoothstep(0.82, 1.0, u) * 0.3);
  vec3 c = mix(inflow, rise, smoothstep(0.44, 0.62, u));
  // Krótki turkus na wewnętrznym łuku, wokół niego przejście w błękit.
  c = mix(c, uSky, gHwide * 0.35 * smoothstep(0.45, 0.6, u));
  c = mix(c, uTurquoise, clamp(gH * 1.25 * (0.25 + 0.75 * inner) + gHwide * 0.35 * inner * (1.0 - smoothstep(0.45, 0.58, u)), 0.0, 1.0));
  illum = 0.11 + 0.05 * smoothstep(0.15, 0.45, u)
        + uBend * (1.05 * gH * (0.15 + 0.85 * inner) + 0.16 * gHwide * (0.3 + 0.7 * inner) + 0.70 * gB);
  illum *= 1.0 - 0.45 * smoothstep(0.86, 1.0, u);   // wyjście przy krawędzi przygaszone
  return c;
}
`;

const midFragment = /* glsl */ `
${COMMON}
${LIGHT}
uniform float uScale, uPhase, uReflex, uFront;
varying vec4 vTrack; varying vec4 vFiber; varying vec4 vReflex;
varying vec2 vPos; varying float vAcross; varying float vHalf; varying float vCov; varying float vGeomHalf;

// Biegnący refleks: okresowa faza, kierunek zawsze od wejścia do wyjścia.
float reflexAt(float t, float total, out float headness){
  headness = 0.0;
  if (vReflex.x < 0.0 || uReflex <= 0.0) return 0.0;
  float offset = vReflex.x < 0.5 ? 0.0 : 0.53;
  float p = fract(uPhase - offset - vReflex.y);
  float x = p / 0.82;                       // 82% pętli w ruchu, reszta w ciemności
  if (x >= 1.0) return 0.0;
  float e = mix(x, x*x*(3.0-2.0*x), 0.3);
  float tHead = mix(0.0, 0.80, e);
  float d = (tHead - t) * total;            // px za głową kreski
  float len = mix(80.0, 240.0, smoothstep(0.12, 0.50, tHead)) * (1.0 - 0.3 * smoothstep(0.56, 0.72, tHead));
  float tail = d >= 0.0 ? pow(clamp(1.0 - d / len, 0.0, 1.0), 1.7) : exp(-d*d / 18.0);
  headness = exp(-d*d / 120.0);
  float env = smoothstep(0.0, 0.06, x) * (1.0 - smoothstep(0.74, 1.0, x));
  return tail * env * vReflex.z;
}

void main(){
  float t = vTrack.x, u = vTrack.y, s = vTrack.z, local = vTrack.w;
  float seed = vFiber.x, bright = vFiber.y, lane = vFiber.w;
  float px = 1.0 / uScale;

  // Głębia ostrości: ostro w zakręcie, miękko przy wejściu i wyjściu.
  float focus = g2(vPos, uHot, 520.0);
  float soft = (1.0 - focus) * (uFront > 0.5 ? 0.4 : 1.8);
  float d = abs(vAcross);
  float cov = 1.0 - smoothstep(vHalf - px * 0.5 - soft, vHalf + px * 0.5 + soft, d);
  cov *= vCov * vHalf / (vHalf + 0.5 * soft);

  float illum;
  vec3 col = fiberColor(u, lane, vPos, illum);
  float gH = g2(vPos, uHot, 125.0);
  float gB = g2(vPos, uBlueGlow, 260.0);

  // Delikatne, okresowe migotanie pojedynczych włókien (całkowita krotność pętli).
  float k = 1.0 + floor(seed * 2.99);
  float shimmer = 1.0 + 0.07 * sin(6.2831853 * (k * uPhase + seed * 7.0));

  // Jasne punkty dokładnie na torze włókna.
  float n = vnoise(s / 11.0 + seed * 311.0) * 0.7 + vnoise(s / 4.3 + seed * 97.0) * 0.3;
  float glint = pow(smoothstep(0.68, 0.96, n), 2.0) * uBend * (2.0 * gH + 2.2 * gB + 0.10);
  // Końcówki włókien, które gasną w kadrze (jak ucięte światłowody w referencji).
  float tip = smoothstep(0.985, 1.0, local) * step(u, 0.97) * (0.6 + 2.2 * gB + 1.5 * gH);
  // Wejście w kadr później: miękkie pojawienie.
  float fadeIn = smoothstep(0.0, 0.06, local) + step(u, 0.001);

  float base = bright * illum * shimmer;
  vec3 c = col * base + mix(col, uIce, 0.45) * (glint + tip) * bright;

  if (uFront > 0.5) {
    // Pierwszy plan: włosowate kreski z drobnymi przerwami w świetle.
    float gap = smoothstep(0.16, 0.24, vnoise(s / 38.0 + seed * 53.0));
    c = (col * (0.05 + 0.9 * illum) + mix(col, uIce, 0.5) * glint) * bright * gap;
  } else {
    float head;
    float r = reflexAt(t, vReflex.w, head) * uReflex;
    // Kolor refleksu: błękitna biel przy wejściu, turkus na wewnętrznym łuku, wygasa w błękicie.
    vec3 rc = mix(uSky, uTurquoise, clamp(gH * 1.6 + g2(vPos, uHot, 380.0) * 0.6, 0.0, 1.0));
    rc = mix(rc, uBlue, smoothstep(0.56, 0.68, u));
    rc = mix(rc, uIce, head * 0.35);
    // Refleks ma własne, ostrzejsze pokrycie: kreska jest czytelna także na cienkim włóknie.
    float hw = max(vHalf, 0.75);
    float covP = 1.0 - smoothstep(hw - px * 0.5 - soft * 0.2, hw + px * 0.5 + soft * 0.2, d);
    float halo = exp(-d * d / (2.0 * 2.6 * 2.6)) * 0.45 + exp(-d * d / (2.0 * 7.0 * 7.0)) * 0.10;
    c = c * clamp(fadeIn, 0.0, 1.0) * cov + rc * r * (3.0 + 3.0 * head) * (covP + halo);
    gl_FragColor = vec4(c, 1.0);
    return;
  }
  gl_FragColor = vec4(c * cov * clamp(fadeIn, 0.0, 1.0), 1.0);
}`;

const backFragment = /* glsl */ `
${COMMON}
uniform float uScale;
varying vec4 vTrack; varying vec4 vFiber; varying vec4 vReflex;
varying vec2 vPos; varying float vAcross; varying float vHalf; varying float vCov; varying float vGeomHalf;
void main(){
  float u = vTrack.y, lane = vFiber.w;
  float d = vAcross / vHalf;
  float prof = exp(-d * d * 2.2);
  float gH = g2(vPos, uHot, 230.0);
  float gB = g2(vPos, uBlueGlow, 360.0);
  vec3 c = mix(uCobalt, uBlue, gB * 0.8 + 0.2);
  c = mix(c, uTeal, (1.0 - smoothstep(0.35, 0.6, u)) * (1.0 - smoothstep(0.1, 0.8, lane)) * 0.7);
  // W najjaśniejszym miejscu tło nie może zalewać szczelin między pasmami.
  float k = (0.07 + 0.16 * gB + 0.05 * smoothstep(0.2, 0.55, u)) * (1.0 - 0.75 * gH);
  k *= 1.0 - 0.6 * smoothstep(0.86, 1.0, u);
  gl_FragColor = vec4(c * prof * k * vFiber.y, 1.0);
}`;

const fullscreenVertex = /* glsl */ `
attribute vec2 position; attribute vec2 uv; varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position, 0.0, 1.0); }`;

const backgroundFragment = /* glsl */ `
${COMMON}
varying vec2 vUv;
void main(){
  vec2 p = vec2(vUv.x * ${W.toFixed(1)}, (1.0 - vUv.y) * ${H.toFixed(1)});
  float diag = clamp(p.x / ${W.toFixed(1)} * 0.85 + p.y / ${H.toFixed(1)} * 0.30, 0.0, 1.2);
  vec3 c = mix(uNavyDeep, uNavy, smoothstep(0.30, 1.15, diag) * 0.85);
  c += uBlue * 0.09 * g2(p, uBlueGlow, 430.0);
  c += uTeal * 0.035 * g2(p, uHot, 360.0);
  // Lewy górny róg: głęboki, spokojny granat.
  c = mix(c, uNavyDeep, 0.7 * (1.0 - smoothstep(0.0, 0.75, diag)));
  gl_FragColor = vec4(c, 1.0);
}`;

const brightFragment = /* glsl */ `
precision highp float;
uniform sampler2D tMap; uniform float uThreshold; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tMap, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(uThreshold, uThreshold + 0.6, l);
  gl_FragColor = vec4(c * k, 1.0);
}`;

const blurFragment = /* glsl */ `
precision highp float;
uniform sampler2D tMap; uniform vec2 uDir; uniform vec2 uRes; varying vec2 vUv;
void main(){
  vec2 o = uDir / uRes;
  vec3 c = texture2D(tMap, vUv).rgb * 0.2270270;
  c += (texture2D(tMap, vUv + o * 1.3846154).rgb + texture2D(tMap, vUv - o * 1.3846154).rgb) * 0.3162162;
  c += (texture2D(tMap, vUv + o * 3.2307692).rgb + texture2D(tMap, vUv - o * 3.2307692).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const compositeFragment = /* glsl */ `
precision highp float;
uniform sampler2D tScene; uniform sampler2D tGlow; uniform float uGlow; uniform float uExposure;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 c = texture2D(tScene, vUv).rgb + texture2D(tGlow, vUv).rgb * uGlow;
  c = 1.0 - exp(-c * uExposure);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;  // stały dithering przeciw pasmowaniu granatu
  gl_FragColor = vec4(c, 1.0);
}`;

// ---------- Geometria ----------
const bundle = buildBundle(CONFIG.seed);
assignReflexes(bundle.mid);

const paletteUniforms = {
  uNavyDeep: { value: P.navyDeep }, uNavy: { value: P.navy }, uCobalt: { value: P.cobalt },
  uBlue: { value: P.blue }, uSky: { value: P.sky }, uTeal: { value: P.teal },
  uTurquoise: { value: P.turquoise }, uIce: { value: P.ice },
  uHot: { value: CONFIG.hotspot }, uBlueGlow: { value: CONFIG.blueGlow },
};
const shared = {
  ...paletteUniforms,
  uScale: { value: 1 }, uView: { value: [W, H] }, uPhase: { value: 0 },
  uReflex: { value: state.reflex }, uBend: { value: CONFIG.bendIntensity },
};

function ribbonMesh(fibers, fragment, extra) {
  const b = toRibbonBuffers(fibers);
  const geometry = new Geometry(gl, {
    center: { size: 2, data: b.center }, normal: { size: 2, data: b.normal },
    side: { size: 1, data: b.side }, track: { size: 4, data: b.track },
    fiber: { size: 4, data: b.fiber }, reflex: { size: 4, data: b.reflex },
    index: { data: b.index },
  });
  const program = new Program(gl, {
    vertex: ribbonVertex, fragment, depthTest: false, depthWrite: false, cullFace: false,
    uniforms: { ...shared, ...extra },
  });
  program.setBlendFunc(gl.ONE, gl.ONE); // światło sumuje się addytywnie
  return new Mesh(gl, { geometry, program, frustumCulled: false });
}

const tri = new Triangle(gl);
const fsMesh = (fragment, uniforms) => new Mesh(gl, {
  geometry: tri, program: new Program(gl, { vertex: fullscreenVertex, fragment, uniforms, depthTest: false, depthWrite: false }),
});

const scene = new Transform();
const background = fsMesh(backgroundFragment, paletteUniforms);
background.setParent(scene);
ribbonMesh(bundle.back, backFragment, { uPad: { value: 0 } }).setParent(scene);
ribbonMesh(bundle.mid, midFragment, { uPad: { value: 16.0 }, uFront: { value: 0 } }).setParent(scene);
ribbonMesh(bundle.front, midFragment, { uPad: { value: 0.5 }, uFront: { value: 1 } }).setParent(scene);

// ---------- Post: bright pass + rozmycie skupione na najjaśniejszych refleksach ----------
let sceneRT, glowA, glowB;
const bright = fsMesh(brightFragment, { tMap: { value: null }, uThreshold: { value: CONFIG.glowThreshold } });
const blur = fsMesh(blurFragment, { tMap: { value: null }, uDir: { value: [1, 0] }, uRes: { value: [1, 1] } });
const composite = fsMesh(compositeFragment, {
  tScene: { value: null }, tGlow: { value: null },
  uGlow: { value: CONFIG.glowStrength }, uExposure: { value: CONFIG.exposure },
});

// ---------- Rozmiar: kadr 16:9 dopasowany do okna ----------
const stage = document.getElementById('stage');
function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const scale = Math.min(vw / W, vh / H);
  const cw = Math.round(W * scale), ch = Math.round(H * scale);
  stage.style.transform = `translate(${(vw - cw) / 2}px, ${(vh - ch) / 2}px) scale(${scale})`;
  renderer.setSize(cw, ch);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  const bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight;
  shared.uScale.value = bw / W;
  sceneRT = new RenderTarget(gl, { width: bw, height: bh, ...rtOptions });
  const gw = Math.max(1, Math.round(bw / 4)), gh = Math.max(1, Math.round(bh / 4));
  glowA = new RenderTarget(gl, { width: gw, height: gh, ...rtOptions });
  glowB = new RenderTarget(gl, { width: gw, height: gh, ...rtOptions });
  blur.program.uniforms.uRes.value = [gw, gh];
}
window.addEventListener('resize', resize);
resize();

// ---------- Pętla ----------
function render(time) {
  shared.uPhase.value = ((time / CONFIG.loopSeconds) % 1 + 1) % 1;
  shared.uReflex.value = state.reflex;
  renderer.render({ scene, target: sceneRT, sort: false, frustumCull: false });

  bright.program.uniforms.tMap.value = sceneRT.texture;
  renderer.render({ scene: bright, target: glowA });
  for (let i = 0; i < 2; i++) {
    blur.program.uniforms.tMap.value = glowA.texture; blur.program.uniforms.uDir.value = [1 + i, 0];
    renderer.render({ scene: blur, target: glowB });
    blur.program.uniforms.tMap.value = glowB.texture; blur.program.uniforms.uDir.value = [0, 1 + i];
    renderer.render({ scene: blur, target: glowA });
  }
  composite.program.uniforms.tScene.value = sceneRT.texture;
  composite.program.uniforms.tGlow.value = glowA.texture;
  renderer.render({ scene: composite });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!state.paused) state.time += dt;
  render(state.time);
  timeLabel.textContent = `${(((state.time % CONFIG.loopSeconds) + CONFIG.loopSeconds) % CONFIG.loopSeconds).toFixed(2)} s / ${CONFIG.loopSeconds} s${state.paused ? ' · pauza' : ''}`;
  requestAnimationFrame(frame);
}

// ---------- Warstwy HTML: tytuł, referencja, sterowanie ----------
const title = document.getElementById('title');
const reference = document.getElementById('reference');
const hud = document.getElementById('hud');
const timeLabel = document.getElementById('time');
function applyLayers() {
  title.hidden = !state.showTitle;
  if (state.showReference && !reference.src) reference.src = reference.dataset.src; // ładowana dopiero na żądanie
  reference.hidden = !state.showReference;
}
applyLayers();
reference.addEventListener('error', () => { reference.dataset.missing = '1'; });

window.addEventListener('keydown', (e) => {
  if (e.key === 't' || e.key === 'T') state.showTitle = !state.showTitle;
  else if (e.key === 'r' || e.key === 'R') {
    if (reference.dataset.missing) console.warn('Brak public/akcelerator/reference.webp — dodaj obraz referencyjny, aby porównać kadr.');
    state.showReference = !state.showReference;
  }
  else if (e.key === 'h' || e.key === 'H') hud.hidden = !hud.hidden;
  else if (e.key === ' ') { state.paused = !state.paused; e.preventDefault(); }
  else if (e.key === 'ArrowRight') state.time += 0.25;
  else if (e.key === 'ArrowLeft') state.time -= 0.25;
  else return;
  applyLayers();
});

// Dostęp do sterowania z konsoli i testów.
window.akcelerator = {
  state, config: CONFIG,
  setTime(t) { state.time = t; state.paused = true; render(t); },
  setTitle(v) { state.showTitle = !!v; applyLayers(); },
};

document.fonts.ready.then(() => document.body.classList.add('ready'));
requestAnimationFrame(frame);
