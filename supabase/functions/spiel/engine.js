// Spiellogik. Läuft auf dem Server (Supabase Edge Function). Der Browser nutzt sie nur für Rollennamen und die Ampel.
import { TX } from './texte.js';
import { fragen, anzahl, MIN } from './fragen.js';

export const R = {
  wolf: { n: 'Werwolf', w: 1 },
  urwolf: { n: 'Urwolf', w: 1 },
  ceren: { n: 'Cerenovus', w: 1 },
  boese: { n: 'Großer böser Wolf', w: 1 },
  weiss: { n: 'Weißer Werwolf', w: 1, solo: 1 },
  dorf: { n: 'Dorfbewohner', day: 1 },
  seher: { n: 'Seherin' },
  hexe: { n: 'Hexe' },
  nutte: { n: 'Nutte', f: 'Übernachtungsgast' },
  nwacht: { n: 'Nachtwächter' },
  baer: { n: 'Bärenführer', day: 1 },
  fuchs: { n: 'Fuchs' },
  amor: { n: 'Amor', day: 1 },
  ritter: { n: 'Ritter der rostigen Klinge', day: 1 },
  schwester: { n: 'Schwester', day: 1, pair: 1 },
  kind: { n: 'Wildes Kind', day: 1 },
  hund: { n: 'Wolfshund' },
  maedchen: { n: 'Kleines Mädchen' },
  alte: { n: 'Der Alte', day: 1 },
  jaeger: { n: 'Jäger', day: 1 },
  rabe: { n: 'Rabe' },
  heiler: { n: 'Mönch' },
  depp: { n: 'Dorftrottel', day: 1 },
  richter: { n: 'Stotternder Richter', day: 1 },
  floete: { n: 'Flötenspieler', solo: 1 },
  engel: { n: 'Engel', solo: 1, day: 1 },
};
export const roleName = (k, st) => (st === 'familie' && R[k].f) || R[k].n;
const VILL = ['seher', 'hexe', 'nutte', 'nwacht', 'baer', 'fuchs', 'amor', 'ritter', 'schwester', 'kind', 'hund', 'maedchen', 'alte', 'jaeger', 'rabe', 'heiler', 'depp', 'richter', 'floete', 'engel'];
const BLUFF = ['seher', 'hexe', 'nutte', 'nwacht', 'baer', 'fuchs', 'amor', 'ritter', 'jaeger', 'rabe', 'heiler', 'depp', 'richter'];
const WSP = ['urwolf', 'ceren', 'boese', 'weiss'];

const rnd = a => a[Math.floor(Math.random() * a.length)];
const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const get = (S, id) => S.P.find(p => p.id === id);
const nm = (S, id) => get(S, id)?.n ?? '?';
const live = S => S.P.filter(p => p.alive);
const seen = S => S.P.filter(p => p.alive || S.hid.includes(p.id)); // was der Tisch für lebendig hält
const err = m => { throw new Error('!' + m); };
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a.at(-1);
const listO = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' oder ' + a.at(-1);
const an = (S, k) => S.cfg.opt[k] !== 0;
const hv = S => S.cfg.vote === 'hand';
const kl = S => S.cfg.play === 'klassisch';
const fam = S => S.cfg.style === 'familie';
const news = (p, S, x) => p.news.push({ rd: S.round, x });
const say = (S, k, v = {}) => { const t = (TX[S.cfg.style][k] || TX.erwachsene[k]); const u = S.used || (S.used = []); const free = t.filter(x => !u.includes(x)); const x = rnd(free.length ? free : t); u.push(x); if (u.length > 60) u.shift(); return x.replace(/\{(\w+)\}/g, (_, q) => v[q] ?? ''); };

/* ---------- Besetzung ---------- */
export const wolvesFor = n => n < 8 ? 1 : n < 16 ? 2 : 3;
// Mit Alibis weiß das Dorf mehr. Große Runden bekommen dann einen Wolf mehr.
export function recommended(n, ali) {
  const c = {}; const add = (...k) => k.forEach(x => c[x] = (c[x] || 0) + 1);
  if (n < 8) add('wolf', 'seher', 'hexe');
  else if (n < 11) add('wolf', 'ceren', 'seher', 'hexe', 'nutte');
  else if (n < 16) add('urwolf', 'ceren', 'seher', 'hexe', 'nutte', 'nwacht');
  else add('wolf', 'urwolf', 'ceren', 'seher', 'hexe', 'nutte', 'nwacht', 'baer', 'fuchs');
  if (n >= 10) add('amor'); if (n === 11 || n === 12) add('baer');
  if (ali && (n === 12 || n === 13)) { delete c.urwolf; c.wolf = 2; } else if (ali && n > 13) add('wolf');
  return c;
}
// Empfehlung mit Wünschen: 1 = muss dabei sein, -1 = darf nicht dabei sein, sonst egal
const RAUS = ['fuchs', 'baer', 'amor', 'nwacht', 'nutte', 'hexe', 'seher'], ERSATZ = ['seher', 'hexe', 'nwacht', 'nutte', 'baer', 'fuchs', 'jaeger', 'ritter'];
export function besetzung(n, wish = {}, ali) {
  const c = recommended(n, ali), W = k => R[k].w, off = k => wish[k] === -1, sz = k => R[k].pair ? 2 : 1, add = k => c[k] = (c[k] || 0) + sz(k), del = k => { if (!--c[k]) delete c[k]; };
  let fehlt = 0; for (const k in c) if (off(k)) { const x = c[k]; delete c[k]; if (k === 'urwolf' && n < 14 && !off('boese') && !WSP.some(y => wish[y] === 1)) c.boese = 1; // gleicht den fehlenden Urwolf aus
    else if (W(k)) c.wolf = (c.wolf || 0) + x + (k === 'urwolf' && n > 13 && n < 16 && !ali ? 1 : 0); else fehlt += x; }
  for (const k in R) if (wish[k] === 1 && !c[k]) {
    if (W(k)) { const x = (k === 'boese' ? ['urwolf', 'wolf', 'ceren'] : ['wolf', 'ceren', 'urwolf']).find(y => c[y] && wish[y] !== 1); if (x) del(x); }
    else if (fehlt) fehlt--; else { const x = RAUS.find(y => c[y] && wish[y] !== 1); if (x) del(x); }
    add(k);
  }
  for (const k of ERSATZ) if (fehlt && !c[k] && !off(k)) { add(k); fehlt--; }
  return c;
}
function weighted(keys, W, k, slots) {
  const out = []; let pool = keys.filter(x => (W[x] ?? 2) > 0);
  const size = x => R[x].pair ? 2 : 1;
  const take = x => { out.push(...Array(size(x)).fill(x)); pool = pool.filter(y => y !== x && (W[y] === 9 || !(R[x].solo && R[y].solo) && !(x === 'urwolf' && y === 'boese') && !(x === 'boese' && y === 'urwolf'))); };
  for (const x of shuf(pool.filter(x => W[x] === 9))) if (pool.includes(x) && out.length + size(x) <= Math.max(k, slots)) take(x);
  while (out.length < k) { const p = pool.filter(x => out.length + size(x) <= k); if (!p.length) break; const s = p.reduce((a, x) => a + (W[x] === 9 ? 8 : W[x] ?? 2), 0); let z = Math.random() * s; take(p.find(x => (z -= W[x] === 9 ? 8 : W[x] ?? 2) <= 0) || p.at(-1)); }
  return out;
}
export function deal(cfg, n) {
  let c = []; const mitAli = !!cfg.opt && cfg.opt.alibi !== 0;
  if (cfg.mode === 'selbst') { for (const k in cfg.roles) c.push(...Array(cfg.roles[k] * (R[k]?.pair ? 2 : 1)).fill(k)); }
  else if (cfg.mode === 'gemischt') {
    const wi = cfg.wish || {}, G = { ...cfg.weights }; for (const k in wi) G[k] = wi[k] === 1 ? 9 : 0;
    const w = Math.max(cfg.wolves || wolvesFor(n) + (mitAli && n > 11 ? 1 : 0), WSP.filter(k => wi[k] === 1).length), sp = Math.min(cfg.specials ?? Math.round(n / 2), n - w);
    const ws = weighted(WSP, G, Math.min(w, Math.ceil(w * .7)), w);
    const vk = ws.includes('weiss') ? VILL.filter(k => !R[k].solo || G[k] === 9) : VILL;
    c = [...ws, ...Array(Math.max(0, w - ws.length)).fill('wolf'), ...weighted(vk, G, sp, n - w)];
    if (Object.keys(wi).some(k => wi[k] === 1 && !c.includes(k))) err('Es sind mehr Rollen als Personen gewählt.');
  } else { const r = besetzung(n, cfg.wish, mitAli); for (const k in r) c.push(...Array(r[k]).fill(k)); }
  if (c.length > n) err('Es sind mehr Rollen als Personen gewählt.');
  while (c.length < n) c.push('dorf');
  const w = c.filter(k => R[k].w).length;
  if (!w) err('Mindestens ein Wolf muss dabei sein.');
  if (w * 2 >= n) err('Das sind zu viele Wölfe für diese Runde.');
  return c;
}

/* ---------- Spiel anlegen ---------- */
const OPT0 = { check: 1, story: 0, tot: 1, spur: 1, tipps: 1, geist: 1, wette: 1, spuk: 1, nwolf: 1, auf: 1, start: 1, rolle: 1, falsch: 0, nebel: 0, kurz: 0, chronik: 1, alibi: 1, zettel: 1, serum: 0, faehrte: 0, hauptmann: 0, buerge: 0, frage: 0, pest: 0, nie: 1 };
export const newGame = (code, host) => ({
  v: 0, code, host, ph: 'lobby', st: 0, sub: '', round: 0, seq: 0, P: [], claims: [], hid: [], done: {}, A: {}, draft: {},
  flags: {},
  cfg: { play: 'klassisch', vote: 'handy', style: 'erwachsene', mode: 'empfohlen', roles: { wolf: 2, seher: 1, hexe: 1 }, weights: { weiss: 1, engel: 1, floete: 1, alte: 1, boese: 1, maedchen: 1, hund: 1 }, wolves: 0, specials: null, min: 4, disc: 180, joker: '', opt: { ...OPT0 }, wish: {}, links: { day: '', night: '' }, table: { form: 'rund', pos: {} } },
});
const cleanName = x => String(x ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);

