// Soft shapes. Every part is a closed skin, because the renderer measures how much jelly a ray passes through.
import * as THREE from 'three';
import GL from './glyphs.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { PI, sin, cos, tan, sqrt, max, min, abs, floor, ceil, hypot } = Math;
export const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

export function rbox(w, h, d, r = .08, s = 3) { // box with round edges
  r = min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001); const line = L => { const a = [], q = L / 2 - r; for (let i = 0; i <= s; i++) a.push(-L / 2 + r * (1 - tan((1 - i / s) * PI / 4))); const m = min(5, max(1, ceil(q * 2 / .5))); for (let i = 1; i < m; i++) a.push(-q + q * 2 * i / m); for (let i = 0; i <= s; i++) a.push(q + r * tan(i / s * PI / 4)); a[0] = -L / 2; return a; };
  const X = line(w), Y = line(h), Z = line(d), P = [], N = [], I = [], H = [w / 2 - r, h / 2 - r, d / 2 - r];
  const put = (x, y, z) => { const c = [x, y, z].map((v, i) => max(-H[i], min(H[i], v))), n = [x - c[0], y - c[1], z - c[2]], l = hypot(...n) || 1; for (let i = 0; i < 3; i++) { n[i] /= l; P.push(c[i] + n[i] * r); N.push(n[i]); } };
  const face = (A, B, f, flip) => { const o = P.length / 3; for (const b of B) for (const a of A) put(...f(a, b)); for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < A.length - 1; i++) { const a = o + j * A.length + i, b = a + 1, c = a + A.length, e = c + 1; flip ? I.push(a, c, b, b, c, e) : I.push(a, b, c, b, e, c); } };
  face(X, Y, (a, b) => [a, b, d / 2]); face(X, Y, (a, b) => [a, b, -d / 2], 1); face(X, Z, (a, b) => [a, h / 2, b], 1); face(X, Z, (a, b) => [a, -h / 2, b]); face(Z, Y, (a, b) => [w / 2, b, a], 1); face(Z, Y, (a, b) => [-w / 2, b, a]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
export function lathe(pts, seg = 28) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(max(p[0], .0001), p[1])), seg); return g; } // list points from the bottom up, starting and ending on the axis
export function drum(r0, r1, h, b = .06, seg = 28) { // cylinder with round rims, base at y 0
  const p = [[0, 0]], q = (cx, cy, a0, a1) => { for (let i = 0; i <= 4; i++) { const a = a0 + (a1 - a0) * i / 4; p.push([cx + cos(a) * b, cy + sin(a) * b]); } }; p.push([max(0, r0 - b) * .6, 0]); q(r0 - b, b, -PI / 2, 0); if (h > .5) p.push([(r0 + r1) / 2, h / 2]); q(r1 - b, h - b, 0, PI / 2); p.push([max(0, r1 - b) * .6, h], [0, h]); return lathe(p, seg);
}
export const ball = (x, y = x, z = x, s = 22) => new THREE.SphereGeometry(1, s, ceil(s * .7)).scale(x, y, z);
export const ring = (R, r, arc = PI * 2, s = 30) => new THREE.TorusGeometry(R, r, 10, s, arc);
export function stick(a, b, r0, r1 = r0, seg = 14) { // capsule from point to point
  const A = V(...a), B = V(...b), l = A.distanceTo(B), p = []; for (let i = 0; i <= 5; i++) { const t = -PI / 2 + i / 5 * PI / 2; p.push([cos(t) * r0, sin(t) * r0]); } for (let i = 1; i < 3; i++) p.push([r0 + (r1 - r0) * i / 3, l * i / 3]); for (let i = 0; i <= 5; i++) { const t = i / 5 * PI / 2; p.push([cos(t) * r1, l + sin(t) * r1]); }
  const g = lathe(p, seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize())); return g.translate(A.x, A.y, A.z);
}
export const pipe = (pts, r, seg = 26) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), g = new THREE.TubeGeometry(c, seg, r, 10), a = pts[0], b = pts[pts.length - 1]; return [g, ball(r, r, r, 10).translate(...a), ball(r, r, r, 10).translate(...b)]; };
export function cut(shape, depth, bevel = .05, seg = 3) { return new THREE.ExtrudeGeometry(shape, { depth: max(.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 10 }).translate(0, 0, bevel); }
export const poly = pts => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); return s; };
export function word(t, size, depth, bevel = .03, seg = 4) { // raised letters, starting at x 0, standing on y 0
  const out = []; let x = 0; for (const c of t) { const g = GL[c]; if (!g) { x += size * .3; continue; } const p = new THREE.ShapePath(), k = size; for (const q of g.p) { if (q[0] === 'M') p.moveTo(q[1] * k, q[2] * k); else if (q[0] === 'L') p.lineTo(q[1] * k, q[2] * k); else if (q[0] === 'Q') p.quadraticCurveTo(q[1] * k, q[2] * k, q[3] * k, q[4] * k); else p.bezierCurveTo(q[1] * k, q[2] * k, q[3] * k, q[4] * k, q[5] * k, q[6] * k); }
    for (const s of p.toShapes()) out.push(cut(s, depth, bevel, seg).translate(x, 0, 0)); x += g.w * k; } out.width = x; return out;
}

