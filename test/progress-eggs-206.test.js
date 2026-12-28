/**
 * #206 — Six œufs communs garantis aux paliers de profondeur 50, 100, 200, 400, 750 et 1 000 m (demande du propriétaire du 27/12/2026).
 *
 * Partie 1 (modules, base temporaire) : décision unique (6 espèces publiées, ouverture, OFF du panel respecté) ; 49 → 50 m ; chaque palier ;
 * saut de plusieurs paliers ; anciens comptes ; nouvelle saison ; deux appareils ; record permanent ; profondeur déclarée ignorée ; retenue
 * anti-bot ; invité ; aucun quota fossile ; objectif de l'écran de minage ; filtre par provenance ; incubation, éclosion, expédition ;
 * recette de l'incubateur accessible.
 * Partie 2 (HTTP réel) : invité, attribution par POST /api/me/save, aucune répétition, accusé de lecture groupé.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-progress-206-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const iconStudio   = require('../server/iconStudio');
const creatures    = require('../server/creatures');
const referral     = require('../server/referral');
const referralEgg  = require('../server/referralEgg');
const explore      = require('../server/creatureExplore');
const facing       = require('../server/creatureFacing');
const { PROGRESS_SPECIES_206: SPECIES, PROGRESS_EDITIONS_206: EDITIONS } = require('../server/progressEggs206');

const H = 3_600_000;
const DEPTHS = [50, 100, 200, 400, 750, 1000];
const DECISION = creatures.OWNER_DECISIONS.find(d => d.kind === 'progress206');
const rid = () => crypto.randomBytes(8).toString('hex');
const conn = () => db.getDb();
let seq = 0;
const newUser = (name = `pg206_${++seq}`) => Number(conn().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
const season = () => conn().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get().id;
const depth = (uid, d, sid = season()) => conn().prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = excluded.max_depth`).run(sid, uid, d);
const got = r => r.map(x => x.depth);
const eggs = uid => conn().prepare("SELECT edition_id FROM creature_eggs WHERE owner_id = ? AND channel = 'progress' ORDER BY rowid").all(uid).map(r => r.edition_id);

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init(); explore.init();
  referral.init(); referralEgg.init();
  if (!conn().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get())
    conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  newUser('lody');
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #206' });
});

test('six espèces nouvelles : communes, types et régimes demandés, noms internationaux, durées croissantes, visuels versionnés', () => {
  assert.deepStrictEqual(EDITIONS.map(e => e.minDepth), DEPTHS);
  const byId = new Map(SPECIES.map(s => [s.id, s]));
  assert.deepStrictEqual(EDITIONS.map(e => byId.get(e.speciesId).typeId), ['roche', 'nature', 'feu', 'eau', 'terre', 'cristal']);
  assert.deepStrictEqual(EDITIONS.map(e => byId.get(e.speciesId).diet), ['omnivore', 'herbivore', 'carnivore', 'carnivore', 'herbivore', 'omnivore']);
  assert.deepStrictEqual(EDITIONS.map(e => byId.get(e.speciesId).incubation.durationHours), [2, 4, 6, 8, 12, 24]);
  for (const s of SPECIES) {
    assert.strictEqual(s.rarity, 'commun', s.id);
    const names = new Set(Object.values(s.names));
    assert.strictEqual(names.size, 1, `${s.id} : même nom dans toutes les langues`);
    assert.match([...names][0], /^[A-Z][a-z]{3,7}$/, 'court, sans accent');
    const files = fs.readdirSync(path.join(ROOT, 'art/creatures', s.id));
    const cre = files.find(f => /^creature-[0-9a-f]{16}\.webp$/.test(f));
    assert.ok(cre && files.some(f => /^oeuf-[0-9a-f]{16}\.webp$/.test(f)) && files.includes('provenance.json'), s.id);
    assert.ok(Object.hasOwn(facing.FACING, cre.slice(9, 25)), `${s.id} : orientation connue`);
  }
});

test('avant la décision : rien n\'est attribué, aucun palier consommé', () => {
  const u = newUser(); depth(u, 300);
  assert.deepStrictEqual(creatures.processProgress(u), []);
  assert.strictEqual(creatures.progressGoal(u), null);
  assert.strictEqual(creatures.progressView(u), null);
});

test('décision unique : 6 éditions ouvertes, fossiles inchangés ; OFF du panel jamais rejoué et sans perte', () => {
  assert.match(DECISION.note, /#206/);
  const fossil = () => creatures.editions().filter(e => e.channels.mining.quota > 0).map(e => [e.id, e.status, e.channels.mining.issued, e.channels.mining.quota]);
  const before = fossil();
  const [r] = creatures.applyOwnerDecisions([DECISION]);
  assert.strictEqual(r.done.enabled, true);
  assert.deepStrictEqual(Object.values(r.done.steps).map(x => x.split(' : ')[1]), Array(6).fill('active'), JSON.stringify(r.done));
  assert.deepStrictEqual(fossil(), before);
  for (const s of SPECIES) assert.strictEqual(creatures.species().find(x => x.id === s.id).catalogStatus, 'published', s.id);
  creatures.updateSettings({ progress: { enabled: false } }, { actor: 'admin' });
  assert.deepStrictEqual(creatures.applyOwnerDecisions([DECISION]), []);
  const u = newUser(); depth(u, 60);
  assert.deepStrictEqual(creatures.processProgress(u), [], 'OFF');
  creatures.updateSettings({ progress: { enabled: true } }, { actor: 'admin' });
  assert.deepStrictEqual(got(creatures.processProgress(u)), [50], 'rattrapé au retour sur ON');
});

test('49 → 50 m, puis chaque palier, une seule fois ; objectif suivant ; plus rien après 1 000 m', () => {
  const u = newUser();
  depth(u, 49);
  assert.deepStrictEqual(creatures.processProgress(u), []);
  let g = creatures.progressGoal(u);
  assert.deepStrictEqual([g.depth, g.first, g.guest, /^\//.test(g.eggImage)], [50, true, false, true]);
  DEPTHS.forEach((d, i) => {
    if (i) { depth(u, d - 1); assert.deepStrictEqual(creatures.processProgress(u), [], `${d - 1} m`); }
    depth(u, d);
    assert.deepStrictEqual(got(creatures.processProgress(u)), [d]);
    assert.deepStrictEqual(creatures.processProgress(u), [], 'F5 / second appareil');
    g = creatures.progressGoal(u);
    assert.deepStrictEqual(g && [g.depth, g.first], DEPTHS[i + 1] ? [DEPTHS[i + 1], false] : null);
  });
  assert.deepStrictEqual(eggs(u), EDITIONS.map(e => e.id));
  const v = creatures.progressView(u);
  assert.deepStrictEqual([v.owned, v.steps.length], [6, 6]);
  assert.ok(!SPECIES.some(s => JSON.stringify(v).includes(s.names.fr)), 'nom du Digling jamais révélé');
});

test('saut de plusieurs paliers et anciens comptes : tout est remis ; compte sous 50 m : rien', () => {
  const a = newUser(); depth(a, 826);
  assert.deepStrictEqual(got(creatures.processProgress(a, { trigger: 'session' })), [50, 100, 200, 400, 750]);
  const b = newUser(); depth(b, 43);
  assert.deepStrictEqual(creatures.processProgress(b, { trigger: 'session' }), []);
  assert.strictEqual(creatures.progressGoal(b).depth, 50);
});

test('nouvelle saison : ancien record retenu, œufs jamais redonnés, record permanent même sans l\'ancienne ligne', () => {
  const u = newUser();
  const old = Number(conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('ancienne', '2026-11-01', '2026-11-08', 'closed')").run().lastInsertRowid);
  depth(u, 210, old); depth(u, 5);
  assert.deepStrictEqual(got(creatures.processProgress(u)), [50, 100, 200]);
  assert.strictEqual(creatures.depthRecord(u), 210);
  conn().prepare('DELETE FROM season_rankings WHERE user_id = ? AND season_id = ?').run(u, old);
  assert.strictEqual(creatures.depthRecord(u), 210);
  assert.throws(() => conn().prepare('UPDATE creature_depth_records SET depth = 1 WHERE user_id = ?').run(u), /./, 'record jamais abaissé');
  depth(u, 120);
  assert.deepStrictEqual(creatures.processProgress(u), []);
});

test('profondeur déclarée par le client, invité, compte inconnu et vérification anti-bot : aucun œuf', () => {
  const u = newUser(); depth(u, 10);
  conn().prepare('UPDATE season_rankings SET reported_max_depth = 900 WHERE user_id = ?').run(u);
  assert.deepStrictEqual(creatures.processProgress(u), []);
  assert.deepStrictEqual(creatures.processProgress(null), []);
  assert.deepStrictEqual(creatures.processProgress(987654), []);
  assert.deepStrictEqual([creatures.progressGoal(null).depth, creatures.progressGoal(null).guest], [50, true]);
});

test('vue du joueur : famille Progression, type, rareté, source par palier ; aucune édition limitée affichée comme fossile', () => {
  const u = newUser(); depth(u, 100); creatures.processProgress(u);
  const v = creatures.playerView(u);
  const mine = v.eggs.filter(e => e.channel === 'progress');
  assert.deepStrictEqual(mine.map(e => [e.edition.origin, e.edition.depth, e.edition.rarity, e.edition.type.id, e.species]).sort((a, b) => a[1] - b[1]),
    [['progress', 50, 'commun', 'roche', null], ['progress', 100, 'commun', 'nature', null]].map(x => [...x.slice(0, 4), mine[0].species]));
  assert.ok(!SPECIES.some(s => JSON.stringify(mine).includes(s.names.fr)), 'Digling secret');
  const fam = v.bestiary.species.filter(x => x.origin === 'progress');
  assert.deepStrictEqual(fam.map(x => x.sources.find(s => s.kind === 'progress').depth).sort((a, b) => a - b), DEPTHS);
  assert.deepStrictEqual([creatures.originOf(creatures.editions().find(e => e.id === 'fondatrice')), creatures.originOf(creatures.editions().find(e => e.id === 'noel_2026'))], ['fossil', 'event']);
  // Accusé de lecture groupé
  creatures.markSeen(u, { eggUuids: mine.map(e => e.uuid) });
  assert.ok(creatures.playerView(u).eggs.filter(e => e.channel === 'progress').every(e => e.seen));
});

test('à 50 m, incubateur accessible sans matériau profond ; incubation de 2 h, éclosion et expédition possibles', () => {
  const D = village.OWNER_DECISIONS.find(d => d.id === 'issue206-incubator-recipe-2026-12-27');
  assert.strictEqual(village.applyOwnerDecisions([D]).length, 1);
  assert.strictEqual(village.applyOwnerDecisions([D]).length, 0, 'jamais rejouée');
  const recipe = village.catalog().find(c => c.id === 'incubateur').recipe;
  assert.ok(!recipe.materials?.quartz && !recipe.materials?.obsidienne && !recipe.fragments, JSON.stringify(recipe));
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer']) monuments.adjustStock('real', u, it, 500, { kind: 'mined' });
  depth(u, 50);
  const [egg] = creatures.processProgress(u);
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() });
  creatures.care(u, { eggUuid: egg.uuid, requestId: rid() });
  creatures.fuel(u, { eggUuid: egg.uuid, qty: 3, requestId: rid() });
  const view = () => creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid).incubation;
  assert.strictEqual(view().durationMs, 2 * H);
  assert.throws(() => creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() }), e => e.code === 'not_ready');
  const ms = 2 * H + 60_000;   // temps avancé sur la base de test seulement
  conn().prepare('UPDATE creature_incubations SET started_ms = started_ms - ?, last_tick_ms = last_tick_ms - ?, last_care_ms = last_care_ms - ? WHERE egg_uuid = ?').run(ms, ms, ms, egg.uuid);
  assert.ok(view().ready);
  const c = creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() }).result.creature;
  assert.strictEqual(c.speciesId, 'pebbo');
  assert.strictEqual(creatures.playerView(u).creatures.find(x => x.uuid === c.uuid).edition.origin, 'progress');
  assert.strictEqual(creatures.progressGoal(u).first, false);
  // Expédition publique avec ce Digling (barème normal, sur la base de test)
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test #206' });
  const st = explore.creatureState({ uuid: c.uuid }, u);
  assert.strictEqual(st.mode, 'normal');
  assert.ok(explore.depart(u, { creatureUuid: c.uuid, zoneId: st.zones[0].id, requestId: rid() }).result.endsAt);
  // Le palier reste acquis après l'éclosion
  assert.deepStrictEqual(creatures.processProgress(u), []);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────
test('HTTP : invité, sauvegarde qui franchit des paliers, aucune répétition, objectif suivant, droits du réglage', { timeout: 120_000 }, async () => {
  const PORT = process.env.DIG_TEST_PORT_PROGRESS_206 || '3398', BASE = `http://127.0.0.1:${PORT}`, ADMIN = crypto.randomBytes(20).toString('hex');
  const hdir = makeTmpDir('dig-progress-206-http-'), file = path.join(hdir, 'http.sqlite');
  const client = () => { let cookie = ''; return async (method, url, body, headers = {}) => {
    const r = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => null) };
  }; };
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_ENV: '', PORT, RATE_LIMIT: 'off', DIG_HOLIDAY_GIFT: '0',
    SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: file, ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), DIG_AI_FAKE: '1' } });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  let hdb = null;
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); } }
    assert.ok(up, log);
    const p = client(), guest = client();
    assert.deepStrictEqual((({ depth: d, guest: g, first }) => [d, g, first])((await guest('GET', '/api/egg-goal')).body.goal), [50, true, true]);
    assert.strictEqual((await p('POST', '/api/register', { username: 'palier206', email: 'p206@example.invalid', password: 'secret123' })).status, 200);
    hdb = new (require('better-sqlite3'))(file);
    const uid = hdb.prepare("SELECT id FROM users WHERE username = 'palier206'").get().id;
    const save = async () => { const cur = (await p('GET', '/api/me/save')).body?.save;
      return p('POST', '/api/me/save', { data: { coins: 5, depth: 900, lastSaveTime: Date.now() }, ...(Number.isSafeInteger(cur?.revision) ? { baseRevision: cur.revision } : {}) }); };
    let r = await save();
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.ok(!r.body.progressEggs, 'profondeur 900 seulement déclarée : rien');
    hdb.prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES ((SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1), ?, 210)
      ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = 210`).run(uid);
    r = await save();
    assert.deepStrictEqual((r.body.progressEggs || []).map(e => e.depth), [50, 100, 150, 200], JSON.stringify(r.body));
    const uuids = r.body.progressEggs.map(e => e.uuid);
    assert.ok(!(await save()).body.progressEggs, 'jamais répété');
    assert.strictEqual((await p('GET', '/api/egg-goal')).body.goal.depth, 300);
    assert.strictEqual((await p('POST', '/api/creatures/seen', { eggUuids: uuids })).status, 200);
    assert.ok((await p('GET', '/api/creatures')).body.eggs.filter(e => e.channel === 'progress').every(e => e.seen));
    assert.ok([401, 403].includes((await p('PUT', '/api/admin/creatures/settings', { progress: { enabled: false } })).status));
    r = await client()('PUT', '/api/admin/creatures/settings', { progress: { enabled: false } }, { Authorization: `Bearer ${ADMIN}` });
    assert.deepStrictEqual([r.status, r.body.settings.progress.enabled, r.body.progressStats[0].eggs], [200, false, 1]);
    assert.strictEqual((await p('GET', '/api/egg-goal')).body.goal, null);
  } finally { hdb?.close(); server.kill(); }
});
