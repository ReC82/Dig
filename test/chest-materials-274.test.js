/**
 * #274 — lot de matériaux communs des coffres de la mine : tirage séparé et identique au jeu, crédit unique et borné par les coffres validés, décision
 * appliquée une fois, panel (brouillon, préréglage, retour arrière), réclamations falsifiées, essai rapide isolé.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');
const ROOT = path.join(__dirname, '..');
process.env.DB_FILE = path.join(makeTmpDir('dig-chest-materials-274-'), 'unit.sqlite');

const db       = require('../server/db');
const catalog  = require('../server/blockCatalog');
const rewards  = require('../server/rewardTables');
const treasure = require('../server/treasure');
const mineLoot = require('../server/mineLoot');
const lots     = require('../server/mineLots');
const monuments = require('../server/monuments');
const previews = require('../server/previews');
const Lots     = require('../public/js/chestLots');
const chestTrial = require('../server/chestTrial');
const conn = () => db.getDb(), costs = { simple: 2000, rare: 15_000, antique: 80_000 }, SEED = 987654321;
const IDS = { commun: 'vieille_caisse', rare: 'coffre_bois', epique: 'coffre_fer' };
const DECISION = rewards.OWNER_DECISIONS.filter(d => d.family === 'materials');
let season, n = 0;

function newUser(chests = 5, maxDepth = 900) {
  const id = Number(conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`lot_${++n}`, 'x').lastInsertRowid);
  db.getOrCreateSeasonEntry(season.id, id, null);
  conn().prepare('UPDATE season_rankings SET max_depth = ? WHERE season_id = ? AND user_id = ?').run(maxDepth, season.id, id);
  validated(id, chests);
  return id;
}
const validated = (id, v) => conn().prepare("INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'blocks:coffre_bois', ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value").run(id, v);
/** Coffres successifs du vrai tirage, un mètre par bloc. */
function chests(count, from = 100) {
  const out = [];
  for (let seq = from; out.length < count; seq++) { const rarity = treasure.chestRarity({ blockSeed: SEED }, seq, seq, null, [catalog.getPublished().types], [1]); if (rarity) out.push({ seq, depth: seq, rarity }); }
  return out;
}
const save = (list, over = {}) => { const z = list[list.length - 1]; return { coins: 1000, coinsCents: 1e5, coinSub: 0, walletV: 2, relicFragments: 3, depth: z.depth + 1, blockSeed: SEED, blockSeq: z.seq, block: { hp: 0 },
  upgrades: { luck: 0, bag: 0, treasure: 0, autodig: 0 }, stats: {}, seasonStats: { seasonId: season.id }, relics: {}, lotClaims: list.map(c => ({ ...c })), ...over }; };
const stock = u => Object.fromEntries(Lots.ITEMS.map(i => [i, monuments.stockOf('real', u)[i] ?? 0]).filter(([, q]) => q));
const sum = list => { const o = {}; for (const c of list) for (const i of lots.rollLot(rewards.publicMaterials()[c.rarity], SEED, c.seq)) o[i.item] = (o[i.item] ?? 0) + i.qty; return o; };
const codes = r => r.results.map(x => x.code ?? 'ok');

test.before(() => {
  db.initDb(); catalog.init(); require('../server/relicCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/materialSale').init(); require('../server/runes').init(); require('../server/bombs').init();
  rewards.init(); require('../server/chestLoot').init(); require('../server/upgradeCatalog').init(); treasure.init(); mineLoot.init(); lots.init();
  previews.updateSettings(monuments.INV_KEY, { mode: 'public', go: 'GO', note: 'test 274' });
  season = db.getActiveSeason();
  if (!season) { db.createSeason('Test #274', '2026-12-28 00:00:00', '2027-12-31 23:59:59', 'active'); season = db.getActiveSeason(); }
});

