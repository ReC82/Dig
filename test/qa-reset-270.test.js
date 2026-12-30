/**
 * Compte de recette LODYNOOB (#270) : droit lié à l'identité, remise à zéro de TOUTES les familles de progression, comptes tiers
 * inchangés, essais successifs, concurrence, panne au milieu, anciens appareils, sauvegarde hors ligne, restauration admin, et
 * liste de contrôle des tables. Comptes fictifs sur une base temporaire : aucun compte réel.
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_QA270 || '3270';
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');
const PASS = 'secret123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = makeTmpDir('dig-qa270-');
process.env.DB_FILE = path.join(dir, 'qa.sqlite');   // même base que le serveur, pour les contrôles directs

let server, db, qa, raw, season;

async function startServer() {
  server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT, SESSIONS_DIR: path.join(dir, 'sessions'), ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), RATE_REGISTER_MAX: '100', RATE_SAVE_MAX: '1000', RATE_PLAY_MAX: '1000', RATE_QA_RESET_MAX: '40' } });
  let log = '';
  for (const s of [server.stdout, server.stderr]) s.on('data', d => { log += d; });
  for (let i = 0; i < 200; i++) {
    try { await fetch(`${BASE}/api/version`); return; } catch (_) { /* pas encore prêt */ }
    if (server.exitCode !== null) break;
    await sleep(100);
  }
  throw new Error(`Serveur de test non démarré :\n${log}`);
}

function client() {
  let cookie = '';
  const call = async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    let json = null; try { json = await res.json(); } catch (_) { /* pas du JSON */ }
    return { status: res.status, body: json };
  };
  return call;
}
const _admin = client();
const admin = (m, u, b) => _admin(m, u, b, { Authorization: `Bearer ${ADMIN}` });
const id = () => crypto.randomBytes(12).toString('hex');

