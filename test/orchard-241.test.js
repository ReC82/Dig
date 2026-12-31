/**
 * #241 — verger : graines seulement par bloc ordinaire fini à la main (curseur propre, un jet commun, première garantie une fois), terrain préparé, eau au
 * premier cycle seulement, plante permanente, un seul lot de fruits à la fois, échéances serveur à la milliseconde, occupation, retrait sans perte de
 * terrain, un engrais au plus, recettes, découverte, idempotence et deux appareils, réglages, décision unique, langues et images.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-orchard-241-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), village = require('../server/village'), crops = require('../server/crops'), compost = require('../server/compost');
const alchemy = require('../server/alchemy'), forage = require('../server/creatureForage'), explore = require('../server/creatureExplore'), creatures = require('../server/creatures'), seals = require('../server/seals'), orchard = require('../server/orchard');
const Assets = require('../public/js/villageAssets'), Grid = require('../public/js/villageGrid'), UI = require('../public/js/village');
const PUB = path.join(__dirname, '..', 'public'), MIN = 60_000, HOUR = 3_600_000, NEVER = () => 0.999999;
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-30T10:00:00Z'), n = 0;
const v = u => village.playerView(u), own = (u, k) => monuments.stockOf('real', u)[k] ?? 0, put = (u, o) => { for (const [k, q] of Object.entries(o)) monuments.adjustStock('real', u, k, q, { kind: 'admin', ref: rid() }); };
const op = (fn, u, body = {}, mod = orchard) => mod[fn](u, { requestId: rid(), expectRev: v(u).rev, ...body });
const plot = u => v(u).orchard.plots[0], state = u => Grid.orchardState(plot(u), clock), coins = u => JSON.parse(db.getUserSave(u).data).coinsCents;
function player(stock = {}, land = true) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(`or${n++}`).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 500000, coinsCents: 50000000, coinSub: 0, walletV: 2, gems: 3, relicFragments: 2, stats: {} }));
  if (land) {
    c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
    [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
    for (const [t, x, y, w, h] of [['maison', 12, 12, 4, 4], ['composteur', 16, 12, 2, 1], ['alchimie', 18, 12, 2, 2]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(id, t, x, y, w, h);
  }
  put(id, stock); return id;
}
const seasonId = () => c().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get().id;
/** Joueur qui mine : `manual` blocs validés, `hand` finis à la main. */
function miner(depth = 0) {
  const u = player(), st = { u, manual: 0, depth, hand: { terre: 0 } };
  st.sync = () => c().prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = excluded.max_depth, manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(seasonId(), u, st.depth, st.manual, st.manual);
  st.save = (rand = NEVER) => { st.sync(); return orchard.onSave(u, { seasonStats: { handFinalByType: st.hand, maxDepth: st.depth }, rand, nowMs: clock }); };
  st.mine = (k, { rand, type = 'terre', manual = k, hand = k, deep = k } = {}) => { st.manual += manual; st.hand[type] = (st.hand[type] || 0) + hand; st.depth += deep; return st.save(rand); };
  return st;
}
const cursor = u => c().prepare('SELECT blocks FROM orchard_cursors WHERE user_id = ?').get(u)?.blocks;
/** Terrain (4,4 libre) préparé, planté et arrosé jusqu'à l'âge adulte. */
function grown(plant = 'nebelis', stock = {}) {
  const p = orchard.PLANTS.find(x => x.id === plant), u = player({ terre_meuble: 20, seau_eau: 5, [p.seed]: 1, ...stock }); op('prepare', u, { px: 2, py: 3 }); clock += 30 * MIN;
  op('plant', u, { orchardId: plot(u).id, plant }); while (plot(u).waterGiven < plot(u).waterNeeded) op('water', u, { orchardId: plot(u).id });
  clock += orchard.settings().plants[plant].growMinutes * MIN; return u;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); crops.init(); orchard.init(); compost.init(); alchemy.init(); creatures.init(); explore.init(); require('../server/adventures').init(); seals.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  for (const k of ['inventory', 'village', 'crops', 'compost', 'alchemy', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #241' });
  village._setNow(() => clock);
});
test.after(() => { village._setNow(null); orchard._setRand(null); });

