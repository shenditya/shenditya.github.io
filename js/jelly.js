// Clear jelly. For each layer: measure how much coloured jelly lies along every ray, copy what is already drawn, then draw the
// surface bending that picture, soaking it in colour, and adding the glow, gloss and bubbles.
import * as THREE from 'three';
// noise, worked out once and kept in a small block of texture: far cheaper than computing it for every pixel
const noise3 = () => { const n = 32, d = new Uint8Array(n * n * n * 4); let r = 7; for (let i = 0; i < d.length; i++) { r = (r * 1103515245 + 12345) & 0x7fffffff; d[i] = r >> 16; } const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
export const NL = 8, U = { tNoise: { value: noise3() }, uT: { value: 0 }, uNight: { value: 0 }, uView: { value: new THREE.Vector2(20, 20) }, uL: { value: new THREE.Vector3(.38, .80, .46).normalize() }, uCam: { value: new THREE.Vector3(1, 1, 1) }, uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, 1)) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, tShade: { value: null }, uShade: { value: new THREE.Matrix4() }, tBack: { value: null }, tThick: { value: null }, uFine: { value: 1 }, uTurn: { value: new THREE.Vector2(1, 0) }, uReal: { value: 1 }, uFocus: { value: new THREE.Vector3(0, 4, 9) } };
const OBJ = { uH: { value: 1 }, uSq: { value: 0 }, uBend: { value: new THREE.Vector3() }, uWave: { value: new THREE.Vector4() }, uPh: { value: 0 }, uTint: { value: new THREE.Vector4() }, uSoft: { value: 1 }, uLit: { value: 0 }, uRigOn: { value: 0 }, uBlink: { value: 0 }, uRig: { value: Array.from({ length: 5 }, () => new THREE.Matrix3()) } };
export const at = (x, y, z) => new THREE.Vector3(x, y, z);

// bones: right arm, left arm, right leg, left leg, head. each point of the character knows how much it belongs to each
const VERT = `attribute vec4 rig; uniform float uRigOn, uBlink; uniform mat3 uRig[5];
void joint(inout vec3 p, inout vec3 n, mat3 m, vec3 o, float w) { if (w <= 0.) return; vec3 q = o + m * (p - o); p = mix(p, q, w); n = normalize(mix(n, m * n, w)); }
void bones(inout vec3 p, inout vec3 n) { if (rig.w > .5) { vec3 u = vec3(0., .921, -.389); p -= u * dot(p - vec3(0., 1.262, .145), u) * uBlink * .86; } joint(p, n, uRig[4], vec3(0., .84, 0.), rig.z); if (rig.x > 0.) joint(p, n, uRig[0], vec3(.19, .70, 0.), rig.x); else joint(p, n, uRig[1], vec3(-.19, .70, 0.), -rig.x); if (rig.y > 0.) joint(p, n, uRig[2], vec3(.115, .38, 0.), rig.y); else joint(p, n, uRig[3], vec3(-.115, .38, 0.), -rig.y); }
attribute vec3 flav, prm; uniform vec3 uCam; uniform float uH, uSq, uPh, uSoft; uniform vec3 uBend; uniform vec4 uWave, uTint; varying vec3 vN, vW, vO, vF, vM, vS; varying float vZ, vI;
void main() { vI = 0.; vec3 p = position, n = normal; if (uRigOn > .5) bones(p, n); float h = clamp(p.y / uH, 0., 1.2), s = 1. + uSq, r = 1. / sqrt(max(s, .3));
  float d = distance(p, uWave.xyz), e = exp(-d * 2.4) * uWave.w; vec3 dir = (p - uWave.xyz) / max(d, .001); p += n * sin(d * 8. - uPh) * e; n = normalize(n - (dir - n * dot(dir, n)) * 8. * cos(d * 8. - uPh) * e);
  p.y *= s; p.xz *= r; n = normalize(vec3(n.x * s, n.y * r, n.z * s)); float a = uBend.z * h, c = cos(a), q = sin(a); p.xz = mat2(c, q, -q, c) * p.xz; n.xz = mat2(c, q, -q, c) * n.xz;
  vec2 b = uBend.xy * h * h * uH; p.xz += b; p.y -= dot(b, b) * .35 / max(uH, .2); n = normalize(n - vec3(0., dot(n.xz, uBend.xy) * 2. * h, 0.));
  mat4 mm = modelMatrix;
  #ifdef USE_INSTANCING
    mm = modelMatrix * instanceMatrix; vI = length(instanceMatrix[1].xyz);
  #endif
  vO = position; vS = -normalize(transpose(mat3(mm)) * uCam); vF = mix(flav, uTint.rgb, uTint.a * step(flav.g, .002) * step(.2, flav.r)); vM = prm;
  // a new cap brings its outfit: the sweater in the same colour, the trousers in a deeper shade of it
  if (uRigOn > .5 && uTint.a > .0) { float top = step(.35, flav.r) * step(flav.g, .012) * step(flav.b, .05), low = step(.60, flav.r) * step(flav.r, .86) * step(.30, flav.g) * step(flav.b, .16); vF = mix(vF, uTint.rgb, top * uTint.a); vF = mix(vF, mix(uTint.rgb * .42, vec3(.10,.085,.09), .30) + .012, low * uTint.a); }
  #ifdef USE_INSTANCING_COLOR
    vF = instanceColor;
  #endif
  vec4 w = mm * vec4(p, 1.); w.y = max(w.y, -1.03); vW = w.xyz; vN = normalize(mat3(mm) * n); vec4 v = viewMatrix * w; vZ = v.z - (viewMatrix * mm * vec4(0., uH * .5, 0., 1.)).z; gl_Position = projectionMatrix * v; }`;
