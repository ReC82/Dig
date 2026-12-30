/**
 * #158 — Expéditions PUBLIQUES de 2 h (GO conditionnel du propriétaire du 25/12/2026, commentaire 8075943383) et cumul de
 * recette clarifié.
 *
 * Base temporaire reproduisant la configuration ENREGISTRÉE en production après la correction « sans mine » (recette ouverte,
 * Niviko #168 ouvert, Lisière bois 3–6, barème normal 240 min inactif) :
 *   - fermé avant la décision (explore_soon) ; ouverture du panel = GO + note ;
 *   - décision unique `issue158-public-open-2026-12-25` : 120 min, ⚡40, +20/h, Lisière bois 4–8 ; jamais rejouée ; un OFF
 *     du panel n'est jamais annulé ;
 *   - départ public : stamina débitée, une sortie à la fois, F5 = même départ ; retour après 2 h ; butin réel crédité UNE
 *     seule fois dans l'inventaire (même clé = même réponse, autre clé = rien, registre credited = 1) ;
 *   - garde-fou : un butin figé contenant une ressource du minage n'entre jamais dans l'inventaire réel ;
 *   - recette (Opalisse) : 30 min, butin isolé non crédité ; cumul séparé « ressources actuelles » / « anciennes ressources
 *     de mine » ; dernier butin visible pendant une nouvelle sortie ; Niviko garde son monde exclusif, en plus des expéditions ordinaires (#229).
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-explore-public-158-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');

const H = 3_600_000, MIN = 60_000;
const ID = 'issue158-public-open-2026-12-25';
const DEC = () => explore.OWNER_DECISIONS.filter(d => d.id === ID);
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const stock = (uid, it) => db.getDb().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const realNow = Date.now;
let offset = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };
const N = (fr, en, nl, es) => ({ fr, en, nl, es });
const STORED = {
  test: { enabled: true, durationMinutes: 30, staminaCost: 30, staminaRegenPerHour: 60 },
  normal: { durationMinutes: 240, staminaCost: 40, staminaRegenPerHour: 10 },
  givre: { enabled: true, speciesId: 'givrelutin', durationMinutes: 15, staminaCost: 30, staminaRegenPerHour: 30, dailyMax: 2 },
  zones: [{ id: 'lisiere', status: 'active', order: 1, icon: '🌲', image: '/assets/creatures/zones/v1/lisiere-640.webp', thumb: '/assets/creatures/zones/v1/lisiere-320.webp',
    names: N('Lisière des bois', 'Woodland edge', 'Bosrand', 'Linde del bosque'),
    descriptions: N('Des sous-bois calmes où ramasser du bois mort.', 'Quiet undergrowth to gather dead wood.', 'Rustig kreupelhout om dood hout te verzamelen.', 'Sotobosque tranquilo para recoger leña.'),
    rewards: [{ item: 'bois', min: 3, max: 6 }] }],
};

let pub = null, pubCr = null, tester = null, testCr = null, niviko = null;
function newUser(name) {
  return Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
}
function newCreature(u, { test: isTest = false, species = 'taupyre' } = {}) {
  const e = { uuid: crypto.randomUUID() };   // œuf d'origine fictif : seule la créature éclose compte ici
  const cu = crypto.randomUUID();
  db.getDb().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, e.uuid, species, u, u, isTest ? 1 : 0);
  return cu;
}
const state = (u, cu) => explore.creatureState({ uuid: cu }, u);

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); creatures.init(); explore.init();
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'test #158' });   // inventaire public (comme en production)
  db.getDb().prepare("UPDATE creature_explore_settings SET data = ?, updated_by = 'décision issue158-no-mining-loot-2026-12-25' WHERE id = 1").run(JSON.stringify(STORED));
  pub = newUser('pub158'); pubCr = newCreature(pub);
  tester = newUser('recette158'); testCr = newCreature(tester, { test: true, species: 'opalisse' });
  niviko = newCreature(newUser('niv158'), { species: 'givrelutin' });
});
test.after(() => { Date.now = realNow; });

test('fermé avant la décision ; ouverture du panel verrouillée (GO + note)', () => {
  assert.strictEqual(explore.settings().normal.enabled, false);
  assert.strictEqual(state(pub, pubCr), null, 'aucune expédition proposée');
  err(() => explore.depart(pub, { creatureUuid: pubCr, zoneId: 'lisiere', requestId: rid() }), 'explore_soon');
  err(() => explore.updateSettings({ normal: { enabled: true } }), 'go_required');
  err(() => explore.updateSettings({ normal: { enabled: true }, go: 'GO' }), 'note_required');
  assert.strictEqual(explore.settings().normal.enabled, false);
});

test('décision unique : 2 h, ⚡40, +20/h, Lisière bois 4–8 ; jamais rejouée', () => {
  const r = explore.applyOwnerDecisions(DEC());
  assert.deepStrictEqual(r.map(x => x.id), [ID]);
  const s = explore.settings();
  assert.deepStrictEqual(s.normal, { enabled: true, durationMinutes: 120, staminaCost: 40, staminaRegenPerHour: 20 });
  assert.deepStrictEqual(s.zones.map(z => [z.id, z.rewards]), [['lisiere', [{ item: 'bois', min: 4, max: 8 }]]]);
  assert.deepStrictEqual([s.test.enabled, s.test.durationMinutes, s.test.staminaCost], [true, 30, 30], 'recette Opalisse inchangée');
  assert.deepStrictEqual([s.givre.enabled, s.givre.durationMinutes, s.givre.dailyMax], [true, 15, 2], 'Niviko #168 inchangé');
  assert.deepStrictEqual(explore.applyOwnerDecisions(DEC()), [], 'jamais rejouée');
  const row = db.getDb().prepare('SELECT config_key, outcome FROM admin_config_decisions WHERE id = ?').get(ID);
  assert.deepStrictEqual([row.config_key, row.outcome], ['creature_explore_normal', 'applied']);
});

test('départ public → retour 2 h → butin réel crédité UNE seule fois', () => {
  let x = state(pub, pubCr);
  assert.deepStrictEqual([x.mode, x.stamina, x.rules.durationMinutes, x.rules.staminaCost, x.zones.map(z => z.id), x.testLoot], ['normal', 100, 120, 40, ['lisiere'], null]);
  assert.ok(!x.zones.some(z => z.rewards.some(r => r.item !== 'bois')), 'aucune ressource minière proposée');
  const before = stock(pub, 'bois');
  const k = rid();
  const d = explore.depart(pub, { creatureUuid: pubCr, zoneId: 'lisiere', requestId: k }, { rand: n => n - 1 });   // tirage max : 8
  assert.strictEqual(explore.depart(pub, { creatureUuid: pubCr, zoneId: 'lisiere', requestId: k }).duplicate, true, 'F5 : même départ');
  err(() => explore.depart(pub, { creatureUuid: pubCr, zoneId: 'lisiere', requestId: rid() }), 'already_away');
  assert.strictEqual(Date.parse(d.result.endsAt) - Date.now() <= 120 * MIN, true);
  x = state(pub, pubCr);
  assert.deepStrictEqual([x.stamina, x.current.phase, x.current.loot], [60, 'depart', undefined]);
  travel(117 * MIN);   // Feu niveau 1 : 2 h / 1,025 = 117 min 4 s (#254)
  err(() => explore.claim(pub, { creatureUuid: pubCr, requestId: rid() }), 'not_back');
  travel(5000);
  const ck = rid();
  const c1 = explore.claim(pub, { creatureUuid: pubCr, requestId: ck });
  assert.deepStrictEqual([c1.duplicate, c1.result.test, c1.result.credited, c1.result.loot], [false, false, true, { bois: 8 }]);
  assert.strictEqual(stock(pub, 'bois'), before + 8, 'inventaire réel crédité');
  // Deux appareils / F5 : même clé = même réponse, autre clé = rien ; aucun double crédit
  assert.deepStrictEqual(explore.claim(pub, { creatureUuid: pubCr, requestId: ck }).result, c1.result);
  err(() => explore.claim(pub, { creatureUuid: pubCr, requestId: rid() }), 'nothing_to_claim');
  assert.strictEqual(stock(pub, 'bois'), before + 8, 'jamais crédité deux fois');
  assert.deepStrictEqual(db.getDb().prepare('SELECT item, qty, test, credited FROM creature_explore_loot WHERE user_id = ?').all(pub).map(r => ({ ...r })),
    [{ item: 'bois', qty: 8, test: 0, credited: 1 }]);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM inventory_ledger WHERE user_id = ? AND kind = 'exploration'").get(pub).n, 1);
  // Visible dans l'inventaire avec son nom et son icône IA (ressource hors mine)
  const inv = monuments.playerView(pub).stock.find(i => i.item === 'bois');
  assert.ok(inv && inv.qty === before + 8 && inv.image === '/assets/creatures/resources/v1/bois-128.webp' && inv.names.fr === 'Bois', JSON.stringify(inv));
  // Repos : 60 → +20/h ; repartir tout de suite (60 ≥ 40), puis fatigué à 20
  explore.depart(pub, { creatureUuid: pubCr, zoneId: 'lisiere', requestId: rid() });
  assert.strictEqual(state(pub, pubCr).stamina, 20);
  assert.deepStrictEqual(state(pub, pubCr).last.loot, { bois: 8 }, 'dernier butin visible pendant la nouvelle sortie');
  travel(117 * MIN + 5000);   // rentré à l'instant (#254)
  explore.claim(pub, { creatureUuid: pubCr, requestId: rid() });
  err(() => explore.depart(pub, { creatureUuid: pubCr, zoneId: 'lisiere', requestId: rid() }), 'tired');
  travel(H);
  assert.strictEqual(state(pub, pubCr).stamina, 40, '+20 par heure à la maison');
});

test('garde-fou : une ressource du minage figée au départ n\'entre jamais dans l\'inventaire réel', () => {
  const u = newUser('legacy158'), cu = newCreature(u);
  const pierre = stock(u, 'pierre'), bois = stock(u, 'bois');
  const now = Date.now();
  db.getDb().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params)
    VALUES (?, ?, ?, 0, 'lisiere', ?, ?, 40, '{"bois":2,"pierre":5,"charbon":1}', '{"mode":"normal"}')`).run(crypto.randomUUID(), u, cu, now - 3 * H, now - H);
  const c = explore.claim(u, { creatureUuid: cu, requestId: rid() });
  assert.deepStrictEqual(c.result.loot, { bois: 2 });
  assert.deepStrictEqual([stock(u, 'pierre'), stock(u, 'bois')], [pierre, bois + 2]);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM creature_explore_loot WHERE user_id = ? AND item != 'bois'").get(u).n, 0);
  err(() => explore.updateSettings({ zones: [{ ...STORED.zones[0], rewards: [{ item: 'pierre', min: 1, max: 2 }] }] }), 'mining_item');
});

test('recette : 30 min isolée, cumul séparé (actuel / anciennes ressources de mine), Niviko part aussi en ordinaire (#229)', () => {
  // Butin de recette historique (avant la correction du 25/12) : pierre ×3 + bois ×14, jamais crédité
  db.getDb().prepare("INSERT INTO creature_explore_loot (user_id, exploration_id, item, qty, test, credited) VALUES (?, 9001, 'bois', 14, 1, 0), (?, 9001, 'pierre', 3, 1, 0)").run(tester, tester);
  const before = { bois: stock(tester, 'bois'), pierre: stock(tester, 'pierre') };
  let x = state(tester, testCr);
  assert.deepStrictEqual([x.mode, x.rules.durationMinutes, x.testLoot, x.testLootLegacy], ['test', 30, { bois: 14 }, { pierre: 3 }]);
  explore.depart(tester, { creatureUuid: testCr, zoneId: 'lisiere', requestId: rid() }, { rand: () => 2 });
  travel(31 * MIN);
  const c = explore.claim(tester, { creatureUuid: testCr, requestId: rid() });
  assert.deepStrictEqual([c.result.test, c.result.credited, c.result.loot], [true, false, { bois: 6 }]);
  x = state(tester, testCr);
  assert.deepStrictEqual([x.last.loot, x.last.legacy, x.testLoot, x.testLootLegacy], [{ bois: 6 }, [], { bois: 20 }, { pierre: 3 }], 'dernier butin / cumul / anciennes');
  assert.deepStrictEqual({ bois: stock(tester, 'bois'), pierre: stock(tester, 'pierre') }, before, 'recette jamais créditée');
  assert.deepStrictEqual(explore.splitLegacy({ bois: 1, pierre: 2, charbon: 3, glace_antique: 1 }), { current: { bois: 1, glace_antique: 1 }, legacy: { pierre: 2, charbon: 3 } });
  const nv = explore.creatureState({ uuid: niviko }, null);
  assert.deepStrictEqual([nv.mode, nv.rules.durationMinutes, nv.zones.map(z => z.id), nv.world.rules.durationMinutes, nv.world.zones.map(z => z.id)], ['normal', 120, ['lisiere'], 15, ['grotte_givre', 'clairiere_etoiles']]);
});

test('OFF du panel : plus de départ, butin en route récupérable, décision jamais réappliquée', () => {
  const u = newUser('off158'), cu = newCreature(u);
  explore.depart(u, { creatureUuid: cu, zoneId: 'lisiere', requestId: rid() });
  explore.updateSettings({ normal: { enabled: false } }, { actor: 'admin' });
  assert.strictEqual(state(pub, pubCr), null);
  err(() => explore.depart(pub, { creatureUuid: pubCr, zoneId: 'lisiere', requestId: rid() }), 'explore_soon');
  travel(121 * MIN);
  const b = stock(u, 'bois');
  const c = explore.claim(u, { creatureUuid: cu, requestId: rid() });
  assert.strictEqual(stock(u, 'bois'), b + c.result.loot.bois, 'butin en route récupéré malgré le OFF');
  db.getDb().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(ID);
  const again = explore.applyOwnerDecisions(DEC());
  assert.match(JSON.stringify(again[0].done), /réglé dans le panel/);
  assert.strictEqual(explore.settings().normal.enabled, false, 'OFF du panel respecté');
});
