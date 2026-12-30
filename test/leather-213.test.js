/**
 * #213 — Maroquinerie et sacoches : construction (place, débit), fabrication (débit unique, attente, récupération unique, rejeu, deux appareils),
 * port par un seul Digling, bonus de bois exactement une fois et figé au départ, jamais dans un monde exclusif, pour la recette ou une sortie déjà partie,
 * butin de base intact, réglages, arrêt d'urgence, créature retirée, saison, décision unique, textes et visuels.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-leather-213-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const leather = require('../server/leather');
const Assets = require('../public/js/villageAssets');

const MIN = 60_000, ITEM = 'sacoche_recolte', PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now;
let offset = 0, seq = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };
const stock = u => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(u).map(r => [r.item, r.qty]));
const RICH = { bois: 40, roseau: 10, pierre: 60 };
function player({ mats = RICH, coins = 50_000, workshop = true } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`m213_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(u, 'maison', 12, 4, 4); if (workshop) b.run(u, leather.TYPE, 16, 2, 2);
  return u;
}
function digling(u, species = 'mousselin', isTest = false) {
  const cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), species, u, u, isTest ? 1 : 0);
  return cu;
}
const start = (u, body = {}) => leather.start(u, { item: ITEM, requestId: rid(), ...body });
const collect = (u, body = {}) => leather.collect(u, { requestId: rid(), ...body });
const make = (u, n = 1) => { for (let i = 0; i < n; i++) { start(u); travel(21 * MIN); collect(u); } };
const wear = (u, cu, item = ITEM, body = {}) => leather.equip(u, { creatureUuid: cu, item, requestId: rid(), ...body });
const counts = u => leather.counts(u)[ITEM];
const rest = cu => c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu);
const depart = (u, cu, zoneId = 'lisiere') => { rest(cu); return explore.depart(u, { creatureUuid: cu, zoneId, requestId: rid() }, { rand: () => 0 }); };
const claim = (u, cu, requestId = rid()) => explore.claim(u, { creatureUuid: cu, requestId }).result;
const trip = (u, cu, zoneId) => { depart(u, cu, zoneId); travel(31 * MIN); return claim(u, cu); };
const gearRows = u => c().prepare('SELECT id, item, creature_uuid FROM leather_gear WHERE user_id = ? ORDER BY id').all(u);
/** Un refus ne modifie rien : inventaire, monnaies, fabrications, sacoches, journal. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([stock(u), db.getUserSave(u).data, gearRows(u), ...['leather_crafts', 'leather_gear_log', 'village_buildings'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); creatures.init(); explore.init();
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #213' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true }, givre: { enabled: true }, forage: { enabled: true }, go: 'GO', note: 'test #213' });
  // Barème de production (#170, #205) : trouvailles naturelles publiques, expéditions de 30 min
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z';
  c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205')); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
});
test.after(() => { Date.now = realNow; });

test('fermée : rien à construire ni à fabriquer ; décision appliquée une fois, un OFF du panel jamais rejoué', () => {
  const u = player({ workshop: false });
  const card = () => village.playerView(u).catalog.find(x => x.id === leather.TYPE);
  assert.strictEqual(card().status, 'soon');
  assert.strictEqual(village.playerView(u).leather, null);
  refused(u, () => village.build(u, { type: leather.TYPE, x: 16, y: 12, requestId: rid() }), 'unavailable');
  refused(u, () => start(u), 'preview_off');
  assert.strictEqual(leather.applyOwnerDecisions()[0].done.leather, 'public');
  assert.strictEqual(card().status, 'active');
  assert.deepStrictEqual(leather.applyOwnerDecisions(), []);
  previews.updateSettings('leather', { mode: 'off' });
  assert.deepStrictEqual(leather.applyOwnerDecisions(), []);
  assert.strictEqual(leather.isPublic(), false);
  // Même sans trace de la décision, un drapeau déjà touché au panel n'est pas rouvert
  assert.match(leather.applyOwnerDecisions([{ id: 'test213-panel', note: 'x' }])[0].done.leather, /^inchangé/);
  previews.updateSettings('leather', { mode: 'public', go: 'GO', note: 'test #213' });
});

test('construction : coût affiché débité une fois ; sans place ou sans ressources, aucun débit', () => {
  const u = player({ workshop: false }), id = rid(), before = stock(u);
  village.build(u, { type: leather.TYPE, x: 16, y: 12, requestId: id });
  assert.strictEqual(village.build(u, { type: leather.TYPE, x: 16, y: 12, requestId: id }).duplicate, true);
  assert.deepStrictEqual([before.pierre - stock(u).pierre, before.bois - stock(u).bois, JSON.parse(db.getUserSave(u).data).coinsCents], [20, 6, 46_000 * 100]);
  refused(u, () => village.build(u, { type: leather.TYPE, x: 18, y: 12, requestId: rid() }), 'max_count');
  const poor = player({ workshop: false, mats: { bois: 5, pierre: 20 } });
  refused(poor, () => village.build(poor, { type: leather.TYPE, x: 16, y: 12, requestId: rid() }), 'missing');
  const full = player({ workshop: false });
  refused(full, () => village.build(full, { type: leather.TYPE, x: 12, y: 12, requestId: rid() }), 'collision');
  // Ni planche, ni lingot, ni autre atelier : tout vient du minage et des expéditions
  const it = village.catalog().find(x => x.id === leather.TYPE);
  assert.deepStrictEqual([it.w, it.h, it.maxCount, Object.keys(it.recipe.materials).sort(), it.recipe.gems, it.recipe.fragments], [2, 2, 1, ['bois', 'pierre'], 0, 0]);
});

test('fabrication : débit unique, attente du serveur, récupération unique, un seul ouvrage, rejeu et deux appareils', () => {
  const none = player({ workshop: false }); refused(none, () => start(none), 'leather_required');
  const poor = player({ mats: { bois: 6, roseau: 2 } }); refused(poor, () => start(poor), 'missing');
  const u = player(), id = rid(), before = stock(u);
  refused(u, () => start(u, { version: 0 }), 'recipe_changed');   // écran resté ouvert sur l'ancien coût (2 roseaux)
  refused(u, () => start(u, { item: 'sac_magique' }), 'bad_item'); refused(u, () => collect(u), 'leather_empty');
  start(u, { requestId: id }); assert.strictEqual(start(u, { requestId: id }).duplicate, true);
  assert.deepStrictEqual([before.bois - stock(u).bois, before.roseau - stock(u).roseau], [6, 3]);
  refused(u, () => start(u), 'leather_busy');
  travel(19 * MIN); refused(u, () => collect(u), 'leather_wait'); assert.strictEqual(counts(u).owned, 0);
  // Barème changé pendant la fabrication : l'ouvrage en cours garde sa durée
  leather.updateSettings({ recipes: { [ITEM]: { minutes: 40 } } }); travel(2 * MIN);
  const k = rid(); assert.strictEqual(collect(u, { requestId: k }).duplicate, false); assert.strictEqual(collect(u, { requestId: k }).duplicate, true);
  refused(u, () => collect(u), 'leather_empty');
  assert.deepStrictEqual(counts(u), { owned: 1, free: 1 });
  leather.updateSettings({ recipes: { [ITEM]: { minutes: 20 } } });
});

test('ancien ouvrage à 2 roseaux : récupéré tel quel, sans complément ; le réglage du panel garde une version croissante', () => {
  const u = player({ mats: { bois: 1 } }), now = Date.now();
  c().prepare('INSERT INTO leather_crafts (user_id, item, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, 0, ?, ?)').run(u, ITEM, '{"bois":6,"roseau":2}', now - 20 * MIN, now - 1);
  const before = stock(u); collect(u);
  assert.deepStrictEqual([stock(u), counts(u)], [before, { owned: 1, free: 1 }]);
  c().prepare('DELETE FROM leather_settings').run();
  assert.deepStrictEqual([leather.settings().version, leather.settings().recipes[ITEM].materials], [1, { bois: 6, roseau: 3 }]);
  leather.updateSettings({ recipes: { [ITEM]: { materials: { roseau: 4 } } } }); assert.strictEqual(leather.settings().version, 2);
  leather.updateSettings({ recipes: { [ITEM]: { materials: { roseau: 3 } } } }); assert.strictEqual(leather.settings().version, 3);
});

test('source des roseaux : Rives du lac, tous les régimes (#253 : ils se transportent) ; rien si les expéditions sont fermées', () => {
  const u = player(), src = () => village.playerView(u).leather.sources;
  assert.deepStrictEqual(src().roseau.map(z => [z.id, z.diets.map(d => d.id)]), [['rives_lac', ['herbivore', 'carnivore', 'omnivore']]]);
  assert.deepStrictEqual(Object.keys(src()).sort(), ['cuir', 'roseau', 'soie'], '#256 : chaque ingrédient naturel des douze modèles a une source ouverte');
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(src().roseau[0].names[l] && src().roseau[0].diets.every(d => d.names[l]), l);
  explore.updateSettings({ normal: { enabled: false } }); assert.deepStrictEqual(src(), {});
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test #213' });
});

test('port : une sacoche = un seul Digling ; retrait, remise, deux appareils, sans dédoublement ni perte', () => {
  const u = player(), a = digling(u), b = digling(u, 'lithor'), other = player(), foreign = digling(other);
  refused(u, () => wear(u, a), 'gear_none');
  make(u);
  const k = rid(); wear(u, a, ITEM, { requestId: k }); assert.strictEqual(wear(u, a, ITEM, { requestId: k }).duplicate, true);
  refused(u, () => wear(u, a), 'gear_same');
  refused(u, () => wear(u, b), 'gear_none');                     // second appareil : la même sacoche sur un autre Digling
  refused(u, () => wear(u, foreign), 'not_found'); refused(other, () => wear(other, foreign), 'gear_none');
  assert.deepStrictEqual(counts(u), { owned: 1, free: 0 });
  wear(u, a, null); refused(u, () => wear(u, a, null), 'gear_none'); wear(u, b);
  assert.deepStrictEqual(gearRows(u).map(r => r.creature_uuid), [b]);
  assert.deepStrictEqual(c().prepare('SELECT kind FROM leather_gear_log WHERE user_id = ? ORDER BY id').all(u).map(r => r.kind), ['craft', 'equip', 'unequip', 'equip']);
  make(u); wear(u, a);
  assert.deepStrictEqual(gearRows(u).map(r => r.creature_uuid), [b, a], 'deux sacoches, deux Diglings');
  // La base elle-même refuse le doublon, le changement de propriétaire et la suppression
  assert.throws(() => c().prepare('UPDATE leather_gear SET creature_uuid = ? WHERE user_id = ?').run(a, u), /UNIQUE/);
  assert.throws(() => c().prepare('UPDATE leather_gear SET user_id = ? WHERE user_id = ?').run(other, u), /propriétaire/);
  assert.throws(() => c().prepare('DELETE FROM leather_gear WHERE user_id = ?').run(u), /conservés/);
});

test('expédition : +1 bois exactement, butin de base et trouvailles identiques, figé au départ', () => {
  const u = player(), a = digling(u), b = digling(u); make(u);
  for (const zone of ['lisiere', 'rives_lac']) {
    const bare = trip(u, a, zone); wear(u, a);
    const before = stock(u), got = trip(u, a, zone); wear(u, a, null);
    assert.deepStrictEqual(got.loot, { ...bare.loot, bois: bare.loot.bois + 1 }, zone);
    assert.deepStrictEqual([bare.gear, got.gear], [undefined, [{ item: ITEM, bonus: { bois: 1 } }]]);
    for (const [i, q] of Object.entries(got.loot)) assert.strictEqual(stock(u)[i] - (before[i] ?? 0), q, i);
  }
  // Sortie partie SANS sacoche : rien ne peut être ajouté après coup
  depart(u, a); refused(u, () => wear(u, a), 'gear_away'); travel(31 * MIN);
  wear(u, a);   // rentré, butin pas encore récupéré : l'échange est permis, sans effet sur cette sortie
  assert.deepStrictEqual([claim(u, a).gear, explore.creatureState({ uuid: a }, u).last.gear], [undefined, undefined]);
  // Sortie partie AVEC : ni retrait en route, ni échange, ni changement du barème ; F5 = un seul crédit
  depart(u, a); refused(u, () => wear(u, a, null), 'gear_away'); refused(u, () => wear(u, b), 'gear_none');
  leather.updateSettings({ recipes: { [ITEM]: { qty: 5 } } });
  assert.deepStrictEqual(explore.creatureState({ uuid: a }, u).current.gear, [{ item: ITEM, bonus: { bois: 1 } }]);
  assert.strictEqual(explore.creatureState({ uuid: a }, u).current.loot, undefined, 'butin toujours caché');
  travel(31 * MIN); const k = rid(), w = stock(u).bois, r = claim(u, a, k);
  assert.deepStrictEqual([r.loot.bois, explore.claim(u, { creatureUuid: a, requestId: k }).duplicate, stock(u).bois - w], [3, true, 3]);
  leather.updateSettings({ recipes: { [ITEM]: { qty: 1 } } });
  assert.strictEqual(explore.creatureState({ uuid: a }, u).stamina, 90, 'même coût en stamina qu\'une sortie sans sacoche');
});

test('jamais une créature de recette : pas d\'emplacement, pas de bonus', () => {
  const u = player(); make(u);
  for (const cu of [digling(u, 'opalisse', true)]) {
    assert.strictEqual(leather.slotOf(cu), null);
    refused(u, () => wear(u, cu), 'gear_unfit');
    // Même une ligne forcée en base ne donne rien à une sortie de recette
    c().prepare('UPDATE leather_gear SET creature_uuid = ? WHERE user_id = ?').run(cu, u);
    const zone = explore.creatureState({ uuid: cu }, u).zones[0].id; depart(u, cu, zone);
    const e = c().prepare("SELECT params FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(cu);
    assert.ok(!/gear/.test(e.params), e.params);
    c().prepare('UPDATE leather_gear SET creature_uuid = NULL WHERE user_id = ?').run(u);
  }
});

test('rendement : quantité garantie ajoutée après les pourcentages, jamais multipliée', () => {
  const S = { id: ITEM, pct: 0, flat: { bois: 1 } };
  assert.deepStrictEqual(explore.applyYield({ bois: 3, pierre: 2 }, [{ id: 'niveau', pct: 100 }, S]), { bois: 7, pierre: 4 });
  assert.deepStrictEqual(explore.applyYield({ pierre: 1 }, [S]), { pierre: 1, bois: 1 });
  for (const q of [0, -1, 1.5]) assert.throws(() => explore.applyYield({ bois: 1 }, [{ ...S, flat: { bois: q } }]), RangeError);
  assert.throws(() => explore.applyYield({ bois: 1 }, [S, S]), RangeError);
});

test('arrêt d\'urgence : ni bonus nouveau, ni fabrication, ni port ; tout est conservé et le retrait reste possible', () => {
  const u = player(), a = digling(u), b = digling(u); make(u, 2); wear(u, a); wear(u, b); depart(u, a); start(u);
  previews.updateSettings('leather', { mode: 'off' });
  assert.deepStrictEqual(trip(u, b).gear, undefined);
  assert.deepStrictEqual(claim(u, a).gear, [{ item: ITEM, bonus: { bois: 1 } }], 'sortie déjà partie : bonus tenu');
  refused(u, () => collect(u), 'preview_off');
  wear(u, a, null); refused(u, () => wear(u, a), 'preview_off');
  assert.strictEqual(leather.creaturesView(u).open, false);
  previews.updateSettings('leather', { mode: 'public', go: 'GO', note: 'test #213' });
  collect(u); assert.deepStrictEqual(counts(u), { owned: 3, free: 2 });
});

test('recette suspendue si l\'effet annoncé n\'existe pas : pause, bonus nul ou expéditions ordinaires fermées', () => {
  const u = player(), item = () => village.playerView(u).leather.items[0];
  const off = (set, back) => { set(); assert.strictEqual(item().enabled, false); refused(u, () => start(u), 'recipe_off'); back(); assert.strictEqual(item().enabled, true); };
  const R = x => () => leather.updateSettings({ recipes: { [ITEM]: x } });
  off(R({ enabled: false }), R({ enabled: true }));
  off(R({ qty: 0 }), R({ qty: 1 }));
  off(() => explore.updateSettings({ normal: { enabled: false } }), () => explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test #213' }));
  for (const x of [{ minutes: 0 }, { minutes: 2000 }, { qty: 6 }, { qty: -1 }, { chance: 101 }, { load: 11 }, { tier: 4 }, { materials: { bois: 0 } }, { materials: { bois: 1.5 } }, { enabled: 'oui' }]) err(R(x), 'bad_setting');
  for (const x of [{ bonus: { bois: 1 } }, { materials: { diamant: 1 } }, { materials: { planche_bois: 1 } }]) err(R(x), 'bad_recipe');
  err(() => leather.updateSettings({ recipes: { autre: {} } }), 'bad_item');
});

test('vues : fiche, atelier, panel ; créature retirée du jeu = sacoche rendue ; changement de saison sans effet', () => {
  const u = player(), a = digling(u); make(u); wear(u, a);
  const v = creatures.playerView(u), cr = v.creatures.find(x => x.uuid === a);
  assert.deepStrictEqual([cr.gear, v.gear.open, v.gear.built, v.gear.items[0].owned, v.gear.items[0].free, v.gear.items[0].bonus], [{ item: ITEM, slots: [ITEM, null] }, true, true, 1, 0, { bois: 1 }]);
  const w = village.playerView(u);
  assert.deepStrictEqual([w.leather.items[0].owned, w.leather.job, w.modes.leather, w.resources.roseau.names.fr], [1, null, 'beta', 'Roseaux']);
  assert.ok(leather.adminView().recent.some(r => r.kind === 'equip'));
  assert.ok(!Object.values(c().prepare("SELECT sql FROM sqlite_master WHERE name LIKE 'leather_%'").all()).some(r => /season/.test(r.sql)), 'rien n\'est lié à une saison');
  explore.retireForCreature(a);
  assert.deepStrictEqual(counts(u), { owned: 1, free: 1 });
});

test('textes FR/EN/NL/ES et visuels présents', () => {
  const files = [...Assets.BUILDING_SIZES.map(s => Assets.buildingUrl('leather-1', s).split('?')[0]), leather.ITEMS[0].image, leather.ITEMS[0].image.replace('-256', '-128')];
  for (const f of files) assert.ok(fs.statSync(path.join(PUB, f)).size < 120_000, f);
  assert.strictEqual(Assets.buildingFor ? Assets.buildingFor('leather', 1).file : 'leather-1', 'leather-1');
  assert.deepStrictEqual(Object.keys(village.catalog().find(x => x.id === leather.TYPE).names), ['fr', 'en', 'nl', 'es']);
  for (const [f, re, n] of [['js/village.js', /mq_off: .*mq_help: .*e_leather_required: /g, 4], ['js/creatures.js', /e_gear_full: .*e_gear_away: /g, 5]]) assert.strictEqual(fs.readFileSync(path.join(PUB, f), 'utf8').match(re).length, n, f);
});
