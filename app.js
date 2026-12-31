import { API, KEY } from './config.js';
import { R, roleName, besetzung, sieht, ORTE, ZETTEL } from './engine.js';
import { RD, roleImg } from './rollen.js';
import { fragen, anzahl, MIN } from './fragen.js';
import * as T from './ton.js';
import { BILDER, ROLLEN, ROLLEN_FAMILIE } from './bilder.js';

const $ = s => document.querySelector(s), app = $('#app');
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('ww-' + k)); localStorage.setItem('ww-' + k, JSON.stringify(v)); } catch { return null; } };
const token = () => [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
const base = location.origin + location.pathname.replace(/index\.html$/, '');

let role = null, code = null, tok = null, V = null, off = 0, chan = null, busy = false, gone = false;
let sel = {}, selKey = '', ui = { roles: false, name: '', photo: null, an: null, kreis: (() => { try { return localStorage.getItem('ww-kreis') !== '0'; } catch { return true; } })() };

/* ---------- Verbindung ---------- */
async function api(m) {
  const r = await fetch(API + '/functions/v1/spiel', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ code, tok, av: 34, ...m }) });
  const j = await r.json().catch(() => ({ error: 'Keine Verbindung zum Server.' })); if (j.error) throw new Error(j.error); return j;
}
function toast(x) { const t = $('#toast'); t.textContent = x; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200); }
let syncing = false, again = false;
async function sync(force) {
  if (!code || gone) return; if (syncing) { again = true; return; } syncing = true;
  try { const j = await api({ a: 'view', board: role === 'board', since: force || !V ? undefined : V.v }); if (!j.same) take(j); else off = j.now - Date.now(); }
  catch (e) { if (/gibt es nicht mehr/.test(e.message)) closed(); else if (!V) { app.innerHTML = `<main><h1>Keine Verbindung</h1><p>${esc(e.message)}</p><div class="row"><button class="go" data-a="retry">Noch einmal</button><button data-a="home">Zum Start</button></div></main>`; } }
  syncing = false; if (again) { again = false; sync(); }
}
function take(j) { if (V && j.v < V.v && j.who === V.who) return; if (j.now) off = j.now - Date.now(); const o = V; V = j; if (o && o.ph !== 'lobby' && j.ph === 'lobby') { credStop(); } render(o); }
async function send(m) { if (busy) return false; busy = true; app.classList.add('busy'); try { take(await api(m)); return true; } catch (e) { toast(e.message); if (/gibt es nicht mehr/.test(e.message)) closed(); return false; } finally { busy = false; } }
function closed() { gone = true; T.stop(); clearLast(); app.innerHTML = '<main><h1>Das Spiel ist beendet</h1><p>Alle Fotos und Rollen dieses Spiels wurden gelöscht.</p><div><button class="go" data-a="home">Zum Start</button></div></main>'; }
let sb = null;
function connect() {
  history.replaceState(null, '', base + '?c=' + code + (role === 'board' ? '&t=1' : role === 'host' ? '&h=1' : ''));
  store('last', { code, role }); gone = false; V = null; sync(true);
  try { sb = sb || window.supabase.createClient(API, KEY, { auth: { persistSession: false } }); if (chan) sb.removeChannel(chan); chan = sb.channel('g:' + code).on('broadcast', { event: 'v' }, p => p.payload?.closed ? closed() : sync()).subscribe(); } catch { /* Abfrage im Takt reicht als Ersatz */ }
  navigator.wakeLock?.request('screen').catch(() => {});
}
const clearLast = () => { try { localStorage.removeItem('ww-last'); } catch { } };
setInterval(() => { if (!document.hidden) sync(); }, window.wwTakt || 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && code) { sync(); navigator.wakeLock?.request('screen').catch(() => {}); } });

/* ---------- Bilder ---------- */
const pics = {}, wantPic = new Set();
function photo(p, cls = 'ph') {
  const k = code + p.id + '-' + p.ph;
  if (p.ph && pics[k]) return `<img class="${cls}" src="${pics[k]}" alt="">`;
  if (p.ph && !wantPic.has(k)) { wantPic.add(k); api({ a: 'photo', id: p.id }).then(j => { if (j.data?.startsWith('data:image/jpeg')) { pics[k] = j.data; render(V); } }).catch(() => wantPic.delete(k)); }
  const h = [...p.n].reduce((a, c) => a + c.charCodeAt(0), 0) % 6, c = ['#8f3527', '#2f7a72', '#7b5a2a', '#4c4a86', '#3f6b3a', '#7a3c62'][h];
  return `<svg class="${cls}" viewBox="0 0 60 60" aria-hidden="true"><rect width="60" height="60" fill="${c}"/><path d="M30 12q13 2 12 18 9 14 8 30H10q-1-16 8-30Q17 14 30 12z" fill="#0b1f1b"/><text x="30" y="39" text-anchor="middle" font-size="17" font-weight="800" fill="#f1e6cc" font-family="Alegreya,sans-serif">${esc([...p.n][0]?.toUpperCase())}</text></svg>`;
}
const roof = ['#8f3527', '#5a4636', '#2f5d58', '#7b4a2a', '#4e3c5c'];
const house = i => `<svg viewBox="0 0 120 104" aria-hidden="true"><path d="M84 14h13v28H84z" fill="#4b3a30"/><path d="M18 46h84v58H18z" fill="#e3cfa8"/><path d="M70 46h32v58H70z" fill="#0002"/><path d="M18 50v54M102 50v54M18 101h84" stroke="#3a261b" stroke-width="5"/><path d="M6 52L${i % 2 ? 52 : 60} 6l54 46z" fill="${roof[i % 5]}"/><path d="M${i % 2 ? 52 : 60} 6l54 46H76z" fill="#0003"/></svg>`;
const scene = d => `<svg class="${d ? 'd' : 'n'}" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="g${+d}" x2="0" y2="1"><stop stop-color="${d ? '#d9745a' : '#061a1c'}"/><stop offset=".75" stop-color="${d ? '#f3c891' : '#1d5650'}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g${+d})"/><circle cx="${d ? 1050 : 1040}" cy="${d ? 330 : 200}" r="${d ? 74 : 80}" fill="${d ? '#fff0c4' : '#efe4ca'}"/>${d ? '<path d="M120 190q50-34 96-8 54-22 88 18H96q4-10 24-10zM620 120q40-26 78-6 44-16 70 14H600q4-8 20-8z" fill="#fff0c4" opacity=".55"/>' : '<circle cx="1014" cy="174" r="14" fill="#d8ccae"/><circle cx="1066" cy="224" r="20" fill="#d8ccae"/><circle cx="1054" cy="154" r="8" fill="#d8ccae"/>' + Array.from({ length: 46 }, (_, i) => `<circle cx="${(i * 197) % 1200}" cy="${(i * 83) % 400}" r="${1 + i % 3 * .7}" fill="#f1e6cc" opacity="${.35 + i % 4 * .18}"/>`).join('')}<path d="M0 470Q180 340 380 440T780 410t420 50v340H0z" fill="${d ? '#c07a5c' : '#17463f'}"/><path d="M0 560${Array.from({ length: 30 }, (_, i) => `l20-${74 + (i * 37) % 60} 20 ${74 + (i * 37) % 60}`).join('')}V800H0z" fill="${d ? '#6e5a42' : '#0f302b'}"/><path d="M0 610q300-90 620-34t580-30v254H0z" fill="${d ? '#6b7a45' : '#0c2621'}"/><path d="M0 700q360-60 700-14t500-20v134H0z" fill="${d ? '#55673b' : '#081a17'}"/></svg>`;
function buehne() {
  const falte = (x, w, n) => Array.from({ length: n }, (_, i) => `<path d="M${x + i * w} 0h${w}v690q-${w / 2} 26-${w} 0z" fill="${i % 2 ? '#8f2a22' : '#a8352a'}"/><path d="M${x + i * w + w * .7} 0h${w * .3}v694h-${w * .3}z" fill="#0002"/>`).join('');
  return `<svg class="t" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="sp" cx=".5" cy=".45" r=".6"><stop stop-color="#ffe9b0"/><stop offset=".6" stop-color="#d88a4a"/><stop offset="1" stop-color="#5b2a2c"/></radialGradient></defs><rect width="1200" height="800" fill="url(#sp)"/>
  <path d="M250 640V470l60-50 60 50v170zM820 640V450l75-62 75 62v190z" fill="#7a4334"/><path d="M236 476l74-64 74 64zM802 456l93-78 93 78z" fill="#4d2a2a"/><path d="M290 520h40v40h-40zM870 510h50v50h-50z" fill="#ffd879"/><circle cx="600" cy="250" r="74" fill="#fff4cf"/><path d="M600 60v116" stroke="#4d2a2a" stroke-width="4"/>
  <path d="M0 640h1200v160H0z" fill="#8a5a34"/><path d="M0 640h1200M0 676h1200M0 724h1200" stroke="#5d3a20" stroke-width="5"/><ellipse cx="600" cy="712" rx="360" ry="52" fill="#fff0c4" opacity=".35"/>
  ${falte(0, 46, 4)}${falte(1016, 46, 4)}<path d="M0 0h1200v96${Array.from({ length: 8 }, () => 'q-75 74-150 0').join('')}z" fill="#a8352a"/><path d="M1200 96${Array.from({ length: 8 }, () => 'q-75 74-150 0').join('')}" fill="none" stroke="#f0b94a" stroke-width="10"/><path d="M0 400q90 40 184 0M1200 400q-90 40-184 0" fill="none" stroke="#f0b94a" stroke-width="13"/>${Array.from({ length: 11 }, (_, i) => `<path d="M${76 + i * 100} 800q0-42 24-42t24 42z" fill="#f0b94a"/>`).join('')}</svg>`;
}
function initScene() {
  $('#scene').innerHTML = scene(false) + scene(true) + '<div class="fog"></div>' + buehne();
kulisse();
}
// Eigene Gemälde ersetzen die gezeichnete Szene, je nach Erzählstil und Tag
const gemalt = {};
function kulisse() {
  const fa = V?.style === 'familie' && BILDER.familie || {}, r = Math.max(0, (V?.round || 1) - 1);
  for (const [k, c] of [['nacht', 'n'], ['tag', 'd'], ['theater', 't'], ['erzaehler', 'e']]) {
    const L = fa[k] || BILDER[k] || [], u = L[r % L.length]; if (!u || gemalt[c] === u) continue; gemalt[c] = u;
    const i = new Image(); i.className = c; i.alt = ''; const alt = $('#scene .' + c)?.tagName === 'IMG'; i.onload = async () => { if (alt && c === 'd') for (let z = 0; z < 40 && !isDay(); z++) await new Promise(f => setTimeout(f, 200)); if (gemalt[c] !== u) return; const o = $('#scene .' + c); if (o) o.replaceWith(i); else $('#scene').append(i); $('#scene').classList.add('gemalt'); }; i.src = u;
  }
}
const rollenbild = p => { const L = (V.style === 'familie' && ROLLEN_FAMILIE[p.r0]) || ROLLEN[p.r0] || []; return L[V.P.filter(q => q.r0 === p.r0).findIndex(q => q.id === p.id) % (L.length || 1)] || null; };
const isDay = () => V && (V.ph === 'day' || (['end', 'credits'].includes(V.ph) && !['wolf', 'weiss', 'floete', 'niemand', 'pest'].includes(V.won)));

