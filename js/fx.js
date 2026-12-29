// Light, haze, sky and sea share one set of uniforms, so day and night fade as one.
import * as THREE from 'three';
import { mix, noise, height, Z_END, Z_TOP } from './path.js';

function noiseTexture(n = 256) {
  const h = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0, a = .5; for (let o = 0, f = 8; o < 5; o++, f *= 2, a *= .52) v += a * noise(x / n * f + o * f, y / n * f, f);
    h[y * n + x] = v;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, r = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], b = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
    d[i * 4] = h[i] * 255; d[i * 4 + 1] = noise(x * .9 + 7, y * .9, 230) * 255; d[i * 4 + 2] = 128 + r * 620; d[i * 4 + 3] = 128 + b * 620;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const SUN = new THREE.Vector3(-.20, .135, -1).normalize(), MOON = new THREE.Vector3(-.20, .21, -1).normalize();
export const U = { uSun: { value: SUN.clone() }, uNight: { value: 0 }, uTime: { value: 0 }, uNoise: { value: noiseTexture() } };

export const GLSL = /* glsl */`
uniform vec3 uSun; uniform float uNight, uTime; uniform sampler2D uNoise;
uniform sampler2D uBake, uSpill;
vec2 bakeAt(vec2 sd) { return vec2((sd.x + 90.) / 2630., (sd.y + 30.) / 60.); }
vec3 baked(vec2 sd) { return mix(vec3(1., 1., 0.), texture2D(uBake, bakeAt(sd)).rgb, smoothstep(29.5, 24., abs(sd.y))); }
vec3 spilled(vec2 sd) { vec3 c = texture2D(uSpill, bakeAt(sd)).rgb; return c * c * smoothstep(29.5, 22., abs(sd.y)); }
#ifdef MIRROR
uniform sampler2D uRoadR, uSeaR; uniform mat4 uRoadM, uSeaM; uniform float uRoadK, uSeaK;
#endif
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.), a = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * .5 + .5, sd = max(dot(d, uSun), 0.); a *= a;
  vec3 hor = mix(vec3(.50,.32,.33), vec3(.80,.36,.155), a), mid = mix(vec3(.26,.31,.43), vec3(.50,.315,.265), a);
  vec3 day = mix(mix(hor, mid, smoothstep(0., .17, h)), vec3(.085,.20,.36), smoothstep(.08, .60, h));
  day += vec3(1.25,.50,.13) * (pow(sd, 7.) * .07 + pow(sd, 60.) * .30);
  vec3 nig = mix(mix(vec3(.050,.082,.135), vec3(.105,.150,.215), a), vec3(.009,.017,.046), smoothstep(0., .5, h));
  nig += vec3(.30,.42,.60) * (pow(sd, 10.) * .14 + pow(sd, 120.) * .35);
  return mix(day, nig, uNight);
}
vec3 haze(vec3 c, vec3 ray) {
  float r = length(ray); vec3 d = ray / max(r, .001);
  float f = 1. - exp(-r * mix(.00044, .00050, uNight) / (1. + r * .00034)); d.y = max(d.y, 0.) * .4 + .03;
  return mix(c, skyBase(normalize(d)), f);
}`;

