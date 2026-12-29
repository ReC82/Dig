/**
 * #226 — provenances de l'inventaire : classement lu dans les vraies tables (blocs, lieux, cultures, ateliers), objets à plusieurs
 * provenances comptés une seule fois, rien ne disparaît, clés et sacoches en lecture seule, stocks jamais modifiés, cinq langues.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-origins-226-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const forage = require('../server/creatureForage');
const adventure = require('../server/adventureData');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const smelting = require('../server/smelting');
const lithomancy = require('../server/lithomancy');
const keys = require('../server/chestKeys');
const leather = require('../server/leather');
const crops = require('../server/crops');
const origins = require('../server/resourceOrigins');
const UI = require('../public/js/monuments.js');

const PUB = path.join(__dirname, '..', 'public'), c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const give = (u, o) => { for (const [i, q] of Object.entries(o)) monuments.adjustStock('real', u, i, q, { kind: 'mined', ref: rid() }); };
const dump = u => JSON.stringify(['inventory_stock', 'inventory_ledger', 'chest_key_stock', 'leather_gear'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ? ORDER BY rowid`).all(u)));
let seq = 0;
const player = () => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`o226_${++seq}`, 'x').lastInsertRowid);
const row = (v, id) => v.stock.concat(v.crafted).find(r => r.item === id);

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); village.init(); creatures.init(); explore.init();
  smelting.init(); lithomancy.init(); keys.init(); leather.init(); crops.init();
  for (const k of ['inventory', 'monuments', 'village', 'smelting', 'chest_keys', 'lithomancy', 'crops', 'leather']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #226' });
  const r = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get().data);   // même état que la production : #170 et #205 ouverts
  r.harvest = { ...r.harvest, activeAt: '2026-12-27T00:00:00Z' }; r.forage = { ...r.forage, public: { ...r.forage?.public, enabled: true, openedAt: '2026-12-26T00:00:00Z' } };
  c().prepare('UPDATE creature_explore_settings SET data = ? WHERE id = 1').run(JSON.stringify(r));
});

test('classement : chaque objet suit la table qui le produit, plusieurs provenances possibles', () => {
  const m = origins.all(monuments.resources());
  const is = (id, list) => assert.deepStrictEqual(m.get(id), list, id);
  is('charbon', ['mining']); is('minerai_fer', ['mining']); is('diamant', ['mining']);
  for (const id of ['pierre', 'gres', 'argile', 'granite']) is(id, ['mining', 'expedition']);   // #205
  is('lingot_fer', ['crafting']); is('planche_bois', ['crafting']); is('affinite_pierre', ['crafting']);
  for (const i of keys.ITEMS) is(i.id, ['crafting']);
  is('sacoche_recolte', ['crafting']);
  for (const id of ['bois', 'viande', 'cuir', 'croc', 'corne', 'glace_antique']) is(id, ['expedition']);
  for (const id of ['graine_ble', 'graine_lampiole']) is(id, ['expedition', 'crops']);   // #227 : retrouvée à la récolte
  is('ble', ['crops']); is('lampiole', ['crops']);
  is('roseau', ['expedition', 'crops']); is('baies', ['expedition', 'crops']); is('pomme', ['expedition', 'crops']);
  is('seau_eau', ['well']);
});

test('aucun oubli : toute ressource du catalogue a une provenance connue', () => {
  const res = monuments.resources(), m = origins.all(res);
  assert.deepStrictEqual([...res.keys()].filter(id => !m.get(id)?.length), []);
  for (const r of forage.RESOURCES) assert.ok(m.get(r.id)?.length, r.id);
  for (const p of adventure.PLACES) for (const e of [...p.table, ...p.build]) assert.ok(m.get(e.item).includes('expedition'), `${p.id}/${e.item}`);
});

test('réglages : un matériau de construction coupé au panel n\'est plus annoncé en expédition ; un butin naturel retiré garde sa provenance', () => {
  const before = c().prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get().data, s = JSON.parse(before);
  s.harvest.build = { ...s.harvest.build, enabled: false };
  s.forage.public.tables = { lisiere: [{ item: 'baies', min: 1, max: 1 }] };
  c().prepare('UPDATE creature_explore_settings SET data = ? WHERE id = 1').run(JSON.stringify(s));
  const m = origins.all(monuments.resources());
  assert.deepStrictEqual(m.get('pierre'), ['mining']);
  assert.deepStrictEqual(m.get('cuir'), ['expedition']);
  c().prepare('UPDATE creature_explore_settings SET data = ? WHERE id = 1').run(before);
});

test('vue joueur : une ligne et une quantité par objet, total inchangé, objet inconnu conservé, aucune écriture', () => {
  const u = player();
  give(u, { pierre: 40, charbon: 7, bois: 12, ble: 4, lingot_fer: 2, seau_eau: 1 });
  c().prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'objet_disparu', 3)").run(u);
  c().prepare("INSERT INTO chest_key_stock (scope, user_id, item, qty) VALUES ('real', ?, 'cle_commun', 2), ('real', ?, 'cle_rare', 0), ('sandbox', ?, 'cle_epique', 9)").run(u, u, u);
  for (const [craft, worn] of [[9001, null], [9002, crypto.randomUUID()]]) c().prepare("INSERT INTO leather_gear (user_id, item, slot, craft_id, creature_uuid) VALUES (?, 'sacoche_recolte', 'sacoche', ?, ?)").run(u, craft, worn);
  const before = dump(u), v = monuments.playerView(u);
  assert.strictEqual(dump(u), before, 'lecture seule');
  assert.strictEqual(v.stock.filter(r => r.item === 'pierre').length, 1);
  assert.strictEqual(row(v, 'pierre').qty, 40);
  assert.strictEqual(v.totalUnits, 40 + 7 + 12 + 4 + 2 + 1 + 3, 'total du stock commun inchangé');
  assert.deepStrictEqual(row(v, 'objet_disparu').origins, []);
  assert.deepStrictEqual(v.crafted.map(x => [x.item, x.qty, x.worn ?? 0, x.origins.join()]), [['cle_commun', 2, 0, 'crafting'], ['sacoche_recolte', 2, 1, 'crafting']], 'clés de test et stocks nuls exclus');
  for (const x of v.crafted) { assert.ok(x.source, 'jamais vendable'); assert.ok(fs.existsSync(path.join(PUB, x.image.split('?')[0])), x.image); }
  assert.ok(!v.stock.some(r => /^cle_|^sacoche/.test(r.item)) && !('cle_commun' in v.monumentStock), 'ni vendables ni donnables');
});

test('filtres : multi-provenance dans chaque filtre concerné, une fois dans Tout, inconnu et puits seulement dans Tout', () => {
  const { match, FILTERS } = UI._origins;
  assert.deepStrictEqual(FILTERS, ['all', 'mining', 'crafting', 'expedition', 'crops']);
  const where = o => FILTERS.filter(k => match({ origins: o }, k)).join();
  assert.strictEqual(where(['mining', 'expedition']), 'all,mining,expedition');
  assert.strictEqual(where(['expedition', 'crops']), 'all,expedition,crops');
  assert.strictEqual(where(['well']), 'all'); assert.strictEqual(where([]), 'all'); assert.strictEqual(where(undefined), 'all');
});

test('registre : provenance inconnue refusée, module en panne sans effet sur l\'inventaire', () => {
  assert.throws(() => origins.register('x', 'lune', () => []));
  const u = player(); give(u, { pierre: 1 });
  const warn = console.warn; console.warn = () => {};
  try { origins.register('panne226', 'crops', () => { throw new Error('x'); }); origins.registerOwned('panne226', () => { throw new Error('x'); });
    assert.deepStrictEqual(monuments.playerView(u).stock[0].origins, ['mining', 'expedition']);
  } finally { console.warn = warn; origins.register('panne226', 'crops', () => []); origins.registerOwned('panne226', () => []); }
});

test('textes : cinq langues complètes, images présentes', () => {
  const { txt, icons } = UI._origins, ref = Object.keys(txt.fr).sort();
  for (const l of ['fr', 'en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(txt[l]).sort(), ref, l); for (const k of ref) assert.ok(txt[l][k].trim(), `${l}.${k}`); }
  for (const o of [...origins.ORIGINS, 'all', 'other']) { assert.ok(icons[o]?.icon && txt.fr[o], o); if (icons[o].image) assert.ok(fs.existsSync(path.join(PUB, icons[o].image)), icons[o].image); }
});
