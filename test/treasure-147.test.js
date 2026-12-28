/**
 * Trésors — multiplicateur hebdomadaire des pièces des coffres trouvés en minant (#147, GO du propriétaire du 28/12/2026).
 *
 * Tirage rejoué par le serveur = tirage du vrai client ; coffre ×1 puis ×N ; jamais les autres récompenses ni les coffres de la
 * boutique ; achat (prix, profondeur, solde, suspension) ; une seule attribution par bloc ; montants et blocs falsifiés refusés ;
 * coffre d'avant l'achat au tirage de base ; nouvelle saison = ×1 ; ancien onglet ; partie invitée ; barème administrable ; routes.
 * Lancer : npm test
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
const dir = makeTmpDir('dig-treasure-147-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const relicCatalog = require('../server/relicCatalog');
const rewardTables = require('../server/rewardTables');
const catalog      = require('../server/upgradeCatalog');
const treasure     = require('../server/treasure');

const conn = () => db.getDb();
let season, n = 0;

/** Vrai code du jeu, sans navigateur. */
function client() {
  const ctx = { console, Math, JSON, Number, Object, Array, String, Set, Map, Promise, t: (k, p) => `${k}${p ? JSON.stringify(p) : ''}`,
    I18n: { getCurrent: () => 'fr', has: () => false }, UiIcons: { html: () => '' }, localStorage: { getItem: () => null, setItem() {} } };
  vm.createContext(ctx);
  for (const f of ['gameState.js', 'balance.js', 'blocks.js', 'upgrades.js', 'relics.js', 'chests.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8'), ctx, { filename: f });
  }
  return vm.runInContext('({ GameState, Balance, Blocks, Upgrades, Chests })', ctx);
}

const SEED = 123456789;
const types = () => blockCatalog.getPublished().types;
/** Premier coffre `kind` (coins | other) après le numéro `from`, à cette profondeur, selon le serveur. */
function findChest({ from = 1, depth, coins = true, seed = SEED, luck = 1 }) {
  for (let seq = from; seq < from + 5000; seq++) {
    const rarity = treasure.chestRarity({ blockSeed: seed }, seq, depth, null, [types()], [luck]);
    if (!rarity) continue;
    const base = treasure.rollBase(rewardTables.publicMined()[rarity], seed, seq);
    if ((base !== null) === coins) return { seq, depth, rarity, base };
  }
  throw new Error('aucun coffre');
}
const save = (over = {}) => ({
  coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, depth: 100, blockSeed: SEED, blockSeq: 500, block: { hp: 5 },
  upgrades: { luck: 0, bag: 0, treasure: 0, autodig: 0 }, stats: { totalCoinsEarned: 10 }, seasonStats: { seasonId: season.id }, relics: {}, ...over,
});
function newUser(maxDepth = 700) {
  const id = Number(conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`tresor_${++n}`, 'x').lastInsertRowid);
  db.getOrCreateSeasonEntry(season.id, id, null);
  conn().prepare('UPDATE season_rankings SET max_depth = ? WHERE season_id = ? AND user_id = ?').run(maxDepth, season.id, id);
  return id;
}
const SCALE = () => catalog.getPublished().upgrades.find(u => u.id === 'treasure');
const code = fn => { try { fn(); return null; } catch (e) { if (!(e instanceof treasure.TreasureError)) throw e; return e.code; } };
/** Achète jusqu'au niveau voulu dans `data`. */
function buyTo(uid, data, level) {
  for (let l = (data.upgrades.treasure ?? 0) + 1; l <= level; l++) treasure.buyInto(uid, data, { level: l, coins: treasure.costOf(SCALE(), l) });
}

test.before(() => {
  db.initDb(); blockCatalog.init(); relicCatalog.init(); rewardTables.init(); catalog.init(); treasure.init();
  season = db.getActiveSeason();
  if (!season) { db.createSeason('Test #147', '2026-12-14 00:00:00', '2027-12-31 23:59:59', 'active'); season = db.getActiveSeason(); }
});

