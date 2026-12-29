// Every sound is made here on the spot; there are no audio files.
let ac, out, on = true, noise; const mem = {};
function wake() { if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); const c = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = .55; out.connect(c); c.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return ac; }
export const sound = { get on() { return on; }, set(v) { on = v; if (v) wake(); }, wake };
const env = (v, t, a, d) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(out); return g; };
const tone = (type, f0, f1, v, d, t, bend = d) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + bend); o.connect(env(v, t, .004, d)); o.start(t); o.stop(t + d + .1); return o; };
const hiss = (type, f, q, v, d, t, a = .002) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(env(v, t, a, d)); s.start(t, Math.random() * .5); s.stop(t + a + d + .1); };
function string(f, dur = 2.2) { const k = Math.round(f); if (mem[k]) return mem[k]; const n = ac.sampleRate, b = ac.createBuffer(1, n * dur, n), d = b.getChannelData(0), p = Math.round(n / f), r = new Float32Array(p); let l = 0; for (let i = 0; i < p; i++) { l = l * .45 + (Math.random() * 2 - 1) * .55; r[i] = l; } for (let i = 0; i < d.length; i++) { const a = i % p, x = r[a]; r[a] = (x + r[(a + 1) % p]) * .4982; d[i] = x; } return mem[k] = b; }
const pluck = (f, t, v) => { const s = ac.createBufferSource(), g = ac.createGain(), w = ac.createWaveShaper(), lp = ac.createBiquadFilter(), c = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 3.2) * .8; } w.curve = c; lp.type = 'lowpass'; lp.frequency.value = 3400; s.buffer = string(f); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + 2.1); s.connect(w); w.connect(lp); lp.connect(g); g.connect(out); s.start(t); };
const CH = [[82.4, 123.5, 164.8, 196, 246.9, 329.6], [98, 123.5, 146.8, 196, 246.9, 392], [130.8, 164.8, 196, 261.6, 329.6, 392], [73.4 * 2, 220, 293.7, 370, 440, 587.3]]; let ch = 0, note = 0; const PENTA = [262, 294, 330, 392, 440, 523, 587, 659];
export const play = (id, at = 0, o = {}) => { if (!on || !wake()) return; const t = Math.max(ac.currentTime, at || 0) + .002;
  switch (id) {
    case 'kick': tone('sine', 150, 44, 1.1, .34, t, .11); hiss('lowpass', 900, .6, .35, .02, t); break;
    case 'snare': tone('triangle', 230, 150, .5, .13, t, .08); hiss('highpass', 1500, .7, .62, .17, t); break;
    case 'hat': hiss('highpass', 7600, .8, .34, .055, t); break; case 'crash': hiss('highpass', 4200, .5, .5, 1.5, t); hiss('bandpass', 7800, 1.4, .3, .9, t); break;
    case 'tom1': tone('sine', 250, 150, .8, .30, t, .14); break; case 'tom2': tone('sine', 195, 115, .85, .34, t, .15); break; case 'tom3': tone('sine', 135, 72, .95, .44, t, .18); break;
    case 'guitar': { const c = CH[ch++ % CH.length]; c.forEach((f, i) => pluck(f, t + i * .022, .16)); break; }
    case 'letter': tone('sine', PENTA[o.n % 8], PENTA[o.n % 8] * 1.005, .42, .55, t); tone('triangle', PENTA[o.n % 8] * 2, PENTA[o.n % 8] * 2, .10, .25, t); break;
    case 'type': for (let i = 0; i < 4; i++) hiss('bandpass', 2400 + Math.random() * 900, 3, .4, .02, t + i * .075 + Math.random() * .02); break;
    case 'splash': hiss('lowpass', 1500, .4, .6, .55, t, .01); hiss('bandpass', 3200, .8, .28, .35, t + .05, .03); tone('sine', 170, 55, .5, .22, t); break; case 'burst': hiss('bandpass', 1900, .9, .5, .05, t); tone('sine', 700, 260, .3, .08, t); break; case 'bump': tone('sine', o.f || 180, (o.f || 180) * .7, .16, .09, t); break;
    case 'sizzle': hiss('highpass', 5200, .5, .16, .9, t, .08); break; case 'pop': tone('sine', 420, 900, .4, .09, t, .05); break; case 'click': tone('sine', 900, 500, .25, .05, t); break; case 'land': tone('sine', 120, 62, .16, .10, t); break;
    default: { const f = (o.f || 200) * (.94 + Math.random() * .12); tone('sine', f, f * 1.75, .34, .10, t, .07); tone('sine', f * 1.55, f * .85, .22, .22, t + .06, .18); } // a wobble
  } };
export const now = () => ac ? ac.currentTime : 0;
