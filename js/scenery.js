// Everything that stands still: land, road, trees, houses, boards.
import * as THREE from 'three';
import { S0, S1, FINISH, STOPS, at, beside, height, nearest, sAtZ, noise, fbm, rng, mix, smooth, clamp, xRoad, cosAt, Z_END, Z_TOP } from './path.js';
import { U, GLSL, PIC, lit, L as layer } from './fx.js';
const pbr = (color, set, scale, depth = 1, o = {}, x = {}) => lit(new THREE.MeshStandardMaterial({ color, roughness: .8, metalness: 0, ...o }), 'pbr', { wrap: [set, scale, depth], ...x });

const C = (...c) => new THREE.Color(...c);
export const LAMPS = [];
const lampAt = (x, y, z) => { let v = 0; for (const l of LAMPS) { const q = (l.x - x) ** 2 + (l.z - z) ** 2; if (q < 900) v += 1 / (1 + q / 26) * Math.max(0, 1 - q / 900); } return Math.min(v, 1.4); };
const LAMPGLOW = 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.9,1.12,.50) * vLamp * uNight;';

function grid(rows, cols, fn, attrs) {
  const n = rows * cols, pos = new Float32Array(n * 3), ex = Object.fromEntries(attrs.map(a => [a, new Float32Array(n)]));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * cols + i, v = fn(j, i); pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; for (const a of attrs) ex[a][k] = v[a]; }
  return { pos, ex };
}

export function makeLand(quality) {
  const off = []; for (let d = 0; d < 1700;) { off.push(d); d += d < 5 ? 4.7 : d < 9 ? 1.6 : d < 30 ? 3.2 : d < 190 ? 8.5 : d < 420 ? 26 : 95; }
  const cols = [...off.slice(1).filter(d => d < 330).reverse().map(d => -d), ...off], dz = quality ? 4 : 5.5;
  const rows = Math.ceil((Z_TOP + 160 - (Z_END - 420)) / dz) + 1, W = cols.length;
  const { pos, ex } = grid(rows, W, (j, i) => {
    const z = Z_TOP + 160 - j * dz, o = cols[i], x = xRoad(z) + o * mix(1 / cosAt(z), 1, smooth(30, 160, Math.abs(o)));
    const y = height(x, z), near = Math.abs(o) < 60, q = near ? nearest(x, z) : { d: 60 * Math.sign(o), s: sAtZ(z) }, c = at(q.s, {}); return { x, y, z, aRoad: Math.abs(q.d), aS: q.s + (x - c.x) * Math.sin(c.h) - (z - c.z) * Math.cos(c.h), aD: q.d };
  }, ['aRoad', 'aS', 'aD']);
  const nor = new Float32Array(pos.length), P = (k, c) => pos[k * 3 + c];
  for (let j = 0; j < rows; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, l = i ? k - 1 : k, r = i < W - 1 ? k + 1 : k, u = j ? k - W : k, d = j < rows - 1 ? k + W : k;
    const ax = P(r, 0) - P(l, 0), ay = P(r, 1) - P(l, 1), az = P(r, 2) - P(l, 2), bx = P(u, 0) - P(d, 0), by = P(u, 1) - P(d, 1), bz = P(u, 2) - P(d, 2);
    let x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax; const m = Math.hypot(x, y, z) || 1; nor[k * 3] = x / m; nor[k * 3 + 1] = y / m; nor[k * 3 + 2] = z / m;
  }
  const A = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), aRoad: new THREE.BufferAttribute(ex.aRoad, 1), aS: new THREE.BufferAttribute(ex.aS, 1), aD: new THREE.BufferAttribute(ex.aD, 1) };
  const m = lit(new THREE.MeshStandardMaterial({ color: 0xffffff }), 'land', { surf: true,
    vars: 'varying vec3 vW, vN2; varying vec3 vA;', vhead: 'attribute float aRoad, aS, aD;', vert: 'vW = position; vN2 = normal; vA = vec3(aRoad, aS, aD);', bake: 'vA.yz',
    frag: /* glsl */`
      vec2 p = vW.xz; float a = texture2D(uNoise, p * .0031).r, b = texture2D(uNoise, p * .021).r, c = texture2D(uNoise, p * .13).r, e = texture2D(uNoise, p * .7).g;
      float up = normalize(vN2).y; vec3 grass = mix(vec3(.150,.170,.032), vec3(.400,.290,.075), smoothstep(.35, .68, a * .6 + b * .4)); grass *= .80 + .45 * c;
      vec3 soil = mix(vec3(.26,.135,.070), vec3(.17,.10,.065), b) * (.85 + .3 * c), rock = mix(vec3(.20,.165,.14), vec3(.32,.255,.205), c) * (.7 + .6 * b);
      vec3 sand = vec3(.62,.46,.31) * (.82 + .3 * c);
      // scanned ground at two sizes so the repeat never shows, rock on the steep parts, gravel by the road, sand by the sea
      vec3 N0 = normalize(vN2); vec2 dx = dFdx(p), dy = dFdy(p); mat2 tw = mat2(.8, .6, -.6, .8);
      Surf g1 = surfG(${layer('ground')}, p * .36, dx * .36, dy * .36), g2 = surfG(${layer('ground')}, tw * p * .085, tw * dx * .085, tw * dy * .085), S = blend(g1, g2, .42); S.n = g1.n * 1.0 + (g2.n * tw) * .9;
      vec3 det = S.c / vec3(.345,.321,.115); det = mix(vec3(dot(det, vec3(.4,.5,.1))), det, .45);
      float wSoil = smoothstep(.60, .74, b + (1. - up) * .5) * .75, wRock = smoothstep(.88, .70, up + (b - .5) * .20); vec3 col = mix(grass, soil, wSoil) * det;
      if (wRock > .01) { vec3 q = vW * .16, qx = dFdx(vW) * .16, qy = dFdy(vW) * .16; float k = smoothstep(.35, .65, abs(N0.x) / (abs(N0.x) + abs(N0.z) + 1e-3)); Surf a1 = surfG(${layer('rock')}, q.xy, qx.xy, qy.xy), a2 = surfG(${layer('rock')}, q.zy, qx.zy, qy.zy), R = blend(a1, a2, k); R.n = vec2(mix(a1.n.x, 0., k), mix(0., a2.n.x, k)) * 1.6; col = mix(col, rock * R.c / .272, wRock); S = blend(S, R, wRock); }
      float hill = smoothstep(18., 34., vA.x) * smoothstep(7., 14., vW.y) * smoothstep(.45, .53, texture2D(uNoise, p * .0017 + .37).r) * smoothstep(.62, .84, up);
      float y = vW.y / 1.9 + (b - .5) * .5, f = fract(y), aa = fwidth(y) * 1.2, id = floor(y);
      vec3 paddy = mix(vec3(.16,.29,.045), vec3(.36,.36,.08), fract(sin(id * 12.7) * 43.7)) * (.8 + .4 * c); paddy = mix(paddy, vec3(.40,.36,.33), step(.72, fract(sin(id * 7.1) * 91.3)) * .7);
      float ris = smoothstep(.70 - aa, .74, f) * (1. - smoothstep(.97, 1. + aa * .1, f)); col = mix(col, mix(paddy, vec3(.085,.10,.030), ris * clamp(1.4 - aa * 1.5, 0., 1.)) * mix(vec3(1.), det, .7), hill);
      float wSand = smoothstep(4.6, 2.0, vW.y + (b - .5) * 2.4), wet = smoothstep(.95, .12, vW.y); if (wSand > .01) { Surf a1 = surfG(${layer('sand')}, p * .30, dx * .30, dy * .30); col = mix(col, sand * a1.c * 2., wSand); S = blend(S, a1, wSand); }
      float verge = smoothstep(8.2, 5.4, vA.x + (c - .5) * 3.6); if (verge > .01) { Surf a1 = surfG(${layer('asphalt')}, p * 1.05, dx * 1.05, dy * 1.05); a1.n *= 1.3; col = mix(col, mix(soil, vec3(.36,.30,.24), .5) * (.35 + a1.c * 9.), verge); S = blend(S, a1, verge); }
      col = mix(col, col * vec3(.50,.47,.48), wet * wSand); pR = mix(S.r, .22, wet * wSand * .85); pA = S.ao; pN = vec3(S.n.x, 0., S.n.y); diffuseColor.rgb = col * mix(1., .7 + .6 * c, .5);`,
    bend: 'normal = normalize(normal + mat3(viewMatrix) * pN * 1.05);'
  });
  const g = new THREE.Group(), step = 48;
  for (let r = 0; r < rows - 1; r += step) {
    const e = Math.min(rows - 1, r + step), ix = new Uint32Array((e - r) * (W - 1) * 6); let q = 0;
    for (let j = r; j < e; j++) for (let i = 0; i < W - 1; i++) { const k = j * W + i; ix[q++] = k; ix[q++] = k + 1; ix[q++] = k + W; ix[q++] = k + 1; ix[q++] = k + W + 1; ix[q++] = k + W; }
    const geo = new THREE.BufferGeometry(); for (const k in A) geo.setAttribute(k, A[k]); geo.setIndex(new THREE.BufferAttribute(ix, 1));
    const z0 = Z_TOP + 160 - r * dz, z1 = Z_TOP + 160 - e * dz; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(620, 60, (z0 + z1) / 2), 1150);
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.renderOrder = 3; g.add(mesh); // drawn after everything that hides it
  }
  // the volcano, far off on the right
  const vg = new THREE.PlaneGeometry(5200, 5200, 96, 96); vg.rotateX(-Math.PI / 2); const vp = vg.attributes.position;
  for (let i = 0; i < vp.count; i++) { const x = vp.getX(i), z = vp.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), rid = noise(a * 5 + 20, r / 900) + noise(a * 13 + 60, r / 500) * .5; let h = 1180 * Math.exp(-r / 780) + 160 * Math.exp(-((r / 1500) ** 2)); h = Math.min(h, 1010 + rid * 40) + (rid - .75) * 170 * smooth(80, 700, r) * smooth(2400, 1200, r); vp.setY(i, h - 30 - smooth(1900, 2600, r) * 120); }
  vg.computeVertexNormals(); const vol = new THREE.Mesh(vg, lit(new THREE.MeshLambertMaterial({ color: 0x3d4a3a }), 'vol')); vol.position.set(2150, 0, Z_END - 1500); g.add(vol);
  return g;
}

