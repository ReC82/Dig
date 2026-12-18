/**
 * Auto-Dig pendant l'absence → matériaux de l'inventaire (#132, GO du propriétaire du 17/12/2026 17:12).
 *
 * Règle : 1 matériau ordinaire par bloc que l'Auto-Dig aurait fini pendant l'absence (rendement normal), crédité
 * une seule fois par le serveur quand une NOUVELLE page reprend la partie ; mêmes bornes que les pièces hors ligne
 * (1 min – 4 h) ; rien si une autre page jouait encore ; ni coffre, ni festif, ni profondeur, ni classement, ni
 * statistique de badge (donc ni œuf, ni objet de collection ou d'événement) ; pièces inchangées (client).
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-autodig-offline-132-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db             = require('../server/db');
const blockCatalog   = require('../server/blockCatalog');
const badges         = require('../server/badges');
const previews       = require('../server/previews');
const monuments      = require('../server/monuments');
const upgradeCatalog = require('../server/upgradeCatalog');
const relicCatalog   = require('../server/relicCatalog');
const ao             = require('../server/autodigOffline');

const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);
const H = 3_600_000;
let season, seq = 0;
const c = () => db.getDb();
const newUser = () => c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`ado_user_${++seq}`, 'x').lastInsertRowid;
const sqlTime = ms => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
function setup({ depth = 50, autodig = 4, relics = {}, savedAgoMs = 3 * H } = {}) {
  const u = newUser();
  db.upsertDepthTracking(u, { season_id: season.id, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0,
    accepted_depth: depth, last_gap: 0, updated_ms: NOW - savedAgoMs, dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
  c().prepare('INSERT INTO user_saves (user_id, data, version, saved_at) VALUES (?, ?, 1, ?)')
    .run(u, JSON.stringify({ upgrades: { autodig }, relics, depth }), sqlTime(NOW - savedAgoMs));
  return u;
}
const oldPage = (agoMs) => ({ controller_id: 'oldpage_1234', epoch: 1, heartbeat_ms: NOW - agoMs });
const stock = u => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ?').all(u).map(r => [r.item, r.qty]));
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
let r0 = 0;
const rand = () => { r0 = (r0 * 9301 + 49297) % 233280; return r0 / 233280; };   // reproductible

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); upgradeCatalog.init(); relicCatalog.init(); ao.init(); ao.init();
  season = db.getActiveSeason();
  assert.ok(season);
});

test('estimation : secondes par bloc = PV ÷ dégâts (1 coup/s), 1 matériau par bloc, coffres exclus', () => {
  const types = [
    { id: 'pierre', hpBase: 10, weight: 3, minDepth: 1 },
    { id: 'coffre_bois', hpBase: 10, weight: 1, minDepth: 1 },
    { id: 'or', hpBase: 10, weight: 1, minDepth: 999 },   // hors de portée
  ];
  const isMat = id => id !== 'coffre_bois';
  // profondeur 1 : 10 PV, 5 dégâts/s → 2 s/bloc ; 600 s → 300 blocs, ~3/4 de pierre
  const e = ao.estimate({ secs: 600, dps: 5, depth: 1, types, isMaterial: isMat, rand });
  assert.strictEqual(e.secsPerBlock, 2);
  assert.strictEqual(e.blocks, 300);
  assert.deepStrictEqual(Object.keys(e.items), ['pierre']);
  assert.strictEqual(e.total, e.items.pierre);
  assert.ok(e.total > 180 && e.total < 270, `≈ 225 attendu, obtenu ${e.total}`);
  // au plus 1 bloc par coup (1/s) même avec d'énormes dégâts
  assert.strictEqual(ao.estimate({ secs: 600, dps: 1000, depth: 1, types, isMaterial: isMat, rand }).blocks, 600);
  // profondeur 11 : PV × 2,2 = 22 → ceil(22/5) = 5 s/bloc
  assert.strictEqual(ao.estimate({ secs: 600, dps: 5, depth: 11, types, isMaterial: isMat, rand }).secsPerBlock, 5);
  assert.strictEqual(ao.estimate({ secs: 600, dps: 0, depth: 1, types, isMaterial: isMat }).blocks, 0);
});

test('dégâts/s : niveau borné au barème, reliques « auto-dig » bornées, suspension des effets = niveau 0', () => {
  const max = upgradeCatalog.getPublished().upgrades.find(u => u.id === 'autodig').maxLevel;
  assert.strictEqual(ao.dpsOf({ upgrades: { autodig: 3 } }), 3);
  assert.strictEqual(ao.dpsOf({ upgrades: { autodig: 999 } }), max);
  assert.strictEqual(ao.dpsOf({ upgrades: { autodig: -4 } }), 0);
  assert.strictEqual(ao.dpsOf(null), 0);
  const relic = relicCatalog.getPublished().relics.find(r => r.effect === 'autodig_bonus');
  if (relic) assert.strictEqual(ao.dpsOf({ upgrades: { autodig: 2 }, relics: { [relic.id]: 1 } }), 2 + relic.values[0]);
});

test('reprise après 3 h : matériaux crédités une fois (journal autodig_offline), rien d\'autre ne bouge', () => {
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'GO propriétaire 17/12 (test)' });
  const u = setup();
  const statsBefore = c().prepare('SELECT COUNT(*) n FROM badge_player_stats WHERE user_id = ?').get(u).n;
  const depthBefore = db.getDepthTracking(u).accepted_depth;
  const rep = ao.onClaim(u, 'newpage_5678', { prev: oldPage(3 * H), nowMs: NOW, rand });
  assert.ok(rep, 'rapport attendu');
  assert.strictEqual(rep.cappedSecs, 3 * 3600);
  assert.strictEqual(rep.dps, 4);
  assert.strictEqual(rep.depth, 50);
  assert.ok(rep.blocks > 0 && rep.total > 0 && rep.total <= rep.blocks);
  assert.strictEqual(sum(rep.items), rep.total);
  for (const id of Object.keys(rep.items)) assert.ok(monuments.materials().has(id), `${id} est un matériau`);
  assert.deepStrictEqual(stock(u), rep.items);
  const led = c().prepare('SELECT kind, SUM(delta) n FROM inventory_ledger WHERE user_id = ? GROUP BY kind').all(u);
  assert.deepStrictEqual(led, [{ kind: 'autodig_offline', n: rep.total }]);
  // rien d'autre : ni statistiques de badges (œufs, collections, événements), ni profondeur
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM badge_player_stats WHERE user_id = ?').get(u).n, statsBefore);
  assert.strictEqual(db.getDepthTracking(u).accepted_depth, depthBefore);
  // même absence réclamée à nouveau (autre page juste après) : rien
  assert.strictEqual(ao.onClaim(u, 'newpage_9999', { prev: oldPage(2 * H), nowMs: NOW + 30_000, rand }), null);
  assert.deepStrictEqual(stock(u), rep.items);
  // journal en ajout seul
  assert.throws(() => c().prepare('DELETE FROM autodig_offline_credits WHERE user_id = ?').run(u), /ajout seul/);
  assert.strictEqual(ao.history(u).length, 1);
});

test('aucun crédit : même page, autre page encore active, absence < 1 min, sans Auto-Dig, inventaire fermé', () => {
  const same = setup();
  assert.strictEqual(ao.onClaim(same, 'oldpage_1234', { prev: oldPage(3 * H), nowMs: NOW, rand }), null, 'même page');
  const live = setup();
  assert.strictEqual(ao.onClaim(live, 'newpage_5678', { prev: oldPage(10_000), nowMs: NOW, rand }), null, 'bail actif');
  const recentHb = setup();
  // l'ancienne page vivait encore il y a 30 s (signe de vie plus récent que la sauvegarde) : absence < 1 min
  assert.strictEqual(ao.onClaim(recentHb, 'newpage_5678', { prev: oldPage(50_000), nowMs: NOW, rand }), null);
  const fresh = setup({ savedAgoMs: 30_000 });
  assert.strictEqual(ao.onClaim(fresh, 'newpage_5678', { prev: null, nowMs: NOW, rand }), null, '< 1 min');
  const noAuto = setup({ autodig: 0 });
  assert.strictEqual(ao.onClaim(noAuto, 'newpage_5678', { prev: null, nowMs: NOW, rand }), null, 'sans Auto-Dig');
  for (const u of [same, live, recentHb, fresh, noAuto]) assert.deepStrictEqual(stock(u), {});
  previews.updateSettings('inventory', { mode: 'off' });
  const off = setup();
  assert.strictEqual(ao.onClaim(off, 'newpage_5678', { prev: null, nowMs: NOW, rand }), null, 'inventaire fermé');
  assert.deepStrictEqual(stock(off), {});
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'GO propriétaire 17/12 (test)' });
});

test('plafond 4 h (comme les pièces) et suspension des effets de l\'Auto-Dig', () => {
  const u = setup({ savedAgoMs: 10 * H, depth: 10 });
  const rep = ao.onClaim(u, 'newpage_5678', { prev: null, nowMs: NOW, rand });
  assert.strictEqual(rep.secs, 10 * 3600);
  assert.strictEqual(rep.cappedSecs, 4 * 3600);
  const est = ao.secsPerBlock(ao.poolAt(10), 10, 4);
  assert.strictEqual(rep.blocks, Math.floor(4 * 3600 / est));
  upgradeCatalog.setControl('autodig', { effects: true }, { reason: 'test suspension #132', confirm: 'autodig', now: NOW });
  const v = setup();
  assert.strictEqual(ao.onClaim(v, 'newpage_5678', { prev: null, nowMs: NOW, rand }), null);
  upgradeCatalog.setControl('autodig', { effects: false }, { reason: 'fin du test #132', confirm: 'autodig', now: NOW });
});

test('client : fenêtre « Pendant ton absence » enrichie (icônes officielles, total, 4 langues), crédit serveur seul', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const mon = fs.readFileSync(path.join(ROOT, 'public/js/monuments.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const idx = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf8');
  assert.match(html, /id="offline-modal-materials"/);
  assert.match(main, /claimed\?\.data\?\.offlineMaterials\) _showOfflineMaterials/);
  assert.match(main, /DigMonuments\.offlineReport\(rep\)/);
  assert.match(mon, /function offlineReport\(rep\)[\s\S]*_ico\(x\.id\)/);
  assert.strictEqual((mon.match(/off_title: '/g) || []).length, 4);
  assert.match(idx, /autodigOffline\.onClaim\(req\.session\.userId, controllerId, \{ prev: ctl \}\)/);
  // le client n'ajoute jamais lui-même de matériaux
  assert.doesNotMatch(main, /offlineMaterials[^\n]*addCoins/);
});