test('fermé par défaut : ni vue, ni graine, ni action ; décision unique, jamais rejouée après un OFF', () => {
  const m = miner(200); assert.strictEqual(v(m.u).orchard, null); m.mine(1); m.mine(1, { rand: () => 0 }); assert.strictEqual(cursor(m.u), undefined); err(() => op('prepare', m.u, { px: 2, py: 3 }), 'orchard_off');
  const r = orchard.applyOwnerDecisions(); assert.deepStrictEqual(r[0].done, { orchard: 'public' }); assert.deepStrictEqual(orchard.applyOwnerDecisions(), []);
  previews.updateSettings('orchard', { mode: 'off' }); assert.deepStrictEqual(orchard.applyOwnerDecisions(), []); assert.strictEqual(previews.settings('orchard').mode, 'off');
  previews.updateSettings('orchard', { mode: 'public', go: 'GO', note: 'test #241' }); assert.ok(v(m.u).orchard);
});

test('catalogue : images à toutes les tailles, cinq langues, mêmes clés de texte ; graines jamais dans les tables d\'expédition ; fruits classés végétaux', () => {
  for (const f of Assets.ORCHARD_FILES) for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(PUB, Assets.BASE, `${f}-${z}.webp`)), f);
  for (const r of orchard.RESOURCES) { for (const l of ['fr', 'en', 'nl', 'es', 'it']) assert.ok(r.names[l], `${r.id} ${l}`); for (const z of ['-128', '-256']) assert.ok(fs.existsSync(path.join(PUB, r.image.replace('-128', z)))); assert.strictEqual(forage.resource(r.id), null, 'hors expéditions'); }
  assert.deepStrictEqual(orchard.PLANTS.map(p => orchard.resource(p.fruit).food), ['plant', 'plant']);
  const T = UI._test.TXT, keys = l => Object.keys(T[l]).filter(k => /^(or_|od_|e_orchard|al_orchard|spot_orchard)/.test(k)).sort(); assert.ok(keys('fr').length > 40); for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(keys(l), keys('fr'), l);
  for (const k of keys('fr')) for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual((T[l][k].match(/\{\w+\}/g) || []).sort(), (T.fr[k].match(/\{\w+\}/g) || []).sort(), `${l} ${k}`);
});

test('graines : un jet commun par bloc, espèce selon sa part, taux exact', () => {
  const s = orchard.settings(), seq = a => () => a.shift();
  assert.strictEqual(orchard.roll(s, seq([0.002])), null); assert.strictEqual(orchard.roll(s, seq([0.0019999, 0.5999])).id, 'nebelis'); assert.strictEqual(orchard.roll(s, seq([0, 0.6001])).id, 'eclatier');
  let k = 7; const rnd = () => { k = (k * 48271) % 2147483647; return k / 2147483647; }, got = { nebelis: 0, eclatier: 0 }; for (let i = 0; i < 400_000; i++) { const p = orchard.roll(s, rnd); if (p) got[p.id]++; }
  const total = got.nebelis + got.eclatier; assert.ok(Math.abs(total / 400_000 - 0.002) < 0.0003, String(total)); assert.ok(Math.abs(got.nebelis / total - 0.6) < 0.06);
  assert.strictEqual(orchard.roll({ ...s, plants: { nebelis: { ...s.plants.nebelis, enabled: false }, eclatier: { ...s.plants.eclatier, weight: 0 } } }, () => 0), null);
});