// ---- PBR surfaces: every set is one layer in two texture arrays
// colour + occlusion, and normal x, normal y + roughness
export const SETS = ['ground', 'rock', 'asphalt', 'sand', 'concrete', 'knit', 'twill', 'grip', 'wood', 'roof', 'steel', 'skin', 'nylon', 'bark'];
const LAYER = Object.fromEntries(SETS.map((n, i) => [n, i])), TS = 512;
function arrayTexture(fill) { const d = new Uint8Array(TS * TS * 4 * SETS.length); for (let i = 0; i < d.length; i += 4) d.set(fill, i); const t = new THREE.DataArrayTexture(d, TS, TS, SETS.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
U.tC = { value: null }; U.tN = { value: null };
for (const k of ['uRoadR', 'uSeaR']) U[k] = { value: null }; for (const k of ['uRoadM', 'uSeaM']) U[k] = { value: new THREE.Matrix4() }; U.uRoadK = { value: 0 }; U.uSeaK = { value: 0 }; U.uFace = { value: null }; U.uCoin = { value: null };
const picture = (srgb, o = {}) => { const t = new THREE.Texture(); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return Object.assign(t, o); }, flat1 = (...c) => { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); t.needsUpdate = true; return t; };
export const PIC = { leaf: picture(1), 'leaf-n': picture(0), frond: picture(1), 'frond-n': picture(0), sprites: picture(1) };
// baked light, laid out along the road: x is distance, y is metres to the side. red: sun past the trees and houses, green: open sky, blue: street lamps
export const BAKE = { s0: -90, len: 2630, half: 30 }; U.uBake = { value: flat1(255, 255, 0, 255) }; U.uSpill = { value: flat1(0, 0, 0, 255) }; U.uFine = { value: 1 };
export async function loadSurfaces(img) {
  const A = arrayTexture([175, 175, 175, 255]), B = arrayTexture([128, 128, 215, 255]); U.tC.value = A; U.tN.value = B; const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const f = U.uFace.value = new THREE.Texture(); f.colorSpace = THREE.SRGBColorSpace; f.anisotropy = 8; const me = img('img/face.webp').then(i => { f.image = i; f.needsUpdate = true; }).catch(e => console.warn('face', e));
  const q = U.uCoin.value = new THREE.Texture(); q.anisotropy = 8; const gold = img('tex/coin.webp').then(i => { q.image = i; q.needsUpdate = true; }).catch(e => console.warn('coin', e));
  const pics = Object.entries(PIC).map(([n, t]) => img(`tex/${n}.webp`).then(i => { t.image = i; t.needsUpdate = true; }).catch(e => console.warn(n, e)));
  pics.push(img('tex/bake.webp').then(i => { const w = i.width, h = i.height / 3, k = document.createElement('canvas'), y = k.getContext('2d', { willReadFrequently: true }); k.width = w; k.height = i.height; y.drawImage(i, 0, 0); const d = y.getImageData(0, 0, w, i.height).data, o = new Uint8Array(w * h * 4), n = w * h * 4; for (let q = 0; q < n; q += 4) { o[q] = d[q]; o[q + 1] = d[q + n]; o[q + 2] = d[q + n * 2]; o[q + 3] = 255; }
    const t = new THREE.DataTexture(o, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; U.uBake.value = t; }).catch(e => console.warn('bake', e)), img('tex/spill.webp').then(i => { const t = picture(0, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter }); t.image = i; t.needsUpdate = true; U.uSpill.value = t; }).catch(e => console.warn('spill', e)));
  await Promise.all(SETS.map(async (n, l) => {
    try {
      const i = await img(`tex/${n}.webp`), w = i.width; c.width = w; c.height = i.height; x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, w, w * 5).data, P = w * w * 4, a = A.image.data, b = B.image.data, o = l * TS * TS * 4;
      for (let y = 0; y < TS; y++) for (let u = 0; u < TS; u++) { const s = ((y % w) * w + u % w) * 4, k = o + (y * TS + u) * 4; a[k] = d[s]; a[k + 1] = d[s + 1]; a[k + 2] = d[s + 2]; b[k] = d[s + P]; b[k + 1] = d[s + P * 2]; b[k + 2] = d[s + P * 3]; a[k + 3] = d[s + P * 4]; }
    } catch (e) { console.warn('texture', n, e); }
  })); A.needsUpdate = B.needsUpdate = true; await me; await gold; await Promise.all(pics);
}
const SURF = /* glsl */`
uniform highp sampler2DArray tC, tN;
vec3 pC = vec3(1.), pN = vec3(0.); float pR = -1., pA = 1.; // colour, bend of the normal, roughness, occlusion
struct Surf { vec3 c; float ao; vec2 n; float r; };
Surf surf(float l, vec2 uv) { vec4 a = texture(tC, vec3(uv, l)), b = texture(tN, vec3(uv, l)); return Surf(a.rgb * a.rgb, a.a, b.xy * 2. - 1., b.z); }
Surf surfG(float l, vec2 uv, vec2 dx, vec2 dy) { vec4 a = textureGrad(tC, vec3(uv, l), dx, dy), b = textureGrad(tN, vec3(uv, l), dx, dy); return Surf(a.rgb * a.rgb, a.a, b.xy * 2. - 1., b.z); }
Surf blend(Surf a, Surf b, float t) { return Surf(mix(a.c, b.c, t), mix(a.ao, b.ao, t), mix(a.n, b.n, t), mix(a.r, b.r, t)); }
// wrap a set around any shape, from its own coordinates
void wrapped(float l, vec3 p, vec3 n) {
  vec3 w = abs(n); w = w * w * w; w *= w; w /= w.x + w.y + w.z; vec3 c = vec3(0.), d = vec3(0.); float r = 0., o = 0.; vec3 px = dFdx(p), py = dFdy(p); Surf s;
  if (w.x > .06) { s = surfG(l, p.zy, px.zy, py.zy); c += s.c * w.x; r += s.r * w.x; o += s.ao * w.x; d += vec3(0., s.n.y, s.n.x) * w.x; }
  if (w.y > .06) { s = surfG(l, p.xz, px.xz, py.xz); c += s.c * w.y; r += s.r * w.y; o += s.ao * w.y; d += vec3(s.n.x, 0., s.n.y) * w.y; }
  if (w.z > .06) { s = surfG(l, p.xy, px.xy, py.xy); c += s.c * w.z; r += s.r * w.z; o += s.ao * w.z; d += vec3(s.n, 0.) * w.z; }
  float q = (w.x > .06 ? w.x : 0.) + (w.y > .06 ? w.y : 0.) + (w.z > .06 ? w.z : 0.); pC = c / q; pR = r / q; pA = o / q; pN = d / q;
}
vec3 alongUV(vec3 N, vec3 p, vec2 uv, vec2 t) { vec3 a = dFdx(p), b = dFdy(p); vec2 s = dFdx(uv), v = dFdy(uv); vec3 q = cross(b, N), r = cross(N, a), T = q * s.x + r * v.x, B = q * s.y + r * v.y; float m = max(dot(T, T), dot(B, B)); return m == 0. ? N : normalize(N + (T * t.x + B * t.y) * inversesqrt(m)); }
// what the surface reflects: the same sky, blurred by roughness
vec3 mirrored(vec3 N, vec3 V, float r, vec3 F0) {
  float nv = clamp(dot(N, V), 0., 1.); vec3 R = reflect(-V, N); vec3 up = normalize(vec3(R.x, max(R.y, 0.) + .04 + r * .22, R.z));
  vec3 sky = min(skyBase(up), vec3(1.6)), avg = mix(vec3(.40,.31,.32), vec3(.035,.055,.095), uNight); sky = mix(sky, avg, r * r * .75);
  vec3 land = mix(vec3(.15,.095,.06), vec3(.008,.011,.018), uNight); vec3 e = mix(land, sky, smoothstep(-.12 - r * .5, .10 + r * .5, R.y));
  vec4 k = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y; vec2 ab = vec2(-1.04, 1.04) * a + k.zw; return e * (F0 * ab.x + ab.y);
}`;

