/**
 * Revente volontaire des matériaux contre des pièces (#134).
 *
 * Partie 1 (modules, base temporaire) : barème par défaut (2 % de la récompense de base, coffres/festifs exclus),
 * prix propre et suspension, accès par drapeau séparé, vente réelle atomique (stock + pièces au centime + révision
 * + journaux), idempotence, refus précis sans effet (stock, prix changé, suspendu, main de jeu, sans sauvegarde),
 * ventes de TEST sans pièce ni conversion vers le réel, plafond facultatif, décision du propriétaire unique,
 * journaux en ajout seul, reset du bac à sable.
 * Partie 2 (HTTP réel) : 404 fermé / 401 invité, ventes et dons concurrents sur le même stock (jamais négatif,
 * conservation exacte), même clé en parallèle = un seul crédit, barème admin, interface FR/EN/NL/ES.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-sale-134-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const sale         = require('../server/materialSale');

const INV = 'inventory', SALE = 'material_sale';
let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`sale_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const pub = key => previews.updateSettings(key, { mode: 'public', go: 'GO', note: 'test #134' });
const saveOf = uid => { const r = db.getUserSave(uid); return r ? { version: r.version, data: JSON.parse(r.data) } : null; };
const realStock = uid => Object.fromEntries(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(uid).map(r => [r.item, r.qty]));
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
/** Compte réel avec une sauvegarde (100,00 pièces) et du stock réel. */
function realPlayer(stock = { pierre: 50, diamant: 2 }) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: 100, coinsCents: 10000, coinSub: 0, walletV: 2, gems: 3 }));
  for (const [it, q] of Object.entries(stock)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); sale.init(); require('../server/materialShop').init();   // boutique communautaire (#134, 17/12) : la vente alimente le stock commun
});

test('barème par défaut : 2 % de la récompense de base, au centime, coffres et festifs exclus ; validations admin', () => {
  sale.init();   // idempotent
  const t = sale.priceTable();
  assert.strictEqual(sale.settings().defaultPct, 2);
  assert.strictEqual(t.pierre.unitCents, 10, 'pierre (5 pièces) → 0,10');
  assert.strictEqual(t.terre_meuble.unitCents, 2, 'terre (1 pièce) → 0,02');
  assert.strictEqual(t.diamant.unitCents, 6400, 'diamant (3 200) → 64,00');
  assert.ok(Object.values(t).every(p => p.enabled && p.source === 'default' && p.unitCents >= 1));
  for (const id of Object.keys(t)) assert.ok(monuments.materials().has(id));
  assert.ok(!t.coffre_bois && !t.vieille_caisse && !Object.keys(t).some(k => k.startsWith('festif_')), 'coffres et festifs exclus');
  assert.strictEqual(sale.defaultCents(0, 2), 0);
  assert.strictEqual(sale.defaultCents(1, 0.1), 1, 'au moins 1 centime');
  err(() => sale.updateSettings({ defaultPct: 0 }), 'bad_pct');
  err(() => sale.updateSettings({ defaultPct: 51 }), 'bad_pct');
  err(() => sale.updateSettings({ dailyCapCents: -5 }), 'bad_cap');
  err(() => sale.updateSettings({ prices: { coffre_bois: { priceCents: 5 } } }), 'bad_item');
  err(() => sale.updateSettings({ prices: { pierre: { priceCents: 0 } } }), 'bad_price');
  err(() => sale.updateSettings({ prices: { pierre: { priceCents: 1.5 } } }), 'bad_price');
  assert.strictEqual(sale.priceTable().pierre.unitCents, 10, 'un refus ne change rien');
  const r = sale.updateSettings({ defaultPct: 1, prices: { granite: { priceCents: 99 }, charbon: { enabled: false } } }, { actor: 'test' });
  assert.ok(r.changed);
  const t2 = sale.priceTable();
  assert.strictEqual(t2.pierre.unitCents, 5);
  assert.deepStrictEqual([t2.granite.unitCents, t2.granite.source], [99, 'custom']);
  assert.strictEqual(t2.charbon.enabled, false);
  assert.strictEqual(sale.updateSettings({ defaultPct: 1 }).changed, false, 'aucun changement = rien journalisé');
  sale.updateSettings({ defaultPct: 2, prices: { granite: { priceCents: null }, charbon: { enabled: true } } }, { actor: 'test' });
  assert.strictEqual(sale.priceTable().granite.source, 'default');
  assert.ok(db.getDb().prepare('SELECT COUNT(*) n FROM material_sale_audit').get().n >= 2);
  assert.throws(() => db.getDb().prepare('DELETE FROM material_sale_audit').run(), /ajout seul/);
});