test('graines : dès 50 m, blocs ordinaires finis à la main seulement ; ni rétro-tirage, ni Auto-Dig, ni légendaire ; autres curseurs intacts', () => {
  const m = miner(0); m.mine(10, { rand: () => 0 }); assert.strictEqual(cursor(m.u), 0, 'premier passage : repère seulement'); assert.deepStrictEqual(m.mine(30, { rand: () => 0 }), [], 'avant 50 m');
  m.depth = 60; m.save(); assert.deepStrictEqual(m.mine(5, { manual: 0, hand: 0, rand: () => 0 }), [], 'Auto-Dig : profondeur sans bloc manuel'); assert.deepStrictEqual(m.mine(5, { hand: 0, rand: () => 0 }), [], 'fini par une bombe, une rune ou la Rage');
  const legend = (creatures.settings().drop.materials || ['diamant'])[0]; const before = cursor(m.u); assert.deepStrictEqual(m.mine(1, { type: legend, rand: () => 0 }), [], `${legend} exclu`); assert.strictEqual(cursor(m.u), before);
  seals.onSave(m.u, { seasonStats: { handFinalByType: m.hand }, rand: NEVER }); const other = JSON.stringify(c().prepare('SELECT * FROM seal_cursors WHERE user_id = ?').all(m.u));
  const f = m.mine(1, { rand: () => 0 }); assert.deepStrictEqual(f.map(x => [x.seed, x.exact, x.first]), [['graine_nebelis', true, true]]); assert.strictEqual(f[0].depth, m.depth - 1, "bloc détruit : un mètre au-dessus du bloc en cours (#244)"); assert.strictEqual(own(m.u, 'graine_nebelis'), 1);
  assert.deepStrictEqual(m.save(() => 0), [], 'même sauvegarde renvoyée : rien de plus'); assert.strictEqual(own(m.u, 'graine_nebelis'), 1); assert.strictEqual(JSON.stringify(c().prepare('SELECT * FROM seal_cursors WHERE user_id = ?').all(m.u)), other);
  const two = m.mine(3, { rand: () => 0 }); assert.strictEqual(two.length, 3); assert.ok(two.every(x => !x.first && !x.exact), 'doublons admis, profondeur approchée'); assert.strictEqual(own(m.u, 'graine_nebelis'), 4);
});

test('première graine garantie une seule fois au 500e bloc éligible ; 0 = jamais', () => {
  const m = miner(100); m.mine(1); for (let i = 0; i < 499; i++) assert.deepStrictEqual(m.mine(1), []); assert.strictEqual(cursor(m.u), 499); assert.strictEqual(m.mine(1).length, 1); for (let i = 0; i < 60; i++) assert.deepStrictEqual(m.mine(10), []); assert.strictEqual(own(m.u, 'graine_nebelis') + own(m.u, 'graine_eclatier'), 1);
  orchard.updateSettings({ drop: { firstGuarantee: 0 } }); const z = miner(100); z.mine(1); for (let i = 0; i < 60; i++) assert.deepStrictEqual(z.mine(10), []); orchard.updateSettings({ drop: { firstGuarantee: 500 } });
});

