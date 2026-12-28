/**
 * Bombes et runes rares des coffres trouvés en minant (#147 phase 2, GO du propriétaire des 19/12 et 28/12/2026).
 *
 * Tables § 7.1 (loot existant inchangé, tirage par tirage) ; décision appliquée une fois ; versement unique par bloc ; repli en pièces
 * × Trésors ; plafond commun de 10 ; blocs falsifiés refusés ; anciennes sauvegardes ; tous les modes d'ouverture ; routes.
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-mine-loot-147-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const rewardTables = require('../server/rewardTables');
const catalog      = require('../server/upgradeCatalog');
const treasure     = require('../server/treasure');
const chestLoot    = require('../server/chestLoot');
const mineLoot     = require('../server/mineLoot');
const bombs        = require('../server/bombs');
const runes        = require('../server/runes');
const monuments    = require('../server/monuments');
const previews     = require('../server/previews');

const conn = () => db.getDb();
const costs = { simple: 2000, rare: 15_000, antique: 80_000 };
const isLoot = r => r.type === 'bomb' || r.type === 'rune';
const setMode = (key, mode) => previews.updateSettings(key, { mode, go: 'GO', note: 'test #147' });
let season, n = 0;

function client() {
  const ctx = { console, Math, JSON, Number, Object, Array, String, Set, Map, Promise, t: k => k, I18n: { getCurrent: () => 'fr', has: () => false },
    UiIcons: { html: () => '' }, localStorage: { getItem: () => null, setItem() {} } };
  vm.createContext(ctx);
  for (const f of ['gameState.js', 'balance.js', 'blocks.js', 'upgrades.js', 'relics.js', 'chests.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8'), ctx, { filename: f });
  return vm.runInContext('({ GameState, Blocks, Chests })', ctx);
}
const SEED = 987654321;
const types = () => blockCatalog.getPublished().types;
/** Premier coffre après `from` dont la ligne tirée vérifie `pred`. */
function find(pred, { from = 1, depth }) {
  for (let seq = from; seq < from + 400_000; seq++) {
    const rarity = treasure.chestRarity({ blockSeed: SEED }, seq, depth, null, [types()], [1]);
    if (!rarity) continue;
    const table = rewardTables.publicMined()[rarity], r = treasure.rollRow(table, SEED, seq, table[0]);
    if (pred(r.row, rarity)) return { seq, depth, rarity, coins: r.coins, row: r.row };
  }
  throw new Error('aucun coffre');
}
function newUser(maxDepth = 900) {
  const id = Number(conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`mine_${++n}`, 'x').lastInsertRowid);
  db.getOrCreateSeasonEntry(season.id, id, null);
  conn().prepare('UPDATE season_rankings SET max_depth = ? WHERE season_id = ? AND user_id = ?').run(maxDepth, season.id, id);
  return id;
}
const save = (c, over = {}) => ({ coins: 1000, coinsCents: 1e5, coinSub: 0, walletV: 2, relicFragments: 3, depth: c.depth + 1, blockSeed: SEED, blockSeq: c.seq, block: { hp: 0 },
  upgrades: { luck: 0, bag: 0, treasure: 0, autodig: 0 }, stats: { totalCoinsEarned: 0 }, seasonStats: { seasonId: season.id }, relics: {},
  lootClaims: [{ seq: c.seq, depth: c.depth, rarity: c.rarity }], ...over });
const bombRow = r => r.type === 'bomb';

