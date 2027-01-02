#!/usr/bin/env node
'use strict';
/**
 * Test de charge (#140) : N joueurs simultanés qui minent, gèrent leur village, achètent et consultent le jeu, à travers nginx et TLS.
 *   node tools/load/run.js --url https://127.0.0.1 --host dev.example.test --users 100 --seconds 60 [--ramp 20] [--auth nom:mdp] [--out r.json]
 *
 * REFUSE toute adresse autre que cette machine : jamais contre le vrai jeu.
 *
 * Rythme de chaque joueur, volontairement au-dessus du réel (30/12 → 02/01 : moyenne 6,4 requêtes API par minute active, p90 16, 0,7 sauvegarde) :
 * minage sans pause (sauvegarde toutes les 12 s, cadence maximale du jeu) + sondages du client + achats, ventes, village et classement ≈ 20 par minute.
 */
const https = require('https');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const url = new URL(arg('url', 'https://127.0.0.1')), HOST = arg('host', url.hostname);
const USERS = Number(arg('users', 10)), SECONDS = Number(arg('seconds', 60)), RAMP = Number(arg('ramp', 20)), AUTH = arg('auth', '');
if (!/^(127\.0\.0\.1|localhost|\[::1\])$/.test(url.hostname)) { console.error('REFUSÉ : test de charge sur cette machine seulement'); process.exit(2); }

const lib = url.protocol === 'https:' ? https : http;
const agent = new lib.Agent({ keepAlive: true, maxSockets: USERS * 2, rejectUnauthorized: false, servername: HOST });
const samples = [], errors = {}, sleep = ms => new Promise(r => setTimeout(r, ms));
let measuring = false, stop = false, inside = 0;
const arrivals = [];
const note = k => { errors[k] = (errors[k] || 0) + 1; };

