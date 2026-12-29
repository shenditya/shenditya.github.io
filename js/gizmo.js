// Three arrows on the thing you picked up, as in any 3D editor: red is X, green is Y (up), blue is Z.
import * as THREE from 'three';
const V = `varying vec3 n; void main() { n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`,
  F = `uniform vec3 c, eye; uniform float a, hot; varying vec3 n; void main() { vec3 N = normalize(n); float d = .5 + .5 * dot(N, normalize(vec3(.4, .9, .3))), f = pow(1. - abs(dot(N, eye)), 2.); vec3 k = c * (.72 + .42 * d) + f * .28 + pow(max(d, 0.), 14.) * .5; gl_FragColor = vec4(mix(k, vec3(1.), hot * .35), a); }`;
export function makeGizmo(renderer) {
  const scene = new THREE.Scene(), eye = new THREE.Vector3(), mat = hex => { const c = new THREE.Color(); c.setStyle(hex, THREE.LinearSRGBColorSpace); return new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, transparent: true, uniforms: { c: { value: new THREE.Vector3(c.r, c.g, c.b) }, eye: { value: eye }, a: { value: 1 }, hot: { value: 0 } } }); };
  const shaft = new THREE.CapsuleGeometry(.036, .62, 6, 14).translate(0, .42, 0), tip = new THREE.LatheGeometry([[0, .72], [.10, .72], [.135, .745], [.13, .79], [.03, 1.0], [0, 1.02]].map(p => new THREE.Vector2(...p)), 24);
  const arrows = { x: '#f0174f', y: '#22b84a', z: '#1f7bff' }, dir = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }, UP = new THREE.Vector3(0, 1, 0), g = {}, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (const k in arrows) { const m = mat(arrows[k]), o = g[k] = new THREE.Group(); o.add(new THREE.Mesh(shaft, m), new THREE.Mesh(tip, m)); o.mat = m; o.s = 1; scene.add(o); }
  // a thread down to whatever is below, so you can see where it hangs
  const dm = mat('#ffffff'), thread = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, .5, 0), dm), ring = new THREE.Mesh(new THREE.TorusGeometry(1, .16, 10, 32).rotateX(Math.PI / 2), dm); scene.add(thread, ring);
  const seg = []; const api = {
    dir, on: false, hot: null, sign: k => g[k].s,
    // c: middle of the thing, e: half its size, low and floor: its underside and what is below it, u: world units per pixel
    place(c, e, low, floor, u, Z, active) { eye.copy(Z); const L = (innerWidth < 860 ? 66 : 74) * u; seg.length = 0; for (const k in g) { const o = g[k], d = dir[k]; o.s = k === 'y' || Z.dot(d) >= -.05 ? 1 : -1; v.copy(d).multiplyScalar(o.s); o.quaternion.setFromUnitVectors(UP, v); o.position.copy(c).addScaledVector(v, e[k] * .75); o.scale.setScalar(L); const q = o.mat.uniforms; q.hot.value += ((active === k || !active && api.hot === k ? 1 : 0) - q.hot.value) * .3; q.a.value += ((active && active !== k ? .18 : 1) - q.a.value) * .3; seg.push([k, o.position.clone(), o.position.clone().addScaledVector(v, L)]); }
      const h = low - floor; thread.visible = ring.visible = h > .04; if (h > .04) { thread.position.set(c.x, floor, c.z); thread.scale.set(1.3 * u, h, 1.3 * u); ring.position.set(c.x, floor + .02, c.z); ring.scale.setScalar(9 * u); } },
    // which arrow is under the pointer
    at(x, y, cam, W, H, r) { if (!api.on) return null; let best = null, bd = r; for (const [k, a, b] of seg) { v.copy(a).project(cam); w.copy(b).project(cam); const ax = (v.x + 1) / 2 * W, ay = (1 - v.y) / 2 * H, bx = (w.x + 1) / 2 * W - ax, by = (1 - w.y) / 2 * H - ay, t = Math.min(1.08, Math.max(.22, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by + 1e-6))), d = Math.hypot(x - ax - bx * t, y - ay - by * t); if (d < bd) { bd = d; best = k; } } return best; },
    draw(cam) { if (!api.on) return; const l = cam.layers.mask, ac = renderer.autoClear; cam.layers.set(0); renderer.autoClear = false; renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(scene, cam); renderer.autoClear = ac; cam.layers.mask = l; }
  }; return api;
}