// a strip that follows the road; prof = [[metres right, metres up], ...]
function strip(prof, a, b, step, lamp) {
  const rows = Math.floor((b - a) / step) + 1, W = prof.length, pos = [], uv = [], lm = [], ix = [];
  for (let j = 0; j < rows; j++) { const s = a + j * step; for (let i = 0; i < W; i++) { const p = beside(s, prof[i][0], prof[i][1]); pos.push(p.x, p.y, p.z); uv.push(prof[i][0] + prof[i][1], s); if (lamp) lm.push(lampAt(p.x, p.y, p.z)); if (j < rows - 1 && i < W - 1) { const k = j * W + i; ix.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (lamp) g.setAttribute('aLamp', new THREE.Float32BufferAttribute(lm, 1)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

export function makeRoad() {
  const g = new THREE.Group(), end = FINISH + 34;
  const L = { fhead2: 'float gPud = 0., gWet = 0.; uniform float uFine;', vars: 'varying vec2 vR; varying float vLamp;', vhead: 'attribute float aLamp;', vert: 'vR = uv; vLamp = aLamp;', bake: 'vR.yx' };
  const road = new THREE.Mesh(strip([[-4.5, 0], [-2.2, .035], [0, .05], [2.2, .035], [4.5, 0]], S0, end, 2, 1), lit(new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0 }), 'road', { surf: true,
    ...L, fhead: L.fhead2, frag: /* glsl */`
      // parallax mapping: walk down the view ray through the relief, so stones and cracks have real depth close by
      vec2 rR = vR; float pd = length(vRay); if (pd < 15. && uFine > .5) { vec3 V = normalize(vViewPosition), N = normalize(vNormal), px3 = dFdx(-vViewPosition), py3 = dFdy(-vViewPosition), r1 = cross(py3, N), r2 = cross(N, px3); float det = dot(px3, r1); vec2 ux = dFdx(vR), uy = dFdy(vR);
        vec2 sl = vec2(dot(V, r1 * ux.x + r2 * uy.x), dot(V, r1 * ux.y + r2 * uy.y)) / det / max(dot(N, V), .24) * .030 * smoothstep(15., 5., pd); float last = 0.; vec2 st = sl / 7.;
        for (float i = 1.; i <= 7.; i++) { vec4 q = textureGrad(tC, vec3((vR - st * i) * 1.55, ${layer('asphalt')}), ux * 1.55, uy * 1.55); float dp = clamp((.62 - dot(q.rgb, vec3(.34))) * 1.5 + (1. - q.a) * .7, 0., 1.), t = i / 7.; if (t >= dp) { float b = dp - t, c = last; rR = vR - st * (i - clamp(-b / max(c - b, 1e-3), 0., 1.)); break; } last = dp - t; rR = vR - st * i; } }
      Surf s1 = surfG(${layer('asphalt')}, rR * 1.55, dFdx(vR) * 1.55, dFdy(vR) * 1.55), s2 = surf(${layer('asphalt')}, mat2(.8,.6,-.6,.8) * rR * .53), S = blend(s1, s2, .30); S.n = s1.n * .9 + s2.n * .28;
      float n1 = texture2D(uNoise, rR * .045).r, n2 = texture2D(uNoise, rR * .55).r, n3 = texture2D(uNoise, vec2(rR.x * .22, rR.y * .012)).r, n4 = texture2D(uNoise, rR * .021 + .4).r;
      vec3 col = S.c * vec3(1.16,1.06,1.06) * (.62 + .72 * n1); float track = smoothstep(.62, .12, abs(abs(rR.x) - 1.7)) * n3 * 1.5; col *= 1. - .22 * track;
      float patchy = smoothstep(.652, .660, n3); col = mix(col, col * .42 + .012, patchy); // newer tar
      float px = fwidth(vR.x), crack = smoothstep(.0055 + px * .16, .0, abs(n4 - .5)) * smoothstep(.50, .60, n1) + smoothstep(.0045 + px * .16, .0, abs(texture2D(uNoise, rR * .05 + .7).r - .47)) * smoothstep(.54, .62, n3); crack = clamp(crack, 0., 1.) * smoothstep(.12, .03, px); col *= 1. - .78 * crack;
      float edge = smoothstep(.075 + px, .06, abs(abs(rR.x) - 4.05)), dash = smoothstep(.075 + px, .06, abs(rR.x)) * step(fract(rR.y / 9.), .45), worn = smoothstep(.26, .46, n2 * .7 + n1 * .3 + (S.r - .75) * .9), paint = max(edge, dash) * worn * (1. - crack) * .94;
      col = mix(col, vec3(.66,.60,.52) * (.80 + .3 * S.ao), paint);
      // it has rained: puddles lie in the wheel tracks and hollows, with a damp edge around them
      float low = texture2D(uNoise, rR * vec2(.085, .030) + .21).r * .72 + texture2D(uNoise, rR * vec2(.31, .14) + .63).r * .28 + smoothstep(1.1, .1, abs(abs(rR.x) - 1.8)) * .035 + (S.r - .75) * .05; gPud = smoothstep(.560, .585, low) * smoothstep(4.5, 3.9, abs(rR.x)); gWet = smoothstep(.47, .575, low);
      col *= mix(1., .50, gWet * .9); diffuseColor.rgb = col; pR = mix(max(mix(S.r - .06 * track - .05 * patchy, .66, paint), .62), .52, gWet); pA = S.ao * (1. - .6 * crack); pN = vec3(S.n * mix(.80, .35, max(paint, patchy)) * (1. - gPud * .97) * (1. - gWet * .35), 0.); pA = mix(pA, 1., gPud);`,
    bend: 'normal = alongUV(normal, -vViewPosition, vR, pN.xy);',
    post: /* glsl */`
      { float far = length(vRay); vec3 V = -vRay / far, W = cameraPosition + vRay, up = inverseTransformDirection(normalize(vNormal), viewMatrix), grain = inverseTransformDirection(normal, viewMatrix) - up;
        vec2 rp = texture2D(uNoise, W.xz * .22 + uTime * vec2(.013, .009)).ba * 2. - 1.; vec3 N1 = normalize(up + vec3(rp.x, 0., rp.y) * .022 * gPud); float nv = max(dot(up, V), 0.), fre = .05 + .95 * pow(1. - nv, 4.2);
        vec3 R = reflect(-V, N1); R.y = max(R.y, .02); vec3 far1 = skyBase(normalize(R)), sharp = far1, soft = far1; vec4 k = uRoadM * vec4(W, 1.); vec2 uv = k.xy / k.w;
        float ok = uRoadK * smoothstep(75., 38., far) * smoothstep(0., .03, uv.x) * smoothstep(1., .97, uv.x) * smoothstep(0., .03, uv.y) * smoothstep(1., .97, uv.y);
        if (ok > .001) { vec2 b = rp * .010 * gPud + grain.xz * .05; sharp = mix(sharp, min(textureLod(uRoadR, uv + rp * .012, 0.).rgb, vec3(7.)), ok); vec3 s = vec3(0.); for (float i = -2.; i <= 2.; i++) s += min(textureLod(uRoadR, uv + b + vec2(0., i * .022), 3.2).rgb, vec3(6.)); soft = mix(soft, s / 5., ok); }
        gl_FragColor.rgb = mix(gl_FragColor.rgb, sharp, gPud * clamp(fre * 1.25, 0., .9)); gl_FragColor.rgb += soft * (gWet * (1. - gPud) * .34 + mix(.02, .07, uNight)) * fre; }`,
    emit: 'gPud * smoothstep(1.6, 5., max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b))) * .5'
  })); road.material.defines = { ...road.material.defines, MIRROR: 1 }; road.name = 'road'; road.renderOrder = 2; road.receiveShadow = true; g.add(road);
  const kerb = lit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), 'kerb', { ...L, surf: true, frag: `Surf S = surf(${layer('concrete')}, vR * 1.4), G = surf(${layer('asphalt')}, vR * .9); float k = step(fract(vR.y / 3.), .5), w = texture2D(uNoise, vR * .3).r, chip = smoothstep(.27, .20, w + (G.r - .75) * .5); diffuseColor.rgb = mix(mix(vec3(.050,.047,.052), vec3(.74,.68,.59), k) * (.35 + S.c * 1.5), vec3(.24,.21,.18) * S.c * 2., chip); pR = mix(.58, S.r, chip); pA = S.ao; pN = vec3(S.n + G.n * .35 * (1. + chip), 0.);`, bend: 'normal = alongUV(normal, -vViewPosition, vR, pN.xy);' });
  for (const s of [-1, 1]) { const m = new THREE.Mesh(strip(s < 0 ? [[-4.86, -.4], [-4.84, .17], [-4.56, .17], [-4.52, -.05]] : [[4.52, -.05], [4.56, .17], [4.84, .17], [4.86, -.4]], S0, FINISH - 30, 1.5, 1), kerb); m.receiveShadow = true; g.add(m); }
  const steel = pbr(0xa59d94, 'steel', .7, 1.2, { roughness: .78, metalness: .45, side: THREE.DoubleSide });
  const rail = new THREE.Mesh(strip([[-5.5, .82], [-5.42, .76], [-5.5, .68], [-5.42, .60], [-5.5, .54]], S0, FINISH - 110, 2, 0), steel); rail.castShadow = rail.receiveShadow = true; g.add(rail);
  const spots = []; for (let s = S0; s < FINISH - 110; s += 4) spots.push(beside(s, -5.58, .3));
  const post = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, 1.1, .12), steel, spots.length), M = new THREE.Matrix4(); spots.forEach((p, i) => post.setMatrixAt(i, M.makeRotationY(-p.h).setPosition(p.x, p.y, p.z))); post.frustumCulled = false; post.castShadow = true; g.add(post);
  // cat's eyes: white down the middle, amber along both edges
  const eyes = []; for (let s = S0; s < FINISH + 20; s += 9) { eyes.push([beside(s + 6.5, 0, .062), 0]); for (const d of [-4.27, 4.27]) eyes.push([beside(s, d, .025), 1]); }
  const stud = new THREE.InstancedMesh(new THREE.BoxGeometry(.075, .03, .05), lit(new THREE.MeshBasicMaterial({ color: 0xffffff }), 'stud', { frag: 'diffuseColor.rgb *= mix(.45, 6.5, uNight * smoothstep(240., 40., length(vRay)));', emit: 'uNight' }), eyes.length); eyes.forEach(([p, k], i) => { stud.setMatrixAt(i, M.makeRotationY(-p.h).setPosition(p.x, p.y, p.z)); stud.setColorAt(i, k ? C(1, .42, .06) : C(.9, .95, 1)); }); stud.frustumCulled = false; g.add(stud);
  return g;
}