function player(n) {
  let cookie = '', rev = null, cents = null, save = null, blocks = 0, season = null, acked = 0;
  const me = crypto.randomUUID(), rid = () => crypto.randomBytes(12).toString('hex');
  const call = (method, path, body, kind = 'api') => new Promise(resolve => {
    const payload = body === undefined ? null : JSON.stringify(body), t0 = process.hrtime.bigint();
    const req = lib.request({ agent, hostname: url.hostname, port: url.port || undefined, servername: HOST, method, path,
      headers: { Host: HOST, 'Accept-Encoding': 'gzip', 'X-Forwarded-For': `10.0.${n >> 8}.${n & 255}`, ...(AUTH ? { Authorization: `Basic ${Buffer.from(AUTH).toString('base64')}` } : {}),
        ...(cookie ? { Cookie: cookie } : {}), ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}) } }, res => {
      const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => {
        const ms = Number(process.hrtime.bigint() - t0) / 1e6, buf = Buffer.concat(parts);
        if (measuring) samples.push([kind === 'static' ? 'fichiers' : path.split('?')[0].replace(/\/\d+/g, '/:id'), ms, res.statusCode, buf.length]);
        if (res.statusCode >= 500) note(`${res.statusCode} ${method} ${path}`); else if (res.statusCode >= 400) note(`${res.statusCode} ${method} ${path.split('?')[0]}`);
        const c = res.headers['set-cookie']; if (c) cookie = c[0].split(';')[0];
        let json = null;
        if (kind !== 'static') { try { json = JSON.parse(res.headers['content-encoding'] === 'gzip' ? require('zlib').gunzipSync(buf) : buf); } catch (_) { note(`réponse illisible ${path}`); } }
        resolve({ status: res.statusCode, body: json, text: kind === 'static' ? (res.headers['content-encoding'] === 'gzip' ? require('zlib').gunzipSync(buf).toString() : buf.toString()) : null });
      });
    });
    req.setTimeout(30_000, () => req.destroy(new Error('délai'))); req.on('error', e => { note(`réseau ${e.code || e.message}`); resolve({ status: 0, body: null }); });
    req.end(payload);
  });
  const money = (r, delta, label) => {   // solde renvoyé par le serveur = ancien solde ± montant, au centime
    if (r.status !== 200) return; const now = r.body.newCoinsCents ?? r.body.coinsCents ?? r.body.wallet?.coinsCents;
    if (delta !== null && !r.body.duplicate && now !== cents + delta) note(`INTÉGRITÉ solde après ${label}`);
    cents = now; rev = r.body.revision ?? r.body.wallet?.revision ?? rev; acked++; save.coinsCents = cents; save.coins = cents / 100;
  };

  async function enter() {
    const home = await call('GET', '/', undefined, 'static');
    const files = [...(home.text || '').matchAll(/(?:src|href)="(?!https?:)([^"]+\?v=[^"]+)"/g)].map(m => `/${m[1].replace(/^\//, '')}`);
    for (let i = 0; i < files.length; i += 6) await Promise.all(files.slice(i, i + 6).map(f => call('GET', f, undefined, 'static')));   // première visite, cache vide
    const r = await call('POST', '/api/login', { username: `charge_${n}`, password: 'charge-140-motdepasse' });
    if (r.status !== 200) { note('CONNEXION impossible'); return false; }
    const c = await call('POST', '/api/me/play/claim', { controllerId: me });
    save = c.body?.save?.data; rev = c.body?.save?.revision; cents = save?.coinsCents;
    if (!save) { note('PARTIE absente'); return false; }
    season = (await call('GET', '/api/seasons/current')).body?.season?.id;
    for (const p of ['/api/me', '/api/blocks/catalog', '/api/upgrades/catalog', '/api/relics/catalog', '/api/collections/catalog', '/api/ui-icons', '/api/news', '/api/me/missions', '/api/me/missions/week', '/api/runes', '/api/bombs', '/api/creatures', '/api/shop/chests', '/api/me/souvenir-bonuses']) await call('GET', p);
    return true;
  }
  async function mine() {
    blocks += 6; const depth = save.depth; save.depth += 6; cents += 6 * 250; save.coinsCents = cents; save.coins = cents / 100; save.lastSaveTime = Date.now();
    save.seasonStats = { seasonId: season, maxDepth: blocks, manualBlocks: blocks, autoBlocks: 0, manualClicks: blocks * 6 };
    const r = await call('POST', '/api/me/save', { data: save, baseRevision: rev, controllerId: me });
    if (r.status === 200) { rev = r.body.revision; acked++; } else if (r.body?.save) { note('CONFLIT de sauvegarde'); save = r.body.save.data; rev = r.body.save.revision; cents = save.coinsCents; } else { cents -= 6 * 250; blocks -= 6; save.depth = depth; save.coinsCents = cents; save.coins = cents / 100; }
  }
  async function trade() {
    const v = (await call('GET', '/api/shop/materials')).body?.items?.find(i => i.item === 'pierre'); if (!v) return;
    if (n % 2) { const r = await call('POST', '/api/inventory/sell', { item: 'pierre', qty: 5, unitCents: v.sellCents, requestId: rid(), controllerId: me }); money(r, r.body?.totalCents ?? null, 'vente'); }
    else if (v.pool >= 1) { const r = await call('POST', '/api/shop/materials/buy', { item: 'pierre', qty: 1, unitCents: v.buyCents, requestId: rid(), controllerId: me }); money(r, r.status === 200 ? -r.body.totalCents : null, 'achat'); }
  }
  async function village() {
    const v = (await call('GET', '/api/village')).body; if (!v) return;
    if (v.stage === 'none') money(await call('POST', '/api/village/land', { requestId: rid(), controllerId: me }), null, 'terrain');
  }
  const chest = async () => money(await call('POST', '/api/me/shop/chest/open', { chestId: 'simple', controllerId: me }), null, 'coffre');
  const board = async () => { await call('GET', '/api/seasons/current'); if (season) await call('GET', `/api/seasons/${season}/leaderboard`); };
  const get = (...p) => async () => { for (const x of p) await call('GET', x); };

  async function play() {
    await sleep((n - 1) / USERS * RAMP * 1000);
    const t0 = Date.now(); if (!await enter()) { inside++; return null; } inside++; arrivals.push(Date.now() - t0);
    // [période en secondes, action] : périodes du client (public/js/main.js), départs décalés
    const jobs = [[12, mine], [15, () => call('POST', '/api/me/play/heartbeat', { controllerId: me })], [60, get('/api/upgrades/catalog', '/api/pickaxe/config', '/api/version')], [60, get('/api/pvp/state', '/api/companies/state')],
      [60, village], [60, trade], [90, board], [120, get('/api/grimoire', '/api/souvenirs/trades/access', '/api/news')], [150, chest], [180, get('/api/creatures', '/api/me/missions')]]
      .map(([s, fn]) => ({ every: s * 1000, fn, at: Date.now() + Math.random() * s * 1000 }));
    while (!stop) {   // un joueur fait une chose à la fois
      const j = jobs.reduce((a, b) => (a.at <= b.at ? a : b)), wait = j.at - Date.now();
      if (wait > 0) { await sleep(Math.min(wait, 500)); continue; }
      j.at = Date.now() + j.every * (0.9 + Math.random() * 0.2); await j.fn();
    }
    const last = (await call('GET', '/api/me/save')).body?.save;   // tout ce que le serveur a confirmé est bien là
    if (!last || last.revision !== rev) note('INTÉGRITÉ révision finale'); if (last && last.data.coinsCents !== cents) note('INTÉGRITÉ solde final');
    if (last && last.data.depth !== save.depth) note('INTÉGRITÉ profondeur finale');
    return { rev, acked };
  }
  return play();
}

