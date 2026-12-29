/**
 * #153 — GO prioritaire du propriétaire du 24/12/2026 : l'œuf fondateur se trouve dans TOUS les matériaux légendaires du
 * catalogue (diamant conservé même s'il était reclassé), 10 % par bloc éligible ; palier 250 m, quota 20, 1 par joueur,
 * exclusions Auto-Dig / bombes / runes et atomicité inchangés.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-creatures-153l-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const creatures    = require('../server/creatures');

const L = creatures.LEGENDARY_153;
let seq = 0, seasonId = null;
const conn = () => db.getDb();
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`c153l_${++seq}`, 'x').lastInsertRowid;
const setManual = (uid, n, depth) => conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, max_depth) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks, max_depth = excluded.max_depth`).run(seasonId, uid, n, n, depth);
const setValid = (uid, mat, n) => conn().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?)
  ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value`).run(uid, `blocks:${mat}`, n);
/** Sauvegarde simulée : `hand` = compteur client par matériau (blocs naturels finis à la main), `valid` = blocs validés serveur. */
function save(uid, { manual, depth = 400, hand = {}, valid = hand }, opts = {}) {
  setManual(uid, manual, depth);
  for (const [m, n] of Object.entries(valid)) setValid(uid, m, n);
  return creatures.processSave(uid, { seasonStats: { handFinalBlocks: manual, handFinalByType: { pierre: 3, ...hand } }, ...opts });
}
const LEG = () => [...monuments.materials().values()].filter(m => m.rarity === 'legendaire').map(m => m.id).sort();

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); village.init();
  require('../server/collectionCatalog').init(); require('../server/iconStudio').init();
  creatures.init();
  seasonId = conn().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid;
  const r = creatures.applyOwnerDecisions([{ id: creatures.FOUNDING_153.id, kind: 'founding153' }]);
  assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
});

test('catalogue : plusieurs matériaux légendaires, dont le diamant ; ensemble = légendaires ∪ diamant', () => {
  const leg = LEG();
  assert.ok(leg.length >= 2 && leg.includes('diamant') && leg.includes('emeraude'), leg.join(','));
  assert.deepStrictEqual(creatures.dropMaterials({ materialId: 'diamant', materialRarity: null }), ['diamant']);
  assert.deepStrictEqual(creatures.dropMaterials({ materialId: 'diamant', materialRarity: 'legendaire' }), leg);
  assert.deepStrictEqual(creatures.dropMaterials({ materialId: 'rubis', materialRarity: 'legendaire' }), [...leg, 'rubis'].sort(), 'matériau explicite classé autrement : conservé');
  assert.strictEqual(creatures.dropMaterials({ materialId: null, materialRarity: null }), null, 'aucun ciblage : tous les blocs (#135)');
});

test('décision du 24/12 : appliquée une fois, règle légendaire + diamant, rien d\'autre ne change ; jamais par-dessus un choix du panel', () => {
  const before = creatures.settings().drop;
  assert.deepStrictEqual([before.materialId, before.materialRarity], ['diamant', null]);
  const r = creatures.applyOwnerDecisions([{ id: L.id, kind: 'legendary153' }]);
  assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
  const s = creatures.settings().drop;
  assert.deepStrictEqual([s.materialId, s.materialRarity, s.chancePerMillion, s.maxPerPlayerPerEdition, s.enabled, s.epoch, s.audience],
    ['diamant', 'legendaire', 100_000, 1, true, before.epoch, 'registered'], 'chance 10 %, 1 par joueur, activation et epoch inchangés');
  const e = creatures.editions().find(x => x.id === 'fondatrice');
  assert.deepStrictEqual([e.cap, e.minDepth, e.channels.mining.quota], [20, 250, 20]);
  assert.deepStrictEqual(creatures.applyOwnerDecisions([{ id: L.id, kind: 'legendary153' }]), [], 'idempotente');
  // Base où le panel a choisi autre chose : inchangé
  conn().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(L.id);
  creatures.updateSettings({ drop: { materialId: 'emeraude', materialRarity: null } });
  assert.match(JSON.stringify(creatures.applyLegendary153().done), /inchangé/);
  assert.deepStrictEqual([creatures.settings().drop.materialId, creatures.settings().drop.materialRarity], ['emeraude', null]);
  creatures.updateSettings({ drop: { materialId: 'diamant', materialRarity: 'legendaire' } });
  assert.throws(() => creatures.updateSettings({ drop: { materialRarity: 'mythique' } }), e => e.code === 'bad_rarity');
});

