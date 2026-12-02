// Geometria wiązki światłowodów. Wszystko liczone w pikselach kadru 1920 × 1080
// ze stałego ziarna, więc każdy start daje identyczny splot.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Tor wewnętrznego (u = 0) i zewnętrznego (u = 1) brzegu wiązki.
// Punkt o indeksie 3 to zakręt. Wewnętrzny łuk przechodzi przez okolice hotspotu (1344, 734).
const INNER = [[-80, 790], [420, 786], [880, 760], [1286, 704], [1446, 574], [1520, 320], [1548, -90]];
const OUTER = [[540, 1170], [960, 1140], [1300, 1060], [1560, 930], [1744, 730], [1880, 470], [2040, 210]];

// Wejście wachlarza: lewa krawędź (od góry w dół), potem dolna krawędź (od lewej w prawo).
function entryPoint(u) {
  const leftLen = 380, bottomLen = 620;
  const d = u * (leftLen + bottomLen);
  if (d < leftLen) return [-80, 790 + d];
  return [-80 + (d - leftLen), 1170];
}

// Rozkład pasa ruchu na kolejnych punktach toru: przy wejściu wachlarz jest szeroki,
// w zakręcie wiązka się zbiega, przy wyjściu znów lekko rozchodzi.
const SPREAD = [1.0, 1.15, 0.95, 0.72, 0.9, 1.22, 1.5];

function controlPoints(u, jitter) {
  const pts = [];
  for (let i = 0; i < INNER.length; i++) {
    let p;
    if (i === 0) p = entryPoint(u);
    else {
      const uu = clamp(0.5 + (u - 0.5) * SPREAD[i], -0.3, 1.3);
      p = [lerp(INNER[i][0], OUTER[i][0], uu), lerp(INNER[i][1], OUTER[i][1], uu)];
    }
    pts.push([p[0] + jitter[i][0], p[1] + jitter[i][1]]);
  }
  return pts;
}

// Centripetalny Catmull-Rom (bez pętli i przestrzałów na ostrym zakręcie).
function catmullRom(points, samplesPerSeg) {
  const P = [
    [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1]],
    ...points,
    [2 * points.at(-1)[0] - points.at(-2)[0], 2 * points.at(-1)[1] - points.at(-2)[1]],
  ];
  const out = [];
  const tj = (ti, a, b) => ti + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5);
  for (let s = 0; s < P.length - 3; s++) {
    const [p0, p1, p2, p3] = [P[s], P[s + 1], P[s + 2], P[s + 3]];
    const t0 = 0, t1 = tj(t0, p0, p1), t2 = tj(t1, p1, p2), t3 = tj(t2, p2, p3);
    const last = s === P.length - 4;
    for (let k = 0; k < samplesPerSeg + (last ? 1 : 0); k++) {
      const t = lerp(t1, t2, k / samplesPerSeg);
      const pt = [0, 0];
      for (let c = 0; c < 2; c++) {
        const A1 = (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c];
        const A2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c];
        const A3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
        const B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2;
        const B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3;
        pt[c] = (t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2;
      }
      // u-parametr: 0 przy wejściu, 0.5 w zakręcie, 1 przy wyjściu.
      out.push({ x: pt[0], y: pt[1], u: (s + k / samplesPerSeg) / (points.length - 1) });
    }
  }
  return out;
}

// Rodziny włókien: wspólny przebieg, własny środek pasa, szerokość i charakter.
// Odstępy między środkami zostawiają ciemne szczeliny, najwyraźniejsze w zakręcie.
const FAMILIES = [
  { lane: 0.035, width: 0.030, count: 16, bright: 1.00, thick: 1.0 },
  { lane: 0.120, width: 0.045, count: 26, bright: 0.95, thick: 1.2 },
  { lane: 0.225, width: 0.030, count: 14, bright: 0.80, thick: 0.9 },
  { lane: 0.335, width: 0.055, count: 28, bright: 0.85, thick: 1.1 },
  { lane: 0.470, width: 0.035, count: 16, bright: 0.65, thick: 0.9 },
  { lane: 0.590, width: 0.060, count: 24, bright: 0.60, thick: 1.15 },
  { lane: 0.730, width: 0.040, count: 16, bright: 0.48, thick: 1.0 },
  { lane: 0.860, width: 0.055, count: 18, bright: 0.40, thick: 1.1 },
  { lane: 0.975, width: 0.030, count: 8, bright: 0.30, thick: 0.9 },
];

function gaussian(rand) {
  return (rand() + rand() + rand() - 1.5) / 1.5; // ~[-1, 1], skupione przy środku
}

function makeJitter(rand, amp) {
  // Przy wejściu włókna rozrzucone szerzej, w zakręcie ciasno.
  const scale = [1.6, 1.2, 0.8, 0.35, 0.7, 1.0, 1.3];
  return scale.map((s) => [gaussian(rand) * amp * s, gaussian(rand) * amp * s]);
}

function buildFiber(rand, { lane, layer, width, brightness, tStart, tEnd, jitterAmp, familyJitter }) {
  const own = makeJitter(rand, jitterAmp);
  const jitter = own.map((j, i) => [j[0] + familyJitter[i][0], j[1] + familyJitter[i][1]]);
  const pts = catmullRom(controlPoints(lane, jitter), 48);
  // Długość łuku.
  let s = 0;
  pts[0].s = 0;
  for (let i = 1; i < pts.length; i++) {
    s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    pts[i].s = s;
  }
  const total = s;
  for (const p of pts) p.t = p.s / total;
  // Normalne.
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    pts[i].nx = -dy / l;
    pts[i].ny = dx / l;
  }
  const kept = pts.filter((p) => p.u >= tStart && p.u <= tEnd);
  return { lane, layer, width, brightness, total, tStart, tEnd, seed: rand(), points: kept };
}

