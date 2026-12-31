// Computerspieler (COM): antworten auf Aufgaben und sagen in der Diskussion einen Satz
import { task, get, playerAct, FRAGE } from './engine.js';
import { fragen } from './fragen.js';
const rnd = a => a[Math.floor(Math.random() * a.length)];
const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const NAMEN = ['Kunibert', 'Walpurga', 'Ottokar', 'Hedwig', 'Balthasar', 'Rosalinde', 'Korbinian', 'Adelheid', 'Eusebius', 'Friedegund', 'Leopold', 'Gundula', 'Theobald', 'Irmgard', 'Wendelin', 'Kreszenz', 'Ignaz', 'Notburga', 'Severin', 'Apollonia'];

const score = (S, id) => (S.clues || []).reduce((a, c) => a + (c.i.includes(id) ? 1 / c.i.length : -.03), 0) + Math.random() * .35 + (S.bots?.[id] || 0) + (S.ali && !S.ali.some(a => a.s === id) ? .2 : 0);
export function bot(S, p) {
  const t = task(S, p); if (!t) return false; const f = {};
  for (const q of t.f) {
    if (q.t === 'pick') {
      let o = shuf(q.opts); const hunt = ['sus', 'x', 'gift', 'see', 'rab'].includes(q.k);
      if (hunt && Math.random() < .5) o = o.map(i => [i, score(S, i)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
      if (p.w && q.k === 'x' && t.key !== 'succ') o = [...o.filter(i => !get(S, i).w), ...o];
      if (q.k === 'x' && S.bots && !p.w && Math.random() < .7) { const k = o.find(i => S.bots[i] > 2 && get(S, i).alive); if (k) o = [k, ...o]; }
      const n = q.min < q.max || q.min === 0 ? (q.k === 'x' ? Math.min(1, q.max) : Math.random() < .4 ? q.max : q.min) : q.max;
      f[q.k] = [...new Set(o)].slice(0, n);
      if (q.k === 'see' && f.see[0] && Math.random() < .6) { S.bots = S.bots || {}; S.bots[f.see[0]] = get(S, f.see[0]).w ? 3 : -3; }
    } else if (q.t === 'choice') f[q.k] = rnd(q.opts)[0];
    else if (q.t === 'toggle') f[q.k] = Math.random() < .5;
    else f[q.k] = 'Ich vertraue dir.';
  }
  if ('nie' in f) { f.nie = !p.w && Math.random() < (S.round === 1 ? .12 : .04); if (f.nie) f.x = []; }
  if (t.key === 'alibi') { const a = p.ali, q = a.t && get(S, a.t); f.o = String(q ? q.ali.o : a.o); f.s = q ? (Math.random() < .6 ? [q.id] : []) : a.s ? [a.s] : []; }
  if (t.key === 'buerge') { const o = t.f[0].opts, k = p.w && Math.random() < .5 ? o.find(i => get(S, i).w) : null; f.x = [k || o.map(i => [i, score(S, i)]).sort((a, b) => a[1] - b[1])[0][0]]; }
  playerAct(S, p, { do: 'act', key: t.key, f }); return true;
}
export function addBot(S) {
  if (S.ph !== 'lobby') throw new Error('!Das geht nur vor dem Start.'); if (S.P.length >= 20) throw new Error('!Das Spiel ist voll.');
  const n = rnd(NAMEN.filter(x => !S.P.some(p => p.n === x))), an = {}; for (const f of fragen(S.cfg.joker)) an[f.k] = [Math.floor(Math.random() * f.o.length)];
  S.P.push({ id: 'p' + (++S.seq), tok: null, bot: 1, n, an, ph: 0 });
}
const SATZ = ['Ich habe {a} im Verdacht. Nur so ein Gefühl.', '{a} ist mir heute viel zu ruhig.', 'Wer nachts schläft, hat nichts zu verbergen. Stimmt’s, {a}?', 'Die Spur passt doch genau auf {a}!', 'Ich sage nur einen Namen: {a}.', 'Ich vertraue {b}. Bei {a} bin ich mir nicht so sicher.', '{a} hat mich heute Morgen so komisch angesehen.', 'Lasst bloß {b} in Ruhe. Schaut lieber auf {a}.'];
const PASS = ['Ich habe geschlafen wie ein Stein. Ehrlich.', 'Ich bin nur ein einfacher Dorfbewohner.', 'Ich weiß etwas, aber ich sage noch nichts.', 'Ich war es nicht. Das wollte ich nur kurz sagen.'];
export function runBots(S) {
  for (let g = 0; g < 400; g++) {
    if (S.ph === 'check') { S.P.forEach(p => { if (p.bot || p.man) { S.done[p.id] = 1; delete S.flags[p.id]; } }); return; }
    if (!['roles', 'night', 'day'].includes(S.ph)) return;
    if (S.ph === 'roles') S.P.forEach(p => { if (p.man) S.done[p.id] = 1; });
    const p = S.P.find(p => p.bot && task(S, p)); if (!p) break; bot(S, p);
  }
  const ge = S.ask?.q && S.ask.a == null && get(S, S.ask.id); if (ge?.bot) { const w = FRAGE[S.ask.q][1](S); playerAct(S, ge, { do: 'antwort', x: ge.w && Math.random() < .5 ? !w : w }); }
  if (S.ph === 'day' && S.sub === 'vote' && S.bk2 !== S.round) { S.bk2 = S.round; const q = S.P.find(p => p.bot && p.alive && p.r === 'richter'); if (q && Math.random() < .3) try { playerAct(S, q, { do: 'richter' }); } catch { /* schon genutzt */ } }
  // Ausgeschiedene Computerspieler wetten und spuken einmal pro Tag mit
  const G = S.ghost, day = S.ph === 'day', L = S.P.filter(p => p.alive), k = S.round + S.ph + (day && S.sub === 'dusk' ? 'x' : '');
  if (G && G.bk !== k && L.length && (!day || ['dawn', 'dusk'].includes(S.sub))) { G.bk = k; for (const p of S.P) if (p.bot && !p.alive && !S.hid.includes(p.id)) for (const q of day ? S.sub === 'dawn' ? ['d', 'n'] : ['s'] : []) try { playerAct(S, p, { do: 'geist', k: q, x: q === 's' ? rnd(G.so) : rnd(L).id }); } catch { /* ausgeschaltet */ } }
  if (S.zk !== S.round + S.ph && ['night', 'day'].includes(S.ph)) { S.zk = S.round + S.ph; for (const p of S.P) if (p.bot && p.alive && Math.random() < .07) { const o = L.filter(q => q !== p && !(p.w && q.w)).map(q => [q.id, score(S, q.id)]).sort((a, b) => b[1] - a[1]).map(x => x[0]), k = rnd(['w3', 'w1', 'l1', 'g1']); try { playerAct(S, p, { do: 'zettel', k, x: k === 'g1' ? o.slice(-1) : o.slice(0, k === 'w3' ? 3 : 1) }); } catch { /* ausgeschaltet */ } } }
  if (S.ph !== 'day') { S.said = null; return; }
  if (S.sub === 'talk' && !S.said) S.said = shuf(S.P.filter(p => p.bot && p.alive)).slice(0, 5).map(p => {
    if (Math.random() < .25) return { id: p.id, x: rnd(PASS) };
    const o = S.P.filter(q => q.alive && q !== p && !(p.w && q.w)).map(q => [q, score(S, q.id)]).sort((a, b) => b[1] - a[1]).map(x => x[0]); if (o.length < 2) return { id: p.id, x: rnd(PASS) };
    return { id: p.id, x: rnd(SATZ.filter(x => S.clue || !x.includes('Spur'))).replaceAll('{a}', o[0].n).replaceAll('{b}', o.at(-1).n) };
  });
}