async function player(name) {
  const call = client();
  const r = await call('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: PASS });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  return { call, id: r.body.user.id, name };
}
const mark = p => raw.prepare('INSERT INTO qa_accounts (user_id, identity) VALUES (?, ?)').run(p.id, qa.identityOf(raw.prepare('SELECT * FROM users WHERE id = ?').get(p.id)));
const save = pid => raw.prepare('SELECT data, version FROM user_saves WHERE user_id = ?').get(pid);
const all = (t, where, pid) => raw.prepare(`SELECT * FROM "${t}" WHERE ${where}`).all({ uid: pid });
/** { table: nombre de lignes } de toutes les tables de progression. */
const rows = pid => Object.fromEntries(qa.progressTables().map(t => [t.name, all(t.name, t.where, pid).length]).filter(x => x[1]));
const triggers = () => JSON.stringify(raw.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name").all());

/** Une ligne synthétique du joueur dans CHAQUE table de progression, contraintes suspendues sur cette seule connexion. */
function fillEverything(p, tag) {
  raw.pragma('foreign_keys = OFF'); raw.pragma('ignore_check_constraints = ON');
  const creature = `c-${tag}`;
  for (const t of [...qa.progressTables()].reverse()) {
    const cols = raw.prepare(`PRAGMA table_info("${t.name}")`).all(), v = {};
    for (const c of cols) {
      if (c.name === 'user_id' || c.name === 'owner_id' || c.name === 'original_owner_id') v[c.name] = p.id;
      else if (c.name === 'creature_uuid' || (t.name === 'creatures' && c.name === 'uuid')) v[c.name] = creature;
      else if (c.name === 'synthetic' || c.name === 'test') v[c.name] = 0;
      else if (c.pk && /INT/i.test(c.type) && cols.filter(x => x.pk).length === 1) continue;
      else if (c.notnull && c.dflt_value == null || c.pk) v[c.name] = /INT|REAL|NUM/i.test(c.type) ? 900000 + p.id : c.name === 'uuid' || /key|request|ref|_id$/.test(c.name) ? `${t.name}-${tag}` : '{}';
    }
    const k = Object.keys(v);
    raw.prepare(`INSERT OR IGNORE INTO "${t.name}" (${k.map(x => `"${x}"`).join(',')}) VALUES (${k.map(() => '?').join(',')})`).run(...k.map(x => v[x]));
  }
  raw.pragma('foreign_keys = ON'); raw.pragma('ignore_check_constraints = OFF');
}
const DATA = (extra = {}) => ({ saveVersion: 16, lastSaveTime: Date.now(), depth: 1, coins: 0, gems: 0, seasonStats: { seasonId: season.id, maxDepth: 0, manualBlocks: 0, autoBlocks: 0, manualClicks: 0, suspiciousScore: 0 }, ...extra });
/** Cette page prend la main et enregistre une partie avancée. */
async function play(p, controllerId, extra) {
  await p.call('POST', '/api/me/play/claim', { controllerId });
  const r = await p.call('POST', '/api/me/save', { data: DATA(extra), baseRevision: save(p.id)?.version ?? null, controllerId });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
}
async function reset(p, controllerId, extra = {}) {
  await p.call('POST', '/api/me/play/claim', { controllerId });
  const info = (await p.call('GET', '/api/me/qa-reset')).body ?? {};
  return p.call('POST', '/api/me/qa-reset', { confirmUsername: p.name, password: PASS, expectedRevision: info.revision ?? null, requestId: id(), controllerId, ...extra });
}

test.before(async () => {
  await startServer();
  db = require('../server/db');
  qa = require('../server/qaAccount');
  db.initDb(); raw = db.getDb(); raw.pragma('busy_timeout = 5000');
  season = (await (await fetch(`${BASE}/api/seasons/current`)).json()).season;
  // Écrans ouverts comme en production, pour comparer de vraies réponses
  const previews = require('../server/previews');
  for (const k of ['inventory', 'village', 'creatures', 'monuments', 'runes', 'bombs']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 270' });
});
test.after(() => { server?.kill(); try { raw?.close(); } catch (_) { /* déjà fermée */ } fs.rmSync(dir, { recursive: true, force: true }); });

test('liste de contrôle : toute table liée à un joueur est rangée, et une nouvelle table remise à zéro est relue', () => {
  assert.deepStrictEqual(qa.unclassified(), [], 'table liée à un joueur non rangée dans server/qaAccount.js');
  const reviewed = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/qa-reset-tables-270.json'), 'utf8'));
  const HOW = 'nouvelle table : effacée à la remise à zéro ? La ranger dans server/qaAccount.js, puis dans test/fixtures/qa-reset-tables-270.json';
  assert.deepStrictEqual(qa.tableNames().filter(t => !reviewed.includes(t)), [], HOW);
  // Tables créées à la première utilisation : lues aussi dans le code
  const known = new Set([...reviewed, ...Object.keys(qa.KEEP), ...Object.keys(qa.CUSTOM), ...qa.ANONYMIZE]), created = new Set();
  for (const f of fs.readdirSync(path.join(ROOT, 'server')).filter(x => x.endsWith('.js'))) {
    for (const m of fs.readFileSync(path.join(ROOT, 'server', f), 'utf8').matchAll(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(([\s\S]*?)\)\s*[;`'"]/g)) if (/\buser_id\b/.test(m[2])) created.add(m[1]);
  }
  assert.ok(created.size > 150, `${created.size} tables lues dans le code`);
  assert.deepStrictEqual([...created].filter(t => !known.has(t)), [], HOW);
  const names = new Set(raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name));
  for (const t of [...Object.keys(qa.KEEP), ...Object.keys(qa.CUSTOM), ...qa.ANONYMIZE]) assert.ok(names.has(t) || created.has(t), `${t} n'existe plus`);
});

test('droit : identité vérifiée seulement, inscrite une fois, jamais transmise à un compte recréé', async () => {
  const p = await player('qaident'), other = await player('qaother');
  const u = () => raw.prepare('SELECT * FROM users WHERE id = ?').get(p.id);
  assert.strictEqual(qa.applyOwnerDecision('0'.repeat(64)), null, 'identité inconnue : rien');
  assert.strictEqual(qa.isQa(p.id), false);
  assert.deepStrictEqual(qa.applyOwnerDecision(qa.identityOf(u())), { userId: p.id });
  assert.ok(qa.isQa(p.id)); assert.ok(!qa.isQa(other.id));
  raw.prepare('DELETE FROM qa_accounts WHERE user_id = ?').run(p.id);
  assert.strictEqual(qa.applyOwnerDecision(qa.identityOf(u())), null, 'jamais rejouée après un retrait');
  mark(p);
  // Même numéro et même pseudo, mais compte recréé (autre date) : aucun droit, malgré une ligne restée
  raw.prepare("UPDATE users SET created_at = '2030-01-01 00:00:00' WHERE id = ?").run(p.id);
  assert.ok(!qa.isQa(p.id));
  assert.strictEqual((await p.call('GET', '/api/me/qa-reset')).status, 404);
  assert.strictEqual((await reset(p, id())).status, 404);
});

test('autres comptes : 404 même avec une requête forgée ; rien ne change', async () => {
  const q = await player('qavictim'), bad = await player('qabad'); mark(q);
  await play(q, id(), { coins: 77 });
  const before = JSON.stringify(save(q.id));
  assert.strictEqual((await client()('POST', '/api/me/qa-reset', {})).status, 401, 'sans session');
  for (const extra of [{}, { userId: q.id, username: q.name, confirmUsername: q.name }, { confirmUsername: 'LODYNOOB' }]) assert.strictEqual((await reset(bad, id(), extra)).status, 404);
  assert.strictEqual((await bad.call('GET', `/api/me/qa-reset?userId=${q.id}`)).status, 404);
  assert.ok(!('qa' in (await bad.call('GET', '/api/me')).body.user), 'rien d\'annoncé aux autres comptes');
  // Aucun pouvoir admin pour le compte de recette
  assert.ok([401, 403].includes((await q.call('POST', `/api/admin/players/${bad.id}/test-runs/reset`, {})).status));
  assert.strictEqual(JSON.stringify(save(q.id)), before);
});

test('confirmations : pseudo exact, mot de passe, révision, JSON, même origine, page qui a la main, session fermée', async () => {
  const p = await player('qaconfirm'); mark(p);
  const c = id(); await play(p, c, { coins: 5 });
  const before = JSON.stringify(save(p.id));
  const no = async (r, status, code) => { const x = await r; assert.strictEqual(x.status, status, JSON.stringify(x.body)); if (code) assert.strictEqual(x.body.code, code); };
  await no(reset(p, c, { confirmUsername: 'QACONFIRM' }), 400, 'confirm_username');
  await no(reset(p, c, { password: 'autre' }), 403, 'password');
  await no(reset(p, c, { password: undefined }), 403, 'password');
  await no(reset(p, c, { expectedRevision: 999 }), 409, 'stale_preview');
  await no(reset(p, c, { requestId: 'x' }), 400, 'request_id');
  await no(p.call('POST', '/api/me/qa-reset', 'confirmUsername=x', { 'Content-Type': 'application/x-www-form-urlencoded' }), 403, 'origin');
  await no(p.call('POST', '/api/me/qa-reset', {}, { Origin: 'https://exemple.invalid' }), 403, 'origin');
  const info = (await p.call('GET', '/api/me/qa-reset')).body;
  const other = await p.call('POST', '/api/me/qa-reset', { confirmUsername: p.name, password: PASS, expectedRevision: info.revision, requestId: id(), controllerId: id() });
  assert.ok(other.status === 409 && other.body.notController, 'page sans la main');
  raw.prepare('UPDATE users SET auth_version = auth_version + 1 WHERE id = ?').run(p.id);   // mot de passe changé ailleurs
  await no(p.call('POST', '/api/me/qa-reset', {}), 401);
  assert.strictEqual(JSON.stringify(save(p.id)), before, 'aucun refus n\'efface quoi que ce soit');
});

test('remise à zéro complète : toutes les familles, comptes tiers intacts, comme une inscription neuve, puis encore', async () => {
  const p = await player('qafull'), third = await player('qathird'); mark(p);
  const c = id(); await play(p, c, { coins: 4321, gems: 9, depth: 40, relics: { eye_of_miner: 2 }, stats: { blocksDestroyed: 300 } });
  await play(third, id(), { coins: 1234, depth: 12 });
  for (const url of ['/api/village', '/api/creatures', '/api/discover']) await p.call('GET', url);
  fillEverything(p, 'p'); fillEverything(third, 't');
  const names = qa.tableNames();
  assert.deepStrictEqual(names.filter(t => !rows(p.id)[t]), [], 'chaque table de progression contient une ligne avant');
  raw.prepare("INSERT INTO gem_ledger (user_id, delta, balance_after, reason, op_key) VALUES (?, 1, 1, 'essai', 'cle-du-jour')").run(p.id);
  raw.prepare("INSERT INTO anticheat_logs (user_id, username, season_id, period_clicks, inferred_cps, action_taken) VALUES (?, 'qafull', ?, 5, 5, 'flagged')").run(p.id, season.id);
  const user = () => { const { league_id, ...u } = raw.prepare('SELECT * FROM users WHERE id = ?').get(p.id); return u; };
  const u0 = user(), t0 = triggers(), snap3 = JSON.stringify(qa.progressTables().map(t => all(t.name, t.where, third.id))), save3 = JSON.stringify(save(third.id));

  // Panne au milieu : tout revient, verrous compris
  raw.exec("CREATE TRIGGER z_panne BEFORE DELETE ON village_plots BEGIN SELECT RAISE(ABORT, 'x'); END; CREATE TRIGGER z_panne2 BEFORE INSERT ON player_reset_guards BEGIN SELECT RAISE(ABORT, 'panne'); END");
  const s0 = JSON.stringify([save(p.id), rows(p.id)]);
  assert.strictEqual((await reset(p, c)).status, 500);
  assert.strictEqual(JSON.stringify([save(p.id), rows(p.id)]), s0, 'rien de partiel');
  raw.exec('DROP TRIGGER z_panne; DROP TRIGGER z_panne2');
  assert.strictEqual(triggers(), t0);

  const r = await reset(p, c);
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(triggers(), t0, 'protections rétablies à l\'identique');
  assert.deepStrictEqual(raw.pragma('foreign_key_check').filter(x => x.table === 'user_saves'), []);
  assert.deepStrictEqual(user(), u0, 'compte, e-mail et mot de passe intacts');
  assert.strictEqual(JSON.stringify(qa.progressTables().map(t => all(t.name, t.where, third.id))), snap3, 'compte tiers identique');
  assert.strictEqual(JSON.stringify(save(third.id)), save3);
  assert.strictEqual(raw.prepare('SELECT COUNT(*) n FROM anticheat_logs WHERE user_id = ?').get(p.id).n, 1, 'preuve gardée');
  assert.strictEqual(raw.prepare("SELECT COUNT(*) n FROM gem_ledger WHERE user_id = ? AND op_key = 'cle-du-jour'").get(p.id).n, 0, 'clé du jour libérée');
  assert.ok(qa.isQa(p.id), 'droit conservé');

  // Même parcours qu'un vrai nouveau joueur → mêmes tables, mêmes écrans
  const fresh = await player('qafresh'); await play(fresh, id()); await fresh.call('GET', '/api/me');
  await p.call('GET', '/api/me'); await play(p, id());
  assert.deepStrictEqual(rows(p.id), rows(fresh.id));
  const norm = x => JSON.stringify(x, (k, v) => (/uuid|At$|_at$|Ms$|_ms$|^now$|serial|^id$|^t$|seed/i.test(k) || (typeof v === 'string' && /^20\d\d-\d\d-\d\d[ T]\d\d:/.test(v)) ? undefined : v));   // heures : jamais égales à la seconde près
  for (const url of ['/api/village', '/api/creatures', '/api/monuments', '/api/runes', '/api/me/badges', '/api/me/tutorial', '/api/discover']) {
    const [a, b] = await Promise.all([p.call('GET', url), fresh.call('GET', url)]);
    assert.strictEqual(a.status, 200, url); assert.strictEqual(b.status, 200, url); assert.strictEqual(norm(a.body), norm(b.body), url);
  }

  // Essais successifs, chacun archivé à part
  for (let n = 2; n <= 3; n++) { const k = id(); await play(p, k, { coins: n * 100 }); assert.strictEqual((await reset(p, k)).status, 200); assert.strictEqual(JSON.parse(save(p.id).data).coins, 0); }
  assert.deepStrictEqual(raw.prepare('SELECT run_no, end_kind, actor FROM player_test_runs WHERE user_id = ? ORDER BY run_no').all(p.id).map(x => `${x.run_no} ${x.end_kind} ${x.actor}`), [1, 2, 3].map(n => `${n} qa_reset joueur (compte de recette)`));
  assert.ok((await admin('GET', `/api/admin/players/${p.id}/test-runs`)).body.auditChain.ok);
});

test('concurrence, réponse perdue, ancien appareil, sauvegarde hors ligne', async () => {
  const p = await player('qamulti'); mark(p);
  const phone = id(), pc = id();
  await play(p, phone, { coins: 900, depth: 30 });
  const oldRev = save(p.id).version;
  await play(p, pc, { coins: 950, depth: 31 });
  const rev = save(p.id).version, requestId = id();
  const body = { confirmUsername: p.name, password: PASS, expectedRevision: rev, requestId, controllerId: pc };
  const both = await Promise.all([p.call('POST', '/api/me/qa-reset', body), p.call('POST', '/api/me/qa-reset', body), p.call('POST', '/api/me/qa-reset', { ...body, requestId: id() })]);
  assert.strictEqual(raw.prepare('SELECT COUNT(*) n FROM player_test_runs WHERE user_id = ?').get(p.id).n, 1, `une seule remise à zéro : ${JSON.stringify(both.map(x => x.status))}`);
  // Peu importe laquelle des deux demandes a gagné : la rejouer ne doit rien effacer de plus
  const won = raw.prepare('SELECT request_id r FROM player_test_runs WHERE user_id = ?').get(p.id).r;
  const again = await p.call('POST', '/api/me/qa-reset', { ...body, requestId: won });
  assert.ok(again.status === 200 && again.body.replayed, 'réponse perdue : même résultat, rien de plus');
  // Anciennes pages (téléphone, PC, client sans révision, PWA hors ligne) : refusées, la partie reste neuve
  for (const [controllerId, baseRevision] of [[phone, oldRev], [phone, save(p.id).version], [pc, rev], [undefined, undefined]]) {
    const r = await p.call('POST', '/api/me/save', { data: DATA({ coins: 99999, depth: 99 }), baseRevision, controllerId });
    assert.strictEqual(r.status, 409, JSON.stringify(r.body));
  }
  assert.strictEqual(JSON.parse(save(p.id).data).coins, 0);
  // La page rechargée reprend la main et enregistre la nouvelle partie
  await play(p, id(), { coins: 3 });
  assert.strictEqual((await p.call('GET', '/api/me')).body.user.qa.resets, 1, 'les autres appareils savent qu\'il faut purger');
});

test('restauration par l\'admin : toutes les tables reviennent, l\'essai en cours est archivé', async () => {
  const p = await player('qarestore'); mark(p);
  const c = id(); await play(p, c, { coins: 555, depth: 8 });
  await p.call('GET', '/api/creatures');
  raw.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'pierre', 42)").run(p.id);
  const before = rows(p.id);
  assert.strictEqual((await reset(p, c)).status, 200);
  const run = raw.prepare('SELECT id FROM player_test_runs WHERE user_id = ?').get(p.id).id;
  const pre = (await admin('GET', `/api/admin/players/${p.id}/test-runs/${run}/restore-preview`)).body;
  const r = await admin('POST', `/api/admin/players/${p.id}/test-runs/${run}/restore`, { confirmUsername: p.name, expectedRevision: pre.expectedRevision, requestId: id(), reason: 'retour essai 1' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.deepStrictEqual(rows(p.id), before);
  assert.strictEqual(raw.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'pierre'").get(p.id).qty, 42);
  assert.strictEqual(JSON.parse(save(p.id).data).coins, 555);
});

test('compte privé : hors classement, invisible des autres, actions tournées vers eux refusées, quotas réels intacts', async () => {
  const p = await player('qaprivate'), o = await player('qaneighbour'); mark(p);
  await play(p, id()); await play(o, id());
  for (const x of [p, o]) raw.prepare('INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks, is_active) VALUES (?, ?, 50, 50, 50, 1) ON CONFLICT DO UPDATE SET manual_blocks = 50, effective_manual_blocks = 50, is_active = 1').run(season.id, x.id);
  const board = (await o.call('GET', '/api/seasons/active/leaderboard')).body.leaderboard.map(x => x.username);
  assert.ok(board.includes(o.name) && !board.includes(p.name));
  assert.strictEqual(db.getPlayerSeasonRank(season.id, p.id), null);
  assert.ok(!db.getSeasonParticipantsRanked(season.id).some(x => x.user_id === p.id), 'jamais dans un classement figé ni une remise');
  assert.ok(db.getSeasonParticipantsRanked(season.id).some(x => x.user_id === o.id));
  for (const url of ['/api/friends/request', '/api/friends/accept', '/api/companies', '/api/brotherhood/create', '/api/souvenirs/trades', '/api/monuments/1/contribute', '/api/monuments/1/participate', '/api/pvp/challenges', '/api/shop/orders', '/API/Friends/request']) {
    const r = await p.call('POST', url, { username: o.name });
    assert.ok(r.status === 403 && r.body.code === 'qa_account', `${url} ${r.status}`);
    assert.notStrictEqual((await o.call('POST', url, {})).body?.code, 'qa_account', `${url} : ouvert aux autres`);
  }
  const found = await o.call('GET', '/api/friends/search?q=qaprivate');
  assert.ok(!JSON.stringify(found.body).includes(p.name) || found.status !== 200);

  // Œuf d'une vraie édition : jouable, numéroté à part, édition et numéros publics inchangés
  const creatures = require('../server/creatures');
  const ch = raw.prepare("SELECT c.edition_id e, c.channel ch FROM creature_edition_channels c JOIN creature_editions e ON e.id = c.edition_id WHERE c.quota > c.issued + 2 LIMIT 1").get();
  assert.ok(ch, 'une édition avec un quota'); raw.prepare("UPDATE creature_editions SET status = 'active' WHERE id = ?").run(ch.e);
  const issued = () => raw.prepare('SELECT issued FROM creature_edition_channels WHERE edition_id = ? AND channel = ?').get(ch.e, ch.ch).issued;
  const n0 = issued();
  const egg = creatures.mintEgg({ scope: 'real', userId: p.id, editionId: ch.e, channel: ch.ch, mintKey: `t270:${p.id}` });
  assert.ok(egg && egg.qa && !egg.synthetic); assert.strictEqual(issued(), n0);
  const real = creatures.mintEgg({ scope: 'real', userId: o.id, editionId: ch.e, channel: ch.ch, mintKey: `t270:${o.id}` });
  assert.ok(!real.qa); assert.strictEqual(issued(), n0 + 1);
});