test('chaque légendaire naturel fini à la main et validé ≥ 250 m donne sa chance ; ni rune/bombe/Auto-Dig, ni sous le palier', () => {
  const u = newUser();
  assert.strictEqual(save(u, { manual: 100, depth: 300 }, { rand: () => 0 }), null, 'premier passage : curseur, aucun rétro-drop');
  assert.strictEqual(save(u, { manual: 110, depth: 310, hand: { pierre: 10 }, valid: {} }, { rand: () => 0 }), null, 'pierre : jamais');
  assert.strictEqual(save(u, { manual: 120, depth: 320, hand: {}, valid: { emeraude: 1 } }, { rand: () => 0 }), null, 'émeraude validée mais pas finie à la main (bombe, rune, Auto-Dig)');
  assert.strictEqual(save(u, { manual: 130, depth: 330, hand: { emeraude: 1 }, valid: { emeraude: 1 } }, { rand: () => 0.1 }), null, 'tirage 10 % perdu');
  const f = save(u, { manual: 140, depth: 340, hand: { emeraude: 2 }, valid: { emeraude: 2 } }, { rand: () => 0.0999 });
  assert.ok(f, 'émeraude éligible : tirage gagnant');
  const prov = JSON.parse(conn().prepare('SELECT provenance FROM creature_eggs WHERE uuid = ?').get(f.uuid).provenance);
  assert.deepStrictEqual([prov.eligibleBlocks, prov.minDepth, prov.materials], [1, 250, LEG()]);
  assert.strictEqual(save(u, { manual: 150, depth: 350, hand: { emeraude: 3, diamant: 1 }, valid: { emeraude: 3, diamant: 1 } }, { rand: () => 0 }), null, '1 par joueur');
  // Diamant : toujours éligible (chance existante conservée), fer météorique et cristal ancien aussi
  for (const mat of ['diamant', ...LEG().filter(m => m !== 'diamant' && m !== 'emeraude')]) {
    const v = newUser();
    save(v, { manual: 100, depth: 900 });
    assert.ok(save(v, { manual: 101, depth: 901, hand: { [mat]: 1 }, valid: { [mat]: 1 } }, { rand: () => 0 }), `${mat} éligible`);
  }
  // Sous le palier : une émeraude à 200 m ne compte pas ; 250 m inclus
  const b = newUser();
  save(b, { manual: 10, depth: 190 });
  assert.strictEqual(save(b, { manual: 20, depth: 200, hand: { emeraude: 1 } }, { rand: () => 0 }), null, 'émeraude sous 250 m');
  assert.ok(save(b, { manual: 80, depth: 260, hand: { emeraude: 2 } }, { rand: () => 0 }), 'palier 250 m inclus');
  // Plusieurs légendaires dans une même sauvegarde : un jet de 10 % PAR bloc (#177 : jet unique par bloc ; même
  // probabilité 1 − 0,9^n qu'avant d'obtenir au moins un œuf)
  const seqRand = vals => { const r = () => { r.calls++; return vals.length ? vals.shift() : 0.99; }; r.calls = 0; return r; };
  const m = newUser();
  save(m, { manual: 100, depth: 900 });
  const lose = seqRand([0.1, 0.5, 0.99]);
  assert.strictEqual(save(m, { manual: 110, depth: 910, hand: { emeraude: 2, diamant: 1 } }, { rand: lose }), null);
  assert.strictEqual(lose.calls, 3, '3 légendaires = 3 jets');
  const m2 = newUser();
  save(m2, { manual: 100, depth: 900 });
  assert.ok(save(m2, { manual: 110, depth: 910, hand: { emeraude: 2, diamant: 1 } }, { rand: seqRand([0.5, 0.5, 0.0999, 0]) }), '3 légendaires = 3 chances');
});

test('transition depuis un curseur « diamant seul » : nouveau point de départ, sans rétro-drop ni perte ensuite', () => {
  const u = newUser();
  setManual(u, 100, 300);
  conn().prepare(`INSERT INTO creature_cursors (user_id, last_manual, last_hand, last_depth, season_id, epoch, mat_id, last_mat_hand, last_mat_valid)
    VALUES (?, 100, 100, 300, ?, ?, 'diamant', 4, 4)`).run(u, seasonId, creatures.settings().drop.epoch);
  assert.strictEqual(save(u, { manual: 110, depth: 310, hand: { emeraude: 5, diamant: 4 } }, { rand: () => 0 }), null, 'ensemble changé : curseur reposé');
  assert.strictEqual(conn().prepare('SELECT mat_id FROM creature_cursors WHERE user_id = ?').get(u).mat_id, LEG().join(','));
  assert.ok(save(u, { manual: 111, depth: 311, hand: { emeraude: 6, diamant: 4 } }, { rand: () => 0 }), 'émeraude suivante comptée');
});

test('quota 20 atomique avec l\'ensemble légendaire ; vue joueur et bestiaire listent les matériaux sans la probabilité', () => {
  let found = conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND edition_id = 'fondatrice'").get().n;
  while (found < 20) {
    const u = newUser();
    save(u, { manual: 100, depth: 300 });
    assert.ok(save(u, { manual: 101, depth: 301, hand: { emeraude: 1 } }, { rand: () => 0 }), `œuf n° ${found + 1}`);
    found++;
  }
  const late = newUser();
  save(late, { manual: 100, depth: 300 });
  assert.strictEqual(save(late, { manual: 101, depth: 301, hand: { emeraude: 1 } }, { rand: () => 0 }), null, '21e : épuisé');
  const v = creatures.playerView(late).discovery;
  assert.deepStrictEqual([v.live, v.materialRarity, v.materialId, v.minDepth, v.edition.remaining, v.perPlayer], [true, 'legendaire', 'diamant', 250, 0, 1]);
  assert.deepStrictEqual(v.materials.map(m => m.id).sort(), LEG());
  assert.strictEqual(v.materials[0].id, 'emeraude', 'ordre du catalogue (profondeur)');
  assert.ok(!JSON.stringify(v).includes('100000'), 'probabilité jamais exposée');
});

test('client, panel et changelog : textes « bloc légendaire » en 4 langues, rareté réglable, entrée joueur', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public/js/creatures.js'), 'utf8');
  assert.strictEqual((js.match(/hunt_leg:/g) || []).length, 4);
  assert.strictEqual((js.match(/src_mining_leg:/g) || []).length, 5, 'FR/EN/NL/ES et italien (#220)');
  assert.match(fs.readFileSync(path.join(ROOT, 'public/admin/creatures-admin.js'), 'utf8'), /materialRarity: _creEl\('cre-drop-rar'\)/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8'), /id="cre-drop-rar"/);
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/changelog/2026-12-24-oeufs-tous-legendaires.json'), 'utf8'));
  assert.deepStrictEqual([c.ticket, c.kind, c.audience], [153, 'feature', 'registered']);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(c.titles[l] && c.summaries[l], l);
});
