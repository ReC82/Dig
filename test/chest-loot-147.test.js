/**
 * Coffres — consommables rares et coffre simple < 80 % (#147, GO du propriétaire du 19/12/2026).
 *
 * Tables : lignes bomb/rune validées (catalogue #146, paliers commun → rare, quantité 1–3, boutique seulement) ; tables
 * v3 = v2 avec le coffre simple 300–400 (rendement en pièces < 80 %, consommables compris), fragments/boosts/objets/gros
 * lots à probabilité identique, valeur totale < prix. Versement : stock réel + journaux, rune d'un matériau découvert
 * (palier en dessous sinon), plafond 10 par saison, repli sur la ligne « pièces » principale (fonction fermée, objet
 * suspendu, plafond, joueur anonyme). Décision une seule fois, jamais sur des tables modifiées dans le panel.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-chest-loot-147-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const sale         = require('../server/materialSale');
const runes        = require('../server/runes');
const bombs        = require('../server/bombs');
const rewardTables = require('../server/rewardTables');
const chestShop    = require('../server/chestShop');
const chestLoot    = require('../server/chestLoot');

let n = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`loot_user_${++n}`, 'x').lastInsertRowid;
const setMode = (key, mode) => previews.updateSettings(key, { mode, go: 'GO', note: 'test #147' });
function discover(uid, ids) {
  const up = db.getDb().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, 1)
    ON CONFLICT(user_id, stat) DO UPDATE SET value = value + 1`);
  for (const id of ids) up.run(uid, `blocks:${id}`);
}
const costs = { simple: 800, rare: 15_000, antique: 80_000 };
const chanceOf = (table, pred) => { const tot = table.reduce((s, r) => s + r.weight, 0); return table.filter(pred).reduce((s, r) => s + r.weight, 0) / tot; };

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); sale.init(); runes.init(); bombs.init();
  rewardTables.init(); chestLoot.init();
  setMode(monuments.INV_KEY, 'public'); setMode('runes', 'public'); setMode('bombs', 'public');
  if (!db.getActiveSeason()) db.createSeason('Test #147', '2026-12-14 00:00:00', '2027-12-31 23:59:59', 'active');
});

test('validation : bombe du catalogue, rune commune → rare, quantité 1–3, boutique seulement', () => {
  const base = rewardTables.originTables();
  const t = structuredClone(base);
  t.shop.simple.table.push({ weight: 1, type: 'bomb', item: 'petard_terre' }, { weight: 1, type: 'rune', tier: 'peu-commun', qty: 2 });
  const ok = rewardTables.validateTables(t, { costs });
  assert.deepStrictEqual(ok.errors, []);
  assert.deepStrictEqual(ok.tables.shop.simple.table.slice(-2), [
    { weight: 1, type: 'bomb', item: 'petard_terre', qty: 1 }, { weight: 1, type: 'rune', tier: 'peu-commun', qty: 2 }]);
  const bad = structuredClone(base);
  bad.shop.rare.table.push({ weight: 1, type: 'bomb', item: 'nucleaire' }, { weight: 1, type: 'rune', tier: 'epique' },
    { weight: 1, type: 'rune', tier: 'commun', qty: 5 });
  bad.mined.rare.push({ weight: 1, type: 'bomb', item: 'petard_terre' });
  const e = rewardTables.validateTables(bad, { costs }).errors.join('\n');
  assert.match(e, /bombe « nucleaire » inconnue/);
  assert.match(e, /palier de rune « epique » non autorisé/);
  assert.match(e, /quantité entière entre 1 et 3/);
  assert.match(e, /Coffre miné rare.*type « bomb » non autorisé/);
});

test('tables v3 : coffre simple < 80 % (consommables compris), loot existant préservé, valeur totale < prix', () => {
  const vals = chestLoot.values();
  assert.strictEqual(vals.bomb.petard_terre, 5000, 'prix ×10 de #146');
  for (const id of rewardTables.SHOP_IDS) {
    const v2 = rewardTables.V2_SHOP[id].table, v3 = rewardTables.V3_SHOP[id].table;
    // Fragments, boosts, objets et gros lots : même probabilité exacte
    for (const pred of [r => r.type === 'relics', r => r.type === 'boost', r => r.type === 'collection', r => !!r.jackpot]) {
      assert.ok(Math.abs(chanceOf(v2, pred) - chanceOf(v3, pred)) < 1e-6, `${id} : loot existant inchangé`);
    }
    assert.ok(Math.abs(v2.reduce((s, r) => s + r.weight, 0) - v3.reduce((s, r) => s + r.weight, 0)) < 1e-6, 'poids total identique');
    const lootChance = chanceOf(v3, r => r.type === 'bomb' || r.type === 'rune');
    assert.ok(lootChance > 0 && lootChance <= 0.02, `${id} : consommable rare (≤ 2 %)`);
    assert.ok(v3.every(r => r.type !== 'rune' || chestLoot.RUNE_TIERS.includes(r.tier)), 'jamais de rune épique/légendaire');
    const adv = rewardTables.balanceAdvice(v3, costs[id], vals);
    assert.strictEqual(adv.level, 'ok', `${id} : ${JSON.stringify(adv)}`);
    assert.ok(adv.totalRatio < 100, `${id} : valeur totale < prix`);
  }
  const s = rewardTables.balanceAdvice(rewardTables.V3_SHOP.simple.table, 800, vals);
  assert.ok(s.ratio < 80 && s.totalRatio < 80, `coffre simple : ${s.ratio} % en pièces, ${s.totalRatio} % au total`);
  assert.strictEqual(rewardTables.balanceAdvice(rewardTables.V2_SHOP.simple.table, 800, vals).level, 'high', 'v2 : 92 %');
  // Une table qui rend son prix en valeur (consommables compris) est refusée
  const t = structuredClone(rewardTables.originTables());
  t.shop.simple.table.push({ weight: 50, type: 'bomb', item: 'charge_gemmes' });
  assert.match(rewardTables.validateTables(t, { costs }).errors.join('\n'), /consommables compris/);
});

test('versement : bombe et rune réelles, matériau découvert, palier inférieur, journaux en ajout seul', () => {
  const u = newUser();
  const b = chestLoot.grant(u, { type: 'bomb', item: 'bombe_roche', qty: 1 }, { source: 'shop', chestId: 'rare' });
  assert.deepStrictEqual([b.type, b.item, b.qty, b.owned, b.seasonCount, b.seasonCap], ['bomb', 'bombe_roche', 1, 1, 1, 10]);
  assert.strictEqual(bombs.stockOf('real', u).bombe_roche, 1);
  const led = db.getDb().prepare('SELECT kind, ref FROM bomb_ledger WHERE user_id = ?').get(u);
  assert.strictEqual(led.kind, 'admin'); assert.match(led.ref, /^chest147:shop:rare:/);
  assert.strictEqual(chestLoot.grant(u, { type: 'rune', tier: 'commun' }), null, 'aucun matériau découvert → repli');
  discover(u, ['pierre']);
  const rarity = id => runes.priceTable()[id].rarity;
  const r = chestLoot.grant(u, { type: 'rune', tier: rarity('pierre') }, { chestId: 'rare' });
  assert.strictEqual(r?.item, 'pierre', JSON.stringify(r));
  assert.ok(r.name && r.icon, 'nom et icône du matériau');
  assert.strictEqual(runes.stockOf('real', u)[r.item], 1);
  // Palier au-dessus de ce qui est découvert : palier en dessous si possible
  const up = { commun: 'peu-commun', 'peu-commun': 'rare' }[rarity('pierre')];
  if (up) {
    const r2 = chestLoot.grant(u, { type: 'rune', tier: up }, { chestId: 'antique' });
    assert.strictEqual(r2?.item, 'pierre', 'seul matériau découvert, palier en dessous');
  }
  assert.ok(db.getDb().prepare('SELECT COUNT(*) n FROM chest_loot_grants WHERE user_id = ?').get(u).n >= 2);
  assert.throws(() => db.getDb().prepare('DELETE FROM chest_loot_grants').run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare("UPDATE chest_loot_grants SET qty = 9").run(), /ajout seul/);
});

test('plafond 10 par saison, fonction fermée ou objet suspendu → repli', () => {
  const u = newUser();
  for (let i = 0; i < 10; i++) assert.ok(chestLoot.grant(u, { type: 'bomb', item: 'petard_terre' }), `n° ${i + 1}`);
  assert.strictEqual(chestLoot.grant(u, { type: 'bomb', item: 'petard_terre' }), null, '11e : plafond');
  assert.strictEqual(bombs.stockOf('real', u).petard_terre, 10);
  const v = newUser();
  assert.strictEqual(chestLoot.grant(v, { type: 'bomb', item: 'petard_terre', qty: 3 }).qty, 3);
  bombs.updateSettings({ items: { charge_minerai: { enabled: false } } });
  assert.strictEqual(chestLoot.grant(v, { type: 'bomb', item: 'charge_minerai' }), null, 'bombe suspendue');
  bombs.updateSettings({ items: { charge_minerai: { enabled: true } } });
  setMode('bombs', 'off');
  assert.strictEqual(chestLoot.grant(v, { type: 'bomb', item: 'petard_terre' }), null, 'bombes fermées');
  setMode('bombs', 'public');
  assert.strictEqual(chestLoot.grant(null, { type: 'bomb', item: 'petard_terre' }), null, 'anonyme');
});

test('rollChest : ligne consommable versée, sinon ligne « pièces » principale (jamais le gros lot)', () => {
  const real = rewardTables.getPublished;
  const table = [{ weight: 1, type: 'bomb', item: 'petard_terre', qty: 1 }, { weight: 0.000001, type: 'coins', min: 9000, max: 9000, jackpot: true },
    { weight: 0.000001, type: 'coins', min: 300, max: 300 }];
  chestShop.setTablesProvider(() => ({ shop: { simple: { maxPerSeason: null, table }, rare: { maxPerSeason: null, table }, antique: { maxPerSeason: 5, table } }, mined: null }));
  try {
    const data = () => ({ coins: 10_000, coinsCents: 1_000_000, coinSub: 0, walletV: 2 });
    let d = data();
    const a = chestShop.rollChest('simple', d, {}, { grantLoot: row => ({ type: 'bomb', item: row.item, qty: 1 }) });
    assert.deepStrictEqual([a.reward.type, a.reward.item, d.coinsCents], ['bomb', 'petard_terre', 1_000_000 - a.cost * 100]);
    d = data();
    const b = chestShop.rollChest('simple', d, {}, { grantLoot: () => null });
    assert.deepStrictEqual([b.reward.type, b.reward.amount, d.coinsCents], ['coins', 300, 1_000_000 - b.cost * 100 + 30_000]);
    d = data();
    assert.strictEqual(chestShop.rollChest('simple', d).reward.amount, 300, 'sans versement (anonyme/tests) : pièces');
  } finally {
    chestShop.setTablesProvider(() => real().tables);
  }
  assert.strictEqual(chestShop.fallbackCoinsRow([{ type: 'coins', min: 1, max: 2, jackpot: true }]).min, 1);
});

test('décision du propriétaire : v2 → v3 une seule fois ; tables modifiées dans le panel jamais écrasées', () => {
  // Base « production » : v2 publiée le 10/11
  const v1 = rewardTables.getPublished().tables;
  const v2 = { shop: structuredClone(rewardTables.V2_SHOP), mined: structuredClone(v1.mined) };
  for (const id of rewardTables.SHOP_IDS) v2.shop[id].cost = costs[id];
  rewardTables.saveDraft(v2, { costs });
  const pub = rewardTables.publishDraft({ note: 'equilibrage frag', costs });
  const [r] = rewardTables.applyOwnerDecisions(undefined, { costs });
  assert.deepStrictEqual(r, { id: 'issue147-shop-chest-loot-2026-12-20', version: pub.version + 1 });
  const now = rewardTables.getPublished();
  assert.deepStrictEqual(now.tables.mined, v1.mined, 'coffres de la mine inchangés');
  for (const id of rewardTables.SHOP_IDS) {
    assert.strictEqual(now.tables.shop[id].cost, costs[id], 'prix inchangés');
    assert.deepStrictEqual(now.tables.shop[id].table, rewardTables.validateTables({ shop: rewardTables.V3_SHOP, mined: v1.mined }, { costs }).tables.shop[id].table);
  }
  assert.strictEqual(now.tables.shop.simple.table[0].min, 300);
  assert.deepStrictEqual(rewardTables.applyOwnerDecisions(undefined, { costs }), [], 'une seule fois');
  const dec = db.getDb().prepare("SELECT outcome, new_value FROM admin_config_decisions WHERE id = 'issue147-shop-chest-loot-2026-12-20'").get();
  assert.deepStrictEqual(dec, { outcome: 'applied', new_value: `v${pub.version + 1}` });
  // Retour arrière possible depuis le panel (v2 republiée)
  assert.ok(rewardTables.rollbackTo(pub.version, { costs }).version > pub.version + 1);
  // Tables modifiées : décision ignorée, rien écrasé
  const before = rewardTables.getPublished().version;
  const [s] = rewardTables.applyOwnerDecisions([{ id: 'test-147-skip', from: rewardTables.V3_SHOP, to: rewardTables.V3_SHOP, note: 'test' }], { costs });
  assert.deepStrictEqual([s.skipped, rewardTables.getPublished().version], [true, before]);
});

test('fenêtre des chances : lignes bombe avec nom et icône, plafond par saison publié', () => {
  rewardTables.applyOwnerDecisions([{ id: 'test-147-again', from: rewardTables.V2_SHOP, to: rewardTables.V3_SHOP, note: 'test' }], { costs });
  const view = chestShop.describeChests({});
  assert.strictEqual(view.loot.seasonCap, 10);
  const rare = view.chests.find(c => c.id === 'rare').table;
  assert.ok(rare.some(r => r.type === 'bomb' && r.icon && r.names?.fr), JSON.stringify(rare));
  const admin = rewardTables.buildAdminView({ costs });
  assert.deepStrictEqual(admin.loot.runeTiers, ['commun', 'peu-commun', 'rare']);
  assert.ok(admin.shopTypes.includes('bomb') && !admin.minedTypes.includes('bomb'));
});
