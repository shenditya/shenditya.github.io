// The rider's clothes, sculpted as one soft surface each and then bent by the skeleton.
// A shape is a distance function (how far is this point from the cloth?), so sleeves melt into shoulders and folds can be carved in.
import * as THREE from 'three';
const { sqrt, abs, min, max, sin, floor } = Math, len = (x, y, z = 0) => sqrt(x * x + y * y + z * z);
const cl = (v, a, b) => v < a ? a : v > b ? b : v, sm = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, carve = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * .25; };
const egg = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = len(x, y, z), g = len(x / r[0], y / r[1], z / r[2]); return g < 1e-6 ? -min(...r) : k * (k - 1) / g; };
const tube = (p, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], t = cl((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return len(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t); };
const slab = (p, c, h, r) => { const x = abs(p[0] - c[0]) - h[0] + r, y = abs(p[1] - c[1]) - h[1] + r, z = abs(p[2] - c[2]) - h[2] + r; return len(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; };
const H = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const a = H(i, j, k), b = H(i, j + 1, k), c = H(i, j, k + 1), d = H(i, j + 1, k + 1), e = a + (H(i + 1, j, k) - a) * u, f = b + (H(i + 1, j + 1, k) - b) * u, g = c + (H(i + 1, j, k + 1) - c) * u, h = d + (H(i + 1, j + 1, k + 1) - d) * u, m = e + (f - e) * v; return m + (g + (h - g) * v - m) * w; };
const crease = v => { const a = 1 - abs(v * 2 - 1); return a * a; };

// turn a distance function into a mesh (naive surface nets)
function surface(f, lo, hi, s) {
  const nx = Math.ceil((hi[0] - lo[0]) / s) + 1, ny = Math.ceil((hi[1] - lo[1]) / s) + 1, nz = Math.ceil((hi[2] - lo[2]) / s) + 1, D = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], at = (i, j, k) => (k * ny + j) * nx + i, p = [0, 0, 0];
  const q = 5, far = q * s * 1.75; // sample whole blocks once, and only look closely where the cloth is near
  for (let K = 0; K < nz; K += q) for (let J = 0; J < ny; J += q) for (let I0 = 0; I0 < nx; I0 += q) {
    p[0] = lo[0] + (I0 + 2) * s; p[1] = lo[1] + (J + 2) * s; p[2] = lo[2] + (K + 2) * s; const m = f(p), skip = abs(m) > far;
    for (let k = K; k < min(nz, K + q); k++) for (let j = J; j < min(ny, J + q); j++) for (let i = I0; i < min(nx, I0 + q); i++) { if (skip) D[at(i, j, k)] = m; else { p[0] = lo[0] + i * s; p[1] = lo[1] + j * s; p[2] = lo[2] + k * s; D[at(i, j, k)] = f(p); } }
  }
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k), y1 = nx, z1 = nx * ny, g = D[o] < 0; if (D[o + 1] < 0 === g && D[o + y1] < 0 === g && D[o + y1 + 1] < 0 === g && D[o + z1] < 0 === g && D[o + z1 + 1] < 0 === g && D[o + z1 + y1] < 0 === g && D[o + z1 + y1 + 1] < 0 === g) continue;
    const d = [0, 1, 2, 3, 4, 5, 6, 7].map(c => D[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]); let n = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of E) if (d[a] < 0 !== d[b] < 0) { const t = d[a] / (d[a] - d[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    if (n) { id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / n) * s, lo[1] + (j + y / n) * s, lo[2] + (k + z / n) * s); }
  }
  const quad = (a, b, c, d, w) => { if (min(a, b, c, d) < 0) return; w ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const d = D[at(i, j, k)] < 0;
    if (d !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], d);
    if (d !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], d);
    if (d !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], d); }
  const g = new THREE.BufferGeometry(), N = new Float32Array(P.length), e = .0035;
  for (let i = 0; i < P.length; i += 3) { const q = (a, b, c) => { p[0] = P[i] + a; p[1] = P[i + 1] + b; p[2] = P[i + 2] + c; return f(p); }, a = q(e, -e, -e), b = q(-e, -e, e), c = q(-e, e, -e), d = q(e, e, e), x = a - b - c + d, y = -a - b + c + d, z = -a + b - c + d, l = len(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
}

// ---- the pose the clothes are cut in. x is forward, y up, z to one side; the hips sit at zero
const add = (a, d, l) => [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l], nrm = d => { const l = len(...d); return d.map(v => v / l); };
export const LEN = { th: .43, ca: .42, ua: .285, fa: .255 };
export const REST = { arm: [], leg: [] };
for (const s of [-1, 1]) { const sh = [0, .418, s * .172], ad = nrm([.06, -.74, s * .67]), el = add(sh, ad, LEN.ua), fd = nrm([.34, -.72, s * .60]); REST.arm.push({ sh, el, wr: add(el, fd, LEN.fa), ad, fd, s });
  const hp = [.01, -.02, s * .092], td = nrm([.20, -.97, s * .13]), kn = add(hp, td, LEN.th), cd = nrm([-.20, -.97, s * .08]); REST.leg.push({ hp, kn, an: add(kn, cd, LEN.ca), td, cd, s }); }
const dot = (p, a, d) => (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2];

const chestOnly = p => { const y = p[1], w = sm(.02, -.085, y) * .014 + sm(.06, .26, y) * .012, rx = .128 + w, rz = .156 + w; let d = max((len(p[0] / rx, p[2] / rz) - 1) * rx, y - .34); d = melt(d, egg(p, [.010, .315, 0], [.142, .165, .200]), .10); d = melt(d, tube(p, [-.012, .425, -.135], [-.012, .425, .135], .078, .078), .09); return melt(d, tube(p, [-.006, .44, 0], [.004, .535, 0], .094, .070), .06); };
const armOnly = (p, A) => min(tube(p, A.sh, A.el, .079, .067), melt(tube(p, A.sh, A.el, .079, .067), tube(p, A.el, A.wr, .068, .053), .03));
export function sweater(p) {
  const A = REST.arm[p[2] < 0 ? 0 : 1]; let d = melt(chestOnly(p), armOnly(p, A), .075);
  if (d < .04 && d > -.04) {
    const u = dot(p, A.sh, A.ad), v = dot(p, A.el, A.fd), arm = sm(.03, -.02, armOnly(p, A)), n = noise(p[0] * 9 + 4, p[1] * 9, p[2] * 9);
    // cloth gathers inside the elbow, above the cuff, across the armpit and over the waistband
    d += arm * .0085 * sin(v * 125 + n * 7) * sm(.115, .02, abs(v)) + arm * .0060 * sin(v * 165 + n * 8) * sm(.10, .16, v) * sm(.232, .215, v);
    d += (1 - arm) * (.0105 * (crease(noise(p[0] * 5 + 9, p[1] * 15 + abs(p[2]) * 9, p[2] * 5)) - .35) * sm(.34, .02, p[1]) + .0075 * sin(p[1] * 105 + n * 9) * sm(.075, .0, p[1]) * sm(-.075, -.045, p[1]));
    d += .0070 * (crease(noise(p[0] * 7, (p[1] - abs(p[2]) * .9) * 12, p[2] * 6 + 3)) - .35) * sm(.24, .30, p[1]) * sm(.09, .16, abs(p[2]));
    // ribbed cuff and waistband
    const cuff = sm(.212, .222, v) * arm; d += cuff * (.0075 + .0016 * sin(Math.atan2(p[0] - A.wr[0], p[2] - A.wr[2]) * 26)); d += sm(-.052, -.060, p[1]) * (1 - arm) * (.006 + .0018 * sin(Math.atan2(p[0], p[2]) * 46));
  }
  const v = dot(p, A.el, A.fd); d = carve(d, v - .252, .006); d = carve(d, -.112 - p[1], .010); return carve(d, p[1] - .524, .008);
}
export function trousers(p) {
  const G = REST.leg[p[2] < 0 ? 0 : 1]; let d = egg(p, [-.004, -.115, 0], [.122, .120, .150]); const top = add(G.hp, G.td, .105), leg = min(tube(p, top, G.kn, .101, .084), melt(tube(p, top, G.kn, .101, .084), tube(p, G.kn, G.an, .084, .077), .04)); d = melt(d, leg, .06); d = melt(d, egg(p, [-.045, -.125, G.s * .062], [.084, .080, .078]), .06);
  const u = dot(p, G.hp, G.td), v = dot(p, G.kn, G.cd);
  // cargo pocket with a flap on the outside of the thigh
  { const c = add(G.hp, G.td, .255), y = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], ax = [G.td[1] * -1, G.td[0], 0], l = len(ax[0], ax[1]); const q = [(y[0] * ax[0] + y[1] * ax[1]) / l, -(y[0] * G.td[0] + y[1] * G.td[1] + y[2] * G.td[2]), y[2] * G.s]; const pk = slab(q, [0, 0, .084], [.058, .072, .030], .014), fl = slab(q, [0, .058, .088], [.063, .025, .037], .012); d = melt(d, pk, .016); d = melt(d, fl, .008); }
  if (d < .04 && d > -.04) {
    const n = noise(p[0] * 8, p[1] * 8 + 7, p[2] * 8);
    d += .0095 * sin(v * 98 + n * 7) * sm(.13, .02, abs(v)) * sm(-.04, .03, .02 - p[0] + G.kn[0]) + .0060 * sin(v * 98 + n * 6) * sm(.12, .03, abs(v));
    d += .0110 * (crease(noise(p[0] * 6 + 2, p[1] * 11 + p[0] * 8, p[2] * 6)) - .35) * sm(-.02, -.10, p[1]) + .0085 * sin(v * 118 + n * 8) * sm(.26, .33, v);
    d += sm(.372, .384, v) * .007;
  }
  d = carve(d, v - .412, .008); d += .045 * sm(-.128, -.092, p[1]); return carve(d, p[1] + .045, .01);
}
const toe = p => { let d = egg(p, [.045, .045, 0], [.108, .058, .062]); d = melt(d, egg(p, [-.062, .058, 0], [.068, .070, .053]), .05); d = melt(d, tube(p, [-.060, .06, 0], [-.052, .135, 0], .049, .044), .04); return d; };
const shoeUp = p => { let d = toe(p); if (abs(d) < .03) d += .0035 * sm(.0045, .0, abs(p[0] - .092 + p[2] * p[2] * 6)) - .0025 * sm(.092, .097, p[0] + p[2] * p[2] * 6) + .003 * sm(.0045, 0, abs(p[0] + .035 + p[1] * .5)) * sm(.02, .035, p[1]); d = melt(d, tube(p, [.030, .098, 0], [-.012, .150, 0], .030, .024), .012); return carve(carve(d, .012 - p[1], .004), p[1] - .160, .01); };
const shoeSole = p => { const q = [p[0], 0, p[2]]; let d = melt(egg(q, [.045, 0, 0], [.115, .05, .067]), egg(q, [-.062, 0, 0], [.075, .05, .057]), .06); d = carve(d, abs(p[1] - .012 - max(0, p[0] - .09) * .10) - .019, .010); return d + .0025 * sm(.004, 0, abs(p[1] - .014)); };
const bagUp = p => { let d = slab(p, [-.225, .245, 0], [.082, .225, .142], .055); d = melt(d, slab(p, [-.305, .165, 0], [.036, .115, .112], .030), .010); d = melt(d, slab(p, [-.300, .372, 0], [.030, .048, .100], .026), .010); for (const s of [-1, 1]) d = melt(d, slab(p, [-.225, .130, s * .150], [.055, .085, .022], .018), .010); return d + (d < .03 ? .0050 * (crease(noise(p[0] * 9, p[1] * 13, p[2] * 9)) - .4) : 0); };

