/**
 * Mon village — catalogue de construction (#200) : catégories, place réellement disponible, motifs de blocage, aucun débit sans emplacement.
 * La place annoncée (`room`) est comparée à une recherche exhaustive ET aux refus réels du serveur.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-village-catalog-200-'), 'unit.sqlite');
const Grid = global.VillageGrid = require('../public/js/villageGrid.js');
const DigVillage = require('../public/js/village.js'), client = DigVillage._test;

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const crops        = require('../server/crops');
const gemLedger    = require('../server/gemLedger');

let seq = 0;
const rid = () => crypto.randomBytes(8).toString('hex');
const RICH = { pierre: 5000, gres: 5000, charbon: 5000, granite: 5000, minerai_fer: 5000, quartz: 500, terre_meuble: 500, argile: 500 };
function player({ coins = 5_000_000, mats = RICH } = {}) {
  const u = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`v200_user_${++seq}`, 'x').lastInsertRowid;
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 100, relicFragments: 100 }));
  for (const [it, q] of Object.entries(mats)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
/** Village déjà bâti, écrit directement en base : [type, x, y, côté]. Parcelle d'origine (3,3) = cases 12 à 15. */
function placed(u, parcels, buildings) {
  const c = db.getDb();
  c.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  parcels.forEach(([x, y], i) => c.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  for (const [t, x, y, w] of [['maison', 12, 12, 4], ...buildings]) c.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(u, t, x, y, w, w);
  return u;
}
const card = (u, id) => village.playerView(u).catalog.find(c => c.id === id);
/** Tout ce qui peut être débité ou créé : doit rester identique après un refus. */
const wealth = u => JSON.stringify([db.getUserSave(u).data, db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(u),
  db.getDb().prepare('SELECT type, x, y FROM village_buildings WHERE user_id = ? ORDER BY id').all(u), db.getDb().prepare('SELECT COUNT(*) n FROM village_ops WHERE user_id = ?').get(u)]);
function refused(u, body, code) {
  const before = wealth(u);
  assert.throws(() => village.build(u, { requestId: rid(), ...body }), e => e.code === code, code);
  assert.strictEqual(wealth(u), before, `${code} : rien n'est débité ni construit`);
}
/** Motifs affichés par le navigateur, avec la vue du serveur et le portefeuille du joueur. */
function blockers(u, id) {
  const v = JSON.parse(JSON.stringify(village.playerView(u)));
  DigVillage.init({ wallet: () => v.have });
  return client.blockers(v, id);
}

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); crops.init();
  for (const k of ['inventory', 'village', 'crops']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #200' });
  village.saveCatalogItem('forge', { status: 'active' }, { actor: 'test' });   // « bientôt » dans une base neuve
});

test('catégories : chaque type du catalogue est rangé une fois', () => {
  const tab = kind => client.catTab({ kind });
  assert.deepStrictEqual(Object.fromEntries(village.catalog({ includeHidden: false }).map(c => [c.id, client.catTab(c)])), {
    maison: 'village', entrepot: 'village', atelier: 'village', fontaine: 'deco', puits: 'crops', ferme: 'crops', citerne: 'crops', composteur: 'crops', pharmacie: 'eggs',
    forge: 'craft', fonderie: 'craft', alchimie: 'craft', artisanat: 'craft', scierie: 'craft', mecanique: 'craft', autel_bois: 'craft', atelier_arcanes: 'craft', sanctuaire: 'craft', maroquinerie: 'craft', camp_entrainement: 'eggs', incubateur: 'eggs', incubateur_evenement: 'eggs' });
  assert.strictEqual(tab('other'), 'village', 'type inconnu du client : jamais perdu');
});

test('recherche d\'emplacement : même réponse qu\'un balayage de toute la carte', () => {
  const cfg = { parcelSize: 4, gridParcels: 7 };
  let r = 7; const rnd = n => { r = (r * 1103515245 + 12345) % 2147483648; return r % n; };
  let none = 0;
  for (let i = 0; i < 120; i++) {
    const parcels = [[3, 3], [4, 3], [3, 4], [2, 3]].slice(0, 1 + rnd(4)).map(([px, py], ordinal) => ({ px, py, ordinal }));
    const buildings = Array.from({ length: rnd(14) }, (_, id) => ({ id, x: 8 + rnd(12), y: 12 + rnd(8), w: 1 + rnd(3), h: 1 + rnd(3) }));
    const crop = rnd(2) ? [Grid.parcelRect(parcels[parcels.length - 1], 4)] : [];
    for (const n of [2, 3]) {
      let want = null;
      for (let y = 0; y <= 28 - n && !want; y++) for (let x = 0; x <= 28 - n && !want; x++) if (Grid.checkBuild(cfg, { parcels, buildings }, { x, y, w: n, h: n, kind: 'other' }, crop).ok) want = { x, y };
      assert.deepStrictEqual(Grid.firstFreeSpot(cfg, { parcels, buildings }, { w: n, h: n, kind: 'other' }, crop), want);
      if (!want) none++;
    }
  }
  assert.ok(none > 10, 'des terrains pleins ont bien été essayés');
  assert.strictEqual(Grid.firstFreeSpot(cfg, { parcels: [], buildings: [] }, { w: 2, h: 2 }), null);
});

