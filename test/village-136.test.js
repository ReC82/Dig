/**
 * Mon village — MVP terrain personnel, placement et construction (#136).
 *
 * Partie 1 (modules, base temporaire) : géométrie partagée, étapes none → house_required → developing, aucun terrain
 * gratuit, débits atomiques (matériaux + pièces + gemmes + fragments) et refus sans effet, idempotence, maison sur la
 * première parcelle, extensions adjacentes au coût progressif, collisions, déplacement gratuit avec contrôle de
 * révision, bac à sable sans monnaie, persistance entre saisons, panel (verrous), décision du propriétaire unique.
 * Partie 2 (HTTP réel) : 401/404, contournement des étapes par l'API, achats concurrents (un seul débit), même clé en
 * parallèle, constructions concurrentes au même endroit, interface FR/EN/NL/ES.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const fs     = require('fs');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-village-136-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const Grid         = require('../public/js/villageGrid');

const INV = 'inventory', VIL = 'village';
let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`vil_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const pub = key => previews.updateSettings(key, { mode: 'public', go: 'GO', note: 'test #136' });
const saveOf = uid => { const r = db.getUserSave(uid); return r ? { version: r.version, data: JSON.parse(r.data) } : null; };
const realStock = uid => Object.fromEntries(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(uid).map(r => [r.item, r.qty]));
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const RICH = { pierre: 1000, gres: 1000, charbon: 1000, granite: 1000, minerai_fer: 1000, terre_meuble: 100, argile: 100, quartz: 50, obsidienne: 50 };
/** Compte réel avec une sauvegarde (pièces, gemmes, fragments) et du stock réel. */
function player({ coins = 1_000_000, gems = 10, frags = 10, stock = RICH } = {}) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems, relicFragments: frags }));
  for (const [it, q] of Object.entries(stock)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
const S = () => village.settings();

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init();
});

test('géométrie partagée : parcelle centrale, adjacences, collisions, maison dans la première parcelle, recette progressive', () => {
  const cfg = { parcelSize: 4, gridParcels: 7 };
  assert.deepStrictEqual(Grid.firstParcel(7), { px: 3, py: 3 });
  const st = { parcels: [{ px: 3, py: 3, ordinal: 0 }], buildings: [] };
  assert.deepStrictEqual(Grid.adjacentParcels(st.parcels, 7).map(p => Grid.pkey(p.px, p.py)), ['3,2', '2,3', '4,3', '3,4']);
  assert.ok(Grid.checkPlacement(cfg, st, { x: 12, y: 12, w: 4, h: 4, kind: 'house' }).ok);
  assert.strictEqual(Grid.checkPlacement(cfg, st, { x: 13, y: 12, w: 4, h: 4, kind: 'house' }).reason, 'not_owned');
  assert.strictEqual(Grid.checkPlacement(cfg, st, { x: -1, y: 12, w: 1, h: 1 }).reason, 'not_owned', 'la carte continue au nord et à l\'ouest (#284)');
  assert.strictEqual(Grid.checkPlacement(cfg, st, { x: (3 + Grid.REACH + 1) * 4 - 1, y: 12, w: 2, h: 1 }).reason, 'out_of_world', 'borne de sécurité');
  assert.strictEqual(Grid.checkPlacement(cfg, st, { x: 12.5, y: 12, w: 1, h: 1 }).reason, 'bad_coords');
  const st2 = { parcels: [...st.parcels, { px: 4, py: 3, ordinal: 1 }], buildings: [{ id: 1, x: 12, y: 12, w: 2, h: 2 }] };
  assert.strictEqual(Grid.checkPlacement(cfg, st2, { x: 14, y: 12, w: 4, h: 4, kind: 'house' }).reason, 'house_first_parcel');
  const c = Grid.checkPlacement(cfg, st2, { x: 13, y: 13, w: 2, h: 2 });
  assert.deepStrictEqual([c.reason, c.blocked.length], ['collision', 1]);
  assert.ok(Grid.checkPlacement(cfg, st2, { x: 13, y: 13, w: 2, h: 2, ignoreId: 1 }).ok, 'déplacement : ignore le bâtiment lui-même');
  assert.ok(Grid.checkPlacement(cfg, st2, { x: 15, y: 12, w: 3, h: 3 }).ok, 'un bâtiment peut chevaucher deux parcelles possédées');
  assert.deepStrictEqual(Grid.scaleRecipe({ coins: 100, materials: { pierre: 10 } }, 3, 1.5), { coins: 225, gems: 0, fragments: 0, materials: { pierre: 23 } });
  const cmp = Grid.compare({ coins: 10, gems: 2, fragments: 0, materials: { pierre: 5 } }, { coins: 4, gems: 2, fragments: 0, materials: { pierre: 10 } });
  assert.deepStrictEqual([cmp.ok, cmp.lines.map(l => l.missing)], [false, [6, 0, 0]]);
});