test('accès : OFF = 404 ; vente fermée tant que le drapeau material_sale est OFF, même inventaire public', () => {
  const u = realPlayer();
  err(() => sale.playerView(u), 'preview_off');
  pub(INV);
  assert.strictEqual(sale.access(u), null);
  err(() => sale.sell(u, { item: 'pierre', qty: 1, unitCents: 10, requestId: rid() }), 'preview_off');
  assert.strictEqual(realStock(u).pierre, 50);
});

test('vente réelle : stock débité, pièces créditées au centime, nouvelle révision, journaux ; renvoi sans double crédit', () => {
  pub(INV); pub(SALE);
  const u = realPlayer();
  const v0 = saveOf(u).version;
  const view = sale.playerView(u);
  assert.strictEqual(view.scope, 'real');
  assert.strictEqual(view.prices.pierre, 10);
  assert.deepStrictEqual([view.stock.pierre, view.dailyCapCents, view.capLeftCents], [50, null, null]);
  const key = rid();
  const r = sale.sell(u, { item: 'pierre', qty: 13, unitCents: 10, requestId: key });
  assert.deepStrictEqual([r.duplicate, r.sandbox, r.totalCents, r.stockLeft, r.coinsCents], [false, false, 130, 37, 10130]);
  const s = saveOf(u);
  assert.strictEqual(s.version, v0 + 1);
  assert.strictEqual(r.revision, s.version);
  assert.deepStrictEqual([s.data.coinsCents, s.data.coins, s.data.gems, s.data.walletV], [10130, 101.3, 3, 2], 'seules les pièces changent');
  assert.strictEqual(realStock(u).pierre, 37);
  const led = db.getDb().prepare("SELECT * FROM inventory_ledger WHERE user_id = ? AND kind = 'sell'").all(u);
  assert.deepStrictEqual(led.map(x => [x.item, x.delta, x.qty_after, x.ref]), [['pierre', -13, 37, key]]);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM user_events WHERE user_id = ? AND event_type = 'material_sale'").get(u).n, 1);
  // Renvoi (réseau coupé) : même résultat, aucun second débit ni crédit
  const again = sale.sell(u, { item: 'pierre', qty: 13, unitCents: 10, requestId: key });
  assert.deepStrictEqual([again.duplicate, again.totalCents, again.coinsCents, again.revision], [true, 130, 10130, s.version]);
  assert.strictEqual(saveOf(u).version, s.version);
  assert.strictEqual(realStock(u).pierre, 37);
  err(() => sale.sell(u, { item: 'pierre', qty: 2, unitCents: 10, requestId: key }), 'request_reused');
  // Diamant : 2 × 64,00
  assert.strictEqual(sale.sell(u, { item: 'diamant', qty: 2, unitCents: 6400, requestId: rid() }).coinsCents, 10130 + 12800);
  assert.strictEqual(realStock(u).diamant, undefined);
  assert.strictEqual(sale.playerView(u).recent.length, 2);
  assert.throws(() => db.getDb().prepare('UPDATE material_sales SET qty = 1').run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare("DELETE FROM material_sales WHERE scope = 'real'").run(), /ajout seul/);
});

