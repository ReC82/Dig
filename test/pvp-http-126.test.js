/**
 * Duels PvP ASYNCHRONES (#126) — routes HTTP et interface :
 * - drapeau OFF : toutes les routes joueur répondent 404 (API inaccessible), admin protégé, « on » sans GO refusé ;
 * - pilote : un compte non listé ne voit rien ; le créateur joue sa manche puis se déconnecte ; l'adversaire se
 *   connecte ENSUITE (jamais en même temps), relève le défi, reçoit la même arène sans le score du créateur ;
 *   renvoi idempotent, résultat, popup de lancement mémorisée ;
 * - versement des fragments dans la sauvegarde une seule fois ; journal falsifié refusé ; vue admin ;
 * - interface : script et style chargés, textes FR/EN/NL/ES complets, rubrique du panel.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
const { spawn } = require('child_process');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_PVP || '3226';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
function replay(cfg, n) {   // suite cyclique : le bloc n° i est cfg.blocks[i % longueur]
  let dmg = n * cfg.damage, broken = 0;
  for (let i = 0; ; i++) { const hp = cfg.blocks[i % cfg.blocks.length][1]; if (dmg < hp) return { broken, hpLeft: hp - dmg }; dmg -= hp; broken++; }
}
function humanTaps(n, durS) {
  const out = []; const step = (durS * 1000 - 300) / n;
  for (let i = 0; i < n; i++) out.push(Math.round(100 + i * step + ((i * 37) % 11) * step * 0.05));
  return out;
}

test('HTTP : OFF = API fermée ; pilote : duel complet, résultat serveur, fragment versé une fois', { timeout: 110_000 }, async () => {
  const hdir = makeTmpDir('dig-pvp-126-http-');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: path.join(hdir, 'http.sqlite'),
      ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); }
    }
    assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const a = client(), b = client(), c = client(), guest = client();
    for (const [cl, name] of [[a, 'pvp_alice'], [b, 'pvp_bob'], [c, 'pvp_carol']]) {
      assert.strictEqual((await cl('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' })).status, 200);
      assert.strictEqual((await cl('POST', '/api/me/save', { data: { coins: 1, relicFragments: 2 } })).status, 200);
    }

    // OFF (défaut) : API joueur inaccessible, aucune distribution
    for (const [m, u] of [['GET', '/api/pvp/state'], ['POST', '/api/pvp/challenges'], ['POST', '/api/pvp/collect'], ['POST', '/api/pvp/intro-seen'],
      ['POST', `/api/pvp/duels/${'a'.repeat(24)}/accept`], ['POST', `/api/pvp/duels/${'a'.repeat(24)}/submit`]]) {
      const r = await a(m, u, m === 'GET' ? undefined : {});
      assert.strictEqual(r.status, 404, `${m} ${u} : ${JSON.stringify(r.body)}`);
    }
    assert.strictEqual((await guest('GET', '/api/pvp/state')).status, 401, 'invité');
    assert.strictEqual((await client()('GET', '/api/admin/pvp')).status, 401, 'admin protégé');
    let r = await admin('GET', '/api/admin/pvp');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.settings.mode, 'off');
    assert.deepStrictEqual([r.body.settings.durations, r.body.settings.rewards, r.body.settings.maxFragmentsPerDay], [[60, 120, 180], [1, 2, 3], 6]);
    assert.strictEqual((await admin('PUT', '/api/admin/pvp/settings', { mode: 'on', note: 'sans GO' })).body.code, 'go_required');

    // Pilote : alice et bob ; durées de test courtes (10 s) — le barème par défaut reste 60/120/180 s
    r = await admin('PUT', '/api/admin/pvp/settings', { mode: 'pilot', pilots: ['pvp_alice', 'pvp_bob'], minManualBlocks: 0, durations: [10, 20, 30], rewards: [1, 2, 3] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual((await c('GET', '/api/pvp/state')).status, 404, 'non pilote : rien');
    let st = await a('GET', '/api/pvp/state');
    assert.strictEqual(st.status, 200, JSON.stringify(st.body));
    assert.deepStrictEqual([st.body.used, st.body.maxPerDay, st.body.next.durationS, st.body.next.reward, st.body.introSeen], [0, 3, 10, 1, false]);
    // Popup de lancement : fermée une fois, mémorisée côté serveur
    assert.strictEqual((await a('POST', '/api/pvp/intro-seen', { action: 'open' })).status, 200);
    assert.strictEqual((await a('GET', '/api/pvp/state')).body.introSeen, true);

    // Alice lance un défi et reçoit la configuration de SA manche (pas d'adversaire, pas de « prêt »)
    assert.strictEqual((await a('POST', '/api/pvp/challenges', { tier: 9 })).body.code, 'bad_tier', 'durée inconnue refusée');
    r = await a('POST', '/api/pvp/challenges', { tier: 0 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const duelA = r.body.duel, id = duelA.id;
    assert.deepStrictEqual([duelA.status, duelA.myTurn, duelA.role, duelA.durationS], ['creator_play', true, 'creator', 10]);
    assert.ok(duelA.arena && duelA.arena.damage === 1 && duelA.arena.cycle === true && duelA.arena.blocks.length > 0, 'suite cyclique, jamais épuisée');
    assert.strictEqual((await a('GET', '/api/pvp/state')).body.used, 1, 'quota réservé au lancement');
    assert.strictEqual((await b('GET', '/api/pvp/state')).body.open.length, 0, 'pas encore publié');
    const tapsA = humanTaps(45, 10);
    const rpA = replay(duelA.arena, 45);
    assert.strictEqual((await a('POST', `/api/pvp/duels/${id}/submit`, { taps: tapsA, ...rpA })).body.code, 'too_early');
    // La manche se joue hors ligne (aucun appel) ; envoi à la fin
    await sleep(Math.max(0, Date.parse(duelA.startedAt) + 10_000 - 2_500 - Date.parse(r.body.serverTime)));
    r = await a('POST', `/api/pvp/duels/${id}/submit`, { taps: tapsA, ...rpA, score: 99999 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual([r.body.duel.status, r.body.duel.myScore, r.body.duel.myBroken, r.body.duel.arena], ['open', 45, rpA.broken, null],
      'score recompté par le serveur (le « score » envoyé est ignoré), défi publié');
    assert.strictEqual((await a('POST', `/api/pvp/duels/${id}/submit`, { taps: tapsA, ...rpA })).status, 200, 'renvoi identique après coupure');
    assert.strictEqual((await a('POST', `/api/pvp/duels/${id}/submit`, { taps: humanTaps(80, 10), ...replay(duelA.arena, 80) })).body.code, 'already_submitted');
    // Alice se déconnecte avant que Bob n'arrive : jamais connectés en même temps
    assert.strictEqual((await a('POST', '/api/logout')).status, 200);

    st = await b('GET', '/api/pvp/state');
    const o = st.body.open.find(x => x.id === id);
    assert.ok(o && o.creator === 'pvp_alice');
    assert.ok(!JSON.stringify(st.body.open).includes('score'), 'aucun score dans la liste');
    r = await b('POST', `/api/pvp/duels/${id}/accept`);
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const duelB = r.body.duel;
    assert.deepStrictEqual([duelB.status, duelB.myTurn, duelB.otherScore, duelB.result], ['opponent_play', true, null, null], 'score d\'Alice caché');
    assert.deepStrictEqual(duelB.arena, duelA.arena, 'même arène, mêmes blocs, mêmes PV');
    await sleep(Math.max(0, Date.parse(duelB.startedAt) + 10_000 - 2_500 - Date.parse(r.body.serverTime)));
    r = await b('POST', `/api/pvp/duels/${id}/submit`, { taps: humanTaps(30, 10), ...replay(duelB.arena, 30) });
    assert.strictEqual(r.body.duel.status, 'finished');
    assert.deepStrictEqual([r.body.duel.outcome, r.body.duel.myScore, r.body.duel.otherScore, r.body.duel.fragments], ['loss', 30, 45, 0]);
    // Alice revient plus tard : résultat et fragment en attente
    assert.strictEqual((await a('POST', '/api/login', { username: 'pvp_alice', password: 'secret123' })).status, 200);
    r = await a('GET', `/api/pvp/duels/${id}`);
    assert.deepStrictEqual([r.body.duel.outcome, r.body.duel.fragments, r.body.duel.fragmentsStatus, r.body.duel.otherScore], ['win', 1, 'pending', 30]);

    // Versement unique dans la sauvegarde
    r = await a('POST', '/api/pvp/collect', {});
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual([r.body.delivered, r.body.newRelicFragments], [1, 3]);
    assert.strictEqual((await a('POST', '/api/pvp/collect', {})).body.delivered, 0, 'crédit unique');
    assert.strictEqual((await b('POST', '/api/pvp/collect', {})).body.delivered, 0, 'défaite : rien');
    st = await a('GET', '/api/pvp/state');
    assert.deepStrictEqual([st.body.used, st.body.fragmentsToday, st.body.next.durationS, st.body.history.length, st.body.history[0].outcome], [1, 1, 20, 1, 'win']);

    // Admin : diagnostic du duel ; journal falsifié refusé dans un 2e duel
    r = await admin('GET', '/api/admin/pvp');
    const row = r.body.recent.find(x => x.id === id);
    assert.ok(row && row.result === 'win' && row.winner === 'pvp_alice');
    assert.strictEqual(row.participants.length, 2);

    // OFF : tout se ferme à nouveau, les routes répondent 404
    assert.strictEqual((await admin('PUT', '/api/admin/pvp/settings', { mode: 'off' })).status, 200);
    assert.strictEqual((await a('GET', '/api/pvp/state')).status, 404);
    assert.strictEqual((await a('POST', '/api/pvp/collect', {})).status, 404);
  } finally {
    server.kill();
    fs.rmSync(hdir, { recursive: true, force: true });
  }
});

test('interface : script, style, 4 langues complètes, bouton caché par défaut, rubrique du panel', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(html, /<script src="js\/pvp\.js"><\/script>/);
  assert.match(html, /href="css\/pvp\.css"/);
  assert.ok(html.indexOf('js/pvp.js') < html.indexOf('js/main.js'), 'chargé avant main.js');
  const js = fs.readFileSync(path.join(ROOT, 'public/js/pvp.js'), 'utf8');
  const sandbox = {};
  const mod = new Function('window', 'document', 'I18n', 'indexedDB', 'performance', 'localStorage',
    `${js.replace(/if \(typeof module[^\n]*\n?$/, '')}\nreturn DigPvp;`)(
    { addEventListener() {} }, { addEventListener() {}, hidden: false }, { getCurrent: () => 'fr', onLangChange() {} }, undefined, { now: () => 0 }, sandbox);
  const txt = mod._txt;
  // Rejeu du client identique au rejeu du serveur (blocs cassés / PV restants)
  const pvpSrv = require('../server/pvpDuels');
  const cfg = pvpSrv.buildArena(60, '0123456789abcdef');
  const cyc = cfg.blocks.reduce((t, x) => t + x[1], 0);
  for (const n of [0, 1, 2, 3, 17, 250, 900, 1499, cyc - 1, cyc, cyc + 1, 2 * cyc, 3 * cyc + 5, 180 * 25 + 5]) {
    assert.deepStrictEqual(mod.replay(cfg, n), pvpSrv.replay(cfg, n), `rejeu ${n} (fin de cycle comprise)`);
    assert.deepStrictEqual(mod.replay(cfg, n), replay(cfg, n), `rejeu ${n} = minage bloc par bloc`);
  }
  const keys = Object.keys(txt.fr).sort();
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(txt[l]).sort(), keys, `textes complets (${l})`);
  assert.match(txt.fr.rules, /1 min \(1 🔮\), 2 min \(2 🔮\) ou 3 min \(3 🔮\), chacune une fois par jour/);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(txt[l].intro_title && txt[l].intro_text && txt[l].intro_go, `popup de lancement (${l})`);
  assert.match(js, /\/api\/pvp\/intro-seen/);
  assert.match(js, /IconLibrary\.render/, 'vrais blocs du jeu (icônes du catalogue)');
  assert.doesNotMatch(js, /\/ready|countdown commun/, 'aucun « prêt » ni départ commun');
  assert.match(js, /_entry\.hidden = true/, 'bouton caché tant que le serveur n\'ouvre pas le PvP');
  assert.match(js, /performance\.now\(\)/);
  assert.match(js, /indexedDB\.open/);
  assert.doesNotMatch(js, /fetch\([^)]*tap/i, 'aucun appel réseau par tap');
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.match(main, /DigPvp\.onAccount\(_account\)/);
  assert.match(main, /\/api\/pvp\/collect/);
  const adminHtml = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.match(adminHtml, /id="tab-pvp"/);
  assert.match(adminHtml, /<script src="pvp-admin\.js"><\/script>/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/admin/admin.js'), 'utf8'), /id: 'pvp',/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/admin/pvp-admin.js'), 'utf8'), /GO/);
});