// add the shared haze, a surface and any extra shader code to a three.js material
// o.wrap = [set, tiles per unit, depth]; or set pC, pN, pR and pA in o.frag and bend the normal in o.bend
export function lit(m, key = '', o = {}) {
  const std = m.isMeshStandardMaterial, w = o.wrap, on = std || m.isMeshLambertMaterial, pbr = on && (w || o.surf); if (w) key += '-' + w.join('_');
  const vars = (o.vars || '') + (w ? 'varying vec3 vO, vON; flat varying mat3 vM;' : ''), f1 = v => { const t = String(+v); return t.includes('.') ? t : t + '.'; };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <fog_pars_vertex>', 'uniform float uTime; uniform sampler2D uNoise; varying vec3 vRay;\n' + vars + (o.vhead || ''))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (o.vnorm || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (w ? 'vO = position; vON = normal; vM = normalMatrix;\n#ifdef USE_INSTANCING\nvM = normalMatrix * mat3(instanceMatrix);\n#endif\n#ifdef USE_SKINNING\nvM = normalMatrix * mat3(bindMatrixInverse * skinMatrix * bindMatrix);\n#endif\n' : '') + (o.vert || ''))
      .replace('#include <fog_vertex>', 'vRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n' + (o.vend || ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', GLSL + (on ? SURF : '') + 'varying vec3 vRay;\n' + vars + (o.fhead || ''))
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (w ? `wrapped(${f1(LAYER[w[0]])}, vO * ${f1(w[1])}, normalize(vON)); diffuseColor.rgb *= pC * 2.1;\n` : '') + (o.frag || ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (pbr ? 'if (pR >= 0.) roughnessFactor = clamp(pR' + (w ? ` + ${f1(m.roughness)} - .8` : '') + ', .08, 1.);\n' : '') + (o.rough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (w ? `normal = normalize(normal + vM * pN * ${f1(w[2] ?? 1)} / max(length(vM[0]), 1e-4));\n` : '') + (o.bend || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.glow || ''))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + (pbr ? 'reflectedLight.indirectDiffuse *= pA; reflectedLight.directDiffuse *= mix(1., pA, .35);\n' : '') + (std ? 'reflectedLight.indirectSpecular += mirrored(inverseTransformDirection(normal, viewMatrix), -normalize(vRay), material.roughness, material.specularColor) * pA;\n' : '') + (o.bake ? `{ float bw = 1.;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec3 bc = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; bw = smoothstep(.41, .49, max(abs(bc.x - .5), abs(bc.y - .5)));
      #endif
      vec3 bk = baked(${o.bake}); float bs = mix(1., bk.r, bw); reflectedLight.directDiffuse *= bs; reflectedLight.directSpecular *= bs; reflectedLight.indirectDiffuse *= bk.g; reflectedLight.indirectSpecular *= mix(1., bk.g, .7);
      totalEmissiveRadiance += diffuseColor.rgb * uNight * (vec3(3.1,1.80,.78) * bk.b + spilled(${o.bake}) * 5.); }\n` : ''))
      .replace('#include <fog_fragment>', (o.post || '') + 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vRay); gl_FragColor.a = ' + (o.emit ? `clamp(${o.emit}, 0., 1.);` : '0.;'));
  };
  m.customProgramCacheKey = () => 'lit' + key; return m;
}
export const L = n => LAYER[n].toFixed(1);

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: GLSL + /* glsl */`varying vec3 vD;
    float n(vec2 p){ return texture2D(uNoise, p).r; }
    void main(){
      vec3 d = normalize(vD), c = skyBase(d); float sd = max(dot(d, uSun), 0.);
      if (d.y > -.02) {
        vec2 p = d.xz / (d.y + .13); p.x += uTime * .004;
        float f = n(p * vec2(.035,.085)) * .62 + n(p * vec2(.10,.24) + .3) * .28 + n(p * .55) * .10;
        float cov = smoothstep(.50, .70, f) * smoothstep(.0, .09, d.y), thick = smoothstep(.56, .78, f);
        vec3 lit = mix(vec3(.74,.46,.38), vec3(1.7,.78,.30), pow(sd, 3.)), dark = mix(vec3(.34,.29,.38), vec3(.62,.32,.26), pow(sd, 4.));
        vec3 night = mix(vec3(.05,.075,.12), vec3(.34,.42,.55), pow(sd, 9.)) * mix(1., .55, thick);
        c = mix(c, mix(mix(lit, dark, thick), night, uNight), cov * mix(.88, .72, uNight));
        if (uNight > .01) {
          vec3 q = d * 210.; vec3 g = floor(q); float r = fract(sin(dot(g, vec3(12.98,78.23,37.71))) * 43758.5);
          float st = step(.9962, r) * smoothstep(.5, .1, length(fract(q) - .5)) * (.5 + .5 * sin(uTime * 2. + r * 900.));
          c += uNight * vec3(.8,.9,1.) * st * 1.6 * smoothstep(.02, .3, d.y) * (1. - cov);
        }
      }
      float day = 1. - uNight;
      c += day * vec3(9.,5.6,2.3) * smoothstep(.99935, .99962, sd);
      vec3 rt = normalize(cross(uSun, vec3(0,1,0))), up = cross(rt, uSun); vec2 mp = vec2(dot(d, rt), dot(d, up)) / .026;
      float disc = smoothstep(1., .93, length(mp)) * step(0., dot(d, uSun));
      c = mix(c, vec3(3.1,3.3,3.4) * (.72 + .5 * n(mp * .16 + .5)), disc * uNight);
      gl_FragColor = vec4(c, max(smoothstep(.99935, .99962, sd) * day, disc * uNight * .55));
    }`
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), m); s.frustumCulled = false; s.renderOrder = 5; return s;
}