test('initialisation idempotente : barème provisoire, catalogue (maison obligatoire, incubateur et forge « bientôt »)', () => {
  village.init();
  const s = S();
  assert.deepStrictEqual([s.parcelSize, s.gridParcels, s.maxParcels, s.parcelGrowth, s.longPressMs], [4, 7, 9, 1.5, 1000]);
  assert.strictEqual(s.landRecipe.gems + s.landRecipe.fragments, 0, 'accès initial sans gemme ni fragment');
  const cat = village.catalog();
  assert.strictEqual(cat.filter(c => c.kind === 'house').length, 1);
  assert.strictEqual(cat.find(c => c.id === 'maison').maxCount, 1);
  assert.strictEqual(cat.find(c => c.id === 'incubateur').status, 'soon');
  assert.strictEqual(cat.find(c => c.id === 'forge').status, 'soon');
  assert.strictEqual(cat.find(c => c.id === 'champ').status, 'hidden', 'ancienne décoration retirée (#218)');
  for (const c of cat) {
    for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(c.names[l], `${c.id}.${l}`);
    for (const m of Object.keys(c.recipe.materials)) assert.ok(monuments.materials().has(m) || m === 'bois', `${c.id} : ${m}`);   // bois : expéditions (#213)
  }
  for (const m of [...Object.keys(s.landRecipe.materials), ...Object.keys(s.parcelRecipe.materials)]) assert.ok(monuments.materials().has(m), m);
});

test('accès : OFF = 404 même inventaire public ; aucun terrain gratuit à l\'inscription', () => {
  const u = player();
  err(() => village.playerView(u), 'preview_off');
  pub(INV);
  err(() => village.buyLand(u, { requestId: rid() }), 'preview_off');
  pub(VIL);
  const v = village.playerView(u);
  assert.deepStrictEqual([v.scope, v.stage, v.parcels.length, v.buildings.length, v.rev], ['real', 'none', 0, 0, 0]);
  assert.ok(v.land && v.land.check.ok, 'recette affichée avec le stock');
  assert.deepStrictEqual(v.buyable, []);
});

test('étapes : achat du terrain atomique, maison obligatoire, contournement refusé, idempotence', () => {
  pub(INV); pub(VIL);
  const poor = player({ coins: 100, stock: { pierre: 3 } });
  const v0 = saveOf(poor).version;
  const e = (() => { try { village.buyLand(poor, { requestId: rid() }); } catch (x) { return x; } })();
  assert.strictEqual(e.code, 'missing');
  assert.ok(e.extra.missing.some(l => l.res === 'coins' && l.missing === 4900));
  assert.ok(e.extra.missing.some(l => l.res === 'material' && l.id === 'pierre' && l.missing === 37));
  assert.deepStrictEqual([saveOf(poor).version, realStock(poor).pierre, village.playerView(poor).stage], [v0, 3, 'none'], 'refus sans effet');

  const u = player();
  // Contournement des étapes : rien sans terrain
  err(() => village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() }), 'no_land');
  err(() => village.buyParcel(u, { px: 4, py: 3, requestId: rid() }), 'no_land');
  const key = rid();
  const r = village.buyLand(u, { requestId: key });
  assert.deepStrictEqual([r.duplicate, r.rev, r.result.parcel], [false, 1, { px: 3, py: 3 }]);
  const s = saveOf(u);
  assert.deepStrictEqual([s.data.coinsCents, s.data.gems, s.data.relicFragments], [100_000_000 - 500_000, 10, 10]);
  assert.strictEqual(r.wallet.revision, s.version);
  assert.deepStrictEqual([realStock(u).pierre, realStock(u).gres, realStock(u).charbon], [960, 975, 990]);
  const led = db.getDb().prepare("SELECT item, delta, ref FROM inventory_ledger WHERE user_id = ? AND kind = 'village' ORDER BY id").all(u);
  assert.deepStrictEqual(led.map(x => [x.item, x.delta, x.ref]), [['pierre', -40, key], ['gres', -25, key], ['charbon', -10, key]]);
  // Renvoi de la même clé : même résultat, aucun second débit ; deuxième achat refusé
  const again = village.buyLand(u, { requestId: key });
  assert.deepStrictEqual([again.duplicate, again.rev, saveOf(u).version, realStock(u).pierre], [true, 1, s.version, 960]);
  err(() => village.buyLand(u, { requestId: rid() }), 'already_owned');
  err(() => village.build(u, { type: 'maison', x: 12, y: 12, requestId: key }), 'request_reused');
  assert.strictEqual(saveOf(u).version, s.version);
  // Maison obligatoire avant tout le reste
  assert.strictEqual(village.playerView(u).stage, 'house_required');
  err(() => village.build(u, { type: 'entrepot', x: 12, y: 12, requestId: rid() }), 'house_required');
  err(() => village.buyParcel(u, { px: 4, py: 3, requestId: rid() }), 'house_required');
  err(() => village.build(u, { type: 'maison', x: 13, y: 12, requestId: rid() }), 'not_owned');
  err(() => village.build(u, { type: 'incubateur', x: 12, y: 12, requestId: rid() }), 'unavailable');
  err(() => village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid(), expectRev: 0 }), 'stale');
  const h = village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid(), expectRev: 1 });
  assert.deepStrictEqual([h.rev, h.result.building.kind, h.result.building.w], [2, 'house', 4]);
  assert.strictEqual(village.playerView(u).stage, 'developing');
  err(() => village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() }), 'house_exists');
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM village_ops WHERE scope = 'real' AND user_id = ?").get(u).n, 2);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM user_events WHERE user_id = ? AND event_type LIKE 'village_%'").get(u).n, 2);
  assert.throws(() => db.getDb().prepare("DELETE FROM village_ops WHERE scope = 'real'").run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare('UPDATE village_ops SET kind = kind').run(), /ajout seul/);
});

