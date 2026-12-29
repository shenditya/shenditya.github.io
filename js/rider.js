// The rider: jointed limbs posed each frame, no animation files.
import * as THREE from 'three';
import { lit, U } from './fx.js';
import { mix, clamp, smooth } from './path.js';
import { makeHead } from './face.js';
import { LEN, REST, dress, bake, strap } from './body.js';
import { neon } from './scenery.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const mat = (c, r = .85, { t, ...o } = {}) => lit(new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o }), 'rd', t ? { wrap: t } : {}); // t: [surface set, tiles per metre, depth]
const cloth = mat(0x86202f, .85, { t: ['knit', 8.5, .62] }), pants = mat(0xb79a72, .85, { t: ['twill', 9, .55] }), skin = mat(0xc99582, .74, { t: ['skin', 7, .8] }), cream = mat(0xf2e4c8, .75, { t: ['nylon', 9, .7] }), dark = mat(0x2a272d, .8, { t: ['grip', 7, .7] }), grip = mat(0x2c2a2f, .85, { t: ['grip', 3.2, 1.2] }), metal = mat(0xb9b4ac, .55, { metalness: .85, t: ['steel', 6, .6] }), deck = mat(0xd39a58, .62, { t: ['wood', 2.6, .8] }), wheel = mat(0xff9a3c, .42), pack = mat(0x35575d, .82, { t: ['nylon', 5, 1] });

// his avatar, projected from the front: 250 px of the picture is one unit of the head
const blink = { value: 0 }, face = lit(new THREE.MeshStandardMaterial({ color: 0xc99582, roughness: .72 }), 'face', { wrap: ['skin', .85, .6], uniforms: { uBlink: blink }, fhead: 'uniform sampler2D uFace; uniform float uBlink;', frag: /* glsl */`
  { vec2 px = vec2(368. - vO.z * 250., 315. - vO.y * 250.); float on = smoothstep(.0, .30, normalize(vON).x) * step(0., vO.x); vec2 uv = vec2((px.x - 138.) / 460., 1. - (px.y - 40.) / 570.); vec3 f = texture2D(uFace, uv).rgb * (.90 + .10 * pC * 2.);
    float k = abs(px.x - 365.) - 88.; vec2 e = vec2(k / 50., (px.y - 320.) / 38.); float inside = smoothstep(1.06, .98, length(e)), lid = 280. + uBlink * 74. - e.x * e.x * 10. * (1. - 2. * uBlink);
    vec3 shut = texture2D(uFace, vec2(uv.x, 1. - (362. - 40.) / 570.)).rgb * .93; f = mix(f, mix(shut, vec3(.018, .012, .012), smoothstep(5., 2.5, abs(px.y - lid))), inside * smoothstep(1., -1., px.y - lid - 2.) * step(.02, uBlink));
    diffuseColor.rgb = mix(diffuseColor.rgb, f, on); if (inside > .5 && px.y > lid && on > .5) pR = .96; else pR = mix(pR, .62, on); pN *= 1. - .6 * on; }` });