// ---- plants
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return Object.assign(t, o); };
function build(fn) { // small helper: push quads and triangles, get a geometry
  const p = [], n = [], u = [], c = [], ix = [], o = { v(x, y, z, nx = 0, ny = 1, nz = 0, a = 0, b = 0, col = [1, 1, 1]) { p.push(x, y, z); n.push(nx, ny, nz); u.push(a, b); c.push(...col); return p.length / 3 - 1; }, q(a, b, d, e) { ix.push(a, b, d, a, d, e); }, t(a, b, d) { ix.push(a, b, d); } }; fn(o);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
}
function box(o, x0, y0, z0, x1, y1, z1, col) { const F = [[[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]]]; for (const [n, v] of F) o.q(...v.map((q, i) => o.v(...q, ...n, i == 1 || i == 2 ? 1 : 0, i > 1 ? 1 : 0, col))); }
const WIND = 'float sw = uTime * 1.3 + instanceMatrix[3].x * .21 + instanceMatrix[3].z * .13;';

export function makePlants(quality) {
  const g = new THREE.Group(), r = rng(77), trunkH = 7.6, bend = t => 1.5 * t * t;
  const trunk = build(o => { const S = 7, R = 6; for (let j = 0; j <= S; j++) for (let i = 0; i <= R; i++) { const t = j / S, a = i / R * 6.283, q = mix(.21, .115, t) + (j == 0 ? .10 : 0), k = j % 2 ? .82 : 1; const v = o.v(bend(t) + Math.cos(a) * q, t * trunkH, Math.sin(a) * q, Math.cos(a), .1, Math.sin(a), 0, 0, [.34 * k, .265 * k, .20 * k]); if (j < S && i < R) o.q(v, v + R + 1, v + R + 2, v + 1); } });
  const frond = build(o => { const N = 13; for (let f = 0; f < N; f++) { const a = f / N * 6.283 + r() * .3, up = .25 + (f % 3) * .42 + r() * .15, len = 3.5 + r() * .7, S = 6; let x = 0, y = 0, e = up, last; for (let j = 0; j <= S; j++) { const t = j / S, w = .62, ca = Math.cos(a), sa = Math.sin(a), dr = .16; const L = o.v(bend(1) + ca * x - sa * w, trunkH + y - dr, sa * x + ca * w, -sa * .35 + ca * .2, .85, ca * .35 + sa * .2, 0, t), M = o.v(bend(1) + ca * x, trunkH + y, sa * x, ca * .25, .95, sa * .25, .5, t), Q = o.v(bend(1) + ca * x + sa * w, trunkH + y - dr, sa * x - ca * w, sa * .35 + ca * .2, .85, -ca * .35 + sa * .2, 1, t); if (last) { o.q(last[0], last[1], M, L); o.q(last[1], last[2], Q, M); } last = [L, M, Q]; x += Math.cos(e) * len / S; y += Math.sin(e) * len / S; e -= .36; } } });
  const tree = build(o => { const col = [.30, .23, .17]; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, b = (i + 1) / 5 * 6.283; const p = (q, y, k) => o.v(Math.cos(k) * q, y, Math.sin(k) * q, Math.cos(k), 0, Math.sin(k), .5, .5, col); o.q(p(.2, -.5, a), p(.1, 2.6, a), p(.1, 2.6, b), p(.2, -.5, b)); } });
  const crown = (N, y, R, ry, s, cells) => build(o => { for (let i = 0; i < N; i++) { const a = i * 2.4, h = 1 - 1.75 * i / N, q = Math.sqrt(1 - Math.min(1, h * h)) * (.72 + r() * .3), cx = Math.cos(a) * q * R, cy = y + h * ry, cz = Math.sin(a) * q * R, z = s * (.8 + r() * .5), t = r() * 6.28, tilt = (r() - .5) * 1.5; const cell = cells[i % cells.length], cu = (cell % 2) * .5, cv = cell < 2 ? .5 : 0; const ux = Math.cos(t), uz = Math.sin(t), vx = -uz * Math.sin(tilt), vy = Math.cos(tilt), vz = ux * Math.sin(tilt), k = .58 + .42 * (h * .5 + .5), c = [k, k, k]; const V = (p, l, a1, b1) => o.v(cx + ux * p * z + vx * l * z, cy + vy * l * z, cz + uz * p * z + vz * l * z, Math.cos(a) * q * .8, .35 + h * .7, Math.sin(a) * q * .8, cu + a1 * .5, cv + b1 * .5, c); o.q(V(-1, -1, 0, 0), V(1, -1, 1, 0), V(1, 1, 1, 1), V(-1, 1, 0, 1)); } });
  // cut-out leaves: the alpha of the picture decides where the card exists, and is widened with distance so crowns do not thin out
  const leafy = (name, size, tint, amp) => lit(new THREE.MeshLambertMaterial({ map: PIC[name], color: tint, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true }), name, { uniforms: { uLeafN: { value: PIC[name + '-n'] } }, fhead: 'uniform sampler2D uLeafN;',
    vert: `#ifdef USE_INSTANCING\n${WIND} transformed.x += sin(sw + position.y) * ${amp} * max(position.y, 0.); transformed.y += sin(sw * 1.7 + position.x * 2.) * ${amp} * length(position.xz);\n#endif`,
    frag: `{ vec2 lx = dFdx(vMapUv * ${size}), ly = dFdy(vMapUv * ${size}); float lod = max(0., .5 * log2(max(dot(lx, lx), dot(ly, ly)) + 1e-6)); diffuseColor.a *= 1. + lod * .32; }`,
    bend: 'vec3 lN = texture2D(uLeafN, vMapUv).xyz * 2. - 1.; normal = alongUV(normal, -vViewPosition, vMapUv, lN.xy * 1.1);',
    // light through the leaves when the sun is behind them, and a waxy glint on the ones that face it
    glow: `float tl = pow(max(dot(normalize(vRay), uSun), 0.), 3.); totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.35,.80,.26), vec3(.10,.14,.20), uNight) * tl;
      vec3 lW = inverseTransformDirection(normal, viewMatrix); totalEmissiveRadiance += mix(vec3(1.5,.82,.42), vec3(.10,.16,.26), uNight) * pow(max(dot(lW, normalize(uSun - normalize(vRay))), 0.), 22.) * .30 * smoothstep(90., 20., length(vRay));` });
  const wood = pbr(0xffffff, 'bark', .62, 1.6, { roughness: .8, vertexColors: true });
  const leaf = leafy('leaf', 'vec2(1024.)', 0xc4b487, .006), mats = { palm: [[trunk, wood, 1], [frond, leafy('frond', 'vec2(256., 1024.)', 0xc9b98a, .012), 1]], tree: [[tree, wood, 1], [crown(quality ? 30 : 20, 3.9, 1.9, 1.7, 1.12, [0, 1, 2, 0, 2]), leaf, 1]], bush: [[crown(quality ? 11 : 9, .35, .7, .5, .80, [0, 2, 1]), leaf, 1]], bloom: [[crown(quality ? 11 : 9, .45, .75, .62, .80, [3, 3, 0]), leaf, 1]] };
  const SPAN = 200, bins = {}, put = (k, s, d, sc, sink = .1) => { const p = beside(s, d), y = height(p.x, p.z); if (y < 1.1) return; const b = Math.floor((s - S0) / SPAN); ((bins[k] ||= {})[b] ||= []).push([p.x, y - sink, p.z, r() * 6.28, sc, r()]); };
  // keep the view to each board open
  const clear = (s, d) => STOPS.some(q => s > q.s - 62 && s < q.s + 16 && d > -20 && d < 32) || (s > FINISH - 70 && Math.abs(d) < 26);
  const many = (n, f) => { for (let i = 0; i < n; i++) f(); };
  many(quality ? 520 : 340, () => { const s = S0 + r() * (S1 - S0), side = r() < .34 ? -1 : 1, d = side * ((side < 0 ? 11 : 8) + Math.pow(r(), 1.6) * 90), low = smooth(500, 2300, s); if (clear(s, d) || r() > .25 + low * .8 || (side < 0 && noise(s / 60, 8) < .45)) return; put('palm', s, d, .75 + r() * .65); });
  many(quality ? 950 : 560, () => { const s = S0 + r() * (S1 - S0 - 100), side = r() < .10 ? -1 : 1, d = side * ((side < 0 ? 26 : 9) + Math.pow(r(), 1.5) * 150); if (clear(s, d) || noise(s / 45, d / 45 + 20) < .42) return; put('tree', s, d, .7 + r() * 1.1); });
  many(quality ? 1500 : 800, () => { const s = S0 + r() * (S1 - S0 - 90), side = r() < .4 ? -1 : 1, d = side * (6.8 + Math.pow(r(), 1.8) * 40); if (clear(s, d) && Math.abs(d) < 18) return; const z = .5 + r() * .9; put(noise(s / 38, 40) > .60 && r() < .5 ? 'bloom' : 'bush', s, d, z); });
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = C();
  for (const k in bins) for (const b in bins[k]) for (const [geo, mat, cast] of mats[k]) {
    const L = bins[k][b], m = new THREE.InstancedMesh(geo, mat, L.length);
    L.forEach((p, i) => { M.compose(new THREE.Vector3(p[0], p[1], p[2]), q.setFromEuler(e.set((p[5] - .5) * .12, p[3], (p[5] * 7 % 1 - .5) * .12)), new THREE.Vector3(p[4], p[4], p[4])); m.setMatrixAt(i, M); m.setColorAt(i, col.setRGB(.82 + p[5] * .36, .86 + (p[5] * 5 % 1) * .26, .8)); });
    m.castShadow = !!cast; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.k = k; g.add(m);
  }
  return g;
}