test('extensions adjacentes au coût progressif, bâtiments, collisions, maximum, déplacement gratuit', () => {
  pub(INV); pub(VIL);
  const u = player();
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  let v = village.playerView(u);
  assert.deepStrictEqual(v.buyable.length, 4);
  assert.deepStrictEqual([v.nextParcel.index, v.nextParcel.recipe.coins], [1, 8000]);
  err(() => village.buyParcel(u, { px: 5, py: 3, requestId: rid() }), 'not_adjacent');
  err(() => village.buyParcel(u, { px: 3, py: 3, requestId: rid() }), 'not_adjacent');
  const c0 = saveOf(u).data.coinsCents;
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  assert.strictEqual(saveOf(u).data.coinsCents, c0 - 800_000);
  v = village.playerView(u);
  assert.deepStrictEqual([v.nextParcel.index, v.nextParcel.recipe.coins, v.nextParcel.recipe.materials.pierre], [2, 12000, 60], '×1,5 par extension');
  village.buyParcel(u, { px: 5, py: 3, requestId: rid() });
  assert.strictEqual(saveOf(u).data.coinsCents, c0 - 800_000 - 1_200_000);
  // Bâtiments sur les extensions : collisions, hors terrain, maximum
  const e1 = village.build(u, { type: 'entrepot', x: 16, y: 12, requestId: rid() }).result.building;
  err(() => village.build(u, { type: 'entrepot', x: 17, y: 13, requestId: rid() }), 'collision');
  err(() => village.build(u, { type: 'entrepot', x: 16, y: 16, requestId: rid() }), 'not_owned');
  village.build(u, { type: 'entrepot', x: 20, y: 12, requestId: rid() });
  err(() => village.build(u, { type: 'entrepot', x: 16, y: 15, requestId: rid() }), 'max_count');
  // Déplacement : gratuit, refus sans effet, révision contrôlée
  v = village.playerView(u);
  const coins = saveOf(u).data.coinsCents, ver = saveOf(u).version;
  err(() => village.move(u, { buildingId: e1.id, x: 20, y: 13, requestId: rid() }), 'collision');
  err(() => village.move(u, { buildingId: e1.id, x: 17, y: 12, requestId: rid(), expectRev: v.rev - 1 }), 'stale');
  assert.deepStrictEqual(village.playerView(u).buildings.find(b => b.id === e1.id).x, 16, 'position serveur inchangée');
  const house = v.buildings.find(b => b.kind === 'house');
  err(() => village.move(u, { buildingId: house.id, x: 16, y: 12, requestId: rid() }), 'house_first_parcel');
  const m = village.move(u, { buildingId: e1.id, x: 17, y: 13, requestId: rid(), expectRev: v.rev });
  assert.deepStrictEqual([m.cost, m.result.building.x, m.result.building.y], [null, 17, 13]);
  assert.deepStrictEqual([saveOf(u).data.coinsCents, saveOf(u).version], [coins, ver], 'déplacement gratuit, sauvegarde intacte');
  const other = player();
  err(() => village.move(other, { buildingId: e1.id, x: 16, y: 12, requestId: rid() }), 'not_found');
});