function lobbyDone(S, force) {
  const n = S.P.length; if (n < 5) err('Es braucht mindestens 5 Personen.'); if (n > 20) err('Höchstens 20 Personen.'); deal(S.cfg, n);
  const f = an(S, 'spur') ? S.P.filter(p => !p.man && anzahl(p.an, S.cfg.joker) < MIN) : []; if (f.length && !force) err(`Noch nicht fertig beschrieben: ${list(f.map(p => p.n))}.`);
  if (S.cfg.opt.check && an(S, 'spur')) { S.ph = 'check'; S.done = {}; S.flags = {}; } else start(S);
}
function setAn(S, p, an) {
  const o = {}; for (const f of fragen(S.cfg.joker)) { const x = an?.[f.k]; if (!Array.isArray(x)) continue; let v = [...new Set(x.map(Number))].filter(i => Number.isInteger(i) && i >= 0 && i < f.o.length); if (!f.m) v = v.slice(0, 1); else if (v.includes(f.o.length - 1)) v = [f.o.length - 1]; if (v.length) o[f.k] = v; } p.an = o;
}
export const ORTE = [['Wirtshaus', 'im Wirtshaus'], ['Mühle', 'in der Mühle'], ['Kirche', 'in der Kirche'], ['Marktplatz', 'auf dem Marktplatz'], ['Bäckerei', 'in der Bäckerei'], ['Schmiede', 'in der Schmiede'], ['Badehaus', 'im Badehaus'], ['Friedhof', 'auf dem Friedhof'], ['Scheune', 'in der Scheune'], ['Dorfteich', 'am Dorfteich'], ['Weinkeller', 'im Weinkeller'], ['Schafstall', 'im Schafstall']];
// Jeder Unschuldige sieht höchstens eine Person an seinem Ort. Es bleiben immer mehrere Unschuldige ungesehen, damit kein Wolf allein dadurch auffliegt.
function alibis(S) {
  const W = S.P.filter(p => p.w), L = shuf(S.P.filter(p => !p.w)), n = L.length, g = Math.max(2, Math.round(n / 3)), O = shuf(ORTE.map((_, i) => i)).slice(0, g), ziel = Math.min(n - 1, Math.max(W.length * 2, Math.round(n * .4))); let best = null;
  const ort = L.map((_, i) => O[i % g]);
  for (let k = 0; k < 40; k++) { const s = L.map((p, i) => { const a = L.filter((q, j) => j !== i && ort[j] === ort[i]); return a.length && Math.random() > .12 ? rnd(a).id : null; }), d = Math.abs(n - new Set(s.filter(Boolean)).size - ziel); if (!best || d < best.d) best = { d, s }; }
  L.forEach((p, i) => { p.ali = { o: ort[i], s: best.s[i] }; p.info.push(`Dein Alibi: Du warst gestern Abend ${ORTE[ort[i]][1]}. ${best.s[i] ? `Du hast dort ${nm(S, best.s[i])} gesehen.` : 'Du hast niemanden erkannt.'}`); });
  const T = shuf(L); W.forEach((p, i) => { const q = T[i % n]; p.ali = { o: null, s: null, t: q.id }; p.info.push(`Du warst gestern Abend im Wald. Erfinde ein Alibi! Tipp: ${q.n} war ${ORTE[q.ali.o][1]}.`); });
}
function start(S) {
  const n = S.P.length;
  S.pest = !!S.cfg.opt.pest; S.cfg.opt.pest = 0;
  const rs = shuf(deal(S.cfg, n)).map(k => S.pest && (R[k].w || R[k].solo || k === 'kind' || k === 'hund') ? 'dorf' : k);
  S.P.forEach((p, i) => Object.assign(p, { r: rs[i], r0: rs[i], was: null, neu: 0, nd: 0, w: !!R[rs[i]].w, alive: true, death: null, news: [], hold: [], info: [], log: [], used: [], lives: rs[i] === 'alte' ? 2 : 1, tips: 0, or: [0, 0], book: [], love: null, model: null, charm: false, fl: false, depp: 0, lastS: null, zet: 0, ali: null }));
  Object.assign(S, { ph: 'roles', round: 0, bu: null, brief: null, ask: null, asked: false, richt: false, zwei: false, retter: false, pv: null, spared: null, hid: [], fresh: [], done: {}, A: {}, draft: {}, sl: [], vl: [], ll: [], tl: [], clues: [], heal: 1, gift: 1, infUsed: false, wolfDied: false, powerless: false, shots: [], succ: null, cap: null, force: null, lastCt: null, rust: null, angel: false, won: null, tm: null, ghost: { used: false, props: {}, word: null, tips: {}, so: [], sv: {}, spuk: null, last: null }, chron: [], zet: [], zettel: [], ev: null, texts: [], used: [] });
  const has = k => S.P.some(p => p.r === k), dorfs = S.P.filter(p => p.r === 'dorf'), out = BLUFF.filter(k => !has(k)), bl = shuf(out).slice(0, 2);
  const N = k => roleName(k, S.cfg.style);
  S.P.forEach(p => {
    if (p.w) { const pk = S.P.filter(q => q.w && q !== p); p.info.push(pk.length ? `Dein Rudel: ${list(pk.map(q => q.n))}.` : 'Du bist der einzige Wolf.'); if (bl.length) p.info.push(`Zum Bluffen: ${listO(bl.map(N))} ist nicht im Spiel.`); }
    if (p.r === 'schwester') { const q = S.P.find(q => q !== p && q.r === 'schwester'); if (q) p.info.push(`Deine Schwester ist ${q.n}.`); }
  });
  if (S.cfg.opt.start) { const sp = S.P.filter(p => !p.w && !['dorf', 'engel', 'floete', 'kind', 'hund'].includes(p.r)); if (sp.length) dorfs.forEach(p => { if (Math.random() < .6) { const x = rnd(sp), y = rnd(S.P.filter(q => q !== p && q !== x)); p.info.push(`Startwissen: ${listO(shuf([x.n, y.n]))} hat die Rolle ${N(x.r)}.`); } }); }
  if (S.cfg.opt.faehrte) { const w = S.P.filter(p => p.w); if (w.length) rnd(w).fl = true; }
  S.ali = null; if (an(S, 'alibi')) alibis(S);
  S.say = say(S, 'intro'); S.quip = null;
}

/* ---------- Aufgaben ---------- */
const ids = a => a.map(p => p.id);
const wahl = S => S.bu && S.acc.length ? S.acc : ids(live(S)); // nach dem Bürgen stehen nur noch zwei zur Wahl
const pick = (k, label, opts, min = 1, max = 1, hint) => ({ k, t: 'pick', label, opts, min: Math.min(min, opts.length), max: Math.min(max, opts.length), hint });
const choice = (k, label, opts, opt) => ({ k, t: 'choice', label, opts, opt: !!opt });
const toggle = (k, label, hint) => ({ k, t: 'toggle', label, hint });
export const SERUM = ['Warst du letzte Nacht unterwegs?', 'Hast du gerade einen Auftrag?', 'Hast du letzte Nacht einen geheimen Tipp bekommen?'];

