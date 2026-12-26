/**
 * Bombes spécialisées (#146, GO du propriétaire du 17/12/2026).
 *
 * Partie 1 (modules, base temporaire) : barème (4 bombes, prix croissants, > revente du matériau compatible le plus cher),
 * compatibilités par matériau réel (coffres / festifs refusés), achat atomique et idempotent (pièces au centime), refus
 * sans effet, utilisation : bloc de la dernière sauvegarde, incompatible / coffre / festif / bloc changé / bloc déjà
 * bombardé / duel / anti-bot refusés SANS débit, idempotence, aucune pièce ni donnée de sauvegarde modifiée, reprise
 * d'une explosion payée ; crédit anti-bot une seule fois (mètre #9 + PV #25), jamais au-delà ; bombes de TEST.
 * Partie 2 (HTTP réel) : utilisations parallèles sur le même bloc (une seule réussit, une seule bombe débitée), admin.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-bombs-146-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const sale         = require('../server/materialSale');
const seasons      = require('../server/seasons');
const pvp          = require('../server/pvpDuels');
const bombs        = require('../server/bombs');

const KEY = 'bombs';
let n = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`bomb_user_${++n}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const setMode = (mode, extra = {}) => previews.updateSettings(KEY, { mode, go: 'GO', note: 'test #146', ...extra });
const saveOf = uid => { const r = db.getUserSave(uid); return r ? { version: r.version, data: JSON.parse(r.data) } : null; };
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const SEED = 123456789;
function save(uid, { cents = 10_000_000, block = 'pierre', seq = 40, depth = 30, hp = 500, extra = {} } = {}) {
  db.upsertUserSave(uid, JSON.stringify({ coins: cents / 100, coinsCents: cents, coinSub: 0, walletV: 2, gems: 3, depth, blockSeed: SEED, blockSeq: seq,
    block: block ? { name: `block.${block}`, hp, maxHp: 900, reward: 10, depth, seq } : null, stats: { minedByType: { pierre: 7 } }, ...extra }));
}
function player(opts) { const u = newUser(); save(u, opts); return u; }
const price = id => bombs.catalog().find(b => b.item === id).priceCents;
const stock = (u, scope = 'real') => bombs.stockOf(scope, u);

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); sale.init(); pvp.init(); bombs.init();
  setMode('public');
});

test('barème : 4 bombes, prix croissants, compatibilités par matériau réel, > revente ; validations admin journalisées', () => {
  bombs.init();   // idempotent
  const c = bombs.catalog();
  assert.deepStrictEqual(c.map(b => [b.item, b.priceCents]),
    [['petard_terre', 500000], ['bombe_roche', 2500000], ['charge_minerai', 15000000], ['charge_gemmes', 60000000]]);
  const roche = c.find(b => b.item === 'bombe_roche');
  assert.ok(roche.compat.includes('pierre') && !roche.compat.includes('emeraude'), 'la bombe de roche ne détruit pas une émeraude');
  assert.ok(c.every(b => !b.compat.some(id => id.startsWith('coffre') || id.startsWith('festif_') || id === 'vieille_caisse')), 'ni coffre ni festif');
  assert.ok(c.every(b => !b.compat.includes('fer_meteorique') && !b.compat.includes('cristal_ancien')), 'spéciaux hors listes par défaut');
  const sell = sale.priceTable();
  for (const b of c) for (const id of b.compat) assert.ok(b.priceCents > (sell[id]?.unitCents ?? 0), `${b.item} > revente ${id}`);
  err(() => bombs.updateSettings({ items: { nope: { enabled: false } } }), 'bad_item');
  err(() => bombs.updateSettings({ items: { bombe_roche: { compat: ['pierre', 'coffre_bois'] } } }), 'bad_compat');
  err(() => bombs.updateSettings({ items: { bombe_roche: { compat: ['festif_bonnet_noel'] } } }), 'bad_compat');
  err(() => bombs.updateSettings({ items: { bombe_roche: { compat: [] } } }), 'bad_compat');
  err(() => bombs.updateSettings({ items: { charge_gemmes: { priceCents: 1 } } }), 'below_resale');
  err(() => bombs.updateSettings({ items: { bombe_roche: { priceCents: 1.5 } } }), 'bad_price');
  assert.ok(bombs.updateSettings({ items: { bombe_roche: { priceCents: 3000000, compat: ['pierre', 'gres', 'emeraude'] } } }, { actor: 'test' }).changed);
  let r = bombs.catalog().find(b => b.item === 'bombe_roche');
  assert.deepStrictEqual([r.priceCents, r.compat, r.source, r.compatSource], [3000000, ['emeraude', 'gres', 'pierre'], 'custom', 'custom']);
  bombs.updateSettings({ items: { bombe_roche: { priceCents: null, compat: null } } });
  r = bombs.catalog().find(b => b.item === 'bombe_roche');
  assert.deepStrictEqual([r.priceCents, r.source, r.compatSource, r.compat.includes('emeraude')], [2500000, 'default', 'default', false]);
  assert.strictEqual(bombs.updateSettings({ items: { bombe_roche: { priceCents: null } } }).changed, false, 'aucun changement = rien de journalisé');
  assert.ok(db.getDb().prepare("SELECT COUNT(*) n FROM bomb_audit WHERE action = 'settings'").get().n >= 2);
  assert.throws(() => db.getDb().prepare('DELETE FROM bomb_audit').run(), /ajout seul/);
});

test('achat réel : pièces au centime, révision, stock, journaux ; idempotent ; refus sans effet', () => {
  const u = player({ cents: 6_000_000 });
  const v0 = saveOf(u).version;
  const req = rid();
  const r = bombs.buy(u, { item: 'bombe_roche', qty: 2, unitCents: 2500000, requestId: req });
  assert.deepStrictEqual([r.duplicate, r.sandbox, r.totalCents, r.owned, r.coinsCents], [false, false, 5000000, 2, 1000000]);
  const s = saveOf(u);
  assert.deepStrictEqual([s.data.coinsCents, s.data.gems, s.data.block.hp, s.version], [1000000, 3, 500, v0 + 1], 'seules les pièces changent');
  const again = bombs.buy(u, { item: 'bombe_roche', qty: 2, unitCents: 2500000, requestId: req });
  assert.deepStrictEqual([again.duplicate, again.coinsCents, again.owned], [true, 1000000, 2]);
  err(() => bombs.buy(u, { item: 'bombe_roche', qty: 1, unitCents: 2500000, requestId: req }), 'request_reused');
  const snap = () => JSON.stringify([saveOf(u), stock(u)]);
  const s0 = snap();
  err(() => bombs.buy(u, { item: 'charge_gemmes', qty: 1, unitCents: 60000000, requestId: rid() }), 'insufficient_coins');
  err(() => bombs.buy(u, { item: 'petard_terre', qty: 1, unitCents: 100, requestId: rid() }), 'price_changed');
  err(() => bombs.buy(u, { item: 'petard_terre', qty: 0, unitCents: 500000, requestId: rid() }), 'bad_qty');
  err(() => bombs.buy(u, { item: 'petard_terre', qty: 101, unitCents: 500000, requestId: rid() }), 'bad_qty');
  err(() => bombs.buy(u, { item: 'coffre_bois', qty: 1, unitCents: 500000, requestId: rid() }), 'not_bomb');
  err(() => bombs.buy(u, { item: 'petard_terre', qty: 1, unitCents: 500000, requestId: 'x' }), 'bad_request_id');
  err(() => bombs.buy(u, { item: 'petard_terre', qty: 1, unitCents: 500000, requestId: rid() }, { mayWrite: () => false }), 'not_controller');
  bombs.updateSettings({ items: { petard_terre: { enabled: false } } });
  err(() => bombs.buy(u, { item: 'petard_terre', qty: 1, unitCents: 500000, requestId: rid() }), 'item_disabled');
  assert.ok(!bombs.playerView(u).items.some(i => i.item === 'petard_terre'), 'bombe suspendue invisible si aucune en stock');
  bombs.updateSettings({ items: { petard_terre: { enabled: true } } });
  assert.strictEqual(snap(), s0, 'aucun refus ne change quoi que ce soit');
  assert.throws(() => db.getDb().prepare('UPDATE bomb_buys SET qty = 1').run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare("DELETE FROM bomb_ledger WHERE scope = 'real'").run(), /ajout seul/);
});

test('utilisation : bloc compatible détruit côté serveur (1 bombe), aucune pièce ni sauvegarde modifiée ; refus sans débit', () => {
  const u = player({ cents: 100_000_000, block: 'emeraude' });
  bombs.buy(u, { item: 'bombe_roche', qty: 3, unitCents: price('bombe_roche'), requestId: rid() });
  bombs.buy(u, { item: 'charge_gemmes', qty: 1, unitCents: price('charge_gemmes'), requestId: rid() });
  const owned0 = stock(u);
  // Incompatible : la bombe de roche ne détruit pas une émeraude — rien n'est débité
  err(() => bombs.use(u, { item: 'bombe_roche', seq: 40, depth: 30, requestId: rid() }), 'incompatible');
  assert.deepStrictEqual(stock(u), owned0);
  // Bloc changé / déclaré autrement / déjà détruit dans la sauvegarde
  err(() => bombs.use(u, { item: 'charge_gemmes', seq: 41, depth: 30, requestId: rid() }), 'block_mismatch');
  err(() => bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 31, requestId: rid() }), 'block_mismatch');
  err(() => bombs.use(u, { item: 'charge_gemmes', seq: 0, depth: 30, requestId: rid() }), 'bad_block');
  err(() => bombs.use(u, { item: 'petard_terre', seq: 40, depth: 30, requestId: rid() }), 'no_bomb');
  err(() => bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 30, requestId: rid() }, { mayWrite: () => false }), 'not_controller');
  assert.deepStrictEqual(stock(u), owned0);
  // Accepté : 1 bombe débitée, pièces et sauvegarde inchangées (le client détruit le bloc et l'envoie ensuite)
  const before = saveOf(u);
  const req = rid();
  // #179 : émeraude = bloc légendaire → confirmation explicite (jeton) avant tout débit
  let ack = null;
  assert.throws(() => bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 30, requestId: req }), e => { ack = e.extra && e.extra.ackToken; return e.code === 'legendary_confirm'; });
  assert.deepStrictEqual(stock(u), owned0, '#179 : rien débité avant la confirmation');
  const r = bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 30, requestId: req, legendaryAck: ack });
  assert.deepStrictEqual([r.duplicate, r.sandbox, r.owned, r.use.blockId, r.use.seq, r.use.depth], [false, false, 0, 'emeraude', 40, 30]);
  assert.deepStrictEqual(saveOf(u), before, 'la sauvegarde (pièces, gemmes, PV) n\'est pas touchée par le serveur');
  const again = bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 30, requestId: req });
  assert.deepStrictEqual([again.duplicate, again.use.id, again.owned], [true, r.use.id, 0], 'même clé = même résultat, rien débité deux fois');
  // Reprise : explosion payée, bloc encore présent dans la sauvegarde → signalée au client
  assert.deepStrictEqual(bombs.playerView(u).pending, { id: r.use.id, item: 'charge_gemmes', blockId: 'emeraude', seq: 40, depth: 30 });
  // Un bloc ne peut être bombardé qu'une fois (index unique réel)
  bombs.updateSettings({ items: { bombe_roche: { compat: [...bombs.catalog().find(b => b.item === 'bombe_roche').compat, 'emeraude'] } } });
  err(() => bombs.use(u, { item: 'bombe_roche', seq: 40, depth: 30, requestId: rid() }), 'already_bombed');
  bombs.updateSettings({ items: { bombe_roche: { compat: null } } });
  assert.strictEqual(stock(u).bombe_roche, 3);
  // Bloc suivant (sauvegarde du client après destruction) : plus d'explosion en attente
  save(u, { block: 'pierre', seq: 41, depth: 31, cents: saveOf(u).data.coinsCents });
  assert.strictEqual(bombs.playerView(u).pending, null);
  bombs.use(u, { item: 'bombe_roche', seq: 41, depth: 31, requestId: rid() });
  assert.strictEqual(stock(u).bombe_roche, 2);
  // Coffre, bloc festif, bloc détruit (PV 0), pas de bloc : refus sans débit
  for (const [block, hp, code] of [['coffre_bois', 50, 'not_material'], ['festif_bonnet_noel', 50, 'not_material'], ['pierre', 0, 'block_mismatch']]) {
    save(u, { block, hp, seq: 50, depth: 33 });
    err(() => bombs.use(u, { item: 'bombe_roche', seq: 50, depth: 33, requestId: rid() }), code);
  }
  save(u, { block: null, seq: 50, depth: 33 });
  err(() => bombs.use(u, { item: 'bombe_roche', seq: 50, depth: 33, requestId: rid() }), 'block_mismatch');
  assert.strictEqual(stock(u).bombe_roche, 2);
  const uses = db.getDb().prepare("SELECT COUNT(*) n FROM bomb_uses WHERE scope = 'real' AND user_id = ?").get(u).n;
  assert.strictEqual(uses, 2);
  assert.throws(() => db.getDb().prepare("DELETE FROM bomb_uses WHERE scope = 'real'").run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare('UPDATE bomb_uses SET depth = 1').run(), /ajout seul/);
});

test('recette 17/12 : préférence « Ne plus me demander de confirmer » par compte, réactivable ; aucun effet sur stock ni pièces', () => {
  const u = player({ cents: 10_000_000 });
  const other = player();
  bombs.buy(u, { item: 'bombe_roche', qty: 1, unitCents: price('bombe_roche'), requestId: rid() });
  const s0 = JSON.stringify([saveOf(u), stock(u)]);
  assert.deepStrictEqual(bombs.playerView(u).prefs, { confirm: true }, 'confirmation par défaut');
  assert.deepStrictEqual(bombs.setPrefs(u, { confirm: false }), { confirm: false });
  assert.deepStrictEqual([bombs.playerView(u).prefs, bombs.playerView(other).prefs], [{ confirm: false }, { confirm: true }], 'par compte');
  assert.deepStrictEqual(bombs.setPrefs(u, { confirm: true }), { confirm: true }, 'réactivable (Paramètres)');
  err(() => bombs.setPrefs(u, { confirm: 'non' }), 'bad_prefs');
  err(() => bombs.setPrefs(u, {}), 'bad_prefs');
  assert.strictEqual(JSON.stringify([saveOf(u), stock(u)]), s0, 'la préférence ne touche ni au stock ni aux pièces');
  setMode('off');
  err(() => bombs.setPrefs(u, { confirm: false }), 'preview_off');
  setMode('public');
});

test('rune #144/#134 : la bombe doit détruire le matériau AFFICHÉ et le matériau d\'ORIGINE ; aucun contournement', () => {
  // Bloc ordinaire transformé par une rune Diamant : affiché diamant, nature tirée pierre → la bombe de roche refuse (sans débit)
  const u = player({ block: 'diamant', extra: {} });
  const d = saveOf(u).data; d.block.nature = 'block.pierre'; d.block.runeId = 7; db.upsertUserSave(u, JSON.stringify(d));
  bombs.buy(u, { item: 'bombe_roche', qty: 1, unitCents: price('bombe_roche'), requestId: rid() });
  err(() => bombs.use(u, { item: 'bombe_roche', seq: 40, depth: 30, requestId: rid() }), 'incompatible');
  assert.strictEqual(stock(u).bombe_roche, 1, 'rien débité');
  // Rune Pierre : affiché pierre, nature quartz → refus de la bombe de roche (GO du 26/12, #134), puis nature grès → détruit
  const v = player({ block: 'pierre' });
  const e = saveOf(v).data; e.block.nature = 'block.quartz'; e.block.runeId = 8; db.upsertUserSave(v, JSON.stringify(e));
  bombs.buy(v, { item: 'bombe_roche', qty: 1, unitCents: price('bombe_roche'), requestId: rid() });
  err(() => bombs.use(v, { item: 'bombe_roche', seq: 40, depth: 30, requestId: rid() }), 'incompatible_origin');
  assert.strictEqual(stock(v).bombe_roche, 1, 'rien débité');
  e.block.nature = 'block.gres'; e.coins = saveOf(v).data.coins; e.coinsCents = saveOf(v).data.coinsCents; db.upsertUserSave(v, JSON.stringify(e));
  const r = bombs.use(v, { item: 'bombe_roche', seq: 40, depth: 30, requestId: rid() });
  assert.deepStrictEqual([r.use.blockId, r.owned], ['pierre', 0]);
  // Client : la destruction par bombe passe par la rune (décompte) puis nextBlock() → Blocks.spawn applique runeOverride
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const fn = main.slice(main.indexOf('function _bombDestroy'), main.indexOf('function _bombResume'));
  assert.ok(/DigRunes\.noteBroken\(cur\)/.test(fn) && /nextBlock\(\)/.test(fn), 'rune comptée puis bloc suivant tiré normalement (transformé si la rune continue)');
  const blocks = fs.readFileSync(path.join(ROOT, 'public/js/blocks.js'), 'utf8');
  assert.ok(/runeOverride\(nature\)/.test(blocks));
  const ui = fs.readFileSync(path.join(ROOT, 'public/js/bombs.js'), 'utf8');
  assert.ok(/function _blockId\(block\)[^\n]*Blocks\.idOf\(block\.type\)/.test(ui), 'compatibilité affichée = matériau affiché');
});

test('anti-bot / duel en cours : refus sans débit', () => {
  const u = player();
  bombs.buy(u, { item: 'bombe_roche', qty: 1, unitCents: price('bombe_roche'), requestId: rid() });
  const ch = db.getDb().prepare("INSERT INTO antibot_challenges (user_id, status, mode, created_ms) VALUES (?, 'pending', 'enforce', ?)").run(u, Date.now()).lastInsertRowid;
  err(() => bombs.use(u, { item: 'bombe_roche', seq: 40, depth: 30, requestId: rid() }), 'antibot_hold');
  db.getDb().prepare("UPDATE antibot_challenges SET status = 'passed' WHERE id = ?").run(ch);
  const orig = pvp.roundInPlay;
  pvp.roundInPlay = () => ({ id: 1 });
  try { err(() => bombs.use(u, { item: 'bombe_roche', seq: 40, depth: 30, requestId: rid() }), 'pvp_busy'); }
  finally { pvp.roundInPlay = orig; }
  assert.strictEqual(stock(u).bombe_roche, 1);
  assert.strictEqual(bombs.use(u, { item: 'bombe_roche', seq: 40, depth: 30, requestId: rid() }).owned, 0);
});

test('crédit anti-bot : le mètre et les PV du bloc bombardé, une seule fois, jamais plus', () => {
  const season = db.getActiveSeason();
  const u = player({ block: 'granite', seq: 400, depth: 300, hp: 30000 });
  bombs.buy(u, { item: 'bombe_roche', qty: 1, unitCents: price('bombe_roche'), requestId: rid() });
  const T0 = Date.UTC(2026, 11, 17, 12, 0, 0);
  const CFG = { depth_validation_enabled: 'true', depth_max_cps: '20', damage_budget_mode: 'enforce', exact_hp_mode: 'off' };
  db.upsertDepthTracking(u, { season_id: season.id, ref_clicks: 1000, ref_auto: 0, hand_tokens: 0, auto_tokens: 0, accepted_depth: 300,
    last_gap: 0, updated_ms: T0, dmg_depth: 300, dmg_credit: 0, dmg_ref_clicks: 1000, dmg_gap: 0, xhp_state: null });
  const v = (depth, t = T0) => seasons.validateDepth(u, season.id, { maxDepth: depth, manualClicks: 1000, autoBlocks: 0 }, CFG, 'tester', t).acceptedDepth;
  // Sans bombe : aucun clic, aucun temps → le mètre n'est pas retenu
  assert.strictEqual(v(301), 300);
  bombs.use(u, { item: 'bombe_roche', seq: 400, depth: 300, requestId: rid() });
  // Sauvegarde encore au bloc bombardé (envoyée avant l'explosion) : rien n'est consommé
  assert.deepStrictEqual(bombs.depthCredit(u, season.id, 300), { meters: 0, minHp: 0, exactHp: 0 });
  // Sauvegarde après l'explosion : le mètre ET ses PV sont couverts, sans aucun clic
  assert.strictEqual(v(301), 301);
  // Une seule fois : un deuxième mètre sans clic n'est pas retenu
  assert.strictEqual(v(302), 301);
  const row = db.getDb().prepare('SELECT applied_ms, min_hp FROM bomb_uses WHERE user_id = ?').get(u);
  assert.ok(row.applied_ms === T0 && row.min_hp > 0, JSON.stringify(row));
  assert.deepStrictEqual(bombs.depthCredit(u, season.id, 999), { meters: 0, minHp: 0, exactHp: 0 });
  assert.throws(() => db.getDb().prepare('UPDATE bomb_uses SET applied_ms = 1 WHERE user_id = ?').run(u), /ajout seul/, 'crédit versé une seule fois');
});

test('bombes de TEST (privé) : aucune pièce, aucun bloc réel ; reset du bac à sable ; OFF = 404 ; décision du propriétaire', () => {
  const u = player({ cents: 100 });
  setMode('private', { privateAccounts: [u] });
  const v = bombs.playerView(u);
  assert.deepStrictEqual([v.sandbox, v.coinsCents, v.pending], [true, null, null]);
  const b = bombs.buy(u, { item: 'charge_gemmes', qty: 2, unitCents: price('charge_gemmes'), requestId: rid() });
  assert.deepStrictEqual([b.sandbox, b.owned, saveOf(u).data.coinsCents], [true, 2, 100], 'aucune pièce débitée');
  const r = bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 30, requestId: rid() });
  assert.deepStrictEqual([r.sandbox, r.owned], [true, 1]);
  bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 30, requestId: rid() });   // le bloc n'est pas détruit : rejouable en TEST
  assert.deepStrictEqual(stock(u, 'real'), {}, 'le réel ne bouge pas');
  assert.strictEqual(bombs.depthCredit(u, db.getActiveSeason().id, 999).meters, 0, 'aucun crédit anti-bot pour une bombe de TEST');
  previews.resetSandbox(KEY, u, { confirm: KEY });
  assert.deepStrictEqual(stock(u, 'sandbox'), {});
  const other = player();
  err(() => bombs.playerView(other), 'preview_off');
  setMode('off');
  err(() => bombs.playerView(u), 'preview_off');
  // Décision du propriétaire : appliquée une fois, sans écraser un choix du panel
  const d = bombs.applyOwnerDecisions(bombs.OWNER_DECISIONS.filter(x => x.kind !== 'scale'));
  assert.match(JSON.stringify(d), /inchangé \(off\)/);
  assert.deepStrictEqual(bombs.applyOwnerDecisions(bombs.OWNER_DECISIONS.filter(x => x.kind !== 'scale')), []);
  setMode('public');
});

test('décision ×10 du 18/12 : barème 5 000/25 000/150 000/600 000, prix du panel ×10 une seule fois, stocks et compatibilités intacts', () => {
  const dec = bombs.OWNER_DECISIONS.find(x => x.id === 'issue146-bomb-prices-x10-2026-12-18');
  assert.deepStrictEqual([dec.kind, dec.factor], ['scale', 10]);
  const u = player({ cents: 100 });
  db.getDb().prepare("INSERT INTO bomb_stock (scope, user_id, item, qty) VALUES ('real', ?, 'bombe_roche', 7) ON CONFLICT(scope, user_id, item) DO UPDATE SET qty = 7").run(u);
  bombs.updateSettings({ items: { charge_minerai: { priceCents: 1600000, compat: ['charbon', 'pierre'] } } }, { actor: 'test' });
  const before = bombs.catalog();
  const r = bombs.applyOwnerDecisions([dec]);
  assert.strictEqual(r.length, 1, JSON.stringify(r));
  assert.ok(!r[0].error, r[0].error);
  const after = bombs.catalog();
  assert.deepStrictEqual(after.map(b => [b.item, b.priceCents]),
    [['petard_terre', 500000], ['bombe_roche', 2500000], ['charge_minerai', 16000000], ['charge_gemmes', 60000000]]);
  assert.deepStrictEqual(after.map(b => [b.compat, b.enabled]), before.map(b => [b.compat, b.enabled]), 'compatibilités et activation conservées');
  assert.strictEqual(stock(u).bombe_roche, 7, 'stock acquis conservé');
  assert.deepStrictEqual(bombs.applyOwnerDecisions([dec]), [], 'jamais rejouée');
  assert.strictEqual(bombs.catalog().find(b => b.item === 'charge_minerai').priceCents, 16000000);
  assert.ok(db.getDb().prepare("SELECT 1 FROM admin_config_decisions WHERE id = ? AND config_key = 'bomb_prices'").get(dec.id));
  bombs.updateSettings({ items: { charge_minerai: { priceCents: null, compat: null } } });
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_BOMBS || '3266';
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(20).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : achat, utilisations parallèles sur le même bloc (une seule réussit), admin', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-bombs-146-http-');
  const dbFile = path.join(hdir, 'http.sqlite');
  const env = { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbFile,
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), DIG_AI_FAKE: '1' };
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  const Database = require('better-sqlite3');
  let raw = null;
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } }
    assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const guest = client();
    assert.strictEqual((await guest('GET', '/api/bombs')).status, 401);
    assert.strictEqual((await guest('POST', '/api/bombs/use', {})).status, 401);
    const p = client();
    assert.strictEqual((await p('POST', '/api/register', { username: 'bomber', email: 'bomber@example.invalid', password: 'secret123' })).status, 200);
    const data = { coins: 300000, coinsCents: 30000000, coinSub: 0, walletV: 2, depth: 12, blockSeed: SEED, blockSeq: 15,
      block: { name: 'block.pierre', hp: 120, maxHp: 140, reward: 8, depth: 12, seq: 15 } };
    let r = await p('POST', '/api/me/save', { data });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await p('GET', '/api/bombs');
    assert.deepStrictEqual([r.status, r.body.code], [404, 'preview_off'], 'OFF par défaut hors production');
    r = await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'public', go: 'GO', note: 'test #146' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await p('GET', '/api/bombs');
    assert.deepStrictEqual([r.status, r.body.sandbox, r.body.items.length, r.body.coinsCents], [200, false, 4, 30000000]);
    r = await p('POST', '/api/bombs/buy', { item: 'bombe_roche', qty: 3, unitCents: 2500000, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.owned, r.body.newCoinsCents], [200, 3, 22500000]);
    // 5 explosions parallèles sur le même bloc (clés différentes) : une seule réussit, une seule bombe débitée
    const uses = await Promise.all(Array.from({ length: 5 }, () => p('POST', '/api/bombs/use', { item: 'bombe_roche', seq: 15, depth: 12, requestId: rid() })));
    assert.strictEqual(uses.filter(x => x.status === 200).length, 1, uses.map(x => `${x.status}:${x.body?.code}`).join(','));
    assert.ok(uses.filter(x => x.status !== 200).every(x => x.body.code === 'already_bombed'));
    raw = new Database(dbFile, { readonly: true });
    const uid = raw.prepare("SELECT id FROM users WHERE username = 'bomber'").get().id;
    assert.strictEqual(raw.prepare("SELECT qty FROM bomb_stock WHERE scope = 'real' AND user_id = ? AND item = 'bombe_roche'").get(uid).qty, 2);
    assert.strictEqual(JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents, 22500000, 'aucune pièce créée');
    // Préférence de confirmation (compte) : désactivée puis réactivée ; invité refusé
    r = await p('PUT', '/api/bombs/prefs', { confirm: false });
    assert.deepStrictEqual([r.status, r.body.prefs], [200, { confirm: false }]);
    assert.deepStrictEqual((await p('GET', '/api/bombs')).body.prefs, { confirm: false });
    r = await p('PUT', '/api/bombs/prefs', { confirm: 'x' });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'bad_prefs']);
    assert.strictEqual((await p('PUT', '/api/bombs/prefs', { confirm: true })).body.prefs.confirm, true);
    assert.strictEqual((await guest('PUT', '/api/bombs/prefs', { confirm: false })).status, 401);
    // Admin : compatibilité refusée pour un coffre, barème visible
    r = await admin('PUT', '/api/admin/bombs', { items: { bombe_roche: { compat: ['coffre_bois'] } } });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'bad_compat']);
    r = await admin('GET', '/api/admin/bombs');
    assert.deepStrictEqual([r.status, r.body.bombs.length, r.body.telemetry.total.uses, r.body.telemetry.total.bombs], [200, 4, 1, 3]);
  } finally {
    if (raw) raw.close();
    server.kill('SIGTERM');
    await new Promise(res => server.once('exit', res));
  }
});

test('interface : textes FR/EN/NL/ES complets, rayon Bombes, icône à côté du bloc, carte admin, changelog', () => {
  const ui = require('../public/js/bombs.js');
  const fr = Object.keys(ui._txt.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(ui._txt[l]).sort(), fr.slice().sort(), l);
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.includes('js/bombs.js') && html.includes('id="bomb-quick"'));
  assert.ok(!html.includes('id="bomb-hud"') && !html.includes('id="bomb-panel"') && !html.includes('id="bomb-pop"'),
    'décision 17/12 23:38 : ni gros bouton, ni panneau, ni fenêtre de confirmation/choix');
  for (const k of ['hold_aria', 'hold_hint', 'hold_cancel', 'off_aria', 'off_none']) assert.ok(ui._txt.fr[k] && ui._txt.en[k] && ui._txt.nl[k] && ui._txt.es[k], k);
  for (const k of ['dont_ask', 'set_confirm', 'choose_title', 'use_title']) assert.ok(!ui._txt.fr[k], `texte de confirmation retiré : ${k}`);
  assert.strictEqual(ui.HOLD_MS, 2000, 'maintien de 2 secondes (#151, GO du 19/12 ; 3 s auparavant)');
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.ok(!main.includes('opt-bomb-confirm'), 'plus de réglage de confirmation dans Paramètres');
  assert.ok(main.includes("_openShopTab('bombs')") && main.includes('/api/bombs/use') && main.includes('function _bombDestroy'));
  // La destruction par bombe ne crédite ni pièces ni compteur manuel/Auto-Dig
  const fn = main.slice(main.indexOf('function _bombDestroy'), main.indexOf('function _bombResume'));
  assert.ok(!/addCoins|addCents|manualBlocks|autoBlocks|recordDestroy|tryDrop|Chests\.open/.test(fn), 'aucune pièce, trouvaille, coffre ni compteur manuel');
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.ok(adm.includes('id="bm-card"') && adm.includes('bombs-admin.js'));
  const cl = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/changelog/2026-12-17-bombes-specialisees.json'), 'utf8'));
  assert.strictEqual(cl.replacesSoon, 'bombes-specialisees');
});

test('interface : bombe choisie automatiquement (la moins puissante compatible) et cible Boutique quand rien en stock', async () => {
  const ui = require('../public/js/bombs.js');
  const items = [
    { item: 'petard_terre', enabled: true, owned: 0, compat: ['terre', 'sable'] },
    { item: 'bombe_roche', enabled: true, owned: 2, compat: ['pierre', 'quartz'] },
    { item: 'charge_gemmes', enabled: true, owned: 1, compat: ['pierre', 'emeraude'] },
    { item: 'bombe_x', enabled: false, owned: 0, compat: ['obsidienne'] },
  ];
  ui.reset();
  await ui.access(async () => ({ ok: true, status: 200, data: { items, prefs: {} } }));
  const blk = id => ({ type: { id }, hp: 10, seq: 1, depth: 5 });
  assert.strictEqual(ui.pick(blk('pierre')).item, 'bombe_roche', 'pierre : roche (moins puissante) avant la charge à gemmes');
  assert.strictEqual(ui.pick(blk('emeraude')).item, 'charge_gemmes', 'émeraude : seule la charge à gemmes');
  assert.strictEqual(ui.pick(blk('terre')), null, 'terre : aucune en stock → icône grisée');
  assert.strictEqual(ui.shopTarget(blk('terre')).item, 'petard_terre', 'grisée : Boutique sur le pétard');
  assert.strictEqual(ui.shopTarget(blk('diamant')), null, 'aucune bombe pour ce bloc');
  assert.strictEqual(ui.pick({ ...blk('pierre'), festiveId: 'f1' }), null, 'bloc festif exclu');
  ui.reset();
});