// ---- melted shapes, from distance functions
const cl = (v, a, b) => v < a ? a : v > b ? b : v; export const sm = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, carve = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * .25; };
export const egg = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = sqrt(x * x + y * y + z * z), g = hypot(x / r[0], y / r[1], z / r[2]); return g < 1e-6 ? -min(...r) : k * (k - 1) / g; };
export const tube = (p, a, b, ra, rb = ra) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], t = cl((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t); };
export function mold(f, lo, hi, s) {
  const nx = ceil((hi[0] - lo[0]) / s) + 1, ny = ceil((hi[1] - lo[1]) / s) + 1, nz = ceil((hi[2] - lo[2]) / s) + 1, D = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[at(i, j, k)] = f([lo[0] + i * s, lo[1] + j * s, lo[2] + k * s]);
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], d = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let c = 0; for (let q = 0; q < 8; q++) { d[q] = D[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (d[q] < 0) c++; } if (!c || c === 8) continue; let n = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of E) if (d[a] < 0 !== d[b] < 0) { const t = d[a] / (d[a] - d[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; } id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / n) * s, lo[1] + (j + y / n) * s, lo[2] + (k + z / n) * s); }
  const quad = (a, b, c, e, w) => { if (min(a, b, c, e) < 0) return; w ? I.push(a, b, c, a, c, e) : I.push(a, c, b, a, e, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const e = D[at(i, j, k)] < 0; if (e !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], e); if (e !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], e); if (e !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], e); }
  const N = new Float32Array(P.length), e = s * .35; for (let i = 0; i < P.length; i += 3) { const q = (a, b, c) => f([P[i] + a, P[i + 1] + b, P[i + 2] + c]), x = q(e, 0, 0) - q(-e, 0, 0), y = q(0, e, 0) - q(0, -e, 0), z = q(0, 0, e) - q(0, 0, -e), l = hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
}

// one object: many parts, each with its own flavour. o: k strength of colour, milk cloudiness, glow light it gives at night
export class Mold {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.tint = null; }
  add(geo, hex, o = {}, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (Array.isArray(geo)) { for (const g of geo) this.add(g, hex, o, x, y, z, rx, ry, rz); return this; }
    const q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z), g = geo.clone().applyMatrix4(q), P = g.attributes.position, N = g.attributes.normal, b = this.p.length / 3, c = lin(hex), m = [o.k ?? 1.2, o.milk ?? .05, o.glow ?? 0];
    for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(...c); this.m.push(...m); } if (g.index) for (const i of g.index.array) this.i.push(b + i); else for (let i = 0; i < P.count; i++) this.i.push(b + i); return this;
  }
  done() { const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('flav', f(this.c, 3)); g.setAttribute('prm', f(this.m, 3)); g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }
}