export function task(S, p, raw) {
  const o = seen(S).filter(q => q !== p), oi = ids(o), F = [];
  if (S.ph === 'roles') return S.done[p.id] ? null : { key: 'roles', title: 'Deine Karte', ok: 'Gemerkt', f: [] };
  if (S.ph === 'day') {
    if (S.shots[0] === p.id) return { key: 'shot', title: 'Dein letzter Schuss', text: 'Wen nimmst du mit?', ok: 'Schießen', f: [pick('x', '', ids(live(S)))] };
    if (!S.shots.length && S.succ === p.id) return { key: 'succ', title: 'Dein Nachfolger', text: 'Wer wird der neue Hauptmann?', ok: 'Ernennen', f: [pick('x', '', ids(live(S)))] };
    if (S.sub === 'buerge') return p.alive && S.bu.o[S.bu.i % S.bu.o.length] === p.id ? { key: 'buerge', title: 'Für wen bürgst du?', text: 'Diese Person ist für heute sicher. Für dich selbst darfst du nicht bürgen.', ok: 'Bürgen', f: [pick('x', '', S.bu.u.filter(x => x !== p.id))] } : null;
    if (!p.alive || S.done[p.id] || hv(S) || (p.depp && S.sub !== 'alibi')) return null;
    if (S.sub === 'elect') return { key: 'elect', title: 'Wer soll Hauptmann sein?', text: 'Seine Stimme zählt doppelt, und bei Gleichstand entscheidet er.', ok: 'Wählen', f: [pick('x', '', ids(live(S)))] };
    if (S.sub === 'alibi') return { key: 'alibi', title: 'Wo warst du gestern Abend?', text: 'Dein Alibi steht bei deiner Karte. Alle Antworten werden gleichzeitig aufgedeckt.', ok: 'Aussagen', f: [choice('o', 'Ich war', ORTE.map((x, i) => [String(i), x[1]])), pick('s', 'Gesehen habe ich', ids(S.P.filter(q => q !== p)), 0, 1, 'Wähle niemanden aus, wenn du niemanden erkannt hast.')] };
    if (S.sub === 'accuse') return { key: 'accuse', title: 'Wen zeigst du an?', text: 'Die zwei Meistgenannten müssen sich verteidigen.', ok: 'Anzeigen', f: an(S, 'nie') ? [pick('x', '', oi, 0), toggle('nie', 'Niemanden anzeigen', 'Zeigt keiner jemanden an, stimmt ihr ohne Verteidigung ab.')] : [pick('x', '', oi)] };
    if (S.sub === 'vote') return { key: 'vote', title: 'Wer muss gehen?', text: 'Ohne Auswahl enthältst du dich.', ok: 'Abstimmen', f: [pick('x', '', wahl(S).filter(x => x !== p.id), 0), ...(an(S, 'nie') ? [toggle('nie', 'Niemand soll gehen', 'Zählt wie eine Stimme. Hat „Niemand“ die meisten, bleiben heute alle.')] : [])] };
    return null;
  }
  if (S.ph !== 'night' || S.st > 3 || !seen(S).includes(p) || S.done[p.id]) return null;
  if (kl(S) && !raw) return null;
  const pow = p.w || !S.powerless, r = p.r;
  const trust = () => F.push(pick('trust', 'Wem vertraust du am meisten?', oi, 1, 1, 'Das Dorf sieht morgen nur das anonyme Ergebnis.'));
  let title = roleName(r, S.cfg.style), text = null;
  if (S.st === 0) {
    if (r === 'amor') F.push(pick('love', 'Wen verkuppelst du?', ids(seen(S)), 2, 2, 'Du darfst dich auch selbst wählen.'));
    else if (r === 'hund') F.push(choice('side', 'Wohin gehörst du?', [['d', 'Zum Dorf'], ['w', 'Zu den Wölfen']]));
    else if (r === 'kind') F.push(pick('model', 'Wer ist dein Vorbild?', oi));
    else { title = 'Die erste Nacht'; text = 'Bevor es ernst wird, eine Frage an alle.'; trust(); }
  } else if (S.st === 1) {
    const L = p.log.at(-1);
    if (L && L.ok === null) F.push(choice('chk', `Hat dein letzter Auftrag geklappt? „${L.x}“`, [['j', 'Ja'], ['n', 'Nein']]));
    if (p.w && !geheim(S, p)) {
      const v = o.filter(q => (!q.w || geheim(S, q)) && q.id !== p.love), leicht = v.filter(q => !q.w); // ein heimlicher Wolf bleibt wählbar, sonst fiele er auf
      if (v.length) F.push(pick('kill', 'Wen holt ihr euch?', ids(v), 1, 1, 'Die Mehrheit im Rudel entscheidet, bei Gleichstand das Los.'));
      if (r === 'urwolf' && !S.infUsed && S.round >= 2 && leicht.length && (S.av >= 32 || !kl(S))) F.push(pick('neu', 'Wen verwandelst du heimlich in einen Wolf?', ids(leicht), 0, 1, 'Nur einmal pro Spiel. Du kannst auch warten und niemanden wählen. Die anderen Wölfe erfahren nichts davon.'));
      else if (r === 'urwolf' && !S.infUsed && S.round >= 2 && v.length) F.push(toggle('inf', 'Das Opfer verwandeln statt töten', 'Geht nur einmal pro Spiel.'));
      if (r === 'ceren') { F.push(pick('ct', 'Wen zwingst du?', oi.filter(x => x !== S.lastCt), 1, 1)); F.push(choice('cr', 'Welche Rolle muss die Person morgen spielen?', BLUFF.map(k => [k, roleName(k, S.cfg.style)]))); }
      if (p.fl && !p.used.includes('fr')) F.push(pick('fr', 'Falsche Fährte legen, wenn du willst', ids(o.filter(q => !q.w || geheim(S, q))), 0, 1, 'Die Person wirkt heute Nacht für Seherin und Fuchs wie ein Wolf. Einmal pro Spiel.'));
    } else if (pow && r === 'seher') F.push(pick('see', 'Wen durchschaust du?', oi));
    else if (pow && r === 'nutte') F.push(pick('visit', 'Bei wem schläfst du heute?', oi));
    else if (pow && r === 'nwacht' && !kl(S)) F.push(pick('watch', 'Welches Haus beobachtest du?', oi));
    else if (pow && r === 'fuchs' && !p.used.includes('fox')) F.push(pick('fox', 'Wen beschnupperst du, samt beiden Nachbarn?', oi, 0, 1, 'Ist ein Wolf dabei, darfst du nächste Nacht wieder. Sonst verlierst du deine Kraft. Du kannst auch warten.'));
    else if (pow && r === 'maedchen') F.push(kl(S) ? toggle('caught', 'Die Wölfe haben das Mädchen erwischt') : toggle('spy', 'Heute Nacht spähen', 'In einem von drei Fällen erwischen dich die Wölfe.'));
    else if (pow && r === 'floete') { const c = o.filter(q => !q.charm); F.push(pick('charm', 'Wen verzauberst du?', ids(c), 2, 2)); }
    else if (pow && r === 'heiler') F.push(pick('schutz', 'Für wen betest du heute Nacht?', ids(seen(S)).filter(x => x !== p.lastS), 1, 1, 'Du darfst dich auch selbst wählen, aber nie zweimal nacheinander dieselbe Person.'));
    else if (pow && r === 'rabe') F.push(pick('rab', 'Bei wem hängst du den anonymen Brief auf?', oi, 0, 1, 'Die Person hat morgen zwei Stimmen gegen sich. Du kannst auch verzichten.'));
    else if (pow && r === 'schwester' && S.round % 2 === 0 && o.some(q => q.r === 'schwester')) F.push({ k: 'msg', t: 'text', label: 'Nachricht an deine Schwester', max: 60 });
    else trust();
    F.push(pick('sus', 'Wen verdächtigst du?', oi, 1, 1, 'Anonym. Das Dorf sieht morgen nur, wer am meisten genannt wurde.'));
  } else if (S.st === 2) {
    if (kl(S) && pow && r === 'nwacht') F.push(pick('watch', 'Welches Haus beobachtet er?', oi));
    else if (pow && r === 'hexe') {
      const v = S.opfer; text = v ? `Die Wölfe haben es heute auf ${nm(S, v)} abgesehen.` : 'Heute Nacht haben die Wölfe kein Opfer gewählt.';
      if (S.heal && v) F.push(toggle('heal', `Heiltrank für ${nm(S, v)}`));
      if (S.gift) S.cfg.opt.serum ? F.push(pick('ser', 'Wahrheitsserum, wenn du willst', oi, 0, 1), choice('sq', 'Welche Frage?', SERUM.map((x, i) => [String(i), x]), true)) : F.push(pick('gift', fam(S) ? 'Schlaftrank, wenn du willst' : 'Todestrank, wenn du willst', oi, 0, 1));
      if (!F.length) F.push(pick('liar', 'Deine Tränke sind verbraucht. Wer lügt hier am besten?', oi));
    } else if (r === 'boese' && !S.wolfDied && o.some(q => (!q.w || geheim(S, q)) && q.id !== S.opfer && q.id !== p.love)) F.push(pick('kill2', 'Dein zweites Opfer', ids(o.filter(q => (!q.w || geheim(S, q)) && q.id !== S.opfer && q.id !== p.love)), 0, 1));
    else if (r === 'weiss' && S.round % 2 === 0 && o.some(q => q.w && !geheim(S, q))) F.push(pick('killw', 'Tötest du einen Wolf?', ids(o.filter(q => q.w && !geheim(S, q) && q.id !== p.love)), 0, 1, 'Niemand erfährt, dass du es warst.'));
    else { title = 'Eine Frage für zwischendurch'; text = 'Die Antwort zählt für den Abspann.'; F.push(pick('liar', 'Wer lügt hier am besten?', oi)); }
  } else return { key: 'n3', title: 'Dein Umschlag', env: S.env[p.id], ok: 'Verbergen', f: [] };
  return { key: 'n' + S.st, title, text, ok: 'Fertig', f: F };
}
function check(t, a) {
  const o = {}; a = a || {};
  for (const f of t.f) {
    const x = a[f.k];
    if (f.t === 'pick') { const v = [...new Set(Array.isArray(x) ? x : x ? [x] : [])]; if (v.length < f.min || v.length > f.max || v.some(y => !f.opts.includes(y))) err(f.min > 1 ? `Bitte wähle ${f.min} Personen.` : 'Bitte wähle eine Person.'); o[f.k] = v; }
    else if (f.t === 'choice') { if (x == null || x === '') { if (!f.opt) err('Bitte triff eine Auswahl.'); } else if (!f.opts.some(y => y[0] === x)) err('Diese Auswahl gibt es nicht.'); else o[f.k] = x; }
    else if (f.t === 'toggle') o[f.k] = !!x;
    else o[f.k] = String(x ?? '').slice(0, f.max).trim();
  }
  if (o.ser?.length && o.sq == null) err('Bitte wähle auch eine Frage.');
  return o;
}
const waiting = S => {
  if (S.ph === 'check') return S.P.filter(p => !S.done[p.id]);
  if (S.ph === 'roles') return S.P.filter(p => !S.done[p.id]);
  if (S.ph === 'day' && S.shots.length) return [get(S, S.shots[0])];
  if (S.ph === 'day' && S.succ) return [get(S, S.succ)];
  return S.P.filter(p => task(S, p));
};
function submit(S, p, key, a) {
  const t = task(S, p); if (!t || t.key !== key) return; const f = check(t, a);
  if (key === 'shot') { S.shots.shift(); if (!f.x.length) return; kill(S, get(S, f.x[0]), 'jaeger', p.id); S.texts.push(say(S, 'shot', { a: p.n, b: nm(S, f.x[0]) })); return; }
  if (key === 'succ') { S.cap = f.x[0] || null; S.succ = null; return; }
  if (key === 'buerge') return buergen(S, p, f.x[0]);
  S.A[p.id] = f; S.done[p.id] = 1;
  if (S.ph === 'roles') return;
  if (!waiting(S).length) closeStep(S);
}
/* Klassischer Modus: Der Erzähler ruft nacheinander auf und trägt die Antworten ein */
const CALLS = [['amor', 'schwester', 'hund', 'kind', 'richter'], ['love', 'heiler', 'nutte', 'wolves', 'urwolf', 'ceren', 'fr', 'maedchen', 'floete', 'fuchs', 'seher', 'rabe'], ['boese', 'weiss', 'hexe', 'nwacht']];
export function calls(S) {
  if (!kl(S) || S.ph !== 'night' || S.st > 2) return []; const c = {}, L = live(S), W = rudel(S), put = (k, r, p, f) => c[k] = { k, r, p: ids(p), f };
  for (const p of L) {
    const t = task(S, p, 1); if (!t) continue; const f = t.f.filter(x => !['trust', 'sus', 'liar', 'chk', 'msg'].includes(x.k)), of = (...k) => f.filter(x => k.includes(x.k));
    if (S.st === 1 && p.w && !geheim(S, p)) {
      const w = c.wolves || put('wolves', 'wolf', W, []); if (!w.f.length) w.f = of('kill'); if (of('inf').length) { w.f = [...w.f, ...of('inf')]; w.u = p.id; }
      if (p.r === 'urwolf' && S.av >= 32 && S.round >= 2) of('neu').length ? put('urwolf', 'urwolf', [p], of('neu')) : put('urwolf', 'urwolf', [], []);
      if (of('ct').length) put('ceren', 'ceren', [p], of('ct', 'cr')); if (of('fr').length) put('fr', p.r, [p], of('fr'));
    } else if (f.length) put(p.r, p.r, [p], f); else if (S.st === 1 && p.r === 'fuchs' && !S.powerless && p.used.includes('fox')) put('fuchs', 'fuchs', [], []);
    if (p.was && !['wolf', 'engel'].includes(p.was) && !S.powerless && CALLS[S.st].includes(p.was) && !c[p.was] && !(p.was === 'fuchs' && p.used.includes('fox')) && S.st) put(p.was, p.was, [], []);
  }
  if (S.st === 0) { const q = L.filter(p => p.r === 'schwester'); if (q.length) put('schwester', 'schwester', q, []); const ri = L.filter(p => p.r === 'richter'); if (ri.length && hv(S)) put('richter', 'richter', ri, []); }
  if (S.pest && S.st === 1) put('wolves', 'wolf', [], [pick('kill', 'Wen trifft die Pest?', ids(L))]);
  if (S.st === 1 && S.round === 1) { const q = L.filter(p => p.love); if (q.length) put('love', 'amor', q, []); }
  return CALLS[S.st].filter(k => c[k] && !S.done['c-' + k]).map(k => c[k]);
}
function doCall(S, k, a) {
  const c = calls(S)[0]; if (!c || c.k !== k) return; const f = check(c, a), set = (id, x) => S.A[id] = { ...(S.A[id] || {}), ...x };
  if (k === 'wolves') { const { inf, ...x } = f; if (S.pest) S.pv = f.kill[0]; c.p.forEach(id => set(id, x)); if (inf) set(c.u, { inf }); } else if (c.p.length && c.f.length) set(c.p[0], f);
  S.done['c-' + k] = 1; advance(S);
}
function advance(S) { while (kl(S) && S.ph === 'night' && S.st < 4 && !calls(S).length) closeStep(S); }
function closeStep(S) {
  if (S.ph === 'night') { if (S.st === 0) end0(S); else if (S.st === 1) end1(S); else if (S.st === 2) end2(S); else if (S.st === 3) S.st = 4; }
  else if (S.sub === 'elect') { const c = tally(S); S.cap = c.top.length ? rnd(c.top) : rnd(live(S)).id; reset(S); reden(S); }
  else if (S.sub === 'alibi') { S.ali = []; each(S, (p, f) => S.ali.push({ f: p.id, o: +f.o, s: f.s[0] || null })); if (S.ali.length && an(S, 'tot')) S.P.filter(p => !p.alive && p.ali).forEach(p => S.ali.push({ f: p.id, o: p.ali.o, s: p.ali.s, tot: 1 })); if (!S.ali.length) S.ali = null; else if (S.chron?.length) S.chron.at(-1).ali = S.ali; reset(S); talk(S); }
  else if (S.sub === 'accuse') { const c = tally(S); each(S, (p, f) => f.x?.[0] && S.vl.push({ f: p.id, t: f.x[0], w: get(S, f.x[0]).w })); S.acc = shuf(Object.entries(c.n)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]); reset(S); if (S.acc.length) { S.sub = 'defend'; S.di = 0; timer(S, 30, true); } else S.sub = 'vote'; }
  else if (S.sub === 'vote') count(S);
}
const reset = S => { S.done = {}; S.A = {}; S.draft = {}; };
const each = (S, fn) => { for (const id in S.A) fn(get(S, id), S.A[id]); };
function tally(S, k = 'x', wt = () => 1) { const n = {}; each(S, (p, f) => (f[k] || []).forEach(t => n[t] = (n[t] || 0) + wt(p))); const m = Math.max(0, ...Object.values(n)); return { n, top: m ? Object.keys(n).filter(t => n[t] === m) : [], m }; }
const timer = (S, s, run) => S.tm = !S.cfg.disc ? null : run ? { end: Date.now() + s * 1000, left: s } : { end: null, left: s };