// ---- villages, lamps, wires, boats
export function placeLamps() {
  const add = (s, d) => { const p = beside(s, d), h = Math.max(height(p.x, p.z), p.y - 1); LAMPS.push({ x: p.x - Math.cos(p.h) * Math.sign(d) * 2, y: p.y + 6.3, z: p.z - Math.sin(p.h) * Math.sign(d) * 2, px: p.x, pz: p.z, py: h, h: p.h, side: Math.sign(d) }); };
  for (const t of STOPS) { add(t.s - 30, 6.4); add(t.s + 14, 6.4); } for (let i = 0; i < STOPS.length - 1; i++) add((STOPS[i].s + STOPS[i + 1].s) / 2 + 6, 6.4); add(FINISH + 6, 8);
}
export function makeTown() {
  const g = new THREE.Group(), r = rng(21), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const dark = [.16, .15, .15];
  const lamp = build(o => { box(o, -.07, 0, -.07, .07, 6.5, .07, dark); box(o, -2.1, 6.42, -.05, .07, 6.52, .05, dark); });
  const vc = pbr(0xffffff, 'steel', .9, 1, { roughness: .8, vertexColors: true }), wall = pbr(0xffffff, 'concrete', .42, 1.4, { roughness: .85, vertexColors: true }), plank = pbr(0xffffff, 'wood', .8, 1.5, { roughness: .95, vertexColors: true });
  const tiles = lit(new THREE.MeshStandardMaterial({ vertexColors: true }), 'tiles', { surf: true, vars: 'varying vec2 vT;', vert: 'vT = uv;', frag: `Surf S = surf(${layer('roof')}, vT * .36); diffuseColor.rgb *= S.c * 2.5; pR = S.r; pA = S.ao; pN = vec3(S.n * 1.3, 0.);`, bend: 'normal = alongUV(normal, -vViewPosition, vT, pN.xy);' });
  const lm = new THREE.InstancedMesh(lamp, vc, LAMPS.length), bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(.7, .08, .24), lit(new THREE.MeshBasicMaterial({ color: 0xffffff }), 'bulb', { frag: 'diffuseColor.rgb = mix(vec3(.55,.48,.40), vec3(11.,6.2,2.5), uNight);', emit: 'uNight' }), LAMPS.length);
  LAMPS.forEach((l, i) => { lm.setMatrixAt(i, M.makeRotationY(-l.h + (l.side < 0 ? Math.PI : 0)).setPosition(l.px, l.y - 6.45, l.pz)); bulbs.setMatrixAt(i, M.makeRotationY(-l.h).setPosition(l.x, l.y - .1, l.z)); }); lm.castShadow = true; lm.frustumCulled = bulbs.frustumCulled = false; g.add(lm, bulbs);
  // houses with a limasan roof
  const house = build(o => {
    const w = [.66, .57, .46], t = [.40, .155, .085], T = [.32, .12, .07]; box(o, -3.4, -2.5, -2.4, 3.4, 2.5, 2.4, w); box(o, -.55, 0, 2.38, .55, 2.05, 2.45, [.20, .11, .07]);
  }), roofs = build(o => { const t = [.46, .165, .085], T = [.38, .135, .07];
    const tier = (a, b, y0, a2, b2, y1) => { const P = [[-a, y0, b], [a, y0, b], [a, y0, -b], [-a, y0, -b]], Q = [[-a2, y1, b2], [a2, y1, b2], [a2, y1, -b2], [-a2, y1, -b2]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n = [[0, .75, .66], [.66, .75, 0], [0, .75, -.66], [-.66, .75, 0]][i], c = i % 2 ? T : t; const len = i % 2 ? b * 2 : a * 2, top = i % 2 ? b2 * 2 : a2 * 2, up = -Math.hypot(y1 - y0, i % 2 ? a - a2 : b - b2); o.q(o.v(...P[i], ...n, 0, 0, c), o.v(...P[j], ...n, len, 0, c), o.v(...Q[j], ...n, (len + top) / 2, up, c), o.v(...Q[i], ...n, (len - top) / 2, up, c)); } };
    tier(4.5, 3.5, 2.25, 2.7, 1.7, 3.35); tier(2.7, 1.7, 3.35, 1.7, .05, 5.0);
  }), spots = [];
  for (let i = 0; i < 260 && spots.length < 52; i++) { const c = STOPS[1 + (r() * 8 | 0)], s = c.s + 25 + r() * 110, d = 17 + r() * 60, p = beside(s, d), y = height(p.x, p.z); if (y < 2 || s > FINISH - 20 || Math.abs(height(p.x + 5, p.z) - y) > 2.6 || nearest(p.x, p.z).d < 14 || spots.some(z => Math.hypot(z.x - p.x, z.z - p.z) < 12)) continue; spots.push({ ...p, y, a: -p.h - Math.PI / 2 + (r() - .5) * .7 }); }
  const hm = new THREE.InstancedMesh(house, wall, spots.length), rm = new THREE.InstancedMesh(roofs, tiles, spots.length), win = new THREE.InstancedMesh(build(o => { for (const x of [-1.9, 1.9]) o.q(o.v(x - .5, .9, 2.46, 0, 0, 1, 0, 0), o.v(x + .5, .9, 2.46, 0, 0, 1, 1, 0), o.v(x + .5, 1.8, 2.46, 0, 0, 1, 1, 1), o.v(x - .5, 1.8, 2.46, 0, 0, 1, 0, 1)); }), lit(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 'win', { vars: 'varying vec3 iP, iV; flat varying float iR;', vert: 'mat3 iM = mat3(modelMatrix * instanceMatrix); vec4 iw = modelMatrix * instanceMatrix * vec4(position, 1.); iV = transpose(iM) * (iw.xyz - cameraPosition); iP = vec3(uv.x, uv.y, 0.); iR = fract(sin(instanceMatrix[3].x * 12.9 + instanceMatrix[3].z * 7.3 + step(0., position.x) * 3.1) * 4375.5);',
    // interior mapping: follow the view ray through the pane into a box-shaped room, so the room shifts as you ride past
    frag: `vec3 d = normalize(iV * vec3(1., 1., 1.)); d.z = min(d.z, -.05); vec3 o = vec3((iP.x - .5) * 1.0, (iP.y - .45) * .9, 0.), hi = vec3(1.3, .85, 0.), lo = vec3(-1.3, -1.15, -2.4), t3 = max((hi - o) / d, (lo - o) / d); t3.z = lo.z / d.z; float t = min(t3.x, min(t3.y, t3.z)); vec3 q = o + d * t;
      vec3 wall = mix(vec3(.62,.40,.22), vec3(.34,.46,.40), step(.5, iR)), room = t == t3.y ? (d.y > 0. ? vec3(.50,.44,.36) : vec3(.26,.15,.09)) : wall * (t == t3.x ? .72 : 1.); if (t == t3.z) { vec2 k = abs(q.xy - vec2(iR * 1.2 - .6, .12)) - vec2(.30, .22); room = mix(room, max(k.x, k.y) > -.04 ? vec3(.12,.07,.04) : vec3(.30,.42,.46), step(max(k.x, k.y), 0.)); float s = step(abs(q.x + iR * .8 - .3), .62) * step(q.y, -.52); room = mix(room, vec3(.40,.10,.11), s); }
      vec3 lampP = vec3(.2, .55, -1.3); float l = 1. / (.35 + dot(q - lampP, q - lampP)); float bar = max(step(abs(iP.x - .5), .025), step(abs(iP.y - .5), .02)) + step(.46, abs(iP.x - .5)) + step(.45, abs(iP.y - .5));
      diffuseColor.rgb = mix(room * (.10 + .10 * l), room * vec3(3.6,2.1,.95) * (.35 + l * 1.5) * step(.22, iR) + .02, uNight); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10,.055,.035) * mix(1.6, .5, uNight), min(bar, 1.));`, emit: 'uNight * .55' }), spots.length);
  spots.forEach((p, i) => { M.makeRotationY(p.a).setPosition(p.x, p.y + .2, p.z); hm.setMatrixAt(i, M); rm.setMatrixAt(i, M); win.setMatrixAt(i, M); }); hm.castShadow = hm.receiveShadow = rm.castShadow = rm.receiveShadow = true; rm.frustumCulled = false; g.add(rm); hm.frustumCulled = win.frustumCulled = false; g.add(hm, win);
  // power line on the hill side
  const pole = build(o => { box(o, -.09, -1.5, -.09, .09, 8.4, .09, [.27, .20, .15]); box(o, -.9, 7.7, -.06, .9, 7.84, .06, [.25, .18, .13]); }), pp = []; for (let s = S0 + 10; s < FINISH - 60; s += 38) { const away = Math.max(0, ...STOPS.map(t => 1 - smooth(18, 60, Math.abs(s - t.s - 2)))), p = beside(s, 8.8 + away * 17); p.y = height(p.x, p.z); pp.push(p); }
  const pm = new THREE.InstancedMesh(pole, plank, pp.length); pp.forEach((p, i) => pm.setMatrixAt(i, M.makeRotationY(-p.h).setPosition(p.x, p.y, p.z))); pm.castShadow = true; pm.frustumCulled = false; g.add(pm);
  const wire = []; for (let i = 0; i < pp.length - 1; i++) for (const o of [-.8, 0, .8]) { const a = pp[i], b = pp[i + 1], P = (p, t) => [p.x + Math.cos(p.h) * o, p.y + 7.86, p.z + Math.sin(p.h) * o]; const A = P(a), B = P(b); for (let k = 0; k < 6; k++) for (const t of [k / 6, (k + 1) / 6]) wire.push(mix(A[0], B[0], t), mix(A[1], B[1], t) - 4 * t * (1 - t) * .8, mix(A[2], B[2], t)); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); const wl = new THREE.LineSegments(wg, lit(new THREE.LineBasicMaterial({ color: 0x1c1613 }), 'wire')); wl.frustumCulled = false; g.add(wl);
  // outriggers with sails
  const boat = build(o => { const h = [.52, .50, .46]; const R = [[-3.2, .9, .05], [-2, .35, .42], [0, .2, .55], [2, .35, .42], [3.2, 1, .05]]; for (let i = 0; i < 4; i++) { const a = R[i], b = R[i + 1]; for (const s of [-1, 1]) o.q(o.v(a[0], a[1] - .5, 0, 0, 0, s, 0, 0, h), o.v(b[0], b[1] - .5, 0, 0, 0, s, 0, 0, h), o.v(b[0], b[1] + .25, b[2] * s, 0, .2, s, 0, 0, h), o.v(a[0], a[1] + .25, a[2] * s, 0, .2, s, 0, 0, h)); } for (const s of [-1, 1]) { box(o, -2.4, .1, s * 2 - .06, 2.4, .22, s * 2 + .06, h); } box(o, -1, .5, -2, -.9, .58, 2, h); box(o, 1, .5, -2, 1.1, .58, 2, h); const c = [1, 1, 1], S = [[-.6, .7, 0], [2.7, 4.6, .25], [-1.5, 6.6, .1]]; o.t(...S.map(p => o.v(...p, 0, .1, 1, 0, 0, c))); });
  const bm = lit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85 }), 'boat', { wrap: ['wood', .5, 1], vert: 'transformed.y += sin(uTime * .9 + instanceMatrix[3].x) * .16; transformed.x += transformed.y * sin(uTime * .7 + instanceMatrix[3].z) * .035;', glow: 'totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.55,.32,.14), vec3(.02), uNight);' });
  const boats = new THREE.InstancedMesh(boat, bm, 26), sails = [0xe8b03a, 0xd2452e, 0xf2e6cf, 0x3f8f8a, 0xe07a3a]; for (let i = 0; i < 26; i++) { const near = i < 5, z = near ? Z_END - 70 - r() * 130 : Z_TOP - 300 - r() * (Z_TOP - Z_END + 500), x = near ? xRoad(Z_END) - 70 + r() * 110 : -190 - r() * 520; M.compose(new THREE.Vector3(x, .1, z), q.setFromEuler(e.set(0, r() * 6.28, 0)), new THREE.Vector3(1.4, 1.4, 1.4)); boats.setMatrixAt(i, M); boats.setColorAt(i, C(sails[i % 5])); } boats.frustumCulled = false; g.add(boats);
  return g;
}

