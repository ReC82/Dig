/**
 * #158 — Exploration des créatures (préparation de la recette du propriétaire, GO du 21/12/2026).
 *
 * Partie 1 (modules, base temporaire) : schéma idempotent ; recette FERMÉE par défaut et ouverture verrouillée (GO + note) ;
 * créature publique jamais envoyée (exploration publique non branchée) ; créature de recette réellement éclose (#157) :
 * départ (stamina débitée, butin tiré et figé, une seule exploration à la fois), phases, « pas encore rentrée », récupération
 * atomique et idempotente (même clé = même réponse, autre clé = rien), butin de recette ISOLÉ (inventaire réel intact),
 * stamina : récupération à la maison, aucune pénalité d'absence ; remise à zéro ciblée (exploration + recette #157) sans
 * suppression ; réglages bornés (matériaux seulement, quantités modestes) ; fiche joueur.
 * Partie 2 (HTTP réel) : droits admin, départs simultanés (deux appareils), récupérations simultanées → un seul butin.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-explore-158-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const iconStudio   = require('../server/iconStudio');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');

const H = 3_600_000, MIN = 60_000;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realStock = (uid, it) => db.getDb().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const RICH = { pierre: 1000, gres: 1000, charbon: 1000, granite: 1000, minerai_fer: 1000, quartz: 50, obsidienne: 50 };
let owner = null, creature = null;
const realNow = Date.now;
let offset = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };

function newUser(name) {
  return Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
}
function withSave(u) {
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
/** Vraie chaîne #157 : œuf expérimental → incubateur du village → éclosion (progression avancée dans la base). */
function hatchTestCreature(u) {
  if (!creatures.ownerTestView().hasIncubator) {
    village.buyLand(u, { requestId: rid() });
    village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
    village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
    village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  }
  const { egg } = creatures.grantOwnerTestEgg({ username: 'lody', confirm: creatures.ownerTestView().nextConfirm, attempt: creatures.ownerTestView().attempts });
  creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() });
  const heat = creatures.playerView(u).incubators.find(b => b.type === 'incubateur').heat;   // #216 : la chaleur restante du bâtiment sert à l'œuf suivant
  const qty = Math.min(3, heat.need, Math.floor(heat.max - heat.fuel));
  if (qty > 0) creatures.fuel(u, { eggUuid: egg.uuid, qty, requestId: rid() });
  db.getDb().prepare("UPDATE creature_incubations SET progress_ms = 2 * 3600000 WHERE egg_uuid = ? AND status = 'active'").run(egg.uuid);
  const h = creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() });
  return h.result.creature;
}
const card = (u, uuid) => creatures.playerView(u).creatures.find(c => c.uuid === uuid);
const openTest = (extra = {}) => explore.updateSettings({ test: { enabled: true, ...extra }, go: 'GO', note: 'éclosion confirmée (test #158)' });

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init(); explore.init();
  explore.init();   // idempotent
  owner = newUser('lody');
  assert.strictEqual(owner, 1);
  withSave(owner);
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #158' });
  creatures.applyIncubator157();
  creature = hatchTestCreature(owner);
  assert.ok(creature && creature.test, 'créature de recette éclose');
});
test.after(() => { Date.now = realNow; });