/* ---------- Nacht ---------- */
function night(S) {
  if (S.round === 1) S.P.forEach(p => { if (p.alive && p.r === 'engel') { p.was = 'engel'; p.r = 'dorf'; p.hold.push('Der Anfang ist vorbei. Ab jetzt bist du ein einfacher Dorfbewohner und gewinnst mit dem Dorf.'); } });
  S.round++; S.ph = 'night'; S.st = S.round === 1 ? 0 : 1; S.sub = ''; reset(S);
  Object.assign(S, { hid: [], fresh: [], opfer: null, force: null, clue: null, bear: false, book: null, bu: null, brief: null, ask: null, richt: false, zwei: false, spared: null, acc: [], tm: null, ev: null, texts: [], env: {}, res: null, ghost: { ...S.ghost, word: null, spuk: null } });
  for (const t of Object.values(S.ghost.tips || {})) if (t.n && !get(S, t.n).alive) t.n = null;
  release(S); S.P.filter(p => p.alive && p.neu && p.w && !p.nd && !geheim(S, p)).forEach(p => { p.nd = S.round; const pk = rudel(S).filter(q => q !== p); news(p, S, `Ab jetzt jagst du mit. Wach mit den Wölfen auf.${pk.length ? ` Dein Rudel: ${list(pk.map(q => q.n))}.` : ''}`); pk.forEach(q => q.r !== 'urwolf' && news(q, S, `${p.n} gehört jetzt zu eurem Rudel.`)); });
  S.say = say(S, 'night'); S.quip = null; advance(S);
}
const release = S => S.P.forEach(p => { p.hold.splice(0).forEach(x => news(p, S, x)); });
const mixed = S => { const a = S.P.find(p => p.alive && p.love), b = a && get(S, a.love); return a && b.alive && a.w !== b.w ? [a, b] : null; };
function loveNews(S, p, hold) { const q = get(S, p.love); const x = p.w !== q.w ? `Du und ${q.n} seid jetzt ein eigenes Team. Ihr gewinnt nur, wenn ihr als Letzte übrig bleibt.` : `Ihr gewinnt zusammen mit ${p.w ? 'den Wölfen' : 'dem Dorf'}.`; hold ? p.hold.push(x) : news(p, S, x); }
function end0(S) {
  each(S, (p, f) => {
    if (f.love) { const [a, b] = f.love.map(x => get(S, x)); a.love = b.id; b.love = a.id; }
    if (f.model) p.model = f.model[0];
    if (f.side === 'w') p.w = true;
  });
  S.tr0 = {}; each(S, (p, f) => f.trust?.forEach(t => S.tr0[t] = (S.tr0[t] || 0) + 1));
  const a = S.P.find(p => p.love);
  if (a) [a, get(S, a.love)].forEach(p => { const q = get(S, p.love); news(p, S, `Amors Pfeil hat dich getroffen. Du liebst ${q.n}, Rolle: ${roleName(q.r, S.cfg.style)}. Scheidet einer aus, geht der andere mit.`); loveNews(S, p); });
  const h = S.P.find(p => p.r === 'hund' && p.w); if (h) { S.P.filter(q => q.w && q !== h).forEach(q => news(q, S, `${h.n} hat sich eurem Rudel angeschlossen.`)); news(h, S, `Dein Rudel: ${list(S.P.filter(q => q.w && q !== h).map(q => q.n))}.`); }
  S.st = 1; reset(S);
}
const ring = (S, p) => { const L = seen(S), i = L.indexOf(p), n = L.length; return [L[(i + n - 1) % n], p, L[(i + 1) % n]]; };
// Der Weiße Werwolf und gelegte Fährten sehen für die Seherin wie ein normaler Werwolf aus
export const sieht = (q, frame) => q.id === frame || q.r === 'weiss' ? 'wolf' : q.r;
function end1(S) {
  const k = tally(S, 'kill'), N = S.N = { visit: null, watch: null, out: {}, inf: false, frame: null };
  S.opfer = S.pest ? S.pv || rnd(live(S)).id : k.top.length ? rnd(k.top) : null; S.pv = null;
  each(S, (p, f) => { if (f.fr?.length) { N.frame = f.fr[0]; p.used.push('fr'); } });
  each(S, (p, f) => {
    if (f.chk) p.log.at(-1).ok = f.chk === 'j';
    if (f.sus?.length) S.sl.push({ rd: S.round, f: p.id, t: f.sus[0] });
    if (f.inf && S.opfer) N.inf = true; if (f.neu?.length) N.neu = f.neu[0];
    if (f.ct?.length) { S.force = { id: f.ct[0], r: f.cr }; S.lastCt = f.ct[0]; }
    if (f.see?.length) { const q = get(S, f.see[0]); N.out[p.id] = 1; news(p, S, S.cfg.opt.rolle ? `${q.n}: ${roleName(sieht(q, N.frame), S.cfg.style)}${q.w ? ', ein Wolf' : ''}.` : `${q.n} ist ${q.w || N.frame === q.id ? 'ein Wolf.' : 'kein Wolf.'}`); }
    if (f.visit?.length) { N.visit = { p: p.id, h: f.visit[0] }; N.out[p.id] = 1; }
    if (f.watch?.length) N.watch = { p: p.id, t: f.watch[0] };
    if (f.fox?.length) { N.out[p.id] = 1; const g = ring(S, get(S, f.fox[0])), da = g.some(q => q.w || q.id === N.frame); if (!da) p.used.push('fox'); news(p, S, `${list([...new Set(g)].map(q => q.n))}: ${da ? 'Mindestens ein Wolf ist dabei. Du darfst nächste Nacht wieder schnuppern.' : 'Kein Wolf dabei. Du hast deine Kraft verloren.'}`); }
    if (f.charm) { N.out[p.id] = 1; f.charm.forEach(x => { const q = get(S, x); q.charm = true; news(q, S, 'Eine Flötenmelodie geht dir nicht mehr aus dem Kopf. Du bist verzaubert, behältst aber deine Rolle.'); }); }
    if (f.schutz) { N.schutz = p.lastS = f.schutz[0]; N.out[p.id] = 1; }
    if (f.rab?.length) { S.brief = f.rab[0]; N.out[p.id] = 1; }
    if (f.msg) { const q = S.P.find(q => q !== p && q.r === 'schwester' && q.alive); if (q) news(q, S, `Nachricht von deiner Schwester ${p.n}: „${f.msg}“`); }
    if (f.caught) { S.opfer = p.id; N.inf = false; }
    if (f.spy) { N.out[p.id] = 1; const ws = live(S).filter(q => q.w); if (ws.length && Math.random() < 1 / 3) { S.opfer = p.id; N.inf = false; news(p, S, 'Ein Zweig hat geknackt. Die Wölfe haben dich gesehen.'); } else if (ws.length) { const a = rnd(ws), b = rnd(live(S).filter(q => !q.w && q !== p)); news(p, S, b ? `Du hast eine Gestalt erkannt: ${listO(shuf([a.n, b.n]))} ist ein Wolf.` : `${a.n} ist ein Wolf.`); } else news(p, S, 'Du hast niemanden erkannt.'); }
  });
  const su = tally(S, 'sus'); S.sus = su.m > 1 && su.top.length === 1 ? su.top : []; const tr = tally(S, 'trust').n; if (S.round === 1) for (const t in S.tr0) tr[t] = (tr[t] || 0) + S.tr0[t]; const m = Math.max(0, ...Object.values(tr)); S.trust = Object.keys(tr).filter(t => tr[t] === m); if (m < 2 || S.trust.length > 1) S.trust = [];
  rudel(S).forEach(p => S.opfer && news(p, S, `Euer Opfer heute Nacht: ${nm(S, S.opfer)}.`));
  S.st = 2; reset(S);
}
function end2(S) {
  const N = S.N, D = []; let heal = false, gift = null, k2 = null, kw = null, giver = null, ser = null;
  each(S, (p, f) => {
    if (f.liar?.length) S.ll.push(f.liar[0]);
    if (f.heal) { heal = true; S.heal = 0; N.out[p.id] = 1; }
    if (f.gift?.length) { gift = f.gift[0]; giver = p.id; S.gift = 0; N.out[p.id] = 1; }
    if (f.ser?.length) { ser = { p: p.id, t: f.ser[0], q: +f.sq }; S.gift = 0; N.out[p.id] = 1; }
    if (f.kill2?.length) k2 = f.kill2[0];
    if (f.watch?.length) N.watch = { p: p.id, t: f.watch[0] };
    if (f.killw?.length) kw = { t: f.killw[0], p: p.id };
  });
  const before = live(S), wasW = new Set(before.filter(p => p.w).map(p => p.id)); let conv = null;
  const hit = (id, inf) => {
    const p = get(S, id); if (!p?.alive) return;
    if (N.visit?.p === id) return; if (N.schutz === id) { S.retter = true; return; }
    if (p.r === 'alte' && p.lives > 1 && !S.powerless) { p.lives--; news(p, S, 'Etwas hat dich heute Nacht gebissen. Noch einmal überstehst du das nicht.'); return; }
    if (inf) { S.infUsed = true; conv = p; return; }
    D.push([p, S.pest ? 'pest' : 'wolf', null]);
  };
  S.retter = !!(S.opfer && heal);
  // Wählt der Urwolf genau das Opfer, wird es verwandelt statt getötet
  if (N.neu && N.neu === S.opfer) N.inf = true;
  if (S.opfer && heal) { if (N.inf) S.infUsed = true; } else if (S.opfer) hit(S.opfer, N.inf);
  if (N.neu && N.neu !== S.opfer) { const q = get(S, N.neu); if (q.alive && !q.w && N.visit?.p !== q.id && N.schutz !== q.id) conv = q; }
  if (k2 && k2 !== S.opfer) hit(k2);
  if (N.visit) { const h = N.visit.h; if (D.some(d => d[0].id === h) || (an(S, 'nwolf') && wasW.has(h))) D.push([get(S, N.visit.p), 'besuch', h]); }
  if (gift) D.push([get(S, gift), 'gift', giver]);
  if (kw) D.push([get(S, kw.t), 'weiss', kw.p]);
  if (S.rust && S.rust.rd < S.round) { const q = get(S, S.rust.id); if (q.alive) D.push([q, 'rost', S.rust.by]); S.rust = null; }
  if (N.watch) { const w = get(S, N.watch.p), t = get(S, N.watch.t), out = wasW.has(t.id) || N.out[t.id] || (S.round === 1 && t.r0 === 'amor'); const x = `${t.n} war ${out ? 'unterwegs' : 'zu Hause'}`; w.book.push(`Nacht ${S.round}: ${x}.`); news(w, S, x + '.'); }
  if (conv && !D.some(d => d[0] === conv)) {
    S.infUsed = true; conv.neu = 1; const u = S.P.find(p => p.r === 'urwolf' && p.alive), g = S.P.some(q => q.alive && q.w && q.r !== 'urwolf' && !q.neu);
    turn(S, conv, g ? 'Der Urwolf hat dich heimlich gebissen. Du bist jetzt ein Werwolf und gewinnst mit den Wölfen. Deine alte Fähigkeit ist weg. Verrate es niemandem: Die anderen Wölfe wissen nichts von dir und könnten dich sogar fressen. Lass nachts die Augen zu, bis der Erzähler dich weckt.' : 'Der Urwolf hat dich gebissen. Du bist jetzt ein Werwolf und hast deine alte Fähigkeit verloren.', false);
    if (g && u) news(u, S, `${conv.n} ist jetzt heimlich ein Wolf. Nur ihr beide wisst davon.`);
  } else if (N.neu && !(conv && S.infUsed)) { const u = S.P.find(p => p.r === 'urwolf' && p.alive); if (u && !S.infUsed) news(u, S, 'Dein Biss hat heute nicht gewirkt. Du darfst es noch einmal versuchen.'); }
  D.forEach(([p, c, b]) => kill(S, p, c, b));
  S.hid = [...S.fresh]; S.bite = null;
  const L = live(S);
  // Umschläge
  const good = L.filter(p => !p.w), lo = Math.min(...good.map(p => p.tips)), who = good.length ? rnd(good.filter(p => p.tips === lo)) : null, bl = rnd(L.filter(p => p.w));
  before.forEach(p => { S.env[p.id] = { k: 'leer', x: S.cfg.opt.auf ? 'Kein Auftrag heute Nacht. Tu ruhig so, als hättest du einen.' : 'Heute Nacht liegt nichts für dich bereit.' }; });
  const F = S.force; if (F && get(S, F.id).alive) S.env[F.id] = { k: 'zwang', x: `Du musst morgen glaubhaft behaupten, die Rolle ${roleName(F.r, S.cfg.style)} zu haben. Gibst du dir keine Mühe, darf der Erzähler dich ausscheiden lassen.` };
  L.forEach(p => {
    if (S.env[p.id].k === 'zwang') return;
    if (p === who && an(S, 'tipps')) { p.tips++; S.env[p.id] = { k: 'tip', x: secret(S, !(S.cfg.opt.falsch && Math.random() < .25), p) }; }
    else if (p === bl && an(S, 'tipps')) S.env[p.id] = { k: 'bluff', x: secret(S, false, p) };
    else if (S.cfg.opt.auf && Math.random() < .75) { const x = mission(S, p); if (x) { S.env[p.id] = { k: 'auf', x }; p.log.push({ rd: S.round, x, ok: null }); } }
  });
  if (ser) { const t = get(S, ser.t), a = ser.q === 0 ? !!(wasW.has(t.id) || N.out[t.id]) : ser.q === 1 ? S.env[t.id].k === 'auf' : S.env[t.id].k === 'tip'; news(get(S, ser.p), S, `Wahrheitsserum für ${t.n}: „${SERUM[ser.q]}“ Antwort: ${a ? 'Ja.' : 'Nein.'}`); news(t, S, `Jemand hat dir Wahrheitsserum gegeben und erfahren: „${SERUM[ser.q]}“ ${a ? 'Ja.' : 'Nein.'}`); }
  S.st = 3; reset(S);
}
// Heimlich gebissen: Solange außer dem Urwolf noch ein anderer Wolf lebt, weiß das Rudel nichts vom neuen Wolf
const geheim = (S, p) => !!p.neu && p.w && S.P.some(q => q.alive && q.w && q !== p && !q.neu && q.r !== 'urwolf');
const rudel = S => live(S).filter(p => p.w && !geheim(S, p));
function turn(S, p, x, hold) {
  if (p.w) return; p.was = p.r; if (p.r !== 'kind') p.r = 'wolf'; p.w = true;
  const g = geheim(S, p), pk = g ? [] : rudel(S).filter(q => q !== p); if (p.neu && !g) p.nd = 1; const add = (q, t) => hold ? q.hold.push(t) : news(q, S, t);
  add(p, x); if (pk.length) add(p, `Dein Rudel: ${list(pk.map(q => q.n))}.`); pk.forEach(q => add(q, `${p.n} gehört jetzt zu eurem Rudel.`));
  if (p.love && get(S, p.love).alive) [p, get(S, p.love)].forEach(q => loveNews(S, q, hold));
}
function kill(S, p, cause, by) {
  if (!p.alive) return; p.alive = false; p.death = { rd: S.round, day: S.ph === 'day', cause, by: by || null }; S.fresh.push(p.id);
  if (p.w) S.wolfDied = true;
  const pow = !p.w && !S.powerless;
  if (pow && p.r === 'jaeger') S.shots.push(p.id);
  if (S.cap === p.id) { S.cap = null; S.succ = p.id; }
  if (p.r === 'engel' && S.round === 1) S.angel = true;
  if (pow && p.r === 'ritter' && cause === 'wolf') { const i = S.P.indexOf(p); for (let k = 1; k < S.P.length; k++) { const q = S.P[(i + k) % S.P.length]; if (q.alive && q.w) { S.rust = { id: q.id, rd: S.round, by: p.id }; break; } } }
  if (pow && p.r === 'alte' && ['dorf', 'gift', 'jaeger', 'zwang'].includes(cause)) { S.powerless = true; S.texts.push('Das Dorf hat den Alten auf dem Gewissen. Alle Dorfbewohner verlieren ihre Fähigkeiten.'); }
  if (p.love) kill(S, get(S, p.love), 'liebe', p.id);
  S.P.forEach(q => { if (q.alive && !q.w && q.r === 'kind' && q.model === p.id) turn(S, q, `Dein Vorbild ${p.n} ist nicht mehr da. Du bist jetzt ein Wolf.`, true); });
}

