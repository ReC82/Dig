/**
 * Boutique communautaire des matériaux (#134, GO du propriétaire du 17/12/2026).
 *
 * Partie 1 (modules, base temporaire) : barème d'achat (> vente, jamais d'arbitrage), stock commun alimenté
 * seulement par les ventes (réel et test séparés), reprise idempotente de l'historique, achat réel atomique
 * (stock commun, inventaire, pièces au centime, révision, journaux), idempotence, refus sans effet (rupture,
 * pièces, prix changé, suspendu, main de jeu, drapeau OFF), achats de TEST sans pièce, décision du propriétaire.
 * Partie 2 (HTTP réel) : dernier exemplaire disputé par plusieurs joueurs en parallèle (un seul gagnant, jamais
 * de stock négatif, conservation exacte), même clé en parallèle = un seul débit, Boutique dans l'en-tête.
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
const dir = makeTmpDir('dig-shop-134-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const sale         = require('../server/materialSale');
const shop         = require('../server/materialShop');

const INV = 'inventory', SALE = 'material_sale', SHOP = 'material_shop';
let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`shop_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const setMode = (key, mode, extra = {}) => previews.updateSettings(key, { mode, go: 'GO', note: 'test #134', ...extra });
const saveOf = uid => { const r = db.getUserSave(uid); return r ? { version: r.version, data: JSON.parse(r.data) } : null; };
const realStock = (uid, it) => db.getDb().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
function realPlayer(stock = {}, cents = 100000) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: cents / 100, coinsCents: cents, coinSub: 0, walletV: 2, gems: 3 }));
  for (const [it, q] of Object.entries(stock)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); sale.init(); shop.init();
  setMode(INV, 'public'); setMode(SALE, 'public'); setMode(SHOP, 'public');
});

test('barème d\'achat : 50 % de la récompense de base par défaut, toujours > vente ; validations admin', () => {
  shop.init();   // idempotent (colonnes, hook, reprise)
  const t = shop.buyTable();
  assert.strictEqual(shop.buySettings().buyPct, 50);
  assert.deepStrictEqual([t.pierre.sellCents, t.pierre.buyCents], [10, 250], 'pierre : vente 0,10, achat 2,50');
  assert.deepStrictEqual([t.diamant.sellCents, t.diamant.buyCents], [6400, 160000]);
  assert.ok(Object.values(t).every(p => p.buyCents > p.sellCents), 'jamais d\'arbitrage vente → achat');
  err(() => shop.updateSettings({ buyPct: 2 }), 'bad_buy_pct');
  err(() => shop.updateSettings({ buyPrices: { pierre: { buyCents: 10 } } }), 'buy_not_above_sell');
  err(() => shop.updateSettings({ buyPrices: { coffre_bois: { buyCents: 100 } } }), 'bad_item');
  const r = shop.updateSettings({ buyPrices: { pierre: { buyCents: 300 } } }, { actor: 'test' });
  assert.ok(r.changed);
  assert.strictEqual(shop.buyTable().pierre.buyCents, 300);
  // Prix de vente relevé au-dessus d'un prix d'achat propre : l'achat reste strictement supérieur
  sale.updateSettings({ prices: { pierre: { priceCents: 400 } } });
  assert.strictEqual(shop.buyTable().pierre.buyCents, 401);
  sale.updateSettings({ prices: { pierre: { priceCents: null } } });
  shop.updateSettings({ buyPrices: { pierre: { buyCents: null } } });
  assert.strictEqual(shop.buyTable().pierre.buyCents, 250);
  assert.ok(db.getDb().prepare("SELECT COUNT(*) n FROM material_sale_audit WHERE action = 'shop_update'").get().n >= 2);
});

test('stock commun : alimenté seulement par les ventes (réel et test séparés), reprise idempotente', () => {
  const before = shop.poolOf('real').granite ?? 0;
  const u = realPlayer({ granite: 20 });
  sale.sell(u, { item: 'granite', qty: 7, unitCents: 32, requestId: rid() });
  assert.strictEqual(shop.poolOf('real').granite, before + 7);
  // Vente réelle « historique » sans ligne de stock commun : reprise une seule fois
  const id = db.getDb().prepare(`INSERT INTO material_sales (scope, user_id, item, qty, unit_cents, total_cents, stock_after, request_id)
      VALUES ('real', ?, 'granite', 4, 32, 128, 9, ?)`).run(u, rid()).lastInsertRowid;
  assert.strictEqual(shop.backfillFromSales(), 1);
  assert.strictEqual(shop.backfillFromSales(), 0, 'jamais deux fois');
  assert.strictEqual(shop.poolOf('real').granite, before + 11);
  assert.ok(db.getDb().prepare("SELECT 1 FROM material_pool_ledger WHERE scope = 'real' AND ref = ?").get(`sale:${id}`));
  // Journal du stock commun réel : ajout seul
  assert.throws(() => db.getDb().prepare("DELETE FROM material_pool_ledger WHERE scope = 'real'").run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare('UPDATE material_pool_ledger SET delta = 99').run(), /ajout seul/);
});

test('achat réel : stock commun → inventaire, pièces au centime, révision, journaux ; idempotent', () => {
  const seller = realPlayer({ pierre: 30 });
  sale.sell(seller, { item: 'pierre', qty: 30, unitCents: 10, requestId: rid() });
  const pool0 = shop.poolOf('real').pierre;
  const u = realPlayer({}, 10000);   // 100,00 pièces
  const v0 = saveOf(u).version;
  const req = rid();
  const r = shop.buy(u, { item: 'pierre', qty: 12, unitCents: 250, requestId: req, source: 'village' });
  assert.deepStrictEqual([r.duplicate, r.sandbox, r.totalCents, r.poolLeft, r.stockAfter, r.coinsCents], [false, false, 3000, pool0 - 12, 12, 7000]);
  const s = saveOf(u);
  assert.deepStrictEqual([s.data.coinsCents, s.data.gems], [7000, 3], 'seules les pièces changent');
  assert.strictEqual(s.version, v0 + 1);
  assert.strictEqual(realStock(u, 'pierre'), 12);
  assert.strictEqual(shop.poolOf('real').pierre, pool0 - 12);
  const led = db.getDb().prepare("SELECT kind, delta FROM inventory_ledger WHERE user_id = ? AND kind = 'buy'").all(u);
  assert.deepStrictEqual(led, [{ kind: 'buy', delta: 12 }]);
  const row = db.getDb().prepare('SELECT * FROM material_buys WHERE user_id = ?').get(u);
  assert.deepStrictEqual([row.scope, row.qty, row.unit_cents, row.total_cents, row.pool_after, row.stock_after, row.coins_after_cents, row.source],
    ['real', 12, 250, 3000, pool0 - 12, 12, 7000, 'village']);
  // Renvoi : même résultat, rien de plus
  const again = shop.buy(u, { item: 'pierre', qty: 12, unitCents: 250, requestId: req });
  assert.deepStrictEqual([again.duplicate, again.coinsCents, again.totalCents], [true, 7000, 3000]);
  assert.strictEqual(saveOf(u).data.coinsCents, 7000);
  assert.strictEqual(realStock(u, 'pierre'), 12);
  err(() => shop.buy(u, { item: 'pierre', qty: 3, unitCents: 250, requestId: req }), 'request_reused');
  assert.throws(() => db.getDb().prepare('UPDATE material_buys SET qty = 1').run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare("DELETE FROM material_buys WHERE scope = 'real'").run(), /ajout seul/);
  // Le matériau acheté est vendable/donnable comme les autres (revente à perte : 0,10 < 2,50)
  const back = sale.sell(u, { item: 'pierre', qty: 2, unitCents: 10, requestId: rid() });
  assert.strictEqual(back.coinsCents, 7020);
});

test('refus sans effet : rupture, quantité > stock commun, pièces, prix changé, suspendu, main de jeu, OFF', () => {
  const u = realPlayer({}, 500);   // 5,00 pièces
  const snap = () => JSON.stringify([saveOf(u), shop.poolOf('real'), realStock(u, 'rubis'), realStock(u, 'pierre')]);
  const s0 = snap();
  err(() => shop.buy(u, { item: 'rubis', qty: 1, unitCents: shop.buyTable().rubis.buyCents, requestId: rid() }), 'out_of_stock');
  const pool = shop.poolOf('real').pierre;
  assert.ok(pool > 2);
  err(() => shop.buy(u, { item: 'pierre', qty: pool + 1, unitCents: 250, requestId: rid() }), 'out_of_stock');
  err(() => shop.buy(u, { item: 'pierre', qty: 3, unitCents: 250, requestId: rid() }), 'insufficient_coins');
  err(() => shop.buy(u, { item: 'pierre', qty: 1, unitCents: 200, requestId: rid() }), 'price_changed');
  err(() => shop.buy(u, { item: 'pierre', qty: 1, unitCents: 250, requestId: 'x' }), 'bad_request_id');
  err(() => shop.buy(u, { item: 'pierre', qty: 0, unitCents: 250, requestId: rid() }), 'bad_qty');
  err(() => shop.buy(u, { item: 'coffre_bois', qty: 1, unitCents: 250, requestId: rid() }), 'not_buyable');
  err(() => shop.buy(u, { item: 'pierre', qty: 1, unitCents: 250, requestId: rid() }, { mayWrite: () => false }), 'not_controller');
  shop.updateSettings({ buyPrices: { pierre: { enabled: false } } });
  err(() => shop.buy(u, { item: 'pierre', qty: 1, unitCents: 250, requestId: rid() }), 'item_disabled');
  assert.ok(!shop.playerView(u).items.some(i => i.item === 'pierre'), 'suspendu : absent de la boutique');
  shop.updateSettings({ buyPrices: { pierre: { enabled: true } } });
  setMode(SHOP, 'off');
  err(() => shop.buy(u, { item: 'pierre', qty: 1, unitCents: 250, requestId: rid() }), 'preview_off');
  err(() => shop.playerView(u), 'preview_off');
  setMode(SHOP, 'public');
  assert.strictEqual(snap(), s0, 'aucun effet');
  assert.strictEqual(shop.buy(u, { item: 'pierre', qty: 2, unitCents: 250, requestId: rid() }).coinsCents, 0, 'tout le solde, au centime');
});

test('limite facultative d\'achat par joueur et matériau sur 24 h (aucune par défaut)', () => {
  assert.strictEqual(shop.buySettings().buyCapUnits, null);
  const seller = realPlayer({ argile: 50 });
  sale.sell(seller, { item: 'argile', qty: 50, unitCents: sale.priceTable().argile.unitCents, requestId: rid() });
  const price = shop.buyTable().argile.buyCents;
  err(() => shop.updateSettings({ buyCapUnits: 0 }), 'bad_cap');
  shop.updateSettings({ buyCapUnits: 10 });
  const u = realPlayer({}, 1_000_000);
  assert.strictEqual(shop.playerView(u).items.find(i => i.item === 'argile').capLeft, 10);
  shop.buy(u, { item: 'argile', qty: 8, unitCents: price, requestId: rid() });
  err(() => shop.buy(u, { item: 'argile', qty: 3, unitCents: price, requestId: rid() }), 'buy_cap');
  shop.buy(u, { item: 'argile', qty: 2, unitCents: price, requestId: rid() });
  const later = Date.now() + 25 * 3600_000;
  assert.strictEqual(shop.buy(u, { item: 'argile', qty: 5, unitCents: price, requestId: rid() }, { nowMs: later }).stockAfter, 15, 'fenêtre glissante');
  const other = realPlayer({}, 1_000_000);
  shop.buy(other, { item: 'argile', qty: 10, unitCents: price, requestId: rid() });
  shop.updateSettings({ buyCapUnits: null });
  assert.strictEqual(shop.playerView(u).items.find(i => i.item === 'argile').capLeft, undefined);
});

test('achats de TEST (avant-première) : stock commun de test, aucune pièce, jamais de passage vers le réel', () => {
  const u = realPlayer({}, 100000);
  setMode(SHOP, 'private', { privateAccounts: [u] });
  const realPool = JSON.stringify(shop.poolOf('real'));
  assert.strictEqual(shop.access(u).scope, 'sandbox');
  err(() => shop.buy(u, { item: 'quartz', qty: 1, unitCents: shop.buyTable().quartz.buyCents, requestId: rid() }), 'out_of_stock');
  // Vente de TEST d'un autre compte en avant-première → stock commun de TEST seulement
  const v = realPlayer({}, 0);
  setMode(SALE, 'private', { privateAccounts: [v] });
  previews.adjustStock(SALE, v, 'quartz', 5, { kind: 'admin' });
  sale.sell(v, { item: 'quartz', qty: 5, unitCents: sale.priceTable().quartz.unitCents, requestId: rid() });
  assert.strictEqual(shop.poolOf('sandbox').quartz, 5);
  assert.strictEqual(JSON.stringify(shop.poolOf('real')), realPool, 'stock commun réel intact');
  const before = saveOf(u);
  const r = shop.buy(u, { item: 'quartz', qty: 3, unitCents: shop.buyTable().quartz.buyCents, requestId: rid() });
  assert.deepStrictEqual([r.sandbox, r.poolLeft, r.stockAfter, r.coinsCents], [true, 2, 3, undefined]);
  assert.deepStrictEqual(saveOf(u), before, 'aucune pièce débitée, sauvegarde inchangée');
  assert.strictEqual(realStock(u, 'quartz'), 0, 'inventaire réel intact');
  // Reset du bac à sable partagé : achats et stock commun de TEST effacés, le réel reste
  previews.resetSandbox(SHOP, previews.SHARED, { confirm: SHOP });
  assert.deepStrictEqual(shop.poolOf('sandbox'), {});
  assert.strictEqual(JSON.stringify(shop.poolOf('real')), realPool);
  setMode(SHOP, 'public'); setMode(SALE, 'public');
});

test('décision du propriétaire : boutique publique UNE fois si le drapeau n\'a jamais été touché', () => {
  const D = [{ id: `t134shop-${rid()}`, note: 'test' }];
  db.getDb().prepare('DELETE FROM preview_features WHERE feature_key = ?').run(SHOP);
  assert.strictEqual(previews.settings(SHOP).mode, 'off');
  assert.strictEqual(shop.applyOwnerDecisions(D)[0].done[SHOP], 'public');
  previews.updateSettings(SHOP, { mode: 'off' });
  assert.deepStrictEqual(shop.applyOwnerDecisions(D), [], 'jamais rejouée');
  assert.strictEqual(previews.settings(SHOP).mode, 'off');
  assert.match(shop.OWNER_DECISIONS[0].id, /^issue134-public-material-shop/);
  setMode(SHOP, 'public');
  const a = shop.adminView();
  assert.ok(a.buyPrices.length > 10 && a.telemetry.total.buys >= 1);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_SHOP || '3247';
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

test('HTTP : dernier stock disputé en parallèle, même clé = un seul débit, barème admin', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-shop-134-http-');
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
    assert.strictEqual((await guest('GET', '/api/shop/materials')).status, 401);
    assert.strictEqual((await guest('POST', '/api/shop/materials/buy', {})).status, 401);
    const players = [];
    for (let i = 0; i < 4; i++) {
      const c = client();
      assert.strictEqual((await c('POST', '/api/register', { username: `buyer${i}`, email: `buyer${i}@example.invalid`, password: 'secret123' })).status, 200);
      assert.strictEqual((await c('POST', '/api/me/save', { data: { coins: 100, coinsCents: 10000, coinSub: 0, walletV: 2 } })).status, 200);
      players.push(c);
    }
    let r = await players[0]('GET', '/api/shop/materials');
    assert.deepStrictEqual([r.status, r.body.code], [404, 'preview_off'], 'OFF par défaut hors production');
    for (const k of [INV, SALE, SHOP]) {
      r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #134' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    }
    raw = new Database(dbFile);
    raw.pragma('busy_timeout = 5000');
    const uid = n => raw.prepare('SELECT id FROM users WHERE username = ?').get(n).id;
    // buyer0 vend 10 pierres → stock commun 10
    raw.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'pierre', 10)").run(uid('buyer0'));
    r = await players[0]('POST', '/api/inventory/sell', { item: 'pierre', qty: 10, unitCents: 10, requestId: rid() });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await players[1]('GET', '/api/shop/materials');
    const pierre = r.body.items.find(i => i.item === 'pierre');
    assert.deepStrictEqual([r.status, r.body.sandbox, pierre.pool, pierre.buyCents, pierre.sellCents, r.body.coinsCents], [200, false, 10, 250, 10, 10000]);
    // 3 joueurs × 4 achats de 3 en parallèle (36 demandés) pour 10 : jamais négatif, conservation exacte
    const reqs = [];
    for (let i = 1; i <= 3; i++) for (let k = 0; k < 4; k++) reqs.push(players[i]('POST', '/api/shop/materials/buy', { item: 'pierre', qty: 3, unitCents: 250, requestId: rid() }).then(x => ({ i, ...x })));
    const res = await Promise.all(reqs);
    const okN = res.filter(x => x.status === 200).length;
    assert.ok(res.filter(x => x.status !== 200).every(x => x.status === 409 && x.body.code === 'out_of_stock'), res.map(x => `${x.status}:${x.body?.code}`).join(','));
    assert.strictEqual(okN, 3, 'trois lots de 3 pour un stock de 10');
    const pool = raw.prepare("SELECT qty FROM material_pool WHERE scope = 'real' AND item = 'pierre'").get().qty;
    assert.strictEqual(pool, 1);
    let bought = 0, spent = 0;
    for (let i = 1; i <= 3; i++) {
      bought += raw.prepare("SELECT COALESCE(SUM(qty), 0) q FROM inventory_stock WHERE user_id = ? AND item = 'pierre'").get(uid(`buyer${i}`)).q;
      spent += 10000 - JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid(`buyer${i}`)).data).coinsCents;
    }
    assert.deepStrictEqual([bought + pool, spent], [10, okN * 3 * 250], 'conservation exacte, pièces = achats réussis');
    // Dernier exemplaire : 3 joueurs en même temps, un seul gagnant
    const last = await Promise.all([1, 2, 3].map(i => players[i]('POST', '/api/shop/materials/buy', { item: 'pierre', qty: 1, unitCents: 250, requestId: rid() })));
    assert.strictEqual(last.filter(x => x.status === 200).length, 1, last.map(x => x.status).join(','));
    assert.strictEqual(raw.prepare("SELECT qty FROM material_pool WHERE scope = 'real' AND item = 'pierre'").get().qty, 0);
    r = await players[1]('GET', '/api/shop/materials');
    assert.strictEqual(r.body.items.find(i => i.item === 'pierre').pool, 0, 'rupture visible');
    // Même clé 5 fois en parallèle : un seul débit
    raw.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'gres', 5)").run(uid('buyer0'));
    assert.strictEqual((await players[0]('POST', '/api/inventory/sell', { item: 'gres', qty: 5, unitCents: 16, requestId: rid() })).status, 200);
    const c0 = JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid('buyer3')).data).coinsCents;
    const same = rid();
    const dup = await Promise.all(Array.from({ length: 5 }, () => players[3]('POST', '/api/shop/materials/buy', { item: 'gres', qty: 2, unitCents: 400, requestId: same })));
    assert.ok(dup.every(x => x.status === 200), dup.map(x => x.status).join(','));
    assert.strictEqual(dup.filter(x => x.body.duplicate === false).length, 1);
    assert.ok(dup.every(x => x.body.newCoinsCents === c0 - 800));
    assert.strictEqual(raw.prepare("SELECT qty FROM material_pool WHERE scope = 'real' AND item = 'gres'").get().qty, 3);
    // Barème admin : achat ≤ vente refusé ; pourcentage d'achat modifiable ; surveillance
    r = await admin('PUT', '/api/admin/material-sale', { buyPrices: { gres: { buyCents: 16 } } });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'buy_not_above_sell']);
    r = await admin('PUT', '/api/admin/material-sale', { buyPct: 40 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.shop.buyPct, 40);
    assert.strictEqual(r.body.shop.buyPrices.find(x => x.item === 'gres').buyCents, 320);
    r = await players[3]('POST', '/api/shop/materials/buy', { item: 'gres', qty: 1, unitCents: 400, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code, r.body.unitCents], [409, 'price_changed', 320]);
    r = await admin('GET', '/api/admin/material-sale');
    assert.ok(r.status === 200 && r.body.shop.telemetry.total.buys >= 4 && r.body.shop.pool.gres === 3);
  } finally {
    if (raw) raw.close();
    server.kill('SIGTERM');
    await new Promise(r => server.once('exit', r));
  }
});

test('interface : textes FR/EN/NL/ES complets, Boutique dans l\'en-tête, routes conservées, carte admin', () => {
  const ui = require('../public/js/materialShop.js');
  const fr = Object.keys(ui._txt.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(ui._txt[l]).sort(), fr.slice().sort(), l);
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.includes('id="btn-shop"') && html.includes('js/materialShop.js'));
  assert.ok(html.indexOf('id="btn-shop"') < html.indexOf('id="game-logo"'), 'à côté de la cloche, à gauche du logo');
  assert.ok(!html.includes('data-view="shop"'), 'plus dans la barre du bas');
  for (const v of ['dig', 'upgrades', 'collection', 'daily']) assert.ok(html.includes(`data-view="${v}"`), `entrée ${v} conservée`);
  assert.match(html, /<button id="btn-season"[^>]*aria-controls="view-season"/, 'Saison : trophée de l\'en-tête (#231)');
  assert.ok(html.includes('id="view-shop"'));
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.ok(main.includes("shop: 'btn-shop'") && main.includes('/api/shop/materials/buy'));
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.ok(adm.includes('id="ms-buy-pct"') && adm.includes('id="ms-shop-pool"'));
});