function limb(len, r0, r1, m, bulge = 0) { // a tapered tube with round ends, from the origin up +y
  const p = [], n = 5; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI / 2; p.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0)); }
  for (let i = 1; i < 6; i++) { const t = i / 6; p.push(new THREE.Vector2(mix(r0, r1, t) + bulge * Math.sin(Math.PI * Math.min(1, t * 1.5)), t * len)); }
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; p.push(new THREE.Vector2(Math.max(.0001, Math.cos(a) * r1), len + Math.sin(a) * r1)); }
  const g = new THREE.Mesh(new THREE.LatheGeometry(p, 24), m); g.castShadow = true; return g;
}
function loft(rings, m, seg = 18) { // [y, half width x, half width z, shift x, squareness]
  const pos = [], ix = []; rings.forEach(([y, a, b, ox = 0, sq = 2.4]) => { for (let i = 0; i <= seg; i++) { const t = i / seg * 6.2832, c = Math.cos(t), s = Math.sin(t), f = v => Math.sign(v) * Math.pow(Math.abs(v), 2 / sq); pos.push(ox + f(c) * a, y, f(s) * b); } });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i; ix.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.castShadow = true; return o;
}
class RoundedBox extends THREE.ExtrudeGeometry { constructor(x, y, z, r) { const s = new THREE.Shape(), a = z / 2 - r, b = y / 2 - r; s.absarc(a, b, r * .8, 0, 1.5708); s.absarc(-a, b, r * .8, 1.5708, 3.1416); s.absarc(-a, -b, r * .8, 3.1416, 4.7124); s.absarc(a, -b, r * .8, 4.7124, 6.2832); super(s, { depth: x - r * .6, bevelEnabled: true, bevelSize: r * .3, bevelThickness: r * .3, bevelSegments: 2, curveSegments: 4 }); this.translate(0, 0, -x / 2); this.rotateY(Math.PI / 2); } }
const q1 = new THREE.Quaternion(), d1 = V();
const aim = (o, a, b) => { o.position.copy(a); d1.subVectors(b, a).normalize(); o.quaternion.setFromUnitVectors(UP, d1); };
function bendTo(a, c, l1, l2, pole, out) { // two bones, one joint
  const d = V().subVectors(c, a), L = Math.min(d.length(), (l1 + l2) * .999); d.normalize(); c.copy(a).addScaledVector(d, L);
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = V().copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return out.copy(a).addScaledVector(d, x).addScaledVector(p, h);
}