/* ---------- Tipps und Aufträge ---------- */
function clue(S) {
  const L = live(S), W = S.pest ? L.length ? [rnd(L)] : [] : L.filter(p => p.w); if (!W.length || L.length < 3) return null; const m = Math.max(2, Math.min(S.cfg.min, L.length - 1)), c = [];
  const old = x => S.clues.some(y => y.x === x), add = (g, A, x) => { if (A.length >= m && A.length < L.length && A.some(p => W.includes(p)) && !old(x)) (c[g] ||= []).push({ x, i: ids(A) }); };
  fragen(S.cfg.joker).forEach((f, g) => {
    const K = L.filter(p => p.an?.[f.k]?.length), A = f.o.map((_, i) => K.filter(p => p.an[f.k].includes(i))), t = x => `${f.s} Mindestens ein Wolf ${f.v} ${x}.`;
    if (f.k === 'joker') return ['Ja', 'Nein'].forEach((x, i) => add(g, A[i], `„${f.q}“ Mindestens ein Wolf hat mit ${x} geantwortet.`));
    f.o.forEach((o, i) => { if (!o[1] || !A[i].length) return; add(g, A[i], t(o[1])); add(g, K.filter(p => !A[i].includes(p)), t(o[2]));
      if (!f.m && A[i].length < m) for (let j = i + 1; j < f.o.length; j++) if (A[j].length && A[j].length < m) add(g, [...A[i], ...A[j]], t(o[1] + ' oder ' + f.o[j][1])); });
  });
  const G = c.filter(Boolean); let x;
  if (G.length && Math.random() < .8) x = rnd(rnd(G));
  else { const a = rnd(W), g = [a, ...shuf(L.filter(p => p !== a)).slice(0, m - 1)], q = S.P.filter(p => g.includes(p)); x = { x: `Unter diesen Personen ist mindestens ein Wolf: ${list(q.map(p => p.n))}.`, i: ids(q) }; }
  S.clues.push(x); return x;
}
function secret(S, truth, me) {
  const L = live(S).filter(p => p !== me), plain = L.filter(p => p.r === 'dorf' && !p.w), odd = L.filter(p => !plain.includes(p));
  if (truth && odd.length) { const a = rnd(odd), g = shuf([a, ...shuf(L.filter(p => p !== a)).slice(0, 2)]); return `${listO(g.map(p => p.n))} ist nicht, was er oder sie scheint: Mindestens eine Person davon ist kein einfacher Dorfbewohner.`; }
  if (plain.length >= 3) return `${listO(shuf(plain).slice(0, 3).map(p => p.n))} ist nicht, was er oder sie scheint: Mindestens eine Person davon ist kein einfacher Dorfbewohner.`;
  const g = shuf(L.filter(p => !p.w)).slice(0, 3); return g.length > 1 ? `Unter ${list(g.map(p => p.n))} ist mindestens ein Wolf.` : 'Heute Nacht war es zu dunkel, um etwas zu erkennen.';
}
function mission(S, p) {
  const o = shuf(live(S).filter(q => q !== p)); if (o.length < 2) return null; const free = TX.auftrag.filter((_, i) => !p.used.includes(i)); if (!free.length) return null; const t = rnd(free); p.used.push(TX.auftrag.indexOf(t));
  return t.replaceAll('{a}', o[0].n).replaceAll('{b}', o[1].n);
}

/* ---------- Geister: Wetten und Spuk ---------- */
const SPUK = ['fluestern', 'zeigen', 'wolf', 'siezen', 'fragen', 'kurz'];
const offen = S => { const d = S.ph === 'day'; return { d: an(S, 'wette') && d && ['dawn', 'elect', 'talk'].includes(S.sub), n: an(S, 'wette') && d, s: an(S, 'spuk') && !!S.ghost.so?.length && (S.ph === 'night' || (d && S.sub === 'dusk')) }; };
// Gewertet wird nur, was das ganze Dorf sieht. So verrät eine Wette nie etwas.
function werten(S, k, hit) { for (const id in S.ghost.tips || {}) { const t = S.ghost.tips[id], p = get(S, id); if (t[k] && hit.length && p) { p.or ||= [0, 0]; p.or[1]++; if (hit.includes(t[k])) p.or[0]++; } t[k] = null; } }
function ghostAct(S, p, m) {
  const G = S.ghost; if (!G || p.alive || S.hid.includes(p.id) || !['night', 'day'].includes(S.ph)) return; if (!offen(S)[m.k]) err('Dafür ist es gerade zu spät.');
  if (m.k === 's') { if (G.so.includes(m.x)) G.sv[p.id] = m.x; return; }
  if (!get(S, m.x)?.alive) return; const t = (G.tips ||= {})[p.id] ||= {}; t[m.k] = t[m.k] === m.x ? null : m.x;
}
function spuken(S) {
  const G = S.ghost, n = {}; Object.values(G.sv || {}).forEach(x => n[x] = (n[x] || 0) + 1); const m = Math.max(0, ...Object.values(n)), x = an(S, 'spuk') && m ? rnd(Object.keys(n).filter(k => n[k] === m)) : null;
  G.spuk = x === 'ruhe' ? null : x; G.last = G.spuk || G.last; G.sv = {}; G.so = [];
}

/* ---------- Anonyme Zettel ---------- */
export const ZETTEL = { w3: [3, 'Unter {x} ist mindestens ein Wolf.'], k3: [3, 'Unter {x} ist kein Wolf.'], w1: [1, 'Ich halte {x} für einen Wolf.'], g1: [1, '{x} kann man vertrauen.'], l1: [1, '{x} sagt nicht die Wahrheit.'], p2: [2, '{x} gehören zusammen.'] };
const zetOk = (S, p) => an(S, 'zettel') && p.alive && !S.hid.includes(p.id) && !p.zet && ['night', 'day'].includes(S.ph);
function zettel(S, p, m) {
  if (!zetOk(S, p)) err('Du kannst gerade keinen Zettel schreiben.'); const Z = Object.hasOwn(ZETTEL, m.k) && ZETTEL[m.k], x = [...new Set(Array.isArray(m.x) ? m.x : [])].filter(i => seen(S).some(q => q.id === i)); if (!Z) err('Bitte wähle einen Satz.'); if (x.length !== Z[0]) err(Z[0] > 1 ? `Bitte wähle ${Z[0]} Personen.` : 'Bitte wähle eine Person.');
  p.zet = 1; (S.zet ||= []).push(Z[1].replace('{x}', list(S.P.filter(q => x.includes(q.id)).map(q => q.n))));
}

