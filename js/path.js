// The road: one line from the hills to the beach, and the land it runs through.
export const S0 = -90, S1 = 2560, FINISH = 2500;

// distance along the road (m), heading (degrees from north, + is right)
const KNOTS = [[-90,0],[0,2],[90,8],[210,-24],[330,-42],[480,26],[620,46],[760,-34],[900,-50],[1040,20],[1180,52],[1320,-8],[1460,-48],[1600,6],[1740,48],[1880,-20],[2020,-46],[2160,14],[2290,26],[2420,2],[2560,0]];
const ease = t => t * t * (3 - 2 * t);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1));

function headingAt(s) {
  for (let i = 1; i < KNOTS.length; i++) if (s <= KNOTS[i][0]) {
    const [a, p] = KNOTS[i - 1], [b, q] = KNOTS[i];
    return mix(p, q, ease(clamp((s - a) / (b - a), 0, 1))) * Math.PI / 180;
  }
  return 0;
}
const N = S1 - S0 + 1, X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), T = new Float32Array(N), K = new Float32Array(N);
{
  let x = 0, z = 0;
  for (let i = 0; i < N; i++) {
    const s = S0 + i; T[i] = headingAt(s);
    if (i) { const m = (T[i] + T[i - 1]) / 2; x += Math.sin(m); z -= Math.cos(m); }
    X[i] = x; Z[i] = z;
    const u = clamp(s / FINISH, -.04, 1);
    Y[i] = 3.4 + 112 * Math.pow(1 - u, 1.12) + Math.sin(s / 97) * 1.1 * smooth(2480, 2200, s);
  }
  for (let i = 1; i < N - 1; i++) K[i] = (T[i + 1] - T[i - 1]) / 2;
}
const O = {};
// position, heading, curvature and slope at a distance
export function at(s, o = O) {
  const f = clamp(s - S0, 0, N - 1.001), i = f | 0, t = f - i;
  o.x = mix(X[i], X[i + 1], t); o.y = mix(Y[i], Y[i + 1], t); o.z = mix(Z[i], Z[i + 1], t);
  o.h = mix(T[i], T[i + 1], t); o.k = mix(K[i], K[i + 1], t); o.g = Y[i + 1] - Y[i];
  if (s > S1) { o.z -= s - S1; }
  return o;
}
// a point beside the road: d metres to the right
export function beside(s, d, up = 0) {
  const p = at(s, {}); return { x: p.x + Math.cos(p.h) * d, y: p.y + up, z: p.z + Math.sin(p.h) * d, h: p.h, g: p.g };
}
export function sAtZ(z) {
  let a = 0, b = N - 1; if (z >= Z[0]) return S0; if (z <= Z[b]) return S1;
  while (b - a > 1) { const m = (a + b) >> 1; Z[m] > z ? a = m : b = m; }
  return S0 + a + (Z[a] - z) / (Z[a] - Z[b]);
}
export function nearest(x, z) {
  const c = Math.round(sAtZ(z)) - S0; let best = 1e12, bi = c;
  const try_ = i => { if (i < 0 || i >= N) return; const q = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (q < best) { best = q; bi = i; } };
  for (let i = c - 84; i <= c + 84; i += 6) try_(i);
  for (let i = bi - 6, e = bi + 6; i <= e; i++) try_(i);
  const h = T[bi], side = (x - X[bi]) * Math.cos(h) + (z - Z[bi]) * Math.sin(h);
  return { s: S0 + bi, d: Math.sqrt(best) * (side < 0 ? -1 : 1), y: Y[bi] };
}
// ---- noise
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y, p = 0) {
  const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), w = p ? a => ((a % p) + p) % p : a => a;
  return mix(mix(hash(w(i), w(j)), hash(w(i + 1), w(j)), u), mix(hash(w(i), w(j + 1)), hash(w(i + 1), w(j + 1)), u), v);
}
export const fbm = (x, y) => noise(x, y) * .5 + noise(x * 2.03 + 9, y * 2.03) * .27 + noise(x * 4.1, y * 4.1 + 5) * .15 + noise(x * 8.3 + 3, y * 8.3) * .08;
export function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---- land
const XS = new Float32Array(N);
{ const R = 130; let sum = 0, n = 0, a = 0, b = 0; for (let i = 0; i < N; i++) { while (b < N && b <= i + R) { sum += X[b++]; n++; } while (a < i - R) { sum -= X[a++]; n--; } XS[i] = sum / n; } }
export const Z_END = Z[FINISH - S0], Z_TOP = Z[0];
export const xRoad = z => { const i = clamp(Math.round(sAtZ(z)) - S0, 0, N - 1); return X[i]; };
export const cosAt = z => Math.cos(T[clamp(Math.round(sAtZ(z)) - S0, 0, N - 1)]);
function wild(x, z) {
  const i = clamp(Math.round(sAtZ(z)) - S0, 0, N - 1), u0 = x - XS[i], u = u0 < 0 || x < X[i] ? x - mix(XS[i], X[i], .75) : u0, y0 = Y[i];
  const n = fbm(x / 150 + 40, z / 150), m = fbm(x / 34, z / 34 + 70);
  const q = Z_END - z, flat = smooth(30, 420, -q);
  let h;
  if (u < 0) {
    const c = mix(60, 52 + 74 * noise(z / 210, 3.3) + y0 * .16, flat), t = -u / c;
    h = t < 1 ? y0 * (1 - Math.pow(smooth(-.12, 1, t), .85)) + (n - .5) * 13 * flat * smooth(0, .3, t) * smooth(1, .7, t) + (m - .5) * 5 * flat * smooth(1, .8, t) : -(t - 1) * 9;
  } else {
    h = y0 + flat * ((n * 74) * smooth(10, 230, u) + 190 * smooth(200, 1000, u) * (.5 + n) + (m - .5) * 9 * smooth(6, 50, u)) + (1 - flat) * smooth(20, 200, u) * 5 * n;
  }
  // the coast turns across the end of the road; a headland runs out on the right
  const e = q - 36 - Math.max(0, u - 60) * .55 - (n - .5) * 50;
  h = mix(h, -8, smooth(-50, 60, e));
  return Math.max(h, -9);
}
export function height(x, z) {
  const w = wild(x, z), r = nearest(x, z), a = Math.abs(r.d);
  if (r.s >= S1 - 1 && z < Z[N - 1]) return Math.min(w, 1.6);
  if (a > 26) return w;
  const bed = r.y - (a < 4.7 ? .45 : .07);
  return mix(bed, w, r.d < 0 ? smooth(6.4, 15, a) : smooth(7, 26, a));
}

// ---- stops, in road order
export const STOPS = [
  { id: 'about', s: 78 }, { id: 'skills', s: 340, gantry: true },
  { id: 'jaklingko', s: 628 }, { id: 'mcampus', s: 906 }, { id: 'safetravel', s: 1186 }, { id: 'solo', s: 1466 },
  { id: 'jogja', s: 1746 }, { id: 'pihps', s: 2026 }, { id: 'contact', s: 2440 }
];
