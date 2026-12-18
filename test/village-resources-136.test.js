/**
 * Mon village — interfaces anticipées pour la vision du propriétaire du 18/12/2026 (12:10) : ressources non minières,
 * éléments naturels par parcelle, recettes versionnées. AUCUNE mécanique n'est développée ; on vérifie que :
 *   - le catalogue commun des ressources s'étend par SOURCE enregistrée (pas d'enum), sans toucher au minage
 *     (runes, bombes, revente, Auto-Dig restent sur materials()) ;
 *   - chaque parcelle reçoit une graine serveur stable, jamais renvoyée au client, remplie une fois pour l'existant ;
 *   - les travaux en cours gardent la version du barème payée ; modifier le barème ne change pas un chantier lancé.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-village-resources-136-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');

let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`vrs_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const RICH = { pierre: 50000, gres: 50000, charbon: 50000, granite: 50000, minerai_fer: 50000, minerai_or: 5000, quartz: 5000, obsidienne: 5000 };
function player() {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: 20_000_000, coinsCents: 2_000_000_000, coinSub: 0, walletV: 2, gems: 100, relicFragments: 100 }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
let clock = Date.parse('2026-12-18T15:00:00Z');

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init();
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #136' });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('ressources : sans source enregistrée, resources() = matériaux du minage ; une source étend la liste sans toucher au minage', () => {
  const mats = monuments.materials();
  const before = monuments.resources();
  assert.deepStrictEqual([...before.keys()].sort(), [...mats.keys()].sort());
  assert.ok([...before.values()].every(r => r.source === 'mining'));
  assert.throws(() => monuments.registerResourceSource('mining', () => []));
  assert.throws(() => monuments.registerResourceSource('Bad Name', () => []));
  monuments.registerResourceSource('test_nature', () => [
    { id: 'bois_test', names: { fr: 'Bois', en: 'Wood', nl: 'Hout', es: 'Madera' } },
    { id: 'pierre', names: { fr: 'doublon' } },          // doublon d'un matériau miné : le minage reste prioritaire
    { id: 'Pas Valide' },
  ]);
  monuments.registerResourceSource('test_cassee', () => { throw new Error('boum'); });   // source illisible : ignorée
  const after = monuments.resources();
  assert.strictEqual(after.get('bois_test').source, 'test_nature');
  assert.strictEqual(after.get('pierre').source, 'mining');
  assert.ok(!after.has('Pas Valide'));
  assert.ok(!monuments.materials().has('bois_test'), 'runes, bombes, revente et Auto-Dig ne voient pas la ressource');
  // Une recette du village peut l'utiliser (catalogue extensible sans modifier le code du moteur)…
  const L = village.levels('maison').map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
  const L2 = L.map((r, i) => (i === 1 ? { ...r, recipe: { ...r.recipe, materials: { ...r.recipe.materials, bois_test: 5 } } } : r));
  village.saveLevels('maison', { levels: L2 }, { actor: 'test' });
  assert.strictEqual(village.levels('maison')[1].recipe.materials.bois_test, 5);
  assert.ok(village.adminView().materials.some(m => m.id === 'bois_test' && m.source === 'test_nature'));
  // … et l'inventaire commun la stocke et l'affiche comme les autres.
  const u = player();
  monuments.adjustStock('real', u, 'bois_test', 3, { kind: 'test' });
  assert.strictEqual(monuments.playerView(u).stock.find(s => s.item === 'bois_test').qty, 3);
  village.saveLevels('maison', { levels: L }, { actor: 'test' });   // remise du barème proposé
});

test('graine de parcelle : tirée à l\'acquisition, stable, propre à chaque parcelle, jamais envoyée au joueur', () => {
  const u = player();
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  const s1 = village.parcelSeed('real', u, 3, 3), s2 = village.parcelSeed('real', u, 4, 3);
  assert.match(s1, /^[0-9a-f]{32}$/);
  assert.match(s2, /^[0-9a-f]{32}$/);
  assert.notStrictEqual(s1, s2);
  village.init();   // redémarrage : rien n'est retiré
  assert.strictEqual(village.parcelSeed('real', u, 3, 3), s1);
  assert.strictEqual(village.parcelSeed('real', u, 9, 9), null);
  assert.ok(!JSON.stringify(village.playerView(u)).includes(s1), 'la graine reste côté serveur');
});

test('migration : parcelles antérieures sans graine → une graine tirée une seule fois au démarrage', () => {
  const u = player();
  village.buyLand(u, { requestId: rid() });
  db.getDb().prepare("UPDATE village_parcels SET seed = NULL WHERE scope = 'real' AND user_id = ?").run(u);
  village.init();
  const s = village.parcelSeed('real', u, 3, 3);
  assert.match(s, /^[0-9a-f]{32}$/);
  village.init();
  assert.strictEqual(village.parcelSeed('real', u, 3, 3), s);
});

test('version du barème : incrémentée seulement si la table change ; un chantier garde la version payée', () => {
  const v0 = village.catalog().find(c => c.id === 'maison').levelsVersion;
  const L = village.levels('maison').map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
  assert.strictEqual(village.saveLevels('maison', { levels: L, mode: 'on' }, { actor: 'test' }).levelsVersion, v0, 'même table : même version');
  const u = player();
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  const h = village.playerView(u).buildings.find(b => b.kind === 'house');
  const r = village.upgrade(u, { buildingId: h.id, requestId: rid() });
  const endsAt = r.result.work.endsAt;
  const row = () => db.getDb().prepare('SELECT * FROM village_buildings WHERE id = ?').get(h.id);
  assert.strictEqual(row().work_version, v0);
  // Le panel change la durée du niveau 2 pendant le chantier : nouvelle version, chantier inchangé.
  const L2 = L.map((x, i) => (i === 1 ? { ...x, durationSec: x.durationSec * 10 } : x));
  assert.strictEqual(village.saveLevels('maison', { levels: L2 }, { actor: 'test' }).levelsVersion, v0 + 1);
  assert.strictEqual(row().work_ends_ms, endsAt);
  assert.strictEqual(row().work_version, v0);
  clock = endsAt + 1000;
  assert.strictEqual(village.playerView(u).buildings.find(b => b.id === h.id).level, 2);
  assert.strictEqual(row().work_version, null);
  const done = db.getDb().prepare("SELECT payload FROM village_ops WHERE user_id = ? AND kind = 'upgrade_done'").get(u);
  assert.strictEqual(JSON.parse(done.payload).levelsVersion, v0);
  village.saveLevels('maison', { levels: L, mode: 'off' }, { actor: 'test' });
});