/* ---------- Tag ---------- */
function dawn(S) {
  S.ph = 'day'; S.sub = 'dawn'; reset(S); S.hid = []; release(S); werten(S, 'n', S.fresh); spuken(S);
  const n = S.fresh.length, f = S.fresh.map(x => get(S, x));
  const lov = f.some(p => p.death.cause === 'liebe');
  S.say = n === 0 ? say(S, 'none') : lov ? say(S, 'lovers', { a: f.find(p => p.death.cause !== 'liebe').n, b: f.find(p => p.death.cause === 'liebe').n }) : n === 1 ? say(S, 'dead', { a: f[0].n }) : say(S, 'many', { a: list(f.map(p => p.n)), n });
  if (lov && n > 2) S.texts.push(`Insgesamt fehlen heute ${list(f.map(p => p.n))}.`);
  S.quip = S.round === 1 && n === 1 ? say(S, 'q_first', { a: f[0].n }) : n > 1 ? say(S, 'q_many') : n === 0 ? say(S, 'q_none') : null;
  const nw = f.find(p => p.book.length); S.book = nw ? { n: nw.n, x: nw.book } : null;
  const b = S.P.find(p => p.alive && p.r === 'baer' && !p.w); if (b && !S.powerless && live(S).length > 2) { const g = ring(S, b); S.bear = g[0].w || g[2].w; if (S.bear) S.texts.push(say(S, 'bear')); }
  if (S.brief && !get(S, S.brief).alive) S.brief = null;
  S.clue = an(S, 'spur') ? clue(S) : null; for (const k of ['sus', 'trust']) S[k] = (S[k] || []).filter(x => get(S, x).alive);
  (S.chron ||= []).push({ rd: S.round, clue: S.clue?.x || null, brief: S.brief, bear: S.bear, book: S.book, spuk: S.ghost.spuk, zet: S.zettel = shuf(S.zet || []) }); S.zet = [];
}
const reden = S => { if (an(S, 'alibi') && S.round === 1 && !S.ali && S.P.some(p => p.ali)) { S.sub = 'alibi'; reset(S); S.say = S.quip = null; } else talk(S); };
function talk(S) { S.sub = 'talk'; const o = S.cfg.opt, e = [], sp = S.ghost.spuk; if (sp) { S.ev = S.quip = S.say = null; return timer(S, sp === 'kurz' ? Math.min(120, S.cfg.disc) : S.cfg.disc, false); } if (o.nebel) e.push('nebel'); S.ev = e.length && Math.random() < .35 ? rnd(e) : null; timer(S, S.cfg.disc, false); S.quip = null; S.say = null; }
/* Bürgen statt anklagen: reihum nimmt jeder jemanden in Schutz, bis zwei übrig sind */
function buergenStart(S) { const L = live(S), i = Math.floor(Math.random() * L.length), o = [...L.slice(i), ...L.slice(0, i)].filter(p => !p.depp); S.tm = null; reset(S); S.acc = []; if (L.length < 4 || o.length < 2) { S.bu = null; S.sub = S.cfg.opt.kurz ? 'vote' : 'accuse'; return; } S.bu = { o: ids(o), i: 0, u: ids(L), l: [] }; S.sub = 'buerge'; }
function buergen(S, p, t) {
  const B = S.bu, b = t === S.brief; B.l.push({ f: p.id, t, b: b ? 1 : 0 }); if (b) S.brief = null; else B.u = B.u.filter(x => x !== t); B.i++; const C = S.chron?.at(-1); if (C) C.bu = B.l;
  if (B.u.length > 2) return; S.acc = shuf(B.u); reset(S); if (S.cfg.opt.kurz) S.sub = 'vote'; else { S.sub = 'defend'; S.di = 0; timer(S, 30, true); }
}
/* Geisterbefragung: Der erste Tote kennt die Wahrheit und antwortet nur mit Ja oder Nein */
const nah = (S, id) => { const i = S.P.findIndex(p => p.id === id), n = S.P.length, f = d => { for (let k = 1; k < n; k++) { const q = S.P[(i + d * k + n * k) % n]; if (q.alive) return q; } }; return [f(1), f(-1)].filter(Boolean); };
export const FRAGE = {
  neben: ['Sitzt gerade ein Wolf neben deinem Platz?', S => nah(S, S.ask.id).some(q => q.w)],
  paar: ['Sitzen zwei lebende Wölfe direkt nebeneinander?', S => { const L = live(S); return L.some((q, i) => q.w && L[(i + 1) % L.length].w && L.length > 1); }],
  zwei: ['Leben noch mindestens zwei Wölfe?', S => live(S).filter(q => q.w).length > 1],
  opfer: ['Saß neben dem letzten Toten der Nacht ein Wolf?', S => { const d = S.P.filter(q => q.death && !q.death.day).sort((a, b) => b.death.rd - a.death.rd)[0]; return !!d && nah(S, d.id).some(q => q.w); }],
  hilfe: ['Lebt noch jemand, der nachts für das Dorf aufwacht?', S => !S.powerless && live(S).some(q => !q.w && !R[q.r].day && !R[q.r].solo && q.r !== 'hund')],
  rettung: ['Wurde letzte Nacht jemand gerettet?', S => !!S.retter],
  liebe: ['Lebt in diesem Dorf ein Liebespaar?', S => live(S).some(q => q.love && get(S, q.love).alive)],
};
const ersterTote = S => S.P.filter(q => q.death).sort((a, b) => a.death.rd - b.death.rd || a.death.day - b.death.day)[0];
const kannFragen = S => S.cfg.opt.frage && !S.asked && S.ph === 'day' && S.sub === 'talk' && S.round > 1 && !!ersterTote(S);
function antwort(S, x) { const A = S.ask; if (!A?.q || A.a != null) return; A.a = x ? 1 : 0; const C = S.chron?.at(-1); if (C) C.ask = { id: A.id, q: FRAGE[A.q][0], a: A.a }; }

function count(S) {
  // „Niemand“ ('-') ist eine Wahl wie jede andere. Eine Enthaltung zählt dagegen gar nicht
  each(S, (p, f) => { if (f.nie && !f.x[0]) f.x = ['-']; });
  const w = p => p.id === S.cap ? 2 : 1, c = tally(S, 'x', w), b = [];
  each(S, (p, f) => { b.push({ f: p.id, t: f.x[0] || null, w: w(p) }); if (f.x[0] && f.x[0] !== '-') S.vl.push({ f: p.id, t: f.x[0], w: get(S, f.x[0]).w }); });
  const B = S.brief; if (B && get(S, B).alive && wahl(S).includes(B) && !S.zwei && b.some(x => x.t)) { b.push({ f: null, t: B, w: 2 }); c.n[B] = (c.n[B] || 0) + 2; c.m = Math.max(...Object.values(c.n)); c.top = Object.keys(c.n).filter(t => c.n[t] === c.m); }
  let t = c.top.length === 1 ? c.top[0] : null; const tie = c.top.length > 1; if (tie && S.cap) { const x = S.A[S.cap]?.x?.[0]; if (c.top.includes(x)) t = x; }
  const nie = t === '-'; if (nie) t = null;
  S.res = { b: shuf(b), n: c.n, t, tie: tie && !nie, nie, at: Date.now() }; const v = Object.values(c.n).sort((a, z) => z - a), all = b.filter(x => x.t && x.f).length;
  S.quip = nie ? null : tie && !t ? say(S, 'q_tie') : !v.length ? null : v.length === 1 && all > 3 ? say(S, 'q_all') : v.length > 1 && v[0] - v[1] === 1 ? say(S, 'q_close') : null;
  S.sub = 'count'; reset(S); S.tm = null;
}
function dusk(S, id, cause) {
  const C = S.chron?.at(-1); if (C && cause === 'dorf' || C && !id && S.res) C[S.zwei ? 'v2' : 'v'] = !S.res ? null : S.ev === 'nebel' ? { fog: 1 } : { b: S.res.b };
  S.sub = 'dusk'; S.fresh = []; S.spared = null; S.tm = null; reset(S); S.texts = []; werten(S, 'd', id && cause === 'dorf' ? [id] : []);
  if (!S.zwei) S.ghost.sv = {}, S.ghost.so = [...shuf(SPUK.filter(x => x !== S.ghost.last && (x !== 'kurz' || S.cfg.disc > 120))).slice(0, 3), 'ruhe'];
  if (!id) { S.say = say(S, 'nobody'); S.quip = null; return; }
  if (cause === 'dorf' && get(S, id).r === 'depp' && !get(S, id).depp && !S.powerless) { const d = get(S, id); d.depp = 1; if (S.cap === id) S.cap = null; S.spared = id; if (C) C.depp = id; S.say = S.quip = null; S.texts.push(`${d.n} ist der Dorftrottel. Das Dorf lässt ihn laufen, aber abstimmen darf er nie wieder.`); return; }
  const p = get(S, id), alt = p.r === 'alte' && !p.w && !S.powerless, w = p.w; kill(S, p, cause, null);
  if (!an(S, 'tot')) { S.say = S.quip = null; return release(S); }
  S.say = say(S, w ? 'wolfout' : 'innocent', { a: p.n }); S.quip = alt ? say(S, 'q_old') : say(S, w ? 'q_wolf' : 'q_inno'); release(S);
}

/* ---------- Sieg ---------- */
export function winner(S) {
  if (S.angel) return 'engel'; const L = live(S); if (!L.length) return 'niemand'; if (S.pest) return L.length <= 3 ? 'pest' : null;
  const mx = mixed(S); if (mx) { return L.length === 2 ? 'paar' : null; }
  const fl = L.find(p => p.r === 'floete' && !p.w); if (fl && L.length > 1 && L.every(p => p === fl || p.charm)) return 'floete'; if (fl && L.length === 1) return 'floete';
  const W = L.filter(p => p.w), wh = L.find(p => p.r === 'weiss');
  if (wh) return L.length <= 2 ? 'weiss' : null;
  if (!W.length) return 'dorf'; if (W.length * 2 >= L.length) return 'wolf'; return null;
}
function finish(S, w) {
  S.ph = 'end'; S.sub = ''; S.won = w; S.tm = null; S.hid = []; S.say = say(S, 'win_' + w); S.quip = null; reset(S);
  const cnt = (a, f) => a.filter(f).length, T = [], best = (n, d, L, sc, min = 0.01) => { const x = L.map(p => [p, sc(p)]).filter(y => y[1] >= min).sort((a, b) => b[1] - a[1])[0]; if (x) T.push({ t: n, id: x[0].id, d: d(x[1]) }); };
  const nights = p => p.death ? Math.max(1, p.death.rd - (p.death.day ? 0 : 1)) : S.round, sus = p => cnt(S.sl, s => s.t === p.id) + cnt(S.vl, v => v.t === p.id);
  if (S.sl.length + S.vl.length) best('Bester Lügner', () => 'Als Wolf kaum verdächtigt', S.P.filter(p => R[p.r0].w), p => 100 - sus(p) / nights(p));
  best('Ewiger Sündenbock', x => `Unschuldig und ${x}-mal verdächtigt`, S.P.filter(p => !p.w && !p.was), sus);
  best('Spürnase', x => `${Math.round(x * 100)} % der Stimmen trafen Wölfe`, S.P.filter(p => !p.w && cnt(S.vl, v => v.f === p.id) >= 2), p => cnt(S.vl, v => v.f === p.id && v.w) / cnt(S.vl, v => v.f === p.id));
  best('Fähnchen im Wind', x => `${x}-mal den Verdacht gewechselt`, S.P, p => { const a = S.sl.filter(s => s.f === p.id); return a.filter((s, i) => i && a[i - 1].t !== s.t).length; }, 1);
  best('Bester Schauspieler', x => `${x} ${x === 1 ? 'Auftrag' : 'Aufträge'} geschafft`, S.P, p => cnt(p.log, l => l.ok), 1);
  best('Pokerface', x => `${x}-mal als bester Lügner genannt`, S.P, p => cnt(S.ll, x => x === p.id), 1);
  const O = S.P.filter(p => p.or?.[0]).sort((a, b) => b.or[0] - a.or[0] || a.or[1] - b.or[1])[0]; if (O) T.push({ t: 'Bestes Orakel', id: O.id, d: `${O.or[0]} von ${O.or[1]} Geisterwetten richtig` });
  S.titles = T; S.stat = Object.fromEntries(S.P.map(p => [p.id, { sus: sus(p), st: cnt(S.vl, v => v.f === p.id), tr: cnt(S.vl, v => v.f === p.id && v.w), auf: cnt(p.log, l => l.ok), aufg: p.log.length, n: p.death ? nights(p) : S.round }]));
}
const CAUSE = { pest: ['an der Schwarzen Pest gestorben', 'krank geworden und abgereist'], wolf: ['gefressen', 'verschwunden'], besuch: ['zur falschen Zeit bei {b}', 'zur falschen Zeit bei {b}'], gift: ['vergiftet von {b}', 'von {b} in Tiefschlaf versetzt'], weiss: ['vom Weißen Werwolf {b} getötet', 'vom Weißen Werwolf {b} verjagt'], rost: ['an der rostigen Klinge von {b}', 'an der rostigen Klinge von {b}'], dorf: ['vom Dorf hingerichtet', 'vom Dorf verbannt'], jaeger: ['vom letzten Schuss von {b}', 'von {b} mitgenommen'], liebe: ['an gebrochenem Herzen, wegen {b}', 'aus Liebe zu {b} gegangen'], zwang: ['weil die Rolle nicht überzeugte', 'weil die Rolle nicht überzeugte'] };
export const deathText = (S, p) => p.death ? `${p.death.day ? 'Tag' : 'Nacht'} ${p.death.rd}: ${CAUSE[p.death.cause][fam(S) ? 1 : 0].replace('{b}', nm(S, p.death.by))}` : 'Hat überlebt';