export function buildBundle(seed) {
  const rand = mulberry32(seed);
  const back = [], mid = [], front = [];

  // Główny splot.
  FAMILIES.forEach((fam, fi) => {
    const familyJitter = makeJitter(rand, 20);
    for (let k = 0; k < fam.count; k++) {
      const lane = clamp(fam.lane + gaussian(rand) * fam.width, -0.02, 1.02);
      const r = rand();
      const width = (0.55 + Math.pow(r, 2.2) * 1.9) * fam.thick; // większość cienka, kilka grubszych
      const brightness = fam.bright * (0.35 + 0.65 * Math.pow(rand(), 0.8));
      // Zróżnicowana długość: część włókien gaśnie wcześniej (końcówki w górze kadru)
      // albo wchodzi w kadr później.
      const tStart = rand() < 0.75 ? 0 : 0.05 + rand() * 0.2;
      const tEnd = rand() < 0.45 ? 1 : 0.66 + rand() * 0.32;
      mid.push(buildFiber(rand, { lane, layer: 1, width, brightness, tStart, tEnd, jitterAmp: 7 + fi * 0.6, familyJitter }));
      mid.at(-1).family = fi;
    }
  });
  mid.sort((a, b) => a.lane - b.lane);

  // Głębia: szerokie, rozmyte smugi.
  for (let k = 0; k < 14; k++) {
    const lane = -0.12 + rand() * 1.3;
    back.push(buildFiber(rand, {
      lane, layer: 0, width: 26 + rand() * 70, brightness: 0.25 + rand() * 0.45,
      tStart: 0, tEnd: 1, jitterAmp: 26, familyJitter: makeJitter(rand, 24),
    }));
  }

  // Pierwszy plan: kilka ostrych, włosowatych kresek. Bliżej kamery, więc ich tor
  // jest lekko przesunięty i rozciągnięty względem splotu.
  for (let k = 0; k < 9; k++) {
    const lane = -0.06 + rand() * 1.0;
    front.push(buildFiber(rand, {
      lane, layer: 2, width: 0.45 + rand() * 0.45, brightness: 0.7 + rand() * 0.5,
      tStart: rand() < 0.5 ? 0 : rand() * 0.15, tEnd: 0.8 + rand() * 0.2,
      jitterAmp: 16, familyJitter: makeJitter(rand, 22),
    }));
  }

  return { back, mid, front };
}

// Wybór włókien dla refleksów: prowadzące na wewnętrznym łuku i 2–3 sąsiednie.
export function assignReflexes(mid) {
  const pick = (laneTarget) => mid.reduce((best, f, i) =>
    (f.tStart === 0 && f.tEnd > 0.85 && Math.abs(f.lane - laneTarget) < Math.abs(mid[best].lane - laneTarget)) ? i : best, 0);
  const events = [
    { id: 0, lead: pick(0.30), gain: 1.0, responders: [[1, 0.032, 0.62], [-1, 0.055, 0.45], [2, 0.085, 0.32]] },
    { id: 1, lead: pick(0.10), gain: 0.3, responders: [[1, 0.04, 0.5], [-1, 0.07, 0.35]] },
  ];
  for (const f of mid) f.reflex = [-1, 0, 0];
  for (const ev of events) {
    mid[ev.lead].reflex = [ev.id, 0, ev.gain];
    for (const [step, delay, g] of ev.responders) {
      // Sąsiad w kolejności pasów (mid jest posortowane po lane), z pełną długością.
      let j = ev.lead + step;
      while (mid[j] && (mid[j].reflex[0] !== -1 || mid[j].tStart !== 0 || mid[j].tEnd < 0.85)) j += Math.sign(step);
      if (mid[j]) mid[j].reflex = [ev.id, delay, ev.gain * g];
    }
  }
}

// Spłaszczenie warstwy do jednego bufora wstęg (2 wierzchołki na próbkę).
export function toRibbonBuffers(fibers) {
  let nv = 0, ni = 0;
  for (const f of fibers) { nv += f.points.length * 2; ni += (f.points.length - 1) * 6; }
  const center = new Float32Array(nv * 2), normal = new Float32Array(nv * 2);
  const side = new Float32Array(nv), track = new Float32Array(nv * 4);
  const fiber = new Float32Array(nv * 4), reflex = new Float32Array(nv * 4);
  const index = new Uint32Array(ni);
  let v = 0, ii = 0;
  for (const f of fibers) {
    const base = v;
    const n = f.points.length;
    for (let i = 0; i < n; i++) {
      const p = f.points[i];
      // Lokalna pozycja w obrębie zachowanej długości: do zwężania końcówek.
      const local = n > 1 ? i / (n - 1) : 0;
      for (const sd of [-1, 1]) {
        center[v * 2] = p.x; center[v * 2 + 1] = p.y;
        normal[v * 2] = p.nx; normal[v * 2 + 1] = p.ny;
        side[v] = sd;
        track.set([p.t, p.u, p.s, local], v * 4);
        fiber.set([f.seed, f.brightness, f.width, f.lane], v * 4);
        reflex.set([...(f.reflex || [-1, 0, 0]).slice(0, 3), f.total], v * 4);
        v++;
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2;
      index.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], ii);
      ii += 6;
    }
  }
  return { center, normal, side, track, fiber, reflex, index, totalLengths: fibers.map((f) => f.total) };
}