test('découverte : une fenêtre par espèce jusqu\'à sa fermeture, jamais pour un doublon ; avec ou sans village', () => {
  const m = miner(100); m.mine(1); m.mine(1, { rand: () => 0 }); m.mine(1, { rand: () => 0 }); const d = orchard.discoveries(m.u); assert.deepStrictEqual(d.map(x => [x.seed, x.village]), [['graine_nebelis', true]]);
  const sheet = UI.seedSheet(d[0]); for (const k of ['title', 'story', 'note', 'context', 'ok', 'go', 'image', 'rarity']) assert.ok(sheet[k] && !/undefined|\{/.test(sheet[k]), k); assert.match(UI.seedLog({ ...d[0], exact: false }), /≈/);
  assert.deepStrictEqual(orchard.seen(m.u, { seeds: ['graine_eclatier', 'x', null] }), { changed: false }); assert.deepStrictEqual(orchard.seen(m.u, { seeds: ['graine_nebelis'] }), { changed: true }); assert.deepStrictEqual(orchard.discoveries(m.u), []);
  const u = player({}, false); c().prepare("INSERT INTO orchard_finds (user_id, seed, depth, exact, block_no, found_ms) VALUES (?, 'graine_eclatier', 80, 1, 1, ?)").run(u, clock); assert.deepStrictEqual(orchard.discoveries(u).map(x => x.village), [false]);
});

test('préparation : coût débité une fois, 30 min exactes, parcelle étrangère, bâtie, cultivée ou déjà en verger refusée sans débit ; champ vide réaffecté', () => {
  const u = player({ terre_meuble: 20, graine_ble: 2, seau_eau: 3 }), before = coins(u);
  err(() => op('prepare', u, { px: 9, py: 9 }), 'not_owned'); err(() => op('prepare', u, { px: 3, py: 3 }), 'parcel_built'); err(() => op('prepare', u, { px: 'x' }), 'bad_parcel'); op('plant', u, { px: 2, py: 3, plant: 'ble' }, crops); err(() => op('prepare', u, { px: 2, py: 3 }), 'crop_here'); err(() => op('prepare', u, { px: 3, py: 4, version: 99 }), 'orchard_changed');
  assert.deepStrictEqual([coins(u), own(u, 'terre_meuble')], [before, 20]);
  const body = { requestId: rid(), expectRev: v(u).rev, px: 3, py: 4 }; orchard.prepare(u, body); const again = orchard.prepare(u, body); assert.strictEqual(again.result.orchardId, plot(u).id); assert.deepStrictEqual([coins(u), own(u, 'terre_meuble'), v(u).orchard.plots.length], [before - 25000, 15, 1]);
  err(() => op('prepare', u, { px: 3, py: 4 }), 'orchard_here'); err(() => op('plant', u, { px: 3, py: 4, plant: 'ble' }, crops), 'orchard_here'); put(u, { graine_nebelis: 1 });
  clock = plot(u).readyMs - 1; assert.strictEqual(state(u).state, 'preparing'); err(() => op('plant', u, { orchardId: plot(u).id, plant: 'nebelis' }), 'orchard_wait'); clock++; err(() => op('plant', u, { orchardId: plot(u).id, plant: 'eclatier' }), 'no_seed'); err(() => op('plant', u, { orchardId: plot(u).id, plant: 'zz' }), 'bad_plant');
  op('plant', u, { orchardId: plot(u).id, plant: 'nebelis' }); assert.strictEqual(own(u, 'graine_nebelis'), 0); assert.strictEqual(state(u).state, 'sown');
  const f = player({ terre_meuble: 5 }); c().prepare("INSERT INTO village_fields (scope, user_id, px, py, created_ms) VALUES ('real', ?, 2, 3, ?)").run(f, clock); assert.strictEqual(v(f).crops.fields.length, 1); op('prepare', f, { px: 2, py: 3 }); assert.strictEqual(v(f).crops.fields.length, 0);
  const poor = player(); err(() => op('prepare', poor, { px: 2, py: 3 }), 'missing'); assert.strictEqual(v(poor).orchard.plots.length, 0);
});

test('pousse et fruits : eau au premier cycle seulement, échéances à la milliseconde, un seul lot, plante permanente, longue absence sans perte', () => {
  for (const [plant, water, grow, fruit] of [['nebelis', 1, 6, 4], ['eclatier', 2, 12, 8]]) {
    const p = orchard.PLANTS.find(x => x.id === plant), u = player({ terre_meuble: 5, seau_eau: 5, [p.seed]: 1 }); op('prepare', u, { px: 2, py: 3 }); clock += 30 * MIN; op('plant', u, { orchardId: plot(u).id, plant });
    clock += 50 * HOUR; assert.strictEqual(state(u).state, 'sown', 'sans eau : attend, ne meurt pas'); op('water', u, { orchardId: plot(u).id });
    if (water === 2) { clock += 100 * HOUR; assert.strictEqual(state(u).state, 'thirsty'); assert.strictEqual(state(u).grownMs, grow * HOUR / 2); op('water', u, { orchardId: plot(u).id }); clock += grow * HOUR / 2 - 1; } else clock += grow * HOUR - 1;
    err(() => op('water', u, { orchardId: plot(u).id }), 'crop_full'); assert.strictEqual(state(u).state, 'growing'); clock++; assert.deepStrictEqual([state(u).state, state(u).adult], ['fruiting', true]); assert.strictEqual(own(u, 'seau_eau'), 5 - water);
    clock += fruit * HOUR - 1; err(() => op('harvest', u, { orchardId: plot(u).id }), 'not_ripe'); clock++; assert.strictEqual(state(u).state, 'ripe'); clock += 90 * 24 * HOUR; assert.strictEqual(state(u).state, 'ripe', 'attend sans limite');
    orchard._setRand(k => k - 1); const body = { requestId: rid(), expectRev: v(u).rev, orchardId: plot(u).id }, r = orchard.harvest(u, body).result; assert.deepStrictEqual([r.item, r.qty], [p.fruit, 2]); orchard.harvest(u, body); assert.strictEqual(own(u, p.fruit), 2, 'une seule récolte');
    err(() => op('harvest', u, { orchardId: plot(u).id }), 'not_ripe'); assert.strictEqual(state(u).leftMs, fruit * HOUR, 'aucune accumulation');
    clock += fruit * HOUR; orchard._setRand(() => 0); op('harvest', u, { orchardId: plot(u).id }); assert.deepStrictEqual([own(u, p.fruit), own(u, 'seau_eau'), own(u, p.seed), plot(u).cycles], [3, 5 - water, 0, 2]); orchard._setRand(null);
  }
});

test('deux appareils : révision périmée refusée ; sans la main de jeu, rien', () => {
  const u = grown(); clock += 4 * HOUR; const rev = v(u).rev, id = plot(u).id; orchard.harvest(u, { requestId: rid(), expectRev: rev, orchardId: id }); err(() => orchard.harvest(u, { requestId: rid(), expectRev: rev, orchardId: id }), 'stale');
  assert.throws(() => orchard.remove(u, { requestId: rid(), expectRev: v(u).rev, orchardId: id }, { mayWrite: () => false }), e => e.code === 'not_controller'); err(() => op('harvest', player(), { orchardId: id }), 'orchard_gone');
});

test('occupation : jamais recouvert par un bâtiment, même drapeau fermé ; retrait : terrain gardé et libre, rien remboursé, refusé si les fruits sont mûrs', () => {
  const u = grown('nebelis', { bois: 50, argile: 50, roseau: 50 }), before = [coins(u), own(u, 'terre_meuble')], place = () => op('build', u, { type: 'puits', x: 9, y: 13 }, village); put(u, village.catalog().find(x => x.id === 'puits').recipe.materials);
  err(place, 'orchard'); previews.updateSettings('orchard', { mode: 'off' }); const closed = v(u).orchard; assert.deepStrictEqual([closed.closed, closed.plots.length], [true, 1]); err(place, 'orchard'); err(() => op('remove', u, { orchardId: closed.plots[0].id }), 'orchard_off'); previews.updateSettings('orchard', { mode: 'public', go: 'GO', note: 'test #241' });
  clock += 4 * HOUR; err(() => op('remove', u, { orchardId: plot(u).id }), 'crop_ripe'); op('harvest', u, { orchardId: plot(u).id }); op('remove', u, { orchardId: plot(u).id }); assert.strictEqual(v(u).orchard.plots.length, 0); assert.strictEqual(v(u).parcels.length, 4); assert.deepStrictEqual([coins(u), own(u, 'terre_meuble'), own(u, 'graine_nebelis')], [...before, 0]);
  place(); assert.ok(v(u).buildings.some(b => b.type === 'puits'));
});

test('engrais : un seul, pendant la pousse arrosée, même effet que sur une culture ; jamais sur les fruits', () => {
  const u = player({ terre_meuble: 5, seau_eau: 5, graine_nebelis: 1, engrais: 3 }); op('prepare', u, { px: 2, py: 3 }); clock += 30 * MIN; op('plant', u, { orchardId: plot(u).id, plant: 'nebelis' }); const f = () => op('fertilize', u, { orchardId: plot(u).id });
  err(f, 'crop_dry'); op('water', u, { orchardId: plot(u).id }); clock += HOUR; const r = f().result; assert.deepStrictEqual([r.beforeMs, r.afterMs], [5 * HOUR, 4 * HOUR]); err(f, 'orchard_fed'); assert.strictEqual(own(u, 'engrais'), 2);
  clock += 4 * HOUR - 1; assert.strictEqual(state(u).adult, false); clock++; assert.deepStrictEqual([state(u).state, state(u).leftMs], ['fruiting', 4 * HOUR]);
  const g = grown('nebelis', { engrais: 1 }); err(() => op('fertilize', g, { orchardId: plot(g).id }), 'orchard_grown'); assert.strictEqual(own(g, 'engrais'), 1);
});

test('fruits utiles : engrais et catalyseurs, recettes cachées tant que la plante est inconnue, anciennes recettes inchangées ; provenances', () => {
  const u = player({ herbes: 5, charbon: 40 }), rec = () => v(u).compost.recipes.map(r => r.id), alch = () => v(u).alchemy.items.map(i => !!i.orchard); assert.ok(!rec().includes('nebelis')); assert.deepStrictEqual(alch(), [false, false, false]); assert.strictEqual(v(u).orchard.plants.length, 0, 'aucun indice');
  put(u, { nebelique: 3, fruit_eclat: 20 }); assert.ok(rec().includes('nebelis')); assert.deepStrictEqual(alch(), [true, true, true]); assert.ok(v(u).compost.resources.nebelique.image && v(u).alchemy.resources.fruit_eclat.names.nl); assert.strictEqual(v(u).compost.sources.nebelique.crops, true);
  assert.deepStrictEqual(v(u).orchard.plants.map(p => p.uses), [['compost'], ['catalyst']]);
  op('start', u, { recipe: 'nebelis' }, compost); clock += 20 * MIN; op('collect', u, { batchId: v(u).compost.job.id }, compost); assert.deepStrictEqual([own(u, 'engrais'), own(u, 'nebelique'), own(u, 'herbes')], [2, 0, 4]);
  const gems = JSON.parse(db.getUserSave(u).data).gems; op('craft', u, { item: 'catalyst_1', qty: 2, orchard: true }, alchemy); assert.deepStrictEqual([own(u, 'fruit_eclat'), own(u, 'charbon'), JSON.parse(db.getUserSave(u).data).gems], [16, 36, gems]);
  assert.deepStrictEqual([compost.DEFAULTS.recipes.herbes.materials, alchemy.DEFAULTS.recipes.catalyst_1.recipe.gems], [{ herbes: 3, baies: 2 }, 1]); err(() => compost.updateSettings({ recipes: { herbes: { materials: { graine_nebelis: 1 } } } }), 'bad_material');
  const O = require('../server/resourceOrigins'), of = O.originsOf || O.of || O.origins; if (typeof of === 'function') { assert.deepStrictEqual([...of('graine_nebelis')], ['mining']); assert.deepStrictEqual([...of('nebelique')], ['crops']); }
});

test('réglages : bornes, version, journal ; durées figées à la plantation ; vue du panel', () => {
  for (const bad of [{ drop: { chancePerMillion: -1 } }, { drop: { minDepth: 1.5 } }, { drop: { enabled: 1 } }, { prepMinutes: 0 }, { plants: { nebelis: { min: 3, max: 2 } } }, { plants: { nebelis: { water: 11 } } }]) err(() => orchard.updateSettings(bad), 'bad_setting'); err(() => orchard.updateSettings({ plants: { zz: {} } }), 'bad_plant'); err(() => orchard.updateSettings({ recipe: { materials: { zz: 1 } } }), 'bad_material');
  const u = grown(); assert.strictEqual(orchard.updateSettings({}).changed, false); const ver = orchard.settings().version; assert.ok(orchard.updateSettings({ plants: { nebelis: { fruitMinutes: 60, enabled: false } } }).changed); assert.strictEqual(orchard.settings().version, ver + 1); assert.strictEqual(state(u).leftMs, 4 * HOUR);
  const w = player({ terre_meuble: 5, graine_nebelis: 1 }); op('prepare', w, { px: 2, py: 3 }); clock += 30 * MIN; err(() => op('plant', w, { orchardId: plot(w).id, plant: 'nebelis' }), 'crop_paused'); assert.strictEqual(own(w, 'graine_nebelis'), 1);
  orchard.updateSettings({ plants: { nebelis: { fruitMinutes: 240, enabled: true } } }); const a = orchard.adminView(); assert.ok(a.stats.finds > 0 && a.stats.sure === 1 && a.recent.length && a.finds.length);
});