test('recettes avec gemmes et fragments : débit exact, manque affiché, jamais négatif', () => {
  pub(INV); pub(VIL);
  village.saveCatalogItem('fontaine', { recipe: { coins: 10, gems: 3, fragments: 2, materials: { pierre: 1 } } }, { actor: 'test' });
  // La maison occupe toute la première parcelle : il faut une extension pour la fontaine
  const u = player({ gems: 4, frags: 2 });
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 3, py: 4, requestId: rid() });
  const b = village.build(u, { type: 'fontaine', x: 12, y: 16, requestId: rid() });
  assert.ok(b.result.building);
  const d = saveOf(u).data;
  assert.deepStrictEqual([d.gems, d.relicFragments], [1, 0]);
  const e = (() => { try { village.build(u, { type: 'fontaine', x: 14, y: 16, requestId: rid() }); } catch (x) { return x; } })();
  assert.strictEqual(e.code, 'missing');
  assert.deepStrictEqual(e.extra.missing.map(l => [l.res, l.missing]).sort(), [['fragments', 2], ['gems', 2]]);
  assert.deepStrictEqual([saveOf(u).data.gems, saveOf(u).data.relicFragments], [1, 0]);
  village.saveCatalogItem('fontaine', { recipe: { coins: 2000, gems: 0, fragments: 0, materials: { pierre: 20, quartz: 2 } } }, { actor: 'test' });
});

test('bac à sable (privé) : stock de TEST, aucune monnaie débitée, aucune conversion ; reset isolé', () => {
  pub(INV);
  const u = player({ coins: 0, gems: 0, frags: 0 });
  previews.updateSettings(VIL, { mode: 'private', privateAccounts: [String(u)] }, { actor: 'test' });
  const v = village.playerView(u);
  assert.deepStrictEqual([v.scope, v.sandbox, v.have.coins], ['sandbox', true, null]);
  err(() => village.buyLand(u, { requestId: rid() }), 'missing');   // stock de TEST vide
  for (const [it, q] of Object.entries(S().landRecipe.materials)) previews.inject(VIL, u, it, q, { actor: 'test' });
  const ver = saveOf(u).version;
  village.buyLand(u, { requestId: rid() });
  assert.strictEqual(village.playerView(u).stage, 'house_required');
  assert.strictEqual(saveOf(u).version, ver, 'sauvegarde jamais touchée');
  assert.strictEqual(realStock(u).pierre, RICH.pierre, 'stock réel intact');
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM village_plots WHERE scope = 'real' AND user_id = ?").get(u).n, 0);
  const n = previews.resetSandbox(VIL, u, { confirm: VIL, actor: 'test' });
  assert.ok(n);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM village_plots WHERE scope = 'sandbox' AND user_id = ?").get(u).n, 0);
  pub(VIL);
});

test('persistance entre saisons : la sauvegarde remise à zéro ne touche jamais le village', () => {
  pub(INV); pub(VIL);
  const u = player();
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  const before = village.playerView(u);
  db.upsertUserSave(u, JSON.stringify({ coins: 0, coinsCents: 0, coinSub: 0, walletV: 2, gems: 0, relicFragments: 0, depth: 0 }));   // nouvelle saison
  const after = village.playerView(u);
  assert.deepStrictEqual([after.stage, after.rev, after.parcels, after.buildings], [before.stage, before.rev, before.parcels, before.buildings]);
  assert.strictEqual(after.have.coins, 0);
});

