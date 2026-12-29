// Clear jelly. For each layer: measure how much coloured jelly lies along every ray, copy what is already drawn, then draw the
// surface bending that picture, soaking it in colour, and adding the glow, gloss and bubbles.
import * as THREE from 'three';
export const NL = 7, U = { uT: { value: 0 }, uNight: { value: 0 }, uView: { value: new THREE.Vector2(20, 20) }, uL: { value: new THREE.Vector3(.38, .80, .46).normalize() }, uCam: { value: new THREE.Vector3(1, 1, 1) }, uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, 1)) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, tShade: { value: null }, uShade: { value: new THREE.Matrix4() }, tBack: { value: null }, tThick: { value: null }, uFine: { value: 1 }, uTurn: { value: new THREE.Vector2(1, 0) } };
const OBJ = { uH: { value: 1 }, uSq: { value: 0 }, uBend: { value: new THREE.Vector3() }, uWave: { value: new THREE.Vector4() }, uPh: { value: 0 }, uTint: { value: new THREE.Vector4() }, uSoft: { value: 1 }, uLit: { value: 0 } };
export const at = (x, y, z) => new THREE.Vector3(x, y, z);

const VERT = `attribute vec3 flav, prm; uniform vec3 uCam; uniform float uH, uSq, uPh, uSoft; uniform vec3 uBend; uniform vec4 uWave, uTint; varying vec3 vN, vW, vO, vF, vM, vS; varying float vZ;
void main() { vec3 p = position, n = normal; float h = clamp(p.y / uH, 0., 1.2), s = 1. + uSq, r = 1. / sqrt(max(s, .3));
  float d = distance(p, uWave.xyz), e = exp(-d * 2.4) * uWave.w; vec3 dir = (p - uWave.xyz) / max(d, .001); p += n * sin(d * 8. - uPh) * e; n = normalize(n - (dir - n * dot(dir, n)) * 8. * cos(d * 8. - uPh) * e);
  p.y *= s; p.xz *= r; n = normalize(vec3(n.x * s, n.y * r, n.z * s)); float a = uBend.z * h, c = cos(a), q = sin(a); p.xz = mat2(c, q, -q, c) * p.xz; n.xz = mat2(c, q, -q, c) * n.xz;
  vec2 b = uBend.xy * h * h * uH; p.xz += b; p.y -= dot(b, b) * .35 / max(uH, .2); n = normalize(n - vec3(0., dot(n.xz, uBend.xy) * 2. * h, 0.));
  mat4 mm = modelMatrix;
  #ifdef USE_INSTANCING
    mm = modelMatrix * instanceMatrix;
  #endif
  vO = position; vS = -normalize(transpose(mat3(mm)) * uCam); vF = mix(flav, uTint.rgb, uTint.a * step(flav.g, .002) * step(.2, flav.r)); vM = prm;
  #ifdef USE_INSTANCING_COLOR
    vF = instanceColor;
  #endif
  vec4 w = mm * vec4(p, 1.); w.y = max(w.y, -1.03); vW = w.xyz; vN = normalize(mat3(mm) * n); vec4 v = viewMatrix * w; vZ = v.z - (viewMatrix * mm * vec4(0., uH * .5, 0., 1.)).z; gl_Position = projectionMatrix * v; }`;