test('décision : lots publiés une seule fois, coffres et boutique identiques ; avant elle, aucun lot', () => {
  const u = newUser(), [c] = chests(1);
  assert.deepStrictEqual([codes(lots.claimInto(u, save([c]))), stock(u)], [['no_lot'], {}]);
  const before = rewards.getPublished();
  assert.strictEqual(rewards.applyOwnerDecisions(DECISION, { costs })[0].version, before.version + 1);
  const now = rewards.getPublished().tables;
  assert.deepStrictEqual([now.mined, now.shop.rare.table], [before.tables.mined, before.tables.shop.rare.table]);
  assert.deepStrictEqual(now.materials, rewards.V5_MATERIALS);
  assert.deepStrictEqual(rewards.applyOwnerDecisions(DECISION, { costs }), []);
  assert.strictEqual(rewards.applyOwnerDecisions([{ ...DECISION[0], id: 'encore' }], { costs })[0].skipped, true, 'choix du panel jamais écrasé');
  for (const id of rewards.MINED_IDS) assert.ok(now.materials[id].length && now.materials[id].every(l => l.items.every(i => ['pierre', 'charbon'].includes(i.item))), id);
});

test('jeu et serveur : même lot pour chaque bloc ; récompense habituelle inchangée tirage par tirage ; bornes et moyennes', () => {
  const ctx = { console, Math, JSON, Number, Object, Array, String, Set, Map, t: k => k, I18n: { getCurrent: () => 'fr', has: () => false }, UiIcons: { html: () => '' }, localStorage: { getItem: () => null, setItem() {} } };
  vm.createContext(ctx);
  for (const f of ['gameState.js', 'balance.js', 'blocks.js', 'upgrades.js', 'relics.js', 'chestLots.js', 'chests.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js', f), 'utf8'), ctx, { filename: f });
  const { GameState, Blocks, Chests, DigChestLots } = vm.runInContext('({ GameState, Blocks, Chests, DigChestLots })', ctx);
  const api = JSON.parse(JSON.stringify(require('../server/chestShop').describeChests({})));
  assert.ok(Chests.applyTables(api.mined) && Chests.applyLots(api.minedMaterials)); assert.strictEqual(Chests.applyLots({ commun: [{ weight: 1, items: [{ item: 'diamant', min: 1, max: 1 }] }] }), false);
  GameState.blockSeed = SEED;
  for (const r of rewards.MINED_IDS) {
    const got = {}, N = 4000, mean = Lots.stats(rewards.V5_MATERIALS[r]).mean;
    for (let seq = 1; seq <= N; seq++) {
      const a = JSON.parse(JSON.stringify(DigChestLots.roll(Chests.LOTS[r], Blocks.rng(seq, `reward:${DigChestLots.SALT}`)))), b = lots.rollLot(rewards.publicMaterials()[r], SEED, seq);
      assert.deepStrictEqual(a, b);
      const row = rewards.V5_MATERIALS[r].find(l => l.items.map(i => i.item).join() === b.map(i => i.item).join()); b.forEach((x, i) => { assert.ok(x.qty >= row.items[i].min && x.qty <= row.items[i].max); got[x.item] = (got[x.item] ?? 0) + x.qty; });
      assert.strictEqual(Chests.roll(r, Blocks.rng(seq, 'reward:chest')).type, treasure.rollRow(rewards.publicMined()[r], SEED, seq).row.type);
    }
    for (const k of Object.keys(mean)) assert.ok(Math.abs(got[k] / N - mean[k]) < mean[k] * 0.1, `${r} ${k} ${got[k] / N} / ${mean[k]}`);
  }
});

test('crédit : plusieurs coffres, une fois chacun ; rejeu, autre appareil, valeurs du client sans effet ; ni pièces ni bonus', () => {
  const u = newUser(6), list = chests(4), d = save(list); d.lotClaims[0].items = [{ item: 'diamant', qty: 999 }]; d.lotClaims[1].qty = 500;
  assert.deepStrictEqual(codes(lots.claimInto(u, d)), ['ok', 'ok', 'ok', 'ok']);
  assert.deepStrictEqual([stock(u), d.lotClaims, d.coins, d.relicFragments], [sum(list), undefined, 1000, 3]);
  const twice = save(list); twice.lotClaims.push({ ...list[0] });
  assert.deepStrictEqual(codes(lots.claimInto(u, twice)), Array(5).fill('already'));
  assert.deepStrictEqual(stock(u), sum(list));
  const log = conn().prepare("SELECT kind, SUM(delta) d FROM inventory_ledger WHERE user_id = ? GROUP BY kind").all(u);
  assert.deepStrictEqual(log, [{ kind: 'mined_chest', d: Object.values(sum(list)).reduce((a, b) => a + b, 0) }], 'aucun bonus de minage');
  assert.throws(() => conn().prepare("UPDATE mine_chest_lots SET items = '[]'").run(), /ajout seul/);
  assert.deepStrictEqual(lots.history(u).map(h => h.depth), list.map(c => c.depth).reverse());
});