test('panel : réglages validés, géométrie verrouillée, recettes, catalogue (ajout, maison unique, empreinte verrouillée)', () => {
  err(() => village.updateSettings({ parcelSize: 5 }), 'geometry_locked');
  err(() => village.updateSettings({ gridParcels: 8 }), 'bad_setting');
  err(() => village.updateSettings({ parcelGrowth: 0.5 }), 'bad_setting');
  err(() => village.updateSettings({ landRecipe: { coins: -1 } }), 'bad_recipe');
  err(() => village.updateSettings({ landRecipe: { materials: { coffre_bois: 3 } } }), 'bad_material');
  const r = village.updateSettings({ landRecipe: { coins: 6000, gems: 1, fragments: 1, materials: { pierre: 50 } }, maxParcels: 12 }, { actor: 'test' });
  assert.ok(r.changed && r.changes.landRecipe && r.changes.maxParcels);
  assert.deepStrictEqual(S().landRecipe, { coins: 6000, gems: 1, fragments: 1, materials: { pierre: 50 } });
  village.updateSettings({ landRecipe: village.DEFAULT_SETTINGS.landRecipe, maxParcels: 9 }, { actor: 'test' });
  // Bouton « Ajouter »
  const add = village.saveCatalogItem('banc', { kind: 'decoration', w: 1, h: 1, status: 'active', icon: '🪑', color: '#336699', names: { fr: 'Banc', en: 'Bench' }, recipe: { coins: 100 } }, { actor: 'test' });
  assert.deepStrictEqual([add.id, add.w, add.status, add.names.en], ['banc', 1, 'active', 'Bench']);
  err(() => village.saveCatalogItem('Banc!', { names: { fr: 'x' } }), 'bad_id');
  err(() => village.saveCatalogItem('maison2', { kind: 'house', w: 4, h: 4, status: 'active', names: { fr: 'Autre maison' } }), 'house_exists');
  err(() => village.saveCatalogItem('maison', { w: 3 }), 'footprint_locked');
  err(() => village.saveCatalogItem('cabane', { kind: 'house', w: 5, h: 5, status: 'hidden', names: { fr: 'x' } }), 'bad_footprint');
  err(() => village.saveCatalogItem('banc', { image: 'https://example.com/x.png' }), 'bad_image');
  const view = village.adminView();
  assert.ok(view.geometryLocked && view.stats.villages >= 1 && view.stats.withHouse >= 1);
  assert.ok(view.audit.some(a => a.action === 'catalog_add'));
  assert.throws(() => db.getDb().prepare('DELETE FROM village_audit').run(), /ajout seul/);
  village.saveCatalogItem('banc', { status: 'hidden' }, { actor: 'test' });
});