test('tirage du serveur = tirage du vrai jeu (nature, ligne, montant), avec et sans Chance', () => {
  const { GameState, Blocks, Chests } = client();
  const mined = rewardTables.publicMined();
  assert.ok(Blocks.applyCatalog(JSON.parse(JSON.stringify(blockCatalog.publicCatalog({ format: 2 })))));
  let chests = 0, coins = 0;
  GameState.blockSeed = SEED;
  for (const luck of [0, 6]) {
    const mult = Blocks.luckMultiplier(luck);
    for (let seq = 1; seq <= 1500; seq++) {
      const depth = 1 + (seq * 7) % 900;
      const picked = Blocks._pickType(depth, mult, Blocks.rng(seq, 'type'));
      const id = picked.id;
      assert.strictEqual(treasure.natureId(types(), SEED, seq, depth, mult), id, `bloc ${seq} à ${depth} m`);
      const rarity = treasure.chestRarity({ blockSeed: SEED }, seq, depth, null, [types()], [mult]);
      if (!rarity) continue;
      chests++;
      const r = Chests.roll(rarity, Blocks.rng(seq, 'reward:chest'));
      const base = treasure.rollBase(mined[rarity], SEED, seq);
      assert.strictEqual(base, r.type === 'coins' ? r.amount : null, `coffre ${seq}`);
      if (base !== null) coins++;
    }
  }
  assert.ok(chests > 100 && coins > 50, `${chests} coffres, ${coins} en pièces`);
});

test('×1 sans achat, puis coffre miné multiplié une seule fois', () => {
  const uid = newUser(), data = save();
  const a = findChest({ depth: 90 });
  data.blockSeq = a.seq + 20;
  data.treasureClaims = [{ seq: a.seq, depth: 90, rarity: a.rarity }];
  let r = treasure.claimInto(uid, data);
  assert.deepStrictEqual([r.bonus, r.results[0].code, data.coins], [0, 'no_level', 1e6], 'niveau 0 : ×1');
  assert.strictEqual(data.treasureClaims, undefined);

  buyTo(uid, data, 3);
  const spent = SCALE().costs.slice(0, 3).reduce((s, c) => s + c, 0);
  assert.deepStrictEqual([data.upgrades.treasure, data.coins], [3, 1e6 - spent]);
  const b = findChest({ from: data.blockSeq + 1, depth: 101 });
  Object.assign(data, { blockSeq: b.seq + 1, depth: 102, treasureClaims: [{ seq: b.seq, depth: 101, amount: 999999, base: 999999, mult: 200, bonus: 1e9 }] });
  const before = data.coins;
  r = treasure.claimInto(uid, data);
  const mult = SCALE().mults[2];
  assert.deepStrictEqual(r.results, [{ seq: b.seq, base: b.base, mult, bonus: b.base * (mult - 1) }], 'montant du client ignoré');
  assert.strictEqual(data.coins, before + b.base * (mult - 1));
  assert.strictEqual(data.coinsCents, data.coins * 100, 'portefeuille en centimes');
  assert.strictEqual(data.stats.totalCoinsEarned, 10 + r.bonus);
  assert.strictEqual(data.stats.points, undefined);
  // Même coffre renvoyé (double appareil, rejeu, ancienne sauvegarde) : rien
  data.treasureClaims = [{ seq: b.seq, depth: 101 }, { seq: b.seq, depth: 101 }];
  r = treasure.claimInto(uid, data);
  assert.deepStrictEqual([r.bonus, r.results.map(x => x.code)], [0, ['already', 'already']]);
  assert.strictEqual(data.coins, before + b.base * (mult - 1));
  assert.throws(() => conn().prepare(`INSERT INTO treasure_bonuses (user_id, season_id, seed, seq, depth, rarity, base, level, mult, bonus)
    SELECT user_id, season_id, seed, seq, depth, rarity, base, level, mult, bonus FROM treasure_bonuses WHERE user_id = ?`).run(uid), /UNIQUE/);
  assert.throws(() => conn().prepare('UPDATE treasure_bonuses SET bonus = 0 WHERE user_id = ?').run(uid), /ajout seul/);
});