test('recette fermée par défaut ; ouverture = GO + note ; créature publique jamais envoyée', () => {
  const s = explore.settings();
  assert.deepStrictEqual([s.test.enabled, s.test.durationMinutes, s.test.staminaCost, s.test.staminaRegenPerHour], [false, 30, 30, 60]);
  assert.deepStrictEqual(s.zones.map(z => z.id), ['lisiere'], 'Vieille carrière retirée (décision du 25/12 : aucune ressource minière)');
  assert.deepStrictEqual(s.zones[0].rewards, [{ item: 'bois', min: 3, max: 6 }], 'Lisière : bois seul');
  assert.strictEqual(card(owner, creature.uuid).exploration, null, 'fermée : aucune exploration proposée sur la fiche');
  err(() => explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() }), 'explore_closed');
  err(() => explore.updateSettings({ test: { enabled: true } }), 'go_required');
  err(() => explore.updateSettings({ test: { enabled: true }, go: 'GO' }), 'note_required');
  // Créature PUBLIQUE (non recette) : l'exploration publique n'existe pas encore
  const u = withSave(newUser('pub158'));
  const e = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'parrains', channel: 'referral', mintKey: `t158:${u}` });
  const cu = crypto.randomUUID();
  db.getDb().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
    VALUES (?, 'real', 0, ?, 'parrains', 'taupyre', 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100)`).run(cu, e.uuid, u, u);
  openTest();
  err(() => explore.depart(u, { creatureUuid: cu, zoneId: 'lisiere', requestId: rid() }), 'explore_soon');
  assert.strictEqual(card(u, cu).exploration, null);
  // Créature d'un autre joueur : introuvable
  err(() => explore.depart(u, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() }), 'not_found');
});

test('départ → phases → retour → butin de recette isolé, idempotent, sans double récompense', () => {
  const stockBefore = Object.fromEntries(['bois', 'pierre', 'charbon'].map(i => [i, realStock(owner, i)]));
  let x = card(owner, creature.uuid).exploration;
  assert.deepStrictEqual([x.mode, x.stamina, x.staminaMax, x.current, x.zones.length], ['test', 100, 100, null, 1]);
  assert.ok(x.zones[0].image.startsWith('/assets/creatures/zones/v1/'), 'illustration de la zone');
  err(() => explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'nulle_part', requestId: rid() }), 'bad_zone');
  const k = rid();
  const d = explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: k }, { rand: n => n - 1 });   // tirage max
  assert.strictEqual(d.duplicate, false);
  assert.strictEqual(explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: k }).duplicate, true, 'F5 / double clic : même départ');
  err(() => explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() }), 'already_away');   // un seul à la fois (autre appareil)
  x = card(owner, creature.uuid).exploration;
  assert.deepStrictEqual([x.stamina, x.current.phase, x.current.zoneId, x.current.loot], [70, 'depart', 'lisiere', undefined], 'butin secret avant le retour');
  travel(6 * MIN);
  assert.strictEqual(card(owner, creature.uuid).exploration.current.phase, 'depart', '#186 : 20 % du temps, encore en chemin');
  travel(9 * MIN);
  assert.strictEqual(card(owner, creature.uuid).exploration.current.phase, 'explore');
  err(() => explore.claim(owner, { creatureUuid: creature.uuid, requestId: rid() }), 'not_back');
  travel(13 * MIN);
  assert.strictEqual(card(owner, creature.uuid).exploration.current.phase, 'return');
  assert.strictEqual(card(owner, creature.uuid).exploration.stamina, 70, 'aucune récupération pendant l\'exploration');
  travel(2 * MIN + 1000);
  assert.strictEqual(card(owner, creature.uuid).exploration.current.phase, 'back');
  // Deux appareils / F5 : même clé → même réponse ; autre clé → rien de plus
  const ck = rid();
  const c1 = explore.claim(owner, { creatureUuid: creature.uuid, requestId: ck });
  assert.deepStrictEqual([c1.duplicate, c1.result.test, c1.result.credited, c1.result.loot], [false, true, false, { bois: 6 }]);
  assert.deepStrictEqual(explore.claim(owner, { creatureUuid: creature.uuid, requestId: ck }).result, c1.result);
  err(() => explore.claim(owner, { creatureUuid: creature.uuid, requestId: rid() }), 'nothing_to_claim');
  // Butin de RECETTE : registre isolé, inventaire réel intact
  assert.deepStrictEqual(explore.lootTotals(owner, { test: true }), { bois: 6 });
  assert.deepStrictEqual(Object.fromEntries(['bois', 'pierre', 'charbon'].map(i => [i, realStock(owner, i)])), stockBefore);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM inventory_ledger WHERE kind = 'exploration'").get().n, 0);
  x = card(owner, creature.uuid).exploration;
  assert.deepStrictEqual([x.current, x.last.loot, x.testLoot], [null, { bois: 6 }, { bois: 6 }]);
  // Journal en ajout seul
  assert.deepStrictEqual(db.getDb().prepare("SELECT kind FROM creature_ops WHERE kind LIKE 'explore%' ORDER BY id").all().map(r => r.kind), ['explore', 'explore_claim']);
  assert.throws(() => db.getDb().prepare('DELETE FROM creature_explore_loot').run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare('UPDATE creature_explorations SET ends_ms = 0').run(), /figée/);
});

test('stamina : récupération à la maison, fatigue, aucune pénalité d\'absence', () => {
  // Pur : rien ne baisse avec le temps, plafond respecté, fraction conservée
  assert.deepStrictEqual(explore.staminaAt({ stamina: 40, staminaMax: 100, staminaMs: 0 }, 60, 30 * MIN).value, 70);
  assert.strictEqual(explore.staminaAt({ stamina: 40, staminaMax: 100, staminaMs: 0 }, 60, 1000 * H).value, 100);
  assert.strictEqual(explore.staminaAt({ stamina: 40, staminaMax: 100, staminaMs: 10 * H }, 60, 5 * H).value, 40, 'pas de récupération avant le retour');
  const a = explore.staminaAt({ stamina: 0, staminaMax: 100, staminaMs: 0 }, 10, 9 * MIN);   // 1 point / 6 min
  assert.deepStrictEqual([a.value, a.anchorMs], [1, 6 * MIN]);
  // Créature : 70 après la première exploration ; la récupération ne court qu'à la maison → 2e départ (40), retour, 3e départ
  // immédiat (≈ 11), puis fatiguée avec un délai annoncé
  openTest({ staminaCost: 30 });
  explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() });
  assert.strictEqual(card(owner, creature.uuid).exploration.stamina, 40);
  travel(31 * MIN);
  explore.claim(owner, { creatureUuid: creature.uuid, requestId: rid() });
  assert.strictEqual(card(owner, creature.uuid).exploration.stamina, 41, '1 min à la maison = +1');
  explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() });
  travel(30 * MIN + 1000);
  explore.claim(owner, { creatureUuid: creature.uuid, requestId: rid() });
  const y = card(owner, creature.uuid).exploration;
  assert.ok(y.stamina === 11 && y.staminaReadyInMs > 18 * MIN && y.staminaReadyInMs <= 19 * MIN, JSON.stringify([y.stamina, y.staminaReadyInMs]));
  err(() => explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() }), 'tired');
  // Longue absence (hors ligne) : stamina pleine, rien perdu, rien qui expire
  travel(48 * H);
  assert.strictEqual(card(owner, creature.uuid).exploration.stamina, 100);
  const tot = explore.lootTotals(owner, { test: true });
  assert.ok(tot.bois >= 6 + 2 * 3 && Object.keys(tot).join() === 'bois', JSON.stringify(tot));
});

test('remises à zéro ciblées : exploration (RESET) puis recette #157 — rien n\'est supprimé', () => {
  explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() });
  err(() => explore.resetTest({ confirm: 'oui' }), 'confirm_required');
  const before = db.getDb().prepare('SELECT COUNT(*) n FROM creature_explorations').get().n;
  const r = explore.resetTest({ confirm: 'RESET' });
  assert.deepStrictEqual([r.cancelled, r.creatures], [1, 1]);
  const x = card(owner, creature.uuid).exploration;
  assert.deepStrictEqual([x.current, x.stamina], [null, 100]);
  assert.strictEqual(db.getDb().prepare('SELECT COUNT(*) n FROM creature_explorations').get().n, before, 'annulée, pas supprimée');
  const lootBefore = explore.lootTotals(owner, { test: true });
  travel(2 * H);
  err(() => explore.claim(owner, { creatureUuid: creature.uuid, requestId: rid() }), 'nothing_to_claim');
  assert.deepStrictEqual(explore.lootTotals(owner, { test: true }), lootBefore, 'aucun butin pour une exploration annulée');
  // Recette #157 remise à zéro pendant une exploration : exploration annulée, créature retirée, puis nouvelle créature
  explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() });
  const rr = creatures.resetOwnerTest({ confirm: 'RESET' });
  assert.deepStrictEqual([rr.creatures.length, rr.explorations], [1, 1]);
  err(() => explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() }), 'not_found');
  creature = hatchTestCreature(owner);
  assert.strictEqual(card(owner, creature.uuid).exploration.stamina, 100, 'nouvelle créature de recette prête à partir');
});

test('réglages bornés : matériaux seulement, quantités modestes, panel OFF respecté', () => {
  err(() => explore.updateSettings({ zones: [{ id: 'mine_or', names: { fr: 'Or' }, rewards: [{ item: 'coins', min: 1, max: 5 }] }] }), 'bad_material');
  err(() => explore.updateSettings({ zones: [{ id: 'oeufs', names: { fr: 'Œufs' }, rewards: [{ item: 'oeuf', min: 1, max: 1 }] }] }), 'bad_material');
  err(() => explore.updateSettings({ zones: [{ id: 'lisiere', rewards: [{ item: 'bois', min: 1, max: 500 }] }] }), 'bad_rewards');
  err(() => explore.updateSettings({ zones: [{ id: 'lisiere', rewards: [{ item: 'bois', min: 5, max: 2 }] }] }), 'bad_rewards');
  err(() => explore.updateSettings({ test: { durationMinutes: 0 } }), 'bad_setting');
  // #158 (décision ferme du 25/12/2026) : aucune ressource obtenable au minage, même mêlée à du bois, même zone cachée
  for (const item of ['pierre', 'charbon', 'minerai_fer', 'gres']) {
    err(() => explore.updateSettings({ zones: [{ id: 'lisiere', rewards: [{ item: 'bois', min: 1, max: 2 }, { item, min: 0, max: 1 }] }] }), 'mining_item');
    err(() => explore.updateSettings({ zones: [{ id: 'carriere', status: 'hidden', names: { fr: 'Carrière' }, rewards: [{ item, min: 1, max: 3 }] }] }), 'mining_item');
  }
  err(() => explore.updateSettings({ zones: [{ id: 'lisiere', rewards: [{ item: 'glace_antique', min: 1, max: 1 }] }] }), 'exclusive_item');
  assert.deepStrictEqual(explore.settings().zones.map(z => [z.id, z.rewards.map(r => r.item)]), [['lisiere', ['bois']]], 'refus : rien d\'enregistré');
  // Zone modifiée : seules les explorations FUTURES changent ; texte et image conservés
  const r = explore.updateSettings({ zones: [{ id: 'lisiere', rewards: [{ item: 'bois', min: 1, max: 2 }] }] });
  assert.strictEqual(r.changed, true);
  const z = explore.settings().zones.find(x => x.id === 'lisiere');
  assert.deepStrictEqual([z.names.fr, z.rewards, !!z.image], ['Lisière des bois', [{ item: 'bois', min: 1, max: 2 }], true]);
  // OFF du panel : plus de départ ; une réouverture redemande GO + note
  explore.updateSettings({ test: { enabled: false } });
  err(() => explore.depart(owner, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() }), 'explore_closed');
  err(() => explore.updateSettings({ test: { enabled: true } }), 'go_required');
  const a = creatures.adminView();
  assert.ok(a.exploration && a.exploration.settings && a.exploration.recent.length >= 3 && a.exploration.items.some(i => i.id === 'bois'));
  assert.ok(db.getDb().prepare("SELECT COUNT(*) n FROM creature_audit WHERE action = 'explore_settings'").get().n >= 3);
});

test('client : textes FR/EN/NL/ES complets de l\'exploration', () => {
  const C = require('../public/js/creatures.js');
  const keys = Object.keys(C._txt.fr).filter(k => k.startsWith('x_'));
  assert.ok(keys.length >= 15);
  for (const l of ['en', 'nl', 'es']) for (const k of keys) assert.ok(C._txt[l][k], `${l}.${k}`);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_EXPLORE_158 || '3293';
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(20).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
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

test('HTTP : droits admin, départs et récupérations simultanés (deux appareils) → un seul butin', { timeout: 120_000 }, async () => {
  Date.now = realNow;
  const hdir = makeTmpDir('dig-explore-158-http-');
  const dbFile = path.join(hdir, 'http.sqlite');
  const env = { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbFile,
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), DIG_AI_FAKE: '1' };
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  const Database = require('better-sqlite3');
  let raw = null;
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } }
    assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const pc = client(), phone = client(), other = client();
    assert.strictEqual((await pc('POST', '/api/register', { username: 'lody', email: 'lody@example.invalid', password: 'secret123' })).status, 200);
    assert.strictEqual((await phone('POST', '/api/login', { username: 'lody', password: 'secret123' })).status, 200);
    assert.strictEqual((await other('POST', '/api/register', { username: 'autre', email: 'autre@example.invalid', password: 'secret123' })).status, 200);
    for (const c of [other]) {
      assert.ok([401, 403].includes((await c('PUT', '/api/admin/creatures/explore', { test: { enabled: true }, go: 'GO', note: 'x' })).status));
      assert.ok([401, 403].includes((await c('POST', '/api/admin/creatures/explore/reset', { confirm: 'RESET' })).status));
    }
    let r = await admin('POST', '/api/admin/creatures/owner-test/grant', { username: 'lody', confirm: 'GO', attempt: 0 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    // Créature de recette éclose (insérée directement : l'éclosion elle-même est couverte par #157)
    raw = new Database(dbFile);
    const cu = crypto.randomUUID();
    raw.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 1, ?, 'recette', 'opalisse', 1, 1, 1, 'f', 'rare', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 1)`).run(cu, r.body.egg.uuid);
    raw.prepare("UPDATE creature_eggs SET status = 'hatched', creature_uuid = ? WHERE uuid = ?").run(cu, r.body.egg.uuid);
    r = await pc('POST', '/api/creatures/explore', { creatureUuid: cu, zoneId: 'lisiere', requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code], [409, 'explore_closed'], 'fermée avant le GO éclosion');
    r = await admin('PUT', '/api/admin/creatures/explore', { test: { enabled: true }, go: 'GO', note: 'éclosion confirmée (test HTTP)' });
    assert.deepStrictEqual([r.status, r.body.exploration.settings.test.enabled], [200, true]);
    r = await pc('GET', '/api/creatures');
    const x = r.body.creatures.find(c => c.uuid === cu).exploration;
    assert.deepStrictEqual([x.mode, x.zones.length, !!r.body.exploreItems.bois, r.body.exploreItems.pierre], ['test', 1, true, undefined]);
    // Deux appareils partent en même temps : une seule exploration
    const [a, b] = await Promise.all([pc('POST', '/api/creatures/explore', { creatureUuid: cu, zoneId: 'lisiere', requestId: rid() }),
      phone('POST', '/api/creatures/explore', { creatureUuid: cu, zoneId: 'lisiere', requestId: rid() })]);
    assert.deepStrictEqual([a.status, b.status].sort(), [200, 409], JSON.stringify([a.body, b.body]));
    assert.strictEqual((a.status === 409 ? a : b).body.code, 'already_away');
    r = await other('POST', '/api/creatures/explore/claim', { creatureUuid: cu, requestId: rid() });
    assert.strictEqual(r.status, 404, 'un autre joueur ne touche pas à la créature');
    r = await pc('POST', '/api/creatures/explore/claim', { creatureUuid: cu, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code], [409, 'not_back']);
    // Retour simulé (horloge de la base avancée ; le déclencheur de gel est levé le temps du test)
    raw.exec('DROP TRIGGER trg_creature_expl_frozen');
    raw.prepare("UPDATE creature_explorations SET started_ms = started_ms - 3600000, ends_ms = ends_ms - 3600000 WHERE status = 'away'").run();
    const [c1, c2] = await Promise.all([pc('POST', '/api/creatures/explore/claim', { creatureUuid: cu, requestId: rid() }),
      phone('POST', '/api/creatures/explore/claim', { creatureUuid: cu, requestId: rid() })]);
    assert.deepStrictEqual([c1.status, c2.status].sort(), [200, 409], JSON.stringify([c1.body, c2.body]));
    const ok = c1.status === 200 ? c1 : c2;
    assert.strictEqual(ok.body.result.test, true);
    assert.strictEqual(raw.prepare('SELECT COUNT(DISTINCT exploration_id) n FROM creature_explore_loot').get().n, 1, 'un seul butin');
    assert.strictEqual(raw.prepare("SELECT COUNT(*) n FROM inventory_ledger WHERE kind = 'exploration'").get().n, 0, 'inventaire réel intact');
    r = await admin('POST', '/api/admin/creatures/explore/reset', { confirm: 'RESET' });
    assert.deepStrictEqual([r.status, r.body.reset.creatures], [200, 1]);
  } finally {
    if (raw) raw.close();
    server.kill('SIGTERM');
    await new Promise(res => server.once('exit', res));
  }
});
