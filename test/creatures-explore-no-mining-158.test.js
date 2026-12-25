/**
 * #158 — Décision ferme du propriétaire du 25/12/2026 (commentaire 8068279053) : aucun Digling ne rapporte une ressource
 * obtenable au minage (pierre, charbon, minerais…). Base temporaire reproduisant la configuration ENREGISTRÉE en production
 * (Lisière bois + pierre, Vieille carrière pierre + charbon) : filtrage à la lecture (zones, aperçu des gains, objets
 * affichés), décision unique `issue158-no-mining-loot-2026-12-25` qui nettoie la configuration sans toucher aux autres
 * réglages, aux explorations engagées ni aux butins déjà enregistrés ; expéditions hivernales #168 intactes.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-explore-nomine-158-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db        = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');

const ID = 'issue158-no-mining-loot-2026-12-25';
const DEC = () => explore.OWNER_DECISIONS.filter(d => d.id === ID);
const N = (fr, en, nl, es) => ({ fr, en, nl, es });
// Forme exacte de la configuration de production du 25/12/2026 (avant correction)
const LEGACY = {
  test: { enabled: true, durationMinutes: 30, staminaCost: 30, staminaRegenPerHour: 60 },
  normal: { durationMinutes: 240, staminaCost: 40, staminaRegenPerHour: 10 },
  givre: { enabled: true, speciesId: 'givrelutin', durationMinutes: 15, staminaCost: 30, staminaRegenPerHour: 30, dailyMax: 2 },
  zones: [
    { id: 'lisiere', status: 'active', order: 1, icon: '🌲', image: '/assets/creatures/zones/v1/lisiere-640.webp', thumb: '/assets/creatures/zones/v1/lisiere-320.webp',
      names: N('Lisière des bois', 'Woodland edge', 'Bosrand', 'Linde del bosque'),
      descriptions: N('Des sous-bois calmes où ramasser du bois mort et quelques pierres.', 'Quiet undergrowth to gather dead wood and a few stones.',
        'Rustig kreupelhout om dood hout en wat stenen te verzamelen.', 'Sotobosque tranquilo para recoger leña y algunas piedras.'),
      rewards: [{ item: 'bois', min: 3, max: 6 }, { item: 'pierre', min: 0, max: 2 }] },
    { id: 'carriere', status: 'active', order: 2, icon: '⛰️', image: '/assets/creatures/zones/v1/carriere-640.webp', thumb: '/assets/creatures/zones/v1/carriere-320.webp',
      names: N('Vieille carrière', 'Old quarry', 'Oude groeve', 'Vieja cantera'), descriptions: N('Carrière.', 'Quarry.', 'Groeve.', 'Cantera.'),
      rewards: [{ item: 'pierre', min: 4, max: 8 }, { item: 'charbon', min: 1, max: 3 }] },
  ],
};
const stored = () => JSON.parse(db.getDb().prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get().data);

test.before(() => {
  db.initDb(); blockCatalog.init(); monuments.init(); creatures.init(); explore.init();
  db.getDb().prepare("UPDATE creature_explore_settings SET data = ?, updated_by = 'décision issue168-givre-expeditions-2026-12-25' WHERE id = 1").run(JSON.stringify(LEGACY));
  // Exploration de recette ENGAGÉE avant la correction (butin figé au départ, pierre comprise) et butin déjà isolé
  db.getDb().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params)
    VALUES ('00000000-0000-4000-8000-000000000001', 1, '00000000-0000-4000-8000-0000000000c1', 1, 'lisiere', 1, 2, 30, '{"bois":4,"pierre":1}', '{}')`).run();
  db.getDb().prepare("INSERT INTO creature_explore_loot (user_id, exploration_id, item, qty, test, credited) VALUES (1, 99, 'pierre', 2, 1, 0)").run();
});

test('lecture : aucune ressource minière proposée, même avant la décision (zones, aperçu, objets)', () => {
  const s = explore.settings();
  assert.deepStrictEqual(s.zones.map(z => [z.id, z.rewards.map(r => r.item)]), [['lisiere', ['bois']]], 'pierre retirée, carrière masquée');
  assert.deepStrictEqual(Object.keys(explore.itemInfo()).sort(), ['bois', 'eclat_etoile_noel', 'glace_antique'], 'aperçu des gains sans matériau minier');
  assert.deepStrictEqual(s.givre.zones.map(z => z.rewards[0].item), ['glace_antique', 'eclat_etoile_noel'], '#168 intact (ressources hors mine)');
  for (const z of [...s.zones, ...s.givre.zones]) for (const r of z.rewards) {
    assert.notStrictEqual(monuments.resources().get(r.item)?.source, 'mining', `${z.id} : ${r.item}`);
  }
});

test('décision unique : configuration nettoyée, autres réglages intacts, rien de rétroactif', () => {
  const r = explore.applyOwnerDecisions(DEC());
  assert.deepStrictEqual(r.map(x => x.id), [ID]);
  const d = stored();
  assert.deepStrictEqual(d.zones.map(z => [z.id, z.rewards]), [['lisiere', [{ item: 'bois', min: 3, max: 6 }]]]);
  assert.strictEqual(d.zones[0].descriptions.fr, 'Des sous-bois calmes où ramasser du bois mort.');
  assert.ok(!/pierre|stone|steen|piedra/i.test(JSON.stringify(d.zones[0].descriptions)), 'texte de la Lisière sans pierres');
  assert.deepStrictEqual([d.test, d.normal, d.givre], [LEGACY.test, LEGACY.normal, LEGACY.givre], 'recette, barème normal et Niviko inchangés');
  assert.strictEqual(explore.settings().test.enabled, true, 'recette toujours ouverte (aucun reset)');
  // Exploration engagée et butin isolé : intacts
  assert.strictEqual(db.getDb().prepare("SELECT loot FROM creature_explorations WHERE zone_id = 'lisiere'").get().loot, '{"bois":4,"pierre":1}');
  assert.strictEqual(db.getDb().prepare("SELECT SUM(qty) n FROM creature_explore_loot WHERE item = 'pierre'").get().n, 2);
  const row = db.getDb().prepare('SELECT * FROM admin_config_decisions WHERE id = ?').get(ID);
  assert.deepStrictEqual([row.config_key, row.outcome], ['creature_explore_zones', 'applied']);
  assert.ok(db.getDb().prepare("SELECT COUNT(*) n FROM creature_audit WHERE action = 'explore_settings' AND actor = ?").get(`décision ${ID}`).n === 1);
  // Jamais rejouée ; rejouée de force après suppression de la ligne : rien à changer
  assert.deepStrictEqual(explore.applyOwnerDecisions(DEC()), []);
  db.getDb().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(ID);
  assert.match(JSON.stringify(explore.applyOwnerDecisions(DEC())[0].done), /inchangées/);
});

test('garde-fou de configuration : la pierre ne peut pas revenir par le panel', () => {
  assert.throws(() => explore.updateSettings({ zones: [{ id: 'lisiere', rewards: [{ item: 'bois', min: 1, max: 2 }, { item: 'pierre', min: 1, max: 1 }] }] }),
    e => e.code === 'mining_item');
  assert.throws(() => explore.updateSettings({ zones: [{ id: 'carriere', names: { fr: 'Carrière' }, rewards: [{ item: 'charbon', min: 1, max: 3 }] }] }),
    e => e.code === 'mining_item');
  // Une ressource minière injectée directement en base n'est jamais proposée ni tirée
  const d = stored();
  d.zones[0].rewards.push({ item: 'minerai_fer', min: 5, max: 5 });
  db.getDb().prepare('UPDATE creature_explore_settings SET data = ? WHERE id = 1').run(JSON.stringify(d));
  const z = explore.settings().zones[0];
  assert.deepStrictEqual(z.rewards.map(r => r.item), ['bois']);
  assert.deepStrictEqual(Object.keys(explore.rollLoot(z, n => n - 1)), ['bois']);
});