test('borne serveur : jamais plus de lots que de coffres validés ; en attente gardés dans l\'ordre puis versés ; compteurs remis à zéro', () => {
  const u = newUser(1), list = chests(3), d = save(list);
  assert.deepStrictEqual(codes(lots.claimInto(u, d)), ['ok', 'not_validated', 'not_validated']); assert.strictEqual(d.lotClaims.length, 2);
  validated(u, 3); assert.deepStrictEqual(codes(lots.claimInto(u, d)), ['ok', 'ok']); assert.deepStrictEqual(stock(u), sum(list));
  // Graine inventée : aucun coffre de plus validé, donc rien
  const fake = save(list, { blockSeed: SEED + 1 }); for (let i = 0; i < 40; i++) { const s = { ...fake, blockSeed: SEED + 1 + i, lotClaims: fake.lotClaims.map(c => ({ ...c })) }; lots.claimInto(u, s); }
  assert.deepStrictEqual(stock(u), sum(list));
  validated(u, 1); const [next] = chests(1, list[2].seq + 1); assert.deepStrictEqual(codes(lots.claimInto(u, save([next]))), ['ok'], 'remise à zéro (#75)');
});

test('refus : bloc non cassé, pas un coffre, autre saison, profondeur non validée, inventaire fermé ; ancienne sauvegarde', () => {
  const u = newUser(5, 90), [c] = chests(1), one = (over, x = c) => codes(lots.claimInto(u, save([x], over)))[0];
  assert.strictEqual(one(), 'not_validated'); conn().prepare('UPDATE season_rankings SET max_depth = 900 WHERE user_id = ?').run(u);
  assert.strictEqual(one({ depth: c.depth }), 'not_broken'); assert.strictEqual(one({ blockSeed: 'x' }), 'bad_block'); assert.strictEqual(one({ seasonStats: { seasonId: season.id + 9 } }), 'season');
  let p = 100; while (treasure.chestRarity({ blockSeed: SEED }, p, p, null, [catalog.getPublished().types], [1])) p++;
  assert.strictEqual(one({}, { seq: p, depth: p, rarity: 'epique' }), 'not_chest');
  previews.updateSettings(monuments.INV_KEY, { mode: 'off' }); assert.strictEqual(one(), 'closed'); previews.updateSettings(monuments.INV_KEY, { mode: 'public', go: 'GO', note: 'test 274' });
  const old = save([c]); delete old.lotClaims; assert.deepStrictEqual(mineLoot.claimAll(u, old), { results: [], coins: 0, changed: false, lots: [] });
  assert.deepStrictEqual(stock(u), {}); assert.strictEqual(one(), 'ok');
});

