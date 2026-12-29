// Procedural instancing: nothing here is stored per plant. The vertex shader works out every blade
// and flower from its instance number, in a window that travels along the road with the rider.
import * as THREE from 'three';
import { S0, S1, beside, height, clamp } from './path.js';
import { U, lit } from './fx.js';

export const F = { uGround: { value: null }, uS: { value: 0 }, uSpan: { value: 130 } };
const HALF = 30, COLS = 61;
let ROWS = 0, STEP = 3;
function ground(quality) { // where the land is, on a grid that follows the road
  STEP = quality ? 3 : 4; ROWS = Math.floor((S1 - 20 - S0) / STEP) + 1; const d = new Float32Array(COLS * ROWS * 4);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const p = beside(S0 + j * STEP, i - HALF), k = (j * COLS + i) * 4; d[k] = p.x; d[k + 1] = height(p.x, p.z); d[k + 2] = p.z; }
  const t = new THREE.DataTexture(d, COLS, ROWS, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; F.uGround.value = t;
}
const GEN = () => /* glsl */`
uniform highp sampler2D uGround; uniform float uS, uSpan;
float h1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
vec3 landAt(float s, float d) { vec2 g = vec2(clamp(d + ${HALF.toFixed(1)}, 0., ${(COLS - 1.01).toFixed(2)}), clamp((s - (${S0.toFixed(1)})) / ${STEP.toFixed(1)}, 0., ${(ROWS - 1.01).toFixed(2)})); ivec2 i = ivec2(g); vec2 f = fract(g);
  return mix(mix(texelFetch(uGround, i, 0).xyz, texelFetch(uGround, i + ivec2(1, 0), 0).xyz, f.x), mix(texelFetch(uGround, i + ivec2(0, 1), 0).xyz, texelFetch(uGround, i + ivec2(1, 1), 0).xyz, f.x), f.y); }
// a fixed spot for this number that repeats every uSpan metres, so plants stay put while the window moves
float along(float n, float back) { float a = h1(n) * uSpan; return uS - back + mod(a - (uS - back), uSpan); }
`;

export function makeField(quality) {
  ground(quality); const g = new THREE.Group(), N = quality ? 34000 : 11000, BL = quality ? 5 : 4;
  const pos = [], ix = []; for (let b = 0; b < BL; b++) { const k = pos.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [-.72, .45], [.72, .45], [0, 1]]) pos.push(x, y, b); ix.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4); }
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); geo.setIndex(ix); geo.instanceCount = N;
  const m = lit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .72 }), 'field', {
    uniforms: F, vars: 'varying vec4 vG; varying float vF; varying vec2 vSD;', bake: 'vSD', vhead: GEN(),
    vert: /* glsl */`
      float id = float(gl_InstanceID), blade = position.z, r1 = h1(id + 31.7), r2 = h1(id * 1.7 + 9.2), r3 = h1(id * 2.3 + 55.), r4 = h1(id * .77 + blade * 13.1), r5 = h1(id * 1.13 + blade * 7.7);
      float s = along(id, 12.), side = r1 < .5 ? -1. : 1., d = side * (5.35 + pow(r2, 1.9) * 22.); vec3 P = landAt(s, d);
      float patch_ = textureLod(uNoise, P.xz * .024, 0.).r, far = s - uS, keep = smoothstep(uSpan - 14., uSpan - 55., far) * smoothstep(-12., -8., far);
      float grow = smoothstep(.40, .56, patch_ + (r3 - .5) * .16) * smoothstep(1.9, 4.6, P.y) * keep * smoothstep(5.3, 6.4, abs(d) + r3 * .7);
      float tall = mix(.20, .62, r3 * r3) * mix(.7, 1.25, r5) * grow, flower = step(.955, r3) * step(blade, .5); tall *= 1. + flower * .5;
      float a = r4 * 6.2832, lean = .18 + r5 * .42; vec2 dir = vec2(cos(a), sin(a)), across = vec2(-dir.y, dir.x); float t = position.y;
      vec2 root = (vec2(h1(id + blade * 3.1), h1(id * 1.9 + blade * 5.3)) - .5) * .42; float wind = sin(uTime * 1.7 + P.x * .35 + P.z * .22) * .5 + sin(uTime * 3.9 + P.x * 1.3 + id) * .18, gust = texture2D(uNoise, P.xz * .006 + uTime * .02).r;
      vec2 off = dir * lean * t * t + vec2(.8, .35) * wind * (.12 + gust * .35) * t * t; float wide = (.0085 + .012 * smoothstep(8., 70., far)) * (1. - t * .35) * (1. + r3);
      transformed = P + vec3(root.x, -.03, root.y) + vec3(off.x * tall, t * tall * (1. - lean * t * .35), off.y * tall) + vec3(across.x, 0., across.y) * position.x * wide * step(.01, grow);
      vG = vec4(t, r3, patch_, flower); vF = r5; vSD = vec2(s, d);
      `, vnorm: 'objectNormal = normalize(vec3(0., 1., 0.) + .25 * vec3(sin(float(gl_InstanceID)), 0., cos(float(gl_InstanceID) * 1.7)));',
    frag: /* glsl */`
      vec3 dry = mix(vec3(.46,.34,.10), vec3(.30,.33,.07), smoothstep(.45, .62, vG.z)), tip = mix(dry * 1.45, vec3(.62,.50,.20), vF * .6); diffuseColor.rgb = mix(dry * .30, tip, pow(clamp(vG.x, 0., 1.), .8));
      vec3 petal = vF < .4 ? vec3(.95,.90,.80) : vF < .7 ? vec3(1.,.55,.08) : vec3(.86,.22,.42); diffuseColor.rgb = mix(diffuseColor.rgb, petal, vG.w * smoothstep(.62, .80, vG.x));`,
    glow: 'float tl = pow(max(dot(normalize(vRay), uSun), 0.), 3.); totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.5,.86,.26), vec3(.10,.14,.20), uNight) * tl * clamp(vG.x, 0., 1.);'
  });
  const grass = new THREE.Mesh(geo, m); grass.frustumCulled = false; grass.receiveShadow = true; g.add(grass);

  return { group: g, grass, thin(k) { geo.instanceCount = Math.round(N * k); } };
}
