/**
 * #280 — un jet fossile exactement par bloc légendaire éligible, quel que soit le rythme des sauvegardes. Vraie chaîne serveur dans l'ordre de
 * POST /api/me/save (classement et anti-autoclic → badges → Rage → tirage), horloge et hasard contrôlés ; puis deux appareils par HTTP.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const ROOT = path.join(__dirname, '..');
process.env.DB_FILE = path.join(makeTmpDir('dig-fossil-280-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db = require('../server/db'), badges = require('../server/badges'), previews = require('../server/previews'), seasons = require('../server/seasons');
const rage = require('../server/rage'), creatures = require('../server/creatures');
const conn = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const T0 = Math.floor(Date.now() / 1000) * 1000;
let seasonId = null, seq = 0;

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); badges.init(); previews.init(); require('../server/monuments').init();
  require('../server/village').init(); require('../server/pvpDuels').init(); require('../server/bombs').init(); rage.init();
  require('../server/collectionCatalog').init(); require('../server/iconStudio').init(); require('../server/brotherhoods').init(); creatures.init();
  seasonId = conn().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? Number(conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid);
  for (const d of [{ id: creatures.FOUNDING_153.id, kind: 'founding153' }, { id: creatures.LEGENDARY_153.id, kind: 'legendary153' }]) assert.ok(!creatures.applyOwnerDecisions([d])[0].error);
  previews.updateSettings('rage', { mode: 'public', go: 'GO', note: 'test #280' });
});

/** Joueur à `depth` m validés, références de l'anti-triche posées. Jets perdants par défaut : un œuf gagné masquerait un second jet. */
function player(depth = 300) {
  const uid = Number(conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`cs280_${++seq}`, 'x').lastInsertRowid);
  const p = { uid, now: T0, depth, blocks: depth - 1, clicks: 5000, hand: depth - 1, handBy: {}, mined: {}, rolls: 0, rand: 0.99 };
  p.data = () => ({ depth: p.depth, blockSeed: 9 + uid, blockSeq: p.depth, block: { name: 'block.diamant', hp: 500, maxHp: 900, reward: 1, depth: p.depth, seq: p.depth }, stats: { rageHits: 0, minedByType: { ...p.mined } },
    seasonStats: { seasonId, maxDepth: p.depth, manualBlocks: p.blocks, handFinalBlocks: p.hand, handFinalByType: { ...p.handBy }, autoBlocks: 0, manualClicks: p.clicks, suspiciousScore: 0, regularityScore: 0 } });
  p.write = () => db.upsertUserSave(uid, JSON.stringify(p.data()));
  p.sync = (secs, d = p.data()) => {
    p.now += secs * 1000;
    seasons.syncPlayerRanking(uid, d.seasonStats, { save: d, nowMs: p.now }); badges.processSave(uid, d, { nowMs: p.now }); rage.onSave(uid, d, { nowMs: p.now });
    let calls = 0; const f = creatures.processSave(uid, { seasonStats: d.seasonStats, nowMs: p.now, rand: () => { calls++; return p.rand; } });
    p.rolls += f ? calls / 2 : calls;                                       // jet gagné : un second appel choisit le type
    return f;
  };
  p.dig = (id, { manual = true, hand = manual, natural = hand, clicks = 6 } = {}) => { p.mined[id] = (p.mined[id] ?? 0) + 1; p.depth++; if (manual) { p.blocks++; p.clicks += clicks; } if (hand) p.hand++; if (natural) p.handBy[id] = (p.handBy[id] ?? 0) + 1; return p; };
  p.sync(0);
  conn().prepare('UPDATE player_depth_tracking SET accepted_depth = ? WHERE user_id = ?').run(depth, uid); conn().prepare('UPDATE season_rankings SET max_depth = ? WHERE user_id = ?').run(depth, uid);
  p.sync(10); p.sync(10); assert.strictEqual(p.rolls, 0, 'aucun rétro-tirage');
  return p;
}
const cursor = u => conn().prepare('SELECT * FROM creature_cursors WHERE user_id = ?').get(u);

test('le même légendaire donne un jet et un seul, que la sauvegarde arrive 0,2 à 10 s après la précédente', () => {
  for (const gap of [0, 0.2, 1, 2.9, 3, 3.1, 10]) {
    const p = player(); p.dig('pierre').sync(5);
    p.dig('emeraude').sync(gap); assert.strictEqual(p.rolls, gap >= 3 ? 1 : 0, `${gap} s : jugé ou en attente`);
    p.sync(4); assert.strictEqual(p.rolls, 1, `${gap} s : jet perdu`);
    p.sync(1); p.sync(5); p.dig('pierre').sync(5); assert.strictEqual(p.rolls, 1, `${gap} s : jet répété`);
  }
});