const LIB = `uniform float uT, uNight, uFine; uniform vec2 uView, uTurn; uniform vec3 uL, uCam; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform sampler2D tShade; uniform mat4 uShade;
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
// light that reaches a surface through the jelly above it: tinted, dark at the rim, gathered in the middle
vec3 through(vec3 w) { vec4 c = uShade * vec4(w, 1.); vec2 u = c.xy * .5 + .5; if (min(u.x, u.y) < .002 || max(u.x, u.y) > .998) return vec3(1.); vec4 a = textureLod(tShade, u, 1.2) * .5 + textureLod(tShade, u, 2.6) * .5, b = textureLod(tShade, u, 4.2);
  vec3 t = exp(-max(a.rgb, 0.) * 1.15); float g = clamp((a.a - b.a) * 1.5, -.45, .8), s = 1. - exp(-max(a.a, 0.) * 3.2); return t * (1. - .34 * s) * (1. + g * s * 1.25); }
vec3 lamps(vec3 w, vec3 n, float wrap) { vec3 s = vec3(0.); for (int i = 0; i < ${NL}; i++) { vec3 d = uLP[i].xyz - w; float r2 = dot(d, d); s += uLC[i] * (max(dot(n, d) / sqrt(r2 + .01), 0.) * (1. - wrap) + wrap) / (1. + r2 / uLP[i].w); } return s; }
float pane(vec2 p, vec2 c, vec2 h, float s) { vec2 d = abs(p - c) - h; return smoothstep(s, -s, max(d.x, d.y)); }
// the room the jelly reflects: a tall window with bars, a strip light, a soft ceiling
vec3 studio(vec3 r) { r.xz = vec2(r.x * uTurn.x - r.z * uTurn.y, r.x * uTurn.y + r.z * uTurn.x); vec3 c = mix(mix(vec3(.55,.42,.46), vec3(1.0,.93,.95), smoothstep(-.4, .9, r.y)), mix(vec3(.05,.03,.09), vec3(.16,.12,.26), smoothstep(-.4, .9, r.y)), uNight); vec3 f = normalize(vec3(.05, .50, .86)), x = normalize(cross(vec3(0., 1., 0.), f)), y = cross(f, x); float z = dot(r, f); if (z > .05) { vec2 p = vec2(dot(r, x), dot(r, y)) / z; float w = pane(p, vec2(-.10, .16), vec2(.40, .52), .02); w *= smoothstep(.012, .03, abs(p.x + .10)) * smoothstep(.012, .03, abs(p.y - .20)); c += w * mix(vec3(4.6,4.4,4.1), vec3(.9,1.15,1.9), uNight); c += pane(p, vec2(1.25, .1), vec2(.09, .9), .04) * mix(vec3(2.4), vec3(.6,.35,.9), uNight); } return c; }
`;
const mk = (frag, o = {}, uni = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...OBJ, ...uni }, vertexShader: VERT, fragmentShader: LIB + 'varying vec3 vN, vW, vO, vF, vM, vS; varying float vZ;' + frag, ...o });
const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide };
const thickM = mk('void main() { float s = (gl_FrontFacing ? 1. : -1.) * vZ; gl_FragColor = vec4(-log(clamp(vF, .015, .995)) * vM.x, 1.) * s; }', ADD);