test('refus précis, sans aucun effet : stock, prix changé, suspendu, non vendable, main de jeu, sans sauvegarde, entrées invalides', () => {
  pub(INV); pub(SALE);
  const u = realPlayer({ pierre: 5 });
  const before = JSON.stringify([saveOf(u), realStock(u)]);
  const sell = (o, opts) => sale.sell(u, { item: 'pierre', qty: 1, unitCents: 10, requestId: rid(), ...o }, opts);
  err(() => sell({ qty: 6 }), 'insufficient_stock');
  err(() => sell({ unitCents: 11 }), 'price_changed');
  err(() => sell({ item: 'coffre_bois', unitCents: 0 }), 'not_sellable');
  err(() => sell({ item: 'inconnu' }), 'not_sellable');
  err(() => sell({ qty: 0 }), 'bad_qty');
  err(() => sell({ qty: 1.5 }), 'bad_qty');
  err(() => sell({ qty: -3 }), 'bad_qty');
  err(() => sell({ unitCents: -1 }), 'bad_price');
  err(() => sell({ requestId: 'court' }), 'bad_request_id');
  err(() => sell({}, { mayWrite: () => false }), 'not_controller');
  sale.updateSettings({ prices: { pierre: { enabled: false } } });
  err(() => sell({}), 'item_disabled');
  assert.strictEqual(sale.playerView(u).prices.pierre, undefined, 'suspendu : absent du barème joueur');
  sale.updateSettings({ prices: { pierre: { enabled: true } } });
  assert.strictEqual(JSON.stringify([saveOf(u), realStock(u)]), before, 'aucun refus ne touche au stock ni aux pièces');
  // Pas de sauvegarde : refus, stock intact (débit annulé avec la transaction)
  const n = newUser();
  monuments.adjustStock('real', n, 'pierre', 3, { kind: 'mined' });
  err(() => sale.sell(n, { item: 'pierre', qty: 1, unitCents: 10, requestId: rid() }), 'no_save');
  assert.strictEqual(realStock(n).pierre, 3);
  assert.strictEqual(db.getDb().prepare('SELECT COUNT(*) n FROM material_sales WHERE user_id = ?').get(n).n, 0);
});

test('plafond quotidien facultatif (désactivé par défaut) : refus au-delà, montant restant affiché', () => {
  pub(INV); pub(SALE);
  const u = realPlayer({ pierre: 100 });
  sale.updateSettings({ dailyCapCents: 50 });
  assert.strictEqual(sale.playerView(u).capLeftCents, 50);
  sale.sell(u, { item: 'pierre', qty: 4, unitCents: 10, requestId: rid() });
  assert.throws(() => sale.sell(u, { item: 'pierre', qty: 2, unitCents: 10, requestId: rid() }), e => e.code === 'daily_cap' && e.extra.capLeftCents === 10);
  sale.sell(u, { item: 'pierre', qty: 1, unitCents: 10, requestId: rid() });
  assert.strictEqual(sale.playerView(u).capLeftCents, 0);
  // Lendemain (25 h plus tard) : de nouveau possible
  assert.strictEqual(sale.sell(u, { item: 'pierre', qty: 2, unitCents: 10, requestId: rid() }, { nowMs: Date.now() + 25 * 3600_000 }).totalCents, 20);
  sale.updateSettings({ dailyCapCents: null });
  assert.strictEqual(sale.playerView(u).capLeftCents, null);
});

test('ventes de TEST : stock de test débité, aucune pièce, aucun effet sur le réel ; reset isolé', () => {
  // Vente en privé, inventaire public : stock de test propre à la vente (injecté par l'admin), jamais le réel
  pub(INV);
  const u = realPlayer({ pierre: 20 });
  previews.updateSettings(SALE, { mode: 'private', privateAccounts: [u] });
  const other = realPlayer({ pierre: 20 });
  assert.strictEqual(sale.access(other), null, 'compte non listé : fermé');
  err(() => sale.playerView(other), 'preview_off');
  assert.deepStrictEqual(sale.access(u), { scope: 'sandbox', stockKey: SALE });
  const before = JSON.stringify([saveOf(u), realStock(u)]);
  assert.deepStrictEqual(sale.playerView(u).stock, {}, 'le stock réel n\'est pas vendable en test');
  err(() => sale.sell(u, { item: 'pierre', qty: 1, unitCents: 10, requestId: rid() }), 'insufficient_stock');
  previews.inject(SALE, u, 'pierre', 30);
  const r = sale.sell(u, { item: 'pierre', qty: 30, unitCents: 10, requestId: rid() });
  assert.deepStrictEqual([r.sandbox, r.totalCents, r.stockLeft, r.coinsCents, r.revision], [true, 300, 0, undefined, undefined]);
  assert.strictEqual(JSON.stringify([saveOf(u), realStock(u)]), before, 'pièces et stock réels intacts');
  // Inventaire en avant-première : la vente utilise son stock de test, toujours sans pièce
  const w = realPlayer({});
  previews.updateSettings(INV, { mode: 'private', privateAccounts: [w] });
  pub(SALE);
  assert.deepStrictEqual(sale.access(w), { scope: 'sandbox', stockKey: INV });
  assert.strictEqual(sale.access(u), null, 'inventaire non ouvert à u : vente fermée');
  previews.inject(INV, w, 'gres', 5);
  const v0 = saveOf(w).version;
  assert.strictEqual(sale.sell(w, { item: 'gres', qty: 5, unitCents: 16, requestId: rid() }).sandbox, true);
  assert.strictEqual(saveOf(w).version, v0);
  // Reset du bac à sable « material_sale » : ventes de test effacées, ventes réelles jamais
  const real = db.getDb().prepare("SELECT COUNT(*) n FROM material_sales WHERE scope = 'real'").get().n;
  previews.resetSandbox(SALE, 0, { confirm: SALE });
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM material_sales WHERE scope = 'sandbox'").get().n, 0);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM material_sales WHERE scope = 'real'").get().n, real);
  pub(INV);
});