const LIB = `uniform float uT, uNight, uFine, uReal; uniform highp sampler3D tNoise; uniform vec2 uView, uTurn; uniform vec3 uL, uCam; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform sampler2D tShade; uniform mat4 uShade;
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float deep(vec3 w) { return clamp(dot(w, normalize(uCam)) / 60. + .5, 0., 1.); }
// smooth noise with three independent channels: the uneven skin of something poured into a mould and left to set
vec3 h3(vec3 p) { return texelFetch(tNoise, ivec3(mod(p, 32.)), 0).rgb; }
vec3 vn(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return textureLod(tNoise, (i + f + .5) / 32., 0.).rgb; }
// a photographer's table: one big soft box above, a strip to the side, a low rim light behind, darkness between them
float box(vec2 p, vec2 c, vec2 h, float r, float s) { vec2 d = abs(p - c) - h + r; return smoothstep(s, -s, length(max(d, 0.)) - r); }
vec3 photo(vec3 r, float blur) { r.xz = vec2(r.x * uTurn.x - r.z * uTurn.y, r.x * uTurn.y + r.z * uTurn.x); float up = r.y; vec3 c = mix(vec3(.62,.44,.44), vec3(.30,.25,.28), smoothstep(-.7, .15, up)); c = mix(c, vec3(.16,.14,.17), smoothstep(.1, .9, up)); c = mix(c, c * vec3(.14,.12,.24), uNight);
  vec3 f = normalize(vec3(-.10, .72, .69)), x = normalize(cross(vec3(0., 1., 0.), f)), y = cross(f, x); float z = dot(r, f); if (z > .02) { vec2 p = vec2(dot(r, x), dot(r, y)) / z; float b = box(p, vec2(-.05, .05), vec2(.52, .40), .10, .035 + blur); c += b * mix(vec3(6.4,6.1,5.7), vec3(1.1,1.35,2.2), uNight) * (.62 + .38 * smoothstep(-.6, .5, p.y)); }
  vec3 g = normalize(vec3(.94, .22, .26)); vec3 gx = normalize(cross(vec3(0., 1., 0.), g)), gy = cross(g, gx); z = dot(r, g); if (z > .02) { vec2 p = vec2(dot(r, gx), dot(r, gy)) / z; c += box(p, vec2(0.), vec2(.10, .85), .09, .04 + blur) * mix(vec3(2.6,2.7,3.), vec3(1.2,.5,1.5), uNight); }
  g = normalize(vec3(-.55, .16, -.82)); c += pow(max(dot(r, g), 0.), 14.) * mix(vec3(1.5,1.35,1.2), vec3(.5,.35,.9), uNight); return c; }
// light that reaches a surface through the jelly above it: tinted, dark at the rim, gathered in the middle
vec3 through(vec3 w) { vec4 c = uShade * vec4(w, 1.); vec2 u = c.xy * .5 + .5; if (min(u.x, u.y) < .002 || max(u.x, u.y) > .998) return vec3(1.); 
  if (uReal > .5) { // real jelly throws a dense coloured shadow with a hot, wavering heart where the light is gathered
    vec4 a = textureLod(tShade, u, .6) * .55 + textureLod(tShade, u, 2.) * .45, b = textureLod(tShade, u, 4.), o = textureLod(tShade, u, 5.2); float s = 1. - exp(-max(a.a, 0.) * 4.5), wob = vn(vec3(w.xz * 3.2, uT * .05)).x; float g = clamp((a.a - b.a) * 1.7 + (wob - .5) * .5 * s, -.55, 1.1);
    vec3 t = exp(-max(a.rgb, 0.) * 1.0); float ao = 1. - .30 * (1. - exp(-max(o.a, 0.) * 2.2)); vec3 lit = t * (1. - .52 * s) + t * t * pow(max(g, 0.), 1.6) * s * 2.6; return max(lit * (1. + min(g, 0.) * s * .7), 0.) * ao; }
  vec4 a = textureLod(tShade, u, 1.2) * .5 + textureLod(tShade, u, 2.6) * .5, b = textureLod(tShade, u, 4.2);
  vec3 t = exp(-max(a.rgb, 0.) * 1.15); float g = clamp((a.a - b.a) * 1.5, -.45, .8), s = 1. - exp(-max(a.a, 0.) * 3.2); return t * (1. - .34 * s) * (1. + g * s * 1.25); }
vec3 lamps(vec3 w, vec3 n, float wrap) { vec3 s = vec3(0.); for (int i = 0; i < ${NL}; i++) { vec3 d = uLP[i].xyz - w; float r2 = dot(d, d); s += uLC[i] * (max(dot(n, d) / sqrt(r2 + .01), 0.) * (1. - wrap) + wrap) / (1. + r2 / uLP[i].w); } return s; }
float pane(vec2 p, vec2 c, vec2 h, float s) { vec2 d = abs(p - c) - h; return smoothstep(s, -s, max(d.x, d.y)); }
// the room the jelly reflects: a tall window with bars, a strip light, a soft ceiling
vec3 studio(vec3 r) { r.xz = vec2(r.x * uTurn.x - r.z * uTurn.y, r.x * uTurn.y + r.z * uTurn.x); vec3 c = mix(mix(vec3(.55,.42,.46), vec3(1.0,.93,.95), smoothstep(-.4, .9, r.y)), mix(vec3(.05,.03,.09), vec3(.16,.12,.26), smoothstep(-.4, .9, r.y)), uNight); vec3 f = normalize(vec3(.05, .50, .86)), x = normalize(cross(vec3(0., 1., 0.), f)), y = cross(f, x); float z = dot(r, f); if (z > .05) { vec2 p = vec2(dot(r, x), dot(r, y)) / z; float w = pane(p, vec2(-.10, .16), vec2(.40, .52), .02); w *= smoothstep(.012, .03, abs(p.x + .10)) * smoothstep(.012, .03, abs(p.y - .20)); c += w * mix(vec3(4.6,4.4,4.1), vec3(.9,1.15,1.9), uNight); c += pane(p, vec2(1.25, .1), vec2(.09, .9), .04) * mix(vec3(2.4), vec3(.6,.35,.9), uNight); } return c; }
`;
const mk = (frag, o = {}, uni = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...OBJ, ...uni }, vertexShader: VERT, fragmentShader: LIB + 'varying vec3 vN, vW, vO, vF, vM, vS; varying float vZ, vI;' + frag, ...o });
const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide };
const thickM = mk('void main() { float s = (gl_FrontFacing ? 1. : -1.) * vZ; gl_FragColor = vec4(-log(clamp(vF, .015, .995)) * vM.x, 1.) * s; }', ADD);