// ---- the boards
const FACE = { about: ['#8f2f3a', '#ffe9c2'], jaklingko: ['#12408f', '#c8ec4a'], mcampus: ['#2f8bd6', '#fff6e2'], safetravel: ['#6c3fb4', '#ffe07a'], solo: ['#c62a33', '#fff1d8'], jogja: ['#e0a21d', '#2a1a10'], pihps: ['#1d6f4a', '#ffe9a8'], contact: ['#f3e3c4', '#8f2f3a'] };
function wrap(c, text, w) { const out = []; let l = ''; for (const k of text.split(' ')) { const t = l ? l + ' ' + k : k; if (c.measureText(t).width > w && l) { out.push(l); l = k; } else l = t; } out.push(l); return out; }
function put(c, text, x, y, w, size, weight, lead) { c.font = `${weight} ${size}px Overpass, sans-serif`; let L = wrap(c, text, w); while (L.some(t => c.measureText(t).width > w)) { size -= 4; c.font = `${weight} ${size}px Overpass, sans-serif`; L = wrap(c, text, w); } c.letterSpacing = -size * .03 + 'px'; L.forEach((t, i) => c.fillText(t, x, y + i * size * lead)); c.letterSpacing = '0px'; return y + L.length * size * lead; }
export const img = async src => { const b = await (await fetch(src)).blob(); const i = new Image(); i.src = URL.createObjectURL(b); await i.decode(); return i; };

