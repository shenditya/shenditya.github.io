import * as THREE from 'three';
import { STOPS, S0, FINISH, at, beside, clamp, mix, smooth, rng, nearest } from './path.js';
import { U, PIC, SUN, MOON, lit, loadSurfaces, makeSky, makeSea, makeFilm } from './fx.js';
import { makeLand, makeRoad, makePlants, makeTown, makeBoards, placeLamps, LAMPS, img, neonOf } from './scenery.js';
import { makeRider } from './rider.js';
import { makeField, F } from './field.js';
import { makeMirror } from './mirror.js';
import * as sound from './sound.js';

const $ = i => document.getElementById(i), root = document.documentElement, body = document.body, still = matchMedia('(prefers-reduced-motion: reduce)');
const store = { get(k) { try { return localStorage.getItem('shendy-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('shendy-' + k, v); } catch {} } };

// ---- the words live in the page itself; the ride reads them from there
const info = {}; for (const a of document.querySelectorAll('#read [data-stop]')) { const t = q => a.querySelector(q)?.textContent.trim() || ''; info[a.dataset.stop] = { el: a, title: a.dataset.name || t('h3'), label: a.dataset.label || t('h3'), client: t('.client'), say: a.dataset.say || t('.desc'), stack: [...a.querySelectorAll('.stack li')].map(l => l.textContent), sign: (a.dataset.sign || '').split(','), shots: a.querySelectorAll('.shots img').length, mail: a.dataset.mail || '' }; }

// ---- day and night
const wants = () => root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
let night = store.get('sky') ? store.get('sky') === 'night' : wants(), nightNow = night ? 1 : 0;
const G = { mode: 'browse', sel: 0, s: 0, d: 0, v: 0, psi: 0, steer: 0, slide: 0, tuck: 0, pts: 0, coins: 0, slid: 0, t: 0, from: 0, w: 0, idle: 9, shake: 0, near: -1, open: false, dim: 0, reading: false, ready: false, at: 0 };
// the portrait is the rider himself, seen by a second camera: he looks at your pointer, turns when dragged and answers a tap
const face = { host: null, cv: null, on: false, x: 0, y: 0, tx: 0, ty: 0, seen: -9, yaw: 0, spin: 0, down: null, act: '', at: 0, n: 0 }, ACTS = [['wave', 2.6], ['jump', 1.5], ['nod', 1.6]];
function react(k) { if (face.act) return; const i = k ?? face.n++ % ACTS.length; face.act = ACTS[i][0]; face.at = 0; face.T = ACTS[i][1]; }
function faces() {
  for (const v of document.querySelectorAll('.live img')) v.src = `img/shendy-${night ? 'night' : 'day'}.webp`;
  const host = G.reading ? document.querySelector('article .live') : G.open ? sheet.querySelector('.live') : null; if (host === face.host) return; face.host = host; face.cv?.remove(); face.cv = null; face.on = false; document.querySelectorAll('.live p').forEach(p => p.remove()); if (!host || !G.ready) return;
  const c = face.cv = document.createElement('canvas'), p = document.createElement('p'); c.tabIndex = 0; c.setAttribute('role', 'button'); c.setAttribute('aria-label', 'Shendy, live in 3D. Press to make him wave, jump or nod. Left and right arrows turn him.'); p.textContent = 'That’s me, live. Tap me, or drag to turn me round.'; host.append(c, p); Object.assign(face, { act: '', n: 1, yaw: 0, spin: 0, x: 0, y: 0, tx: 0, ty: 0, down: null }); if (!still.matches) setTimeout(() => face.cv === c && react(0), 500);
  c.onpointerdown = e => { face.down = { x: e.clientX, y: e.clientY, yaw: face.yaw, far: 0 }; c.setPointerCapture(e.pointerId); };
  c.onpointermove = e => { const d = face.down; if (!d) return; const m = e.clientX - d.x; d.far = Math.max(d.far, Math.hypot(m, e.clientY - d.y)); if (d.far > 7) face.spin = d.yaw - m / c.clientWidth * 4.6; };
  c.onpointerup = () => { if (face.down && face.down.far <= 7) react(); face.down = null; face.seen = 0; }; c.onpointercancel = () => { face.down = null; };
  c.onkeydown = e => { const k = e.key; if (k === 'Enter' || k === ' ') react(); else if (k === 'ArrowLeft' || k === 'ArrowRight') { face.spin += k === 'ArrowLeft' ? .5 : -.5; face.seen = 0; } else return; e.preventDefault(); e.stopPropagation(); };
}
addEventListener('pointermove', e => { if (!face.cv) return; const r = face.cv.getBoundingClientRect(); face.tx = clamp((e.clientX - r.left - r.width / 2) / Math.max(260, r.width * .8), -1.2, 1.2); face.ty = clamp((e.clientY - r.top - r.height * .4) / 420, -1, 1); face.seen = 0; }, { passive: true });
function sky(n, save) { night = n; root.dataset.sky = n ? 'night' : 'day'; $('sky').setAttribute('aria-pressed', n); $('skyt').textContent = n ? 'Night' : 'Day'; $('moon').setAttribute('d', n ? 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z' : 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 1.8v2M12 20.2v2M1.8 12h2M20.2 12h2M4.8 4.8l1.4 1.4M17.8 17.8l1.4 1.4M4.8 19.2l1.4-1.4M17.8 6.2l1.4-1.4'); faces(); if (save) store.set('sky', n ? 'night' : 'day'); }
sky(night); $('sky').onclick = () => sky(!night, true);
new MutationObserver(() => { if (!store.get('sky')) sky(wants()); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
let muted = store.get('mute') === '1'; const setMute = m => { muted = m; sound.mute(m); $('snd').setAttribute('aria-pressed', !m); $('sndt').textContent = m ? 'Sound off' : 'Sound on'; store.set('mute', m ? '1' : '0'); }; setMute(muted); $('snd').onclick = () => setMute(!muted);

// ---- where to stop
const park = i => STOPS[i].s - (STOPS[i].gantry ? 25 : 19);
let hop = null; // travelling between stops on the start screen
G.s = park(0);

// ---- route map
const map = $('map'), svg = map.querySelector('svg'), pts = []; { let a = 1e9, b = -1e9; const P = []; for (let s = STOPS[0].s; s <= STOPS[8].s; s += 10) { const p = at(s, {}); P.push([s, p.x, p.z]); a = Math.min(a, p.x); b = Math.max(b, p.x); } const z0 = P[0][2], z1 = P.at(-1)[2]; for (const [s, x, z] of P) pts.push([s, (x - a) / (b - a) * 100, (z - z0) / (z1 - z0) * 600]); }
const onMap = s => { const f = clamp((s - pts[0][0]) / 10, 0, pts.length - 1.001), i = f | 0, t = f - i; return [mix(pts[i][1], pts[i + 1][1], t), mix(pts[i][2], pts[i + 1][2], t)]; };
const line = (a, b) => { const o = [onMap(a)]; for (const p of pts) if (p[0] > a && p[0] < b) o.push([p[1], p[2]]); o.push(onMap(b)); return o.map(p => p.map(v => v.toFixed(1)).join()).join(' '); };
for (const c of ['edge', 'all']) svg.querySelector('.' + c).setAttribute('points', line(STOPS[0].s, STOPS[8].s));
const picks = STOPS.map((t, i) => { const b = document.createElement('button'), [x, y] = onMap(t.s); b.type = 'button'; b.role = 'radio'; b.innerHTML = '<span></span><i></i>'; b.firstChild.textContent = info[t.id].label; b.setAttribute('aria-label', info[t.id].label); b.style.cssText = `left:${x}%;top:${y / 6}%`; b.onclick = () => pick(i); map.append(b); return b; });

function pick(i, quick) {
  i = clamp(i, 0, STOPS.length - 1); const t = STOPS[i], I = info[t.id], was = G.sel; G.sel = i;
  picks.forEach((b, k) => { b.setAttribute('aria-checked', k === i); b.tabIndex = k === i ? 0 : -1; });
  $('name').textContent = I.title; $('say').textContent = I.say; $('sub').textContent = I.client || (t.id === 'skills' ? I.sign.join(', ') : I.el.dataset.sub || '');
  $('prev').disabled = !i; $('next').disabled = i === STOPS.length - 1; $('lookt').textContent = I.el.dataset.act || 'Look closer';
  const a = clamp(STOPS[Math.max(0, i - 1)].s, 0, 9e9); svg.querySelector('.lit').setAttribute('points', line(i ? a : t.s, t.s + .1));
  try { history.replaceState(null, '', i ? '#' + t.id : '#'); } catch {}
  const to = park(i); if (quick || still.matches || !G.ready) { G.s = to; hop = null; if (was !== i) { body.classList.add('cut'); setTimeout(() => body.classList.remove('cut'), 60); } } else hop = { a: G.s, b: to, t: 0, T: clamp(.9 + Math.abs(to - G.s) / 620, 1, 3.4) };
}

// ---- sheet: one stop, up close
const sheet = $('sheet');
function openSheet(id) {
  const I = info[id], k = STOPS.findIndex(t => t.id === id), box = $('inside'); box.replaceChildren(...[...I.el.children].map(n => n.cloneNode(true))); box.querySelectorAll('img').forEach(i => i.loading = 'eager');
  $('sprev').hidden = !k || G.mode === 'ride'; $('snext').hidden = k === 8 || G.mode === 'ride'; $('shut').textContent = G.mode === 'ride' ? 'Back to the ride' : 'Close'; sheet.dataset.id = id; box.scrollTop = 0;
  if (!G.open) { G.open = true; sheet.hidden = false; void sheet.offsetWidth; body.classList.add('sheeted'); $('shut').focus({ preventScroll: true }); }
  if (G.mode === 'browse' && k !== G.sel) pick(k); faces();
}
function shut() { if (!G.open) return; G.open = false; body.classList.remove('sheeted'); setTimeout(() => { if (!G.open) sheet.hidden = true; }, 350); (G.mode === 'browse' ? $('look') : $('c')).focus({ preventScroll: true }); face.on = false; face.host = face.cv = null; }
$('shut').onclick = shut; $('sprev').onclick = () => openSheet(STOPS[G.sel - 1].id); $('snext').onclick = () => openSheet(STOPS[G.sel + 1].id); $('scrim').onclick = shut;

function mode(m) { G.mode = m; body.dataset.mode = m; for (const [id, on] of [['road', m === 'browse'], ['end', m === 'end']]) $(id).inert = !on; }
function ride(top) {
  if (!G.ready) return; sound.start(); shut(); if (top) G.s = park(0); hop = null;
  Object.assign(G, { v: 2, d: 0, psi: 0, pts: 0, coins: 0, slid: 0, t: 0, from: G.s, idle: 9, near: -1 }); coins.forEach(c => c.got = c.s < G.s); mode('ride'); $('c').focus({ preventScroll: true });
  $('tip').classList.remove('off'); setTimeout(() => $('tip').classList.add('off'), 6500);
}
function finish() {
  mode('end'); const whole = G.from < STOPS[0].s, best = +store.get('best') || 0, nw = whole && (!best || G.t < best); if (nw) store.set('best', G.t.toFixed(1));
  $('e_t').textContent = time(G.t); $('e_tt').textContent = nw && best ? 'your best yet' : whole && best ? 'best ' + time(best) : 'on the road'; $('e_c').textContent = G.coins; $('e_ct').textContent = `of ${coins.filter(c => c.s >= G.from).length} coins`; $('e_s').textContent = Math.round(G.slid) + ' m'; $('again').focus({ preventScroll: true });
}
function home(i) { mode('browse'); G.v = 0; G.d = 0; G.psi = 0; pick(i ?? G.sel, false); }
const time = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');

// ---- reading view: the whole site as an ordinary page
function read(on) { G.reading = on; body.classList.toggle('reading', on); $('read').inert = !on; if (on) shut(); faces(); if (on) { if (G.mode !== 'browse') home(); $('read').scrollTop = 0; $('readback').focus({ preventScroll: true }); } }
$('toread').onclick = () => read(true); $('readback').onclick = () => read(false);

$('ride').onclick = () => ride(); $('look').onclick = () => openSheet(STOPS[G.sel].id); $('prev').onclick = () => pick(G.sel - 1); $('next').onclick = () => pick(G.sel + 1);
$('again').onclick = () => ride(true); $('back').onclick = () => home(0); $('leave').onclick = () => home(Math.max(0, STOPS.findLastIndex(t => t.s < G.s + 30))); $('nlook').onclick = () => openSheet(STOPS[G.near].id);

// ---- controls
const key = {}, KEYS = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ArrowUp: 'u', w: 'u', ArrowDown: 'n', s: 'n', ' ': 'x' };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'Escape') { if (G.reading) read(false); else if (G.open) shut(); else if (G.mode !== 'browse') home(Math.max(0, STOPS.findLastIndex(t => t.s < G.s + 30))); return; }
  if (G.reading) return; if (k === 'm') return setMute(!muted); if (k === 'n') return sky(!night, true);
  const c = KEYS[k];
  if (G.open) { if (G.mode === 'browse' && (c === 'l' || c === 'r')) { const i = G.sel + (c === 'r' ? 1 : -1); if (STOPS[i]) openSheet(STOPS[i].id); } return; }
  const btn = e.target.closest?.('button,a');
  if (G.mode === 'browse') { if (c && c !== 'x') { e.preventDefault(); pick(G.sel + (c === 'r' || c === 'n' ? 1 : -1)); if (btn?.parentNode === map) picks[G.sel].focus({ preventScroll: true }); } else if (c === 'x' && !btn) { e.preventDefault(); ride(); } }
  else if (G.mode === 'ride') { if (c) { e.preventDefault(); key[c] = true; } if (k === 'Enter' && G.near >= 0 && !btn) openSheet(STOPS[G.near].id); if (k === 'r') ride(true); }
});
addEventListener('keyup', e => { const c = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (c) key[c] = false; }); addEventListener('blur', () => { for (const k in key) key[k] = false; });
const touch = new Map(), cv = $('c'); let sw = null;
cv.addEventListener('pointerdown', e => { if (G.mode === 'ride') { touch.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1); try { cv.setPointerCapture(e.pointerId); } catch {} } else sw = [e.clientX, e.clientY]; });
const lift = e => { touch.delete(e.pointerId); if (sw && G.mode === 'browse' && e.type === 'pointerup') { const x = e.clientX - sw[0]; if (Math.abs(x) > 46 && Math.abs(x) > Math.abs(e.clientY - sw[1])) pick(G.sel + (x < 0 ? 1 : -1)); } sw = null; }; for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, lift);
const sb = $('slide'); let press = false; sb.addEventListener('pointerdown', e => { press = true; e.preventDefault(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) sb.addEventListener(t, () => press = false); sb.addEventListener('contextmenu', e => e.preventDefault());

// ---- what the page address asks for
function route() { const h = location.hash.slice(1); if (h === 'read') return read(true); const i = STOPS.findIndex(t => t.id === h); if (i >= 0) { if (G.reading) read(false); if (i !== G.sel) pick(i); } }
pick(Math.max(0, STOPS.findIndex(t => t.id === location.hash.slice(1))), true); if (location.hash === '#read') read(true); addEventListener('hashchange', route); mode('browse');

// ---- the world
let coins = [];
const small = matchMedia('(pointer: coarse)').matches || innerWidth < 700, wait = () => new Promise(r => setTimeout(r));
async function world() {
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .25, 14000), film = makeFilm(renderer, small);
  await document.fonts.load('900 40px Overpass').catch(() => {}); await wait();
  const skins = loadSurfaces(img); placeLamps(); const land = makeLand(!small); scene.add(land); await wait(); const way = makeRoad(); scene.add(way, makeSky()); await wait(); const sea = makeSea(); scene.add(sea); await wait(); const plants = makePlants(!small); scene.add(plants); await wait(); const field = makeField(!small); scene.add(field.group, makeTown());
  const boards = await makeBoards(info, renderer); await Promise.race([skins, new Promise(r => setTimeout(r, 9000))]); scene.add(boards.root); scene.traverse(o => { if (!o.isInstancedMesh) o.updateMatrixWorld(); });
  const sun = new THREE.DirectionalLight(0xffffff, 1), fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1), street = new THREE.PointLight(0xffb066, 0, 26, 1.6), torch = new THREE.SpotLight(0xfff0d8, 0, 40, .85, 1, 1.1);
  sun.castShadow = true; sun.shadow.mapSize.set(small ? 1536 : 2048, small ? 1536 : 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 24, bottom: -24, near: 10, far: 420 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; scene.add(sun, sun.target, fill, street, torch, torch.target);
  const rider = makeRider(!small); scene.add(rider.root); rider.root.rotation.order = 'YXZ';
  // coins, in lines that swing across the road
  const r = rng(4); for (let i = 0; i < STOPS.length - 1; i++) { const a = STOPS[i].s + 34, b = STOPS[i + 1].s - 70; for (let q = 0; q < 2; q++) { const s0 = a + (b - a) * (q ? .58 : .06), sw2 = (r() - .5) * 5, ph = r() * 2; for (let n = 0; n < 6; n++) coins.push({ s: s0 + n * 6, d: clamp(sw2 + Math.sin(n * .55 + ph) * 1.5, -3.2, 3.2), got: false }); } }
  const cg = new THREE.LatheGeometry([[.0001, -.030], [.266, -.030], [.276, -.030], [.292, -.027], [.30, -.019], [.30, .019], [.292, .027], [.276, .030], [.266, .030], [.0001, .030]].map(p => new THREE.Vector2(...p)), 34); cg.rotateX(Math.PI / 2);
  // struck gold: tex/coin.webp holds relief and roughness on top, colour below, one side beside the other; the milled edge is drawn here
  const cm = new THREE.InstancedMesh(cg, lit(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3, metalness: .92 }), 'coin', {
    vars: 'varying vec3 cP; flat varying mat3 cM;', vert: 'cP = position; cM = normalMatrix * mat3(instanceMatrix);', fhead: 'uniform sampler2D uCoin;',
    frag: `float cS = cP.z < 0. ? -1. : 1., cE = smoothstep(.965, .985, length(cP.xy) / .30), cA = atan(cP.y, cP.x) * 60., cW = 1. - smoothstep(.8, 2.6, length(vec2(dFdx(cP.x), dFdy(cP.x))) * 200.); vec2 cQ = vec2(cP.x * cS, cP.y) * 1.617 + .5; cQ.x = (cQ.x + (cS < 0. ? 1. : 0.)) * .5; cQ.y *= .5;
      vec3 cN = texture2D(uCoin, cQ + vec2(0., .5)).rgb, cC = texture2D(uCoin, cQ).rgb; diffuseColor.rgb = mix(cC * cC, vec3(.86,.55,.17) * (1. - .45 * cW * (.5 - .5 * cos(cA))), cE);`,
    rough: 'roughnessFactor = mix(cN.b, .34, cE);', bend: 'normal = normalize(normal + cM * mix(vec3((cN.x * 2. - 1.) * cS, cN.y * 2. - 1., 0.) * 1.25, vec3(-cP.y, cP.x, 0.) * 2.6 * sin(cA) * cW, cE) / max(length(cM[0]), 1e-4));',
    glow: 'totalEmissiveRadiance += diffuseColor.rgb * mix(.17, .34, uNight);', emit: 'mix(.0, .22, uNight)' }), coins.length); cm.frustumCulled = false; cm.castShadow = true; scene.add(cm); for (const c of coins) c.p = beside(c.s, c.d, .85);
  // sprite animation: dust off the wheels in a slide, 16 frames in a strip
  const NP = 110, pp = new Float32Array(NP * 3), pa = new Float32Array(NP * 3), puff = Array.from({ length: NP }, () => ({ a: 9, T: 1, z0: .3, z1: 1, o: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })); let pi = 0; const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('a', new THREE.BufferAttribute(pa, 3));
  const emit = o => Object.assign(puff[pi++ % NP], { a: 0, vx: 0, vy: 0, vz: 0, o: 1 }, o), SHEET = 'uniform sampler2D sheet; vec4 cel(float f, vec2 p) { p = clamp(p, .012, .988); return texture2D(sheet, vec2((f + p.x) / 16., 1. - p.y)); }';
  const smoke = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { ...U, h: { value: 800 }, sheet: { value: PIC.sprites } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: 'attribute vec3 a; uniform float h; varying vec2 o; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = a.y > 0. ? a.x * h / -p.z : 0.; o = a.yz; }', fragmentShader: 'uniform float uNight;' + SHEET + 'varying vec2 o; void main(){ float f = clamp(o.y * 16. - .5, 0., 15.), i = floor(f); vec4 c = mix(cel(i, gl_PointCoord), cel(min(i + 1., 15.), gl_PointCoord), f - i); vec3 k = mix(vec3(.98,.74,.55), vec3(.15,.18,.24), uNight); float l = c.a * o.x; gl_FragColor = vec4(c.rgb * k * l, l); }' }));
  smoke.frustumCulled = false; smoke.renderOrder = 9; scene.add(smoke);
  // gulls
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.35, 0, 0, .3, -1.3, .1, .1, 0, 0, -.35, 1.3, .1, .1, 0, 0, .3], 3)); bg.computeVertexNormals(); const birds = new THREE.InstancedMesh(bg, lit(new THREE.MeshBasicMaterial({ color: 0x2a2024, side: THREE.DoubleSide }), 'bird', { vert: 'transformed.y += abs(position.x) * sin(uTime * 7. + instanceMatrix[3].y * 9.) * .45;' }), 14); birds.frustumCulled = false; scene.add(birds);

  const wet = makeMirror(), water = makeMirror(), up = new THREE.Vector3(), at0 = new THREE.Vector3(), flat = new THREE.Vector3(0, 1, 0), origin = new THREE.Vector3(); U.uRoadR.value = wet.rt.texture; U.uSeaR.value = water.rt.texture; U.uRoadM.value = wet.matrix; U.uSeaM.value = water.matrix;
  film.sun = sun; const row = [...LAMPS].map(l => ({ l, s: nearest(l.px, l.pz).s })).sort((a, b) => a.s - b.s), neons = STOPS.map(t => new THREE.Color(neonOf(t.id)));
  let tier = 3; // 3 everything, 2 no second mirror and fewer steps, 1 no mirrors, 0 no light in the air
  let scale = 1, W = 0, H = 0; const maxR = Math.min(devicePixelRatio || 1, small ? 2 : 1.75);
  const fit = () => { W = innerWidth; H = innerHeight; const p = maxR * scale; renderer.setPixelRatio(p); renderer.setSize(W, H, false); film.size(Math.round(W * p), Math.round(H * p)); const mk = small ? .34 : .5; for (const m of [wet, water]) m.size(Math.round(W * p * mk), Math.round(H * p * mk)); smoke.material.uniforms.h.value = H * p; cam.aspect = W / H; }; fit(); addEventListener('resize', fit);
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), e1 = new THREE.Vector3(), l1 = new THREE.Vector3(), M = new THREE.Matrix4(), c1 = new THREE.Color(), c2 = new THREE.Color(), R = new THREE.Vector3(); let T = 0, roll = 0;
  const set = (o, p, u = 0) => o.set(p.x, p.y + u, p.z);

  const lens = { x: 0, y: 0, tx: 0, ty: 0, far: 60, wide: 200, k: .6 }; addEventListener('pointermove', e => { lens.tx = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); lens.ty = clamp(e.clientY / innerHeight * 2 - 1, -1, 1); }, { passive: true });
  const tall0 = () => cam.aspect < 1;
  // ---- the live portrait
  const pcam = new THREE.PerspectiveCamera(27, 4 / 3, .1, 1500), near2 = new THREE.Vector3(); let pf = null, pw = 0;
  function pose2(dt) { // what he does while you look at him; returns how much he faces you, and how much he waves
    const S = rider.S, e = Math.min(1, dt * 7); face.seen += dt; if (face.seen > (small ? 1.6 : 4) && !face.down) { const k = still.matches ? 0 : 1; face.tx = Math.sin(T * .55) * .35 * k; face.ty = Math.sin(T * .8 + 1) * .12 * k; if (face.seen > 3) face.spin *= 1 - Math.min(1, dt * 1.6); if (face.seen > 13 && k) { react(); face.seen = 4; } }
    face.x += (face.tx - face.x) * e; face.y += (face.ty - face.y) * e; face.yaw += (face.spin - face.yaw) * Math.min(1, dt * 10); let hi = 1, wv = 0;
    if (face.act) { const u = (face.at += dt) / face.T; if (u >= 1) face.act = ''; else if (face.act === 'wave') wv = u < .84 ? 1 : 0; else if (face.act === 'nod') S.nod = Math.sin(u * Math.PI); else { const f = clamp((u - .24) / .50, 0, 1); S.air = 4 * f * (1 - f) * .40; S.turn = (f * f * (3 - 2 * f)) * Math.PI * 2; S.crouch += ((f <= 0 || f >= 1 ? 1 : .25) - S.crouch) * Math.min(1, dt * 14); hi = f > 0 && f < .9 ? 0 : 1; } }
    aimCam(); near2.setFromMatrixColumn(pcam.matrixWorld, 0); S.eye = eye2.copy(pcam.position).addScaledVector(near2, face.x * 1.25); eye2.y -= face.y * .75; return [hi, wv];
  }
  const eye2 = new THREE.Vector3(), mid = new THREE.Vector3();
  function aimCam() { const r = rider.root, a = .83 + face.yaw, z = face.z = mix(face.z || 0, face.act === 'jump' ? 1 : 0, .12), D = 2.25 + z * 1.25; r.updateMatrixWorld(); mid.set(-.04, 1.36 - z * .10 + (rider.S.air || 0) * .7, .02).applyMatrix4(r.matrixWorld); pcam.position.set(Math.cos(a) * D - .04, 1.44, Math.sin(a) * D).applyMatrix4(r.matrixWorld); pcam.up.set(0, 1, 0); pcam.lookAt(mid); pcam.updateMatrixWorld(); }
  function shoot(c = face.cv, max = 960) {
    const p = renderer.getPixelRatio(), k = Math.min(max, renderer.domElement.width, renderer.domElement.height * 4 / 3, Math.max(320, c.clientWidth * maxR)), w = Math.round(k / 40) * 40, h = w * .75; if (!pf) { pf = makeFilm(renderer, true); pf.sun = sun; pf.volume = 0; } if (w !== pw) { pw = w; pf.size(w, h); } if (c.width !== w) { c.width = w; c.height = h; }
    // a soft light beside the camera, and the road's mirrors off: they belong to the other view
    const t = torch.position.clone(), g = torch.target.position.clone(), i = torch.intensity, a = U.uRoadK.value, b = U.uSeaK.value; near2.setFromMatrixColumn(pcam.matrixWorld, 0); torch.position.copy(pcam.position).addScaledVector(near2, -.9); torch.position.y += .7; torch.target.position.copy(mid); torch.intensity = mix(11, 9, U.uNight.value); torch.target.updateMatrixWorld(); U.uRoadK.value = U.uSeaK.value = 0;
    F.uS.value = G.s; renderer.shadowMap.needsUpdate = true; renderer.setViewport(0, 0, w / p, h / p); { const d = pcam.position.distanceTo(mid); pf.lens.set(d * .45, d + .9, 9, 1); pf.wide = 1.25; } pf.render(scene, pcam); renderer.setViewport(0, 0, W, H); c.getContext('2d').drawImage(renderer.domElement, 0, renderer.domElement.height - h, w, h, 0, 0, w, h); c.classList.add('on');
    torch.position.copy(t); torch.target.position.copy(g); torch.intensity = i; torch.target.updateMatrixWorld(); U.uRoadK.value = a; U.uSeaK.value = b;
  }
  function step(dt) {
    T += dt; U.uTime.value = T;
    if (hop) { hop.t += dt; const u = clamp(hop.t / hop.T, 0, 1), k = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, s = mix(hop.a, hop.b, k); G.v = Math.abs(s - G.s) / dt; G.s = s; G.at = T; if (u >= 1) { hop = null; G.v = 0; } }
    const P = at(G.s), run = G.mode === 'ride' && !G.open;
    if (run) {
      let st = (key.r ? 1 : 0) - (key.l ? 1 : 0); for (const v of touch.values()) st = clamp(st + v, -1, 1);
      G.idle = st ? 0 : G.idle + dt; const auto = smooth(.5, 1.6, G.idle), sl = key.x || press ? 1 : 0, tk = key.u && !sl ? 1 : 0; G.t += dt;
      G.steer += (st - G.steer) * Math.min(1, dt * 7); G.slide += (sl - G.slide) * Math.min(1, dt * (sl ? 7 : 5)); G.tuck += (tk - G.tuck) * Math.min(1, dt * 5);
      const nx = STOPS.findIndex(t => G.s > t.s - 58 && G.s < t.s + 3), want = key.n ? 5 : (tk ? 25 : nx >= 0 ? 12.5 : 20) * (1 - .62 * G.slide);
      G.v += clamp(want - G.v, -13, 4.4) * dt * (G.slide > .3 ? 1.5 : .9); const wide = P.k * G.v * G.v * .17 * (1 - .75 * G.slide) * (1 - auto);
      G.psi += (G.steer * (.26 + .20 * G.slide) + auto * clamp(-G.d * .09, -.2, .2) - G.psi) * Math.min(1, dt * 6); G.d += (Math.sin(G.psi) * G.v - wide) * dt;
      if (Math.abs(G.d) > 4.1) { G.d = 4.1 * Math.sign(G.d); G.v *= 1 - dt * 1.4; G.psi *= .6; G.shake = Math.min(1, G.shake + dt * 8); }
      const ds = G.v * Math.cos(G.psi) / (1 - P.k * G.d) * dt; G.s += ds; if (G.slide > .4 && G.v > 6) { G.slid += ds; G.pts += ds * (4 + Math.abs(P.k) * 900) ; }
      for (let i = 0; i < coins.length; i++) { const c = coins[i]; if (!c.got && Math.abs(c.s - G.s) < 1.3 && Math.abs(c.d - G.d) < 1.05) { c.got = true; G.coins++; G.pts += 50; sound.coin(G.coins); } }
      if (nx !== G.near) { G.near = nx; if (nx >= 0) { const I = info[STOPS[nx].id]; $('ntitle').textContent = I.title; $('nsub').textContent = I.client || I.say; } $('near').classList.toggle('off', nx < 0); $('nlook').tabIndex = nx < 0 ? -1 : 0; }
      if (G.s > FINISH - 4) finish();
      $('kmh').textContent = Math.round(G.v * 3.6); $('pts').textContent = Math.round(G.pts).toLocaleString('en'); $('clock').textContent = time(G.t);
    } else if (G.mode === 'end') { G.v *= Math.exp(-dt * 1.5); G.s = Math.min(FINISH + 22, G.s + G.v * dt); G.d *= 1 - dt; G.psi *= 1 - dt * 3; G.slide += ((G.v > 4 ? 1 : 0) - G.slide) * dt * 4; G.tuck *= 1 - dt * 4; }
    else { G.d += ((tall0() ? [1.7, -1.5][G.sel] ?? .5 : STOPS[G.sel].gantry ? -1.6 : .9) - G.d) * Math.min(1, dt * 3); G.slide *= 1 - Math.min(1, dt * 6); G.tuck *= 1 - Math.min(1, dt * 6); G.steer *= 1 - Math.min(1, dt * 6); G.psi *= 1 - Math.min(1, dt * 6); }
    sound.drive(run || G.mode === 'end' ? G.v : 0, G.slide); G.shake *= Math.exp(-dt * 6);
    // rider
    const p = at(G.s), b = beside(G.s, G.d, .03 + .02 * (1 - Math.abs(G.d) / 4.5)), S = rider.S, vv = Math.min(G.v, 26); rider.root.position.set(b.x, b.y, b.z); rider.root.rotation.set(Math.atan(p.g), -p.h - G.psi, 0);
    const ln = clamp(p.k * vv * vv * .075 + G.steer * .26 * Math.min(1, vv / 8), -.55, .55); S.lean += (ln * (1 + .3 * G.slide) - S.lean) * Math.min(1, dt * 6); S.slide = G.slide; S.tuck = G.tuck; S.crouch += (smooth(1, 13, vv) - S.crouch) * Math.min(1, dt * 4);
    const dir = Math.sign(S.lean || 1); S.yaw += (-dir * G.slide * 1.12 - S.yaw) * Math.min(1, dt * 8); const greet = G.mode !== 'ride' && !hop ? 1 : 0, ph = (T - G.at) % 11; let hi = greet * (ph < 7 ? 1 : 0), wv = greet * (ph > .5 && ph < 3.6 ? 1 : 0); S.eye = cam.position; S.air = S.turn = S.nod = 0;
    if (face.on) [hi, wv] = pose2(dt); S.hi += (hi - S.hi) * Math.min(1, dt * 5); S.wave += (wv - S.wave) * Math.min(1, dt * 6); const kick = run && G.v < 8.2 && G.slide < .1 && !key.n && !still.matches ? 1 : 0; if (S.push > .02 || kick) S.stride = ((S.stride || 0) + dt * 1.25) % 1; if (!kick && S.stride > .08 && S.stride < .92 && (S.push || 0) > .3) S.push = Math.min(1, S.push); else S.push = (S.push || 0) + (kick - (S.push || 0)) * Math.min(1, dt * 7);
    rider.root.updateMatrixWorld(); rider.pose(T, vv);
    const wheel = z => ({ x: b.x + Math.cos(p.h) * z * Math.sin(S.yaw) * .8, y: b.y, z: b.z + Math.sin(p.h) * z * Math.sin(S.yaw) * .8 });
    if (G.slide > .35 && G.v > 5) { G.dust = (G.dust || 0) + dt; while (G.dust > .06) { G.dust -= .06; const q = wheel(Math.random() < .5 ? .4 : -.4); emit({ T: .9 + Math.random() * .5, z0: .22, z1: 1.0, o: .22, x: q.x, y: q.y + .16, z: q.z, vx: Math.sin(p.h) * G.v * .3 + (Math.random() - .5), vy: .5, vz: -Math.cos(p.h) * G.v * .3 + (Math.random() - .5) }); } }
    puff.forEach((q, i) => { q.a += dt; const u = q.a / q.T, live = u < 1; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vx *= 1 - dt * 2; q.vz *= 1 - dt * 2; pp.set([q.x, q.y, q.z], i * 3); pa.set([mix(q.z0, q.z1, Math.min(1, u)), live ? q.o : 0, Math.min(1, u)], i * 3); }); pg.attributes.position.needsUpdate = pg.attributes.a.needsUpdate = true;
    { let n = 0; if (G.mode !== 'browse') coins.forEach((c, i) => { if (c.got || c.s < G.s - 8 || c.s > G.s + 170) return; M.makeRotationY(T * 2.4 + i).setPosition(c.p.x, c.p.y + Math.sin(T * 2 + i) * .06, c.p.z); cm.setMatrixAt(n++, M); }); cm.count = n; cm.visible = n > 0; } cm.instanceMatrix.needsUpdate = true;
    // camera
    G.w += ((G.mode === 'ride' ? 1 : 0) - G.w) * (still.matches ? 1 : Math.min(1, dt * 2.2)); const w = G.w, tall = clamp(1.25 - cam.aspect, 0, .8);
    const spin = Math.sin(T * .16) * .5, i = G.mode === 'end' ? 8 : G.sel, B = boards.at[STOPS[i].id], fast = smooth(10, 80, hop ? G.v : 0), gan = STOPS[i].gantry;
    // standing at a stop
    const near = 1 - smooth(0, 60, Math.abs(G.s - park(0))); set(e1, beside(G.s - mix(5.0, 4.2, near) - tall * mix(6, 3.6, near), mix(-1.7, -.9, near) + spin * mix(.4, .2, near) + tall * .5, mix(2.05, 1.75, near) + tall * mix(1, .5, near) + spin * .1)); set(l1, beside(G.s + 16, -4.5, 1.2)); if (fast < 1) { R.set(B.x, B.y - (gan ? 1.6 : 1.9) - tall * 3.6, B.z); l1.lerp(R, (gan ? .3 : mix(.62, .84, tall / .8)) * (1 - fast) * smooth(95, 45, Math.abs(STOPS[i].s - G.s))); }
    if (G.mode === 'end') { set(e1, beside(G.s - 6.5 - tall * 3, -2.4, 1.5)); set(l1, beside(G.s + 30, -9, 3.0)); }
    // riding
    const sh = G.shake * .05; set(eye, beside(G.s - 4.5 - tall * .8, G.d * .86, 1.62 + tall * .35)); eye.x += Math.sin(T * 71) * sh; eye.y += Math.sin(T * 83) * sh; set(look, beside(G.s + 9, G.d * .55 + P.k * 30, .95 - G.tuck * .1));
    // the start screen shifts with your pointer, near things more than far ones
    lens.x += (lens.tx - lens.x) * Math.min(1, dt * 3); lens.y += (lens.ty - lens.y) * Math.min(1, dt * 3); { const k = (1 - w) * (1 - fast) * (still.matches ? 0 : 1); R.set(Math.cos(p.h), 0, Math.sin(p.h)); e1.addScaledVector(R, lens.x * .55 * k); e1.y -= lens.y * .28 * k; if (k > .01) $('road').style.translate = $('map').style.translate = `${(-lens.x * 9).toFixed(1)}px ${(-lens.y * 6).toFixed(1)}px`; }
    eye.lerpVectors(e1, eye, w); look.lerpVectors(l1, look, w); cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(look); roll += (S.lean * .16 * w - roll) * Math.min(1, dt * 5); cam.rotateZ(-roll);
    const fv = mix(48 + tall * 16 + fast * 14, 60 + vv * .55 + tall * 8, w); if (Math.abs(cam.fov - fv) > .01) cam.fov += (fv - cam.fov) * Math.min(1, dt * 5 + (T < .2 ? 1 : 0)); const up = tall * .125 * (1 - w) * (G.mode === 'end' ? 0 : 1); if (up > .001) cam.setViewOffset(W, H, 0, H * up, W, H); else if (cam.view) cam.clearViewOffset(); cam.updateProjectionMatrix(); film.out.sp.value = clamp((hop ? G.v - 20 : vv - 13) / 14, 0, 1.6);
    // boards spring up as you come near, then their phones pop out one after the other
    for (const t of STOPS) { const o = boards.at[t.id]; if (!o?.g) continue; const far = t.s - G.s, go = far < 78 && far > -40 && !(hop && Math.abs(hop.b - G.s) > 140) ? 1 : 0; if (still.matches) { o.k = go; o.v = 0; } else for (let i = 0; i < 2; i++) { o.v += ((go - o.k) * 120 - o.v * 10.5) * dt / 2; o.k += o.v * dt / 2; }
      o.t = go ? (o.t ?? 0) + dt : 0; const q = o.k; o.g.scale.set(.90 + .10 * q, .84 + .16 * q, 1); o.cards.forEach((c, i) => { const a = still.matches ? go : clamp((o.t - .22 - (c.userData.pop) * .16) / .5, 0, 3), z = still.matches ? go : a <= 0 ? 0 : 1 - Math.exp(-5.2 * a) * Math.cos(a * 8.4); c.scale.setScalar(Math.max(.001, z)); c.rotation.z = (1 - Math.min(1, a)) * (c.userData.pop ? .35 : -.35); }); }
    // focus: from him to the board and soft beyond; the whole road behind an open panel; on arrival the focus travels out
    { const rd = cam.position.distanceTo(rider.root.position), bd = B ? Math.hypot(B.x - cam.position.x, B.z - cam.position.z) : 40, open = G.open ? 1 : 0, e = Math.min(1, dt * (open ? 4 : 2.2)), age = T - (G.at || -9), far = open ? rd * .55 : hop ? 46 : w > .5 ? 52 : age < .5 ? rd + 2 : Math.max(26, bd * 1.18), wide = open ? 9 : w > .5 ? 190 : 95, k = open ? 1 : w > .5 ? .50 : .72; lens.far += (far - lens.far) * e; lens.wide += (wide - lens.wide) * e; lens.k += (k - lens.k) * e; film.lens.set(rd * .52, lens.far, lens.wide, lens.k); film.dof = tier >= (small ? 2 : 1) ? 1 : 0; }
    // light
    nightNow += clamp((night ? 1 : 0) - nightNow, -dt * .75, dt * .75); const n = smooth(0, 1, nightNow); U.uNight.value = n; U.uSun.value.copy(SUN).lerp(MOON, n).normalize();
    sun.color.copy(c1.setRGB(1, .55, .24)).lerp(c2.setRGB(.50, .66, 1), n); sun.intensity = mix(7.2, 1.0, n); fill.color.copy(c1.setRGB(.62, .60, .78)).lerp(c2.setRGB(.10, .16, .32), n); fill.groundColor.copy(c1.setRGB(.42, .27, .19)).lerp(c2.setRGB(.04, .05, .08), n); fill.intensity = mix(1.55, 1.0, n);
    const f = mix(14, 16, w); set(R, beside(G.s + f, 0)); R.x = Math.round(R.x); R.z = Math.round(R.z); sun.target.position.copy(R); e1.copy(U.uSun.value); e1.y = mix(.34, .42, n); sun.position.copy(R).addScaledVector(e1.normalize(), 200); sun.target.updateMatrixWorld();
    let L = LAMPS[0], q = 1e9; for (const l of LAMPS) { const z = (l.x - b.x) ** 2 + (l.z - b.z) ** 2; if (z < q) { q = z; L = l; } } street.position.set(L.x, L.y - .3, L.z); street.intensity = n * 46 * smooth(900, 300, q); set(torch.position, beside(G.s + .4, G.d, 1.25)); set(torch.target.position, beside(G.s + 14, G.d, -.2)); rider.under.intensity = n * 1.5; torch.intensity = n * 12; if (w < .98) { torch.position.lerp(R.copy(cam.position).setY(cam.position.y + .5), 1 - w); torch.target.position.lerp(R.set(b.x, b.y + 1.3, b.z), 1 - w); torch.intensity = mix(mix(9.5, 7.5, n), n * 12, w) * (hop ? .4 : 1); } torch.target.updateMatrixWorld();
    for (let k = 0; k < 14; k++) { const a = T * .11 + k * .5, z = beside(G.s + 120 + (k % 5) * 14, -52 + Math.sin(a) * 34 - k * 3, 20 + (k % 4) * 3 + Math.sin(a * 2) * 3); M.makeRotationY(-a * 1.2 + k).setPosition(z.x, z.y, z.z); birds.setMatrixAt(k, M); } birds.instanceMatrix.needsUpdate = true;
    const [mx, my] = onMap(G.s + (G.mode === 'browse' ? STOPS[G.sel].s - park(G.sel) : 0)); $('me').style.cssText = `left:${mx}%;top:${my / 6}%`; if (G.mode !== 'browse') svg.querySelector('.lit').setAttribute('points', line(Math.min(G.from, G.s), G.s + .1));
  }
  renderer.shadowMap.autoUpdate = false;
  const draw = () => {
    renderer.info.reset(); cam.updateMatrixWorld(); F.uS.value = G.s; renderer.shadowMap.needsUpdate = true;
    // the road ahead is close to flat, so mirror it in the plane it lies on just past the rider
    const p = at(clamp(G.s + 5, S0, FINISH + 28)), nearSea = smooth(1780, 2060, G.s), k = U.uNight.value; up.set(-p.g * Math.sin(p.h), 1, p.g * Math.cos(p.h)).normalize(); at0.set(p.x, p.y + .03, p.z);
    const hidden = [way, sea, field.group, smoke]; if (small) hidden.push(land);
    U.uRoadK.value = tier >= 2 && !G.open && wet.draw(renderer, scene, cam, at0, up, hidden) ? 1 : 0;
    U.uSeaK.value = nearSea > 0 && !G.open && tier >= (small ? 3 : 2) && water.draw(renderer, scene, cam, origin, flat, [sea, field.group, smoke]) ? nearSea : 0;
    const j = Math.max(0, row.findIndex(o => o.s > G.s - 14)); film.air.uniforms.lamp.value.forEach((v, i) => { const o = row[j + i]; o ? v.set(o.l.x, o.l.y - .15, o.l.z) : v.set(0, -999, 0); });
    const b = STOPS.findIndex(t => t.s > G.s - 6), B = boards.at[STOPS[b]?.id]; B ? film.air.uniforms.neon.value.set(B.x, B.y, B.z) : film.air.uniforms.neon.value.set(0, -999, 0); if (B) film.air.uniforms.tint.value.copy(neons[b]);
    film.volume = tier > 0 && !G.open ? 1 : 0; U.uFine.value = tier > 1 ? 1 : 0; film.air.uniforms.steps.value = small || tier < 3 ? 13 : 24; film.render(scene, cam);
  };
  let last = 0, sum = 0, cnt = 0, hold = 0;
  function frame(t) {
    if (window.__stop) return; requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000 || .016), real = t - last; last = t; if (document.hidden) return;
    if (face.cv) { const r = face.cv.getBoundingClientRect(); face.on = r.bottom > 0 && r.top < H; } if (G.reading && !face.on) return;
    step(dt); if (face.on) shoot(); if (G.reading || (G.open && sheet.getBoundingClientRect().left < 1 && sheet.offsetWidth >= W)) return; draw();
    if (real < 200) { sum += real; if (++cnt === 50) { const ms = sum / cnt; sum = cnt = 0; if (hold-- <= 0) { if (ms > 23 && scale > .8) { scale *= .84; hold = 1; fit(); } else if (ms > 23 && tier > 0) { tier--; hold = 1; if (tier < 2) field.thin(.5); } else if (ms > 23 && scale > .5) { scale *= .84; hold = 1; fit(); } else if (ms < 12 && scale < 1) { scale = Math.min(1, scale * 1.12); hold = 8; fit(); } } } }
  }
  G.ready = true; faces(); step(.016); draw(); body.classList.add('ready'); $('ridet').textContent = 'Ride'; $('ride').disabled = false; requestAnimationFrame(frame);
  window.__w = { boards: boards.at, face, react, shoot, pcam, rider, scene, film, G, get tier() { return tier; }, set tier(v) { tier = v; }, step, draw, cam, renderer, key, pick, ride, home, openSheet, sky, set night(v) { nightNow = v; }, stop() { window.__stop = 1; } };
}
world().catch(e => { console.error(e); body.classList.add('flat'); $('ridet').textContent = 'No 3D here'; $('ride').disabled = true; });