test('décision du propriétaire : village public une seule fois, jamais contre un choix du panel', () => {
  const k = `test-vil-${rid()}`;
  previews.updateSettings(VIL, { mode: 'off' }, { actor: 'test' });
  const r = village.applyOwnerDecisions([{ id: k, note: 'test' }]);
  assert.deepStrictEqual(r[0].done, { village: 'inchangé (off)' }, 'déjà touché dans le panel : inchangé');
  assert.deepStrictEqual(village.applyOwnerDecisions([{ id: k, note: 'test' }]), [], 'une seule fois');
  pub(VIL);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_VILLAGE || '3261';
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

test('HTTP : accès, étapes non contournables, achats et constructions concurrents (un seul débit), décision unique', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-village-136-http-');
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
    const p = client(), guest = client();
    assert.strictEqual((await p('POST', '/api/register', { username: 'villager', email: 'villager@example.invalid', password: 'secret123' })).status, 200);
    assert.strictEqual((await guest('GET', '/api/village')).status, 401);
    assert.strictEqual((await guest('POST', '/api/village/land', {})).status, 401);
    assert.strictEqual((await guest('GET', '/api/admin/village')).status, 401);
    let r = await p('GET', '/api/village');
    assert.deepStrictEqual([r.status, r.body.code], [404, 'preview_off']);
    for (const k of [INV, VIL]) {
      r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #136' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    }
    r = await p('POST', '/api/me/save', { data: { coins: 100000, coinsCents: 10000000, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    raw = new Database(dbFile);
    raw.pragma('busy_timeout = 5000');
    const uid = raw.prepare("SELECT id FROM users WHERE username = 'villager'").get().id;
    for (const [it, q] of Object.entries(RICH)) raw.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, it, q);
    r = await p('GET', '/api/village');
    assert.deepStrictEqual([r.status, r.body.stage, r.body.land.check.ok], [200, 'none', true]);
    // Contournement des étapes par l'API
    r = await p('POST', '/api/village/build', { type: 'maison', x: 12, y: 12, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code], [409, 'no_land']);
    r = await p('POST', '/api/village/land', { requestId: 'x' });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'bad_request_id']);
    // 6 achats de terrain en parallèle, clés différentes : un seul réussit, un seul débit
    const coins0 = JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents;
    const land = await Promise.all(Array.from({ length: 6 }, () => p('POST', '/api/village/land', { requestId: rid() })));
    assert.strictEqual(land.filter(x => x.status === 200).length, 1, land.map(x => `${x.status}:${x.body?.code}`).join(','));
    assert.ok(land.filter(x => x.status !== 200).every(x => x.body.code === 'already_owned'));
    assert.strictEqual(JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents, coins0 - 500000);
    assert.strictEqual(raw.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'pierre'").get(uid).qty, 960);
    const ok = land.find(x => x.status === 200).body;
    assert.deepStrictEqual([ok.village.stage, ok.wallet.coinsCents], ['house_required', coins0 - 500000]);
    // Extension avant la maison : refus
    r = await p('POST', '/api/village/parcel', { px: 4, py: 3, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code], [409, 'house_required']);
    r = await p('POST', '/api/village/build', { type: 'maison', x: 12, y: 12, requestId: rid(), expectRev: ok.rev });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    // Même clé d'extension envoyée 5 fois en parallèle : un seul débit
    const same = rid();
    const ext = await Promise.all(Array.from({ length: 5 }, () => p('POST', '/api/village/parcel', { px: 4, py: 3, requestId: same })));
    assert.ok(ext.every(x => x.status === 200), ext.map(x => x.status).join(','));
    assert.strictEqual(ext.filter(x => x.body.duplicate === false).length, 1);
    assert.strictEqual(raw.prepare("SELECT COUNT(*) n FROM village_parcels WHERE user_id = ? AND scope = 'real'").get(uid).n, 2);
    // 5 constructions concurrentes au même endroit : une seule, un seul débit
    const c1 = JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents;
    const bl = await Promise.all(Array.from({ length: 5 }, () => p('POST', '/api/village/build', { type: 'atelier', x: 16, y: 12, requestId: rid() })));
    assert.strictEqual(bl.filter(x => x.status === 200).length, 1, bl.map(x => `${x.status}:${x.body?.code}`).join(','));
    assert.ok(bl.filter(x => x.status !== 200).every(x => ['collision', 'max_count'].includes(x.body.code)));
    assert.strictEqual(JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents, c1 - 500000);
    // Vue périmée (autre appareil) : refus, état actuel renvoyé
    r = await p('POST', '/api/village/move', { buildingId: bl.find(x => x.status === 200).body.result.building.id, x: 17, y: 12, requestId: rid(), expectRev: 1 });
    assert.deepStrictEqual([r.status, r.body.code, typeof r.body.village.rev], [409, 'stale', 'number']);
    // Panel
    r = await admin('GET', '/api/admin/village');
    assert.deepStrictEqual([r.status, r.body.feature, r.body.stats.villages, r.body.geometryLocked], [200, 'public', 1, true]);
    r = await admin('PUT', '/api/admin/village', { parcelSize: 5 });
    assert.deepStrictEqual([r.status, r.body.code], [409, 'geometry_locked']);
    r = await admin('PUT', '/api/admin/village/catalog/banc', { kind: 'decoration', w: 1, h: 2, status: 'active', icon: '🪑', color: '#996633', names: { fr: 'Banc' }, recipe: { coins: 50 } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.ok((await p('GET', '/api/village')).body.catalog.some(c => c.id === 'banc'));
    // OFF depuis le panel : 404 immédiat, le village reste
    r = await admin('PUT', `/api/admin/previews/${VIL}`, { mode: 'off' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual((await p('GET', '/api/village')).status, 404);
    assert.strictEqual(raw.prepare("SELECT COUNT(*) n FROM village_buildings WHERE user_id = ? AND scope = 'real'").get(uid).n, 2);
  } finally {
    try { raw && raw.close(); } catch (_) { /* rien */ }
    server.kill('SIGTERM');
    await new Promise(r => server.once('exit', r));
  }
});

test('interface : textes FR/EN/NL/ES complets, script et styles chargés, aucune clé manquante', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/js/village.js'), 'utf8');
  global.window = undefined;
  const ctx = {};
  // eslint-disable-next-line no-new-func
  const TXT = new Function(`${src.slice(src.indexOf('const TXT = {'), src.indexOf('// ── fin TXT'))}; return TXT;`).call(ctx);
  const fr = Object.keys(TXT.fr);
  assert.ok(fr.length > 40);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(TXT[l]).sort(), [...fr].sort(), `clés ${l}`);
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  for (const f of ['js/villageGrid.js', 'js/village.js', 'css/village.css']) assert.ok(html.includes(f), f);
  assert.ok(/data-view="village"/.test(html) && /id="view-village"/.test(html));
});