/* ---------- Aktionen ---------- */
function next(S, force) {
  if (S.ph === 'lobby') return lobbyDone(S, force);
  if (S.ph === 'check') { if (waiting(S).length && !force) err('Es haben noch nicht alle bestätigt.'); return start(S); }
  if (S.ph === 'roles') { if (waiting(S).length && !force) err('Es haben noch nicht alle ihre Karte bestätigt.'); return night(S); }
  if (S.ph === 'night') { if (S.st < 4) { if (!force) err('Es fehlen noch Antworten.'); if (S.st === 1) autoWolves(S); closeStep(S); return advance(S); } return dawn(S); }
  if (S.ph === 'end') { S.ph = 'credits'; return; }
  if (S.ph !== 'day') return;
  if (S.shots.length) { if (!force) err('Der Jäger muss noch schießen.'); S.shots.shift(); return; }
  if (S.succ) { if (!force) err('Der Hauptmann muss noch einen Nachfolger ernennen.'); const L = live(S); S.succ = null; S.cap = L.length ? rnd(L).id : null; return; }
  if (['dawn', 'dusk'].includes(S.sub)) { const w = winner(S); if (w) return finish(S, w); }
  if (S.sub === 'dusk' && S.richt) { S.richt = false; S.zwei = true; S.bu = null; S.acc = []; S.res = null; S.texts = []; S.fresh = []; S.sub = 'vote'; S.say = S.quip = null; return reset(S); }
  switch (S.sub) {
    case 'dawn': if (S.cfg.opt.hauptmann && S.round === 1 && !S.cap) { S.sub = 'elect'; reset(S); S.say = null; S.quip = null; } else reden(S); return;
    case 'talk': S.ask = S.ask?.a != null ? S.ask : null; if (S.cfg.opt.buerge) return buergenStart(S); S.sub = S.cfg.opt.kurz ? 'vote' : 'accuse'; S.tm = null; reset(S); return;
    case 'elect': case 'alibi': case 'accuse': case 'vote': if (waiting(S).length && !force) err('Es fehlen noch Stimmen.'); return closeStep(S);
    case 'buerge': if (!force) err('Es wird noch gebürgt.'); { const p = get(S, S.bu.o[S.bu.i % S.bu.o.length]); return buergen(S, p, rnd(S.bu.u.filter(x => x !== p.id))); }
    case 'defend': if (++S.di < S.acc.length) timer(S, 30, true); else { S.sub = 'vote'; S.tm = null; reset(S); } return;
    case 'count': return dusk(S, S.res.t, 'dorf');
    case 'dusk': return night(S);
  }
}
const autoWolves = S => { for (const id in S.draft) if (!S.done[id]) { const p = get(S, id), t = task(S, p), f = t?.f.find(x => x.k === 'kill'); if (f && f.opts.includes(S.draft[id])) S.A[id] = { ...(S.A[id] || {}), kill: [S.draft[id]] }; } };

const richterDa = S => S.ph === 'day' && !S.zwei && !S.richt && !S.powerless && ['talk', 'buerge', 'accuse', 'defend', 'vote', 'count', 'dusk'].includes(S.sub) ? S.P.find(p => p.alive && p.r === 'richter' && !p.w && !p.used.includes('ri')) : null;
export function hostAct(S, m) {
  if (m.av) S.av = +m.av || 0; // Stand der App beim Erzähler: Neue Aufrufe kennt nur eine neue App
  switch (m.do) {
    case 'cfg': {
      const c = m.cfg || {}, C = S.cfg;
      if (['erwachsene', 'familie'].includes(c.style)) C.style = c.style; if (c.table && S.ph === 'lobby') { const pos = {}; for (const p of S.P) { const a = c.table.pos?.[p.id]; if (Array.isArray(a) && a.length === 2 && a.every(x => Number.isFinite(+x))) pos[p.id] = a.map(x => Math.round(Math.max(0, Math.min(100, +x)) * 10) / 10); } C.table = { form: ['rund', 'eck', 'frei'].includes(c.table.form) ? c.table.form : 'rund', pos }; }
      if (S.ph === 'lobby') { if (['handy', 'klassisch'].includes(c.play)) C.play = c.play; if (['hand', 'handy'].includes(c.vote)) C.vote = c.vote; } if (c.links) C.links = { day: String(c.links.day || '').slice(0, 200), night: String(c.links.night || '').slice(0, 200) }; if ('disc' in c) C.disc = +c.disc === 0 ? 0 : Math.max(30, Math.min(900, +c.disc || 180));
      if (c.min) C.min = Math.max(2, Math.min(8, +c.min || 4)); if (c.opt) for (const k in OPT0) if (k in c.opt) C.opt[k] = c.opt[k] ? 1 : 0;
      if (['empfohlen', 'gemischt', 'selbst'].includes(c.mode)) C.mode = c.mode; if ('wolves' in c) C.wolves = Math.max(0, Math.min(6, +c.wolves || 0)); if ('specials' in c) C.specials = c.specials == null ? null : Math.max(0, Math.min(16, +c.specials || 0));
      if (c.roles) { C.roles = {}; for (const k in c.roles) if (R[k] && +c.roles[k] > 0) C.roles[k] = Math.min(6, Math.floor(+c.roles[k])); }
      if (c.wish) { C.wish = {}; for (const k in c.wish) if (R[k] && !['wolf', 'dorf'].includes(k) && [1, -1].includes(+c.wish[k])) C.wish[k] = +c.wish[k]; }
      if (c.weights) for (const k in c.weights) if (R[k]) C.weights[k] = [0, 1, 2, 4, 9].includes(+c.weights[k]) ? +c.weights[k] : 2;
      if ('joker' in c && S.ph === 'lobby') { const x = String(c.joker || '').replace(/[<>]/g, '').trim().slice(0, 80); if (x !== C.joker) { C.joker = x; S.P.forEach(p => p.an && delete p.an.joker); } } return;
    }
    case 'order': if (S.ph !== 'lobby') return; if (Array.isArray(m.ids)) S.P.sort((a, b) => m.ids.indexOf(a.id) - m.ids.indexOf(b.id)); return;
    case 'kick': if (S.ph !== 'lobby') err('Das geht nur vor dem Start.'); S.P = S.P.filter(p => p.id !== m.id); return;
    case 'addp': { if (S.ph !== 'lobby') err('Das geht nur vor dem Start.'); const p = join(S, m, null); p.man = 1; return; }
    case 'for': { const p = get(S, m.id); if (p && (p.man || hv(S))) submit(S, p, m.key, m.f); return; }
    case 'hand': {
      if (!hv(S) || S.ph !== 'day' || S.shots.length || S.succ) return; const x = [...new Set(m.x || [])].filter(i => get(S, i)?.alive && (S.sub !== 'vote' || wahl(S).includes(i)));
      if (S.sub === 'elect') { if (!x.length) err('Bitte tippe den Hauptmann an.'); S.cap = x[0]; reset(S); reden(S); }
      else if (S.sub === 'accuse') { S.acc = x.slice(0, 2); if (S.acc.length) { S.sub = 'defend'; S.di = 0; timer(S, 30, true); } else S.sub = 'vote'; }
      else if (S.sub === 'vote') { S.res = null; dusk(S, x[0] || null, 'dorf'); } return;
    }
    case 'swap': {
      if (!['lobby', 'end', 'credits'].includes(S.ph)) err('Den Erzähler könnt ihr nur zwischen zwei Runden wechseln.'); const p = get(S, m.id); if (!p?.tok) err('Diese Person braucht ein eigenes Handy.');
      if (S.ph !== 'lobby') hostAct(S, { do: 'again' }); const q = get(S, m.id), old = S.host, n = cleanName(m.n); if (!n) err('Bitte gib deinen Namen ein.'); if (S.P.some(x => x !== q && x.n.toLowerCase() === n.toLowerCase())) err('Diesen Namen gibt es schon.');
      S.P.splice(S.P.indexOf(q), 1, { id: 'p' + (++S.seq), tok: old, n, an: {}, ph: 0 }); const ps = S.cfg.table?.pos; if (ps?.[q.id]) ps['p' + S.seq] = ps[q.id]; S.host = q.tok; S.claims = []; return;
    }
    case 'geist': { const p = get(S, m.id); if (p?.man) ghostAct(S, p, m); return; }
    case 'frage': {
      if (m.k === 'start') { if (!kannFragen(S)) err('Die Geisterbefragung geht einmal pro Spiel, ab Tag 2 in der Diskussion.'); S.ask = { id: ersterTote(S).id, qs: shuf(Object.keys(FRAGE)).slice(0, 3), q: null, a: null }; return; }
      if (m.k === 'ab') { if (S.ask && !S.ask.q) S.ask = null; return; }
      if (!S.ask) return; if (!S.ask.q) { if (S.ask.qs.includes(m.k)) { S.ask.q = m.k; S.asked = true; } return; }
      if (m.k === 'ans') antwort(S, m.x); return;
    }
    case 'richter': { const p = richterDa(S); if (p) { S.richt = true; p.used.push('ri'); } return; }
    case 'pest': if (S.pest && ['night', 'day'].includes(S.ph)) finish(S, 'heilung'); return;
    case 'call': return doCall(S, m.key, m.f);
    case 'next': return next(S, false);
    case 'force': return next(S, true);
    case 'time': if (!S.tm) return; { const l = S.tm.end ? Math.max(0, (S.tm.end - Date.now()) / 1000) : S.tm.left; if (m.x === 'go') S.tm = S.tm.end ? { end: null, left: l } : { end: Date.now() + l * 1000, left: l }; else S.tm = S.tm.end ? { end: S.tm.end + 60000, left: l + 60 } : { end: null, left: l + 60 }; } return;
    case 'skip': if (S.ph === 'day' && ['talk', 'buerge', 'accuse', 'defend', 'vote'].includes(S.sub) && !S.shots.length) dusk(S, null); return;
    case 'doom': if (S.ph === 'day' && S.force && get(S, S.force.id).alive && ['talk', 'buerge', 'accuse', 'defend', 'vote'].includes(S.sub)) { const id = S.force.id; S.force = null; dusk(S, id, 'zwang'); } return;
    case 'word': { const w = S.ghost?.props[m.id]; if (w) w.ok = m.ok ? 1 : -1; return; }
    case 'draw': { const a = Object.values(S.ghost?.props || {}).filter(w => w.ok === 1); if (S.ph !== 'day' || S.ghost.used || !a.length) err('Es gibt noch kein freigegebenes Wort.'); S.ghost.used = true; S.ghost.word = rnd(a).w; const C = S.chron?.at(-1); if (C) C.word = S.ghost.word; return; }
    case 'claim': { const c = S.claims.find(c => c.id === m.id && c.k === m.k); if (c && m.ok) Object.assign(get(S, c.id), { tok: c.tok, bot: 0, man: 0 }); S.claims = S.claims.filter(x => x !== c); return; }
    case 'duck': S.duck = !!m.on; return;
    case 'quip': S.quip = say(S, m.x === 'joke' ? 'joke' : m.x === 'long' ? 'q_long' : 'q_silent'); return;
    case 'again': S.P = S.P.map(p => ({ id: p.id, tok: p.tok, bot: p.bot, man: p.man, n: p.n, an: p.an, ph: p.ph })); S.ph = 'lobby'; S.sub = ''; S.round = 0; S.won = null; S.done = {}; S.hid = []; S.say = null; S.quip = null; return;
  }
  err('Unbekannte Aktion.');
}
export function join(S, m, tok) {
  const n = cleanName(m.n); if (!n) err('Bitte gib einen Namen ein.'); const same = S.P.find(p => p.n.toLowerCase() === n.toLowerCase());
  if (S.ph !== 'lobby') { if (!same) err('Das Spiel läuft schon. Gib deinen bisherigen Namen ein, um zurückzukommen.'); if (!S.claims.some(c => c.tok === tok)) S.claims = [...S.claims, { id: same.id, k: Math.random().toString(36).slice(2, 8), tok, n: same.n }].slice(-6); return null; }
  if (same) err('Diesen Namen gibt es schon.'); if (S.P.length >= 20) err('Das Spiel ist voll.');
  const p = { id: 'p' + (++S.seq), tok, n, an: {}, ph: 0 }; S.P.push(p); return p;
}
export function playerAct(S, p, m) {
  switch (m.do) {
    case 'me': if (!['lobby', 'check'].includes(S.ph)) return; if (m.an) setAn(S, p, m.an); if (m.n && S.ph === 'lobby') { const n = cleanName(m.n); if (n && !S.P.some(q => q !== p && q.n.toLowerCase() === n.toLowerCase())) p.n = n; } return;
    case 'checked': if (S.ph === 'check') { S.done[p.id] = 1; delete S.flags[p.id]; } return;
    case 'flag': if (S.ph === 'check' && m.id !== p.id && get(S, m.id)) { S.flags[m.id] = 1; delete S.done[m.id]; } return;
    case 'leave': if (S.ph === 'lobby') S.P = S.P.filter(q => q !== p); return;
    case 'geist': return ghostAct(S, p, m);
    case 'zettel': return zettel(S, p, m);
    case 'richter': if (richterDa(S) !== p) err('Das geht gerade nicht.'); S.richt = true; p.used.push('ri'); return;
    case 'antwort': if (S.ask?.id === p.id) antwort(S, m.x); return;
    case 'act': return submit(S, p, m.key, m.f);
    case 'draft': if (S.ph === 'night' && S.st === 1 && p.w && !geheim(S, p) && p.alive && get(S, m.id) && (!get(S, m.id).w || geheim(S, get(S, m.id)))) S.draft[p.id] = m.id; return;
    case 'redo': if (S.ph === 'night' && S.st < 3 && S.done[p.id]) { delete S.done[p.id]; delete S.A[p.id]; } return;
    case 'word': {
      if (!S.ghost || !an(S, 'geist') || p.alive || S.hid.includes(p.id) || S.ghost.used || !['night', 'day'].includes(S.ph)) return; const w = String(m.w || '').trim();
      if (!/^[\p{L}\d-]{2,20}$/u.test(w)) err('Bitte nur ein einziges Wort.'); const l = w.toLowerCase(); if (S.P.some(q => q.n.toLowerCase() === l) || Object.values(R).some(r => [r.n, r.f].some(x => x && x.toLowerCase().split(' ').includes(l) && l.length > 3)) || l === 'wolf') err('Namen und Rollen sind verboten.');
      S.ghost.props[p.id] = { w, ok: 0 }; return;
    }
    case 'claim': { const l = p.log?.[m.i]; if (['end', 'credits'].includes(S.ph) && l && l.ok === null) l.ok = !!m.ok; return; }
  }
  err('Unbekannte Aktion.');
}