function skinned(geo, bones, weigh) { const P = geo.attributes.position, n = P.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const w = weigh([P.getX(i), P.getY(i), P.getZ(i)]).map((v, k) => [k, v]).sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((a, b) => a + b[1], 0) || 1; w.forEach(([k, v], q) => { I[i * 4 + q] = k; W[i * 4 + q] = v / s; }); } geo.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); return geo; }

// bones, in this order: hips, chest, upper arms, forearms, thighs, shins
export function dress(bones, M, fine) {
  const s = fine ? .0105 : .0145, out = new THREE.Group(), mesh = (g, m) => { const o = new THREE.SkinnedMesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; };
  const top = skinned(surface(sweater, [-.21, -.17, -.60], [.27, .55, .60], s), bones, p => { const q = p[2] < 0 ? 0 : 1, A = REST.arm[q], w = Array(10).fill(0), a = sm(-.040, .035, chestOnly(p) - armOnly(p, A)) * sm(-.055, .065, dot(p, A.sh, A.ad)), f = sm(-.055, .055, dot(p, A.el, nrm([A.ad[0] + A.fd[0], A.ad[1] + A.fd[1], A.ad[2] + A.fd[2]]))), h = sm(.17, -.05, p[1]); w[0] = (1 - a) * h; w[1] = (1 - a) * (1 - h); w[2 + q] = a * (1 - f); w[4 + q] = a * f; return w; });
  const low = skinned(surface(trousers, [-.20, -.90, -.36], [.27, .05, .36], s), bones, p => { const w = Array(10).fill(0), z = sm(-.045, .045, p[2]), up = sm(-.255, -.105, p[1]); w[0] = up; for (const q of [0, 1]) { const G = REST.leg[q], k = sm(-.065, .065, dot(p, G.kn, nrm([G.td[0] + G.cd[0], G.td[1] + G.cd[1], G.td[2] + G.cd[2]]))), e = (q ? z : 1 - z) * (1 - up); w[6 + q] = e * (1 - k); w[8 + q] = e * k; } return w; });
  out.add(mesh(top, M.cloth), mesh(low, M.pants)); return out;
}
export const bake = (kind, fine) => ({ up: () => surface(shoeUp, [-.15, -.01, -.09], [.18, .19, .09], fine ? .0062 : .009), sole: () => surface(shoeSole, [-.17, -.035, -.10], [.19, .05, .10], fine ? .0062 : .009), bag: () => surface(bagUp, [-.37, -.02, -.20], [-.12, .50, .20], fine ? .0095 : .013) })[kind]();