test('rafale : légendaires et blocs ordinaires répartis sur des sauvegardes rapprochées → un jet par légendaire', () => {
  const p = player();
  for (const id of ['emeraude', 'pierre', 'diamant', 'gres', 'emeraude']) p.dig(id).sync(0.5);
  assert.strictEqual(p.rolls, 0); p.dig('pierre').sync(4); assert.strictEqual(p.rolls, 3);
  for (let i = 0; i < 40; i++) p.dig(i % 4 ? 'pierre' : 'emeraude').sync(1);   // une décision toutes les 3 sauvegardes
  p.sync(5); assert.strictEqual(p.rolls, 13); p.sync(5); assert.strictEqual(p.rolls, 13);
});

test('jet gagné en différé : un œuf, bloc nommé, profondeur exacte ; renvois sans second œuf', () => {
  const p = player(); p.dig('pierre').sync(5); p.rand = 0;
  assert.strictEqual(p.dig('emeraude').sync(1), null); const f = p.sync(4);
  assert.deepStrictEqual([f.count, f.from.kind, f.from.blockState, f.from.block.id, f.from.depth, f.from.depthExact], [1, 'fossil', 'proven', 'emeraude', 301, true]);
  const prov = JSON.parse(conn().prepare('SELECT provenance FROM creature_eggs WHERE uuid = ?').get(f.uuid).provenance); assert.strictEqual(prov.eligibleBlocks, 1);
  const again = p.data(); for (const s of [0, 1, 4]) assert.strictEqual(p.sync(s, again), null);
  assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ?').get(p.uid).n, 1);
});

test('attente gardée en base : curseur intact tant que le bloc n\'est pas jugé, renvois compris', () => {
  const p = player(); p.dig('pierre').sync(5); const before = cursor(p.uid);
  p.dig('emeraude'); const d = p.data(); p.sync(0.5, d); p.sync(0.5, d); p.sync(0.5, d);
  assert.deepStrictEqual(cursor(p.uid), before); p.sync(3, d); assert.strictEqual(p.rolls, 1); p.sync(3, d); assert.strictEqual(p.rolls, 1);
});

test('exclusions inchangées en sauvegardes rapprochées : Auto-Dig, bloc mixte, rune, bombe, sous 250 m', () => {
  for (const [name, o] of [['Auto-Dig', { manual: false }], ['mixte', { hand: false }], ['rune ou bombe', { natural: false }]]) {
    const p = player(); p.dig('pierre').sync(5); p.dig('emeraude', o).sync(1); p.dig('pierre').sync(1); p.sync(4); p.dig('pierre').sync(4); assert.strictEqual(p.rolls, 0, name);
  }
  const b = player(248); b.dig('pierre').sync(5);
  b.dig('diamant').sync(1); assert.strictEqual(b.depth, 250); b.dig('pierre').sync(1); b.sync(4); assert.strictEqual(b.rolls, 0, 'bloc de 249 m jamais tiré avec un bloc de 250 m');
  b.dig('diamant').sync(1); b.sync(4); assert.strictEqual(b.rolls, 1, 'bloc suivant, au-delà du palier');
});

test('bloc refusé (sans coup) ou joué pendant un défi : jamais tiré plus tard', () => {
  const r = player(); r.dig('pierre').sync(5); r.dig('emeraude', { clicks: 0 }).dig('emeraude', { clicks: 0 }).sync(1); r.sync(4);
  assert.strictEqual(r.rolls, 1, 'un seul bloc sans coup par fenêtre (#118)'); r.dig('pierre').sync(5); r.dig('pierre').sync(5); assert.strictEqual(r.rolls, 1, 'le bloc refusé reste refusé');
  const h = player(); h.dig('pierre').sync(5);
  const cols = conn().prepare('PRAGMA table_info(antibot_challenges)').all().filter(c => c.notnull && c.dflt_value == null && !c.pk).map(c => c.name), known = { user_id: h.uid, season_id: seasonId, status: 'pending', mode: 'enforce', origin: 'test', reasons: '{}', created_ms: h.now };
  const use = [...new Set([...Object.keys(known), ...cols])]; conn().prepare(`INSERT INTO antibot_challenges (${use.join(',')}) VALUES (${use.map(() => '?').join(',')})`).run(...use.map(k => known[k] ?? 0));
  h.dig('emeraude').sync(1); h.sync(4); conn().prepare("UPDATE antibot_challenges SET status = 'solved' WHERE user_id = ?").run(h.uid);
  h.dig('pierre').sync(5); h.dig('pierre').sync(5); assert.strictEqual(h.rolls, 0, 'défi');
  h.dig('emeraude').sync(5); assert.strictEqual(h.rolls, 1, 'reprise normale');
});

test('Rage naturelle et légendaire à la main dans la même attente : deux blocs, deux jets', () => {
  const p = player(); p.write(); rage.adminGrant({ username: db.getUserById(p.uid).username, fillGauge: true }); rage.activate(p.uid, { source: 'gauge', requestId: rid() }, { nowMs: p.now });
  rage.holdStart(p.uid, { seq: p.depth, depth: p.depth }, { nowMs: p.now }); p.sync(2); p.now += 1000;
  assert.strictEqual(rage.breakBlock(p.uid, { seq: p.depth, depth: p.depth, requestId: rid() }, { nowMs: p.now }).break.ranked, true);
  p.dig('diamant', { hand: false, clicks: 0 }).sync(0.5); p.dig('emeraude').sync(0.5); p.sync(4); p.dig('pierre').sync(4); assert.strictEqual(p.rolls, 2);
});