export function makeRider(fine = true) {
  const root = new THREE.Group(), lean = new THREE.Group(), board = new THREE.Group(), body = new THREE.Group(); root.add(lean); lean.add(board, body);
  // board
  const s = new THREE.Shape(); const w = .125, l = .52; s.moveTo(-w * .7, -l); s.quadraticCurveTo(0, -l - .09, w * .7, -l); s.bezierCurveTo(w * 1.15, -l * .6, w, -.1, w * .96, 0); s.bezierCurveTo(w, .1, w * 1.15, l * .6, w * .6, l); s.quadraticCurveTo(0, l + .13, -w * .6, l); s.bezierCurveTo(-w * 1.15, l * .6, -w, .1, -w * .96, 0); s.bezierCurveTo(-w, -.1, -w * 1.15, -l * .6, -w * .7, -l);
  const dg = new THREE.ExtrudeGeometry(s, { depth: .014, bevelEnabled: true, bevelSize: .006, bevelThickness: .004, bevelSegments: 2, curveSegments: 10 }); dg.rotateX(-Math.PI / 2); const dk = new THREE.Mesh(dg, [grip, deck]); dk.position.y = .115; dk.castShadow = true; board.add(dk);
  const wheels = []; for (const z of [-.36, .36]) { const ax = new THREE.Mesh(new THREE.BoxGeometry(.2, .03, .05), metal); ax.position.set(0, .07, z); board.add(ax); for (const x of [-.115, .115]) { const g = new THREE.CylinderGeometry(.036, .036, .045, 14); g.rotateZ(Math.PI / 2); const m = new THREE.Mesh(g, wheel); m.position.set(x, .037, z); m.castShadow = true; board.add(m); wheels.push(m); } }
  // light strips under the deck, so the road glows with you at night
  const led = neon('#ff7a2e', 1.2, 7, 'l'), LED = []; for (const x of [-.098, .098]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.012, .012, .62), led); m.position.set(x, .104, 0); board.add(m); LED.push(m); } const under = new THREE.PointLight(0xff7a2e, 0, 2.6, 1.8); under.position.set(0, .07, 0); board.add(under);
  // skeleton: the clothes are one continuous sculpt, bent by these bones
  const B = LEN, two = f => [f(), f()], bone = () => new THREE.Bone(), hips = bone(), chest = bone(), sleeve = two(bone), fore = two(bone), thigh = two(bone), calf = two(bone), bones = [hips, chest, ...sleeve, ...fore, ...thigh, ...calf];
  const hand = [1, -1].map(q => { // palm, four fingers and a thumb, thin along z
    const h = new THREE.Group(), t = new THREE.Group(); t.rotation.y = .67; t.scale.setScalar(1.14); h.add(t); t.add(loft([[-.030, .001, .001], [-.028, .026, .021], [-.010, .026, .019], [.020, .035, .019], [.058, .041, .017], [.074, .036, .013], [.078, .001, .001]], skin, 18));
    [[-.029, .038, .12], [-.0105, .048, .03], [.0085, .050, -.04], [.027, .041, -.13]].forEach(([x, l, a]) => { const f = limb(l * .54, .0118, .0108, skin), e = limb(l * .52, .0108, .0094, skin); e.position.y = l * .54; f.add(e); f.position.set(x * q, .068, 0); f.rotation.z = a * q * .8; t.add(f); (h.userData.f ||= []).push([f, e]); });
    const th = limb(.042, .0140, .0112, skin); th.position.set(-.030 * q, .022, .004); th.rotation.z = .85 * q; t.add(th); return h; });
  const upG = bake('up', fine), soG = bake('sole', fine), solid = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; }, shoe = two(() => { const g = new THREE.Group(), i = new THREE.Group(); i.position.y = .006; g.add(i); i.add(solid(upG, cream), solid(soG, dark)); [[.052, .098, .030], [.036, .109, .030], [.020, .121, .029], [.004, .134, .027]].forEach(([x, y, w]) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(.0052, w * 2, 4, 8), cloth); m.position.set(x, y, 0); m.rotation.x = Math.PI / 2; i.add(m); }); const tab = new THREE.Mesh(new RoundedBox(.012, .060, .030, .006), cloth); tab.position.set(-.122, .085, 0); tab.rotation.z = -.10; i.add(tab); return g; });
  // backpack, with shoulder straps and a chest strap
  const bagM = solid(bake('bag', fine), pack), sway = { y: 0, v: 0, x: 0, t: 0 }; chest.add(bagM); const buckle = (p, u, w) => { const g = new THREE.Group(), b = new THREE.Mesh(new RoundedBox(.030, .042, w, .008), dark), c = new THREE.Mesh(new RoundedBox(.034, .024, w * .42, .006), metal); g.add(b, c); g.position.set(p[0] + u[0] * .012, p[1] + u[1] * .012, p[2] + u[2] * .012); g.quaternion.setFromUnitVectors(V(1, 0, 0), V(...u)); g.traverse(o => o.castShadow = true); return g; };
  for (const z of [-1, 1]) { const s = strap([[-.19, .40, z * .080], [-.11, .47, z * .090], [-.04, .51, z * .100], [.05, .47, z * .108], [.13, .36, z * .118], [.14, .23, z * .128], [.09, .12, z * .160], [-.03, .08, z * .175], [-.10, .09, z * .135], [-.13, .10, z * .085]], .021, .009, pack); chest.add(s); }
  const cs = strap([[.14, .315, -.118], [.15, .312, 0], [.14, .315, .118]], .0095, .012, dark); chest.add(cs); { const a = cs.userData.at(.5); chest.add(buckle(a[0], a[1], .034)); }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.076, .021, 14, 40), cloth); collar.rotation.set(Math.PI / 2, .08, 0); collar.position.set(.003, .521, 0); collar.scale.set(1, 1.04, 1.15); collar.castShadow = true; chest.add(collar);
  // cut the clothes in the rest pose, then hand them to the bones
  const orient = (() => { const x = V(), y = V(), z = V(), m = new THREE.Matrix4(); return (o, a, b, side) => { y.subVectors(b, a).normalize(); x.copy(side).addScaledVector(y, -side.dot(y)); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); z.crossVectors(x, y); m.makeBasis(x, y, z); o.quaternion.setFromRotationMatrix(m); o.position.copy(a); }; })();
  const W = p => V(...p), EL = z => V(-.6, -.5, z * .25), KN = z => V(1, .1, z * .2);
  REST.arm.forEach((A, i) => { orient(sleeve[i], W(A.sh), W(A.el), EL(A.s)); orient(fore[i], W(A.el), W(A.wr), EL(A.s)); }); REST.leg.forEach((G, i) => { orient(thigh[i], W(G.hp), W(G.kn), KN(G.s)); orient(calf[i], W(G.kn), W(G.an), KN(G.s)); });
  bones.forEach(b => b.updateMatrixWorld(true)); const skeleton = new THREE.Skeleton(bones), suit = dress(bones, { cloth, pants }, fine); suit.children.forEach(m => m.bind(skeleton, new THREE.Matrix4()));
  const head = new THREE.Group(), me = makeHead({ mat, skin, face, blink, skin2: mat(0xc99582, .74, { t: ['skin', .85, .5] }), glint: new THREE.MeshBasicMaterial({ color: 0xffffff }), seam: mat(0x4f0f19, .8) }); me.root.scale.setScalar(.150); me.root.position.set(.008, .040, 0); head.add(me.root); const neck = limb(.11, .064, .064, skin); neck.position.set(-.012, -.135, 0); head.add(neck);
  body.add(...bones, suit, head, ...hand, ...shoe);
  const S = { crouch: 0, slide: 0, lean: 0, yaw: 0, tuck: 0, spin: 0, hi: 0, wave: 0, eye: null }, hip = V(), k = V(), a = V(), b = V(), sh = V(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qy = new THREE.Quaternion();
  root.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return {
    root, S, board, under,
    pose(t, v) {
      const { crouch: c, slide: sl, tuck: tk } = S, pk = S.push || 0, side = Math.sign(S.lean || 1), n = Math.sin(t * 2.1) * .008 + Math.sin(t * 13) * .0025 * v / 20;
      lean.rotation.set(0, S.turn || 0, -S.lean); lean.position.y = S.air || 0; board.rotation.y = body.rotation.y = S.yaw; S.spin -= v * .4; for (const w of wheels) w.rotation.x = S.spin;
      const H = mix(mix(.86, .70, c), .52, Math.max(tk, sl * .75)) + n; hip.set(mix(-.07, -.16, Math.max(c, tk)) - sl * .10, .13 + H * .93 - .03, .05 + tk * .06 + sl * .02 - pk * .10); if (pk) { hip.x += pk * .10; hip.y -= pk * (.035 + .03 * Math.sin((S.stride || 0) * 6.283)); }
      { const h = Math.min(.05, Math.max(.001, t - sway.t)); sway.t = t; const y = hip.y + (S.air || 0); if (Math.abs(y - sway.y) > .5) sway.y = y; for (let q = 0; q < 3; q++) { sway.v += ((y - sway.y) * 210 - sway.v * 13) * h / 3; sway.y += sway.v * h / 3; } const o = clamp(sway.y - y, -.032, .032); bagM.position.y = o; bagM.rotation.z = o * 2.2; } // the backpack hangs on a spring
      const fw = mix(mix(.16, .42, c), 1.02, tk) + sl * .28 + pk * .22, hi = S.hi, tw = mix(mix(mix(.45, .95, tk) - sl * .3, 1.15 + Math.sin((S.stride || 0) * 6.283) * .22, pk), -.95, hi); // forward fold, and twist toward the road
      qa.setFromAxisAngle(V(0, 0, 1), -fw * (1 - .55 * tk)); qb.setFromAxisAngle(V(1, 0, 0), -tk * .62 + .06 - sl * .05); qy.setFromAxisAngle(UP, tw); chest.quaternion.copy(qb).multiply(qa).multiply(qy); chest.position.copy(hip); hips.position.copy(hip); hips.quaternion.setFromEuler(new THREE.Euler(0, tw * .30, -fw * .42 * (1 - .4 * tk), 'YZX'));
      head.position.set(.004, .652, 0).applyQuaternion(chest.quaternion).add(hip); let yaw = Math.PI / 2 - .12 - S.yaw * .85, pit = -.05 + tk * .10;
      if (S.eye && hi > .001) { k.copy(S.eye); body.worldToLocal(k).sub(head.position); yaw = mix(yaw, clamp(Math.atan2(-k.z, k.x), -2.35, 1.6), hi); pit = mix(pit, Math.atan2(k.y, Math.hypot(k.x, k.z)) * .7 + Math.sin(t * 1.3) * .03, hi); }
      pit += (S.nod || 0) * Math.sin(t * 10) * .13;
      q1.setFromEuler(new THREE.Euler(0, yaw, 0)); head.quaternion.copy(q1).multiply(qa.setFromEuler(new THREE.Euler(Math.sin(t * 1.1) * .05 * hi, 0, pit)));
      const bt = (t * .27) % 1; me.look(t, { blink: Math.max(0, 1 - Math.abs(bt - .5) * 60), glad: hi, wink: 0 });
      const feet = [V(.012, .142, -.29), V(.004, .142, .30)];
      // pushing off: the back foot steps down beside the board, sweeps back along the road and swings home
      const pu = S.push || 0, u = S.stride || 0; let toe = 0; if (pu > .001) { const down = smooth(0, .24, u) * (1 - smooth(.62, .98, u)), sweep = clamp((u - .16) / .50, 0, 1), F = V(.235, .150, .02).lerp(V(.235, .030, mix(-.34, .60, sweep)), down); F.y += Math.sin(clamp((u - .60) / .40, 0, 1) * Math.PI) * .16 + Math.sin(clamp(u / .24, 0, 1) * Math.PI) * .05; toe = smooth(.42, .64, u) * (1 - smooth(.66, .95, u)) * .75; feet[1].lerp(F, pu * Math.max(down, .0) + pu * (1 - Math.max(down, 0)) * .35 * Math.sin(u * Math.PI)); }
      feet.forEach((f, i) => {
        const z = i ? 1 : -1; shoe[i].position.copy(f); shoe[i].rotation.set(0, mix(i ? -.12 : .42, i ? 1.5 : 1.05, pu), i ? -toe * pu : 0, 'YXZ'); a.set(.01, -.02, z * .092).applyQuaternion(hips.quaternion).add(hip); b.copy(f).add(V(-.052, .110, 0)); const an = b.clone();
        const kp = V(1, .1, z * .32 + (i ? -.35 : 0) * c); bendTo(a, an, B.th, B.ca, kp, k); orient(thigh[i], a, k, kp); orient(calf[i], k, an, kp);
        sh.set(...REST.arm[i].sh).applyQuaternion(chest.quaternion).add(hip);
        const wv = Math.sin(t * 1.7 + i * 2) * .03, free = i ? V(-.10 + S.lean * .25, 1.18 + wv, .72) : V(.26, 1.02 - wv, -.70), tuck = i ? V(-.30, .92, .42) : V(-.26, .90, .20), rest = i ? V(-.02, .86, .44) : V(.22, .84, -.36), down = side > 0 == !i ? V(.46, .16, i ? .3 : -.34) : V(-.2, 1.30, i ? .74 : -.72);
        const h = rest.lerp(free, clamp(c * 1.5 + v / 26, 0, 1)).lerp(tuck, tk).lerp(down, sl); if (pk) h.lerp(V(.10 + (i ? 1 : -1) * Math.sin((S.stride || 0) * 6.283) * .10, .98, z * .40 - .10 + (i ? -1 : 1) * Math.sin((S.stride || 0) * 6.283) * .30), pk * (1 - S.wave)); if (i) h.lerp(V(.10, .33, .19 + Math.sin(t * 7) * .10).applyAxisAngle(UP, tw).add(sh), S.wave); const ep = EL(z).applyAxisAngle(UP, tw * .6); if (i && S.wave > .001) ep.lerp(V(.05, -1, .55).applyAxisAngle(UP, tw), Math.min(1, S.wave * 1.4)).normalize(); bendTo(sh, h, B.ua, B.fa, ep, k); orient(sleeve[i], sh, k, ep); orient(fore[i], k, h, ep); aim(hand[i], h, V().copy(h).multiplyScalar(2).sub(k)); { const open = i ? S.wave : 0, curl = mix(.34 + .16 * Math.sin(t * .9 + i * 2) + .35 * tk + pk * .3, .05, open); hand[i].userData.f.forEach(([p, d], q) => { const w = open * Math.sin(t * 7 + q * .5) * .05; p.rotation.x = .10 + curl * (.55 + q * .10) + w; d.rotation.x = .10 + curl * (.95 + q * .12); }); }
      });
    }
  };
}