const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : null), r1 = x => (x === null ? null : Math.round(x * 10) / 10);
function stats(rows) { const ms = rows.map(r => r[1]).sort((a, b) => a - b); return { n: ms.length, p50: r1(pct(ms, 0.5)), p95: r1(pct(ms, 0.95)), p99: r1(pct(ms, 0.99)), max: r1(ms.at(-1) ?? null) }; }

(async () => {
  const all = Array.from({ length: USERS }, (_, i) => player(i + 1));
  while (inside < USERS) await sleep(200);   // l'arrivée (cache vide, mot de passe) est mesurée à part du régime normal
  await sleep(5000); measuring = true; const t0 = Date.now(); if (arg('mark', '')) fs.writeFileSync(arg('mark', ''), 'start');
  await sleep(SECONDS * 1000); measuring = false; const dur = (Date.now() - t0) / 1000; if (arg('mark', '')) fs.writeFileSync(arg('mark', ''), 'end'); stop = true;
  const done = await Promise.all(all), api = samples.filter(s => s[0] !== 'fichiers'), by = {};
  for (const s of api) (by[s[0]] ||= []).push(s);
  const out = { users: USERS, seconds: Math.round(dur), playersOk: done.filter(Boolean).length, confirmedWrites: done.reduce((n, d) => n + (d?.acked || 0), 0), apiPerSecond: r1(api.length / dur), apiPerPlayerMinute: r1(api.length / dur * 60 / USERS),
    writesPerSecond: r1(api.filter(s => /save|buy|sell|open|land/.test(s[0]) && !/recap/.test(s[0])).length / dur), kbPerSecond: Math.round(samples.reduce((n, s) => n + s[3], 0) / dur / 1024), api: stats(api),
    arrivalMs: { p50: pct(arrivals.sort((a, b) => a - b), 0.5), p95: pct(arrivals, 0.95), max: arrivals.at(-1) ?? null }, http5xx: samples.filter(s => s[2] >= 500).length, errors, routes: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, stats(v)]).sort((a, b) => b[1].p95 - a[1].p95).slice(0, 12)) };
  if (arg('out', '')) fs.writeFileSync(arg('out', ''), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1)); agent.destroy();
  process.exitCode = Object.keys(errors).some(k => /INTÉGRITÉ|CONNEXION|PARTIE|^5/.test(k)) || out.playersOk !== USERS ? 1 : 0;
})();