test('panel : validation, préréglage et ancienne page gardent les lots, retrait volontaire, retour arrière', () => {
  const pub = () => rewards.getPublished().tables, bad = m => rewards.validateTables({ ...pub(), materials: m }, { costs }).errors.length;
  for (const m of [{ rare: [{ weight: 0, items: [{ item: 'pierre', min: 1, max: 2 }] }] }, { rare: [{ weight: 1, items: [{ item: 'diamant', min: 1, max: 2 }] }] }, { rare: [{ weight: 1, items: [{ item: 'pierre', min: 5, max: 2 }] }] }, { rare: [{ weight: 1, items: [] }] }, { autre: [] }, null, []]) assert.ok(bad(m) > 0, JSON.stringify(m));
  const { materials: _m, ...older } = pub(); older.mined = structuredClone(older.mined); older.mined.commun[0].max += 1;
  assert.deepStrictEqual(rewards.saveDraft(older, { costs }).draft.tables.materials, rewards.V5_MATERIALS);
  const off = structuredClone(pub()); off.materials.commun = []; const s = rewards.saveDraft(off, { costs });
  assert.deepStrictEqual(s.changes.map(c => [c.family, c.id]), [['materials', 'commun']]);
  const v = rewards.publishDraft({ costs }).version, view = rewards.buildAdminView({ costs }); assert.deepStrictEqual(view.published.stats.mined.commun.lots.rows, []); assert.ok(view.lotItems.includes('pierre'));
  const c = chests(20).find(x => x.rarity === 'commun'), u = newUser(); assert.strictEqual(codes(lots.claimInto(u, save([c])))[0], 'no_lot');
  rewards.rollbackTo(v - 1, { costs }); assert.deepStrictEqual(pub().materials, rewards.V5_MATERIALS);
  const sim = rewards.simulate(pub(), { n: 20_000 }).find(r => r.family === 'mined' && r.id === 'rare').materials; for (const m of sim) assert.ok(Math.abs(m.expected - m.observed) < 0.15);
});

test('toutes les ouvertures passent par le même chemin ; attente effacée aux remises à zéro ; coffre de boutique sans lot ; provenance minage', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.strictEqual((main.match(/_chestLot\(/g) ?? []).length, 2, 'définition + ouverture commune'); assert.match(main, /GameState\.lotClaims\s+= \[\];\s*\n\s*GameState\.lootClaims\s+= \[\];/);
  assert.match(main.slice(main.indexOf('function _showShopChestReward(')).slice(0, 900), /_renderChestLot\(null\)/);
  assert.deepStrictEqual(require('../server/resourceOrigins').all(new Map()).get('charbon'), ['mining']);
});

test('essai rapide : ouvert une fois, à la main ou à la clé, mêmes tables ; base entière inchangée (lody et standard)', () => {
  const rid = () => crypto.randomBytes(8).toString('hex'), T = chestTrial.trial;
  conn().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  const lody = newUser(); conn().prepare("UPDATE users SET username = 'lody' WHERE id = ?").run(lody); const std = newUser();
  assert.throws(() => chestTrial.view(std), e => e.code === 'preview_off'); assert.ok(chestTrial.applyOpening().done); assert.strictEqual(chestTrial.applyOpening(), null);
  assert.throws(() => previews.updateSettings('chests_trial', { mode: 'public', go: 'GO', note: 'x' }), e => e.code === 'public_locked');
  const dump = () => JSON.stringify(conn().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(({ name }) => [name, conn().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'chests_trial'" : ''}`).all()]));
  const before = dump();
  for (const u of [lody, std]) {
    const want = {};
    for (const how of ['hand', 'key']) for (const rarity of rewards.MINED_IDS) {
      const req = rid(); T.run('open', u, { rarity, how, requestId: req }); assert.ok(T.run('open', u, { rarity, how, requestId: req }).duplicate);
      const { last } = chestTrial.view(u); assert.deepStrictEqual([last.rarity, last.how, last.lot.length > 0], [rarity, how, true]); for (const i of last.lot) want[i.item] = (want[i.item] ?? 0) + i.qty;
    }
    const v = chestTrial.view(u); assert.deepStrictEqual([v.opened, v.keys.rare, v.stock.materials], [6, chestTrial.KEYS - 1, want]);
    for (let i = 1; i < chestTrial.KEYS; i++) T.run('open', u, { rarity: 'rare', how: 'key', requestId: rid() }); assert.throws(() => T.run('open', u, { rarity: 'rare', how: 'key', requestId: rid() }), e => e.code === 'missing');
    assert.throws(() => T.run('open', u, { rarity: 'antique', how: 'hand', requestId: rid() }), e => e.code === 'bad_choice');
    T.run('reset', u, { requestId: rid() }); assert.strictEqual(chestTrial.view(u).opened, 0);
  }
  assert.strictEqual(dump(), before);
  const X = require('../public/js/chestTrial')._test.TXT; for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(X[l]), Object.keys(X.fr));
});