/* ---------- Ansichten: hier wird entschieden, wer was sehen darf ---------- */
export function view(S, who, p) {
  const over = ['end', 'credits'].includes(S.ph), run = !['lobby', 'check'].includes(S.ph), st = S.cfg.style, host = who === 'host';
  const nightHid = S.ph === 'night' ? S.hid : [];
  const V = {
    v: S.v, now: Date.now(), code: S.code, who, ph: S.ph, st: S.st, sub: S.sub, round: S.round, style: st, story: !!S.cfg.opt.story, spur: an(S, 'spur'), tot: an(S, 'tot'), hv: hv(S), joker: S.cfg.joker || '', kl: kl(S), duck: !!S.duck, tm: S.tm,
    P: S.P.map(q => { const dead = run && !q.alive && !nightHid.includes(q.id), o = { id: q.id, n: q.n, ph: q.ph || 0, alive: !dead, bot: q.bot ? 1 : 0, man: q.man ? 1 : 0 }; if (run && q.depp) o.depp = 1; if (over || (dead && (host || an(S, 'tot')))) { o.r = q.r; o.was = q.was; o.w = q.w; } if (over) { o.r0 = q.r0; o.end = deathText(S, q); o.log = q.log; o.love = q.love; } if (S.ph === 'lobby' || S.ph === 'check' || host) o.an = q.an; return o; }),
    cap: S.ph === 'night' && S.succ ? S.succ : S.cap, n: S.ph === 'check' || (run && !over) ? { wait: waiting(S).length, all: run && S.ph !== 'roles' ? seen(S).length : S.P.length } : null,
  };
  if (S.ph === 'day') Object.assign(V, { fresh: S.fresh, clue: S.clue?.x || null, texts: S.texts, book: S.sub === 'dawn' && (host || an(S, 'tot')) ? S.book : null, bear: S.sub === 'dawn' && S.bear, sus: S.sub === 'dawn' ? S.sus : null, trust: S.sub === 'dawn' ? S.trust : null, acc: S.acc, di: S.di, ev: S.ev, said: S.sub === 'dawn' ? null : S.said, word: S.ghost.word, spuk: S.ghost.spuk || null, zettel: S.zettel || [], ali: S.round === 1 ? S.ali : null, shot: S.shots[0] || null, succ: S.succ, brief: S.brief || null, spared: S.spared || null, zwei: !!S.zwei, bu: S.sub === 'buerge' ? { l: S.bu.l, u: S.bu.u, w: S.bu.o[S.bu.i % S.bu.o.length] } : null, ask: S.ask?.q ? { id: S.ask.id, q: FRAGE[S.ask.q][0], a: S.ask.a } : null });
  if (S.ph === 'day' && ['count', 'dusk'].includes(S.sub) && S.res) V.res = S.ev === 'nebel' ? { t: S.res.t, tie: S.res.tie, nie: S.res.nie, at: S.res.at, fog: 1 } : S.res;
  if (run && an(S, 'chronik')) { const tote = (rd, day) => S.P.filter(q => q.death && !nightHid.includes(q.id) && q.death.rd === rd && q.death.day === day).map(q => q.id); V.chr = (S.chron || []).map(c => ({ ...c, book: over || host || an(S, 'tot') ? c.book : null, nt: tote(c.rd, false), tg: tote(c.rd, true) })); }
  if (over) { V.pest = S.pest; V.won = S.won; V.titles = S.titles; V.stat = S.stat; }
  if (who === 'board' || host) { V.say = S.ph === 'night' || S.ph === 'roles' ? (host ? S.say : S.ph === 'roles' ? S.say : null) : S.say; V.quip = S.quip; }
  if (host) {
    V.cfg = S.cfg; V.claims = S.claims.map(c => ({ id: c.id, k: c.k, n: c.n })); V.waitFor = V.n ? waiting(S).map(q => q.id) : []; V.flags = S.flags;
    if (kl(S) && S.ph === 'night') { const c = calls(S); V.call = c[0] || null; V.left = c.slice(1).map(x => x.r); V.dazu = S.P.filter(q => q.alive && q.nd === S.round && S.round > 1).map(q => q.id); V.vic = S.opfer; if (S.st === 2) V.outs = S.P.filter(q => q.w || S.N.out[q.id] || S.A[q.id]?.heal || S.A[q.id]?.gift?.length || S.A[q.id]?.ser?.length || (S.round === 1 && q.r0 === 'amor')).map(q => q.id); V.frame = Object.values(S.A).find(f => f.fr?.length)?.fr[0] || null; V.tell = S.P.filter(q => q.alive || S.hid.includes(q.id)).flatMap(q => q.news.filter(x => x.rd === S.round).map(x => ({ id: q.id, x: x.x }))); }
    if (run) { V.pest = S.pest; V.kf = !!kannFragen(S) && !S.ask; V.fr = S.ask && !S.ask.q ? S.ask.qs.map(k => [k, FRAGE[k][0]]) : null; if (S.ask?.q && S.ask.a == null) V.wahr = FRAGE[S.ask.q][1](S) ? 1 : 0; const ri = richterDa(S); V.ri = ri && (ri.man || hv(S)) ? ri.id : null; V.richt = S.richt; V.sec = Object.fromEntries(S.P.map(q => [q.id, { r: q.r, was: q.was, w: q.w, love: q.love, charm: q.charm, model: q.model, alive: q.alive, d: q.death ? deathText(S, q) : '', i: q.info, sis: q.r0 === 'schwester' ? 1 : 0 }])); V.force = S.force; const vi = S.ph === 'night' && S.st < 2 ? Object.entries(S.A).filter(x => x[1].visit?.length).map(x => ({ p: x[0], h: x[1].visit[0] }))[0] : S.N?.visit; V.schlaf = ['night', 'day'].includes(S.ph) ? vi || null : null; const mp = S.ph !== 'roles' && waiting(S).find(q => q.man || hv(S)); if (mp) V.mt = { id: mp.id, t: task(S, mp) }; if (hv(S) && S.ph === 'day' && !S.shots.length && !S.succ && ['elect', 'accuse', 'vote'].includes(S.sub)) V.hand = { f: [pick('x', '', S.sub === 'vote' ? wahl(S) : ids(live(S)), 0, S.sub === 'accuse' ? 2 : 1)] }; V.ghost = S.ghost; V.go = offen(S); V.env = S.env; V.hid = S.hid; V.powerless = S.powerless; if (S.ph === 'day') V.win = !S.shots.length && !S.succ && ['dawn', 'dusk'].includes(S.sub) ? winner(S) : null; }
  }
  if (p) {
    if (S.ph === 'check') { V.done = !!S.done[p.id]; V.flag = !!S.flags[p.id]; }
    V.me = { id: p.id, n: p.n, an: p.an || {}, ph: p.ph || 0, alive: !run || p.alive || nightHid.includes(p.id) };
    if (run) {
      Object.assign(V.me, { r: p.r, was: p.was, w: p.w, info: p.info, news: p.news.slice(-12), love: p.love, log: over ? p.log : null, model: p.model, charm: p.charm, zet: zetOk(S, p), richt: richterDa(S) === p }); if (S.ask?.id === p.id && S.ask.q && S.ask.a == null) V.me.wahr = FRAGE[S.ask.q][1](S) ? 1 : 0;
      V.task = task(S, p); V.done = !!S.done[p.id]; V.env = V.me.alive && ((S.ph === 'night' && S.st >= 3) || S.ph === 'day') ? S.env?.[p.id] || null : null;
      if (p.w && !geheim(S, p) && S.ph === 'night' && V.me.alive) { V.pack = S.P.filter(q => q.w && !geheim(S, q) && q !== p && seen(S).includes(q)).map(q => ({ id: q.id, x: S.st === 1 ? S.A[q.id]?.kill?.[0] || S.draft[q.id] || null : null, ok: !!S.done[q.id] })); }
      if (!V.me.alive) V.ghost = { on: an(S, 'geist'), can: an(S, 'geist') && !S.ghost.used && S.P.filter(q => !q.alive && !nightHid.includes(q.id)).length >= 2 && !over, mine: S.ghost.props[p.id] || null, used: S.ghost.used, wette: an(S, 'wette'), spuk: an(S, 'spuk'), go: over ? {} : offen(S), tip: S.ghost.tips?.[p.id] || {}, or: p.or || [0, 0], so: S.ghost.so || [], sv: S.ghost.sv?.[p.id] || null, sn: Object.values(S.ghost.sv || {}) };
    }
  }
  return V;
}