const jellyM = mk(`uniform sampler2D tBack, tThick; uniform float uLit;
// gelatin as it really is: light bends going in and again coming out, colour deepens with the path it travels, a little haze,
// fine trapped air, a skin that is never quite flat, and the lamp gathered into a glow on the far side
vec3 gelatin() { vec2 px = 1. / vec2(textureSize(tBack, 0)), uv = gl_FragCoord.xy * px; vec3 V = normalize(uCam), N0 = normalize(vN); if (dot(N0, V) < 0.) N0 = -N0;
  float milk = smoothstep(.12, .75, vM.y), clear = 1. - milk; vec3 w1 = vn(vO * 4.2 + 3.) - .5, w2 = vn(vO * 19.) - .5, w3 = vn(vO * 70.) - .5; vec3 N = normalize(N0 + (w1 * .085 + w2 * .040) * (1. - .4 * milk) + w3 * (.018 + .03 * milk));
  vec3 n = normalize((viewMatrix * vec4(N, 0.)).xyz); vec4 q = texture2D(tThick, uv); float th = max(q.a, .012); float e = 5.; vec2 dth = vec2(texture2D(tThick, uv + vec2(e, 0.) * px).a - texture2D(tThick, uv - vec2(e, 0.) * px).a, texture2D(tThick, uv + vec2(0., e) * px).a - texture2D(tThick, uv - vec2(0., e) * px).a) / (2. * e * px * uView); dth = clamp(dth, -2.5, 2.5); dth *= 1. - smoothstep(1.4, 3., length(dth));
  float nv = clamp(dot(N, V), 0., 1.), edge = 1. - nv, rim = pow(edge, 3.); vec3 sig = -log(clamp(vF, .012, .99)) * vM.x;
  bool ball = vI > 0.; if (ball) { th = 2. * vI * max(nv, .05); sig *= .72; q.rgb = sig * th * 1.5; dth = -n.xy * 1.4; }
  #ifdef SHELL
    dth *= .0; n.xy *= .55;
  #endif
  // two bends: in through the front, out through a back whose slope is read from how the thickness changes
  float t1 = min(th, 1.5); vec2 bend = -n.xy * .30 + clamp(dth, -1.6, 1.6) * .11; vec2 off = bend * (t1 * .95 + .05) / uView; float lod = .15 + t1 * .55 + milk * 3.5 + length(dth) * .25; vec3 back = vec3(textureLod(tBack, uv + off * .955, lod).r, textureLod(tBack, uv + off, lod).g, textureLod(tBack, uv + off * 1.05, lod).b);
  // near the edge light runs along the inside, so the colour is deepest there
  vec3 od = max(q.rgb, 0.) * 1.10 + sig * (.08 + .16 * min(th, 1.)) * rim; od = 2.7 * (1. - exp(-od / 2.7)); vec3 T = exp(-od);
  vec3 sun = mix(vec3(1.95,1.82,1.68), vec3(.16,.20,.40), uNight), amb = mix(vec3(.50,.47,.51), vec3(.045,.04,.085), uNight); vec3 deepc = pow(max(vF, vec3(.004)), vec3(1.02)), fl = mix(deepc, sqrt(vF), .10 + .35 * milk);
  float grain = vI > 0. ? vI : 1., pxw = uView.x * px.x; float cloud = .72 + .56 * (vn(vO * 2.3 + 11.).x * .65 + vn(vO * 6.1).y * .35); float haze = (1. - exp(-th * (.34 + .10 * vM.x))) * mix(.78, 1., milk) * cloud, dense = 1. - exp(-th * (.30 + vM.y * 9.)); float sc = clamp(mix(haze * .50 + (ball ? .30 : 0.), dense, milk), 0., 1.);
  float nl = dot(N, uL), wrap = clamp((nl + .45) / 1.45, 0., 1.); vec3 li = amb * (.75 + .25 * N.y) + sun * mix(.34 + .30 * wrap, wrap * .92, milk) + lamps(vW, N, .5);
  vec3 col = back * T * (1. - sc) + fl * li * sc;
  // the lamp, gathered by the curved front, lands on the far lower side and lights the jelly from within
  vec3 D = normalize(vec3(-uL.x, -uL.y * .42, -uL.z)); float far = clamp(dot(N0, D) * .5 + .5, 0., 1.), body = 1. - exp(-th * 2.4); vec3 inner = exp(-sig * min(th, 1.4) * .42); float focus = pow(far, 5.) * .85 + pow(far, 16.) * 1.5; col += inner * sun * focus * body * clear * .72 * (.7 + .6 * w1.x + .3);
  float skim = pow(clamp(1. - abs(dot(N0, uL)), 0., 1.), 2.) * rim; col += inner * sun * skim * clear * .30;
  col += fl * (vM.z * mix(.05, 1.7, uNight) + uLit * mix(.30, .9, uNight)) * (.35 + .65 * body);
  // air: a dusting of pin bubbles, and here and there one big enough to see
  if (uFine > .5 && th > .08 && milk < .5) { float a = 0., g = 0.; vec3 S = normalize(vS); for (int j = 0; j < 2; j++) { float sz = j == 0 ? 11. : 4.6, need = j == 0 ? .80 : .84; vec3 o = vO * sz + (j == 0 ? 3. : 17.), s = S * .8; for (int i = 0; i < 4; i++) { float d = float(i) * .8 / sz; if (d > th) break; vec3 c = floor(o); float h = hash(c + float(j) * 7.); if (h > need) { vec3 m = c + .3 + .4 * h3(c + 5.), ee = o - m; ee -= S * dot(ee, S); float r = (j == 0 ? .06 : .045) + .10 * fract(h * 37.), l = length(ee) / r, f = exp(-d * 1.5) * smoothstep(.9, 2.6, r / sz * grain / pxw); a += smoothstep(1.02, .80, l) * smoothstep(.30, .98, l) * f; g += smoothstep(.40, .05, length(ee / r - vec3(-.32, .42, -.20))) * f; } o += s; } } col = mix(col, col * .55, min(a, 1.) * .55); col += (a * .10 * fl + g * .85 * mix(vec3(1.), fl, .35)) * mix(1., .35, uNight) * clear; }
  // skin: wet, so sharp; the soft box on top, its ghost off the inside back wall
  vec3 R = reflect(-V, N); float F = .035 + .965 * pow(edge, 5.); F = min(F, .75) * mix(1., .75, milk); col = col * (1. - F * .8) + photo(R, .02 + milk * .12) * F * .95; vec3 bright = max(photo(R, .015 + milk * .10) - 1.1, 0.); col += bright * .075 * (1. - .55 * milk);
  vec3 Nb = normalize(vec3(-N.x, N.y * .30, -N.z) + V * .75 + w1 * .15); col += inner * max(photo(reflect(-V, Nb), .10) - .9, 0.) * .085 * body * clear;
  col += pow(max(dot(N, normalize(uL + V)), 0.), 900.) * mix(vec3(9.), vec3(1.6,1.9,2.6), uNight) + pow(max(dot(N, normalize(uL + V)), 0.), 46.) * mix(vec3(.16), vec3(.03,.035,.06), uNight);
  // it sits on something: less light creeps in underneath
  col *= mix(.70, 1., smoothstep(-.02, .22, vO.y + (1. - step(vO.y, .0)) * .0 + step(3., th) ));
  return col; }
void main() { if (uReal > .5) { vec3 c = gelatin();
  #ifdef SHELL
    c *= mix(vec3(1.), through(vW + vN * .02), .62 * max(0., 1. - uNight * .5));
  #endif
  gl_FragColor = vec4(c, deep(vW)); return; } vec2 uv = gl_FragCoord.xy / vec2(textureSize(tBack, 0)); vec3 V = normalize(uCam), N = normalize(vN); if (dot(N, V) < 0.) N = -N; vec3 n = normalize((viewMatrix * vec4(N, 0.)).xyz); vec4 q = texture2D(tThick, uv); float th = max(q.a, .015); vec3 od = max(q.rgb, 0.);
  // refraction: a convex blob shows what is behind it shrunk and flipped toward its middle
  float t1 = min(th, 1.3); vec2 off = -n.xy * (t1 * .34 + .035) / uView; float lod = .35 + t1 * .9 + vM.y * 3.; vec3 back = vec3(textureLod(tBack, uv + off * .93, lod).r, textureLod(tBack, uv + off, lod).g, textureLod(tBack, uv + off * 1.08, lod).b);
  vec3 T = exp(-od); vec3 sun = mix(vec3(1.12,1.04,.98), vec3(.12,.15,.30), uNight), amb = mix(vec3(.62,.55,.60), vec3(.06,.05,.11), uNight);
  float nl = dot(N, uL), far = smoothstep(-.35, .95, dot(N, normalize(vec3(-uL.x, -.35, -uL.z)))), body = 1. - exp(-th * 1.6);
  // light spreads inside: the side away from the lamp glows, as gummies do
  float sc = 1. - exp(-th * (.30 + vM.y * 7.)); vec3 li = amb + sun * (.42 * (nl * .5 + .5) + .75 * far * body) + lamps(vW, N, .55) * 1.0; vec3 fl = mix(vF, sqrt(vF), .25);
  vec3 col = back * T * (1. - sc * mix(.30, .95, min(1., vM.y * 1.6))) + fl * li * sc * mix(.80, 1.02, vM.y);
  col += fl * sun * far * body * .16 * (1. - vM.y); col += fl * (vM.z * mix(.12, 1.9, uNight) + uLit * mix(.25, .9, uNight)) * (.35 + .65 * body);
  // bubbles
  if (uFine > .5 && vM.y < .3 && th > .16) { vec3 o = vO * 3.4 + 7., s = normalize(vS) * .62; float b = 0., g = 0.; for (int i = 0; i < 3; i++) { vec3 c = floor(o); float h = hash(c); if (h > .60) { vec3 m = c + .3 + .4 * vec3(hash(c + 3.), hash(c + 5.), hash(c + 9.)); vec3 k = normalize(s); vec3 e = o - m; e -= k * dot(e, k); float r = .05 + .12 * fract(h * 17.), l = length(e) / r; b += smoothstep(1., .82, l) * smoothstep(.45, .95, l); g += smoothstep(.42, .0, length(e / r - vec3(-.30, .45, -.12))); } o += s; } float k = min(1., th * 2.2); col += (b * .22 * (fl * .6 + .4) + g * .75) * k * mix(1., .35, uNight); }
  // gloss: the window reflected on the skin, and once more, faint, off the inside
  vec3 R = reflect(-V, N); float f = pow(1. - max(dot(N, V), 0.), 5.), F = .045 + .80 * f; col = mix(col, col * .82 + studio(R) * .34, clamp(F, 0., 1.)); col += max(studio(R) - 1., 0.) * .16; vec3 Ri = reflect(-V, normalize(vec3(-N.x, N.y * .4, -N.z) + V * .9)); col += fl * max(studio(Ri) - 1., 0.) * .05 * body;
  col += pow(max(dot(N, normalize(uL + V)), 0.), 260.) * mix(vec3(5.5), vec3(1.1,1.3,1.9), uNight);
  #ifdef SHELL
    col *= mix(vec3(1.), through(vW + N * .02), .62 * max(0., 1. - uNight * .5));
  #endif
  gl_FragColor = vec4(col, 1.); }`, {}, {});