export function makeSea() {
  // depth of the water near the shore, baked once
  const w = 192, h = 512, x0 = -420, x1 = 620, z0 = Z_TOP + 100, z1 = Z_END - 340, d = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = Math.max(0, Math.min(255, (height(x0 + (x1 - x0) * (i + .5) / w, z0 + (z1 - z0) * (j + .5) / h) + 9) * 14));
  const t = new THREE.DataTexture(d, w, h, THREE.RedFormat); t.unpackAlignment = 1; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const m = new THREE.ShaderMaterial({
    defines: { MIRROR: 1 }, uniforms: { ...U, uDepth: { value: t }, uBox: { value: new THREE.Vector4(x0, x1, z0, z1) } },
    vertexShader: 'varying vec3 vP; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: GLSL + /* glsl */`varying vec3 vP; uniform sampler2D uDepth; uniform vec4 uBox;
    vec2 g(vec2 p){ return texture2D(uNoise, p).ba * 2. - 1.; }
    void main(){
      vec3 ray = vP - cameraPosition; float r = length(ray); vec3 v = ray / r; vec2 p = vP.xz; float t = uTime;
      vec2 a = g(p * .0042 + t * vec2(.003,.006)) * 1.2 + g(p * .017 + t * vec2(-.010,.013)) + g(p * .071 + t * vec2(.03,-.021)) * .8;
      vec3 n = normalize(vec3(a.x * .105, 1., a.y * .105)); float fade = 1. / (1. + r * .0011); n = normalize(mix(vec3(0,1,0), n, .35 + .65 * fade));
      vec3 R = reflect(v, n); R.y = abs(R.y) + .015; R = normalize(R);
      float fr = .025 + .975 * pow(1. - max(dot(-v, n), 0.), 5.);
      vec2 uv = vec2((p.x - uBox.x) / (uBox.y - uBox.x), (p.y - uBox.z) / (uBox.w - uBox.z));
      float dep = 9.; if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) dep = 9. - texture2D(uDepth, uv).r * 255. / 14.;
      vec3 deep = mix(vec3(.018,.095,.135), vec3(.004,.011,.024), uNight), shal = mix(vec3(.13,.40,.38), vec3(.016,.050,.068), uNight);
      vec3 c = mix(shal, deep, smoothstep(.2, 6., dep)); vec3 mir = skyBase(R); if (uSeaK > .01) { vec4 k = uSeaM * vec4(vP, 1.); vec2 uv2 = k.xy / k.w + n.xz * vec2(.30, .85) / (1. + r * .006); float ok = smoothstep(0., .04, uv2.x) * smoothstep(1., .96, uv2.x) * smoothstep(0., .04, uv2.y) * smoothstep(1., .96, uv2.y); mir = mix(mir, min(textureLod(uSeaR, uv2, .6).rgb, vec3(4.)), uSeaK * ok * step(0., k.w)); }
      c = mix(c, mir, clamp(fr * 1.15 + .03 * uSeaK, 0., .94));
      float s = max(dot(R, uSun), 0.); vec3 gl = mix(vec3(22.,9.5,2.9), vec3(3.2,3.9,4.6), uNight); float spark = pow(s, 900.) * .55 + pow(s, 130.) * .055;
      c += gl * spark;
      float w1 = texture2D(uNoise, p * .03 + t * .01).r, w2 = texture2D(uNoise, p * .11 - t * .012).r;
      float line = sin(dep * 2.6 + t * .75 + w1 * 7.) * .5 + .5;
      float foam = smoothstep(3.2, .1, dep) * smoothstep(.72, .98, line + (w2 - .5) * .7) + smoothstep(.55, .0, dep + (w2 - .5) * .8);
      c = mix(c, mix(vec3(.92,.66,.48), vec3(.16,.21,.27), uNight), clamp(foam, 0., 1.) * .8);
      gl_FragColor = vec4(haze(c, ray), clamp(spark * 1.4, 0., .8));
    }`
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000), m); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0, -1000); sea.frustumCulled = false; sea.renderOrder = 4; return sea;
}

// ---- the camera's own part: emissive bloom, light shafts, tone curve, colour grade
export function makeFilm(renderer, small) {
  const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o }), STEPS = small ? 5 : 6;
  const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), scene = rt({ depthBuffer: true, samples: small ? 2 : 4, depthTexture: depth }), fog = rt(), fogB = rt(), down = Array.from({ length: STEPS }, () => rt()), up = Array.from({ length: STEPS - 1 }, () => rt()), rays = rt();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; const sc = new THREE.Scene(); sc.add(quad);
  const mat = (u, f) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v;' + f }), px = () => ({ value: new THREE.Vector2() });
  // 1. keep what emits light (alpha holds how much), and only the very hottest highlights besides; calm single hot pixels
  const pick = mat({ t: { value: null }, d: px(), k: U.uNight }, /* glsl */`uniform sampler2D t; uniform vec2 d; uniform float k;
    vec4 tap(vec2 o){ vec4 s = texture2D(t, v + o * d); vec3 c = min(s.rgb, vec3(14.)); float l = max(c.r, max(c.g, c.b)), hot = smoothstep(mix(3.2, 1.6, k), mix(8., 4., k), l) * .35; c *= max(clamp(s.a, 0., 1.), hot); return vec4(c, 1.) / (1. + max(c.r, max(c.g, c.b)) * .35); }
    void main(){ vec4 c = tap(vec2(-1.)) + tap(vec2(1., -1.)) + tap(vec2(-1., 1.)) + tap(vec2(1.)) + tap(vec2(0.)) * 2.; gl_FragColor = vec4(c.rgb / c.a, 1.); }`);
  // 2. shrink it step by step, 3. then add the steps back together from the widest up
  const less = mat({ t: { value: null }, d: px() }, 'uniform sampler2D t; uniform vec2 d; vec3 f(float x, float y){ return texture2D(t, v + vec2(x, y) * d).rgb; } void main(){ vec3 c = f(0.,0.) * .125 + (f(-1.,-1.) + f(1.,-1.) + f(-1.,1.) + f(1.,1.)) * .125 + (f(-2.,0.) + f(2.,0.) + f(0.,-2.) + f(0.,2.)) * .0625 + (f(-2.,-2.) + f(2.,-2.) + f(-2.,2.) + f(2.,2.)) * .03125; gl_FragColor = vec4(c, 1.); }');
  const more = mat({ t: { value: null }, b: { value: null }, d: px(), w: { value: 1 } }, 'uniform sampler2D t, b; uniform vec2 d; uniform float w; vec3 f(float x, float y){ return texture2D(t, v + vec2(x, y) * d).rgb; } void main(){ vec3 c = f(0.,0.) * 4. + (f(-1.,0.) + f(1.,0.) + f(0.,-1.) + f(0.,1.)) * 2. + f(-1.,-1.) + f(1.,-1.) + f(-1.,1.) + f(1.,1.); gl_FragColor = vec4(texture2D(b, v).rgb + c / 16. * w, 1.); }');
  const shaft = mat({ t: { value: null }, p: px() }, 'uniform sampler2D t; uniform vec2 p; void main(){ vec2 q = v, s = (p - v) / 26.; vec3 c = vec3(0); float w = 1.; float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.99,78.23))) * 43758.5); q += s * j; for (int i = 0; i < 26; i++) { c += texture2D(t, q).rgb * w; q += s * .92; w *= .955; } gl_FragColor = vec4(c / 26., 1.); }');
  // light in the air: walk from the eye into the scene and ask the shadow map, at each step, whether the sun gets there
  const LN = 6, air = mat({ z: { value: null }, sm: { value: null }, SM: { value: new THREE.Matrix4() }, PI: { value: new THREE.Matrix4() }, VI: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, ld: { value: new THREE.Vector3() }, steps: { value: 24 }, lamp: { value: Array.from({ length: LN }, () => new THREE.Vector3(0, -999, 0)) }, neon: { value: new THREE.Vector3(0, -999, 0) }, tint: { value: new THREE.Color() }, n: U.uNight, T: U.uTime, noi: U.uNoise }, /* glsl */`
    #include <packing>
    uniform sampler2D z, sm, noi; uniform mat4 SM, PI, VI; uniform vec3 eye, ld, lamp[${LN}], neon, tint; uniform float steps, n, T;
    float open(vec3 p) { vec4 q = SM * vec4(p, 1.); vec3 c = q.xyz / q.w; if (c.x < .004 || c.x > .996 || c.y < .004 || c.y > .996 || c.z > 1.) return 1.; float d = unpackRGBAToDepth(texture2D(sm, c.xy)), e = min(min(c.x, 1. - c.x), min(c.y, 1. - c.y)); return mix(1., step(c.z - .0012, d), smoothstep(0., .08, e)); }
    void main() {
      float dz = texture2D(z, v).r; vec4 h = PI * vec4(v * 2. - 1., dz * 2. - 1., 1.); vec3 w = (VI * vec4(h.xyz / h.w, 1.)).xyz, ray = w - eye; float len = length(ray); ray /= len; float far = min(len, dz > .9999 ? 46. : 82.);
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), dt = far / steps, cs = dot(ray, ld), g = .60, hg = (1. - g * g) / pow(1. + g * g - 2. * g * cs, 1.5) * .0796 + .006;
      vec3 sunC = mix(vec3(1.75,.80,.30), vec3(.16,.24,.39), n), acc = vec3(0.); float T0 = 1.;
      for (float i = 0.; i < 32.; i++) { if (i >= steps) break; float s = (i + jit) * dt; vec3 p = eye + ray * s;
        float wisp = texture2D(noi, p.xz * .018 + vec2(T * .006, p.y * .03)).r, den = (mix(.0011, .0021, n) + mix(.0046, .0062, n) * smoothstep(.38, .66, wisp) * exp(-max(p.y - eye.y + 2., 0.) * .16)); 
        vec3 L = sunC * hg * open(p);
        if (n > .02) { for (int k = 0; k < ${LN}; k++) { vec3 q = p - lamp[k]; float r2 = dot(q, q); if (r2 < 170.) { float c = -q.y / sqrt(r2 + .02), cone = smoothstep(.42, .86, c); L += n * vec3(9.5,4.8,1.8) * (cone * 1.5 + .06) / (1. + r2 * .30); } }
          vec3 q = p - neon; float r2 = dot(q * vec3(1., 1.3, 1.), q); L += n * tint * 4.2 / (1.5 + r2 * .10) * step(r2, 900.); }
        acc += L * den * dt * T0; T0 *= exp(-den * dt * .55); }
      gl_FragColor = vec4(acc, min(len, 400.));
    }`);
  const calm = mat({ t: { value: null }, d: px() }, 'uniform sampler2D t; uniform vec2 d; void main(){ vec4 c = texture2D(t, v); vec3 s = c.rgb; float w = 1.; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec4 q = texture2D(t, v + d * float(i)); float k = exp(-float(i * i) * .16) * exp(-abs(q.a - c.a) / (.6 + c.a * .08)); s += q.rgb * k; w += k; } gl_FragColor = vec4(s / w, c.a); }');
  // depth of field. first how far out of focus each point is (minus in front, plus behind), then an even disc of samples as wide as that
  const ZD = 'uniform sampler2D zt; uniform vec2 zp; uniform vec4 lens; float dist(vec2 u){ float d = texture2D(zt, u).r * 2. - 1.; return zp.y / (d - zp.x); } float soft(float d){ return d < lens.x ? -clamp((lens.x - d) / (lens.x * .55 + .05), 0., 1.) : clamp((d - lens.y) / lens.z, 0., 1.) * lens.w; }';
  const lens = { value: new THREE.Vector4(0, 60, 200, .5) }, zp = px(), zt = { value: depth }, coc = mat({ t: { value: null }, zt, zp, lens, d: px() }, 'uniform sampler2D t; uniform vec2 d;' + ZD + 'void main(){ vec3 c = min((texture2D(t, v + d * vec2(-.5)).rgb + texture2D(t, v + d * vec2(.5, -.5)).rgb + texture2D(t, v + d * vec2(-.5, .5)).rgb + texture2D(t, v + d * .5).rgb) * .25, vec3(16.)); gl_FragColor = vec4(c, soft(dist(v))); }');
  const disc = mat({ t: { value: null }, d: px() }, `uniform sampler2D t; uniform vec2 d; void main(){ vec4 c = texture2D(t, v); float own = max(c.a, 0.), nw = max(-c.a, 0.), W = 1.; vec3 s = c.rgb; for (int i = 0; i < ${small ? 18 : 30}; i++) { float f = (float(i) + .5) / ${small ? 18 : 30}., r = sqrt(f), a = float(i) * 2.399963; vec4 q = texture2D(t, v + vec2(cos(a), sin(a)) * r * d);
    float k = q.a < 0. ? -q.a : min(q.a, own), w = smoothstep(r - .10, r + .06, k) * (1. + .22 * min(max(q.r, max(q.g, q.b)), 9.)); s += q.rgb * w; W += w; if (q.a < 0.) nw += w * .09; } gl_FragColor = vec4(s / W, clamp(nw, 0., 1.)); }`), half1 = rt(), half2 = rt();
  const out = mat({ bl: { value: null }, lens, dofK: { value: 1 }, air: { value: null }, zt: { value: null }, zp: px(), ap: px(), ak: { value: 0 }, t: { value: null }, g: { value: null }, r: { value: null }, k: { value: 0 }, n: U.uNight, z: U.uTime, sp: { value: 0 }, dim: { value: 0 }, glow: { value: 1 }, grade: { value: 1 } }, /* glsl */`
    uniform sampler2D t, g, r, air, zt, bl; uniform vec2 zp, ap; uniform vec4 lens; uniform float dofK, k, n, z, sp, dim, glow, grade, ak;
    float dist(vec2 u){ float d = texture2D(zt, u).r * 2. - 1.; return zp.y / (d - zp.x); }
    float soft(float d){ return clamp((d - lens.y) / lens.z, 0., 1.) * lens.w; }
    vec3 inAir(){ float d = min(dist(v), 400.); vec2 f = v / ap - .5, i = floor(f); f -= i; vec3 s = vec3(0.); float w = 0.; for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec4 q = texture2D(air, (i + vec2(x, y) + .5) * ap); float b = (x == 0 ? 1. - f.x : f.x) * (y == 0 ? 1. - f.y : f.y) * (1. / (.05 + abs(q.a - d) / (1. + d * .1))) + 1e-5; s += q.rgb * b; w += b; } return s / w; }
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
    // each time of day has its own look: teal shadows under gold light, or deep blue under sodium lamps
    vec3 look(vec3 c) {
      vec3 lift = mix(vec3(-.006,.006,.026), vec3(-.010,.004,.030), n), gamma = mix(vec3(1.0,.985,1.01), vec3(.985,1.0,1.035), n), gain = mix(vec3(1.02,.985,.985), vec3(1.05,1.0,.955), n);
      c = pow(max(c * gain + lift * (1. - c), 0.), 1. / gamma); float l = lum(c);
      vec3 sh = mix(vec3(-.034,.006,.046), vec3(-.026,-.002,.036), n), hi = mix(vec3(.026,-.002,-.012), vec3(.036,.012,-.030), n);
      c += sh * (1. - smoothstep(.0, .46, l)) * smoothstep(.0, .10, l) + hi * smoothstep(.48, .95, l) * (1. - smoothstep(.95, 1., l));
      float p = mix(.44, .30, n), con = mix(1.17, 1.13, n); l = lum(c); float y = p + (l - p) * con; y = mix(y, smoothstep(-.02, 1.02, y), .35); vec3 x = p + (c - p) * con; c = mix(x, c * y / max(l, 1e-3), mix(.70, .35, n)); float top = max(c.r, max(c.g, c.b)); if (top > 1.) c = mix(c / top, vec3(1.), clamp((top - 1.) * .6, 0., 1.)); l = lum(c);
      float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); return clamp(mix(vec3(l), c, 1. + mix(.06, .16, n) * (1. - smoothstep(.15, .75, sat))), 0., 1.);
    }
    void main(){
      vec2 q = v - .5; float e = dot(q, q); vec2 ca = q * e * (.0035 + .006 * sp);
      vec3 c = vec3(texture2D(t, v - ca).r, texture2D(t, v).g, texture2D(t, v + ca).b);
      if (sp > .01) { vec2 o = q * e * .05 * sp; c = c * .4 + (texture2D(t, v - o).rgb + texture2D(t, v - o * 2.).rgb + texture2D(t, v - o * 3.).rgb) * .2; }
      if (dofK > .5) { vec4 q = texture2D(bl, v); c = mix(c, q.rgb, max(smoothstep(.03, .20, soft(dist(v))), smoothstep(.05, .45, q.a))); }
      if (ak > .001) c += inAir() * ak;
      vec3 b = texture2D(g, v).rgb; c += b * vec3(1.06, .98, .94) * glow * mix(.080, .130, n) + texture2D(r, v).rgb * k;
      c *= mix(.86, 1.42, n) * (1. - e * mix(.58, .72, n)); c *= mix(vec3(1.05,.975,.985), vec3(1.), n);
      float pk = max(c.r, max(c.g, c.b)) + 1e-4; vec3 keep = c / pk * aces(vec3(pk)); c = mix(aces(c), mix(keep, vec3(1.), smoothstep(1.8, 11., pk)), .62);
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c = mix(c, look(c), grade);
      c = c * (1. - dim) + (fract(sin(dot(gl_FragCoord.xy + fract(z) * 61., vec2(12.9898,78.233))) * 43758.5) - .5) * mix(.020, .028, n);
      gl_FragColor = vec4(c, 1.);
    }`);
  const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); }, v = new THREE.Vector3(); let W = 4, H = 4;
  return {
    out: out.uniforms,
    size(w, h) { W = w; H = h; scene.setSize(w, h); down.forEach((r, i) => r.setSize(Math.max(1, w >> i + 1), Math.max(1, h >> i + 1))); up.forEach((r, i) => r.setSize(Math.max(1, w >> i + 1), Math.max(1, h >> i + 1))); rays.setSize(w >> 2 || 1, h >> 2 || 1); for (const r of [half1, half2]) r.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); const q = small ? 4 : 3; for (const r of [fog, fogB]) r.setSize(Math.max(1, Math.round(w / q)), Math.max(1, Math.round(h / q))); },
    lens: lens.value, dof: 1, air, volume: 1, // 0 switches the light in the air off
    render(world, camera) {
      renderer.setRenderTarget(scene); renderer.render(world, camera);
      const O = out.uniforms, A = air.uniforms, sun = this.sun, e = camera.projectionMatrix.elements; O.ak.value = 0; O.zp.value.set(-e[10], e[14]); zp.value.copy(O.zp.value); O.zt.value = depth; O.dofK.value = this.dof;
      if (this.dof) { coc.uniforms.t.value = scene.texture; coc.uniforms.d.value.set(1 / W, 1 / H); pass(coc, half1); disc.uniforms.t.value = half1.texture; const q = .0125 * (this.wide || 1); disc.uniforms.d.value.set(q * H / W, q); pass(disc, half2); O.bl.value = half2.texture; }
      if (this.volume > 0 && sun?.shadow.map) {
        A.z.value = depth; A.sm.value = sun.shadow.map.texture; A.SM.value.copy(sun.shadow.matrix); A.PI.value.copy(camera.projectionMatrixInverse); A.VI.value.copy(camera.matrixWorld); A.eye.value.setFromMatrixPosition(camera.matrixWorld); A.ld.value.copy(U.uSun.value); pass(air, fog);
        const a = 1 / fog.width, b = 1 / fog.height; calm.uniforms.t.value = fog.texture; calm.uniforms.d.value.set(a, 0); pass(calm, fogB); calm.uniforms.t.value = fogB.texture; calm.uniforms.d.value.set(0, b); pass(calm, fog);
        O.ap.value.set(a, b); O.air.value = fog.texture; O.ak.value = this.volume;
      }
      pick.uniforms.t.value = scene.texture; pick.uniforms.d.value.set(1 / W, 1 / H); pass(pick, down[0]);
      for (let i = 1; i < STEPS; i++) { less.uniforms.t.value = down[i - 1].texture; less.uniforms.d.value.set(1 / down[i - 1].width, 1 / down[i - 1].height); pass(less, down[i]); }
      let wide = down[STEPS - 1]; for (let i = STEPS - 2; i >= 0; i--) { more.uniforms.t.value = wide.texture; more.uniforms.b.value = down[i].texture; more.uniforms.d.value.set(1 / wide.width, 1 / wide.height); more.uniforms.w.value = 1.08; pass(more, up[i]); wide = up[i]; }
      v.copy(U.uSun.value).multiplyScalar(1000).add(camera.position).project(camera);
      const f = v.z < 1 ? Math.max(0, 1 - Math.max(Math.abs(v.x), Math.abs(v.y)) * .55) : 0;
      shaft.uniforms.t.value = down[1].texture; shaft.uniforms.p.value.set(v.x * .5 + .5, v.y * .5 + .5); if (f > 0) pass(shaft, rays);
      const o = out.uniforms; o.t.value = scene.texture; o.g.value = up[0].texture; o.r.value = rays.texture; o.k.value = f * mix(.10, .13, U.uNight.value); pass(out, null);
    }
  };
}