test('village plein : « pas assez de place », rien débité même en forçant ; une parcelle de plus débloque', () => {
  const u = placed(player(), [[3, 3]], []);
  assert.deepStrictEqual(['fontaine', 'forge'].map(id => card(u, id).room), [false, false]);
  assert.deepStrictEqual(blockers(u, 'fontaine'), ['room']);
  assert.deepStrictEqual(blockers(u, 'maison'), ['max']);
  refused(u, { type: 'fontaine', x: 12, y: 12 }, 'collision');
  refused(u, { type: 'fontaine', x: 16, y: 12 }, 'not_owned');
  db.getDb().prepare("INSERT INTO village_parcel_works (scope, user_id, px, py, rank, started_ms, ends_ms, request_id) VALUES ('real', ?, 4, 3, 1, ?, ?, ?)").run(u, Date.now(), Date.now() + 3.6e6, rid());
  assert.strictEqual(card(u, 'fontaine').room, false, 'parcelle en travaux : pas encore à toi');
  refused(u, { type: 'fontaine', x: 16, y: 12 }, 'not_owned');
  db.getDb().prepare('UPDATE village_parcel_works SET started_ms = 1, ends_ms = 2 WHERE user_id = ?').run(u);
  assert.strictEqual(card(u, 'fontaine').room, true, 'travaux finis');
  assert.deepStrictEqual(blockers(u, 'fontaine'), []);
});

test('assez de cases mais pas un carré de 3×3 : bloqué, puis libéré par un déplacement', () => {
  // Parcelle (4,3) = cases 16 à 19 : une fontaine 2×2 au centre laisse 12 cases libres, aucun 3×3 ni 2×2
  const u = placed(player(), [[3, 3], [4, 3]], [['fontaine', 17, 13, 2]]);
  assert.strictEqual(card(u, 'forge').room, false);
  assert.strictEqual(card(u, 'puits') && card(u, 'puits').room, false);
  refused(u, { type: 'forge', x: 16, y: 12 }, 'collision');
  village.move(u, { buildingId: village.playerView(u).buildings.find(b => b.type === 'fontaine').id, x: 16, y: 12, requestId: rid() });
  assert.strictEqual(card(u, 'forge').room, false, '3×3 toujours impossible');
  assert.strictEqual(card(u, 'puits').room, true, 'un 2×2 tient maintenant');
});

test('culture en place : la parcelle ne compte pas comme libre', () => {
  const u = placed(player(), [[3, 3], [4, 3]], []);
  assert.strictEqual(card(u, 'forge').room, true);
  db.getDb().prepare("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms) VALUES ('real', ?, 4, 3, 'ble', 'graine', 'ble', 1, 1000, 1, 1, 1)").run(u);
  assert.strictEqual(card(u, 'forge').room, false);
  refused(u, { type: 'forge', x: 16, y: 12 }, 'crop');
});

test('motifs séparés : place et ressources ; limite ; construction concurrente ; requête répétée', () => {
  const poor = placed(player({ coins: 0, mats: {} }), [[3, 3]], []);
  assert.deepStrictEqual(blockers(poor, 'forge'), ['room', 'res']);
  const some = placed(player({ coins: 0, mats: {} }), [[3, 3], [4, 3]], []);
  assert.deepStrictEqual(blockers(some, 'forge'), ['res']);
  refused(some, { type: 'forge', x: 16, y: 12 }, 'missing');

  const u = placed(player(), [[3, 3], [4, 3], [2, 3]], []), rev = village.playerView(u).rev, id = rid();
  const coins = () => JSON.parse(db.getUserSave(u).data).coinsCents;
  const start = coins();
  village.build(u, { type: 'forge', x: 16, y: 12, requestId: id, expectRev: rev });
  const once = wealth(u);
  assert.strictEqual(start - coins(), 10_000 * 100, 'débit unique, exactement le coût affiché');
  assert.strictEqual(village.build(u, { type: 'forge', x: 16, y: 12, requestId: id, expectRev: rev }).duplicate, true);
  assert.strictEqual(wealth(u), once, 'requête répétée : pas de second débit');
  refused(u, { type: 'fontaine', x: 8, y: 12, expectRev: rev }, 'stale');   // second appareil, vue périmée
  refused(u, { type: 'forge', x: 8, y: 12 }, 'max_count');
  assert.deepStrictEqual(blockers(u, 'forge'), ['max']);
  assert.ok(!('room' in card(u, 'forge')), 'limite atteinte : place non recherchée');
  refused(u, { type: 'incubateur', x: 8, y: 12 }, 'unavailable');
  assert.deepStrictEqual(blockers(u, 'incubateur'), ['soon']);
});