test('plus aucune édition accessible : aucun jet, rien en réserve quand une édition rouvre', () => {
  const p = player(); p.dig('pierre').sync(5); const own = creatures.settings().drop.maxPerPlayerPerEdition; p.rand = 0;
  p.dig('emeraude').sync(5); assert.strictEqual(p.rolls, 1); p.dig('emeraude').sync(1); p.sync(4); assert.strictEqual(p.rolls, 1, 'déjà détenue');
  creatures.updateSettings({ drop: { maxPerPlayerPerEdition: own + 1 } }); p.dig('pierre').sync(5); assert.strictEqual(p.rolls, 1); creatures.updateSettings({ drop: { maxPerPlayerPerEdition: own } });
});

test('HTTP : deux appareils et renvois simultanés, légendaire sauvegardé juste après un autre bloc → un seul œuf', { timeout: 90_000 }, async () => {
  const PORT = process.env.DIG_TEST_PORT_FOSSIL280 || '3380', BASE = `http://127.0.0.1:${PORT}`, ADMIN = rid() + rid(), dir = makeTmpDir('dig-fossil-280-http-'), DB_FILE = path.join(dir, 'http.sqlite'), sleep = ms => new Promise(r => setTimeout(r, ms));
  const client = () => { let cookie = ''; return async (method, url, body, headers = {}) => { const r = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body && JSON.stringify(body) }); const s = r.headers.get('set-cookie'); if (s) cookie = s.split(';')[0]; return { status: r.status, body: await r.json().catch(() => null) }; }; };
  conn().prepare('VACUUM INTO ?').run(DB_FILE);                             // éditions et matériaux légendaires déjà ouverts
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE, ADMIN_SECRET: ADMIN, SESSION_SECRET: rid() + rid() } });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false; for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } } assert.ok(up, log);
    const a = client(), b = client(), acc = { username: 'fossile_un', password: 'secret123' };
    assert.strictEqual((await a('POST', '/api/register', { ...acc, email: 'fossile_un@example.invalid' })).status, 200); assert.strictEqual((await b('POST', '/api/login', acc)).status, 200);
    const set = await client()('PUT', '/api/admin/creatures/settings', { drop: { enabled: true, chancePerMillion: 1_000_000 }, go: 'GO', note: 'test #280' }, { Authorization: `Bearer ${ADMIN}` }); assert.strictEqual(set.status, 200, JSON.stringify(set.body));
    const D = require('better-sqlite3')(DB_FILE), uid = D.prepare("SELECT id FROM users WHERE username = 'fossile_un'").get().id, sid = D.prepare("SELECT id FROM seasons WHERE status = 'active'").get().id;
    const st = { depth: 300, blocks: 299, clicks: 5000, by: {} }; let rev = null;
    const data = () => ({ coinsCents: 0, coinSub: 0, walletV: 2, depth: st.depth, lastSaveTime: Date.now(), stats: { minedByType: { ...st.by } }, seasonStats: { seasonId: sid, maxDepth: st.depth, manualBlocks: st.blocks, handFinalBlocks: st.blocks, handFinalByType: { ...st.by }, autoBlocks: 0, manualClicks: st.clicks, suspiciousScore: 0, regularityScore: 0 } });
    const save = async () => { const r = await a('POST', '/api/me/save', { data: data(), baseRevision: rev }); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); rev = r.body.revision; return r.body; };
    const dig = id => { st.by[id] = (st.by[id] ?? 0) + 1; st.depth++; st.blocks++; st.clicks += 6; }, eggs = () => D.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ? AND channel = 'mining'").get(uid).n;
    await save(); D.prepare('UPDATE player_depth_tracking SET accepted_depth = 300 WHERE user_id = ?').run(uid); D.prepare('UPDATE season_rankings SET max_depth = 300 WHERE user_id = ?').run(uid);
    await sleep(3100); dig('pierre'); await save(); dig('emeraude'); await save(); assert.strictEqual(eggs(), 0, 'en attente');
    await sleep(3100); const body = { data: data(), baseRevision: rev }, all = await Promise.all([a, b, a, b].map(c => c('POST', '/api/me/save', body)));
    assert.deepStrictEqual(all.map(r => r.status).sort(), [200, 409, 409, 409]); assert.strictEqual(eggs(), 1, 'jet exécuté une fois'); assert.strictEqual(all.find(r => r.status === 200).body.creatureFind.from.block.id, 'emeraude');
    rev = all.find(r => r.status === 200).body.revision; await sleep(3100); await save(); assert.strictEqual(eggs(), 1); D.close();
  } finally { server.kill(); await new Promise(z => { server.once('exit', z); setTimeout(z, 3000); }); }
});