const jellyM = mk(`uniform sampler2D tBack, tThick; uniform float uLit;
void main() { vec2 uv = gl_FragCoord.xy / vec2(textureSize(tBack, 0)); vec3 V = normalize(uCam), N = normalize(vN); if (dot(N, V) < 0.) N = -N; vec3 n = normalize((viewMatrix * vec4(N, 0.)).xyz); vec4 q = texture2D(tThick, uv); float th = max(q.a, .015); vec3 od = max(q.rgb, 0.);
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
float ln(float v, float w) { float f = fwidth(v); return smoothstep(w + f, w - f, abs(fract(v - .5) - .5)); }
void main() { vec2 p = vP.xy; int k = int(vP.z + .5); vec3 a, d = through(vW), sun = mix(vec3(1.02,.98,.96), vec3(.07,.09,.20), uNight), amb = mix(vec3(.26,.23,.25), vec3(.045,.035,.075), uNight);
  if (k == 0) { a = mix(vec3(.93,.52,.56), vec3(.20,.045,.17), uNight); }
  else if (k == 1) { vec2 q = p / .75; float s = mod(floor(q.x + q.y) + floor(q.x - q.y), 2.); a = mix(vec3(.98,.86,.76), vec3(.96,.66,.62), s); float r = length(p - vec2(3.35, 3.05)); if (r < 2.05) a = mix(vec3(.86,.13,.26), vec3(1.,.80,.72), step(.5, fract(r * 1.95))); }
  else if (k == 2) { a = vec3(.80,.90,.99); a = mix(a, vec3(.40,.64,.93), ln(p.x * 2., .03) + ln(p.y * 2., .03)); a = mix(a, vec3(.20,.44,.86), .8 * max(ln(p.x * .5, .012), ln(p.y * .5, .012))); }
  else if (k == 3) { vec2 q = floor(p / .75); a = mix(vec3(.97,.97,.88), vec3(.42,.80,.52), mod(q.x + q.y, 2.)); a *= 1. - .10 * max(ln(p.x / .75, .02), ln(p.y / .75, .02)); }
  else if (k == 4) { float s = floor(p.x / .5), t = fract(p.y / 2.2 + hash(vec3(s, 1., 2.))); a = mix(vec3(.72,.42,.86), vec3(.80,.52,.92), hash(vec3(s, floor(p.y / 2.2 + hash(vec3(s, 1., 2.))), 4.))); a *= 1. - .22 * max(ln(p.x / .5, .02), smoothstep(.008, .0, abs(t - .5) - .0)); float r = length((p - vec2(2.25, 2.5)) * vec2(1., 1.)); if (r < 1.95) { a = mix(vec3(.98,.72,.20), vec3(.93,.30,.22), step(.5, fract(atan(p.y - 2.5, p.x - 2.25) * 12. / 6.2832))); if (r < 1.55) a = mix(vec3(.99,.93,.84), vec3(.60,.20,.55), step(1.38, r)); } }
  else if (k == 6) { vec2 c = p - vec2(2.1, 5.25); float d = length(vec2(c.x, c.y - clamp(c.y, -1.95, 1.95))); vec2 q = p / .6; float r = floor(q.y); a = mix(vec3(.99,.86,.70), vec3(.98,.74,.60), step(.5, fract((floor(q.x + mod(r, 2.) * .5) + r) * .5))); a *= 1. - .12 * max(ln(q.x + mod(r, 2.) * .5, .02), ln(q.y, .02)); if (d < 1.75) { vec2 t = p / .22; float h = hash(vec3(floor(t), 6.)); a = mix(vec3(.12,.62,.92), vec3(.42,.86,.98), h); a *= 1. - .25 * max(ln(t.x, .05), ln(t.y, .05)); } }
  else { float s = hash(vec3(floor(p * 9.), 1.)); a = mix(vec3(.34,.72,.30), vec3(.42,.80,.34), step(.5, fract((p.x + p.y) * .5))) * (.96 + .06 * s); }
  vec3 c = a * (amb + sun * d * (vN.y > .5 ? 1. : .72) + lamps(vW, vN, .15) * .9); vec3 R = reflect(-normalize(uCam), vN); if (k > 0) c += max(studio(R) - 1., 0.) * .02;
  if (k == 0) { float m = smoothstep(9., 34., length(vW.xz - vec2(0., 1.))); c = mix(c, a * (amb + sun), m * .8); } gl_FragColor = vec4(c, 1.); }` });