/** #212 — ce que les deux listes montrent, avec la vue réelle du serveur. */
const lists = u => { const v = JSON.parse(JSON.stringify(village.playerView(u))); DigVillage.init({ wallet: () => v.have }); return client.listed(v); };
const setLevel = (u, type, level) => db.getDb().prepare('UPDATE village_buildings SET level = ? WHERE user_id = ? AND type = ?').run(level, u, type);

test('#212 Construire : limite atteinte masquée ; sans place, sans ressources ou « bientôt » toujours consultable', () => {
  const poor = placed(player({ coins: 0, mats: {} }), [[3, 3]], []);
  assert.deepStrictEqual(blockers(poor, 'forge'), ['room', 'res']);
  assert.deepStrictEqual(lists(poor).build.sort(), village.playerView(poor).catalog.map(c => c.id).filter(id => id !== 'maison').sort(), 'seule la maison, déjà construite, disparaît');
  assert.ok(lists(poor).build.includes('incubateur') && blockers(poor, 'incubateur')[0] === 'soon');
  const parcels = [[3, 3], [4, 3], [2, 3], [3, 4]];
  const one = placed(player(), parcels, [['forge', 16, 12, 3], ['entrepot', 8, 12, 3]]);
  assert.ok(!lists(one).build.includes('forge') && lists(one).build.includes('entrepot'), 'un exemplaire de plus possible : reste');
  const two = placed(player(), parcels, [['entrepot', 8, 12, 3], ['entrepot', 12, 16, 3]]);
  assert.ok(!lists(two).build.includes('entrepot') && lists(two).build.includes('forge'), 'quota atteint : masqué');
});

test('#212 Améliorer : prochain niveau réel ou travaux seulement, jamais un niveau maximum ni un bâtiment sans niveaux', () => {
  db.getDb().prepare("UPDATE village_catalog SET levels_mode = 'on' WHERE id IN ('maison', 'artisanat')").run();
  const u = placed(player({ coins: 0, mats: {} }), [[3, 3], [4, 3], [2, 3]], [['artisanat', 16, 12, 2], ['fontaine', 18, 12, 2], ['entrepot', 8, 12, 3]]);
  const max = t => village.levels(t).at(-1).level;
  assert.ok(max('maison') > 1 && max('artisanat') > 1);
  assert.deepStrictEqual(lists(u).up, ['maison', 'artisanat'], 'même sans ressources ; décoration et bâtiment sans niveaux absents');
  setLevel(u, 'maison', max('maison'));
  assert.deepStrictEqual(lists(u).up, ['artisanat'], 'niveau maximum : absent, y compris de Construire');
  assert.ok(!lists(u).build.includes('maison') && !lists(u).build.includes('artisanat'));
  setLevel(u, 'artisanat', max('artisanat') - 1);
  db.getDb().prepare('UPDATE village_buildings SET work_target = ?, work_started_ms = ?, work_ends_ms = ? WHERE user_id = ? AND type = ?').run(max('artisanat'), Date.now(), Date.now() + 3.6e6, u, 'artisanat');
  assert.deepStrictEqual(lists(u).up, ['artisanat'], 'travaux vers le dernier niveau : encore visible');
  db.getDb().prepare('UPDATE village_buildings SET work_started_ms = 1, work_ends_ms = 2 WHERE user_id = ? AND type = ?').run(u, 'artisanat');
  assert.deepStrictEqual(lists(u).up, [], 'travaux finis au niveau maximum : retiré');
});

test('#212 textes : page « Bâtiments » traduite en FR, EN, NL, ES et IT, repli anglais pour le reste de l\'italien', () => {
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'public/js/village.js'), 'utf8');
  const used = [...new Set([...src.matchAll(/'(bp_\w+)'/g)].map(m => m[1])), 'bp_build', 'bp_up', 'cat_village', 'cat_eggs', 'cat_craft', 'cat_crops', 'cat_deco', 'no_room', 'lack_res'];
  for (const l of ['fr', 'en', 'nl', 'es', 'it']) for (const k of used) assert.ok(client.TXT[l][k], `${l}.${k}`);
  for (const k of Object.keys(client.TXT.it)) assert.ok(k in client.TXT.fr, k);
  for (const l of Object.keys(client.TXT)) for (const k of ['bp_build', 'bp_up']) assert.ok(client.TXT[l][k].length <= 11, `${l}.${k} : libellé court`);
});
