// Einziger Zugang zum Spielstand. Jede Anfrage weist sich mit einem geheimen Geräte-Schlüssel (tok) aus.
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { newGame, join, playerAct, hostAct, view } from './engine.js';
import { addBot, runBots } from './bots.js';

const URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(URL_, KEY, { auth: { persistSession: false } });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rand = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => AB[x % AB.length]).join('');
const fail = (m: string): never => { throw new Error('!' + m); };

function ping(code: string, v: number, closed = false) {
  const p = fetch(`${URL_}/realtime/v1/api/broadcast`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ topic: 'g:' + code, event: 'v', payload: { v, closed } }] }) }).catch(() => {});
  // @ts-ignore EdgeRuntime gibt es nur auf dem Server
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(p);
}
async function load(code: string, cols = 'state,v') {
  const { data, error } = await db.from('games').select(cols).eq('code', code).maybeSingle();
  if (error) throw error; if (!data) fail('Dieses Spiel gibt es nicht mehr.');
  return data as any;
}
// Ändert den Spielstand. Kommt ein anderes Gerät dazwischen, wird mit dem neuen Stand wiederholt.
async function change(code: string, fn: (S: any, row: any) => any, keep = false) {
  for (let i = 0; i < 25; i++) {
    const row = await load(code, 'state,v,prev'); let S = row.state; const before = keep ? structuredClone(S) : null;
    const r = fn(S, row); if (r?.state) S = r.state; else runBots(S); S.v = row.v + 1;
    const up: any = { state: S, v: S.v, updated_at: new Date().toISOString() };
    if (r?.prev) up.prev = r.prev; else if (before) up.prev = [...row.prev, before].slice(-5);
    const { data, error } = await db.from('games').update(up).eq('code', code).eq('v', row.v).select('v');
    if (error) throw error; if (data?.length) { ping(code, S.v); return { S, r }; }
    await new Promise((z) => setTimeout(z, 15 + Math.random() * 90));
  }
  fail('Gerade ist viel los. Bitte tippe noch einmal.');
}
const show = (S: any, tok: string, board: boolean) => {
  if (tok && tok === S.host) return view(S, 'host');
  const p = tok && S.P.find((q: any) => q.tok === tok); if (p) return view(S, 'player', p);
  if (board) return view(S, 'board');
  return { v: S.v, who: 'gast', ph: S.ph, code: S.code, style: S.cfg.style, pending: S.claims.some((c: any) => c.tok === tok), names: S.ph === 'lobby' ? [] : S.P.map((q: any) => q.n) };
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const raw = await req.text(); if (raw.length > 90000) fail('Die Daten sind zu groß.');
    const m = JSON.parse(raw), tok = String(m.tok || ''), code = String(m.code || '').toUpperCase().slice(0, 8);
    if (m.a === 'create') {
      if (tok.length < 20) fail('Ungültiges Gerät.');
      const c = rand(6), S = newGame(c, tok); const { error } = await db.from('games').insert({ code: c, state: S }); if (error) throw error;
      return json(show(S, tok, false));
    }
    if (m.a === 'view') { const { state: S, v } = await load(code); if (m.since === v) return json({ same: 1, v, now: Date.now() }); return json(show(S, tok, !!m.board)); }
    if (m.a === 'photo') { await load(code, 'v'); const { data } = await db.from('photos').select('data').eq('code', code).eq('pid', String(m.id)).maybeSingle(); return json({ data: data?.data || null }); }
    if (tok.length < 20) fail('Ungültiges Gerät.');
    if (m.a === 'join') { const { S } = await change(code, (S) => { if (!S.P.some((p: any) => p.tok === tok)) join(S, m, tok); }) as any; return json(show(S, tok, false)); }
    if (m.a === 'host') {
      const own = (S: any) => { if (S.host !== tok) fail('Das darf nur der Erzähler.'); };
      if (m.do === 'close') { const { state: S } = await load(code); own(S); await db.from('games').delete().eq('code', code); ping(code, S.v + 1, true); return json({ closed: 1 }); }
      if (m.do === 'undo') { const { S } = await change(code, (S, row) => { own(S); const pv = [...row.prev], o = pv.pop(); if (!o) fail('Es gibt keinen Schritt zum Zurücknehmen.'); o.P.forEach((p: any) => { const q = S.P.find((x: any) => x.id === p.id); if (q) { p.tok = q.tok; p.ph = q.ph; } }); o.tm = o.tm && { end: null, left: o.tm.left }; return { state: o, prev: pv }; }) as any; return json(show(S, tok, false)); }
      const { S } = await change(code, (S) => { own(S); m.do === 'bot' ? addBot(S) : hostAct(S, m); }, ['next', 'force', 'skip', 'doom', 'call', 'hand', 'for'].includes(m.do)) as any; return json(show(S, tok, false));
    }
    const me = (S: any) => S.P.find((p: any) => p.tok === tok) || fail('Du bist in diesem Spiel nicht angemeldet.');
    if (m.a === 'act') { const { S } = await change(code, (S) => { playerAct(S, me(S), m); }) as any; return json(show(S, tok, false)); }
    if (m.a === 'setphoto') {
      const { state } = await load(code), pick = (S: any) => (S.host === tok && m.id ? S.P.find((p: any) => p.id === m.id) || fail('Diese Person gibt es nicht.') : me(S)), p = pick(state); if (state.ph !== 'lobby') fail('Fotos gehen nur vor dem Start.');
      if (m.data) { if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.data) || m.data.length > 70000) fail('Das Foto konnte nicht gelesen werden.'); const { error } = await db.from('photos').upsert({ code, pid: p.id, data: m.data }); if (error) throw error; }
      else await db.from('photos').delete().eq('code', code).eq('pid', p.id);
      const { S } = await change(code, (S) => { const q = pick(S); q.ph = m.data ? (q.phn = (q.phn || 0) + 1) : 0; }) as any; return json(show(S, tok, false));
    }
    fail('Unbekannte Anfrage.');
  } catch (e) {
    const t = String((e as Error)?.message || e); if (t.startsWith('!')) return json({ error: t.slice(1) }, 400);
    console.error(t); return json({ error: 'Der Server hat gerade ein Problem. Bitte versuche es noch einmal.' }, 500);
  }
});