const shellM = jellyM.clone(); shellM.uniforms = jellyM.uniforms; shellM.defines = { SHELL: 1 };

// printed floors and the table. kind picks the pattern
const groundM = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'attribute vec4 pat; varying vec3 vW, vN; varying vec4 vP; void main(){ vW = (modelMatrix * vec4(position, 1.)).xyz; vN = normal; vP = pat; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }', fragmentShader: LIB + `varying vec3 vW, vN; varying vec4 vP; uniform vec3 uGA, uGB;
// every floor is poured too: soft pillows of jelly, one per tile, plank or ring, deep in colour where they meet
vec3 cell(vec2 f, float b) { vec2 q = f * 2. - 1., m = abs(q); vec2 g = sign(q) * pow(m, vec2(b)); float e = max(m.x, m.y); return vec3(g, pow(e, b * 1.6)); }
vec3 poured(int k, vec2 p, vec3 a, vec3 d) { vec3 V = normalize(uCam), L = uL; vec2 g = vec2(0.); float e = 0., amp = .5, bub = 1.; vec2 in2 = vec2(0.);
  if (k == 1) { float r = length(p - vec2(3.35, 3.05)); if (r < 2.05) { float f = fract(r * 3.9); vec3 c = cell(vec2(f, .5), 5.); vec2 u = (p - vec2(3.35, 3.05)) / max(r, .01); g = u * c.x; e = c.z; in2 = u * (f - .5); } else { vec2 q = p / .75, f = fract(vec2(q.x + q.y, q.x - q.y)); vec3 c = cell(f, 7.); g = vec2(c.x + c.y, c.x - c.y) * .707; e = c.z; f -= .5; in2 = vec2(f.x + f.y, f.x - f.y) * .7; } }
  else if (k == 2) { vec2 f = fract(p * 2.); vec3 c = cell(f, 7.); g = c.xy; e = c.z; in2 = f - .5; }
  else if (k == 3) { vec2 f = fract(p / .75); vec3 c = cell(f, 8.); g = c.xy; e = c.z; in2 = f - .5; }
  else if (k == 4) { vec2 u = p - vec2(2.25, 2.5); float r = length(u); if (r < 1.95) { u /= max(r, .01); float f = r < 1.38 ? r / 1.38 * .5 + .5 : r < 1.55 ? (r - 1.38) / .17 : (r - 1.55) / .40; float an = r > 1.55 ? fract(atan(p.y - 2.5, p.x - 2.25) * 24. / 6.2832) : .5; vec3 c = cell(vec2(f, an), 7.); g = u * c.x + vec2(-u.y, u.x) * c.y; e = c.z; in2 = u * (f - .5) * step(1.38, r); } else { float s = floor(p.x / .5); vec2 f = vec2(fract(p.x / .5), fract(p.y / 2.2 + hash(vec3(s, 1., 2.)) + .5)); vec3 c = cell(f, 6.); vec2 y = f * 2. - 1.; g = vec2(c.x, sign(y.y) * pow(abs(y.y), 40.)); e = max(pow(abs(y.x), 9.), pow(abs(y.y), 50.)); in2 = vec2(f.x - .5, 0.); } }
  else if (k == 6) { vec2 cc = p - vec2(2.1, 5.25); float dd = length(vec2(cc.x, cc.y - clamp(cc.y, -1.95, 1.95))); vec2 f; if (dd < 1.75) { f = fract(p / .22); amp = .35; } else { vec2 q = p / .6; f = vec2(fract(q.x + mod(floor(q.y), 2.) * .5), fract(q.y)); } vec3 c = cell(f, 7.); g = c.xy; e = c.z; in2 = f - .5; }
  else if (k == 7) { vec2 cc = p - vec2(3.55, 4.55); float r = length(cc); if (r < 1.18) { vec2 u = cc / max(r, .01); float f = r < 1.04 ? r / 1.04 * .5 + .5 : (r - 1.04) / .14; vec3 c = cell(vec2(f, .5), 9.); g = u * c.x; e = c.z; } else { vec2 q = vec2(p.x + p.y, p.x - p.y) / .85, f = fract(q); vec3 c = cell(f, 5.); g = vec2(c.x + c.y, c.x - c.y) * .707; e = c.z; amp = .62; f -= .5; in2 = vec2(f.x + f.y, f.x - f.y) * .7; } }
  else if (k == 5) { // the lawn: a bed of little gumdrops
    float best = 9.; vec2 bu = vec2(0.); float bh = 0.; vec2 q = p * 4.6, ip = floor(q); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 c = ip + vec2(x, y); vec3 h = h3(vec3(c, 3.)); vec2 u = q - c - .5 - (h.xy - .5) * .5; float dd = length(u); if (dd < best) { best = dd; bu = u; bh = h.z; } } float t = clamp(best / .72, 0., 1.); g = bu / max(best, .01) * t * t * t * 1.3; e = pow(t, 5.); in2 = bu * .6; amp = .75; a = mix(a, a * vec3(.72,1.12,.62), bh); }
  else { bub = 0.; }
  vec3 w1 = vn(vec3(vW.xz * 3.1, 4.)) - .5, w2 = vn(vec3(vW.xz * 13., 1.)) - .5; if (k == 0) { w1 *= .12; w2 *= 0.; } vec3 N = normalize(vec3(-(-g.x) * amp, 1., -(-g.y) * amp) + (w1 * .06 + w2 * .035) * vec3(1., 0., 1.)); if (vN.y < .5) N = normalize(vN + w1 * .06);
  vec3 S = mix(vec3(1.62,1.50,1.38), vec3(.10,.13,.28), uNight), A = mix(vec3(.36,.335,.37), vec3(.042,.036,.075), uNight); a = max(a, 0.); vec3 dp = pow(a, vec3(1.35 + 1.5 * e)); float cl = k == 0 ? 1. : .90 + .20 * vn(vec3(p * 2.4, 7.)).x;
  float nl = clamp((dot(N, L) + .35) / 1.35, 0., 1.); vec3 c = dp * cl * (A * (.5 + .5 * min(d.g + .3, 1.)) + S * d * nl * .74 + lamps(vW, N, .3) * 1.05);
  // each pillow gathers light on the side away from the lamp
  float far = clamp(dot(in2, -normalize(L.xz)) * 2.1, 0., 1.); c += pow(a, vec3(1.15)) * S * d * far * far * .34 * (1. - e);
  if (k == 6) { vec2 cc = p - vec2(2.1, 5.25); if (length(vec2(cc.x, cc.y - clamp(cc.y, -1.95, 1.95))) < 1.7) { vec3 v1 = vn(vec3(p * 2.6, uT * .35)), v2 = vn(vec3(p * 5.1 + 9., uT * .5)); c += a * S * max(pow(1. - abs(v1.x + v2.y * .5 - .75) * 1.9, 6.), 0.) * 1.2; } }
  // pin bubbles under the skin
  if (bub > .5 && uFine > .5) { vec2 q = p * 7. - V.xz * .4, i = floor(q); vec3 h = h3(vec3(i, 8.)); if (h.x > .80) { vec2 u = q - i - .3 - h.yz * .4; float r = .05 + .09 * fract(h.x * 41.), l = length(u) / r; c = mix(c, c * .7, smoothstep(1., .85, l) * smoothstep(.4, .95, l) * .6); c += smoothstep(.45, .1, length(u / r + vec2(.25, .30))) * .5 * mix(1., .3, uNight) * d; } }
  vec3 R = reflect(-V, N); float F = .035 + .965 * pow(1. - max(dot(N, V), 0.), 5.); c = c * (1. - F * .6) + photo(R, .05) * min(F, .5) * .9 * (.35 + .65 * d.g); c += max(photo(R, .04) - 1.1, 0.) * .055 * (.3 + .7 * d.g); c += pow(max(dot(N, normalize(L + V)), 0.), 500.) * mix(vec3(4.), vec3(.8,1.,1.4), uNight) * d;
  return c; }
float ln(float v, float w) { float f = fwidth(v); return smoothstep(w + f, w - f, abs(fract(v - .5) - .5)); }
void main() { vec2 p = vP.xy; int k = int(vP.z + .5); vec3 a, d = through(vW), sun = mix(vec3(1.02,.98,.96), vec3(.07,.09,.20), uNight), amb = mix(vec3(.26,.23,.25), vec3(.045,.035,.075), uNight);
  if (k == 0) { a = mix(vec3(.93,.52,.56), vec3(.20,.045,.17), uNight); }
  else if (k == 1) { vec2 q = p / .75; float s = mod(floor(q.x + q.y) + floor(q.x - q.y), 2.); a = mix(vec3(.98,.86,.76), vec3(.96,.66,.62), s); float r = length(p - vec2(3.35, 3.05)); if (r < 2.05) a = mix(vec3(.86,.13,.26), vec3(1.,.80,.72), step(.5, fract(r * 1.95))); }
  else if (k == 2) { a = vec3(.80,.90,.99); a = mix(a, vec3(.40,.64,.93), ln(p.x * 2., .03) + ln(p.y * 2., .03)); a = mix(a, vec3(.20,.44,.86), .8 * max(ln(p.x * .5, .012), ln(p.y * .5, .012))); }
  else if (k == 3) { vec2 q = floor(p / .75); a = mix(vec3(.97,.97,.88), vec3(.42,.80,.52), mod(q.x + q.y, 2.)); a *= 1. - .10 * max(ln(p.x / .75, .02), ln(p.y / .75, .02)); }
  else if (k == 4) { float s = floor(p.x / .5), t = fract(p.y / 2.2 + hash(vec3(s, 1., 2.))); a = mix(vec3(.72,.42,.86), vec3(.80,.52,.92), hash(vec3(s, floor(p.y / 2.2 + hash(vec3(s, 1., 2.))), 4.))); a *= 1. - .22 * max(ln(p.x / .5, .02), smoothstep(.008, .0, abs(t - .5) - .0)); float r = length((p - vec2(2.25, 2.5)) * vec2(1., 1.)); if (r < 1.95) { a = mix(vec3(.98,.72,.20), vec3(.93,.30,.22), step(.5, fract(atan(p.y - 2.5, p.x - 2.25) * 12. / 6.2832))); if (r < 1.55) a = mix(vec3(.99,.93,.84), vec3(.60,.20,.55), step(1.38, r)); } }
  else if (k == 6) { vec2 c = p - vec2(2.1, 5.25); float d = length(vec2(c.x, c.y - clamp(c.y, -1.95, 1.95))); vec2 q = p / .6; float r = floor(q.y); a = mix(vec3(.99,.86,.70), vec3(.98,.74,.60), step(.5, fract((floor(q.x + mod(r, 2.) * .5) + r) * .5))); a *= 1. - .12 * max(ln(q.x + mod(r, 2.) * .5, .02), ln(q.y, .02)); if (d < 1.75) { vec2 t = p / .22; float h = hash(vec3(floor(t), 6.)); a = mix(vec3(.12,.62,.92), vec3(.42,.86,.98), h); a *= 1. - .25 * max(ln(t.x, .05), ln(t.y, .05)); } }
  else if (k == 7) { vec2 q = vec2(p.x + p.y, p.x - p.y) / .85; a = mix(vec3(1.,.90,.78), vec3(.99,.72,.52), mod(floor(q.x) + floor(q.y), 2.)); vec2 c = p - vec2(3.55, 4.55); float r = length(c); if (r < 1.18) { a = vec3(.22,.24,.66); if (r > 1.04) a = vec3(1.,.80,.30); else if (length(c - vec2(-.12, .02)) < .62 && length(c - vec2(.16, -.12)) > .52) a = vec3(1.,.84,.34); else { vec2 g = c * 4.2 + .5, i = floor(g); float h = hash(vec3(i, 5.)); if (h > .72 && length(fract(g) - .5) < .16) a = vec3(1.,.93,.72); } } }
  else { float s = hash(vec3(floor(p * 9.), 1.)); a = mix(vec3(.34,.72,.30), vec3(.42,.80,.34), step(.5, fract((p.x + p.y) * .5))) * (.96 + .06 * s); }
  if (uReal > .5) { gl_FragColor = vec4(k == 0 ? a * (mix(vec3(.36,.335,.37), vec3(.042,.036,.075), uNight) + mix(vec3(1.62,1.50,1.38), vec3(.10,.13,.28), uNight) * d * .66 + lamps(vW, vN, .3)) : poured(k, p, a, d), deep(vW)); return; }
  vec3 c = a * (amb + sun * d * (vN.y > .5 ? 1. : .72) + lamps(vW, vN, .15) * .9); vec3 R = reflect(-normalize(uCam), vN); if (k > 0) c += max(studio(R) - 1., 0.) * .02;
  if (k == 0) { float m = smoothstep(9., 34., length(vW.xz - vec2(0., 1.))); c = mix(c, a * (amb + sun), m * .8); } gl_FragColor = vec4(c, 1.); }` });