test('rien sur les autres récompenses, les blocs ordinaires et les blocs non détruits', () => {
  const uid = newUser(), data = save({ depth: 200, blockSeq: 1000 });
  buyTo(uid, data, 1);
  const claim = c => { data.treasureClaims = [c]; const coins = data.coins, r = treasure.claimInto(uid, data); assert.strictEqual(data.coins, coins + r.bonus); return r.results[0]?.code; };
  const other = findChest({ from: 1001, depth: 201, coins: false });
  Object.assign(data, { depth: 202, blockSeq: other.seq + 1 });
  assert.strictEqual(claim({ seq: other.seq, depth: 201 }), 'no_coins', 'relique ou boost : inchangé');
  let plain = data.blockSeq;
  while (treasure.chestRarity(data, plain, 202)) plain++;
  Object.assign(data, { depth: 203, blockSeq: plain + 1 });
  assert.strictEqual(claim({ seq: plain, depth: 202 }), 'not_chest');
  const next = findChest({ from: data.blockSeq + 5, depth: 203 });
  assert.strictEqual(claim({ seq: next.seq, depth: 203 }), 'not_broken', 'bloc à venir');
  assert.strictEqual(claim({ seq: 5, depth: 150 }), 'no_level', 'coffre d\'avant l\'achat');
  assert.strictEqual(claim({ seq: data.blockSeq - 1, depth: 10 }), 'not_broken', 'profondeur incohérente avec le numéro');
  assert.strictEqual(claim({ seq: 'x', depth: 1 }), undefined);
  data.blockSeed = 'pirate';
  assert.strictEqual(claim({ seq: plain, depth: 202 }), 'bad_block');
});

test('coffre ouvert avant l\'achat : jamais multiplié ; profondeur non validée : gardé pour plus tard', () => {
  const uid = newUser(100), data = save({ depth: 100 });
  const old = findChest({ from: 400, depth: 99 });
  data.blockSeq = old.seq + 3;
  buyTo(uid, data, 1);
  data.treasureClaims = [{ seq: old.seq, depth: 99 }];
  assert.strictEqual(treasure.claimInto(uid, data).results[0].code, 'no_level');
  const c = findChest({ from: data.blockSeq + 60, depth: 150 });
  Object.assign(data, { depth: 151, blockSeq: c.seq + 1, treasureClaims: [{ seq: c.seq, depth: 150 }] });
  let r = treasure.claimInto(uid, data);
  assert.deepStrictEqual([r.bonus, r.results[0].code, r.results[0].keep, data.treasureClaims.length], [0, 'not_validated', true, 1]);
  conn().prepare('UPDATE season_rankings SET max_depth = 151 WHERE user_id = ?').run(uid);
  r = treasure.claimInto(uid, data);
  assert.strictEqual(r.bonus, c.base * (SCALE().mults[0] - 1));
  assert.strictEqual(data.treasureClaims, undefined);
});

test('achat : ordre, prix affiché, profondeur, solde, maximum, suspension', () => {
  const uid = newUser(700), u = SCALE();
  const buy = (data, level, coins = treasure.costOf(u, level)) => code(() => treasure.buyInto(uid, data, { level, coins }));
  const data = save({ depth: u.depths[0] - 1 });
  assert.strictEqual(buy(data, 1), 'depth');
  data.depth = u.depths[0];
  assert.strictEqual(buy(data, 2), 'level_changed');
  assert.strictEqual(buy(data, 1, 1), 'stale_price');
  assert.strictEqual(buy({ ...data, coins: 1, coinsCents: 100 }, 1), 'funds');
  assert.strictEqual(data.coins, 1e6, 'aucun débit sur refus');
  catalog.setControl('treasure', { purchases: true }, { reason: 'essai isolé', confirm: 'treasure' });
  assert.strictEqual(buy(data, 1), 'suspended');
  catalog.setControl('treasure', {}, { reason: 'fin du test', confirm: 'treasure' });
  assert.strictEqual(buy(data, 1), null);
  assert.deepStrictEqual([data.coins, data.upgrades.treasure, data.stats.totalUpgradesBought], [1e6 - u.costs[0], 1, 1]);
  assert.strictEqual(buy(data, 1), 'level_changed', 'double achat du même niveau');
  Object.assign(data, { coins: 1e8, coinsCents: 1e10, depth: 700 });
  buyTo(uid, data, u.maxLevel);
  assert.strictEqual(treasure.levelOf(data, conn().prepare('SELECT level, at_seq FROM treasure_buys WHERE user_id = ? ORDER BY id').all(uid)), 7);
  assert.strictEqual(code(() => treasure.buyInto(uid, data, { level: 8, coins: 1 })), 'max');
  // Profondeur annoncée par la page mais pas validée par le serveur : refusée
  const low = newUser(20);
  assert.strictEqual(code(() => treasure.buyInto(low, save({ depth: 700, upgrades: { treasure: 0 } }), { level: 1, coins: treasure.costOf(u, 1) })), null);
  const d2 = save({ depth: 700, upgrades: { treasure: 1 } });
  assert.strictEqual(code(() => treasure.buyInto(low, d2, { level: 2, coins: treasure.costOf(u, 2) })), 'depth');
});

