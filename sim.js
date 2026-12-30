// Computerpartien für die Balance-Ampel und für automatische Tests
import { task, hostAct, join, newGame } from './engine.js';
import { FRAGEN } from './fragen.js';
import { bot } from './bots.js';
export { bot };
const rnd = a => a[Math.floor(Math.random() * a.length)];

export function simulate(cfg, n) {
  const S = newGame('SIM', 'h'); S.cfg = { ...S.cfg, ...JSON.parse(JSON.stringify(cfg)), play: 'handy', vote: 'handy' }; for (let i = 0; i < n; i++) { const p = join(S, { n: 'P' + i }, 't' + i); FRAGEN.forEach(f => p.an[f.k] = [Math.floor(Math.random() * f.o.length)]); } S.cfg.opt = { ...S.cfg.opt, pest: 0 }; hostAct(S, { do: 'force' });
  for (let g = 0; g < 900 && S.ph !== 'end'; g++) { const w = S.P.filter(p => task(S, p)); if (w.length && S.ph !== 'roles') bot(S, rnd(w)); else hostAct(S, { do: 'force' }); }
  return S;
}