const slabGeo = (w, h, r, d) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return g; };
const screen = (map, key = 'scr') => lit(new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: .38 }), key, { glow: 'totalEmissiveRadiance += diffuseColor.rgb * mix(.62, .66 - .46 * smoothstep(.35, .9, dot(diffuseColor.rgb, vec3(.33))), uNight);', emit: 'uNight * .10' });
export const neon = (color, day = 1.6, night = 6, key = '') => { const c = new THREE.Color(color), k = Math.max(c.r, c.g, c.b); c.multiplyScalar(1 / k); return lit(new THREE.MeshBasicMaterial({ color: c }), 'neon' + key + day + night, { frag: `diffuseColor.rgb *= mix(${day.toFixed(2)}, ${night.toFixed(2)}, uNight);`, emit: 'mix(.35, 1., uNight)' }); };
const frame = () => pbr(0x3a322e, 'steel', .55, 1.2, { roughness: .8, metalness: .3 });

const NEON = { about: '#ff5a6a', jaklingko: '#b8ff3a', mcampus: '#4cc4ff', safetravel: '#a97bff', solo: '#ff4a4a', jogja: '#ffb52e', pihps: '#4dff9a', contact: '#ffc24a' };
function tube(g, w, h, y, z, color, night = 6) { const m = neon(color, 1.6, night); for (const [a, b, x, v] of [[w, .09, 0, h / 2], [w, .09, 0, -h / 2], [.09, h, w / 2, 0], [.09, h, -w / 2, 0]]) { const t = new THREE.Mesh(new THREE.BoxGeometry(a, b, .09), m); t.position.set(x, y + v, z); g.add(t); } }

