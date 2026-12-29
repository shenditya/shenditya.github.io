// Shendy's head: a sculpt shaped to his avatar, wearing the flat-brim cap with crossed bats.
// Built at about one unit per half head, facing +x, then scaled down by the rider.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), g3 = (d, x, y, z, s) => Math.exp(-((d.x - x) ** 2 + (d.y - y) ** 2 + (d.z - z) ** 2) / (2 * s * s)), sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

function skull(d) { // where the skin is, in a given direction
  const p = V(d.x * .90, d.y * (d.y < 0 ? 1.09 : 1.08), d.z * .755); let r = 1;
  for (const s of [-1, 1]) r += -.030 * g3(d, .92, -.02, s * .42, .15) + .022 * g3(d, .88, .28, s * .38, .16) + .045 * g3(d, .78, -.30, s * .55, .20) + .060 * g3(d, .945, -.310, s * .165, .070);
  r += .030 * g3(d, .995, -.06, 0, .080) + .055 * g3(d, .985, -.17, 0, .085) + .150 * g3(d, .955, -.300, 0, .108) + .040 * g3(d, .84, -.52, 0, .22) - .022 * g3(d, .74, -.68, 0, .09) + .030 * g3(d, .60, -.80, 0, .22); return p.multiplyScalar(r);
}
function onSkin(y, z, out = .0) { const t = V(.9, y, z); for (let i = 0; i < 14; i++) { const p = skull(V(t.x, t.y, t.z).normalize()); t.y += (y - p.y) * .8; t.z += (z - p.z) * .8; t.x = Math.max(.12, t.x); } const p = skull(t.clone().normalize()); p.x += out; return p; }
function sheet(nu, nv, f, flip) { const pos = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, a = [k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1]; ix.push(...(flip ? a.reverse() : a)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal, w = V(), q = V(), P = g.attributes.position; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; if (w.fromBufferAttribute(P, a).distanceTo(q.fromBufferAttribute(P, b)) < 1e-4) { w.fromBufferAttribute(n, a).add(q.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } } return g; }
function rope(pts, rad, seg = 26, sides = 9, flat = 1) { const c = new THREE.CatmullRomCurve3(pts), F = c.computeFrenetFrames(seg); return sheet(sides, seg, (u, v) => { const i = Math.round(v * seg), p = c.getPointAt(v), a = u * 6.28318, r = rad(v); const n = V(1, 0, 0), t = F.tangents[i], b = V().crossVectors(t, n).normalize(), m = V().crossVectors(b, t).normalize(); return p.addScaledVector(b, Math.cos(a) * r).addScaledVector(m, Math.sin(a) * r * flat); }); }

export function makeHead(M) {
  const root = new THREE.Group(), add = (g, m, p = root) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const ds = M.mat(0xffffff, .55, { side: THREE.DoubleSide }), D = (c, r = .7, t) => M.mat(c, r, { side: THREE.DoubleSide, t }), hairM = D(0x1a171b, .55, ['bark', 1.1, 1.1]), maroon = D(0x7d1a28, .82, ['twill', .85, .9]), grey = D(0x4c4a52, .8, ['twill', .85, .8]), bone = M.mat(0xf3ead8, .8, { t: ['knit', 1.5, 1] }), line = D(0xb9685a, .7);
  // skin
  const sg = new THREE.SphereGeometry(1, 96, 72), sp = sg.attributes.position, d = V(); for (let i = 0; i < sp.count; i++) { d.fromBufferAttribute(sp, i).normalize(); const p = skull(d); sp.setXYZ(i, p.x, p.y, p.z); } sg.computeVertexNormals(); add(sg, M.face);
  for (const s of [-1, 1]) { // ears
    const e = new THREE.Group(); e.position.set(-.05, -.235, s * .785); e.rotation.y = s * .42; root.add(e); const o = add(new THREE.SphereGeometry(.2, 20, 16), M.skin, e); o.scale.set(.78, 1.28, .40); const t = add(new THREE.TorusGeometry(.125, .036, 8, 20, 4.6), M.skin, e); t.scale.y = 1.35; t.position.set(.0, .02, s * .075); t.rotation.z = -.9; const h = add(new THREE.SphereGeometry(.07, 10, 8), line, e); h.scale.set(.8, 1.2, .3); h.position.set(.04, -.01, s * .068);
  }
  // eyes, brows, nose shading and mouth come from Shendy's own avatar, laid over the sculpt by the face material
  // short hair under the cap
  const hg = new THREE.SphereGeometry(1, 72, 54), hp = hg.attributes.position, keep = []; for (let i = 0; i < hp.count; i++) { d.fromBufferAttribute(hp, i).normalize(); const p = skull(d).multiplyScalar(1.035); keep.push(d.y > -.34 + Math.max(0, d.x + .15) * .35 && d.x < .36 && (d.x < -.20 || d.y > .0 || (d.x > .10 && d.y > -.17))); hp.setXYZ(i, p.x, p.y, p.z); } const hi = hg.index.array, ni = []; for (let i = 0; i < hi.length; i += 3) if (keep[hi[i]] && keep[hi[i + 1]] && keep[hi[i + 2]]) ni.push(hi[i], hi[i + 1], hi[i + 2]); hg.setIndex(ni); hg.computeVertexNormals(); add(hg, hairM);
  // the cap
  const cap = new THREE.Group(); cap.rotation.z = .07; cap.position.set(-.03, .02, 0); cap.scale.z = .895; root.add(cap); const Y0 = .40, crown = (a, t) => { const c = Math.pow(Math.max(0, Math.cos(t)), .50), h = Math.pow(Math.max(0, Math.sin(t)), .86), f = Math.cos(a) * .5 + .5; return V(Math.cos(a) * (1.03 - .03 * h) * c - h * .03, Y0 + (.80 + .10 * f) * h, Math.sin(a) * .93 * c); };
  add(sheet(48, 16, (u, v) => crown(-u * 6.28318, v * 1.5708)), maroon, cap); const band = add(sheet(48, 3, (u, v) => { const p = crown(-u * 6.28318, 0); p.x *= 1.012; p.z *= 1.012; p.y += v * .09 - .05; return p; }), maroon, cap); const btn = add(new THREE.SphereGeometry(.062, 12, 8), maroon, cap); btn.position.set(-.03, Y0 + .855, 0); btn.scale.y = .5;
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28318, P = []; for (let k = 0; k <= 8; k++) P.push(crown(a, .02 + k / 8 * 1.50).multiplyScalar(1.004)); add(rope(P, () => .009, 16, 5), M.seam, cap); }
  const peak = o => (u, v) => { const k = u * 2 - 1, z = k * .90, x0 = 1.03 * Math.sqrt(Math.max(0, 1 - (z / .935) ** 2)) - .04, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(k), 2.6)), .5); return V(x0 + v * .92 * e, Y0 - .035 - .10 * k * k - .10 * v * e + o, z * (1 + .04 * v)); };
  add(sheet(30, 10, peak(.022)), maroon, cap); add(sheet(30, 10, peak(-.022), true), grey, cap); add(sheet(30, 1, (u, v) => { const a = peak(.022)(u, 1), b = peak(-.022)(u, 1); return a.lerp(b, v); }), M.seam, cap);
  const front = (y, z) => { let t = Math.asin(Math.min(1, Math.pow(Math.max(0, (y - Y0) / .88), 1 / .86))); const c = Math.pow(Math.cos(t), .5); return V(Math.sqrt(Math.max(.05, 1 - (z / (.93 * c)) ** 2)) * 1.03 * c + .055, y, z); };
  for (const s of [-1, 1]) { const P = []; for (let k = 0; k <= 8; k++) { const t = k / 8; P.push(front(Y0 + .20 + t * .34, s * (-.40 + t * .86))); } add(rope(P, t => t < .09 ? .043 : .026 + .036 * sm(.25, .9, t), 30, 9, .6), bone, cap); }
  return { root, cap, look(t, o) { M.blink.value = Math.min(1, Math.max(0, o.blink)); } };
}