export function makeJelly(renderer, small) {
  renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; const opt = { type: THREE.HalfFloatType, depthBuffer: false }, main = new THREE.WebGLRenderTarget(8, 8, { ...opt, depthBuffer: true, samples: 0 }), back = new THREE.WebGLRenderTarget(8, 8, { ...opt, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), thick = new THREE.WebGLRenderTarget(8, 8, opt), S = small ? 1024 : 1536, shade = new THREE.WebGLRenderTarget(S, S, { ...opt, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), b1 = new THREE.WebGLRenderTarget(8, 8, opt), b2 = b1.clone(), h1 = new THREE.WebGLRenderTarget(8, 8, { ...opt, generateMipmaps: false }), h2 = h1.clone();
  const sun = new THREE.OrthographicCamera(-14, 14, 14, -14, 1, 70), tri = new THREE.Mesh(new THREE.BufferGeometry(), null), ts = new THREE.Scene(), tc = new THREE.Camera(); tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.frustumCulled = false; ts.add(tri); const scene = new THREE.Scene(), ground = new THREE.Scene(), black = new THREE.Color(0);
  const AA = `uniform vec2 px; float lm(vec3 c) { c = min(c, vec3(4.)); return dot(c, vec3(.3, .59, .11)) / (1. + dot(c, vec3(.3, .59, .11))); }
    vec3 smoothed(vec2 v) { vec3 M = texture2D(t, v).rgb; float a = lm(texture2D(t, v + vec2(-1., -1.) * px).rgb), b = lm(texture2D(t, v + vec2(1., -1.) * px).rgb), c = lm(texture2D(t, v + vec2(-1., 1.) * px).rgb), d = lm(texture2D(t, v + px).rgb), m = lm(M), lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d))); if (hi - lo < max(.018, hi * .07)) return M;
      vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float k = 1. / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * .03, .004)); g = clamp(g * k, -8., 8.) * px; vec3 A = .5 * (texture2D(t, v + g * -.1667).rgb + texture2D(t, v + g * .1667).rgb), B = A * .5 + .25 * (texture2D(t, v - g * .5).rgb + texture2D(t, v + g * .5).rgb); float l = lm(B); return l < lo || l > hi ? A : B; } `;
  const full = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; ' + f, depthTest: false, depthWrite: false }), T = () => ({ value: null }), copy = full('void main(){ gl_FragColor = min(texture2D(t, v), vec4(30.)); }', { t: T() }), hot = full('uniform vec2 d; uniform float n; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texture2D(t, v + d * (vec2(i & 1, i >> 1) * 2. - 1.)).rgb, vec3(8.)); c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(mix(1.7, .85, n), mix(4., 2.2, n), l), 1.); }', { t: T(), n: U.uNight, d: { value: new THREE.Vector2() } }), blur = full('uniform vec2 d; void main(){ vec3 c = texture2D(t, v).rgb * .16; for (float i = 1.; i < 7.; i++) { float w = .16 * exp(-i * i * .075); c += (texture2D(t, v + d * i * 1.4).rgb + texture2D(t, v - d * i * 1.4).rgb) * w; } gl_FragColor = vec4(c * .72, 1.); }', { t: T(), d: { value: new THREE.Vector2() } });
  const out = full(AA + 'uniform sampler2D g; uniform float n, fade; uniform vec3 bg; void main(){ vec3 c = smoothed(v) + texture2D(g, v).rgb * mix(.16, .55, n); c = mix(c, .72 + (1. - exp(-(c - .72) * 1.9)) * .28, step(.72, c)); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.2))) * 43758.5) - .5) / 255.; gl_FragColor = vec4(c, 1.); }', { t: T(), g: T(), n: U.uNight, px: { value: new THREE.Vector2() } });
  // the lens: how blurred each point is comes from its depth. sharp things never smear into what lies behind them
  const lens = 'float coc(float z, vec3 fo) { return clamp((abs((z - .5) * 60. - fo.x) - fo.y) / fo.z, 0., 1.); } ', near = full(lens + 'uniform vec3 fo; uniform vec2 d; void main(){ vec4 s = vec4(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec4 c = texture2D(t, v + d * (vec2(i & 1, i >> 1) * 2. - 1.) * .5); float k = coc(c.a, fo); s += vec4(min(c.rgb, vec3(12.)), k) * (k + .001); w += k + .001; } gl_FragColor = s / w; }', { t: T(), fo: U.uFocus, d: { value: new THREE.Vector2() } }), disc = full('uniform vec2 d; void main(){ vec4 c = texture2D(t, v); vec3 s = c.rgb * .05; float w = .05; float R = c.a; for (float i = 0.; i < 24.; i++) { float r = sqrt((i + .5) / 24.), a = i * 2.39996; vec4 q = texture2D(t, v + d * r * vec2(cos(a), sin(a))); float k = smoothstep(r - .25, r + .05, q.a) * (.15 + q.a); s += q.rgb * k; w += k; } gl_FragColor = vec4(s / w, R); }', { t: T(), d: { value: new THREE.Vector2() } });
  const film = full(AA + lens + `uniform sampler2D g, h; uniform float n, on; uniform vec3 fo; vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main(){ vec4 m = texture2D(t, v); vec3 c = smoothed(v); if (on > .5) { vec4 b = texture2D(h, v); c = mix(c, b.rgb, smoothstep(.06, .40, max(coc(m.a, fo), b.a * .85 * step(.2, coc(m.a, fo))))); } { vec3 b = (texture2D(t, v + vec2(px.x, 0.)).rgb + texture2D(t, v - vec2(px.x, 0.)).rgb + texture2D(t, v + vec2(0., px.y)).rgb + texture2D(t, v - vec2(0., px.y)).rgb) * .25; vec3 q = m.rgb - b; c += clamp(q, -.25, .25) * .28 * (1. - coc(m.a, fo)); c = max(c, 0.); } c += texture2D(g, v).rgb * mix(.12, .50, n);
      c *= mix(.92, 1.10, n); float pk = max(c.r, max(c.g, c.b)) + 1e-4; vec3 keep = c / pk * aces(vec3(pk)); c = mix(aces(c), mix(keep, vec3(1.), smoothstep(2.2, 11., pk)), .60);
      float l = dot(c, vec3(.21, .72, .07)); c = mix(vec3(l), c, 1.10); c += (smoothstep(0., .5, l) - 1.) * mix(vec3(.004,.006,-.004), vec3(.004,.004,-.008), n); vec2 e = v - .5; c *= 1. - dot(e, e) * .28;
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.2))) * 43758.5) - .5) * .010; gl_FragColor = vec4(c, 1.); }`, { t: T(), g: T(), h: T(), n: U.uNight, on: { value: 1 }, fo: U.uFocus, px: { value: new THREE.Vector2() } });
  const pass = (m, to) => { tri.material = m; renderer.setRenderTarget(to); renderer.render(ts, tc); }; U.tBack.value = back.texture; U.tThick.value = thick.texture; let W = 8, H = 8;
  const hook = o => { o.onBeforeRender = (r, s, c, g, m) => { const u = m.uniforms, q = o.userData; if (!u.uSq) return; u.uH.value = q.h; u.uSq.value = q.sq; u.uBend.value.set(q.bx, q.bz, q.tw); u.uWave.value.copy(q.wave); u.uPh.value = q.ph; u.uTint.value.copy(q.tint); u.uLit.value = q.lit; u.uRigOn.value = q.rig ? 1 : 0; if (q.rig) { u.uBlink.value = q.blink; for (let i = 0; i < 5; i++) u.uRig.value[i].copy(q.rig[i]); } m.uniformsNeedUpdate = true; }; return o; };
  return {
    scene, ground, groundM, main, hook, jellyM, shellM,
    size(w, h) { W = w; H = h; for (const r of [main, back, thick]) r.setSize(w, h); b1.setSize(w >> 2 || 1, h >> 2 || 1); b2.setSize(w >> 2 || 1, h >> 2 || 1); h1.setSize(w >> 1 || 1, h >> 1 || 1); h2.setSize(w >> 1 || 1, h >> 1 || 1); },
    light(turn) { const c = Math.cos(turn), q = Math.sin(turn); U.uTurn.value.set(c, q); U.uL.value.set(.38 * c + .46 * q, .80, .46 * c - .38 * q).normalize(); sun.position.copy(U.uL.value).multiplyScalar(34).add(at(0, 1, 1.4)); sun.up.set(-q, 0, -c); sun.lookAt(0, 1, 1.4); sun.updateMatrixWorld(); sun.updateProjectionMatrix(); U.uShade.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); },
    draw(cam, layers = 3) {
      U.uView.value.set((cam.right - cam.left) / cam.zoom, (cam.top - cam.bottom) / cam.zoom); renderer.setClearColor(black, 0);
      // coloured shadows: the same measurement, seen from the sun
      U.tShade.value = null; sun.layers.set(1); sun.layers.enable(2); scene.overrideMaterial = thickM; renderer.setRenderTarget(shade); renderer.clear(); renderer.render(scene, sun); U.tShade.value = shade.texture;
      scene.overrideMaterial = null; renderer.setRenderTarget(main); renderer.clear(); renderer.render(ground, cam);
      for (let l = 0; l < layers; l++) { cam.layers.set(l); scene.overrideMaterial = thickM; renderer.setRenderTarget(thick); renderer.clear(); renderer.render(scene, cam); copy.uniforms.t.value = main.texture; pass(copy, back); scene.overrideMaterial = l ? jellyM : shellM; renderer.setRenderTarget(main); renderer.render(scene, cam); }
      scene.overrideMaterial = null; cam.layers.enableAll(); hot.uniforms.t.value = main.texture; hot.uniforms.d.value.set(1 / W, 1 / H); pass(hot, b1); blur.uniforms.t.value = b1.texture; blur.uniforms.d.value.set(4 / W, 0); pass(blur, b2); blur.uniforms.t.value = b2.texture; blur.uniforms.d.value.set(0, 4 / H); pass(blur, b1); if (U.uReal.value > .5) { const on = U.uFine.value > .5; film.uniforms.on.value = on ? 1 : 0; if (on) { near.uniforms.t.value = main.texture; near.uniforms.d.value.set(1 / W, 1 / H); pass(near, h1); const r = .011; disc.uniforms.t.value = h1.texture; disc.uniforms.d.value.set(r * H / W, r); pass(disc, h2); film.uniforms.h.value = h2.texture; } film.uniforms.t.value = main.texture; film.uniforms.px.value.set(1 / W, 1 / H); film.uniforms.g.value = b1.texture; pass(film, null); return; }
      out.uniforms.px.value.set(1 / W, 1 / H); out.uniforms.t.value = main.texture; out.uniforms.g.value = b1.texture; pass(out, null);
    }
  };
}
