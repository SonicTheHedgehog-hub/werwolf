// Computerspieler: für die Balance-Ampel im Browser und für automatische Tests
import { task, get, playerAct, hostAct, join, newGame } from './engine.js';
import { FRAGEN } from './fragen.js';
const rnd = a => a[Math.floor(Math.random() * a.length)];
const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- Computerspieler für Tests und Ampel ---------- */
export function bot(S, p) {
  const t = task(S, p); if (!t) return false; const f = {};
  const score = id => S.clues.reduce((a, c) => a + (c.i.includes(id) ? 1 / c.i.length : -.03), 0) + Math.random() * .35 + (S.bots?.[id] || 0);
  for (const q of t.f) {
    if (q.t === 'pick') { let o = shuf(q.opts); const hunt = ['sus', 'x', 'gift', 'see'].includes(q.k); if (hunt && Math.random() < .5) { o = o.map(i => [i, score(i)]).sort((a, b) => b[1] - a[1]).map(x => x[0]); } if (p.w && q.k === 'x' && t.key !== 'succ') o = [...o.filter(i => !get(S, i).w), ...o]; if (q.k === 'x' && S.bots && !p.w && Math.random() < .7) { const k = o.find(i => S.bots[i] > 2 && get(S, i).alive); if (k) o = [k, ...o]; } let n = q.max; if (q.min < q.max || q.min === 0) n = q.k === 'x' ? Math.min(1, q.max) : Math.random() < .4 ? q.max : q.min; f[q.k] = [...new Set(o)].slice(0, n); if (q.k === 'see' && f.see[0] && Math.random() < .6) { S.bots = S.bots || {}; S.bots[f.see[0]] = get(S, f.see[0]).w ? 3 : -3; } }
    else if (q.t === 'choice') f[q.k] = rnd(q.opts)[0]; else if (q.t === 'toggle') f[q.k] = Math.random() < .5; else f[q.k] = 'Hallo';
  }
  playerAct(S, p, { do: 'act', key: t.key, f }); return true;
}
export function simulate(cfg, n) {
  const S = newGame('SIM', 'h'); S.cfg = { ...S.cfg, ...JSON.parse(JSON.stringify(cfg)) }; for (let i = 0; i < n; i++) { const p = join(S, { n: 'P' + i }, 't' + i); FRAGEN.forEach(f => p.an[f.k] = [Math.floor(Math.random() * f.o.length)]); } hostAct(S, { do: 'force' });
  for (let g = 0; g < 900 && S.ph !== 'end'; g++) { const w = S.P.filter(p => task(S, p)); if (w.length && S.ph !== 'roles') bot(S, rnd(w)); else hostAct(S, { do: 'force' }); }
  return S;
}