test('effets suspendus : tirage de base ; niveau falsifié dans la sauvegarde : ×1', () => {
  const uid = newUser(), data = save({ upgrades: { treasure: 7 } });
  const c = findChest({ from: 480, depth: 99 });
  Object.assign(data, { blockSeq: c.seq + 1, treasureClaims: [{ seq: c.seq, depth: 99 }] });
  assert.deepStrictEqual([treasure.claimInto(uid, data).results[0].code, data.coins], ['no_level', 1e6]);
  data.upgrades.treasure = 0; buyTo(uid, data, 1);
  data.upgrades.treasure = 7;
  const d = findChest({ from: data.blockSeq + 1, depth: 100 });
  Object.assign(data, { depth: 101, blockSeq: d.seq + 1, treasureClaims: [{ seq: d.seq, depth: 100 }] });
  catalog.setControl('treasure', { effects: true }, { reason: 'essai isolé', confirm: 'treasure' });
  assert.strictEqual(treasure.claimInto(uid, structuredClone(data)).results[0].code, 'suspended');
  catalog.setControl('treasure', {}, { reason: 'fin du test', confirm: 'treasure' });
  assert.strictEqual(treasure.claimInto(uid, data).results[0].mult, SCALE().mults[0], 'niveau payé, pas celui annoncé');
});

test('onglet d\'avant #147 : niveau payé conservé ; remise à zéro explicite respectée ; partie invitée bornée', () => {
  const uid = newUser(), data = save();
  buyTo(uid, data, 2);
  const old = save({ upgrades: { luck: 1 } });
  treasure.mergeInto(uid, old);
  assert.strictEqual(old.upgrades.treasure, 2);
  const zero = save(); treasure.mergeInto(uid, zero);
  assert.strictEqual(zero.upgrades.treasure, 0);
  const never = save({ upgrades: { luck: 1 } }); treasure.mergeInto(newUser(), never);
  assert.strictEqual(never.upgrades.treasure, undefined);
  const g = save({ depth: SCALE().depths[2], upgrades: { treasure: 7 }, treasureClaims: [{ seq: 1, depth: 1 }] });
  assert.strictEqual(treasure.importGuest(newUser(), g), 3, 'au plus le niveau ouvert à cette profondeur');
  assert.deepStrictEqual([g.upgrades.treasure, g.treasureClaims], [3, undefined]);
});