// a strap laid over the sweater: points are pulled onto the cloth, then given width and thickness
export function strap(pts, wide, thick, m, close) {
  const f = sweater, c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!close), n = 44, pos = [], nor = [], ix = [], g = p => { const e = .004, x = f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), y = f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), z = f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e]), l = len(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const Q = []; for (let i = 0; i <= n; i++) { const v = c.getPoint(i / n); let p = [v.x, v.y, v.z]; const raw = p; for (let k = 0; k < 8; k++) { const d = f(p), q = g(p); p = add(p, q, -d * .9); } const e = close ? 1 : sm(0, .07, i / n), u = g(p); p = [0, 1, 2].map(a => raw[a] + (p[a] - raw[a]) * e); Q.push([p, u]); }
  const S = Q.map((q, i) => { const o = [0, 0, 0], u = [0, 0, 0]; for (let k = -2; k <= 2; k++) { const j = close ? (i + k + n) % n : cl(i + k, 0, n), r = Q[j]; for (let a = 0; a < 3; a++) { o[a] += r[0][a] / 5; u[a] += r[1][a] / 5; } } return [o, nrm(u)]; });
  S.forEach(([p, u], i) => { const a = S[close ? (i + n - 1) % n : max(0, i - 1)][0], b = S[close ? (i + 1) % n : min(n, i + 1)][0], t = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = nrm([t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]); [[-1, -.2, -1, 0], [-1, .8, -.7, .7], [-.8, 1, 0, 1], [.8, 1, 0, 1], [1, .8, .7, .7], [1, -.2, 1, 0]].forEach(([x, h, ns, nu]) => { const o = add(add(p, s, x * wide), u, h * thick); pos.push(...o); nor.push(...nrm([s[0] * ns + u[0] * nu, s[1] * ns + u[1] * nu, s[2] * ns + u[2] * nu])); }); });
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = i * 6 + k; ix.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setIndex(ix); const o = new THREE.Mesh(G, m); o.castShadow = o.receiveShadow = true; o.userData.at = i => S[Math.round(i * n)]; return o;
}