export function makeJelly(renderer, small) {
  renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; const opt = { type: THREE.HalfFloatType, depthBuffer: false }, main = new THREE.WebGLRenderTarget(8, 8, { ...opt, depthBuffer: true, samples: small ? 2 : 4 }), back = new THREE.WebGLRenderTarget(8, 8, { ...opt, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), thick = new THREE.WebGLRenderTarget(8, 8, opt), S = small ? 1024 : 1536, shade = new THREE.WebGLRenderTarget(S, S, { ...opt, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), b1 = new THREE.WebGLRenderTarget(8, 8, opt), b2 = b1.clone();
  const sun = new THREE.OrthographicCamera(-14, 14, 14, -14, 1, 70), tri = new THREE.Mesh(new THREE.BufferGeometry(), null), ts = new THREE.Scene(), tc = new THREE.Camera(); tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.frustumCulled = false; ts.add(tri); const scene = new THREE.Scene(), ground = new THREE.Scene(), black = new THREE.Color(0);
  const full = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; ' + f, depthTest: false, depthWrite: false }), T = () => ({ value: null }), copy = full('void main(){ gl_FragColor = min(texture2D(t, v), vec4(30.)); }', { t: T() }), hot = full('uniform vec2 d; uniform float n; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texture2D(t, v + d * (vec2(i & 1, i >> 1) * 2. - 1.)).rgb, vec3(8.)); c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(mix(1.7, .85, n), mix(4., 2.2, n), l), 1.); }', { t: T(), n: U.uNight, d: { value: new THREE.Vector2() } }), blur = full('uniform vec2 d; void main(){ vec3 c = texture2D(t, v).rgb * .16; for (float i = 1.; i < 7.; i++) { float w = .16 * exp(-i * i * .075); c += (texture2D(t, v + d * i * 1.4).rgb + texture2D(t, v - d * i * 1.4).rgb) * w; } gl_FragColor = vec4(c * .72, 1.); }', { t: T(), d: { value: new THREE.Vector2() } });
  const out = full('uniform sampler2D g; uniform float n, fade; uniform vec3 bg; void main(){ vec3 c = texture2D(t, v).rgb + texture2D(g, v).rgb * mix(.16, .55, n); c = mix(c, .72 + (1. - exp(-(c - .72) * 1.9)) * .28, step(.72, c)); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.2))) * 43758.5) - .5) / 255.; gl_FragColor = vec4(c, 1.); }', { t: T(), g: T(), n: U.uNight });
  const pass = (m, to) => { tri.material = m; renderer.setRenderTarget(to); renderer.render(ts, tc); }; U.tBack.value = back.texture; U.tThick.value = thick.texture; let W = 8, H = 8;
  const hook = o => { o.onBeforeRender = (r, s, c, g, m) => { const u = m.uniforms, q = o.userData; if (!u.uSq) return; u.uH.value = q.h; u.uSq.value = q.sq; u.uBend.value.set(q.bx, q.bz, q.tw); u.uWave.value.copy(q.wave); u.uPh.value = q.ph; u.uTint.value.copy(q.tint); u.uLit.value = q.lit; m.uniformsNeedUpdate = true; }; return o; };
  return {
    scene, ground, groundM, main, hook, jellyM, shellM,
    size(w, h) { W = w; H = h; for (const r of [main, back, thick]) r.setSize(w, h); b1.setSize(w >> 2 || 1, h >> 2 || 1); b2.setSize(w >> 2 || 1, h >> 2 || 1); },
    light(turn) { const c = Math.cos(turn), q = Math.sin(turn); U.uTurn.value.set(c, q); U.uL.value.set(.38 * c + .46 * q, .80, .46 * c - .38 * q).normalize(); sun.position.copy(U.uL.value).multiplyScalar(34).add(at(0, 1, 1.4)); sun.up.set(-q, 0, -c); sun.lookAt(0, 1, 1.4); sun.updateMatrixWorld(); sun.updateProjectionMatrix(); U.uShade.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); },
    draw(cam, layers = 3) {
      U.uView.value.set((cam.right - cam.left) / cam.zoom, (cam.top - cam.bottom) / cam.zoom); renderer.setClearColor(black, 0);
      // coloured shadows: the same measurement, seen from the sun
      U.tShade.value = null; sun.layers.set(1); sun.layers.enable(2); scene.overrideMaterial = thickM; renderer.setRenderTarget(shade); renderer.clear(); renderer.render(scene, sun); U.tShade.value = shade.texture;
      scene.overrideMaterial = null; renderer.setRenderTarget(main); renderer.clear(); renderer.render(ground, cam);
      for (let l = 0; l < layers; l++) { cam.layers.set(l); scene.overrideMaterial = thickM; renderer.setRenderTarget(thick); renderer.clear(); renderer.render(scene, cam); copy.uniforms.t.value = main.texture; pass(copy, back); scene.overrideMaterial = l ? jellyM : shellM; renderer.setRenderTarget(main); renderer.render(scene, cam); }
      scene.overrideMaterial = null; cam.layers.enableAll(); hot.uniforms.t.value = main.texture; hot.uniforms.d.value.set(1 / W, 1 / H); pass(hot, b1); blur.uniforms.t.value = b1.texture; blur.uniforms.d.value.set(4 / W, 0); pass(blur, b2); blur.uniforms.t.value = b2.texture; blur.uniforms.d.value.set(0, 4 / H); pass(blur, b1); out.uniforms.t.value = main.texture; out.uniforms.g.value = b1.texture; pass(out, null);
    }
  };
}