test.before(() => {
  db.initDb(); blockCatalog.init(); require('../server/relicCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init();
  require('../server/materialSale').init(); runes.init(); bombs.init(); rewardTables.init(); chestLoot.init(); catalog.init(); treasure.init(); mineLoot.init();
  for (const k of [monuments.INV_KEY, 'runes', 'bombs']) setMode(k, 'public');
  season = db.getActiveSeason();
  if (!season) { db.createSeason('Test #147', '2026-12-28 00:00:00', '2027-12-31 23:59:59', 'active'); season = db.getActiveSeason(); }
});

test('décision : coffres de la mine en vigueur → tables § 7.1, une seule fois ; boutique et prix inchangés ; panel jamais écrasé', () => {
  const v1 = rewardTables.getPublished().tables;
  const only = [rewardTables.OWNER_DECISIONS.find(d => d.family === 'mined')];
  assert.strictEqual(rewardTables.applyOwnerDecisions([{ ...only[0], id: 'essai-skip' }], { costs })[0].skipped, true, 'tables différentes : rien d\'écrasé');
  rewardTables.saveDraft({ shop: v1.shop, mined: rewardTables.V3_MINED }, { costs });
  const base = rewardTables.publishDraft({ costs }).version, before = rewardTables.getPublished().tables;
  assert.strictEqual(rewardTables.applyOwnerDecisions(only, { costs })[0].version, base + 1);
  const now = rewardTables.getPublished().tables;
  assert.deepStrictEqual(now.mined, rewardTables.V4_MINED);
  assert.deepStrictEqual(now.shop, before.shop);
  assert.deepStrictEqual(rewardTables.applyOwnerDecisions(only, { costs }), []);
  assert.deepStrictEqual(rewardTables.validateTables(now, { costs }).errors, []);
});

test('tables : probabilités validées, poids pris sur les pièces, autres récompenses identiques tirage par tirage', () => {
  const want = { commun: 0.5, rare: 1.5, epique: 1.55 };
  for (const id of rewardTables.MINED_IDS) {
    const a = rewardTables.V3_MINED[id], b = rewardTables.V4_MINED[id], sum = t => t.reduce((s, r) => s + r.weight, 0);
    assert.ok(Math.abs(sum(a) - sum(b)) < 1e-9);
    assert.ok(Math.abs(b.filter(isLoot).reduce((s, r) => s + r.weight, 0) / sum(b) * 100 - want[id]) < 1e-3, id);
    assert.deepStrictEqual(b.filter(r => !isLoot(r)).slice(1), a.slice(1), 'poids des autres lignes intacts');
    assert.ok(b.every(r => r.type !== 'rune' || ['commun', 'peu-commun'].includes(r.tier)));
    let loot = 0;
    for (let seq = 1; seq <= 20_000; seq++) {
      const x = treasure.rollRow(a, SEED, seq), y = treasure.rollRow(b, SEED, seq, b[0]);
      if (isLoot(y.row)) { loot++; assert.strictEqual(x.row, a[0], 'pris sur la première ligne de pièces'); assert.strictEqual(x.coins, y.coins, 'repli = montant d\'avant'); }
      else assert.deepStrictEqual([x.row.type, x.row.amount, x.coins], [y.row.type, y.row.amount, y.coins], `${id} ${seq}`);
    }
    assert.ok(loot > 0, id);
  }
  const bad = structuredClone(rewardTables.getPublished().tables);
  bad.mined.rare = [{ weight: 1, type: 'bomb', item: 'petard_terre' }];
  assert.match(rewardTables.validateTables(bad, { costs }).errors.join(), /au moins une ligne de pièces/);
});

test('jeu : même tirage que le serveur ; compte → rien crédité avant le serveur ; invité → pièces', () => {
  const { GameState, Blocks, Chests } = client();
  assert.ok(Chests.applyTables(JSON.parse(JSON.stringify(require('../server/chestShop').describeChests({}).mined))));
  GameState.blockSeed = SEED;
  let loot = 0;
  for (const rarity of rewardTables.MINED_IDS) for (let seq = 1; seq <= 3000; seq++) {
    const table = rewardTables.publicMined()[rarity], s = treasure.rollRow(table, SEED, seq, table[0]);
    const c = Chests.roll(rarity, Blocks.rng(seq, 'reward:chest'));
    assert.strictEqual(c.type, s.row.type);
    if (!isLoot(s.row)) continue;
    loot++;
    assert.deepStrictEqual([c.pending, c.amount], [true, s.coins]);
    const coins = GameState.coins;
    assert.strictEqual(Chests.open(rarity, Blocks.rng(seq, 'reward:chest'), { account: true }).pending, true);
    assert.strictEqual(GameState.coins, coins);
    assert.ok(!Chests.isRemarkable(c), 'pas de ligne au Journal avant la confirmation');
    assert.strictEqual(Chests.open(rarity, Blocks.rng(seq, 'reward:chest')).type, 'coins');
    assert.strictEqual(GameState.coins, coins + s.coins);
  }
  assert.ok(loot > 20, `${loot}`);
});

test('bombe versée une fois dans le stock réel : aucune pièce, aucun multiplicateur, rejeu refusé', () => {
  const uid = newUser(), c = find(bombRow, { depth: 300 }), data = save(c);
  data.lootClaims[0].item = 'charge_gemmes'; data.lootClaims[0].coins = 1e9;
  const r = mineLoot.claimInto(uid, data);
  assert.deepStrictEqual([r.results[0].reward.type, r.results[0].reward.item, r.coins, data.coins, data.relicFragments, data.lootClaims], ['bomb', c.row.item, 0, 1000, 3, undefined]);
  assert.deepStrictEqual({ ...bombs.stockOf('real', uid) }, { [c.row.item]: 1 });
  for (let i = 0; i < 2; i++) {
    const again = save(c); again.lootClaims.push({ ...again.lootClaims[0] });
    assert.deepStrictEqual(mineLoot.claimInto(uid, again).results.map(x => x.code), ['already', 'already']);
  }
  assert.strictEqual(bombs.stockOf('real', uid)[c.row.item], 1);
  assert.deepStrictEqual(conn().prepare('SELECT source, chest_id, ref FROM chest_loot_grants WHERE user_id = ?').all(uid), [{ source: 'mine', chest_id: c.rarity, ref: `mine:${SEED}:${c.seq}` }]);
  assert.throws(() => conn().prepare('UPDATE mine_chest_claims SET base = 5').run(), /ajout seul/);
  // Trésors ne paie rien sur ce coffre
  const t = save(c, { lootClaims: undefined, upgrades: { treasure: 1 }, treasureClaims: [{ seq: c.seq, depth: c.depth }] });
  conn().prepare("INSERT INTO treasure_buys (user_id, season_id, level, cost, kind, at_seq, depth, version) VALUES (?, ?, 1, 200, 'buy', 1, 20, 1)").run(uid, season.id);
  assert.strictEqual(treasure.claimInto(uid, t).results[0].code, 'no_coins');
});

test('rune : matériau déjà découvert ; sinon pièces du coffre, multipliées par Trésors', () => {
  const c = find(r => r.type === 'rune' && r.tier === 'commun', { depth: 200 });
  const none = newUser(), data = save(c, { upgrades: { treasure: 1 } });
  conn().prepare("INSERT INTO treasure_buys (user_id, season_id, level, cost, kind, at_seq, depth, version) VALUES (?, ?, 1, 200, 'buy', 1, 20, 1)").run(none, season.id);
  const mult = catalog.getPublished().upgrades.find(u => u.id === 'treasure').mults[0];
  assert.deepStrictEqual(mineLoot.claimInto(none, data).results[0].reward, { type: 'coins', amount: c.coins, mult });
  assert.deepStrictEqual([data.coins, data.stats.totalCoinsEarned], [1000 + c.coins * mult, c.coins * mult]);
  const known = newUser();
  const item = Object.values(runes.priceTable()).find(p => p.rarity === 'commun' && p.enabled).item;
  conn().prepare('INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, 1)').run(known, `blocks:${item}`);
  const r = mineLoot.claimInto(known, save(c)).results[0].reward;
  assert.deepStrictEqual([r.type, r.item, runes.stockOf('real', known)[item]], ['rune', item, 1]);
});

test('plafond commun boutique + mine de 10 par saison ; bombes fermées ou suspendues → pièces', () => {
  const uid = newUser(), c = find(bombRow, { depth: 300 });
  for (let i = 0; i < 10; i++) assert.ok(chestLoot.grant(uid, { type: 'bomb', item: 'petard_terre' }));
  const d = save(c);
  assert.deepStrictEqual(mineLoot.claimInto(uid, d).results[0].reward, { type: 'coins', amount: c.coins, mult: 1 });
  assert.strictEqual(d.coins, 1000 + c.coins);
  assert.strictEqual(mineLoot.claimInto(uid, save(c)).results[0].code, 'already', 'repli payé une seule fois');
  setMode('bombs', 'off');
  assert.strictEqual(mineLoot.claimInto(newUser(), save(c)).results[0].reward.type, 'coins');
  setMode('bombs', 'public');
  bombs.updateSettings({ items: { [c.row.item]: { enabled: false } } });
  assert.strictEqual(mineLoot.claimInto(newUser(), save(c)).results[0].reward.type, 'coins');
  bombs.updateSettings({ items: { [c.row.item]: { enabled: true } } });
});

test('réclamations falsifiées ou prématurées ; ancienne sauvegarde ; autre saison', () => {
  const uid = newUser(200), c = find(bombRow, { depth: 300 }), code = d => mineLoot.claimInto(uid, d).results[0]?.code;
  const early = save(c);
  assert.deepStrictEqual([code(early), early.lootClaims.length], ['not_validated', 1], 'profondeur pas encore validée : gardé');
  conn().prepare('UPDATE season_rankings SET max_depth = 301 WHERE user_id = ?').run(uid);
  assert.strictEqual(code(save(c, { blockSeq: c.seq - 1 })), 'not_broken');
  assert.strictEqual(code(save(c, { depth: c.depth })), 'not_broken');
  assert.strictEqual(code(save(c, { blockSeed: 'x' })), 'bad_block');
  assert.strictEqual(code(save(c, { seasonStats: { seasonId: season.id + 50 } })), 'season');
  const coin = find(r => r.type === 'coins', { depth: 300 });
  assert.strictEqual(code(save(coin)), 'no_loot');
  let plain = 1; while (treasure.chestRarity({ blockSeed: SEED }, plain, 300, null, [types()], [1])) plain++;
  assert.strictEqual(code(save({ seq: plain, depth: 300 })), 'not_chest');
  const old = save(c, { lootClaims: undefined }); delete old.lootClaims;
  assert.deepStrictEqual(mineLoot.claimInto(uid, old), { results: [], coins: 0, changed: false });
  assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM mine_chest_claims WHERE user_id = ?').get(uid).n, 0);
  assert.strictEqual(mineLoot.claimInto(uid, early).results[0].reward.type, 'bomb', 'puis versé une fois validé');
});

test('main, Auto-Dig, clé et Rage : une seule ouverture commune ; remises à zéro effacent l\'attente', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.strictEqual((main.match(/Chests\.open\(/g) ?? []).length, 1);
  assert.strictEqual((main.match(/_mineLoot\(/g) ?? []).length, 2, 'définition + ouverture commune');
  for (const f of ['_keyDestroy', '_rageDestroy']) assert.match(main.slice(main.indexOf(`function ${f}(`)).slice(0, 1600), /handleBlockDestroyed\(/, f);
  assert.match(main, /GameState\.lootClaims\s+= \[\];\s*\n\s*GameState\.treasureClaims\s+= \[\];\s*\n\s*GameState\.upgrades/);
  const re = new RegExp(/const _PLAY_WRITE_RE = \/(.*)\/;/.exec(main)[1]);
  assert.ok(re.test('/api/me/chest/claim'), 'écriture de jeu signée (#150)');
});

test('routes : connexion exigée, bombe versée, second envoi sans effet, autre appareil refusé', async t => {
  const PORT = process.env.DIG_TEST_PORT_MINE_LOOT || '3211', BASE = `http://127.0.0.1:${PORT}`, file = path.join(dir, 'http.sqlite');
  await conn().backup(file);
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT, NODE_ENV: 'test', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: file, ADMIN_SECRET: crypto.randomBytes(16).toString('hex'), SESSION_SECRET: crypto.randomBytes(16).toString('hex') } });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  t.after(() => server.kill());
  let up = false;
  for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); } }
  assert.ok(up, log);
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
    const set = res.headers.getSetCookie?.() ?? []; if (set.length) cookie = set.map(c => c.split(';')[0]).join('; ');
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  assert.strictEqual((await call('POST', '/api/me/chest/claim', {})).status, 401);
  assert.strictEqual((await call('POST', '/api/register', { username: 'mine_http', email: 'mine@example.invalid', password: 'secret123' })).status, 200);
  const pc = crypto.randomUUID(), phone = crypto.randomUUID(), c = find(bombRow, { depth: 2 });
  assert.strictEqual((await call('POST', '/api/me/play/claim', { controllerId: pc })).status, 200);
  const s = await call('POST', '/api/me/save', { data: { ...save(c), saveVersion: 23, lastSaveTime: Date.now() }, baseRevision: null, controllerId: pc });
  assert.strictEqual(s.status, 200, JSON.stringify(s.body));
  const h = new (require('better-sqlite3'))(file);
  const uid = h.prepare("SELECT id FROM users WHERE username = 'mine_http'").get().id;
  h.prepare('INSERT OR IGNORE INTO season_rankings (season_id, user_id) VALUES (?, ?)').run(season.id, uid);
  h.prepare('UPDATE season_rankings SET max_depth = 50 WHERE user_id = ?').run(uid);
  assert.strictEqual((await call('POST', '/api/me/chest/claim', { controllerId: phone })).status, 409);
  const r = await call('POST', '/api/me/chest/claim', { controllerId: pc });
  assert.deepStrictEqual([r.status, r.body.results?.[0]?.reward?.type], [200, 'bomb'], JSON.stringify(r.body));
  assert.ok(r.body.revision > s.body.revision);
  assert.deepStrictEqual((await call('POST', '/api/me/chest/claim', { controllerId: pc })).body.results, []);
  assert.strictEqual(h.prepare('SELECT SUM(qty) q FROM bomb_stock WHERE user_id = ?').get(uid).q, 1);
  h.close();
});
