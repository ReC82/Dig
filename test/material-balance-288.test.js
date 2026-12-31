/**
 * #288 — matériaux : coûts du village (date, panel respecté, retour arrière exact), rendement profond (début de saison, profondeur de chaque bloc, aucun double
 * crédit), prime de rareté (jamais de boucle rentable, plafond du jour gardé) et besoins des prochains chantiers.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
const at = iso => test.mock.timers.setTime(Date.parse(iso));
test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-05T10:00:00Z') });   // #234 : saison du 04/01, une semaine avant le rendement profond
process.env.DB_FILE = path.join(makeTmpDir('dig-balance-288-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), village = require('../server/village'), P = require('../server/villageParcels');
const B = require('../server/materialBalance'), R = require('../server/miningRules'), S = require('../server/seasons'), O = require('../server/autodigOffline'), C = require('../server/miningCurve');
const sale = require('../server/materialSale'), shop = require('../server/materialShop'), runes = require('../server/runes'), bombs = require('../server/bombs');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), T = Date.parse('2026-12-31T00:00:00Z');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`));
let n = 0;
const user = (coins = 1000) => { const u = Number(c().prepare("INSERT INTO users (username, password_hash) VALUES (?, 'x')").run(`m288_${++n}`).lastInsertRowid); db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 0, relicFragments: 0 })); return u; };
const give = (u, item, q) => monuments.adjustStock('real', u, item, q, { kind: 'admin', ref: rid() }), stock = u => monuments.stockOf('real', u);
const tables = () => JSON.stringify([c().prepare('SELECT type, level, recipe, duration_sec, effects FROM village_levels ORDER BY type, level').all(), c().prepare('SELECT id, recipe FROM village_catalog ORDER BY id').all(), village.settings().parcelRanks, village.settings().parcelCoins]);
const build = id => village.catalog().find(x => x.id === id).recipe;

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); O.init(); require('../server/badges').init(); village.init(); village.applyOwnerDecisions();
  for (const m of ['crops', 'smelting', 'chestKeys', 'creatures', 'creatureExplore']) require(`../server/${m}`).init();
  sale.init(); shop.init(); runes.init(); bombs.init();
  for (const k of ['inventory', 'village', 'crops', 'smelting', 'chest_keys', 'material_sale', 'material_shop']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #288' });
  village.applyParcelWorks(); village.applyHouseLevels();
});

test('barème : lingots, argile, granite et pierre jamais en hausse, quantités raisonnables', () => {
  for (const s of [...B.RANK_STEPS, ...B.LEVEL_STEPS, ...B.BUILD_STEPS]) {
    for (const k of ['argile', 'lingot_fer', 'granite', 'pierre', 'planche_bois']) assert.ok((s.after[k] || 0) <= (s.before[k] || 0), `${s.rank ?? s.type} ${k}`);
    assert.ok(Object.keys(s.after).length <= 4);
  }
  assert.strictEqual(B.RANKS_288.length, 48); assert.strictEqual(new Set(B.RANK_STEPS.map(s => s.rank)).size, B.RANK_STEPS.length);
  [...P.RANKS_199, ...P.RANKS_258].forEach((r, i) => { const s = B.RANK_STEPS.find(x => x.rank === i + 1); if (s) assert.deepStrictEqual({ ...r.materials }, s.before, `rang ${i + 1}`); assert.deepStrictEqual([B.RANKS_288[i].durationSec, B.RANKS_288[i].houseLevel], [r.durationSec, r.houseLevel]); });
});

test('coûts : rien avant la date, tout ensuite, une fois ; stocks et chantiers intacts ; retour arrière exact ; panel respecté', () => {
  assert.strictEqual(db.getAdminConfig()[B.COSTS], '2026-12-31');
  const first = tables(), players = () => JSON.stringify(['village_plots', 'village_parcels', 'village_buildings', 'inventory_stock', 'user_saves'].map(t => c().prepare(`SELECT * FROM ${t}`).all())), u = user(); give(u, 'pierre', 9); const was = players();
  assert.strictEqual(B.sync({ now: T - 1 }), null); assert.strictEqual(tables(), first);
  const r = B.sync({ now: T }); assert.deepStrictEqual([r.active, r.kept, r.changed], [true, [], B.RANK_STEPS.length + B.LEVEL_STEPS.length + B.BUILD_STEPS.length]); assert.strictEqual(B.sync({ now: T + 1 }), null); assert.strictEqual(players(), was);
  assert.deepStrictEqual(village.settings().parcelRanks.map(x => ({ ...x.materials })), B.RANKS_288.map(x => ({ ...x.materials })));
  assert.deepStrictEqual({ ...build('puits').materials }, B.BUILD_STEPS[0].after); assert.strictEqual(build('puits').coins, 5000, 'pièces inchangées');
  const house = village.levels('maison').find(l => l.level === 10); assert.deepStrictEqual([house.recipe.coins, house.recipe.materials.lingot_fer], [16_000_000, 6]);
  // #276 s'applique ensuite sur les mêmes bâtiments (Puits, Ferme) sans rien écraser
  const A = require('../server/advancedCosts'); assert.deepStrictEqual(A.sync({ now: Date.parse('2027-01-04T00:00:00Z') }).kept, []); assert.deepStrictEqual({ ...village.levels('puits').find(l => l.level === 2).recipe.materials }, { pierre: 30, gres: 10, argile: 3 });
  db.setAdminConfig(A.FROM, A.NEVER); A.sync();
  db.setAdminConfig(B.COSTS, B.NEVER); assert.strictEqual(B.sync({ now: T + 2 }).active, false); assert.strictEqual(tables(), first, 'anciens coûts à l\'identique');
  const ranks = village.settings().parcelRanks.map(x => ({ ...x })); ranks[0] = { ...ranks[0], materials: { pierre: 7 } }; village.updateSettings({ parcelRanks: ranks }, { actor: 'panel' });
  db.setAdminConfig(B.COSTS, '2026-12-31'); assert.deepStrictEqual(B.sync().kept, ['extension 1']); assert.deepStrictEqual({ ...village.settings().parcelRanks[0].materials }, { pierre: 7 });
});

const depth = (u, d) => db.upsertDepthTracking(u, { ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0, last_gap: 0, updated_ms: Date.now(), ...db.getDepthTracking(u), season_id: db.getActiveSeason().id, accepted_depth: d });
function save(u, d, blocks) {
  depth(u, d);
  for (const [id, k] of Object.entries(blocks)) c().prepare('INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = value + excluded.value').run(u, `blocks:${id}`, k);
  return monuments.processSave(u)?.credited;
}

test('rendement profond : règle de #266 jusqu\'au reset du 11/01, puis profondeur réelle de chaque bloc, une seule fois', () => {
  const now = () => S.buildCurrentSeasonResponse(null).config; let u = user();
  assert.strictEqual(now().materialYields, null); save(u, 800, {}); assert.deepStrictEqual(save(u, 820, { pierre: 5, granite: 2 }), { pierre: 10, granite: 4 });
  assert.match(B.validateConfigValue(B.YIELD, '2027-01-04').error, /saison en cours/); assert.deepStrictEqual(B.validateConfigValue(B.YIELD, 'jamais'), { value: 'jamais' });
  at('2027-01-11T00:00:30Z'); assert.deepStrictEqual(now().materialYields, B.DEEP_YIELDS); assert.strictEqual(now().miningCurve, 1, 'PV inchangés'); assert.match(B.validateConfigValue(B.YIELD, 'jamais').error, /saison en cours/);
  assert.match(B.validateConfigValue(B.YIELD_END, '2027-01-11').error, /saison en cours/); assert.deepStrictEqual(B.validateConfigValue(B.YIELD_END, '2027-01-18'), { value: '2027-01-18' });
  assert.strictEqual(B.yieldsOf({ start_at: '2027-01-18 00:00:00' }, { ...db.getAdminConfig(), [B.YIELD_END]: '2027-01-18' }), null, 'retour arrière au lundi choisi');
  u = user(); save(u, 240, {}); assert.deepStrictEqual(save(u, 250, { pierre: 5 }), { pierre: 5 });
  assert.deepStrictEqual(save(u, 300, { pierre: 10, minerai_fer: 2 }), { pierre: 20, minerai_fer: 4 });
  save(u, 500, {}); assert.deepStrictEqual(save(u, 540, { pierre: 10, granite: 5, diamant: 1 }), { pierre: 20, granite: 15, diamant: 1 });
  save(u, 740, {}); assert.deepStrictEqual(save(u, 760, { pierre: 10, minerai_fer: 10 }), { pierre: 25, minerai_fer: 35 }, 'passage à 750 m : moitié avant, moitié après');
  assert.deepStrictEqual(save(u, 780, { charbon: 4, granite: 3 }), { charbon: 12, granite: 12 }); assert.deepStrictEqual(save(u, 780, {}), {}, 'sauvegarde rejouée : rien');
  const est = y => O.estimate({ secs: 14_400, dps: 14, depth: 800, isMaterial: () => true, rand: (() => { let i = 0; return () => ((i++ * 0.618) % 1); })(), curve: C.of(1), yields: y });
  assert.strictEqual(est(null).blocks, est(B.DEEP_YIELDS).blocks); assert.ok(est(B.DEEP_YIELDS).items.pierre === est(null).items.pierre / 2 * 3);
});

test('prime de rareté : sous le seuil seulement, jamais au-dessus de l\'achat ni rentable par rune ou bombe, prix changé refusé', () => {
  const base = sale.priceTable(); assert.strictEqual(sale.offerTable('real').pierre.unitCents, base.pierre.unitCents, 'éteinte tant que non décidée');
  for (const m of [runes, bombs]) for (const f of ['applyOwnerDecisions', 'applyPriceDecisions']) if (m[f]) m[f]();
  sale.applyPriceDecisions(); require('../server/accessiblePrices134').applyDecision(); assert.strictEqual(B.applyDemandDecision(), true); assert.strictEqual(B.applyDemandDecision(), null);
  const t = sale.priceTable(), o = sale.offerTable('real'), buy = shop.buyTable(), rt = runes.priceTable(), per = runes.settings().blocksPerRune;
  assert.ok(Object.values(o).filter(x => x.wanted).length >= 5);
  for (const [id, x] of Object.entries(o)) {
    const units = B.unitsOf(B.DEEP_YIELDS, id, 5000); if (!x.wanted) { assert.strictEqual(x.unitCents, t[id].unitCents); continue; }
    assert.ok(x.unitCents <= sale.settings().dailyCapCents, `${id} : une unité reste vendable`);
    assert.ok(x.unitCents > t[id].unitCents && x.unitCents < buy[id].buyCents, id); if (rt[id]?.enabled) assert.ok(x.unitCents * per * units < rt[id].priceCents, `rune ${id}`);
    for (const b of bombs.catalog()) if (b.compat.includes(id)) assert.ok(x.unitCents * units < b.priceCents, `bombe ${b.item} ${id}`);
  }
  assert.deepStrictEqual(o, sale.offerTable('real')); assert.ok(Object.values(sale.offerTable('sandbox')).every(x => !x.wanted));
  const u = user(), view = sale.playerView((give(u, 'pierre', 120), u)); assert.ok(view.wanted.includes('pierre')); assert.strictEqual(view.prices.pierre, o.pierre.unitCents);
  err(() => sale.sell(u, { item: 'pierre', qty: 1, unitCents: t.pierre.unitCents, requestId: rid() }), 'price_changed');
  const s = sale.sell(u, { item: 'pierre', qty: 60, unitCents: o.pierre.unitCents, requestId: rid() }); assert.strictEqual(s.totalCents, 60 * o.pierre.unitCents); assert.strictEqual(shop.poolOf('real').pierre, 60);
  assert.strictEqual(sale.playerView(u).prices.pierre, t.pierre.unitCents, 'stock commun regarni : prix normal'); assert.strictEqual(shop.playerView(u).items.find(i => i.item === 'pierre').wanted, false);
  // Racheter puis revendre au prix majoré perd toujours des pièces
  const b = user(1_000_000), had = JSON.parse(db.getUserSave(b).data).coinsCents; shop.buy(b, { item: 'pierre', qty: 60, unitCents: buy.pierre.buyCents, requestId: rid() }); sale.sell(b, { item: 'pierre', qty: 60, unitCents: sale.offerTable('real').pierre.unitCents, requestId: rid() });
  assert.ok(JSON.parse(db.getUserSave(b).data).coinsCents < had); assert.strictEqual(stock(b).pierre ?? 0, 0);
  const cents = sale.offerTable('real').minerai_or.unitCents, tooMany = Math.floor(sale.settings().dailyCapCents / cents) + 1;
  give(u, 'minerai_or', tooMany); err(() => sale.sell(u, { item: 'minerai_or', qty: tooMany, unitCents: cents, requestId: rid() }), 'daily_cap');
  db.setAdminConfig(B.DEMAND_PCT, '0'); assert.ok(Object.values(sale.offerTable('real')).every(x => !x.wanted)); db.setAdminConfig(B.DEMAND_PCT, '80');
  for (const [k, v] of [[B.DEMAND_PCT, '201'], [B.DEMAND_PCT, '-1'], [B.DEMAND_STOCK, 'x'], [B.COSTS, '2027-02-30'], [B.YIELD, 'demain']]) assert.ok(B.validateConfigValue(k, v).error, `${k} ${v}`); assert.strictEqual(B.validateConfigValue('autre', '1'), null);
});

test('besoins des prochains chantiers : prochains niveaux et prochaine extension, rien d\'un autre joueur', () => {
  const u = user(); c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u); c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0)").run(u);
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(u);
  const v = village.playerView(u), want = {}; for (const r of [v.buildings[0].next?.recipe, v.nextParcel.recipe]) for (const [k, q] of Object.entries(r?.materials ?? {})) want[k] = (want[k] ?? 0) + q;
  assert.ok(Object.keys(want).length); assert.deepStrictEqual(sale.playerView(u).planned, want); assert.deepStrictEqual(sale.playerView(user()).planned, {});
});

test('outil de mesure : dépenses classées par usage, apport par destination, essais et autres joueurs jamais confondus', () => {
  const u = user(), v = user(), put = (id, kind, item, delta, ref) => c().prepare("INSERT INTO inventory_ledger (user_id, kind, item, delta, qty_after, ref, created_at) VALUES (?, ?, ?, ?, 0, ?, '2027-06-02 10:00:00')").run(id, kind, item, delta, ref);
  const op = (id, kind, ref, payload) => c().prepare("INSERT INTO village_ops (scope, user_id, kind, request_id, payload) VALUES ('real', ?, ?, ?, ?)").run(id, kind, ref, JSON.stringify(payload));
  op(u, 'upgrade', 'w-1', { type: 'forge' }); op(u, 'parcel', 'w-2', { px: 1 }); op(v, 'build', 'w-2', { type: 'puits' });
  put(u, 'village', 'minerai_fer', -20, 'w-1'); put(u, 'village', 'minerai_fer', -7, 'w-2'); put(u, 'incubator', 'charbon', -9, 'w-3'); put(u, 'mined', 'rubis', 4, 'w-4');
  const trip = (id, test, zone) => Number(c().prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, status, started_ms, ends_ms, stamina_cost, loot, params, created_at) VALUES (?, ?, 'x', ?, ?, 'claimed', 0, 7200000, 0, '[]', '{}', '2027-06-02 10:00:00')").run(rid(), id, test, zone).lastInsertRowid);
  const loot = (id, e, item, qty, credited) => c().prepare('INSERT INTO creature_explore_loot (user_id, exploration_id, item, qty, test, credited) VALUES (?, ?, ?, ?, ?, ?)').run(id, e, item, qty, 1 - credited, credited);
  loot(u, trip(u, 0, 'lisiere'), 'pierre', 6, 1); loot(u, trip(u, 1, 'lisiere'), 'pierre', 50, 0);
  c().pragma('wal_checkpoint(TRUNCATE)');
  const out = require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'balance', 'materials-288-watch.js'), '--db', process.env.DB_FILE, '--from', '2027-06-01', '--to', '2027-06-30'], { encoding: 'utf8', timeout: 60_000 });
  const uses = out.slice(out.indexOf('| Dépensé pour'), out.indexOf('| Destination')), row = (txt, id) => txt.split('\n').find(l => l.startsWith(`| ${id} |`)) ?? '';
  assert.equal(row(uses, 'minerai_fer'), '| minerai_fer | 0 | 7 | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |', 'la Forge et l\'extension ne se mélangent pas, même identifiant de requête chez un autre joueur');
  assert.equal(row(uses, 'charbon'), '| charbon | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 0 | 0 | 0 |');
  assert.equal(row(out, 'lisiere'), '| lisiere | 1 | 2 | 0 | 6 | 0 | 0 | 0 | 0 | 0 | 3 |', 'une exploration d\'essai ne compte pas');
  assert.match(row(out, 'rubis'), /^\| rubis \| 4 \|/);
});