/* ---------- Bausteine ---------- */
const P = id => V.P.find(p => p.id === id) || { n: '?', id };
const nm = id => esc(P(id).n), rn = k => esc(roleName(k, V.style)), names = a => (a || []).map(nm).join(', ');
const F = () => V.style === 'familie';
// Karten mit den eigenen Gemälden. Fehlt eins, erscheint die gezeichnete Karte
const malerei = (k, id) => { const L = (V.style === 'familie' && ROLLEN_FAMILIE[k]) || ROLLEN[k] || [], i = Math.max(0, V.P.findIndex(p => p.id === id)); return L.length ? L[i % L.length].replace('bilder/', 'karten/gemalt/') : null; };
const kbild = (k, id) => malerei(k, id) || roleImg(k, V.style);
const img = (k, cls = 'k', id) => `<img class="${cls}" src="${kbild(k, id)}" alt="${rn(k)}">`;
const tog = (a, v, on, l) => `<button data-a="${a}" data-v="${esc(v)}" class="${on ? 'on' : ''}" aria-pressed="${!!on}">${esc(l)}</button>`;
const face = (p, on, a, badge) => `<button class="face ${on ? 'on' : ''}" data-a="${a}" data-v="${p.id}" aria-pressed="${!!on}">${photo(p)}<b>${esc(p.n)}</b>${badge ? `<i>${badge}</i>` : ''}</button>`;
const ICO = { love: ['#e2452f', 'M10 17Q1 10 3 5.500 6 1 10 6 14 1 17 5.500 19 10 10 17Z', 'verliebt'], sis: ['#4fc3b4', 'M6.500 5a3 3 0 1 1 0 .1M13.500 5a3 3 0 1 1 0 .1M2 17q0-7 4.500-7t3.500 3q0-3 3.500-3t4.500 7z', 'Schwester'], bed: ['#f0b94a', 'M12.500 2A8 8 0 1 0 18 12.500 6.500 6.500 0 0 1 12.500 2Z', 'Übernachtung'], cap: ['#f0b94a', 'M10 1l2.700 6 6.300.700-4.700 4.300 1.300 6.300L10 15l-5.600 3.300 1.300-6.300L1 7.700 7.300 7z', 'Hauptmann'], force: ['#c78cf0', 'M3 3h14v7q-1 8-7 8T3 10zM6 7h3M11 7h3', 'unter Zwang'], charm: ['#a98be0', 'M8 15a3 2.500 0 1 1-1-2V3l9-2v11a3 2.500 0 1 1-1-2V5L8 6.500z', 'verzaubert'] };
const ico = k => `<span class="ico" title="${ICO[k][2]}"><svg viewBox="0 0 20 20" role="img" aria-label="${ICO[k][2]}"><path d="${ICO[k][1]}" fill="${ICO[k][0]}" ${k === 'force' ? 'stroke="#0b1f1b" stroke-width="1.500"' : ''}/></svg></span>`;
function marks(id) { const x = V.sec?.[id]; if (!x) return ''; const o = V.cap === id ? ['cap'] : []; if (ui.roles) { if (x.love) o.push('love'); if (x.sis) o.push('sis'); if (V.schlaf?.h === id) o.push('bed'); if (V.force?.id === id && x.alive) o.push('force'); if (x.charm) o.push('charm'); } return o.length ? `<span class="marks">${o.map(ico).join('')}</span>` : ''; }
/* Plätze am Tisch in Prozent: rund, rechteckig oder frei */
const tisch = () => V.cfg?.table || { form: 'rund', pos: {} };
function platz(i, n, form = tisch().form) {
  if (form === 'eck') { const k = n >= 13 ? 3 : n >= 10 ? 2 : 1, re = Math.ceil((n - 2 * k) / 2), li = n - 2 * k - re, on = (j, m, a, b) => a + (b - a) * (j + .5) / m; if (i < k) return [on(i, k, 16, 84), 9]; i -= k; if (i < re) return [88, on(i, re, 17, 85)]; i -= re; if (i < k) return [on(i, k, 84, 16), 91]; i -= k; return [12, on(i, li, 85, 17)]; }
  const a = (i / n - .25) * 2 * Math.PI; return [50 + 40.5 * Math.cos(a), 50 + 41.5 * Math.sin(a)];
}
const sitz = (p, i) => (tisch().form === 'frei' && (tisch().pos[p.id] || store('sitz')?.pos?.[p.n])) || platz(i, V.P.length);
function lines() { if (!V.sec || !ui.roles) return ''; const xy = id => { const i = V.P.findIndex(p => p.id === id); return sitz(V.P[i], i); }, L = []; const add = (a, b, c, d) => { const [x1, y1] = xy(a), [x2, y2] = xy(b); L.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="3" vector-effect="non-scaling-stroke" ${d ? 'stroke-dasharray="7 7"' : ''}/>`); }; const lv = V.P.filter(p => V.sec[p.id].love), si = V.P.filter(p => V.sec[p.id].sis); if (lv.length === 2) add(lv[0].id, lv[1].id, ICO.love[0]); if (si.length === 2) add(si[0].id, si[1].id, ICO.sis[0]); if (V.schlaf) add(V.schlaf.p, V.schlaf.h, ICO.bed[0], 1); return `<svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${L.join('')}</svg>`; }
function facts() { if (!ui.roles) return ''; const lv = V.P.filter(p => V.sec[p.id].love), si = V.P.filter(p => V.sec[p.id].sis), o = []; if (V.schlaf) o.push(`${ico('bed')} ${nm(V.schlaf.p)} (${rn('nutte')}) schläft bei <b>${nm(V.schlaf.h)}</b>`); if (lv.length === 2) o.push(`${ico('love')} Verliebt: <b>${names(lv.map(p => p.id))}</b>`); if (si.length === 2) o.push(`${ico('sis')} Schwestern: <b>${names(si.map(p => p.id))}</b>`); if (V.force && V.sec[V.force.id].alive) o.push(`${ico('force')} ${nm(V.force.id)} muss spielen: <b>${rn(V.force.r)}</b>`); return o.map(x => `<p class="fact">${x}</p>`).join(''); }
/* Sitzkreis: alle im Uhrzeigersinn um den Tisch */
const ring = (it, mid = '') => { const n = V.P.length; const fr = tisch().form === 'frei' && V.ph === 'lobby' && n > 2 ? `<svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="${V.P.map((p, i) => sitz(p, i).join(',')).join(' ')}" fill="none" stroke="#cbb48c" stroke-width="2" stroke-dasharray="3 7" vector-effect="non-scaling-stroke"/></svg>` : ''; return `<div class="ring ${tisch().form} n${n > 12 ? 3 : n > 8 ? 2 : 1}" style="--r:${Math.max(2, Math.ceil((n - 2 * (n >= 13 ? 3 : n >= 10 ? 2 : 1)) / 2))}">${tisch().form === 'frei' ? '' : `<div class="table">${mid}</div>`}${V.ph === 'lobby' || V.ph === 'check' ? fr : lines()}${V.P.map((p, i) => { const [x, y] = sitz(p, i); return `<div class="seat" style="left:${x}%;top:${y}%">${it(p, i)}</div>`; }).join('')}</div>`; };
const merkSitz = () => { const pos = { ...(store('sitz')?.pos || {}) }; if (tisch().form === 'frei') V.P.forEach((p, i) => { delete pos[p.n]; pos[p.n] = sitz(p, i); }); const k = Object.keys(pos); k.slice(0, Math.max(0, k.length - 60)).forEach(x => delete pos[x]); store('sitz', { form: tisch().form, order: V.P.map(p => p.n), pos }); };
function altOrder() { const m = store('sitz'); if (!m?.order) return null; const idx = p => { const i = m.order.indexOf(p.n); return i < 0 ? 999 : i; }; return { m, bek: V.P.filter(p => m.order.includes(p.n)).length, o: V.P.map((p, i) => [p, idx(p), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]) }; }
const altSitz = () => { const a = altOrder(); return a && a.bek > 2 && (a.m.form !== tisch().form || a.o.some((p, i) => p !== V.P[i])); };
const kreisTog = () => `<div class="chips">${tog('kreis', 1, ui.kreis, 'Sitzkreis')}${tog('kreis', 0, !ui.kreis, 'Liste')}</div>`;
const gone1 = () => F() ? 'Verschwunden' : 'Gestorben';
function deadHead(why) {
  if (V.spared) return `<h2>${nm(V.spared)} darf bleiben</h2>`;
  if (!V.fresh?.length) return V.sub === 'dawn' ? `<h2>Niemand ist ${F() ? 'verschwunden' : 'gestorben'}</h2>` : '<h2>Heute muss niemand gehen</h2>';
  return `<h2>${gone1()}: ${names(V.fresh)}</h2>${why ? V.fresh.map(id => `<div class="row nw">${photo(P(id), 'ph big')}${img(P(id).r, 'k mid', id)}<div><h3>${nm(id)}</h3><p>war ${rn(P(id).r)}${P(id).was && P(id).was !== P(id).r ? ', früher ' + rn(P(id).was) : ''}</p><p class="soft">${esc(V.sec[id].d)}</p></div></div>`).join('') : ''}`;
}
function qr(x) { const q = window.qrcode(0, 'M'); q.addData(x); q.make(); return `<div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div>`; }
// Am eigenen Handy kann jeder zwischen gemalter und gezeichneter Karte wählen
const bildAn = () => store('bild') !== 0;
const kartenwahl = () => `<div><button class="small" data-a="bildan" aria-pressed="${bildAn()}">${bildAn() ? 'Lieber die schlichten Karten' : 'Lieber die gemalten Karten'}</button></div>`;
const card = (k, id = 'card') => { const m = bildAn() && malerei(k, V.me.id); return `<button class="card" id="${id}" aria-label="Karte gedrückt halten"><span><img src="karten/Rueckseite-Siegel.webp" alt="" draggable="false"><img class="${m ? 'gemalt' : R[k].day ? 'hell' : ''}" src="${m || roleImg(k, V.style)}" alt="${rn(k)}" draggable="false"></span></button>`; };
function clock() { const t = V?.tm; if (!t) return null; const l = Math.max(0, Math.ceil(t.end ? (t.end - Date.now() - off) / 1000 : t.left)); return { l, s: Math.floor(l / 60) + ':' + String(l % 60).padStart(2, '0'), run: !!t.end }; }
let rang = null;
setInterval(() => { const c = clock(), e = $('#clock'); if (!c || !e) return; e.textContent = c.s; if (!c.l && c.run && rang !== V.tm.end) { rang = V.tm.end; if (role === 'board') T.gong(); } }, 250);
const SP = { fluestern: ['Flüstern', 'Heute darf nur geflüstert werden.'], zeigen: ['Namenlos', 'Niemand darf Namen sagen. Zeigt aufeinander.'], wolf: ['Verbotenes Wort', 'Wer „Wolf“ sagt, muss eine Minute schweigen.'], siezen: ['Vornehm', 'Heute müssen sich alle siezen.'], fragen: ['Nur Fragen', 'Es darf nur in Fragen gesprochen werden.'], kurz: ['Wenig Zeit', 'Ihr habt nur zwei Minuten zum Diskutieren.'], ruhe: ['Kein Spuk', 'Heute lassen wir sie in Ruhe.'] };
const spukZettel = () => V.spuk ? `<div class="paper"><small>Die Geister spuken: ${SP[V.spuk][0]}</small><p>${SP[V.spuk][1]}</p></div>` : '';
/* Wetten und Spuk: für Geister am eigenen Handy oder über den Erzähler */
function geisterKarten(g, id) {
  const act = k => `geist:${k}${id ? ':' + id : ''}`, L = V.P.filter(p => p.alive), wahl = (k, l) => `<h3>${l}</h3><div class="chips">${L.map(p => tog(act(k), p.id, g.tip[k] === p.id, p.n)).join('')}</div>`; let h = '';
  if (g.wette) h += `<div class="pan"><h2>Geisterwetten</h2>${g.go.d ? wahl('d', 'Wen wählt das Dorf heute?') : ''}${g.go.n ? wahl('n', 'Wer fehlt morgen früh?') : '<p class="soft">Tagsüber kannst du wieder wetten.</p>'}<p class="soft">Freiwillig. Tippe noch einmal, um eine Wette zurückzunehmen. ${g.or[1] ? `Bisher ${g.or[0]} von ${g.or[1]} richtig.` : 'Wer am besten liegt, wird das Orakel des Spiels.'}</p></div>`;
  if (g.spuk) h += `<div class="pan"><h2>Spuk</h2>${g.go.s ? `<p>Was soll morgen im Dorf gelten? Die Mehrheit der Geister entscheidet.</p><div style="display:grid;gap:10px">${g.so.map(k => `<button data-a="${act('s')}" data-v="${k}" class="${g.sv === k ? 'on' : ''}" aria-pressed="${g.sv === k}" style="text-align:left"><b>${SP[k][0]}</b>${g.sn.filter(x => x === k).length ? ` (${g.sn.filter(x => x === k).length})` : ''}<br><span style="font-weight:400">${SP[k][1]}</span></button>`).join('')}</div><p class="soft">Freiwillig. Stimmt niemand ab, spukt es nicht.</p>` : '<p class="soft">Nach dem Urteil und in der Nacht dürft ihr abstimmen, was am nächsten Tag im Dorf gilt.</p>'}</div>`;
  return h;
}
/* Alibis nach Ort sortiert und anonyme Zettel */
function alibiTafel(A) {
  const g = {}; A.forEach(a => (g[a.o ?? 'w'] ||= []).push(a));
  return `<div class="orte">${Object.entries(g).sort((a, b) => b[1].length - a[1].length).map(([o, L]) => `<div class="ort"><h3>${o === 'w' ? 'Im Wald' : ORTE[o][0]}</h3>${L.map(a => `<p>${photo(P(a.f), 'ph mini')}<span><b>${nm(a.f)}</b>${a.tot ? ' (tot)' : ''} ${a.s ? `sah ${nm(a.s)}` : 'sah niemanden'}</span></p>`).join('')}</div>`).join('')}</div>`;
}
const aliPan = () => V.ali?.length ? `<div class="pan breit"><h3>Wo wart ihr gestern Abend?</h3>${alibiTafel(V.ali)}</div>` : '';
const zettelPan = () => (V.zettel || []).map(x => `<div class="paper zet"><small>Anonymer Zettel</small><p>${esc(x)}</p></div>`).join('');
const zettelKnopf = () => V.me?.zet ? '<div><button data-a="zdlg">Anonymen Zettel schreiben</button></div>' : '';
function zettelDlg() {
  const d = $('#dlg'), z = ui.z ||= { k: 'w3', x: [] }, n = ZETTEL[z.k][0], L = V.P.filter(p => p.alive); d.className = ''; const y = d.scrollTop;
  d.innerHTML = `<div><h2>Anonymer Zettel</h2><p class="soft">Einmal pro Spiel. Er hängt am nächsten Morgen im Dorf, und niemand erfährt, von wem er ist. Er muss nicht stimmen.</p><div class="chips">${Object.keys(ZETTEL).map(k => tog('zk', k, z.k === k, ZETTEL[k][1].replace('{x}', '…'))).join('')}</div><h3>${n > 1 ? `Wähle ${n} Personen` : 'Wähle eine Person'}</h3><div class="chips">${L.map(p => tog('zx', p.id, z.x.includes(p.id), p.n)).join('')}</div><div class="row"><button class="go" data-a="zgo" ${z.x.length === n ? '' : 'disabled'}>Aufhängen</button><button data-a="close">Abbrechen</button></div></div>`; if (!d.open) d.showModal(); d.scrollTop = y;
}
/* Rabe, Geisterbefragung, Bürgen, Dorftrottel */
const briefZettel = () => V.brief ? `<div class="paper zet"><small>Anonymer Brief an der Tür</small><p>${nm(V.brief)} hat heute zwei Stimmen gegen sich.</p></div>` : '';
const frageZettel = () => V.ask ? `<div class="paper"><small>${nm(V.ask.id)} antwortet aus dem Jenseits</small><p>${esc(V.ask.q)}</p>${V.ask.a == null ? '<p class="soft" style="color:#5a4a36">Haltet euch an den Händen. Der Geist sucht nach Worten …</p>' : `<p class="jn">${V.ask.a ? 'Ja' : 'Nein'}</p>`}</div>` : '';
const buergListe = () => V.bu ? `<div class="pan"><h3>Noch ohne Fürsprecher</h3><div class="minis gr">${V.bu.u.map(id => `<span>${photo(P(id))}<b>${nm(id)}</b></span>`).join('')}</div>${V.bu.l.length ? `<p class="soft">${V.bu.l.slice(-4).reverse().map(x => `${nm(x.f)} bürgt für ${nm(x.t)}${x.b ? ' und reißt den Brief ab' : ''}`).join('<br>')}</p>` : ''}</div>` : '';
const depp = () => V.spared ? `<div class="dead2"><figure class="s2"><div class="row nw">${photo(P(V.spared), 'ph huge')}<span class="flip"><img src="karten/Rueckseite-Siegel.webp" alt="">${img('depp', 'k', V.spared)}</span></div><b>${nm(V.spared)}<span class="s3">: Dorftrottel</span></b></figure></div>` : '';
/* Dorfchronik: alles, was das ganze Dorf schon gesehen hat */
const chronKnopf = () => V.chr?.length ? '<button class="small" data-a="chron">Dorfchronik</button>' : '';
function chronik() {
  const wer = a => a.map(id => `<b>${nm(id)}</b>${P(id).r ? ` (${rn(P(id).r)})` : ''}`).join(', ');
  return [...V.chr].reverse().map(c => {
    const g = {}; (c.v?.b || []).forEach(x => (g[x.t || ''] ||= []).push((x.f ? nm(x.f) : 'anonymer Brief') + (x.w > 1 ? ' (doppelt)' : ''))); const st = Object.entries(g).sort((a, b) => !a[0] - !b[0] || b[1].length - a[1].length);
    const g2 = {}; (c.v2?.b || []).forEach(x => (g2[x.t || ''] ||= []).push(nm(x.f)));
    return `<div class="chr"><h3>Tag ${c.rd}</h3><p>${c.nt.length ? `Nachts ${F() ? 'verschwunden' : 'gestorben'}: ${wer(c.nt)}` : `Nachts ist niemand ${F() ? 'verschwunden' : 'gestorben'}.`}</p>${c.clue ? `<div class="paper"><small>Spur am Tatort</small><p>${esc(c.clue)}</p></div>` : ''}${c.bear ? '<p>Der Bär hat gebrummt.</p>' : ''}${c.book ? `<p>Notizbuch von ${esc(c.book.n)}: ${c.book.x.map(esc).join(' ')}</p>` : ''}${c.ali?.length ? `<p>Diese Alibis habt ihr angegeben:</p>${alibiTafel(c.ali)}` : ''}${(c.zet || []).map(x => `<p>Anonymer Zettel: <b>${esc(x)}</b></p>`).join('')}${c.word ? `<p>Geisterwort: <b>${esc(c.word)}</b></p>` : ''}${c.v?.fog ? '<p>Abstimmung: Der Nebel hat die Stimmen verdeckt.</p>' : st.length ? `<p>So wurde abgestimmt:</p>${st.map(([t, f]) => `<p>${t ? `Für <b>${wn(t)}</b>` : 'Enthalten'} (${f.length}): ${f.join(', ')}</p>`).join('')}` : ''}${c.brief ? `<p>Anonymer Brief an der Tür von <b>${nm(c.brief)}</b></p>` : ''}${c.ask ? `<p>Geisterbefragung an ${nm(c.ask.id)}: ${esc(c.ask.q)} <b>${c.ask.a ? 'Ja' : 'Nein'}</b></p>` : ''}${c.bu?.length ? `<p>Gebürgt haben: ${c.bu.map(x => `${nm(x.f)} für <b>${nm(x.t)}</b>`).join(', ')}</p>` : ''}${c.v2?.b ? `<p>Zweite Abstimmung:</p>${Object.entries(g2).map(([t, f]) => `<p>${t ? `Für <b>${wn(t)}</b>` : 'Enthalten'} (${f.length}): ${f.join(', ')}</p>`).join('')}` : ''}${c.depp ? `<p><b>${nm(c.depp)}</b> ist der Dorftrottel und durfte bleiben.</p>` : ''}${c.tg.length ? `<p>Am Tag ausgeschieden: ${wer(c.tg)}</p>` : ''}</div>`;
  }).join('');
}
const EV = { nebel: ['Nebel', 'Heute bleibt geheim, wer für wen stimmt.'] };

/* ---------- Zeichnen ---------- */
const last = {};
function put(id, html) { const e = document.getElementById(id); if (!e || last[id] === html) return; const f = document.activeElement, fi = f?.id, s = f?.selectionStart; last[id] = html; e.innerHTML = html; if (fi && e.contains(document.getElementById(fi))) { const n = document.getElementById(fi); n.focus(); try { n.setSelectionRange(s, s); } catch { } } if (id === 'panel') fit(); }
/* Das Dorf bleibt immer ganz sichtbar: Ist oben viel Text, wird er etwas kleiner */
function fit() {
  const p = $('#panel'), t = $('#town'), h = document.querySelector('.board header'); if (!p || !t || !h) return;
  p.style.transform = p.style.marginBottom = p.style.width = p.style.maxWidth = p.style.marginLeft = ''; p.classList.remove('eng'); if (innerWidth < 760) return;
  const da = innerHeight - h.offsetHeight - t.offsetHeight - innerHeight * .03 - (V.ph === 'credits' ? 26 : 80), cw = p.parentElement.clientWidth - innerWidth * .06; if (p.offsetHeight <= da || da <= 80) return;
  if (p.offsetHeight * .62 > da) p.classList.add('eng');
  // Erst in die Breite gehen, dann verkleinern: So bleibt die Schrift möglichst groß
  let z = 1, w = 0; do { z -= .03; w = Math.min(cw, 1150) / z; p.style.maxWidth = 'none'; p.style.width = w + 'px'; } while (z > .45 && p.offsetHeight * z > da);
  p.style.marginLeft = `${(cw - w) / 2}px`; p.style.transformOrigin = '50% 0'; p.style.transform = `scale(${z})`; p.style.marginBottom = `${-p.offsetHeight * (1 - z)}px`;
}
addEventListener('resize', () => role === 'board' && fit());
function shell(kind, html) { if (app.dataset.k !== kind) { app.dataset.k = kind; for (const k in last) delete last[k]; app.innerHTML = html; scrollTo(0, 0); } }
function render(o) {
  if (gone || !V) return;
  kulisse(); $('#scene').classList.toggle('day', !!isDay()); $('#scene').classList.toggle('theater', ['end', 'credits'].includes(V.ph)); $('#scene').classList.toggle('erz', V.who === 'host'); document.body.classList.toggle('quiet', role !== 'board'); document.body.classList.toggle('abspann', role === 'board' && V.ph === 'credits'); document.body.classList.toggle('hell', role === 'board' && !!isDay());
  if (V.who === 'gast') return guest();
  if (role === 'board') return board(o); if (V.who === 'host') return host(o); player(o);
}

/* Das eigene Handy merkt sich Name, Foto und (für diesen Tag) die Angaben zum Aussehen */
function merke(x) { store('ich', { ...(store('ich') || {}), ...x }); }
async function profil() {
  const i = store('ich'); if (!i || V.ph !== 'lobby' || !V.me) return;
  if (i.an && Date.now() - (i.am || 0) < 14 * 36e5 && !Object.keys(V.me.an).length) { const { joker, ...an } = i.an; if (await send({ a: 'act', do: 'me', an })) { ui.q = null; render(V); } }
  if (i.photo && !V.me.ph) await send({ a: 'setphoto', data: i.photo });
}
/* ---------- Start und Beitritt ---------- */
function home() {
  role = code = tok = V = null; gone = false; app.dataset.k = 'home'; history.replaceState(null, '', base); $('#scene').classList.remove('day', 'theater', 'erz'); document.body.classList.add('quiet'); const l = store('last');
  app.innerHTML = `<main><div style="height:8vh"></div><h1>Werwolf in Düsterwald</h1><p>Einer erzählt, ein iPad zeigt das Dorf, alle anderen spielen am eigenen Handy.</p>
  ${l ? `<div class="pan"><h3>Letztes Spiel: ${esc(l.code)}</h3><div class="row"><button class="go" data-a="resume">Weiterspielen</button></div></div>` : ''}
  <div class="pan"><h3>Mit Code beitreten</h3><input type="text" id="code" autocapitalize="characters" autocomplete="off" maxlength="6" placeholder="Code, z. B. K7MWQ2" aria-label="Spielcode"><div class="row"><button class="go" data-a="join">Mitspielen</button><button data-a="board">Als Dorf-iPad anzeigen</button></div></div>
  <div class="pan"><h3>Neues Spiel leiten</h3><p class="soft">Dieses Gerät sieht alle Geheimnisse. Nimm dein Handy, nicht das iPad in der Mitte.</p><div><button data-a="create">Ich bin der Erzähler</button></div></div></main>`;
}
function myTok(kind) { const a = store(kind) || {}; if (!a[code]) { a[code] = token(); const k = Object.keys(a); if (k.length > 12) delete a[k[0]]; store(kind, a); } return a[code]; }
function guest() {
  if (!guest.pre) { guest.pre = 1; const i = store('ich'); if (i) { ui.name ||= i.n || ''; ui.photo ||= i.photo || null; } }
  const run = V.ph !== 'lobby';
  shell('gast' + run, `<main><h1>${run ? 'Das Spiel läuft schon' : 'Willkommen in Düsterwald'}</h1><div id="g" style="display:grid;gap:20px"></div></main>`);
  if (V.pending) return put('g', '<div class="pan"><h3>Einen Moment</h3><p>Der Erzähler muss bestätigen, dass du es bist.</p></div>');
  put('g', run ? `<p>Warst du schon dabei? Tippe auf deinen Namen. Der Erzähler bestätigt dich dann.</p><div class="chips">${V.names.map(n => `<button data-a="back" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>`
    : `<div class="pan"><h3>Wie heißt du?</h3><input type="text" id="name" maxlength="16" autocomplete="given-name" aria-label="Dein Name" value="${esc(ui.name)}"><h3>Ein Foto, wenn du magst</h3><div class="row">${ui.photo ? `<img class="ph" src="${ui.photo}" alt="Dein Foto">` : ''}<button data-a="snap">Foto aufnehmen</button><button data-a="gal">Aus Fotos wählen</button>${ui.photo ? '<button data-a="nophoto">Ohne Foto</button>' : ''}</div><p class="soft">Nur diese Runde sieht es. Es wird gelöscht, sobald der Erzähler das Spiel beendet, spätestens nach etwa sieben Stunden ohne Aktivität. Nur dein eigenes Handy merkt sich Name und Foto fürs nächste Mal. Bei Kindern entscheiden die Eltern.</p></div><div><button class="go" data-a="enter">Beitreten</button></div>`);
}
const fileIn = document.createElement('input'); fileIn.type = 'file'; fileIn.accept = 'image/*'; fileIn.setAttribute('capture', 'user'); fileIn.id = 'cam'; fileIn.hidden = true; document.body.append(fileIn);
fileIn.onchange = async () => {
  const f = fileIn.files[0]; fileIn.value = ''; if (!f) return;
  try { const u = URL.createObjectURL(f), i = new Image(); await new Promise((a, b) => { i.onload = a; i.onerror = b; i.src = u; }); const s = Math.min(i.naturalWidth, i.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 260; c.getContext('2d').drawImage(i, (i.naturalWidth - s) / 2, (i.naturalHeight - s) / 3, s, s, 0, 0, 260, 260); URL.revokeObjectURL(u); const data = c.toDataURL('image/jpeg', .78); if (V?.who === 'host') { const id = ui.pfor; if (await send({ a: 'setphoto', id, data })) toast('Foto gespeichert'); return; } ui.photo = data; merke({ photo: data }); if (V?.me) { if (await send({ a: 'setphoto', data: ui.photo })) toast('Foto gespeichert'); } else render(); }
  catch { toast('Das Foto konnte nicht gelesen werden.'); }
};

/* ---------- Spieler ---------- */
// Das iPad enthüllt den Morgen zuerst, die Handys folgen kurz danach
function enthuellt() { const k = code + V.round; if (ui.dk !== k) { ui.dk = k; ui.dt = Date.now(); setTimeout(() => V && render(V), 7100); } return Date.now() - ui.dt > 7000; }
function player() {
  const me = V.me, t = V.task, dead = V.ph !== 'lobby' && !me.alive;
  const k = t ? t.key + V.round + V.sub : ''; if (k !== selKey) { selKey = k; sel = {}; }
  const kind = 'me-' + V.ph + (V.ph === 'day' ? V.sub : V.ph === 'night' ? V.st : '') + (dead ? 'x' : '') + (t ? t.key : '') + V.round;
  shell(kind, '<main><div id="top" style="display:grid;gap:20px"></div><div id="body" style="display:grid;gap:20px"></div></main><div class="bar" id="bar" hidden></div>');
  const bar = h => { put('bar', h); $('#bar').hidden = !h; }; let top = '', body = '', b = '';
  if (V.ph === 'lobby') {
    top = `<div class="row nw">${photo(me)}<div><h1>${esc(me.n)}</h1><p class="soft">${V.P.length} ${V.P.length === 1 ? 'Person ist' : 'Leute sind'} da. Gleich geht es los.</p></div></div>`;
    const an = ui.an || me.an, c = anzahl(an, V.joker), all = fragen(V.joker).length;
    if (!me.ph) top += '<div class="pan"><h3>Dein Foto fehlt noch</h3><p class="soft">Damit dich alle im Dorf erkennen.</p><div class="row"><button class="zeig" data-a="snap">Foto aufnehmen</button><button data-a="gal">Aus Fotos wählen</button></div></div>';
    if (V.spur) top += `<div class="pan"><h3>Wie siehst du heute aus?</h3><div class="meter"><span style="width:${c / all * 100}%"></span></div><p class="soft">${c < MIN ? `Noch ${MIN - c} ${MIN - c === 1 ? 'Antwort' : 'Antworten'}, dann reicht es. Daraus entstehen die Spuren am Tatort.` : c < all ? 'Das reicht schon. Mehr Antworten machen die Spuren spannender.' : 'Super, alles beantwortet.'}</p></div>`;
    body = (V.spur ? quest(an) : '') + `<div class="row">${me.ph ? '<button class="small" data-a="snap">Neues Foto</button><button class="small" data-a="gal">Anderes Foto wählen</button><button class="small" data-a="delphoto">Foto löschen</button>' : ''}<button class="small leise" data-a="leave">Spiel verlassen</button></div>`;
  } else if (V.ph === 'check') {
    const an = ui.an || me.an;
    top = `<h1>Der Gegencheck</h1>${V.flag ? '<div class="paper"><small>Schau noch einmal nach</small><p>Jemand findet, dass bei dir etwas nicht stimmt.</p></div>' : ''}<p>Stimmen die Angaben? Tippe bei anderen auf „Stimmt nicht“, dann wird die Person gebeten nachzusehen. Niemand erfährt, von wem das kam.</p>`;
    body = `${V.flag || ui.qo ? quest(an) : '<div><button data-a="qo">Meine Angaben ändern</button></div>'}<div class="pan">${V.P.map(p => `<div class="li">${photo(p)}<div class="grow"><b>${esc(p.n)}${p.id === me.id ? ' (du)' : ''}</b><p class="soft" style="font-size:16px">${esc(looks(p.id === me.id ? an : p.an)) || 'Keine Angaben'}</p></div>${p.id === me.id ? '' : `<button class="small" data-a="flag" data-v="${p.id}">Stimmt nicht</button>`}</div>`).join('')}</div>`;
    b = V.done ? `<p>${V.n.wait ? `Danke. Es fehlen noch ${V.n.wait} von ${V.n.all}.` : 'Danke, alle sind fertig.'}</p>` : '<button class="go" data-a="checked">Alles richtig</button>';
  } else if (V.ph === 'roles') {
    top = `<h1>Deine Karte</h1><p>Halte die Karte gedrückt. Lässt du los, dreht sie sich wieder um.</p>`;
    body = `${card(me.r)}${kartenwahl()}<div class="sec pan"><h3>${rn(me.r)}</h3><p>${esc(RD[me.r].d)}</p>${me.info.map(x => `<p><b>${esc(x)}</b></p>`).join('')}</div>`;
    b = t ? '<button class="go" data-a="ok">Gemerkt</button>' : '<p>Warte auf die anderen. Du kannst die Karte noch einmal ansehen.</p>';
  } else if (['end', 'credits'].includes(V.ph)) {
    const w = V.titles.filter(x => x.id === me.id), q = P(me.id);
    top = `<h1>${esc(winText())}</h1>${rollenbild(q) ? `<img class="mein" src="${rollenbild(q)}" alt="${rn(q.r0)}">` : ''}<div class="row nw">${photo(me)}<div><h3>${esc(me.n)}: ${rn(q.r)}${q.was && q.was !== q.r ? ', früher ' + rn(q.was) : ''}</h3><p class="soft">${esc(q.end)}</p></div></div>${w.map(x => `<div class="paper"><small>${esc(x.t)}</small><p>${esc(x.d)}</p></div>`).join('')}`;
    body = me.log.length ? `<div class="pan"><h3>Deine Aufträge</h3>${me.log.map((l, i) => `<div><p>${esc(l.x)}</p>${l.ok === null ? `<div class="row" style="margin-top:8px"><button class="small" data-a="claim" data-v="${i}-1">Geschafft</button><button class="small" data-a="claim" data-v="${i}-0">Nicht geschafft</button></div>` : `<p class="soft">${l.ok ? 'Geschafft' : 'Nicht geschafft'}</p>`}</div>`).join('')}</div>` : '';
    body += `<div class="pan">${statistik()}</div>`;
  } else if (dead && !(t && ['shot', 'succ'].includes(t.key))) {
    const q = me; top = `<h1>${F() ? 'Du bist raus' : 'Du bist tot'}</h1><p>Du warst: ${rn(q.r)}. Du darfst zuhören, aber keine Geheimnisse mehr verraten.${V.ghost.wette || V.ghost.spuk || V.ghost.on ? ' Wenn du magst, mach hier als Geist weiter mit. Du musst nicht.' : ''}</p>`;
    const g = V.ghost; body = (me.wahr != null ? `<div class="pan"><h2>Das Dorf ruft dich!</h2><p>${esc(V.ask.q)}</p><p>Die Wahrheit ist: <b>${me.wahr ? 'Ja' : 'Nein'}</b></p><p class="soft">${me.w ? 'Als Wolf darfst du lügen.' : 'Hilf dem Dorf und antworte ehrlich.'}</p><div class="row"><button class="zeig" data-a="antw" data-v="1">Ja</button><button class="zeig" data-a="antw" data-v="0">Nein</button></div></div>` : V.ph === 'day' ? frageZettel() : '') + (chronKnopf() ? `<div>${chronKnopf()}</div>` : '') + spukZettel() + last5() + geisterKarten(g) + (!g.on ? '' : `<div class="pan"><h2>Das Geisterwort</h2><p>${g.used ? 'Die Geister haben ihr Wort schon geschickt.' : g.mine && g.mine.ok !== -1 ? `Dein Vorschlag: <b>${esc(g.mine.w)}</b>. ${g.mine.ok === 1 ? 'Er ist freigegeben und kann gezogen werden.' : 'Der Erzähler prüft ihn noch.'}` : !g.can ? 'Sobald mindestens zwei Geister da sind, darfst du ein Wort vorschlagen.' : `${g.mine ? '<b>Dein letztes Wort wurde abgelehnt.</b> ' : ''}Einmal pro Spiel erscheint ein einziges Wort im Dorf. Keine Namen, keine Rollen. Es muss auf mindestens drei Lebende zutreffen, zum Beispiel „Hemd“.`}</p>${g.can ? '<input type="text" id="word" maxlength="20" autocomplete="off" aria-label="Dein Wort"><div><button class="go" data-a="word">Vorschlagen</button></div>' : ''}</div>`);
  } else if (t) {
    top = (V.ph === 'night' && t.key !== 'n3' && me.news.some(x => x.rd === V.round) ? newsBox() : '') + `<h1>${esc(t.title)}</h1>` + (V.ph === 'night' && t.key !== 'n3' ? `<p>${esc(t.text || RD[me.r].d)}</p>` : t.text ? `<p>${esc(t.text)}</p>` : '');
    if (t.key === 'n3') { const E = { tip: 'Geheimer Tipp', bluff: 'Falscher Tipp zum Bluffen', auf: 'Geheimer Auftrag', leer: 'Leer', zwang: 'Du stehst unter Zwang' }, H = { tip: 'Geh vorsichtig damit um. Wölfe können Tipps auch erfinden.', bluff: 'Die Aussage stimmt nicht. Verkaufe sie als deinen Tipp, wenn es dir hilft.', auf: 'Gib ihn nie zu. Auch Wölfe bekommen Aufträge.', leer: 'So kann niemand sicher sein, wer wirklich einen Auftrag hat.', zwang: 'Verrate nicht, dass du gezwungen wirst.' }; body = `<div class="paper"><small>${E[t.env.k]}</small><p>${esc(t.env.x)}</p></div><p class="soft">${H[t.env.k]}</p>${newsBox()}`; }
    else body = (t.key === 'buerge' ? buergListe() : '') + (t.key === 'alibi' ? `<div class="sec merk"><div class="paper"><p>${esc(me.info.find(x => /Alibi/.test(x)) || '')}</p></div></div><div><button data-hold="1">Gedrückt halten: mein Alibi ansehen</button></div>` : '') + fields(t) + (me.richt ? '<div><button data-a="ridlg">Geheime Aktion</button></div>' : '');
    b = `<button class="go" data-a="submit">${esc(t.ok)}</button>`;
  } else if (V.ph === 'night') {
    top = V.kl ? `<h1>Augen zu</h1><p>Leg dein Handy verdeckt hin. Der Erzähler ruft dich auf, wenn du dran bist.</p>` : `<h1>${V.st > 3 ? 'Gleich wird es hell' : 'Die Nacht ist still'}</h1><p>${V.st > 3 ? 'Leg das Handy hin und schau ins Dorf.' : `Noch ${V.n.wait} von ${V.n.all} sind beschäftigt. Tu so, als wärst du es auch.`}</p>`;
    body = V.kl ? '' : (V.st < 3 ? '<div><button data-a="redo">Meine Auswahl ändern</button></div>' : '') + zettelKnopf() + mine();
  } else {
    const jetzt = V.sub !== 'dawn' || enthuellt(), h = { dawn: ['Guten Morgen', !jetzt ? 'Schaut ins Dorf.' : V.fresh?.length ? `${gone1()}: <b>${names(V.fresh)}</b>` : `Niemand ist ${F() ? 'verschwunden' : 'gestorben'}.`], alibi: V.hv ? ['Wo wart ihr gestern?', 'Sagt reihum, wo ihr wart und wen ihr gesehen habt.'] : ['Deine Aussage ist drin', `Es fehlen noch ${V.n.wait}.`], elect: ['Die Wahl läuft', V.hv ? 'Zeigt mit der Hand.' : `Es fehlen noch ${V.n.wait}.`], talk: ['Diskutiert!', 'Wer benimmt sich seltsam?'], buerge: [`${V.bu ? nm(V.bu.w) : ''} ist an der Reihe`, 'Jeder nimmt der Reihe nach jemanden in Schutz. Die letzten zwei müssen sich verteidigen.'], accuse: ['Das Verhör beginnt', V.hv ? 'Zeigt mit der Hand.' : `Es fehlen noch ${V.n.wait}.`], defend: [`${P(V.acc[V.di]).n} hat das Wort`, V.tm ? 'Dreißig Sekunden zur Verteidigung.' : 'Hört gut zu.'], vote: V.hv ? ['Die Abstimmung', 'Zeigt mit der Hand.'] : P(me.id).depp ? ['Du darfst zuschauen', 'Das Dorf hat dir das Stimmrecht genommen.'] : ['Deine Stimme ist drin', `Es fehlen noch ${V.n.wait}.`], count: ['Die Stimmen werden gezählt', 'Schaut ins Dorf.'], dusk: ['Das Urteil ist gefallen', V.spared ? `<b>${nm(V.spared)}</b> ist der Dorftrottel und darf bleiben.` : V.fresh?.length ? `${gone1()}: <b>${names(V.fresh)}</b>` : 'Heute muss niemand gehen.'] }[V.sub] || ['', ''];
    top = `<h1>${esc(h[0])}</h1><p>${h[1]}</p>${V.ev && V.sub !== 'dusk' ? `<div class="paper"><small>${EV[V.ev][0]}</small><p>${EV[V.ev][1]}</p></div>` : ''}${jetzt ? spukZettel() + zettelPan() : ''}${jetzt && ['dawn', 'talk'].includes(V.sub) ? briefZettel() : ''}${V.sub === 'talk' ? frageZettel() + aliPan() : ''}${buergListe()}${V.clue && V.sub !== 'dawn' ? `<div class="paper"><small>Spur am Tatort</small><p>${esc(V.clue)}</p></div>` : ''}${V.word ? `<div class="paper"><small>Das Geisterwort</small><p>${esc(V.word)}</p></div>` : ''}`; body = (V.sub === 'talk' ? said() : '') + (jetzt ? zettelKnopf() : '') + (me.richt ? '<div><button data-a="ridlg">Geheime Aktion</button></div>' : '') + (jetzt && chronKnopf() ? `<div>${chronKnopf()}</div>` : '') + mine();
  }
  put('top', top); put('body', body); bar(b);
}
/* Eine Frage pro Bildschirm, am Ende die Übersicht */
function quest(an) {
  const L = fragen(V.joker), n = L.length; if (ui.q == null) { const i = L.findIndex(f => !an[f.k]?.length); ui.q = i < 0 ? n : i; }
  if (ui.q >= n) return `<div class="pan">${L.map((f, i) => `<div class="li"><span class="grow">${esc(f.q)}<br><b>${an[f.k]?.length ? an[f.k].map(j => esc(f.o[j]?.[0])).join(', ') : 'Noch offen'}</b></span><button class="small" data-a="fq" data-v="${i}">Ändern</button></div>`).join('')}</div>`;
  const f = L[ui.q], da = an[f.k]?.length; return `<div class="pan"><p class="soft">Frage ${ui.q + 1} von ${n}</p><h2>${esc(f.q)}</h2>${f.m ? '<p class="soft">Du kannst mehreres antippen.</p>' : ''}<div class="chips gross">${f.o.map((o, i) => tog('an:' + f.k, i, an[f.k]?.includes(i), o[0])).join('')}</div><div class="row">${ui.q ? `<button data-a="fq" data-v="${ui.q - 1}">Zurück</button>` : ''}<button class="${da ? 'zeig' : ''}" data-a="fq" data-v="${ui.qe ? n : ui.q + 1}">${da ? 'Weiter' : 'Überspringen'}</button></div></div>`;
}
const looks = an => fragen(V.joker).filter(f => an?.[f.k]?.length).map(f => ({ farbe: 'Oberteil: ', muster: 'Muster: ', unten: 'Unten: ', fuss: 'Füße: ', haar: 'Haare: ', haarfarbe: 'Haarfarbe: ', joker: V.joker + ' ' }[f.k] || '') + an[f.k].map(i => f.o[i]?.[0]).join(', ')).join(' · ');
let anT; async function saveAn() { clearTimeout(anT); if (!ui.an) return true; if (busy) { anT = setTimeout(saveAn, 250); return false; } const x = ui.an, ok = await send({ a: 'act', do: 'me', an: x }); if (ok) merke({ an: x, am: Date.now() }); if (ok && ui.an === x) ui.an = null; return ok; }
const newsBox = () => { const n = V.me.news.filter(x => x.rd === V.round); return n.length ? `<div class="pan"><h3>Neu heute Nacht</h3>${n.map(x => `<p>${esc(x.x)}</p>`).join('')}</div>` : ''; };
const said = () => V.said?.length ? `<div class="pan" style="text-align:left">${V.said.map(x => `<p><b>${nm(x.id)}:</b> ${esc(x.x)}</p>`).join('')}</div>` : '';
const last5 = () => V.word ? `<div class="paper"><small>Das Geisterwort</small><p>${esc(V.word)}</p></div>` : '';
const mine = () => `<div class="pan"><h3>Meine Geheimnisse</h3><p class="soft">Gedrückt halten, um alles zu sehen.</p>${card(V.me.r)}${kartenwahl()}<div class="sec" style="display:grid;gap:10px"><p><b>${rn(V.me.r)}${V.me.was && V.me.was !== V.me.r ? ', früher ' + rn(V.me.was) : ''}${V.me.w && !R[V.me.r].w ? ', jetzt ein Wolf' : ''}.</b> ${esc(RD[V.me.r].d)}</p>${V.env && V.env.k !== 'leer' ? `<p><b>${{ tip: 'Tipp', bluff: 'Falscher Tipp', auf: 'Auftrag', zwang: 'Zwang' }[V.env.k]}:</b> ${esc(V.env.x)}</p>` : ''}${V.me.love ? `<p><b>Liebe:</b> ${nm(V.me.love)}</p>` : ''}${V.me.info.map(x => `<p>${esc(x)}</p>`).join('')}${V.me.news.slice(-6).reverse().map(x => `<p class="soft">Nacht ${x.rd}: ${esc(x.x)}</p>`).join('')}</div></div>`;
function fields(t) {
  // Der Urwolf entscheidet ganz oben, sonst übersieht man den Knopf unter dem Sitzkreis
  return [...t.f].sort((a, b) => (b.k === 'inf') - (a.k === 'inf')).map(f => {
    if (f.k === 'inf') return `<div class="pan"><h3>${V.who === 'host' ? 'Der Urwolf ist dabei: Was passiert mit dem Opfer?' : 'Was passiert mit dem Opfer?'}</h3><div class="chips">${tog('setz:inf', '', !sel.inf, 'Töten')}${tog('setz:inf', '1', !!sel.inf, 'In einen Wolf verwandeln')}</div><p class="soft">${V.who === 'host' ? 'Frag nur den Urwolf, zum Beispiel mit Daumen hoch oder runter. ' : ''}Verwandeln geht nur einmal pro Spiel.</p></div>`;
    const v = sel[f.k]; let h = f.label ? `<h3>${esc(f.label)}</h3>` : ''; if (f.hint) h += `<p class="soft">${esc(f.hint)}</p>`;
    if (f.t === 'pick') h += V.who === 'host' && ui.kreis ? ring(p => { const on = (v || []).includes(p.id); return f.opts.includes(p.id) ? face(p, on, 'pick:' + f.k) : `<div class="face out">${photo(p)}<b>${esc(p.n)}</b></div>`; }) : `<div class="faces">${f.opts.map(id => face(P(id), (v || []).includes(id), 'pick:' + f.k, f.k === 'kill' && V.pack ? V.pack.filter(q => q.x === id).map(q => esc([...P(q.id).n].slice(0, 2).join(''))).join(' ') : '')).join('')}</div>${f.k === 'kill' && V.pack?.length ? `<p class="soft">Dein Rudel: ${V.pack.map(q => `${nm(q.id)} ${q.x ? 'will ' + nm(q.x) : 'überlegt noch'}`).join(', ')}</p>` : ''}`;
    if (f.t === 'choice') h += `<div class="chips">${f.opts.map(o => tog('choose:' + f.k, o[0], v === o[0], o[1])).join('')}</div>`;
    if (f.t === 'toggle') h = `<button data-a="flip:${f.k}" class="${v ? 'on' : ''}" aria-pressed="${!!v}" style="width:100%">${esc(f.label)}</button>${f.hint ? `<p class="soft">${esc(f.hint)}</p>` : ''}`;
    if (f.t === 'text') h += `<input type="text" id="msg" data-f="${f.k}" maxlength="${f.max}" autocomplete="off" aria-label="${esc(f.label)}" value="${esc(v)}">`;
    return `<div class="pan">${h}</div>`;
  }).join('');
}
/* Abschlussstatistik */
function statistik(small) {
  const dead = V.P.filter(p => p.end !== 'Hat überlebt'), key = p => { const m = p.end.match(/^(Nacht|Tag) (\d+)/); return m ? +m[2] * 2 + (m[1] === 'Tag' ? 1 : 0) : 99; }, S = V.stat || {}, mx = Math.max(1, ...V.P.map(p => S[p.id]?.sus || 0)), any = V.P.some(p => S[p.id]?.sus || S[p.id]?.st);
  return `<h2>Statistik</h2><h3>So lief das Spiel</h3>${dead.sort((a, b) => key(a) - key(b)).map(p => `<div class="li">${photo(p)}<div class="grow"><b>${esc(p.n)}</b>, ${rn(p.r)}<br><span class="soft">${esc(p.end)}</span></div></div>`).join('') || '<p>Niemand ist ausgeschieden.</p>'}<p><b>Überlebt:</b> ${names(V.P.filter(p => p.end === 'Hat überlebt').map(p => p.id)) || 'niemand'}</p>
  ${V.titles.length ? `<h3>Auszeichnungen</h3>${V.titles.map(x => `<div class="li">${photo(P(x.id))}<div class="grow"><b>${esc(x.t)}: ${nm(x.id)}</b><br><span class="soft">${esc(x.d)}</span></div></div>`).join('')}` : ''}
  ${any && !small ? `<h3>Verdächtigungen und Stimmen</h3>${[...V.P].sort((a, b) => S[b.id].sus - S[a.id].sus).map(p => { const x = S[p.id]; return `<div class="vt"><b>${esc(p.n)}</b><span style="width:${Math.max(2, x.sus / mx * 100)}%"></span><b>${x.sus}</b></div>${x.st ? `<p class="soft" style="margin-top:-8px">${x.tr} von ${x.st} eigenen Stimmen trafen Wölfe${x.aufg ? `, ${x.auf} von ${x.aufg} Aufträgen geschafft` : ''}</p>` : ''}`; }).join('')}` : ''}`;
}
const winText = () => ({ dorf: 'Das Dorf gewinnt', wolf: 'Die Wölfe gewinnen', paar: 'Das Liebespaar gewinnt', weiss: 'Der Weiße Werwolf gewinnt', floete: 'Der Flötenspieler gewinnt', engel: 'Der Engel gewinnt', niemand: 'Niemand gewinnt', pest: F() ? 'Alle waren nur krank' : 'Die Schwarze Pest gewinnt', heilung: 'Das Dorf durchschaut die Pest' }[V.won] || '');

/* ---------- Dorf auf dem iPad ---------- */
let cnt = null, cred = { i: 0, t: null }, bphase = '';
const credStop = () => { clearTimeout(cred.t); cred = { i: 0, t: null }; };
function board(o) {
  const key = V.ph + V.sub + V.round;
  shell('board', '<div class="board"><header><div id="bh"></div><div class="hb"><span id="bz"></span><span id="bc"></span><button class="small" data-a="sound" id="snd">Ton und Musik</button></div></header><div id="panel"></div><div class="town" id="town"></div></div>');
  T.set(isDay() ? 'day' : 'night'); T.setDuck(V.duck);
  const fresh = V.sub === 'dawn' || V.sub === 'dusk' ? V.fresh : [];
  put('bh', V.ph === 'lobby' ? '<h1>Düsterwald</h1>' : `<h1>${{ check: 'Der Gegencheck', roles: 'Die Karten sind verteilt', night: 'Nacht ' + V.round, day: 'Tag ' + V.round, end: winText(), credits: 'Abspann' }[V.ph]}</h1><p>${V.ph === 'day' ? V.P.filter(p => p.alive).length + (F() ? ' sind noch da' : ' leben noch') : ''}</p>`);
  $('#town').style.setProperty('--c', V.P.length <= 13 ? Math.max(8, V.P.length) : Math.ceil(V.P.length / 2));
  $('#town').classList.toggle('viele', V.P.length > 13); $('#town').classList.toggle('weg', V.ph === 'day' && V.sub === 'talk' && !!V.ali?.length); if (!board.ro && window.ResizeObserver) board.ro = new ResizeObserver(() => role === 'board' && fit()); if (board.ro && board.el !== $('#panel')) { board.ro.disconnect(); board.el = $('#panel'); for (const x of [board.el, $('#town')]) board.ro.observe(x); }
  if (V.ph !== 'credits') credStop();
  put('town', ['credits', 'roles'].includes(V.ph) || (V.ph === 'lobby' && !V.P.length) ? '' : V.P.map((p, i) => `<div class="hs ${p.alive ? '' : 'dead'} ${fresh.includes(p.id) ? 'new' : ''} ${V.ph === 'day' && ['defend', 'vote'].includes(V.sub) && V.acc.includes(p.id) ? 'acc' : ''}">${house(i)}${photo(p, 'win')}${V.cap === p.id && p.alive ? '<span class="cap">Hauptmann</span>' : ''}<b>${esc(p.n)}</b>${p.r ? `<small>${rn(p.r)}</small>` : p.depp ? '<small>Dorftrottel</small>' : ''}</div>`).join(''));
  put('bc', V.ph === 'day' || V.ph === 'end' || V.ph === 'credits' ? chronKnopf() : '');
  put('bz', (store('host') || {})[code] ? '<button class="small" data-a="zuerz">Zurück zum Erzähler</button>' : '');
  if (key !== bphase) { const was = bphase; bphase = key; clearTimeout(board.n); const pc = $('#panel').classList; pc.remove('neu', 'abend'); if (was && ['dawn', 'dusk'].includes(V.sub)) { pc.add('neu'); if (V.sub === 'dusk') pc.add('abend'); board.n = setTimeout(() => pc.remove('neu', 'abend'), 9000); } if (was || o) cue(); if (V.sub === 'count') startCount(); else stopCount(); }
  if (V.bear && !board.b) { board.b = 1; setTimeout(T.growl, 5200); } if (!V.bear) board.b = 0;
  if (V.sub !== 'count') put('panel', boardPanel());
  if (V.ph === 'credits') credits();
}
function cue() {
  if (V.ph === 'night') T.howl(); if (V.ph === 'day' && V.sub === 'dawn') { T.rooster(); setTimeout(T.bell, 1500); if (V.fresh.length) setTimeout(T.toll, 2600); }
  if (V.sub === 'dusk' && V.fresh.length) T.toll(); if (['alibi', 'buerge', 'accuse', 'vote', 'defend'].includes(V.sub)) T.gong(); if (V.ph === 'end') { ['dorf', 'heilung'].includes(V.won) ? T.bell() : T.howl(); }
}
const deadRow = a => a.length ? `<div class="dead2">${a.map(id => { const p = P(id); return `<figure class="s2"><div class="row nw">${photo(p, 'ph huge')}${p.r ? `<span class="flip"><img src="karten/Rueckseite-Siegel.webp" alt="">${img(p.r, 'k', p.id)}</span>` : ''}</div><b>${esc(p.n)}${p.r ? `<span class="s3">: ${rn(p.r)}</span>` : ''}</b></figure>`; }).join('')}</div>` : '';
const quip = () => V.quip && V.story ? `<p class="soft" style="font-size:20px">${esc(V.quip)}</p>` : '';
const texts = () => (V.texts || []).map(x => `<p>${esc(x)}</p>`).join('');
function boardPanel() {
  if (V.ph === 'lobby') return `<div class="pan row" style="display:flex;justify-content:center;gap:34px">${qr(base + '?c=' + V.code)}<div style="text-align:left;display:grid;gap:8px;max-width:420px"><h2>Scannt mich mit dem Handy</h2><p>Oder gebt auf der Startseite diesen Code ein:</p><div class="code">${esc(V.code)}</div><p>${V.P.length ? V.P.length + (V.P.length === 1 ? ' Person ist' : ' Leute sind') + ' im Dorf' : 'Noch ist das Dorf leer'}</p></div></div>`;
  if (V.ph === 'check') return `<div class="pan"><h2>Stimmt alles?</h2><p>Schaut auf euer Handy und dann in die Runde. Wer hat geschummelt?</p><p>${V.n.wait ? `Es fehlen noch ${V.n.wait} von ${V.n.all}.` : 'Alle sind fertig.'}</p></div>`;
  if (V.ph === 'roles') return `<div class="pan"><p style="text-align:left">${esc(V.say)}</p></div>`;
  if (V.ph === 'night') return `<div class="pan"><h2>${V.st > 3 ? 'Gleich graut der Morgen' : 'Das Dorf schläft'}</h2><p>${V.st > 3 ? (V.kl ? 'Lasst die Augen noch kurz zu.' : 'Legt die Handys hin.') : V.kl ? 'Alle schließen die Augen. Niemand spricht.' : 'Alle schauen auf ihr eigenes Handy. Niemand spricht.'}</p></div>`;
  if (V.ph === 'end') return V.story ? `<div class="pan"><p>${esc(V.say)}</p></div>` : '';
  if (V.ph === 'credits') return '<div id="cred" data-a="weiter"></div>';
  const wait = V.n?.wait ? `<p>Es fehlen noch ${V.n.wait} von ${V.n.all}.</p>` : ''; const pend = V.shot ? `<div class="pan"><h2>${nm(V.shot)} hebt die Armbrust</h2><p>Der letzte Schuss gehört dem Jäger.</p></div>` : V.succ ? `<div class="pan"><h2>${nm(V.succ)} ernennt einen Nachfolger</h2></div>` : '';
  let ev; const cl = V.clue ? `<div class="paper"><small>Spur am Tatort</small><p>${esc(V.clue)}</p></div>` : '', word = V.word ? `<div class="paper"><small>Die Geister flüstern</small><p>${esc(V.word)}</p></div>` : ''; ev = V.ev ? `<div class="paper"><small>${EV[V.ev][0]}</small><p>${EV[V.ev][1]}</p></div>` : spukZettel();
  ev += (['dawn', 'talk', 'accuse', 'vote'].includes(V.sub) && !V.zwei ? briefZettel() : '') + zettelPan();
  const tm = V.tm ? '<div class="pan" style="padding:14px 44px"><div class="time" id="clock"></div></div>' : '';
  switch (V.sub) {
    case 'dawn': return `<div class="pan s1">${deadHead()}${V.story ? `<p>${esc(V.say)}</p>${quip()}` : ''}</div>${deadRow(V.fresh)}<div class="s4" style="display:grid;gap:16px;justify-items:center">${V.texts?.length ? `<div class="pan">${texts()}</div>` : ''}${pend}${V.book ? `<div class="paper"><small>Notizbuch von ${esc(V.book.n)}</small><p>${V.book.x.map(esc).join('\n')}</p></div>` : ''}${ev}${cl}${V.sus?.length || V.trust?.length ? `<p class="kurzinfo">${V.sus?.length ? `Am meisten verdächtigt: <b>${names(V.sus)}</b>. ` : ''}${V.trust?.length ? `Am meisten Vertrauen: <b>${names(V.trust)}</b>.` : ''}</p>` : ''}</div>`;
    case 'alibi': return `<div class="pan"><h2>Wo wart ihr gestern Abend?</h2><p>${V.hv ? 'Sagt reihum, wo ihr wart und wen ihr dort gesehen habt.' : 'Tragt euer Alibi am Handy ein. Gleich wird alles auf einmal aufgedeckt.'}</p>${wait}</div>`;
    case 'elect': return `<div class="pan"><h2>Wer wird Hauptmann?</h2><p>${V.hv ? 'Zeigt mit der Hand.' : 'Wählt auf euren Handys.'}</p>${wait}</div>`;
    case 'buerge': return `<div class="pan"><h2>${nm(V.bu.w)}, für wen bürgst du?</h2><p>Wer am Ende keinen Fürsprecher hat, muss sich verteidigen.</p></div>${buergListe()}`;
    case 'talk': if (V.ask) return `${frageZettel()}${tm}${cl}`; if (V.ali?.length) return `<div class="zwei">${aliPan()}<div class="seite">${tm}${cl}${ev}${word}</div></div>`; return `${tm}<div class="wand">${ev}${cl}${word}${said()}</div>${quip() ? `<div class="pan">${quip()}</div>` : ''}`;
    case 'accuse': return `<div class="pan"><h2>Wen zeigt ihr an?</h2><p>${V.hv ? 'Zeigt bei drei gleichzeitig auf jemanden.' : 'Wählt auf euren Handys.'} Die zwei Meistgenannten kommen ins Verhör.</p>${wait}</div><div class="wand">${ev}${cl}${word}</div>`;
    case 'defend': return `<div class="pan"><h2>${nm(V.acc[V.di])}, verteidige dich!</h2></div>${tm}`;
    case 'vote': return `<div class="pan"><h2>${V.zwei ? 'Halt! Es wird noch einmal abgestimmt!' : 'Stimmt ab!'}</h2>${V.zwei ? '<p>Der Stotternde Richter verlangt eine zweite Abstimmung.</p>' : V.acc?.length === 2 && V.acc.every(id => P(id).alive) ? `<p>${names(V.acc)} mussten sich verteidigen.</p>` : ''}${wait}</div><div class="wand">${ev}${cl}${word}</div>`;
    case 'dusk': return `<div class="pan s1">${deadHead()}${V.story && V.say ? `<p>${esc(V.say)}</p>` : ''}${quip()}</div>${depp()}${deadRow(V.fresh)}<div class="s4" style="display:grid;gap:16px;justify-items:center">${V.texts?.length ? `<div class="pan">${texts()}</div>` : ''}${pend}</div>`;
  }
  return '';
}
function stopCount() { clearTimeout(cnt?.t); cnt = null; }
const wn = t => t === '-' ? '„Niemand“' : nm(t);
function startCount() {
  stopCount(); const r = V.res, me = cnt = { i: 0, n: {} }; delete last.panel;
  const draw = (line, end) => { const m = Math.max(1, ...Object.values(r.fog ? {} : r.n)), ks = Object.keys(me.n).sort((a, b) => me.n[b] - me.n[a]); put('panel', `<div class="pan" style="width:min(860px,94vw)"><div class="last">${line}</div><div class="votes">${ks.map(k => `<div class="vt"><b>${wn(k)}</b><span style="width:${me.n[k] / m * 100}%"></span><b>${me.n[k]}</b></div>`).join('')}</div>${end || ''}</div>`); };
  const verdict = () => { T.gong(); draw(r.t ? `${nm(r.t)} muss gehen` : r.tie ? 'Gleichstand. Niemand geht.' : r.nie ? 'Das Dorf hat entschieden: Heute geht niemand' : 'Niemand geht', quip()); };
  if (r.fog || !r.b.length) { let k = 0; draw('Der Nebel verschluckt die Stimmen …'); const f = () => { if (cnt !== me) return; T.hit(.25 + k * .02); if (++k < 22) me.t = setTimeout(f, 170 - k * 4); else me.t = setTimeout(verdict, 900); }; return f(); }
  draw('Die Stimmen werden aufgedeckt …');
  const next = () => { if (cnt !== me) return; if (me.i >= r.b.length) { me.t = setTimeout(() => cnt === me && verdict(), 1300); return; } const b = r.b[me.i++]; if (b.t) me.n[b.t] = (me.n[b.t] || 0) + b.w; T.hit(.8); draw(!b.f ? `Der anonyme Brief bringt ${nm(b.t)} zwei Stimmen` : b.t ? `${nm(b.f)} stimmt für ${wn(b.t)}${b.w > 1 ? ', doppelt' : ''}` : `${nm(b.f)} enthält sich`); const wait = me.i === r.b.length - 1 ? 2300 : Math.max(900, 1700 - me.i * 90); let q = wait / 95; const roll = () => { if (cnt !== me) return; T.hit(.1 + Math.random() * .08); if (--q > 0) me.t = setTimeout(roll, 95); else next(); }; me.t = setTimeout(roll, 350); };
  me.t = setTimeout(next, 1600);
}
/* Der Abspann als Theaterabend: jede Person kommt einmal auf die Bühne */
// Jeder Spruch kommt im selben Abspann nur einmal vor, solange noch passende übrig sind
function kritik(p, da) {
  const x = V.stat[p.id] || {}, wolf = p.w || R[p.r0].w, lebt = p.end === 'Hat überlebt', tag = /hingerichtet|verbannt/.test(p.end), h = [...p.n].reduce((a, c) => a + c.charCodeAt(0), V.round), L = [], w = a => { L.push(a.map((_, i) => a[(h + i) % a.length])); };
  if (/^Nacht 1:/.test(p.end)) w(['Ein kurzer Auftritt, aber was für ein Abgang.', 'Kam, legte sich schlafen und verpasste den Rest des Stücks.', 'Der Auftritt war kurz. Die Lücke danach war riesig.']);
  if (wolf && lebt) w(['So harmlos hat noch niemand geschaut. Das ganze Dorf fiel darauf herein.', 'Tagsüber besorgt, nachts hungrig. Eine Glanzleistung.', 'Hat gelogen, ohne rot zu werden. Bitte nie Geld leihen.', 'Das Dorf hätte schwören können, dass hier alles stimmt.']);
  if (wolf && tag) w(['Vergaß im entscheidenden Moment, unschuldig zu schauen.', 'Ein Wolf im Schafspelz, aber der Reißverschluss stand offen.', 'Stark gespielt, bis das Dorf genauer hinsah.', 'Hatte für alles eine Erklärung. Außer für die Pfotenabdrücke.', 'Fast perfekt getarnt. Das Heulen hätte nicht sein müssen.']);
  if (wolf && !lebt) w(['Auch Wölfe haben manchmal Pech.', 'Mit diesem Abgang hatte das Rudel nicht gerechnet.', 'Der Jäger wurde kurz selbst zur Beute.']);
  if (x.st >= 2 && x.tr === x.st) w(['Jede Stimme ein Treffer. Hat da jemand ins Textbuch geschaut?', 'Eine Nase wie ein Spürhund. Jede einzelne Stimme traf einen Wolf.']);
  if (!wolf && x.sus >= 4) w(['Völlig unschuldig und trotzdem ständig verdächtigt. Das liegt bestimmt am Gesicht.', 'Hat nichts getan. Geglaubt hat es leider niemand.', 'Der Lieblingsverdächtige des Abends. Mit Abstand.', 'Hat sich so oft verteidigt, dass es schon verdächtig klang.', 'Unschuldig wie ein Lamm. Leider mit dem Blick eines Wolfs.']);
  if (x.st >= 2 && !x.tr) w(['Stimmte mit voller Überzeugung ab. Leider immer für die Falschen.', 'Die Wölfe bedanken sich herzlich für die Unterstützung.', 'Hatte immer einen Verdacht. Nur nie den richtigen.', 'Zielte mutig und traf zuverlässig daneben.']);
  if (lebt) w(['Steht am Ende noch auf der Bühne. Das schaffen nicht viele.', 'Überlebt! Vielleicht Können, vielleicht Glück. Das Publikum nimmt beides.', 'Blieb bis zum Schluss. Jemand muss ja die Hühner füttern.', 'Hat alles überstanden und tut jetzt so, als wäre das geplant gewesen.', 'Schlief jede Nacht tief und fest. Beneidenswert.']);
  if (tag) w(['Vom eigenen Dorf ausgebuht und trotzdem mit Haltung abgegangen.', 'Die letzte Rede war gut. Nur zugehört hat niemand.', 'Das Dorf war sich sicher. Das Dorf lag falsch.', 'Ging erhobenen Hauptes. Das Dorf schaut seitdem auf den Boden.']);
  if (!wolf && !lebt && !tag) w(['Wurde vermisst. Zumindest vom Bäcker.', 'Ein solider Auftritt mit plötzlichem Ende.', 'Ging viel zu früh. Das Publikum verlangt eine Zugabe.', 'Hinterließ eine offene Tür und viele Fragen.', 'Wollte nur kurz nachsehen, was da draußen ist.']);
  if (!wolf) w(['Spielte seine Rolle mit Herz. Welche Rolle, war nicht immer klar.', 'Hatte einen Plan. Er blieb bis zuletzt geheim.', 'Trug zur Verwirrung bei. Und zwar erheblich.', 'Das Huhn war sichtlich beeindruckt.', 'Nächstes Mal bitte mit eigener Garderobe.']);
  const alle = L.flat(), x1 = alle.find(t => !da.has(t)) || alle[0]; da.add(x1); return x1;
}
function zahlen(p) {
  const x = V.stat[p.id] || {}, m = p.end.match(/^(Nacht|Tag) (\d+)/), nn = m ? +m[2] - (m[1] === 'Nacht' ? 1 : 0) : V.round, o = [`${nn} ${nn === 1 ? 'Nacht' : 'Nächte'} überstanden`]; if (x.sus) o.push(`${x.sus}-mal verdächtigt`); if (x.st) o.push(`${x.tr} von ${x.st} Stimmen gegen Wölfe`); if (x.auf) o.push(`${x.auf} ${x.auf === 1 ? 'Auftrag' : 'Aufträge'} geschafft`); if (p.love) o.push('verliebt in ' + nm(p.love));
  return `<div class="zahl">${o.map(z => `<span>${z}</span>`).join('')}</div>`;
}
function credits(vor) {
  if (cred.t && !vor) return; clearTimeout(cred.t);
  const key = p => { const m = p.end.match(/^(Nacht|Tag) (\d+)/); return m ? +m[2] * 2 + (m[1] === 'Tag' ? 1 : 0) : 99; }, wer = [...V.P].sort((a, b) => key(a) - key(b));
  const da = new Set(), spr = new Map(wer.map(p => [p.id, kritik(p, da)]));
  const S = [() => `<div class="akt pan"><p class="in">Vorhang auf für</p><h1>Die Nacht der Werwölfe</h1><p class="krit">Ein Stück in ${V.round} ${V.round === 1 ? 'Akt' : 'Akten'}, gespielt von ${V.P.length} Verdächtigen</p></div>`,
    ...wer.map(p => () => `<div class="akt pan ${rollenbild(p) ? 'bild' : ''}">${rollenbild(p) ? `<div class="buehnenbild"><img class="gem" src="${rollenbild(p)}" alt="${rn(p.r0)}">${photo(p)}</div>` : `<div class="paar">${photo(p)}${img(p.r0, 'k', p.id)}</div>`}<div class="info"><div class="wer"><h1>${esc(p.n)}</h1><p class="in">in der Rolle</p><h2>${rn(p.r0)}${p.was && p.r !== p.r0 && p.r0 !== 'engel' ? ', später Werwolf' : p.w && !R[p.r0].w ? ', später Wolf' : ''}</h2></div><p class="krit">${spr.get(p.id)}</p>${zahlen(p)}<p class="soft">${esc(p.end)}</p><div class="preise">${V.titles.filter(t => t.id === p.id).map(t => `<div class="preis">${esc(t.t)}: ${esc(t.d)}</div>`).join('')}</div></div></div>`),
    () => `<div class="akt pan"><h1>Applaus für alle!</h1><h2>${esc(winText())}</h2><div class="alle">${wer.map(p => photo(p)).join('')}</div></div>`, () => `<div class="pan stat">${statistik(1)}</div>`];
  if (!credits.pre) { credits.pre = 1; for (const k of ['mond', 'huhn']) { const x = new Image(); x.id = k; x.className = 'ebene'; x.alt = ''; x.src = `bilder/theater-${k}.webp`; document.body.append(x); } wer.forEach(p => { const u = rollenbild(p); if (u) new Image().src = u; }); }
  if (vor && cred.i >= S.length) return;
  // Die alte Szene gleitet nach rechts hinaus, die neue kommt von links. Das neue Bild ist vorher fertig geladen, damit nichts ruckelt
  const show = async () => {
    const n = cred.i++, lauf = cred; if (!S[n]) return; clearTimeout(cred.t); cred.t = 1;
    const x = document.createElement('div'); x.innerHTML = S[n](); const neu = x.firstElementChild;
    await Promise.race([Promise.all([...neu.querySelectorAll('img')].map(b => b.decode().catch(() => {}))), new Promise(f => setTimeout(f, 900))]);
    const e = $('#cred'); if (!e || cred !== lauf || cred.i !== n + 1) return;
    const alt = e.firstElementChild, ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (alt && !ruhig) {
      const q = alt.getBoundingClientRect(), w = document.createElement('div'), b = alt.offsetWidth; w.className = 'abgang'; w.style.cssText = `left:${q.left}px;top:${q.top}px`;
      alt.classList.remove('rein'); alt.style.cssText = `width:${b}px;max-width:none;top:0;animation:none;transform-origin:0 0;transform:scale(${q.width / b})`; w.append(alt); document.body.append(w); setTimeout(() => w.remove(), 2250); neu.classList.add('rein');
    }
    document.body.classList.toggle('ohnehuhn', n === S.length - 1); document.body.classList.toggle('mondvorn', neu.classList.contains('bild')); e.replaceChildren(neu); fit(); if (n && n < S.length - 1) T.applaus(n === S.length - 2 ? 5 : 2.6);
    cred.t = cred.i < S.length ? setTimeout(show, n ? 10500 : 5500) : 1;
  };
  cred.t = 1; show();
}
/* Eigene Musik bleibt auf diesem Gerät gespeichert */
const idb = () => new Promise((a, b) => { const q = indexedDB.open('werwolf', 1); q.onupgradeneeded = () => q.result.createObjectStore('m'); q.onsuccess = () => a(q.result); q.onerror = () => b(q.error); });
const dbDo = async (m, f) => { const d = await idb(); return new Promise((a, b) => { const q = f(d.transaction('m', m).objectStore('m')); q.onsuccess = () => a(q.result); q.onerror = () => b(q.error); }); };
async function soundOn() { if (!T.start()) return toast('Dieser Browser kann hier keinen Ton abspielen.'); for (const k of ['day', 'night']) if (!T.has(k)) try { const b = await dbDo('readonly', s => s.get(k)); if (b) T.own(k, b); } catch { } }
function soundDlg() {
  const d = $('#dlg'); d.innerHTML = `<div><h2>Ton und Musik</h2><div class="row"><button class="${T.isOn() ? 'on' : ''}" data-a="mute">${T.isOn() ? 'Ton ist an' : 'Ton einschalten'}</button><button data-a="full">Vollbild</button></div><label>Musik<input type="range" id="vm" min="0" max="100" value="${T.vol.music * 100}"></label><label>Geräusche<input type="range" id="vf" min="0" max="100" value="${T.vol.fx * 100}"></label>${[['day', 'Tag'], ['night', 'Nacht']].map(([k, l]) => `<div class="row"><b class="grow">Musik für ${l === 'Tag' ? 'den Tag' : 'die Nacht'}: ${T.has(k) ? 'eigene Datei' : 'eingebaut'}</b><button class="small" data-a="file" data-v="${k}">Datei wählen</button>${T.has(k) ? `<button class="small" data-a="nofile" data-v="${k}">Entfernen</button>` : ''}</div>`).join('')}<p class="soft">Eigene Dateien bleiben nur auf diesem Gerät. Für Spotify tippt der Erzähler auf seine Playlist-Knöpfe, dann stelle hier die Musik leise.</p><div><button class="go" data-a="close">Fertig</button></div></div>`; if (!d.open) d.showModal();
}
const music = document.createElement('input'); music.type = 'file'; music.accept = 'audio/*'; music.id = 'mus'; music.hidden = true; document.body.append(music);
music.onchange = async () => { const f = music.files[0], k = music.dataset.k; music.value = ''; if (!f) return; T.own(k, f); try { await dbDo('readwrite', s => s.put(f, k)); } catch { } soundDlg(); };

/* ---------- Erzähler ---------- */
const OPT = {
  spur: ['Spuren am Morgen', 'Das Dorf sieht jeden Tag einen Hinweis auf die Wölfe. Ausgeschaltet entfallen auch die Fragen zum Aussehen.'],
  check: ['Gegencheck', 'Vor dem Start prüfen alle kurz die Angaben der anderen.'],
  tipps: ['Geheime Tipps', 'Jede Nacht bekommt eine Person einen Tipp und ein Wolf einen falschen zum Bluffen.'],
  falsch: ['Unsichere Tipps', 'Etwa jeder vierte geheime Tipp ist falsch.'],
  auf: ['Geheime Aufträge', 'Viele bekommen jede Nacht eine kleine Aufgabe für den Tag.'],
  start: ['Startwissen', 'Einige Dorfbewohner kennen am Anfang eine Kleinigkeit.'],
  geist: ['Geisterwort', 'Ausgeschiedene dürfen einmal pro Spiel gemeinsam ein Wort ins Dorf schicken.'],
  wette: ['Geisterwetten', 'Ausgeschiedene können tippen, wen das Dorf wählt und wer am Morgen fehlt. Das beeinflusst das Spiel nicht.'],
  buerge: ['Bürgen statt anklagen', 'Der Reihe nach nimmt jeder jemanden in Schutz. Die letzten zwei ohne Fürsprecher müssen sich verteidigen, dann wird zwischen ihnen abgestimmt.'],
  frage: ['Geisterbefragung', 'Einmal pro Spiel, ab Tag 2, stellt das Dorf dem ersten Toten eine Frage. Er antwortet nur mit Ja oder Nein. Tote Wölfe dürfen lügen.'],
  pest: ['Die Schwarze Pest', 'Es gibt keinen einzigen Wolf, aber niemand weiß es. Du tust nur so. Das Dorf gewinnt, wenn es das durchschaut. Gilt nur für die nächste Runde.'],
  spuk: ['Spuk', 'Ausgeschiedene können nachts abstimmen, welche kleine Regel am nächsten Tag für alle gilt, zum Beispiel nur flüstern.'],
  nwolf: ['', 'Übernachtet sie bei einem Wolf, stirbt sie. Ausgeschaltet stirbt sie nur, wenn die Wölfe ihren Gastgeber holen.'],
  story: ['Geschichten und Sprüche', 'Ausgeschaltet gibt es nach dem Intro nur Fakten: wer ausscheidet, mit Bild und Rollenkarte.'],
  tot: ['Rollen der Toten aufdecken', 'Ausgeschaltet erfährt nur der Erzähler, welche Rolle jemand hatte.'],
  nie: ['„Niemand“ wählbar', 'Bei jeder Abstimmung kann man auch dafür stimmen, dass heute niemand gehen muss.'],
  hauptmann: ['Hauptmann', 'Wird am ersten Tag gewählt, seine Stimme zählt doppelt.'],
  faehrte: ['Fährtenleger', 'Ein Wolf darf einmal jemanden wie einen Wolf aussehen lassen.'],
  serum: ['Wahrheitsserum', 'Ersetzt den Todestrank der Hexe.'],
  rolle: ['Seherin sieht die genaue Rolle', 'Ausgeschaltet erfährt sie nur, ob jemand ein Wolf ist.'],
  nebel: ['Nebel', 'An manchen Tagen bleibt geheim, wer für wen stimmt.'],
  kurz: ['Kurzer Tag', 'Nach der Diskussion wird sofort abgestimmt, ohne Verhör und Verteidigung.'],
  alibi: ['Alibis am ersten Tag', 'Alle sagen, wo sie am Vorabend waren und wen sie gesehen haben. Die Wölfe müssen sich etwas ausdenken.'],
  zettel: ['Anonyme Zettel', 'Jeder kann einmal pro Spiel heimlich am Handy einen Zettel schreiben. Er hängt am nächsten Morgen im Dorf und muss nicht stimmen.'],
  chronik: ['Dorfchronik', 'Alle können frühere Spuren, Tote und Abstimmungen nachlesen.']
};
const GRP = [['tag', 'Der Tag', ['nie', 'buerge', 'kurz', 'hauptmann', 'nebel']], ['hinweis', 'Spuren und Tipps', ['alibi', 'zettel', 'spur', 'check', 'chronik', 'tipps', 'falsch', 'auf', 'start']], ['geister', 'Geister', ['frage', 'geist', 'wette', 'spuk']], ['rollen', 'Regeln für Rollen', ['tot', 'rolle', 'nwolf', 'faehrte', 'serum']], ['text', 'Geschichten', ['story']], ['pest', 'Geheime Variante', ['pest']]];
let lamp = { k: '', r: null, id: 0 };
async function ampel() {
  const n = V.P.length, k = JSON.stringify([n, V.cfg.mode, V.cfg.roles, V.cfg.weights, V.cfg.wolves, V.cfg.specials, V.cfg.wish, V.cfg.opt, V.cfg.min]); if (k === lamp.k) return; const id = ++lamp.id; lamp = { k, r: null, id }; if (n < 5) return;
  const { simulate } = await import('./sim.js'); const c = {}; let i = 0; const end = performance.now() + 2600;
  const go = () => { if (lamp.id !== id || V?.ph !== 'lobby') return; try { const t = performance.now(); while (performance.now() - t < 24) { const w = simulate(V.cfg, n).won || 'niemand'; c[w] = (c[w] || 0) + 1; i++; } } catch (e) { lamp.r = { e: String(e.message).replace(/^!/, '') }; return render(V); } if (performance.now() < end && i < 160) return setTimeout(go, 12); lamp.r = { i, dorf: Math.round((c.dorf || 0) / i * 100), wolf: Math.round((c.wolf || 0) / i * 100) }; lamp.r.rest = Math.max(0, 100 - lamp.r.dorf - lamp.r.wolf); render(V); }; setTimeout(go, 350);
}
function host() {
  const lobby = V.ph === 'lobby', kind = 'host-' + V.ph + V.sub + V.round;
  if (ui.drag) return;
  shell(lobby ? 'host-lobby' + (ui.tab || '') : kind, `<main class="wide"><div id="top" style="display:grid;gap:20px"></div><div id="body" style="display:grid;gap:20px"></div></main><div class="bar" id="bar"></div>`);
  if (lobby) { ampel(); return hostLobby(); }
  const w = V.waitFor, wait = w.length ? `<div class="pan"><h3>Es fehlen noch ${w.length}</h3><p>${w.map(nm).join(', ')}</p><div><button class="small" data-a="h" data-v="force">Ohne sie weitermachen</button></div></div>` : '';
  const duck = `<div class="row"><button class="small ${V.duck ? 'on' : ''}" data-a="duck" aria-pressed="${V.duck}">${V.duck ? 'Musik ist leise' : 'Musik zum Vorlesen leiser'}</button></div>`, story = V.say ? `<p>${esc(V.say)}</p>${V.quip ? `<p>${esc(V.quip)}</p>` : ''}` : '', tale = V.story || V.ph === 'roles';
  const fate = ['dawn', 'dusk'].includes(V.sub), extra = (V.texts || []).map(x => `<p>${esc(x)}</p>`).join('');
  const read = fate ? `<div class="pan">${deadHead(true)}${extra}</div>${V.say && tale ? `<details class="pan"><summary>Geschichte dazu vorlesen</summary><div><div class="paper">${story}</div>${duck}</div></details>` : ''}` : V.say && tale ? `<div class="paper"><small>Zum Vorlesen</small>${story}</div>${duck}` : '';
  const steps = { check: ['Gegencheck', 'Alle prüfen, ob die Beschreibungen stimmen.' + (Object.keys(V.flags || {}).length ? ' <b>Bitte nachsehen: ' + Object.keys(V.flags).map(nm).join(', ') + '.</b>' : ''), 'Karten verteilen'], roles: ['Karten ansehen', 'Alle halten ihre Karte gedrückt. Lies inzwischen das Intro vor.', 'Die erste Nacht beginnt'], dawn: ['Morgen', 'Sag allen, wer es ist. Wer gerade ausgeschieden ist, darf einen letzten Satz sagen.', 'Weiter'], elect: ['Hauptmann wählen', 'Alle wählen auf dem Handy.', 'Wahl beenden'], alibi: ['Das Alibi', V.hv ? 'Alle sagen reihum, wo sie gestern Abend waren und wen sie dort gesehen haben. Die Wölfe müssen lügen.' : 'Alle tragen ihr Alibi am Handy ein. Danach wird alles gleichzeitig aufgedeckt.', V.hv ? 'Zur Diskussion' : 'Alibis aufdecken'], talk: ['Diskussion', V.tm ? 'Starte die Uhr, wenn alle bereit sind. Du kannst auch jederzeit ohne sie weitertippen.' : 'Redet, so lange ihr wollt. Tippe weiter, wenn alle fertig sind.', V.cfg.opt.buerge ? 'Zum Bürgen' : V.cfg.opt.kurz ? 'Zur Abstimmung' : 'Zum Verhör'], buerge: ['Bürgen', `${V.bu ? nm(V.bu.w) : ''} ist an der Reihe und nimmt jemanden in Schutz. Die letzten zwei ohne Fürsprecher kommen ins Verhör.`, 'Überspringen'], accuse: ['Verhör', 'Alle zeigen auf dem Handy jemanden an.', 'Anzeigen auswerten'], defend: ['Verteidigung', `${esc(P(V.acc?.[V.di]).n)} ${V.tm ? 'hat 30 Sekunden.' : 'darf sich verteidigen.'}`, V.di < (V.acc?.length || 0) - 1 ? 'Nächste Person' : 'Zur Abstimmung'], vote: ['Abstimmung', 'Alle stimmen auf dem Handy ab.', 'Stimmen auszählen'], count: ['Auszählung', 'Das iPad deckt die Stimmen einzeln auf. Warte den Trommelwirbel ab.', 'Urteil verkünden'], dusk: ['Abend', 'Verkünde das Urteil. Danach darf die Person einen letzten Satz sagen.', V.richt ? 'Zweite Abstimmung' : 'Nächste Nacht'], end: ['Das Spiel ist aus', esc(winText()), 'Abspann und Statistik'], credits: ['Abspann', 'Auf dem Dorf-Bildschirm kommen alle nacheinander auf die Bühne, danach die Statistik. Tippt dort auf das Bild, um schneller weiterzugehen.', ''] };
  let s = steps[V.ph === 'day' ? V.sub : V.ph]; if (V.ph === 'night') s = [`Nacht ${V.round}`, ['Zuerst: Liebespaar, Vorbild und Seiten.', 'Alle wählen auf ihrem Handy.', 'Hexe und einzelne Wölfe entscheiden. Die anderen beantworten eine Zwischenfrage.', 'Alle lesen ihren Umschlag.', 'Alle sind fertig. Bitte alle, die Handys hinzulegen.'][V.st], 'Der Morgen graut'];
  let call = '';
  if (V.kl && V.ph === 'night') {
    const ck = 'c' + V.round + V.st + (V.call?.k || ''); if (ck !== selKey) { selKey = ck; sel = {}; }
    s = [`Nacht ${V.round}`, V.call ? 'Ruf leise auf, warte auf das Zeichen und trag die Antwort ein.' : 'Alle Rollen waren dran. Alle Augen bleiben noch zu.', 'Der Morgen graut'];
    call = V.call ? callCard(V.call) : ''; const tl = V.tell || [], neu = tl.find(x => x.x.startsWith('Der Urwolf hat dich')); if (!V.call) call += einschlafen() + (neu ? `<div class="paper"><small>Neuer Wolf</small><p>${nm(neu.id)} ist jetzt ein Wolf. Tippe die Person leise an und zeig ihr das Wolfszeichen. Ab der nächsten Nacht wacht sie mit den Wölfen auf.</p></div>` : '') + `<div class="pan"><h3>${V.hid.length ? (F() ? 'Heute Nacht verschwindet' : 'Heute Nacht stirbt') : `Heute Nacht ${F() ? 'verschwindet' : 'stirbt'} niemand`}</h3>${V.hid.map(id => `<div class="row nw">${photo(P(id), 'ph big')}${img(V.sec[id].r, 'k mid', id)}<div><b>${nm(id)}</b><p>${rn(V.sec[id].r)}</p><p class="soft">${esc(V.sec[id].d)}</p></div></div>`).join('')}${tl.length ? `<details><summary>Alle Ergebnisse der Nacht</summary><div>${tl.map(x => `<p><b>${nm(x.id)}:</b> ${esc(x.x)}</p>`).join('')}</div></details>` : ''}</div>`;
  }
  let ent = '';
  if (V.hand || V.mt) { const hk = 'h' + V.round + V.sub + (V.zwei ? 2 : '') + (V.bu?.l.length ?? '') + V.st + (V.hand ? '' : V.mt.id + V.mt.t.key); if (hk !== selKey) { selKey = hk; sel = {}; } }
  if (V.hand) { s = { elect: ['Hauptmann wählen', 'Alle zeigen auf ihre Wahl. Tippe die gewählte Person an.'], accuse: ['Verhör', 'Alle zeigen gleichzeitig auf jemanden. Tippe die ein oder zwei Meistgenannten an.'], vote: ['Abstimmung', 'Stimmt per Handzeichen ab. Tippe an, wer gehen muss.' + (V.brief && !V.zwei ? ` <b>Der anonyme Brief zählt zwei Stimmen gegen ${nm(V.brief)}.</b>` : '')] }[V.sub].concat(''); ent = fields(V.hand); }
  else if (V.mt) ent = `<div class="paper"><small>Für ${nm(V.mt.id)} eintragen</small><p>${esc(V.mt.t.title)}</p></div>${V.mt.t.env ? `<p>Zeig der Person: ${esc(V.mt.t.env.x)}</p>` : ''}${fields(V.mt.t)}<div><button class="zeig" data-a="for">Eintragen</button></div>`;
  if (V.ph === 'roles') { const m = V.P.filter(p => p.man); if (m.length) ent = `<div class="pan"><h3>Karten zeigen</h3><p>Diese Personen haben kein Handy. Zeig ihnen nacheinander ihre Karte.</p><div class="chips">${m.map(p => tog('deal', p.id, ui.dealt?.[p.id + V.code], p.n)).join('')}</div></div>`; }
  if (V.win) s = [...s.slice(0, 2), 'Das Spiel ist entschieden'];
  const t = V.tm ? `<div class="pan"><div class="time" id="clock"></div><div class="row"><button data-a="h" data-v="time:go">${V.tm.end ? 'Pause' : 'Start'}</button><button data-a="h" data-v="time:add">1 Minute mehr</button></div></div>` : '';
  const be = ['end', 'credits'].includes(V.ph) ? `<div class="pan"><h3>Kein Dorf-iPad?</h3><p class="soft">Dann zeig den Abspann einfach hier. Oben rechts kommst du zurück zum Erzähler.</p><div><button class="zeig" data-a="zeigab">Abspann auf diesem Gerät zeigen</button></div></div>` : V.fr ? `<div class="pan"><h3>Geisterbefragung</h3><p>Lies die drei Fragen vor. Das Dorf sucht eine aus, ${nm(ersterTote())} antwortet.</p><div style="display:grid;gap:10px">${V.fr.map(x => `<button data-a="h" data-v="frage:${x[0]}" style="text-align:left">${esc(x[1])}</button>`).join('')}</div><div><button class="small" data-a="h" data-v="frage:ab">Doch nicht</button></div></div>` : V.wahr != null && V.ask ? `<div class="pan"><h3>${nm(V.ask.id)} antwortet</h3><p>${esc(V.ask.q)}</p>${P(V.ask.id).man ? `<p>Zeig dem Geist leise die Wahrheit: <b>${V.wahr ? 'Ja' : 'Nein'}</b>. Trag dann ein, was er antwortet.</p>` : '<p class="soft">Die Antwort kommt vom Handy des Geistes. Meldet er sich nicht, kannst du sie eintragen.</p>'}<div class="row"><button class="zeig" data-a="h" data-v="frage:ans:1">Ja</button><button class="zeig" data-a="h" data-v="frage:ans:0">Nein</button></div></div>` : V.kf ? '<div><button data-a="h" data-v="frage:start">Geisterbefragung starten</button></div>' : '';
  const ri = V.ri ? `<div><button data-a="h" data-v="richter">Der Richter hat das Zeichen gegeben</button></div>` : '';
  const pe = V.pest && ['night', 'day'].includes(V.ph) ? `<details class="pan"><summary>Geheime Variante</summary><div><p>Es gibt keinen einzigen Wolf. Nur du weißt das. Sind noch drei Personen übrig, gewinnt die Schwarze Pest.</p><p>Sagt das Dorf gemeinsam, dass es gar keine Wölfe gibt, gewinnt es sofort.</p><div><button data-a="ask" data-v="pest">Das Dorf hat es erkannt</button></div></div></details>` : '';
  const fo = V.force && ['talk', 'buerge', 'accuse', 'defend', 'vote'].includes(V.sub) && V.sec[V.force.id].alive ? `<div class="pan"><h3>Unter Zwang: ${nm(V.force.id)}</h3><p>Muss glaubhaft diese Rolle spielen: ${rn(V.force.r)}. Gibt sich die Person keine Mühe, darfst du eingreifen. Das ersetzt die Abstimmung.</p><div><button class="small" data-a="ask" data-v="doom">${F() ? 'Aus dem Dorf schicken' : 'Hinrichten'}</button></div></div>` : '';
  const g = V.ghost, gp = Object.entries(g?.props || {}).filter(x => x[1].ok === 0), gr = Object.values(g?.props || {}).some(x => x.ok === 1);
  const gh = !g?.used && (gp.length || gr) && !['end', 'credits'].includes(V.ph) ? `<div class="pan"><h3>Geisterwörter</h3>${gp.map(([id, x]) => `<div class="row"><b class="grow">${esc(x.w)}</b><button class="small" data-a="h" data-v="word:${id}:1">Passt auf 3 Lebende</button><button class="small" data-a="h" data-v="word:${id}:0">Ablehnen</button></div>`).join('')}${gr && V.ph === 'day' ? '<div><button data-a="h" data-v="draw">Ein Wort auslosen und zeigen</button></div>' : gr ? '<p class="soft">Mindestens ein Wort ist freigegeben. Tagsüber kannst du auslosen.</p>' : ''}</div>` : '';
  const mg = g && V.go && ['night', 'day'].includes(V.ph) ? V.P.filter(p => p.man && !p.alive || p.man && !V.sec[p.id].alive && !V.hid.includes(p.id)) : [], wq = mg.find(p => p.id === ui.gw);
  const gm = mg.length && (V.go.d || V.go.n || V.go.s) ? `<div class="pan"><h3>Geister ohne Handy</h3><p class="soft">Freiwillig: Will ein Geist wetten oder spuken, zeigt er dir leise seine Wahl.</p><div class="chips">${mg.map(p => tog('gw', p.id, ui.gw === p.id, p.n)).join('')}</div></div>${wq ? geisterKarten({ wette: V.cfg.opt.wette !== 0 && (V.go.d || V.go.n), spuk: V.cfg.opt.spuk !== 0 && V.go.s, go: V.go, tip: g.tips?.[wq.id] || {}, or: [0, 0], so: g.so || [], sv: g.sv?.[wq.id], sn: Object.values(g.sv || {}) }, wq.id) : ''}` : '';
  const cl = V.claims.map(c => `<div class="pan"><h3>${esc(c.n)} möchte zurück ins Spiel</h3><p>Auf einem neuen Gerät. Bestätige nur, wenn die Person wirklich vor dir sitzt.</p><div class="row"><button class="small on" data-a="h" data-v="claim:${c.id}:${c.k}:1">Ist richtig</button><button class="small" data-a="h" data-v="claim:${c.id}:${c.k}:0">Ablehnen</button></div></div>`).join('');
  const L = V.cfg.links, spot = L.day || L.night ? `<div class="row">${[['day', 'Tag-Playlist'], ['night', 'Nacht-Playlist']].filter(x => okLink(L[x[0]])).map(x => `<a class="btn" target="_blank" rel="noopener" href="${esc(L[x[0]])}"><button class="small" tabindex="-1">${x[1]} öffnen</button></a>`).join('')}</div>` : '';
  const auf = selKey, zu = (V.call || V.hand || V.mt) && ui.ub !== auf, people = zu ? '<div><button data-a="ub">Überblick zeigen</button></div>' : V.ph === 'check' ? `<div class="pan">${V.P.map(p => `<div class="li">${photo(p)}<div class="grow"><b>${esc(p.n)}</b><p class="soft" style="font-size:16px">${esc(looks(p.an)) || 'Keine Angaben'}</p></div></div>`).join('')}</div>` : `<div class="pan"><div class="row"><h3 class="grow">Überblick</h3><button class="small ${ui.roles ? 'on' : ''}" data-a="peek">${ui.roles ? 'Karten verbergen' : 'Karten zeigen'}</button></div>${kreisTog()}<p class="soft">${ui.roles ? 'Achte darauf, dass niemand mitliest. ' : ''}Tippe auf eine Person für alle Einzelheiten.</p>${ui.kreis ? ring(p => { const x = V.sec[p.id]; return `<button class="face ${x.alive ? '' : 'out'}" data-a="person" data-v="${p.id}">${ui.roles ? img(x.r, 'kk', p.id) : photo(p)}<b>${esc(p.n)}</b>${ui.roles && x.w ? '<i>Wolf</i>' : ''}${marks(p.id)}</button>`; }) + facts() : V.P.map(p => { const x = V.sec[p.id]; return `<button class="li lb ${x.alive ? '' : 'dead'}" data-a="person" data-v="${p.id}">${photo(p, 'ph big')}${ui.roles ? img(x.r, 'k mid') : ''}<span class="grow"><b>${esc(p.n)}</b> ${marks(p.id)}${ui.roles ? `<br>${rn(x.r)}<br><span class="soft">${detail(p.id)}</span>` : ''}</span></button>`; }).join('') + facts()}</div>`;
  put('top', `<div><h1>${esc(s[0])}</h1><p>${s[1]}</p></div>${cl}${read}${call}${ent}${V.shot ? `<div class="pan"><h3>${nm(V.shot)} ist Jäger</h3><p>Der letzte Schuss kommt vom Handy.</p></div>` : V.succ ? `<div class="pan"><h3>${nm(V.succ)} bestimmt den neuen Hauptmann</h3></div>` : ''}${t}${be}${V.ph === 'day' ? (V.ask && V.wahr == null ? frageZettel() : '') + (['dawn', 'talk'].includes(V.sub) ? briefZettel() : '') + spukZettel() + zettelPan() + buergListe() : ''}${ri}${V.sub === 'talk' ? said() + aliPan() : ''}${wait}${fo}${gh}${gm}${pe}`);
  put('body', `${V.titles ? `<div class="pan">${statistik()}</div>` : people}${spot}<div class="row">${chronKnopf()}${V.story && V.ph === 'day' && !V.win ? '<button class="small" data-a="h" data-v="quip:silent">Spruch bei Stille</button><button class="small" data-a="h" data-v="quip:long">Spruch bei Dauerreden</button><button class="small" data-a="h" data-v="quip:joke">Witz</button>' : ''}${['end', 'credits'].includes(V.ph) ? '<button class="small" data-a="swap">Neue Runde, anderer Erzähler</button>' : ''}<button class="small" data-a="ask" data-v="undo">Schritt zurück</button><button class="small" data-a="mehr">Mehr</button></div>`);
  const no = (V.ph === 'night' && V.st < 4) || (['roles', 'check'].includes(V.ph) && w.length) || V.shot || V.succ || (['elect', 'alibi', 'buerge', 'accuse', 'vote'].includes(V.sub) && w.length);
  put('bar', V.ph === 'credits' ? '<button class="go" data-a="ask" data-v="again">Neue Runde, gleiche Leute</button>' : V.hand ? `<button class="go" data-a="hand">${V.sub === 'vote' ? (sel.x?.length ? `${nm(sel.x[0])} muss gehen` : 'Niemand muss gehen') : V.sub === 'accuse' ? (sel.x?.length ? 'Zur Verteidigung' : 'Direkt zur Abstimmung') : 'Hauptmann eintragen'}</button>` : V.call ? `<button class="go" data-a="call">${V.call.k === 'urwolf' ? (sel.vw === 'v' ? 'Verwandeln, weiter' : sel.vw === 't' ? 'Töten, weiter' : 'Bitte oben wählen') : sel.inf && sel.kill?.[0] ? `${nm(sel.kill[0])} verwandeln, nächste Rolle` : V.call.f.length ? 'Eintragen, nächste Rolle' : 'Nächste Rolle'}</button>` : `<button class="go" data-a="h" data-v="next" ${no ? 'disabled' : ''}>${esc(s[2])}</button>`);
}
const CALL = {
  amor: ['Amor', 'Amor, wach auf. Wen willst du verkuppeln?'], schwester: ['Die Schwestern', 'Ihr beiden Schwestern, wacht auf und erkennt euch.'], hund: ['Der Wolfshund', 'Wolfshund, wach auf. Daumen hoch für das Dorf, Daumen runter für die Wölfe.'], kind: ['Das Wilde Kind', 'Wildes Kind, wach auf. Wer ist dein Vorbild?'],
  love: ['Das Liebespaar', 'Ich tippe jetzt zwei Personen an. Ihr seid verliebt. Öffnet die Augen und erkennt euch.'], nutte: ['', ', wach auf. Bei wem schläfst du heute Nacht?'], wolves: ['Die Wölfe', 'Werwölfe, wacht auf. Wen wollt ihr euch heute Nacht holen?'], urwolf: ['Der Urwolf', 'Die Wölfe bleiben noch wach. Urwolf, willst du das Opfer verwandeln, statt es zu töten? Daumen hoch heißt verwandeln, Daumen runter heißt töten.'], ceren: ['Cerenovus', 'Cerenovus, wach auf. Wen zwingst du, und welche Rolle muss die Person morgen spielen?'], fr: ['Der Fährtenleger', 'Fährtenleger, wach auf. Willst du heute eine falsche Fährte legen?'],
  maedchen: ['Das Kleine Mädchen', 'Das Mädchen durfte bei den Wölfen heimlich blinzeln. Diese Rolle rufst du nicht auf.'], floete: ['Der Flötenspieler', 'Flötenspieler, wach auf. Wen verzauberst du?'], fuchs: ['Der Fuchs', 'Fuchs, wach auf. Willst du heute schnuppern? Zeig auf die mittlere Person.'], seher: ['Die Seherin', 'Seherin, wach auf. Wen willst du durchschauen?'],
  heiler: ['Der Mönch', 'Mönch, wach auf. Für wen betest du heute Nacht?'], rabe: ['Der Rabe', 'Rabe, wach auf. Willst du bei jemandem einen anonymen Brief aufhängen?'], richter: ['Der Stotternde Richter', 'Stotternder Richter, wach auf. Zeig mir dein geheimes Zeichen für eine zweite Abstimmung.'],
  boese: ['Der große böse Wolf', 'Großer böser Wolf, wach noch einmal auf. Wen holst du dir allein?'], weiss: ['Der Weiße Werwolf', 'Weißer Werwolf, wach auf. Willst du einen aus deinem Rudel töten?'], hexe: ['Die Hexe', 'Hexe, wach auf. Dieses Opfer haben die Wölfe gewählt. Willst du heilen? Willst du deinen zweiten Trank benutzen?'], nwacht: ['Der Nachtwächter', 'Nachtwächter, wach auf. Welches Haus beobachtest du?'],
};
// Was der Erzähler sagt, bevor er die nächste Rolle ruft
const EIN = { amor: 'Amor, schlaf wieder ein.', schwester: 'Schwestern, schlaft wieder ein.', hund: 'Wolfshund, schlaf wieder ein.', kind: 'Wildes Kind, schlaf wieder ein.', love: 'Verliebte, schlaft wieder ein.', wolves: 'Werwölfe, schlaft wieder ein.', urwolf: 'Werwölfe, schlaft wieder ein.', ceren: 'Cerenovus, schlaf wieder ein.', fr: 'Fährtenleger, schlaf wieder ein.', floete: 'Flötenspieler, schlaf wieder ein.', fuchs: 'Fuchs, schlaf wieder ein.', seher: 'Seherin, schlaf wieder ein.', heiler: 'Mönch, schlaf wieder ein.', rabe: 'Rabe, schlaf wieder ein.', richter: 'Stotternder Richter, schlaf wieder ein.', boese: 'Großer böser Wolf, schlaf wieder ein.', weiss: 'Weißer Werwolf, schlaf wieder ein.', hexe: 'Hexe, schlaf wieder ein.', nwacht: 'Nachtwächter, schlaf wieder ein.' };
const einschlafen = () => { const k = V.vor, x = k === 'nutte' ? rn('nutte') + ', schlaf wieder ein.' : EIN[k]; return !x || (k === 'wolves' && V.call?.k === 'urwolf') ? '' : `<div class="paper schlaf"><small>Sag zuerst</small><p>„${x}“</p></div>`; };
const ersterTote = () => V.P.filter(p => !V.sec[p.id].alive).map(p => [p.id, V.sec[p.id].d.match(/^(Nacht|Tag) (\d+)/)]).filter(x => x[1]).sort((a, b) => (+a[1][2] * 2 + (a[1][1] === 'Tag')) - (+b[1][2] * 2 + (b[1][1] === 'Tag')))[0]?.[0];
function callCard(c) {
  let [t, x] = CALL[c.k], res = ''; if (c.k === 'nutte') { t = rn('nutte'); x = t + x; }
  const pest = V.pest && c.k === 'wolves';
  const see = sel.see?.[0], fox = sel.fox?.[0], W = id => V.sec[id].w || id === V.frame;
  const show = (k, l) => `<button class="zeig" data-a="show" data-v="${k}">${l}</button>`;
  if (see) res = `${nm(see)}: ${V.cfg.opt.rolle ? rn(sieht({ ...V.sec[see], id: see }, V.frame)) : W(see) ? 'ein Wolf' : 'kein Wolf'}<br><br>${show('see:' + see, 'Der Seherin zeigen')}`;
  if (sel.watch?.[0]) res = `${nm(sel.watch[0])} war ${V.outs.includes(sel.watch[0]) ? 'unterwegs' : 'zu Hause'}<br><br>${show('watch:' + sel.watch[0], 'Dem Nachtwächter zeigen')}`;
  if (fox) { const L = V.P.filter(p => p.alive), i = L.findIndex(p => p.id === fox), g = [...new Set([L[(i + L.length - 1) % L.length], L[i], L[(i + 1) % L.length]].map(p => p.id))]; res = `${names(g)}: ${g.some(W) ? 'Ein Wolf ist dabei. Er darf nächste Nacht wieder.' : 'Kein Wolf dabei. Er verliert seine Kraft.'}<br><br>${show('fox:' + (g.some(W) ? 1 : 0), 'Dem Fuchs zeigen')}`; }
  if (c.k === 'hexe') res = V.vic ? `Das Opfer: ${nm(V.vic)}<br><br>${show('vic:' + V.vic, 'Der Hexe zeigen')}` : 'Heute gibt es kein Opfer.';
  return `${einschlafen()}<div class="paper"><small>${c.k === 'maedchen' ? 'Hinweis' : 'Jetzt aufrufen: ' + esc(t)}</small><p>${esc(x)}</p></div>${c.p.length ? `<p>Das ${c.p.length > 1 ? 'sind' : 'ist'}: <b>${names(c.p)}</b></p>${c.k === 'wolves' && V.dazu?.length ? `<div class="paper"><small>Neu dabei</small><p>${names(V.dazu)} jagt ab heute mit. Tippe die Person an, damit sie jetzt auch aufwacht.</p></div>` : ''}` : pest ? '<div class="pan"><p><b>Tu nur so.</b> Es gibt keine Wölfe. Ruf sie auf, warte kurz und tippe selbst an, wen die Pest heute trifft.</p></div>' : '<div class="pan"><p><b>Tu nur so.</b> Diese Rolle kann nichts mehr tun, aber das Dorf weiß es nicht. Ruf sie auf, warte kurz und mach dann weiter.</p></div>'}${res ? `<div class="pan"><h3>${res}</h3></div>` : ''}${(pest || c.p.length && c.p.every(x => P(x).bot)) && c.f.length ? `<div><button data-a="botpick">${pest ? 'Auslosen' : 'COM entscheiden lassen'}</button></div>` : ''}${fields(c)}<p class="soft">${V.left.length ? 'Es folgen: ' + [...new Set(V.left)].map(rn).join(', ') : ''}</p>`;
}
function detail(id) { const x = V.sec[id], e = V.env?.[id], hid = V.hid?.includes(id); return [x.w && !R[x.r].w ? 'jetzt ein Wolf' : '', x.was && x.was !== x.r ? 'früher ' + rn(x.was) : '', hid ? 'stirbt heute Nacht' : esc(x.d), x.love ? 'verliebt in ' + nm(x.love) : '', x.model ? 'Vorbild: ' + nm(x.model) : '', x.charm ? 'verzaubert' : '', e && e.k !== 'leer' && x.alive ? { tip: 'Tipp', bluff: 'Bluff', auf: 'Auftrag', zwang: 'Zwang' }[e.k] + ': ' + esc(e.x) : ''].filter(Boolean).join('. '); }
const okLink = x => /^(https:\/\/open\.spotify\.com\/|spotify:|https:\/\/spotify\.link\/)/.test(x || '');
function hostLobby() {
  const C = V.cfg, n = V.P.length, rec = n >= 5 ? besetzung(n, C.wish || {}, C.opt.alibi !== 0) : null, r = lamp.r;
  const L = !r ? '' : r.e ? `<div class="lamp"><i style="background:var(--red)"></i><p>${esc(r.e)}</p></div>` : (() => { const s = r.dorf / Math.max(1, r.dorf + r.wolf) * 100, c = s >= 38 && s <= 66 ? '#4fae5a' : s >= 27 && s <= 76 ? 'var(--gold)' : 'var(--red)', t = s < 27 ? 'Die Wölfe sind klar im Vorteil.' : s < 38 ? 'Die Wölfe sind leicht im Vorteil.' : s <= 66 ? 'Ausgewogen.' : s <= 76 ? 'Das Dorf ist leicht im Vorteil.' : 'Das Dorf ist klar im Vorteil.'; return `<div class="lamp"><i style="background:${c}"></i><p><b>${t}</b> <span class="soft">Geschätzt aus ${r.i} Computerpartien: Dorf ${r.dorf} %, Wölfe ${r.wolf} %${r.rest ? `, andere ${r.rest} %` : ''}.</span></p></div>`; })();
  const zurueck = '<div><button data-a="tab" data-v="">‹ Übersicht</button></div>', art = C.play === 'handy' ? 'handy' : C.vote === 'hand' ? 'erz' : 'misch', AN = { erz: 'Alles über den Erzähler', misch: 'Nacht Erzähler, Abstimmung Handy', handy: 'Alles am Handy' };
  const fertig = `<button class="go" data-a="tab" data-v="">Fertig</button>`;
  if (ui.tab === 'leute') { put('top', `${zurueck}<h1>Leute</h1>`); put('body', lobbyLeute(C, n)); return put('bar', fertig); }
  if (ui.tab === 'rollen') { put('top', `${zurueck}<h1>Rollen</h1>`); put('body', lobbyRollen(C, n, rec, L, r)); return put('bar', fertig); }
  if (ui.tab === 'regeln') { put('top', `${zurueck}<h1>Regeln</h1>`); put('body', lobbyRegeln(C, art, AN)); return put('bar', fertig); }
  if (ui.tab === 'ton') { put('top', `${zurueck}<h1>Ton</h1>`); put('body', `<div class="pan"><h3>Auf dem Dorf-iPad</h3><p>Tippe dort oben rechts auf „Ton und Musik“. Dort stellst du die Lautstärke ein und kannst eigene Musik wählen.</p></div><div class="pan"><h3>Spotify-Playlists</h3><p class="soft">Du bekommst im Spiel zwei Knöpfe, die eure Playlists in Spotify öffnen. Ohne Links spielt das iPad die eingebaute Musik.</p><input type="text" id="l-day" data-l="day" placeholder="Link zur Tag-Playlist" aria-label="Link zur Tag-Playlist" value="${esc(C.links.day)}"><input type="text" id="l-night" data-l="night" placeholder="Link zur Nacht-Playlist" aria-label="Link zur Nacht-Playlist" value="${esc(C.links.night)}"></div>`); return put('bar', fertig); }
  const vl = store('vorlagen') || [], of = V.spur ? V.P.filter(p => !p.man && anzahl(p.an, V.joker) < MIN).length : 0, of2 = V.P.filter(p => !p.ph && !p.bot).length, extra = Object.keys(OPT).filter(k => (C.opt[k] ?? 1)).length;
  const kachel = (k, t, x) => `<button class="kachel" data-a="tab" data-v="${k}"><h3>${t}</h3>${x}</button>`;
  put('top', `<div class="row nw" style="gap:16px"><div class="klein">${qr(base + '?c=' + V.code)}</div><div style="display:grid;gap:8px;justify-items:start"><h1 style="font-size:32px">Neues Spiel</h1><div class="code" style="font-size:36px">${esc(V.code)}</div><button class="small" data-a="share">Einladung teilen</button></div></div><p class="soft">Alle scannen den Code. Auf dem iPad: Seite öffnen, Code eingeben und „Als Dorf-iPad anzeigen“ antippen.</p>`);
  const rw = rec ? Object.keys(rec).filter(k => R[k].w).reduce((a, k) => a + rec[k], 0) : 0;
  put('body', `<div class="pan"><div class="row"><h3 class="grow">Vorlagen</h3><button class="small" data-a="vdlg">${vl.length ? 'Verwalten' : 'Speichern'}</button></div>${vl.length ? `<div class="row">${vl.map((x, i) => `<button data-a="vl" data-v="${i}">${esc(x.n)}</button>`).join('')}</div>` : ''}</div>
  <div class="kacheln">${kachel('leute', 'Leute', `<p><b>${n} ${n === 1 ? 'Person' : 'Personen'}</b></p>${n ? `<div class="minis">${V.P.map(p => photo(p)).join('')}</div>` : '<p class="soft">Noch niemand da</p>'}${of ? `<p class="soft">${of} noch nicht beschrieben</p>` : ''}${of2 ? `<p class="soft">${of2} ohne Foto</p>` : ''}`)}
  ${kachel('rollen', 'Rollen', `<p><b>${C.mode === 'selbst' ? 'Selbst gewählt' : C.mode === 'gemischt' ? 'Überraschung' : 'Automatisch'}</b></p>${C.mode === 'empfohlen' && rec ? `<p class="soft">${rw} ${rw === 1 ? 'Wolf' : 'Wölfe'}, ${Object.values(rec).reduce((a, b) => a + b, 0) - rw} Sonderrollen</p>` : ''}${n < 5 ? '<p class="soft">Ab 5 Personen</p>' : !r ? '<p class="soft">Balance wird geprüft …</p>' : L.replace(/ <span class="soft">.*<\/span>/, '')}`)}
  ${kachel('regeln', 'Regeln', `<p><b>${AN[art]}</b></p><p class="soft">${C.style === 'familie' ? 'Familie' : 'Erwachsene'}${C.opt.kurz ? ', kurzer Tag' : ''}, ${C.disc ? 'mit' : 'ohne'} Uhr</p><p class="soft">${extra} Extras an${C.opt.pest ? '. Geheime Variante aktiv' : ''}</p>`)}
  ${kachel('ton', 'Ton', `<p><b>${C.links.day || C.links.night ? 'Spotify' : 'Eingebaute Musik'}</b></p><p class="soft">Lautstärke stellst du am iPad ein</p>`)}</div>
  <div class="row"><button class="small" data-a="mehr">Mehr</button></div>`);
  put('bar', `<button class="go" data-a="startask" ${n < 5 ? 'disabled' : ''}>${n < 5 ? `Noch ${5 - n} bis zum Start` : C.opt.check && V.spur ? 'Weiter zum Gegencheck' : 'Karten verteilen'}</button>`);
}
function vorlagenDlg() {
  const d = $('#dlg'), L = store('vorlagen') || []; d.className = '';
  d.innerHTML = `<div><h2>Vorlagen</h2><p class="soft">Eine Vorlage merkt sich Rollen, Regeln und Erzählstil. Sie bleibt auf diesem Gerät.</p>${L.map((x, i) => `<div class="row nw"><b class="grow">${esc(x.n)}</b><button class="small leise" data-a="vdel" data-v="${i}">Löschen</button></div>`).join('')}<h3>Jetzige Einstellungen speichern</h3><div class="row nw"><input type="text" id="vname" maxlength="24" autocomplete="off" placeholder="z. B. Silvesterrunde" aria-label="Name der Vorlage"><button class="zeig" data-a="vs">Speichern</button></div><div><button data-a="close">Schließen</button></div></div>`; if (!d.open) d.showModal();
}
function lobbyLeute(C, n) {
  return `<div class="pan"><h3>${n} ${n === 1 ? 'Person' : 'Personen'} im Dorf</h3>${n ? kreisTog() : ''}${ui.kreis && n ? `<div class="chips">${tog('form', 'rund', tisch().form === 'rund', 'Runder Tisch')}${tog('form', 'eck', tisch().form === 'eck', 'Rechteckiger Tisch')}${tog('form', 'frei', tisch().form === 'frei', 'Frei anordnen')}</div>` : ''}${altSitz() ? '<div><button class="small" data-a="altsitz">Letzte Sitzordnung laden</button></div>' : ''}${n ? `<p class="soft">${ui.kreis ? (C.table?.form === 'frei' ? 'Ziehe alle an eine beliebige Stelle. Die gestrichelte Linie zeigt, wer neben wem sitzt.' : 'Ziehe alle dorthin, wo sie sitzen.') : 'Bring alle in die Reihenfolge, in der ihr sitzt.'} Bär, Fuchs und Ritter brauchen das.</p>` : ''}${!n ? '<p>Noch ist niemand da. Lass alle den Code scannen oder trag Namen ein.</p>' : ui.kreis ? ring(p => `<div class="face drag" data-seat="${p.id}">${photo(p)}<b>${esc(p.n)}</b>${p.bot ? '<i>COM</i>' : ''}</div>`, 'Tisch') : V.P.map((p, i) => `<div class="li">${photo(p, 'ph big')}<div class="grow"><b>${esc(p.n)}${p.bot ? ' (COM)' : ''}</b><p class="soft" style="font-size:15px">${p.man ? 'ohne Handy' : `${anzahl(p.an, V.joker)} von ${fragen(V.joker).length} Fragen`}</p></div>${p.man ? `<button class="small" data-a="pfor" data-v="${p.id}">Foto</button>` : ''}<button class="small" data-a="up" data-v="${i}" ${i ? '' : 'disabled'} aria-label="${esc(p.n)} nach oben">↑</button><button class="small" data-a="up" data-v="${i + 1}" ${i < n - 1 ? '' : 'disabled'} aria-label="${esc(p.n)} nach unten">↓</button><button class="small leise" data-a="h" data-v="kick:${p.id}" aria-label="${esc(p.n)} entfernen">✕</button></div>`).join('')}${ui.kreis && n ? '<p class="soft">In der Liste kannst du Personen entfernen und Fotos für Leute ohne Handy wählen.</p>' : ''}</div>
  <div class="pan"><h3>Jemand hat kein Handy</h3><div class="row nw"><input type="text" id="newp" maxlength="16" autocomplete="off" placeholder="Name" aria-label="Person ohne Handy"><button data-a="addp">Dazu</button></div></div>
  <div class="pan"><h3>Computerspieler</h3><p class="soft">Sie antworten und stimmen selbst ab. Praktisch zum Testen oder wenn jemand fehlt.</p><div class="row"><button class="small" data-a="bots" data-v="1">Einen dazu</button>${n < 8 ? `<button class="small" data-a="bots" data-v="${8 - n}">Auf 8 auffüllen</button>` : ''}</div></div>`;
}
function lobbyRollen(C, n, rec, L, r) {
  const wi = C.wish || {}, auto = C.mode !== 'selbst', bal = n >= 5 && !r ? '<p class="soft">Die Balance wird geprüft …</p>' : L;
  const zeile = (k, h) => `<div class="rl"><img src="${kbild(k)}" alt=""><button class="txt" data-a="rd" data-v="${k}" aria-expanded="${ui.rd === k}"><b>${rn(k)}${R[k].pair ? ' (Paar)' : ''}</b></button>${h}${ui.rd === k ? `<p class="soft mehr">${esc(RD[k].d)}</p>` : ''}</div>`;
  return `<div class="pan"><div class="chips">${tog('cfg', 'mode:empfohlen', auto, 'Automatisch')}${tog('cfg', 'mode:selbst', !auto, 'Selbst gewählt')}</div>
  ${C.mode === 'empfohlen' ? `<p>${rec ? Object.keys(rec).map(k => (rec[k] > 1 ? rec[k] + '× ' : '') + rn(k)).join(', ') + `, dazu ${Math.max(0, n - Object.values(rec).reduce((a, b) => a + b, 0))}× Dorfbewohner.` : 'Ab 5 Personen steht hier die passende Besetzung.'}</p>` : ''}${C.mode === 'gemischt' ? '<p>Die Rollen werden erst beim Start ausgelost. Niemand weiß sicher, was im Spiel ist.</p>' : ''}${bal}
  ${auto ? `<label class="row nw"><input type="checkbox" id="mg" data-mg="1" ${C.mode === 'gemischt' ? 'checked' : ''}><span><b>Überraschung</b><br><span class="soft">Rollen auslosen, statt sie vorher zu zeigen.</span></span></label>` : ''}</div>
  <div class="pan"><h3>${auto ? 'Wer muss dabei sein, wer nicht?' : 'Wie viele von jeder Rolle?'}</h3><p class="soft">${auto ? 'Den Rest wählt die App passend zur Personenzahl.' : 'Der Rest wird mit Dorfbewohnern aufgefüllt.'} Tippe auf einen Namen für die Erklärung.</p>${auto ? Object.keys(R).filter(k => !['wolf', 'dorf'].includes(k)).map(k => zeile(k, `<select data-wi="${k}" id="wi-${k}" class="${wi[k] === 1 ? 'ja' : wi[k] === -1 ? 'nein' : ''}" aria-label="${rn(k)} im Spiel">${[[1, 'Dabei'], [0, 'Egal'], [-1, 'Nicht dabei']].map(x => `<option value="${x[0]}" ${(wi[k] || 0) === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select>`)).join('') : Object.keys(R).filter(k => k !== 'dorf').map(k => zeile(k, `<div class="step"><button data-a="num" data-v="${k}:-1" aria-label="Weniger ${rn(k)}">−</button><b>${C.roles[k] || 0}</b><button data-a="num" data-v="${k}:1" aria-label="Mehr ${rn(k)}">+</button></div>`)).join('')}</div>`;
}
function lobbyRegeln(C, art, AN) {
  const offen = ui.grp ?? 'art', an = k => (C.opt[k] ?? 1) !== 0, MT = { erz: 'Du trägst alles ein: wer nachts was tut und wen das Dorf wählt. Niemand braucht ein Handy. Füge dafür alle unter „Leute“ mit Namen hinzu.', misch: 'Nachts schließen alle die Augen, du rufst Seherin, Hexe und die anderen auf und trägst es ein. Tagsüber stimmen alle am Handy ab.', handy: 'Nachts wählen alle gleichzeitig am Handy, tagsüber stimmen alle dort ab. Du rufst niemanden auf.' };
  const zeile = k => `<label class="row nw"><input type="checkbox" id="o-${k}" data-o="${k}" ${an(k) ? 'checked' : ''}><span><b>${OPT[k][0] || rn('nutte') + ' stirbt beim Wolf'}</b><br><span class="soft">${OPT[k][1]}</span></span></label>`;
  const grp = (id, t, kurz, x) => `<div class="pan"><button class="grp" data-a="grp" data-v="${id}" aria-expanded="${offen === id}"><h3>${t}</h3><span>${kurz}</span></button>${offen === id ? x : ''}</div>`;
  const min = `<label>Eine Spur trifft auf mindestens <b>${C.min}</b> Personen zu<input type="range" id="r-min" data-r="min" min="2" max="7" value="${C.min}"></label><h3>Jokerfrage</h3><p class="soft">Eine eigene Ja-oder-Nein-Frage für heute Abend. Leer lassen, wenn ihr keine wollt.</p><input type="text" id="joker" data-j="1" maxlength="80" autocomplete="off" placeholder="z. B. Schon Glühwein getrunken?" aria-label="Jokerfrage" value="${esc(C.joker)}">`;
  const uhr = `<div><b>Uhr für Diskussion und Verteidigung</b><div class="chips" style="margin-top:8px">${tog('cfg', 'disc:180', C.disc > 0, 'Mit Uhr')}${tog('cfg', 'disc:0', !C.disc, 'Ohne Uhr')}</div></div>${!C.disc ? '<p class="soft">Ihr redet, so lange ihr wollt.</p>' : `<label>Diskussion: <b>${String(C.disc / 60).replace('.', ',')} Minuten</b><input type="range" id="r-disc" data-r="disc" min="60" max="600" step="30" value="${C.disc}"></label>`}`;
  return grp('art', 'Spielart', art === 'erz' ? 'Erzähler' : art === 'handy' ? 'Handy' : 'Gemischt', `<div class="chips">${Object.keys(AN).map(k => tog('preset', k, art === k, AN[k])).join('')}</div><p class="soft">${MT[art]}</p><h3>Erzählstil</h3><div class="chips">${tog('cfg', 'style:erwachsene', C.style === 'erwachsene', 'Erwachsene, düster')}${tog('cfg', 'style:familie', C.style === 'familie', 'Familie')}</div>`)
    + GRP.map(([id, t, ks]) => { const L = ks.filter(k => (k !== 'check' || an('spur')) && (k !== 'falsch' || an('tipps'))); return grp(id, t, `${L.filter(an).length} von ${L.length} an`, (id === 'tag' ? uhr : '') + L.map(zeile).join('') + (id === 'hinweis' && an('spur') ? min : '')); }).join('');
}
const ASK = { pest: ['Hat das Dorf es erkannt?', 'Das Spiel endet sofort, und das Dorf gewinnt.', 'Ja, auflösen'], doom: ['Wirklich eingreifen?', 'Die Person scheidet sofort aus, und die Abstimmung entfällt.', 'Ja'], skip: ['Heute niemand?', 'Der Tag endet ohne Urteil.', 'Tag beenden'], undo: ['Einen Schritt zurück?', 'Der letzte Schritt wird rückgängig gemacht. Schon gezeigte Rollen haben die anderen aber gesehen.', 'Zurück'], close: ['Spiel beenden?', 'Alle Rollen und Fotos werden sofort und endgültig gelöscht.', 'Beenden und löschen'], again: ['Neue Runde?', 'Alle bleiben dabei, die Rollen werden neu verteilt.', 'Neue Runde'] };
const hostSend = (d, x = {}) => send({ a: 'host', do: d, ...x });

/* ---------- Bedienung ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const [a, k] = b.dataset.a.split(':'), v = b.dataset.v;
  const goGame = r => { const c = $('#code').value.trim().toUpperCase(); if (c.length !== 6) return toast('Der Code hat 6 Zeichen.'); code = c; role = r; tok = r === 'board' ? '' : myTok('me'); connect(); };
  switch (a) {
    case 'home': clearLast(); return home(); case 'retry': return sync(true);
    case 'join': return goGame('me'); case 'board': goGame('board'); if (code) soundOn(); return;
    case 'resume': { const l = store('last'); code = l.code; role = l.role; tok = role === 'board' ? '' : myTok(role); if (role === 'board') soundOn(); return connect(); }
    case 'create': { tok = token(); code = ''; b.disabled = true; try { const j = await api({ a: 'create' }); code = j.code; role = 'host'; const h = store('host') || {}; h[code] = tok; store('host', h); connect(); } catch (x) { code = null; b.disabled = false; toast(x.message); } return; }
    case 'snap': fileIn.setAttribute('capture', 'user'); return fileIn.click(); case 'gal': fileIn.removeAttribute('capture'); return fileIn.click(); case 'nophoto': ui.photo = null; merke({ photo: null }); return render();
    case 'delphoto': ui.photo = null; merke({ photo: null }); return send({ a: 'setphoto', data: null });
    case 'enter': { ui.name = $('#name').value; if (await send({ a: 'join', n: ui.name })) { merke({ n: ui.name.trim(), photo: ui.photo }); await profil(); } return; }
    case 'back': return send({ a: 'join', n: v });
    case 'an': { const f = fragen(V.joker).find(f => f.k === k), i = +v, a = { ...(ui.an || V.me.an) }, o = a[k] || [], no = f.o.length - 1; a[k] = o.includes(i) ? o.filter(x => x !== i) : !f.m || i === no ? [i] : [...o.filter(x => x !== no), i]; ui.an = a; render(V); clearTimeout(anT); anT = setTimeout(saveAn, 500); if (!f.m && a[k].length) { const q = ui.q; setTimeout(() => { if (ui.q !== q || !V?.me) return; ui.q = ui.qe ? 99 : q + 1; ui.qe = 0; render(V); }, 320); } return; }
    case 'fq': ui.qe = ui.q >= fragen(V.joker).length ? 1 : 0; ui.q = +v; return render(V);
    case 'qo': ui.qo = 1; return render(V);
    case 'chron': { const d = $('#dlg'); d.className = role === 'board' ? 'weit' : ''; d.innerHTML = `<div><h2>Dorfchronik</h2><p class="soft">Alles, was das ganze Dorf gesehen hat.</p>${chronik()}<div><button class="go" data-a="close">Schließen</button></div></div>`; if (!d.open) d.showModal(); d.scrollTop = 0; return; }
    case 'checked': if (ui.an && !(await saveAn())) return; return send({ a: 'act', do: 'checked' });
    case 'flag': if (await send({ a: 'act', do: 'flag', id: v })) toast(P(v).n + ' wird gebeten nachzusehen'); return;
    case 'leave': if (await send({ a: 'act', do: 'leave' })) { clearLast(); home(); } return;
    case 'ok': return send({ a: 'act', do: 'act', key: 'roles' });
    case 'pick': { const f = (V.task || V.call || V.hand || V.mt?.t).f.find(f => f.k === k), s = sel[k] || []; if (k === 'x') sel.nie = false; sel[k] = s.includes(v) ? s.filter(x => x !== v) : f.max === 1 ? [v] : [...s, v].slice(-f.max); if (k === 'kill' && sel[k][0] && V.me) api({ a: 'act', do: 'draft', id: sel[k][0] }).then(j => j.v && take(j)).catch(() => {}); return render(); }
    case 'setz': sel[k] = !!v; return render(); case 'choose': sel[k] = sel[k] === v ? null : v; return render(); case 'flip': sel[k] = !sel[k]; if (k === 'nie' && sel.nie) sel.x = []; return render();
    case 'submit': { return send({ a: 'act', do: 'act', key: V.task.key, f: sel }); }
    case 'swap': { const L = V.P.filter(p => !p.bot && !p.man), d = $('#dlg'); d.innerHTML = `<div><h2>Wer erzählt als Nächstes?</h2>${L.length ? `<p>Du spielst dann selbst mit. Alle anderen behalten Name, Foto und Angaben.</p><label>Dein Name<input type="text" id="swapn" maxlength="16" value="${esc(store('ich')?.n || '')}"></label><div class="faces">${L.map(p => face(p, 0, 'swapto')).join('')}</div>` : '<p>Dafür muss jemand mit eigenem Handy beigetreten sein.</p>'}<div><button data-a="close">Abbrechen</button></div></div>`; if (!d.open) d.showModal(); return; }
    case 'swapto': { const n = $('#swapn').value.trim(); if (!n) return toast('Bitte gib deinen Namen ein.'); const w = P(v).n; $('#dlg').close(); if (await hostSend('swap', { id: v, n })) { toast(w + ' ist jetzt der Erzähler'); profil(); } return; }
    case 'hand': return hostSend('hand', { x: sel.x || [] });
    case 'for': return hostSend('for', { id: V.mt.id, key: V.mt.t.key, f: sel });
    case 'addp': { const n = $('#newp').value.trim(); if (!n) return toast('Bitte gib einen Namen ein.'); if (await hostSend('addp', { n })) $('#newp').value = ''; return; }
    case 'pfor': ui.pfor = v; fileIn.removeAttribute('capture'); return fileIn.click();
    case 'deal': { const p = P(v), x = V.sec[v], d = $('#dlg'); if (!k) { d.innerHTML = `<div class="show"><h2>Nur für ${esc(p.n)}</h2><p>Gib ${esc(p.n)} das Gerät oder zeig es verdeckt. Dann auf den Knopf tippen.</p><button class="go" data-a="deal:1" data-v="${v}">Karte zeigen</button><button data-a="close">Abbrechen</button></div>`; if (!d.open) d.showModal(); return; } (ui.dealt ||= {})[v + V.code] = 1; d.innerHTML = `<div class="show">${img(x.r)}<p>${esc(RD[x.r].d)}</p>${x.i.map(y => `<p><b>${esc(y)}</b></p>`).join('')}<button class="go" data-a="close">Verdecken</button></div>`; return render(V); }
    case 'botpick': { const mix = o => [...o].sort(() => Math.random() - .5); sel = {}; for (const f of V.call.f) { if (f.t === 'pick') sel[f.k] = mix(f.opts).slice(0, f.min || (Math.random() < .4 ? f.max : 0)); if (f.t === 'choice') sel[f.k] = mix(f.opts)[0][0]; if (f.t === 'toggle') sel[f.k] = Math.random() < .5; } return render(V); }
    case 'show': { const [w, id] = v.split(':'), d = $('#dlg'), big = x => `<h1 style="font-size:clamp(44px,12vw,90px)">${x}</h1>`; let h = '';
      if (w === 'see') { const rr = sieht({ ...V.sec[id], id }, V.frame), wo = V.sec[id].w || id === V.frame; h = `${photo(P(id))}<h2>${nm(id)}</h2>${V.cfg.opt.rolle ? img(rr) + (wo && !R[rr].w ? big('Jetzt ein Wolf') : '') : big(wo ? 'Wolf' : 'Kein Wolf')}`; }
      if (w === 'vic') h = `${photo(P(id))}${big(nm(id))}<p>wurde von den Wölfen gewählt</p>`; if (w === 'fox') h = big(+id ? 'Wolf dabei' : 'Kein Wolf'); if (w === 'watch') h = `${photo(P(id))}<h2>${nm(id)}</h2>${big(V.outs.includes(id) ? 'Unterwegs' : 'Zu Hause')}`;
      d.innerHTML = `<div class="show">${h}<button data-a="close">Verdecken</button></div>`; if (!d.open) d.showModal(); return; }
    case 'bots': for (let i = 0; i < +v; i++) if (!(await hostSend('bot'))) break; return;
    case 'call': return send({ a: 'host', do: 'call', key: V.call.k, f: sel });
    case 'redo': return send({ a: 'act', do: 'redo' });
    case 'ub': ui.ub = selKey; return render(V);
    case 'tab': ui.tab = v; return render(V);
    case 'grp': ui.grp = (ui.grp ?? 'art') === v ? '' : v; return render(V);
    case 'rd': ui.rd = ui.rd === v ? null : v; return render(V);
    case 'mehr': { const d = $('#dlg'), l = V.ph === 'lobby'; d.className = ''; d.innerHTML = `<div><h2>Mehr</h2>${['talk', 'buerge', 'accuse', 'defend', 'vote'].includes(V.sub) && V.ph === 'day' ? '<div><button data-a="ask" data-v="skip">Heute muss niemand gehen</button></div>' : ''}${l ? '<div><button data-a="swap">Erzähler wechseln</button></div>' : ''}<div><button class="leise" data-a="ask" data-v="close">${l ? 'Spiel löschen' : 'Spiel beenden'}</button></div><div><button class="go" data-a="close">Schließen</button></div></div>`; if (!d.open) d.showModal(); return; }
    case 'vdlg': return vorlagenDlg();
    case 'ridlg': { const d = $('#dlg'); d.className = ''; d.innerHTML = '<div><h2>Zweite Abstimmung</h2><p>Nach dem Urteil wird sofort noch einmal abgestimmt. Niemand erfährt, dass du es warst. Das geht einmal pro Spiel.</p><div class="row"><button class="go" data-a="rigo">Verlangen</button><button data-a="close">Abbrechen</button></div></div>'; if (!d.open) d.showModal(); return; }
    case 'rigo': $('#dlg').close(); if (await send({ a: 'act', do: 'richter' })) toast('Nach dem Urteil wird noch einmal abgestimmt'); return;
    case 'antw': return send({ a: 'act', do: 'antwort', x: v === '1' });
    case 'zdlg': return zettelDlg();
    case 'zk': ui.z = { k: v, x: ui.z.x.slice(0, ZETTEL[v][0]) }; return zettelDlg();
    case 'zx': { const z = ui.z, n = ZETTEL[z.k][0]; z.x = z.x.includes(v) ? z.x.filter(x => x !== v) : n === 1 ? [v] : [...z.x, v].slice(-n); return zettelDlg(); }
    case 'zgo': if (await send({ a: 'act', do: 'zettel', ...ui.z })) { ui.z = null; $('#dlg').close(); toast('Der Zettel hängt morgen früh im Dorf'); } return;
    case 'gw': ui.gw = ui.gw === v ? null : v; return render(V);
    case 'geist': { const [, q, id] = b.dataset.a.split(':'); return id ? hostSend('geist', { id, k: q, x: v }) : send({ a: 'act', do: 'geist', k: q, x: v }); }
    case 'word': if (await send({ a: 'act', do: 'word', w: $('#word').value })) toast('Vorschlag geschickt'); return;
    case 'claim': { const [i, o] = v.split('-').map(Number); return send({ a: 'act', do: 'claim', i, ok: o }); }
    case 'sound': return soundDlg(); case 'mute': if (T.isOn()) T.stop(); else { T.set(isDay() ? 'day' : 'night'); await soundOn(); } return soundDlg();
    case 'full': return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => toast('Vollbild geht hier nicht.')) ?? toast('Tippe auf Teilen und „Zum Home-Bildschirm“, dann läuft das Dorf im Vollbild.');
    case 'file': music.dataset.k = v; return music.click(); case 'nofile': T.own(v, null); try { await dbDo('readwrite', s => s.delete(v)); } catch { } return soundDlg();
    case 'close': return $('#dlg').close();
    case 'startask': { const f = V.P.filter(p => !p.man && anzahl(p.an, V.joker) < MIN); if (!V.spur || !f.length) return hostSend('next'); $('#dlg').innerHTML = `<div><h2>Noch nicht alle fertig</h2><p>Weniger als ${MIN} Fragen beantwortet: ${f.map(p => esc(p.n)).join(', ')}.</p><div class="row"><button class="go" data-a="close">Warten</button><button data-a="yes" data-v="force">Trotzdem weiter</button></div></div>`; if (!$('#dlg').open) $('#dlg').showModal(); return; }
    case 'h': { const p = v.split(':'), x = { time: { x: p[1] }, word: { id: p[1], ok: +p[2] }, claim: { id: p[1], k: p[2], ok: +p[3] }, kick: { id: p[1] }, quip: { x: p[1] }, frage: { k: p[1], x: p[2] === '1' } }[p[0]] || {}; return hostSend(p[0], x); }
    case 'ask': { const t = ASK[v], d = $('#dlg'); d.innerHTML = `<div><h2>${t[0]}</h2><p>${t[1]}</p><div class="row"><button class="go" data-a="yes" data-v="${v}">${t[2]}</button><button data-a="close">Abbrechen</button></div></div>`; if (!d.open) d.showModal(); return; }
    case 'yes': $('#dlg').close(); if (v === 'close') { try { await api({ a: 'host', do: 'close' }); closed(); } catch (x) { toast(x.message); } return; } return hostSend(v);
    case 'duck': return hostSend('duck', { on: !V.duck }); case 'kreis': ui.kreis = v === '1'; try { localStorage.setItem('ww-kreis', v); } catch { } return render(V);
    case 'person': { const p = P(v), x = V.sec[v], d = $('#dlg'), t = detail(v); d.innerHTML = `<div class="show">${photo(p)}<h2>${esc(p.n)}</h2>${img(x.r, 'k', p.id)}<p>${t || 'Keine Besonderheiten'}</p><button data-a="close">Verdecken</button></div>`; if (!d.open) d.showModal(); return; }
    case 'weiter': return credits(1);
    case 'bildan': store('bild', bildAn() ? 0 : 1); return render(V);
    case 'zeigab': { soundOn(); if (V.ph === 'end' && !await hostSend('next')) return; credStop(); bphase = ''; role = 'board'; tok = ''; return connect(); }
    case 'zuerz': { const t = (store('host') || {})[code]; if (!t) return; credStop(); T.stop?.(); role = 'host'; tok = t; return connect(); }
    case 'peek': ui.roles = !ui.roles; return render(V);
    case 'share': { const u = base + '?c=' + V.code; if (navigator.share) return navigator.share({ title: 'Werwolf in Düsterwald', text: 'Komm ins Dorf! Code: ' + V.code, url: u }).catch(() => {}); return navigator.clipboard.writeText(u).then(() => toast('Link kopiert'), () => toast(u)); }
    case 'up': { const i = +v, o = V.P.map(p => p.id); [o[i - 1], o[i]] = [o[i], o[i - 1]]; return hostSend('order', { ids: o }); }
    case 'form': { const pos = { ...tisch().pos }; if (v === 'frei') V.P.forEach((p, i) => pos[p.id] ||= store('sitz')?.pos?.[p.n] || platz(i, V.P.length)); if (await hostSend('cfg', { cfg: { table: { form: v, pos } } })) { if (v === 'frei') await seatSend(ringOrder()); merkSitz(); } return; }
    case 'altsitz': { const a = altOrder(), pos = {}; a.o.forEach(p => { if (a.m.pos[p.n]) pos[p.id] = a.m.pos[p.n]; }); if (await hostSend('cfg', { cfg: { table: { form: a.m.form, pos } } })) await seatSend(a.o.map(p => p.id)); return; }
    case 'vs': { const n = $('#vname').value.trim(); if (!n) return toast('Bitte gib der Vorlage einen Namen.'); const { play, vote, style, mode, roles, min, disc, opt, wish } = V.cfg, L = (store('vorlagen') || []).filter(x => x.n.toLowerCase() !== n.toLowerCase()); store('vorlagen', [...L, { n, c: { play, vote, style, mode, roles, min, disc, opt: { ...opt, pest: 0 }, wish: wish || {} } }].slice(-20)); $('#dlg').close(); toast(`„${n}“ gespeichert`); return render(V); }
    case 'vl': { const x = (store('vorlagen') || [])[+v]; if (!x) return; const { weights, wolves, specials, ...c } = x.c; if (await hostSend('cfg', { cfg: c })) toast(`„${x.n}“ geladen`); return; }
    case 'vdel': { const L = store('vorlagen') || [], x = L[+v]; if (b.dataset.ja) { store('vorlagen', L.filter(y => y !== x)); render(V); return vorlagenDlg(); } b.dataset.ja = 1; b.textContent = 'Wirklich löschen?'; return; }
    case 'preset': return hostSend('cfg', { cfg: { play: v === 'handy' ? 'handy' : 'klassisch', vote: v === 'erz' ? 'hand' : 'handy' } });
    case 'cfg': { const [q, x] = v.split(':'); return hostSend('cfg', { cfg: { [q]: q === 'disc' ? +x : x } }); }
    case 'num': { const [q, x] = v.split(':'), r = { ...V.cfg.roles }; r[q] = Math.max(0, Math.min(q === 'wolf' ? 6 : 1, (r[q] || 0) + +x)); return hostSend('cfg', { cfg: { roles: r } }); }
  }
});
document.addEventListener('input', e => { const t = e.target; if (t.id === 'name') ui.name = t.value; if (t.dataset.f) sel[t.dataset.f] = t.value; if (t.id === 'vm') { T.vol.music = t.value / 100; T.level(); } if (t.id === 'vf') { T.vol.fx = t.value / 100; T.level(); } });
document.addEventListener('change', e => { const d = e.target.dataset; if (d.wi) hostSend('cfg', { cfg: { wish: { ...(V.cfg.wish || {}), [d.wi]: +e.target.value } } }); if (d.mg) hostSend('cfg', { cfg: { mode: e.target.checked ? 'gemischt' : 'empfohlen' } }); if (d.o) hostSend('cfg', { cfg: { opt: { [d.o]: e.target.checked } } }); if (d.r) hostSend('cfg', { cfg: { [d.r]: +e.target.value } }); if (d.j) hostSend('cfg', { cfg: { joker: e.target.value } }); if (d.l) { if (e.target.value && !okLink(e.target.value.trim())) return toast('Das sieht nicht nach einem Spotify-Link aus.'); hostSend('cfg', { cfg: { links: { ...V.cfg.links, [d.l]: e.target.value.trim() } } }); } });
const hold = on => document.querySelectorAll('.card,.sec').forEach(x => { x.classList.toggle('open', on && x.matches('.card')); x.classList.toggle('show', on && x.matches('.sec')); });
document.addEventListener('pointerdown', e => { if (e.target.closest('.card,[data-hold]')) hold(true); }); for (const x of ['pointerup', 'pointercancel', 'blur']) addEventListener(x, () => hold(false));
document.addEventListener('keydown', e => { if (e.target.closest?.('.card,[data-hold]') && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); hold(true); } }); document.addEventListener('keyup', () => hold(false)); document.addEventListener('contextmenu', e => { if (e.target.closest('.card,[data-hold]')) e.preventDefault(); });

/* Plätze am Tisch verschieben */
document.addEventListener('pointerdown', e => { const s = e.target.closest('[data-seat]'); if (!s || ui.drag) return; e.preventDefault(); const box = s.closest('.ring').getBoundingClientRect(); ui.drag = { id: s.dataset.seat, el: s, box, x: e.clientX, y: e.clientY, pid: e.pointerId }; { const q = s.closest('.seat').getBoundingClientRect(); ui.drag.gx = e.clientX - (q.left + q.width / 2); ui.drag.gy = e.clientY - (q.top + q.height / 2); } s.setPointerCapture?.(e.pointerId); s.classList.add('lift'); });
document.addEventListener('pointermove', e => { const d = ui.drag; if (!d || e.pointerId !== d.pid) return; d.el.style.transform = `translate(${e.clientX - d.x}px,${e.clientY - d.y}px) scale(1.12)`; d.mv = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12; });
const drop = (e, ok) => { const d = ui.drag; if (!d || e.pointerId !== d.pid) return; ui.drag = null; delete last.body; if (ok && d.mv) { const n = V.P.length, X = (e.clientX - d.gx - d.box.left) / d.box.width * 100, Y = (e.clientY - d.gy - d.box.top) / d.box.height * 100;
    if (tisch().form === 'frei') { const pos = Object.fromEntries(V.P.map((p, i) => [p.id, sitz(p, i)])); pos[d.id] = [Math.max(8, Math.min(92, X)), Math.max(7, Math.min(92, Y))]; V.cfg.table = { form: 'frei', pos }; const o = ringOrder(); V.P = o.map(P); render(V); (async () => { await frei(); await hostSend('cfg', { cfg: { table: { form: 'frei', pos } } }); await seatSend(o); merkSitz(); })(); }
    else { let k = 0, b = 1e9; for (let i = 0; i < n; i++) { const [x, y] = platz(i, n), q = ((x - X) * d.box.width) ** 2 + ((y - Y) * d.box.height) ** 2; if (q < b) { b = q; k = i; } } const o = V.P.filter(p => p.id !== d.id); o.splice(k, 0, P(d.id)); V.P = o; render(V); seatSend(o.map(p => p.id)).then(merkSitz); }
  } else render(V); };
const frei = async () => { for (let i = 0; busy && i < 50; i++) await new Promise(z => setTimeout(z, 60)); };
async function seatSend(x) { await frei(); return hostSend('order', { ids: x }); }
// Wer sitzt neben wem? Im Uhrzeigersinn um die Mitte aller Plätze
function ringOrder() { const q = V.P.map((p, i) => [p.id, ...sitz(p, i)]), mx = q.reduce((a, x) => a + x[1], 0) / q.length, my = q.reduce((a, x) => a + x[2], 0) / q.length, w = x => (Math.atan2(x[2] - my, x[1] - mx) + 2.5 * Math.PI) % (2 * Math.PI); return q.sort((a, b) => w(a) - w(b)).map(x => x[0]); }
document.addEventListener('pointerup', e => drop(e, true)); document.addEventListener('pointercancel', e => drop(e, false));

/* ---------- Los geht's ---------- */
initScene();
{
  const q = new URLSearchParams(location.search), c = (q.get('c') || '').toUpperCase();
  if (/^[A-Z2-9]{6}$/.test(c)) { code = c; const h = (store('host') || {})[c]; if (q.get('t')) { role = 'board'; tok = ''; } else if (h && q.get('h')) { role = 'host'; tok = h; } else { role = 'me'; tok = myTok('me'); } connect(); } else home();
}
