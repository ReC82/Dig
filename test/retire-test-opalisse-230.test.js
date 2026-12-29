/**
 * #230 — l'individu d'essai Opalisse quitte l'espace du propriétaire : archivé une seule fois, rien n'est supprimé ni converti ; vrais Diglings,
 * autres comptes, espèce, vraie source (#225) et essais publics inchangés.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-retire-230-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');

const c = () => db.getDb(), DEC = creatures.OWNER_DECISIONS.filter(d => d.kind === 'retireTest230');
const newUser = name => Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
let serial = 0;
function own(u, speciesId, editionId, isTest) {
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), t = isTest ? 1 : 0, sp = creatures.species().find(s => s.id === speciesId);
  c().prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test)
    VALUES (?, 'real', ?, ?, ?, ?, 'admin', ?, ?, 'hatched', ?, ?)`).run(egg, t, editionId, speciesId, ++serial, u, u, uuid, t);
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', ?, ?, ?, ?, ?, ?, ?, 'f', ?, 'normal', ?, '{"active":[],"passive":[]}', 100, 100, ?)`).run(uuid, t, egg, editionId, speciesId, serial, u, u, sp.rarity, JSON.stringify(sp.stats), t);
  return { egg, uuid };
}
const row = uuid => c().prepare('SELECT * FROM creatures WHERE uuid = ?').get(uuid);
const seen = u => creatures.playerView(u).creatures.map(x => x.uuid).sort();
const dump = () => Object.fromEntries(['creatures', 'creature_eggs', 'creature_explorations', 'creature_explore_loot', 'inventory_stock', 'creature_species', 'creature_editions', 'creature_edition_channels', 'creature_settings', 'creature_explore_settings']
  .map(t => [t, c().prepare(`SELECT * FROM ${t}`).all()]));
let lody, other, trial, trialOther, realOpalisse, realOther;

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); require('../server/monuments').init(); require('../server/gemLedger').init();
  require('../server/village').init(); require('../server/iconStudio').init(); creatures.init(); explore.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  lody = newUser('lody'); other = newUser('autre230');
  assert.strictEqual(lody, 1);
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 230' });
  for (const r of creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind !== 'retireTest230'))) assert.ok(!r.error, JSON.stringify(r));
  trial = own(lody, 'opalisse', 'recette', true); trialOther = own(other, 'opalisse', 'recette', true);
  realOpalisse = own(lody, 'opalisse', 'cache_cristal_3', false); realOther = own(lody, 'mousselin', 'premiers_pas', false);
  // Une ancienne sortie récupérée (butin d'essai isolé) et une sortie en cours
  const trip = c().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, status, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, 1, 'lisiere', ?, ?, ?, 30, '{"bois":5}', '{}')`);
  const old = trip.run(crypto.randomUUID(), lody, trial.uuid, 'claimed', 1, 2).lastInsertRowid;
  c().prepare("INSERT INTO creature_explore_loot (user_id, exploration_id, item, qty, test, credited) VALUES (?, ?, 'bois', 5, 1, 0)").run(lody, old);
  trip.run(crypto.randomUUID(), lody, trial.uuid, 'away', Date.now(), Date.now() + 1e6);
});

test('décision : seul l\'individu d\'essai du compte vérifié est archivé, sans suppression ni butin converti', () => {
  assert.strictEqual(DEC.length, 1);
  assert.deepStrictEqual(seen(lody), [trial.uuid, realOpalisse.uuid, realOther.uuid].sort());
  const before = dump(), [r] = creatures.applyOwnerDecisions(DEC), after = dump();
  assert.deepStrictEqual(r.done, { eggs: [trial.egg], creatures: [trial.uuid], refundedFuel: 0, explorations: 1 });
  assert.deepStrictEqual(seen(lody), [realOpalisse.uuid, realOther.uuid].sort());
  assert.deepStrictEqual(seen(other), [trialOther.uuid], 'autre compte intact');
  assert.ok(row(trial.uuid).retired_at);
  // Seules différences : horodatage d'archivage de l'œuf et de l'individu, sortie en cours annulée
  const strip = d => ({ ...d,
    creatures: d.creatures.map(x => (x.uuid === trial.uuid ? { ...x, retired_at: null } : x)),
    creature_eggs: d.creature_eggs.map(x => (x.uuid === trial.egg ? { ...x, retired_at: null, retired_by: null } : x)),
    creature_explorations: d.creature_explorations.map(x => (x.creature_uuid === trial.uuid && x.status !== 'claimed' ? { ...x, status: 'away', cancelled_by: null } : x)) });
  assert.deepStrictEqual(strip(after), strip(before));
});

test('une seule fois : jamais rejouée, un essai réattribué au panel reste', () => {
  assert.deepStrictEqual(creatures.applyOwnerDecisions(DEC), []);
  const { egg } = creatures.grantOwnerTestEgg({ username: 'lody', confirm: 'REATTRIBUER' });
  assert.deepStrictEqual(creatures.applyOwnerDecisions(DEC), []);
  assert.ok(creatures.playerView(lody).eggs.some(e => e.uuid === egg.uuid));
});

test('compte non vérifié (autre pseudo) : rien n\'est archivé', () => {
  c().prepare("UPDATE users SET username = 'pas_lody' WHERE id = 1").run();
  const before = dump(), [r] = creatures.applyOwnerDecisions([{ ...DEC[0], id: 'essai-230-identite' }]);
  assert.deepStrictEqual(r.done, { eggs: [], creatures: [], refundedFuel: 0 });
  assert.deepStrictEqual(dump(), before);
  assert.strictEqual(c().prepare("SELECT outcome FROM admin_config_decisions WHERE id = 'essai-230-identite'").get().outcome, 'skipped');
  c().prepare("UPDATE users SET username = 'lody' WHERE id = 1").run();
});

test('espèce réelle : identité conservée, vraie source ouverte à tous, à découvrir comme les autres', () => {
  const sp = creatures.species().find(s => s.id === 'opalisse'), ed = creatures.editions().find(e => e.id === 'cache_cristal_3');
  assert.deepStrictEqual([sp.names.fr, sp.typeId, sp.rarity, sp.catalogStatus], ['Opalisse', 'cristal', 'rare', 'published']);
  assert.ok(sp.published.image && sp.published.eggImage);
  assert.deepStrictEqual([ed.speciesId, ed.status, ed.minDepth], ['opalisse', 'active', 250]);
  const nu = newUser('nouveau230'), cell = creatures.playerView(nu).bestiary.species.find(s => s.type?.id === 'cristal' && s.rarity === 'rare');
  assert.ok(cell && !cell.discovered && !cell.names && cell.sources.some(s => s.kind === 'hidden' && s.minDepth === 250));
});

test('essai public conservé, mais entrée neutre : l\'espèce ne s\'affiche qu\'une fois l\'essai ouvert', () => {
  assert.ok(creatures.playerView(other).animDemo);
  const js = fs.readFileSync(path.join(__dirname, '..', 'public/js/creatures.js'), 'utf8'), tile = js.slice(js.indexOf('function _animTile'), js.indexOf('const fill = () =>'));
  assert.match(tile, /sum\.append\(ava, el\('b', null, tr\('an_open'\)\)\)/);
  assert.doesNotMatch(tile, /ava\.appendChild|an_title/);
  for (const k of ['an_open', 'an_close']) assert.strictEqual(js.split(`${k}: '`).length - 1, 4, `${k} : FR/EN/NL/ES`);
});
