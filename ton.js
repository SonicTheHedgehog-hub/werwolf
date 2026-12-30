// Geräusche und Musik. Alles wird live erzeugt, eigene Musikdateien können sie ersetzen.
let c, master, mus, fx, amb, mode = null, timers = [], file = { day: null, night: null }, duck = false, on = false;
export const vol = { music: .6, fx: .8 };
const g = (v, to) => { const x = c.createGain(); x.gain.value = v; x.connect(to); return x; };
const noise = s => { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
function tone(f, t, d, type, v, to = fx) { if (!on) return; const o = c.createOscillator(), a = c.createGain(), n = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f[0], n); f.slice(1).forEach((x, i) => o.frequency.linearRampToValueAtTime(x, n + d * (i + 1) / (f.length - 1))); a.gain.setValueAtTime(0, n); a.gain.linearRampToValueAtTime(v, n + Math.min(.4, d * .2)); a.gain.linearRampToValueAtTime(0.0001, n + d); o.connect(a).connect(to); o.start(n); o.stop(n + d + .05); }
function burst(t, d, freq, v, q = 1, to = fx) { if (!on) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(), n = c.currentTime + t; s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; a.gain.setValueAtTime(v, n); a.gain.exponentialRampToValueAtTime(.0001, n + d); s.connect(f).connect(a).connect(to); s.start(n, Math.random() * 2); s.stop(n + d); }
let buf;
export function start() {
  if (on) return true;
  try { c = c || new (window.AudioContext || window.webkitAudioContext)(); c.resume(); } catch { return false; }
  on = true; if (!master) { master = g(.9, c.destination); mus = g(vol.music, master); fx = g(vol.fx, master); amb = g(0, fx); buf = noise(4);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), l = c.createOscillator(), lg = c.createGain(); s.buffer = buf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 360; l.frequency.value = .1; lg.gain.value = 170; l.connect(lg).connect(f.frequency); s.connect(f).connect(amb); s.start(); l.start(); }
  const m = mode; mode = null; if (m) set(m); return true;
}
export function stop() { on = false; mode = null; timers.forEach(clearTimeout); timers = []; for (const k in file) file[k]?.el.pause(); if (c) c.suspend(); }
export const isOn = () => on;
const loop = (fn, a, b) => { const go = () => { if (!on) return; fn(); timers.push(setTimeout(go, (a + Math.random() * (b - a)) * 1000)); }; timers.push(setTimeout(go, a * 400)); };
export function howl() { tone([250, 520, 545, 500, 310], 0, 3.4, 'triangle', .22); tone([215, 430, 455, 280], 1.7, 3.2, 'sine', .13); }
const owl = () => { [0, .5, .72].forEach((t, i) => tone([400, 385], t, i ? .5 : .28, 'sine', .12)); };
const bird = () => { const f = 1900 + Math.random() * 1400; for (let i = 0; i < 3 + Math.random() * 4; i++) tone([f, f * 1.25, f], i * .14, .1, 'sine', .05); };
export const bell = () => [0, 1.5, 3].forEach(t => { tone([262, 261], t, 3, 'sine', .22); tone([660, 658], t, 1.8, 'sine', .08); tone([1048, 1046], t, 1, 'sine', .04); });
export const toll = () => { tone([98, 97], 0, 4.5, 'sine', .4); tone([246, 245], 0, 2.5, 'sine', .12); };
export const rooster = () => tone([520, 760, 700, 980, 620], 0, 1.3, 'sawtooth', .05);
export const growl = () => { tone([70, 95, 62, 85, 58], 0, 1.8, 'sawtooth', .3); burst(0, 1.6, 160, .5, 2); };
export const hit = (v = .5) => { burst(0, .13, 210, v, .8); tone([130, 75], 0, .14, 'triangle', v * .6); };
export const applaus = (d = 2.6) => { for (let t = 0; t < d; t += .035) burst(t + Math.random() * .04, .07, 900 + Math.random() * 1500, .16 * Math.min(1, t * 3 + .3) * Math.min(1, (d - t) * 1.2 + .1), .9); };
export const gong = () => { tone([146, 144], 0, 3.5, 'triangle', .3); tone([221, 219], 0, 2.5, 'sine', .12); };
export const paper = () => burst(0, .3, 3200, .16, .6);
const N = [[110, 164.8, 220, 261.6], [98, 146.8, 196, 246.9], [87.3, 130.8, 174.6, 220], [82.4, 123.5, 164.8, 207.7]], D = [[196, 246.9, 293.7, 392], [174.6, 220, 261.6, 349.2], [220, 261.6, 329.6, 440], [146.8, 220, 293.7, 370]];
let bar = 0;
function music(night) {
  const ch = (night ? N : D)[bar++ % 4], L = night ? 8 : 6;
  if (night) { ch.slice(0, 3).forEach(f => { tone([f, f * 1.004], 0, L + 2, 'triangle', .07, mus); tone([f / 2, f / 2], 0, L + 2, 'sine', .1, mus); }); if (bar % 2) [0, 2.4, 3.1].forEach((t, i) => tone([ch[(i + bar) % 4] * 2], t + 1, 2.6, 'sine', .055, mus)); }
  else { tone([ch[0] / 2], 0, L, 'triangle', .12, mus); for (let i = 0; i < 8; i++) if (Math.random() < .75) tone([ch[Math.floor(Math.random() * 4)] * (Math.random() < .3 ? 2 : 1)], i * L / 8, 1.3, 'triangle', .075, mus); }
  timers.push(setTimeout(() => on && music(night), L * 1000));
}
export function set(m) {
  if (m === mode) return; mode = m; if (!on) return; timers.forEach(clearTimeout); timers = [];
  const n = c.currentTime, night = m === 'night'; amb.gain.cancelScheduledValues(n); amb.gain.setTargetAtTime(night ? .5 : .1, n, 1.5);
  if (night) { loop(owl, 14, 32); loop(howl, 35, 80); } else loop(bird, 4, 12);
  for (const k of ['day', 'night']) { const f = file[k]; if (!f) continue; const act = k === m; if (act) f.el.play().catch(() => {}); f.g.gain.cancelScheduledValues(n); f.g.gain.setTargetAtTime(act ? 1 : 0, n, 1.4); if (!act) timers.push(setTimeout(() => mode !== k && f.el.pause(), 6000)); }
  if (!file[m]) music(night);
}
export function level() { if (!c || !master) return; mus.gain.setTargetAtTime(vol.music * (duck ? .22 : 1), c.currentTime, .5); fx.gain.setTargetAtTime(vol.fx, c.currentTime, .2); amb && 0; }
export function setDuck(x) { if (x !== duck) { duck = x; level(); } }
export function own(k, blob) {
  if (!start()) return; if (file[k]) { file[k].el.pause(); URL.revokeObjectURL(file[k].el.src); file[k] = null; }
  if (blob) { const el = new Audio(URL.createObjectURL(blob)); el.loop = true; const gg = g(0, mus); c.createMediaElementSource(el).connect(gg); file[k] = { el, g: gg }; }
  const m = mode; mode = null; if (m) set(m);
}
export const has = k => !!file[k];
