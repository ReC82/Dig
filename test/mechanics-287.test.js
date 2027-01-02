/**
 * #287 — fonte de l'or, de l'argent et du platine (niveaux, stock prêt mélangé, lot en cours figé, fer inchangé) et Atelier de mécanique : constructible sans lingot, coût exact,
 * une seule récupération, provenance, aucune revente, drapeau et réglages, aucune recette du jeu qui dépende des pièces.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-mechanics-287-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const smelting = require('../server/smelting');
const M = require('../server/mechanics');
const { DigMech } = require('../public/js/mechanics');

const MIN = 60_000, PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} (${e.message}) au lieu de ${code}`), code);
let clock = Date.parse('2026-12-31T20:00:00Z'), seq = 0;
const stock = u => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(u).map(r => [r.item, r.qty]));
const RICH = { minerai_fer: 60, minerai_or: 60, minerai_argent: 60, minerai_platine: 60, charbon: 40, lingot_fer: 10, lingot_or: 6, lingot_argent: 6, lingot_platine: 6 };
const SIZE = { maison: [4, 4], fonderie: [2, 2], forge: [3, 3], mecanique: [2, 1] };
function player({ mats = RICH, coins = 50_000, types = ['fonderie', M.TYPE], level = 1 } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`m287_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, 12, ?, ?, ?)");
  ['maison', ...types].reduce((x, t) => { b.run(u, t, x, ...SIZE[t], t === 'fonderie' ? level : 1); return x + SIZE[t][0]; }, 12);
  return u;
}
const coins = u => JSON.parse(db.getUserSave(u).data).coins;
const view = u => village.playerView(u);
const melt = (u, recipe, qty = 1, body = {}) => smelting.start(u, { recipe, qty, requestId: rid(), ...body });
const take = u => smelting.collect(u, { requestId: rid() }).result;
const start = (u, item, qty = 1, body = {}) => M.start(u, { item, qty, requestId: rid(), ...body });
const collect = (u, body = {}) => M.collect(u, { requestId: rid(), ...body });
/** Un refus ne modifie rien. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([stock(u), db.getUserSave(u).data, ...['mechanics_crafts', 'village_smelts', 'village_smelt_output'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]), b = pic();
  err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
const pub = k => previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #287' });

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); smelting.init(); require('../server/foundryBuilding').init(); M.init(); M.init();
  for (const k of ['inventory', 'village', 'smelting', 'foundry_building']) pub(k);
  village.saveLevels('fonderie', { mode: 'on' }, { actor: 'test' });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('ouverture : fermé avant la décision, ouvert une fois, un OFF du panel est respecté et tout est conservé', () => {
  const u = player(); assert.strictEqual(view(u).mechanics, null); refused(u, () => start(u, 'engrenage'), 'mechanics_off');
  assert.ok(!view(u).catalog.some(x => x.id === M.TYPE && x.status === 'active'), 'bâtiment caché');
  const r = M.applyOwnerDecisions(); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r)); assert.deepStrictEqual(M.applyOwnerDecisions(), []); assert.ok(M.isPublic());
  start(u, 'engrenage'); previews.updateSettings(M.KEY, { mode: 'off' }); assert.deepStrictEqual(M.applyOwnerDecisions(), []); assert.ok(!M.isPublic());
  refused(u, () => collect(u), 'mechanics_off'); pub(M.KEY); clock += 10 * MIN; collect(u); assert.strictEqual(stock(u).engrenage, 1, 'lot conservé pendant l\'arrêt');
  previews.updateSettings(M.KEY, { mode: 'off' }); assert.ok(monuments.resources().has('engrenage'), 'pièce possédée : toujours connue'); pub(M.KEY);
});

test('fonte : chaque métal coûte et rend juste ; le fer est inchangé ; aucune gemme, aucun cuivre', () => {
  assert.deepStrictEqual(smelting.DEFAULTS.recipes.lingot_fer, { enabled: true, minutes: 15, level: 1, materials: { minerai_fer: 3, charbon: 1 } });
  assert.deepStrictEqual(smelting.RECIPES.map(r => r.id), ['lingot_fer', 'lingot_or', 'lingot_argent', 'lingot_platine']);
  const mined = monuments.materials();
  for (const { id } of smelting.RECIPES) {
    const u = player({ level: 2 }), x = smelting.settings().recipes[id], b = stock(u);
    for (const m of Object.keys(x.materials)) assert.ok(mined.has(m), `${m} se mine vraiment`);
    melt(u, id, 2); const s = stock(u); for (const [m, q] of Object.entries(x.materials)) assert.strictEqual(b[m] - s[m], 2 * q, m);
    clock += x.minutes * MIN - 1; refused(u, () => take(u), 'smelt_wait'); clock += 1; assert.deepStrictEqual(take(u), { item: id, qty: 1 }, 'un par un');
    clock += x.minutes * MIN; take(u); assert.strictEqual(stock(u)[id], b[id] + 2); refused(u, () => take(u), 'smelt_empty');
  }
});

test('niveau de Fonderie : platine au niveau 2, durée affichée par métal, Forge = niveau 1, lot payé jamais bloqué', () => {
  const u = player(), v = view(u).smelting, by = id => v.recipes.find(r => r.id === id);
  assert.deepStrictEqual([by('lingot_or').locked, by('lingot_argent').locked, by('lingot_platine').locked, by('lingot_platine').needLevel], [false, false, true, 2]);
  assert.deepStrictEqual([by('lingot_fer').nowMs, by('lingot_platine').nowMs], [15 * MIN, 20 * MIN]);
  refused(u, () => melt(u, 'lingot_platine'), 'smelt_level');
  const f = player({ types: ['forge'] }); melt(f, 'lingot_or'); refused(player({ types: ['forge'] }), () => melt(seq && c().prepare('SELECT MAX(id) i FROM users').get().i, 'lingot_platine'), 'smelt_level');
  const top = player({ level: 5 }), t = view(top).smelting.recipes; assert.deepStrictEqual(t.map(r => r.nowMs / MIN), [12, 12, 12, 17]); assert.ok(t.every(r => !r.locked));
  const p = player({ level: 2 }); melt(p, 'lingot_platine'); smelting.updateSettings({ recipes: { lingot_platine: { level: 5, minutes: 60 } } });
  clock += 20 * MIN; assert.deepStrictEqual(take(p), { item: 'lingot_platine', qty: 1 }, 'lot figé'); refused(p, () => melt(p, 'lingot_platine'), 'smelt_level');
  smelting.updateSettings({ recipes: { lingot_platine: { level: 2, minutes: 20 } } }); assert.deepStrictEqual(smelting.settings().recipes, smelting.DEFAULTS.recipes);
  for (const level of [0, 31, null]) err(() => smelting.updateSettings({ recipes: { lingot_or: { level } } }), 'bad_setting');
});

test('stock prêt mélangé : deux métaux gardés à part, comptés ensemble dans la taille du stock, pris une fois', () => {
  const u = player(); melt(u, 'lingot_fer', 2); clock += 30 * MIN; view(u); melt(u, 'lingot_or', 4); clock += 10 * 60 * MIN;
  const v = view(u).smelting; assert.deepStrictEqual([v.out.items, v.out.total, v.job.made, v.job.paused], [{ lingot_fer: 2, lingot_or: 3 }, 5, 3, true], 'stock plein : pause sans perte');
  const b = stock(u), req = rid(), r = smelting.collect(u, { requestId: req }); assert.deepStrictEqual(r.result, { item: 'lingot_fer', qty: 5, items: { lingot_fer: 2, lingot_or: 3 } }); assert.ok(smelting.collect(u, { requestId: req }).duplicate);
  assert.deepStrictEqual([stock(u).lingot_fer - b.lingot_fer, stock(u).lingot_or - b.lingot_or], [2, 3]);
  clock += 15 * MIN; assert.deepStrictEqual(take(u), { item: 'lingot_or', qty: 1 });
});

test('construction : ni lingot, ni planche, ni pièce mécanique ; débit exact', () => {
  const x = village.catalog().find(i => i.id === M.TYPE); assert.deepStrictEqual([x.w, x.h, x.maxCount, x.status], [2, 1, 1, 'active']);
  const made = new Set([...smelting.ITEMS, ...M.PARTS].map(i => i.id).concat('planche_bois')); assert.ok(!Object.keys(x.recipe.materials).some(m => made.has(m)), 'aucune dépendance circulaire');
  const u = player({ types: [], mats: { ...x.recipe.materials }, coins: x.recipe.coins }); village.build(u, { type: M.TYPE, x: 13, y: 17, requestId: rid(), expectRev: view(u).rev });
  assert.deepStrictEqual([stock(u), coins(u)], [{}, 0]); assert.ok(view(u).mechanics); refused(player({ types: [] }), () => start(c().prepare('SELECT MAX(id) i FROM users').get().i, 'engrenage'), 'mechanics_required');
});

test('fabrication : coût exact, échéance, une seule récupération même depuis deux appareils, provenance Fabrication', () => {
  for (const { id } of M.PARTS) {
    const u = player(), x = M.settings().parts[id], b = stock(u), w = coins(u), v = view(u).mechanics; start(u, id, 2, { version: v.version });
    assert.strictEqual(w - coins(u), 2 * x.coins); for (const [m, q] of Object.entries(x.materials)) assert.strictEqual(b[m] - (stock(u)[m] ?? 0), 2 * q, m); assert.strictEqual(x.materials.lingot_fer, 1, 'du fer dans chaque pièce');
    assert.ok(x.minutes >= 5 && x.minutes <= 15); refused(u, () => start(u, id), 'mechanics_busy'); const job = view(u).mechanics.job; clock = job.endsAt - 1; refused(u, () => collect(u), 'mechanics_wait');
    clock = job.endsAt + 5 * 24 * 60 * MIN; const req = rid(); assert.strictEqual(collect(u, { craftId: job.id, requestId: req }).result.owned, 2); assert.ok(M.collect(u, { craftId: job.id, requestId: req }).duplicate); refused(u, () => collect(u, { craftId: job.id }), 'mechanics_empty');
    assert.strictEqual(stock(u)[id], 2); assert.strictEqual(c().prepare('SELECT kind FROM inventory_ledger WHERE user_id = ? AND item = ?').get(u, id).kind, 'crafted');
    assert.deepStrictEqual(require('../server/resourceOrigins').all(monuments.resources()).get(id), ['crafting']);
    err(() => M.start(u, { item: id, requestId: rid() }, { mayWrite: () => false }), 'not_controller');
  }
  const poor = player({ mats: { lingot_fer: 1 } }); refused(poor, () => start(poor, 'engrenage'), 'missing'); const broke = player({ coins: 10 }); refused(broke, () => start(broke, 'ressort'), 'missing');
  const u = player(); refused(u, () => start(u, 'engrenage', 6), 'bad_qty'); refused(u, () => start(u, 'lingot_or'), 'bad_item'); refused(u, () => start(u, 'ressort', 1, { version: 99 }), 'recipe_changed');
  assert.throws(() => c().prepare('DELETE FROM mechanics_crafts').run(), /conservées/);
});

test('aucune conversion : lingots et pièces ni minés, ni vendus ; aucune recette du jeu ne demande de pièce', () => {
  const mined = monuments.materials(), sale = fs.readFileSync(path.join(__dirname, '..', 'server', 'materialSale.js'), 'utf8');
  for (const i of [...M.PARTS, ...smelting.ITEMS]) { assert.ok(!mined.has(i.id), i.id); assert.ok(!sale.includes(i.id), i.id); }
  const all = JSON.stringify([village.catalog(), village.settings(), ...village.catalog().map(t => village.levels(t.id)), smelting.settings(), require('../server/chestKeys').DEFAULTS, require('../server/sawmill').DEFAULTS, require('../server/leather').DEFAULTS]);
  for (const p of M.PARTS) assert.ok(!all.includes(`"${p.id}"`), `${p.id} : aucun blocage de progression`);
});

test('réglages : bornes, version, lot en cours figé, recette en pause récupérable', () => {
  const u = player(); start(u, 'ressort'); const end = view(u).mechanics.job.endsAt;
  assert.ok(M.updateSettings({ maxQty: 3, parts: { ressort: { minutes: 60, coins: 9, enabled: false, materials: { lingot_argent: 4 } } } }).changed); assert.strictEqual(view(u).mechanics.version, 1); assert.strictEqual(view(u).mechanics.job.endsAt, end);
  clock = end; collect(u); assert.strictEqual(stock(u).ressort, 1); refused(u, () => start(u, 'ressort'), 'recipe_off'); refused(u, () => start(u, 'engrenage', 4), 'bad_qty');
  for (const bad of [{ maxQty: 0 }, { parts: { ressort: { minutes: '5' } } }, { parts: { ressort: { coins: -1 } } }, { parts: { ressort: { enabled: 1 } } }, []]) err(() => M.updateSettings(bad), 'bad_setting');
  err(() => M.updateSettings({ parts: { ressort: { materials: { diamant: 1 } } } }), 'bad_recipe'); err(() => M.updateSettings({ parts: { vis: {} } }), 'bad_item');
  M.updateSettings(M.DEFAULTS); assert.deepStrictEqual(M.settings().parts, M.DEFAULTS.parts); assert.strictEqual(M.updateSettings({}).changed, false); assert.strictEqual(M.adminView().stats.made.ressort >= 1, true);
});

test('textes et images : cinq langues, mêmes clés, fichiers présents, usage futur dit clairement', () => {
  const keys = Object.keys(DigMech.TXT.fr).sort(); for (const [l, t] of Object.entries(DigMech.TXT)) { assert.deepStrictEqual(Object.keys(t).sort(), keys, l); assert.ok(Object.values(t).every(x => x && !/b[eê]ta|test\b/i.test(x)), l); }
  assert.strictEqual(DigMech.err('mechanics_busy') !== '', true); assert.strictEqual(DigMech.err('missing'), '');
  for (const i of [...M.PARTS, ...smelting.ITEMS]) { assert.ok(['fr', 'en', 'nl', 'es', 'it'].every(l => i.names[l]), i.id); assert.ok(fs.statSync(path.join(PUB, i.image)).size > 1000, i.image); }
  for (const s of [256, 768]) assert.ok(fs.existsSync(path.join(PUB, `assets/village/v1/mechanics-1-${s}.webp`)));
  const T = require('../server/pushText').TXT; for (const l of Object.keys(T)) assert.ok(T[l].parts, l);
});