export const neonOf = id => NEON[id] || '#7dffc0';
export async function makeBoards(info, renderer) {
  const root = new THREE.Group(), out = {}, an = renderer.capabilities.getMaxAnisotropy();
  const cloth = lit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 }), 'cloth', { wrap: ['twill', 1.6, .8], vert: '#ifdef USE_INSTANCING\n float fx = position.x; transformed.z += sin(uTime * 4.2 - position.x * 4. + position.y * .7 + instanceMatrix[3].x) * .16 * fx;\n#endif', glow: 'float tl = pow(max(dot(normalize(vRay), uSun), 0.), 2.); totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.75,.45,.2) * tl + .08, vec3(.05), uNight);' });
  const flags = [], poles = [];
  await Promise.all(STOPS.map(async t => {
    const I = info[t.id], g = new THREE.Group(); root.add(g);
    if (t.gantry) {
      const p = beside(t.s, 0); g.position.set(p.x, p.y, p.z); g.rotation.y = -p.h; const f = frame();
      for (const x of [-6.6, 6.6]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.36, 9.4, .36), f); m.position.set(x, 3.6, 0); m.castShadow = true; g.add(m); }
      for (const y of [7.1, 8.1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(13.4, .2, .2), f); m.position.set(0, y, 0); m.castShadow = true; g.add(m); }
      const c = canvas(2048, 640, (c, w, h) => {
        c.fillStyle = '#0c6b45'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 10; c.beginPath(); c.roundRect(20, 20, w - 40, h - 40, 34); c.stroke(); c.fillStyle = '#fff'; c.textBaseline = 'middle';
        const L = I.sign, n = Math.ceil(L.length / 2);
        c.font = '800 100px Overpass, sans-serif'; c.letterSpacing = '-4px'; const wide = Array.from({ length: n }, (_, k) => Math.max(...[L[k], L[k + n]].map(q => q ? c.measureText(q).width : 0))), gap = (w - 180 - wide.reduce((a, b) => a + b, 0)) / (n - 1); let x = 90; for (let k = 0; k < n; k++) { c.fillText(L[k], x, 212); if (L[k + n]) c.fillText(L[k + n], x, 442); x += wide[k] + gap; }
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.62, .12), [f, f, f, f, screen(tex(c, { anisotropy: an })), f]); m.position.set(0, 7.5, .2); m.castShadow = true; g.add(m); tube(g, 11.9, 3.92, 7.5, .2, '#7dffc0', 2.6); out[t.id] = { x: p.x, y: p.y + 7.4, z: p.z, w: 12 }; return;
    }
    const side = 1, p = beside(t.s, 11.2 * side), y = p.y - .2, W = 11, H = 5.4, [bg, ink] = FACE[t.id], f = frame();
    g.position.set(p.x, y, p.z); g.rotation.y = -p.h - .42 * side;
    const art = canvas(1408, 691, (c, w, h) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.textBaseline = 'alphabetic';
      c.save(); c.globalAlpha = .13; c.fillStyle = ink; // kawung: four petals, repeated
      for (let y = -20; y < h + 80; y += 92) for (let x = (Math.round(y / 92) % 2) * 46; x < w + 90; x += 92) for (let a = 0; a < 4; a++) { c.save(); c.translate(x, y); c.rotate(a * Math.PI / 2 + Math.PI / 4); c.beginPath(); c.ellipse(0, 24, 11, 20, 0, 0, 6.3); c.fill(); c.restore(); }
      c.restore(); c.fillStyle = bg; c.globalAlpha = .86; c.fillRect(0, 0, t.id == 'contact' ? w : 800, h); c.globalAlpha = 1; c.fillStyle = ink;
      const wide = t.id == 'contact' ? w - 140 : 690, y2 = put(c, t.id == 'contact' ? 'Let’s build something together.' : I.title, 66, 196, wide, t.id == 'contact' ? 172 : 150, 900, .93);
      if (t.id == 'contact') { c.font = '700 62px Overpass, sans-serif'; c.fillText(I.mail, 72, h - 58); } else put(c, I.client, 70, Math.max(y2 - 10, h - 122), 640, 46, 700, 1.15);
    });
    const face = new THREE.Mesh(new THREE.BoxGeometry(W, H, .22), [f, f, f, f, screen(tex(art, { anisotropy: an })), f]); face.position.set(0, 4.7, 0); face.castShadow = true; g.add(face); tube(g, W + .26, H + .26, 4.7, .06, NEON[t.id]);
    for (const x of [-4.2, 4.2]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.32, 7, .32), f); m.position.set(x, 1.1, -.35); m.castShadow = true; g.add(m); }
    if (t.id == 'about') {
      const pic = await img('img/shendy-board.webp'), c = canvas(700, 700, (c, w) => c.drawImage(pic, 0, 0, w, w));
      const m = new THREE.Mesh(slabGeo(4.5, 4.5, .3, .16), [screen(tex(c, { anisotropy: an })), f]); m.position.set(2.75, 5.0, .3); m.castShadow = true; m.userData.pop = 0; g.add(m);
    }
    if (I.shots) await Promise.all([0, 1].map(async n => { const i = await img(`img/s-${t.id}-${n}.webp`), w = 2.12, h = w * i.height / i.width; const m = new THREE.Mesh(slabGeo(w, h, .2, .16), [screen(tex(canvas(i.width, i.height, c => c.drawImage(i, 0, 0)), { anisotropy: an })), f]); m.position.set(1.75 + n * 2.42, 5.05 + (n ? -.3 : .25), .32); m.castShadow = true; m.userData.pop = n; g.add(m); }));
    out[t.id] = { x: p.x, y: y + 4.8, z: p.z, w: W, g, cards: g.children.filter(c => c.userData.pop !== undefined), k: 0, v: 0 };
    for (const [i, o] of [-62, -52, -42, -32, 15, 25].entries()) for (const sd of [1, -1]) { const s = t.s + o, q = beside(s, sd * 6.4); poles.push(q); flags.push({ ...q, c: i % 2 ? FACE[t.id][1] : FACE[t.id][0] }); }
  }));
  // umbul-umbul: tall cloth banners that lead in to every stop
  const M = new THREE.Matrix4(), pg = new THREE.CylinderGeometry(.035, .05, 5.6, 6); pg.translate(0, 2.8, 0); const pm = new THREE.InstancedMesh(pg, pbr(0xa8874f, 'wood', 1.1, 1.2, { roughness: .8 }), poles.length), fg = new THREE.PlaneGeometry(.8, 4.2, 6, 10); fg.translate(.4, 0, 0); { const a = fg.attributes.position; for (let i = 0; i < a.count; i++) { const v = (a.getY(i) + 2.1) / 4.2; a.setX(i, a.getX(i) * (.35 + .65 * Math.sin(Math.min(1, v * 1.6 + .1) * 1.57))); a.setY(i, a.getY(i) + 3.4); } } const fm = new THREE.InstancedMesh(fg, cloth, flags.length);
  poles.forEach((p, i) => { pm.setMatrixAt(i, M.makeRotationY(-p.h).setPosition(p.x, p.y - .1, p.z)); fm.setMatrixAt(i, M.makeRotationY(-p.h - .25).setPosition(p.x, p.y - .1, p.z)); fm.setColorAt(i, C(flags[i].c)); }); pm.castShadow = fm.castShadow = true; pm.frustumCulled = fm.frustumCulled = false; root.add(pm, fm);
  return { root, at: out };
}