test('nouvelle saison : retour à ×1, même avec l\'ancienne sauvegarde', () => {
  const uid = newUser(), data = save({ depth: 160 });
  buyTo(uid, data, 4);
  const c = findChest({ from: data.blockSeq + 1, depth: 160 });
  Object.assign(data, { depth: 161, blockSeq: c.seq + 1, treasureClaims: [{ seq: c.seq, depth: 160 }] });
  const prevSeason = season;
  conn().prepare("UPDATE seasons SET status = 'closed' WHERE id = ?").run(season.id);
  db.createSeason('Suivante #147', '2026-12-21 00:00:00', '2027-12-31 23:59:59', 'active');
  season = db.getActiveSeason();
  assert.notStrictEqual(season.id, prevSeason.id);
  const stale = structuredClone(data);
  assert.strictEqual(treasure.claimInto(uid, stale).results[0].code, 'no_level', 'sauvegarde de la semaine passée');
  assert.strictEqual(code(() => treasure.buyInto(uid, stale, { level: 5, coins: treasure.costOf(SCALE(), 5) })), 'season');
  // Même partie déclarée dans la nouvelle saison sans remise à zéro du niveau : aucun achat cette semaine → ×1
  const forged = { ...structuredClone(data), seasonStats: { seasonId: season.id }, treasureClaims: [{ seq: c.seq, depth: 160 }] };
  assert.strictEqual(treasure.claimInto(uid, forged).results[0].code, 'no_level');
  assert.strictEqual(treasure.claimInto(uid, forged).level, 0);
  // Côté jeu : la remise à zéro de la semaine efface niveau et coffres en attente
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.match(main, /GameState\.treasureClaims\s+= \[\];\s*\n\s*GameState\.upgrades\s+= \{ luck: 0, bag: 0, treasure: 0/);
});

test('coffres de la boutique : aucun lien avec Trésors, et tirage identique avec le niveau 7', () => {
  for (const f of ['chestShop.js', 'chestLoot.js', 'shop.js']) {
    const p = path.join(ROOT, 'server', f);
    if (fs.existsSync(p)) assert.ok(!/require\('\.\/treasure'\)|treasureMult/.test(fs.readFileSync(p, 'utf8')), f);
  }
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.strictEqual((main.match(/_treasureBonus\(/g) ?? []).length, 2, 'définition + coffre miné seulement');
  const { GameState, Chests } = client();
  GameState.upgrades.treasure = 7;
  const r = Chests.roll('rare', () => 0.1);
  assert.strictEqual(r.mult, undefined);
  assert.ok(!/ui\.chest_reward_coins_mult/.test(Chests.rewardLabel({ type: 'coins', amount: 185 })));
  assert.match(Chests.rewardLabel({ type: 'coins', amount: 185, mult: 25 }), /chest_reward_coins_mult\{"base":"185","mult":"25","amount":"4\s625"\}/);
});

test('jeu : palier de profondeur, multiplicateur et barème publié appliqués', () => {
  const { GameState, Balance, Upgrades } = client();
  const u = SCALE();
  assert.deepStrictEqual([u.mults, u.depths, u.costs], [Balance.TREASURE.mults, Balance.TREASURE.depths, Balance.TREASURE.costs].map(x => [...x]));
  GameState.coins = 1e9; GameState.depth = u.depths[0] - 1;
  assert.deepStrictEqual([Upgrades.treasureMult(), Upgrades.lockedUntil('treasure'), Upgrades.canAfford('treasure')], [1, u.depths[0], false]);
  GameState.depth = u.depths[0];
  assert.deepStrictEqual([Upgrades.lockedUntil('treasure'), Upgrades.canAfford('treasure')], [0, true]);
  GameState.upgrades.treasure = 4;
  assert.strictEqual(Upgrades.treasureMult(), u.mults[3]);
  const pub = JSON.parse(JSON.stringify(catalog.publicCatalog()));
  pub.version = 99; pub.upgrades.find(x => x.id === 'treasure').mults[3] = 30;
  Upgrades.applyCatalog(pub);
  assert.strictEqual(Upgrades.treasureMult(), 30);
  const bad = structuredClone(pub); bad.version = 100; bad.upgrades.find(x => x.id === 'treasure').mults = [2];
  Upgrades.applyCatalog(bad);
  assert.strictEqual(Upgrades.treasureMult(), 30, 'barème incomplet ignoré');
});

test('panel : barème éditable et borné ; version publiée avant #147 complétée sans réécriture ; retour arrière', () => {
  const u = structuredClone(SCALE());
  const bad = over => { try { catalog.normalizeUpgrade({ ...u, ...over }); return 0; } catch (e) { return e.status; } };
  assert.strictEqual(bad({}), 0);
  for (const over of [{ mults: [1, 5, 10, 25, 50, 100, 200] }, { mults: [2, 2, 10, 25, 50, 100, 200] }, { mults: [2, 5] }, { mults: [2, 5, 10, 25, 50, 100, 1001] },
    { mults: [2.5, 5, 10, 25, 50, 100, 200] }, { depths: [15, 10, 80, 150, 250, 400, 650] }, { depths: undefined }, { maxLevel: 6 }]) assert.strictEqual(bad(over), 400, JSON.stringify(over));
  // Version d'avant #147 telle qu'en production : ligne à six améliorations, jamais réécrite
  const raw = conn().prepare('SELECT * FROM upgrade_catalog_versions ORDER BY version DESC LIMIT 1').get();
  const six = JSON.parse(raw.upgrades).filter(x => x.id !== 'treasure');
  const v = raw.version + 1;
  const cols = Object.keys(raw).filter(k => k !== 'version');
  conn().prepare(`INSERT INTO upgrade_catalog_versions (version, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`)
    .run(v, ...cols.map(k => (k === 'upgrades' ? JSON.stringify(six) : raw[k])));
  catalog.init();   // relecture au démarrage
  assert.deepStrictEqual(catalog.getPublished().upgrades.map(x => x.id), ['pickaxe', 'luck', 'bag', 'treasure', 'autodig', 'fragment_shop', 'block_reroll']);
  assert.strictEqual(JSON.parse(conn().prepare('SELECT upgrades FROM upgrade_catalog_versions WHERE version = ?').get(v).upgrades).length, 6);
  // Réglage du propriétaire puis retour arrière
  catalog.upsertDraftUpgrade({ ...u, mults: [3, 5, 10, 25, 50, 100, 200] });
  catalog.publishDraft({ note: 'essai isolé', expectedBasedOn: v });
  assert.strictEqual(SCALE().mults[0], 3);
  catalog.rollbackTo(v, { note: 'retour arrière' });
  assert.strictEqual(SCALE().mults[0], 2);
});

test('routes : connexion exigée, achat puis coffre crédités dans la sauvegarde, autre appareil refusé', async t => {
  const PORT = process.env.DIG_TEST_PORT_TREASURE || '3207', BASE = `http://127.0.0.1:${PORT}`;
  const file = path.join(dir, 'http.sqlite');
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
  assert.strictEqual((await call('POST', '/api/me/treasure/buy', { level: 1, coins: 200 })).status, 401);
  assert.strictEqual((await call('POST', '/api/register', { username: 'tresor_http', email: 'tresor@example.invalid', password: 'secret123' })).status, 200);
  const pc = crypto.randomUUID(), phone = crypto.randomUUID();
  assert.strictEqual((await call('POST', '/api/me/treasure/buy', { level: 1, coins: 200, controllerId: pc })).body.code, 'no_save');

  const Database = require('better-sqlite3');
  const h = new Database(file, { timeout: 5000 });
  t.after(() => h.close());
  const uid = h.prepare("SELECT id FROM users WHERE username = 'tresor_http'").get().id;
  const sid = h.prepare("SELECT id FROM seasons WHERE status = 'active'").get()?.id;
  assert.ok(sid, 'saison active');
  h.prepare('INSERT OR IGNORE INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, 0)').run(sid, uid);
  h.prepare('UPDATE season_rankings SET max_depth = 60 WHERE season_id = ? AND user_id = ?').run(sid, uid);
  const c = findChest({ from: 300, depth: 40 });
  const data = { ...save({ depth: 40, blockSeq: c.seq, lastSaveTime: 1_798_000_000_000 }), seasonStats: { seasonId: sid } };
  h.prepare('INSERT INTO user_saves (user_id, data, version) VALUES (?, ?, 1) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data').run(uid, JSON.stringify(data));

  const b = await call('POST', '/api/me/treasure/buy', { level: 1, coins: 200, controllerId: pc });
  assert.deepStrictEqual([b.status, b.body.level, b.body.cost], [200, 1, 200], JSON.stringify(b.body));
  const read = () => JSON.parse(h.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data);
  assert.deepStrictEqual([read().coins, read().upgrades.treasure], [1e6 - 200, 1]);
  const again = await call('POST', '/api/me/treasure/buy', { level: 1, coins: 200, controllerId: pc });
  assert.deepStrictEqual([again.status, again.body.code], [409, 'level_changed']);
  // Coffre à l'écran au moment de l'achat, détruit ensuite
  h.prepare('UPDATE user_saves SET data = ? WHERE user_id = ?').run(JSON.stringify({ ...read(), depth: 41, blockSeq: c.seq + 1, treasureClaims: [{ seq: c.seq, depth: 40 }] }), uid);
  const two = await Promise.all([0, 1].map(() => call('POST', '/api/me/treasure/claim', { controllerId: pc })));
  assert.deepStrictEqual(two.map(r => r.status), [200, 200], JSON.stringify(two));
  assert.strictEqual(two[0].body.bonus + two[1].body.bonus, c.base, 'crédité une fois malgré deux envois (×2 → + base)');
  assert.strictEqual(read().coins, 1e6 - 200 + c.base);
  assert.strictEqual(read().lastSaveTime, 1_798_000_000_002, 'réponse perdue : la page reprend la sauvegarde créditée au lieu de l\'écraser');
  // L'autre appareil prend la main : l'ancienne page ne peut plus rien écrire
  assert.strictEqual((await call('POST', '/api/me/play/claim', { controllerId: phone })).status, 200);
  const lost = await call('POST', '/api/me/treasure/buy', { level: 2, coins: 1200, controllerId: pc });
  assert.deepStrictEqual([lost.status, lost.body.notController], [409, true]);
});