test('décision du propriétaire : public UNE fois si le drapeau n\'a jamais été touché ; un choix du panel l\'emporte', () => {
  const D = [{ id: `t134-${rid()}`, note: 'test' }];
  db.getDb().prepare('DELETE FROM preview_features WHERE feature_key = ?').run(SALE);
  assert.strictEqual(previews.settings(SALE).mode, 'off');
  const r = sale.applyOwnerDecisions(D);
  assert.strictEqual(r[0].done[SALE], 'public');
  assert.strictEqual(previews.settings(SALE).mode, 'public');
  previews.updateSettings(SALE, { mode: 'off' });
  assert.deepStrictEqual(sale.applyOwnerDecisions(D), [], 'jamais rejouée');
  assert.strictEqual(previews.settings(SALE).mode, 'off', 'le choix du panel reste');
  const D2 = [{ id: `t134-${rid()}`, note: 'test' }];
  assert.strictEqual(sale.applyOwnerDecisions(D2)[0].done[SALE], 'inchangé (off)');
  assert.strictEqual(sale.OWNER_DECISIONS.length, 1);
  assert.match(sale.OWNER_DECISIONS[0].id, /^issue134-/);
});

test('surveillance admin : ventes réelles seulement, par matériau, plus gros vendeur', () => {
  pub(INV); pub(SALE);
  const u = realPlayer({ quartz: 10 });
  sale.sell(u, { item: 'quartz', qty: 10, unitCents: 140, requestId: rid() });
  const a = sale.adminView();
  assert.strictEqual(a.feature, 'public');
  assert.ok(a.telemetry.last24h.sales >= 1);
  assert.ok(a.telemetry.byItem.some(x => x.item === 'quartz' && x.units === 10 && x.cents === 1400));
  assert.ok(a.telemetry.top24h && a.telemetry.top24h.cents >= 1400);
  assert.ok(a.recent.length >= 1 && a.prices.length > 10);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_SALE || '3246';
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

test('HTTP : accès, ventes et dons concurrents sur le même stock, même clé en parallèle, barème admin', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-sale-134-http-');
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
    const p = client(), guest = client();
    assert.strictEqual((await p('POST', '/api/register', { username: 'seller', email: 'seller@example.invalid', password: 'secret123' })).status, 200);
    assert.strictEqual((await guest('GET', '/api/inventory/sale')).status, 401);
    assert.strictEqual((await guest('POST', '/api/inventory/sell', {})).status, 401);
    assert.strictEqual((await guest('GET', '/api/admin/material-sale')).status, 401);
    let r = await p('GET', '/api/inventory/sale');
    assert.deepStrictEqual([r.status, r.body.code], [404, 'preview_off']);
    for (const k of [INV, 'monuments', SALE]) {
      r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #134' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    }
    // Sauvegarde du joueur (100,00 pièces), puis 100 pierres dans son inventaire réel
    r = await p('POST', '/api/me/save', { data: { coins: 100, coinsCents: 10000, coinSub: 0, walletV: 2 } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    raw = new Database(dbFile);
    raw.pragma('busy_timeout = 5000');
    const uid = raw.prepare("SELECT id FROM users WHERE username = 'seller'").get().id;
    raw.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'pierre', 100)").run(uid);
    r = await p('GET', '/api/inventory/sale');
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual([r.body.sandbox, r.body.prices.pierre, r.body.stock.pierre], [false, 10, 100]);
    // Monument public de test, ouvert longtemps (indépendant de la date du jour), besoin > stock
    r = await admin('POST', '/api/admin/monuments', { slug: 'sale-134-test', names: { fr: 'Test vente' }, recipe: [{ item: 'pierre', qty: 500 }],
      startsAt: '2026-01-01T00:00:00Z', endsAt: '2099-01-01T00:00:00Z', status: 'active', visibility: 'public' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const mon = (await p('GET', '/api/monuments')).body.monuments.find(m => m.slug === 'sale-134-test');
    assert.ok(mon && mon.phase === 'open');
    // 15 ventes de 7 et 15 dons de 7 en parallèle (210 demandés) pour 100 pierres : jamais négatif, rien de perdu
    const reqs = [];
    for (let i = 0; i < 15; i++) {
      reqs.push(p('POST', '/api/inventory/sell', { item: 'pierre', qty: 7, unitCents: 10, requestId: rid() }).then(x => ({ kind: 'sell', ...x })));
      reqs.push(p('POST', `/api/monuments/${mon.id}/contribute`, { item: 'pierre', qty: 7, requestId: rid() }).then(x => ({ kind: 'give', ...x })));
    }
    const res = await Promise.all(reqs);
    const sold = res.filter(x => x.kind === 'sell' && x.status === 200).length * 7;
    const given = res.filter(x => x.kind === 'give' && x.status === 200).length * 7;
    assert.ok(res.filter(x => x.status !== 200).every(x => x.status === 409 && x.body.code === 'insufficient_stock'), res.map(x => `${x.status}:${x.body?.code}`).join(','));
    const left = raw.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'pierre'").get(uid).qty;
    assert.ok(left >= 0 && left < 7, `reste ${left}`);
    assert.strictEqual(sold + given + left, 100, 'conservation exacte : vendu + donné + reste = stock initial');
    const coins = JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents;
    assert.strictEqual(coins, 10000 + sold * 10, 'pièces = exactement les ventes réussies');
    // Même clé envoyée 5 fois en parallèle : un seul crédit
    raw.prepare("UPDATE inventory_stock SET qty = qty + 10 WHERE user_id = ? AND item = 'pierre'").run(uid);
    const same = rid();
    const dup = await Promise.all(Array.from({ length: 5 }, () => p('POST', '/api/inventory/sell', { item: 'pierre', qty: 3, unitCents: 10, requestId: same })));
    assert.ok(dup.every(x => x.status === 200), dup.map(x => x.status).join(','));
    assert.strictEqual(dup.filter(x => x.body.duplicate === false).length, 1);
    assert.ok(dup.every(x => x.body.newCoinsCents === coins + 30));
    assert.strictEqual(JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents, coins + 30);
    // Prix changé par l'admin entre l'affichage et la confirmation : refus, nouveau prix renvoyé
    r = await admin('PUT', '/api/admin/material-sale', { prices: { pierre: { priceCents: 12 } } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.prices.find(x => x.item === 'pierre').unitCents, 12);
    r = await p('POST', '/api/inventory/sell', { item: 'pierre', qty: 1, unitCents: 10, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code, r.body.unitCents], [409, 'price_changed', 12]);
    r = await admin('PUT', '/api/admin/material-sale', { defaultPct: 99 });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'bad_pct']);
    r = await admin('GET', '/api/admin/material-sale');
    assert.strictEqual(r.status, 200);
    assert.ok(r.body.telemetry.total.sales >= 2);
    // OFF depuis le panel : fermé tout de suite (404), le stock reste
    r = await admin('PUT', `/api/admin/previews/${SALE}`, { mode: 'off' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual((await p('POST', '/api/inventory/sell', { item: 'pierre', qty: 1, unitCents: 12, requestId: rid() })).status, 404);
    assert.strictEqual((await p('GET', '/api/inventory/sale')).status, 404);
  } finally {
    if (raw) raw.close();
    server.kill('SIGTERM');
    await new Promise(r => server.once('exit', r));
  }
});

test('interface : textes de vente FR/EN/NL/ES complets, carte admin présente', () => {
  const ui = require('../public/js/monuments.js');
  const fr = Object.keys(ui._txt.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(ui._txt[l]).sort(), fr.slice().sort(), l);
  for (const k of ['sell', 'sell_confirm', 'sell_ok', 'sell_ok_test', 'sell_intro', 'sell_test', 'e_price_changed', 'e_daily_cap']) {
    for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(ui._txt[l][k], `${l}.${k}`);
  }
  assert.strictEqual(typeof ui.setSeller, 'function');
  const html = require('fs').readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.ok(html.includes('id="ms-card"') && html.includes('material-sale-admin.js'));
});
