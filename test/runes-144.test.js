/**
 * Runes de transmutation (#144, GO du propriétaire du 17/12/2026).
 *
 * Partie 1 (modules, base temporaire) : barème (croissant par rareté, toujours > revente des matériaux obtenus,
 * spéciaux désactivés), achat réel atomique et idempotent (pièces au centime, révision, journaux), refus sans effet,
 * matériau à découvrir, activation (une seule active, clé idempotente, bloc entamé non transformé), conversion
 * serveur des blocs validés (manuel/Auto-Dig indifférent, coffres/festifs/matériau choisi exclus, jamais en double,
 * décompte persistant sur plusieurs sauvegardes, saison suivante), drapeau OFF = pause sans perte, runes de TEST
 * (le réel ne bouge jamais), reset du bac à sable, décision du propriétaire.
 * Partie 2 (HTTP réel) : achats et activations parallèles (un seul effet actif, une seule rune débitée, même clé =
 * un seul débit), état renvoyé après sauvegarde, barème admin.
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
const dir = makeTmpDir('dig-runes-144-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const sale         = require('../server/materialSale');
const runes        = require('../server/runes');

const INV = 'inventory', KEY = 'runes';
let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`rune_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const setMode = (key, mode, extra = {}) => previews.updateSettings(key, { mode, go: 'GO', note: 'test #144', ...extra });
const saveOf = uid => { const r = db.getUserSave(uid); return r ? { version: r.version, data: JSON.parse(r.data) } : null; };
const realStock = (uid, it) => db.getDb().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
/** Blocs validés par le serveur (comme badges.processSave) puis crédit de l'inventaire. */
function mine(uid, counts) {
  const up = db.getDb().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?)
    ON CONFLICT(user_id, stat) DO UPDATE SET value = value + excluded.value`);
  for (const [id, n] of Object.entries(counts)) up.run(uid, `blocks:${id}`, n);
  return monuments.processSave(uid);
}
function player(cents = 1_000_000, known = ['pierre', 'diamant', 'charbon']) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: cents / 100, coinsCents: cents, coinSub: 0, walletV: 2, gems: 3 }));
  mine(u, Object.fromEntries(known.map(k => [k, 1])));   // premier passage : curseur posé, aucun rétro-crédit
  return u;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); sale.init(); runes.init();
  setMode(INV, 'public'); setMode(KEY, 'public');
});

test('barème : croissant par rareté, > revente des matériaux obtenus, spéciaux désactivés, validations admin', () => {
  runes.init();   // idempotent
  const t = runes.priceTable();
  assert.deepStrictEqual([t.pierre.priceCents, t.charbon.priceCents, t.minerai_or.priceCents, t.rubis.priceCents, t.diamant.priceCents],
    [5000, 33000, 220000, 1950000, 12800000], 'pierre 50 · charbon 330 · or 2 200 · rubis 19 500 · diamant 128 000');
  assert.strictEqual(t.terre_meuble.priceCents, 2500, 'plancher 25 pièces');
  assert.ok(!t.coffre_bois && !t.festif_bonnet_noel, 'ni coffre ni bloc festif');
  assert.deepStrictEqual([t.fer_meteorique.enabled, t.cristal_ancien.enabled, t.diamant.enabled], [false, false, true]);
  const sell = sale.priceTable();
  for (const p of Object.values(t)) assert.ok(p.priceCents > 10 * sell[p.item].unitCents, `${p.item} : rune > revente de 10 blocs`);
  err(() => runes.updateSettings({ prices: { pierre: { priceCents: 100 } } }), 'below_resale');
  err(() => runes.updateSettings({ prices: { coffre_bois: { priceCents: 9999 } } }), 'bad_item');
  err(() => runes.updateSettings({ pct: 0 }), 'bad_pct');
  err(() => runes.updateSettings({ rarityMult: { mythique: 2 } }), 'bad_mult');
  assert.ok(runes.updateSettings({ prices: { pierre: { priceCents: 7000 } } }, { actor: 'test' }).changed);
  assert.strictEqual(runes.priceTable().pierre.priceCents, 7000);
  runes.updateSettings({ prices: { pierre: { priceCents: null } }, rarityMult: { legendaire: 5 } });
  assert.deepStrictEqual([runes.priceTable().pierre.priceCents, runes.priceTable().diamant.priceCents], [5000, 16000000]);
  runes.updateSettings({ rarityMult: { legendaire: 4 } });
  assert.ok(db.getDb().prepare("SELECT COUNT(*) n FROM rune_audit WHERE action = 'settings'").get().n >= 3);
  assert.throws(() => db.getDb().prepare('DELETE FROM rune_audit').run(), /ajout seul/);
});

test('achat réel : pièces au centime, révision, stock de runes, journaux ; idempotent ; refus sans effet', () => {
  const u = player(100_000);   // 1 000,00 pièces
  const v0 = saveOf(u).version;
  const req = rid();
  const r = runes.buy(u, { item: 'pierre', qty: 3, unitCents: 5000, requestId: req });
  assert.deepStrictEqual([r.duplicate, r.sandbox, r.totalCents, r.owned, r.coinsCents], [false, false, 15000, 3, 85000]);
  const s = saveOf(u);
  assert.deepStrictEqual([s.data.coinsCents, s.data.gems, s.version], [85000, 3, v0 + 1], 'seules les pièces changent');
  assert.deepStrictEqual(runes.stockOf('real', u), { pierre: 3 });
  const again = runes.buy(u, { item: 'pierre', qty: 3, unitCents: 5000, requestId: req });
  assert.deepStrictEqual([again.duplicate, again.coinsCents, again.owned], [true, 85000, 3]);
  err(() => runes.buy(u, { item: 'pierre', qty: 1, unitCents: 5000, requestId: req }), 'request_reused');
  const snap = () => JSON.stringify([saveOf(u), runes.stockOf('real', u)]);
  const s0 = snap();
  err(() => runes.buy(u, { item: 'rubis', qty: 1, unitCents: 1950000, requestId: rid() }), 'locked');   // jamais miné
  err(() => runes.buy(u, { item: 'diamant', qty: 1, unitCents: 12800000, requestId: rid() }), 'insufficient_coins');
  err(() => runes.buy(u, { item: 'pierre', qty: 1, unitCents: 4000, requestId: rid() }), 'price_changed');
  err(() => runes.buy(u, { item: 'pierre', qty: 0, unitCents: 5000, requestId: rid() }), 'bad_qty');
  err(() => runes.buy(u, { item: 'pierre', qty: 101, unitCents: 5000, requestId: rid() }), 'bad_qty');
  err(() => runes.buy(u, { item: 'coffre_bois', qty: 1, unitCents: 5000, requestId: rid() }), 'not_rune');
  err(() => runes.buy(u, { item: 'pierre', qty: 1, unitCents: 5000, requestId: 'x' }), 'bad_request_id');
  err(() => runes.buy(u, { item: 'pierre', qty: 1, unitCents: 5000, requestId: rid() }, { mayWrite: () => false }), 'not_controller');
  runes.updateSettings({ prices: { pierre: { enabled: false } } });
  err(() => runes.buy(u, { item: 'pierre', qty: 1, unitCents: 5000, requestId: rid() }), 'item_disabled');
  runes.updateSettings({ prices: { pierre: { enabled: true } } });
  assert.strictEqual(snap(), s0, 'aucun refus ne change quoi que ce soit');
  assert.throws(() => db.getDb().prepare('UPDATE rune_buys SET qty = 1').run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare("DELETE FROM rune_ledger WHERE scope = 'real'").run(), /ajout seul/);
  const v = runes.playerView(u);
  assert.deepStrictEqual([v.blocksPerRune, v.items.find(i => i.item === 'pierre').owned, v.items.find(i => i.item === 'rubis').unlocked, v.coinsCents], [10, 3, false, 85000]);
  assert.ok(!v.items.some(i => i.item === 'fer_meteorique'), 'rune spéciale désactivée invisible');
});

test('activation + conversion : 10 blocs éligibles, un seul effet, exclusions, décompte persistant, jamais en double', () => {
  const u = player(30_000_000);
  runes.buy(u, { item: 'diamant', qty: 2, unitCents: 12800000, requestId: rid() });
  assert.deepStrictEqual(runes.stockOf('real', u), { diamant: 2 });
  err(() => runes.activate(u, { item: 'pierre', requestId: rid() }), 'no_rune');
  const req = rid();
  const a = runes.activate(u, { item: 'diamant', requestId: req, skipCurrent: true });
  assert.deepStrictEqual([a.duplicate, a.owned, a.effect.item, a.effect.remaining, a.effect.skip], [false, 1, 'diamant', 10, 1]);
  assert.strictEqual(runes.activate(u, { item: 'diamant', requestId: req }).duplicate, true, 'renvoi = même activation');
  assert.deepStrictEqual(runes.stockOf('real', u), { diamant: 1 }, 'une seule rune débitée');
  err(() => runes.activate(u, { item: 'diamant', requestId: rid() }), 'already_active');
  // Sauvegarde 1 : 1 diamant naturel (non éligible), 1 coffre (exclu), 4 pierres dont la 1re = bloc entamé (skip)
  const before = { pierre: realStock(u, 'pierre'), diamant: realStock(u, 'diamant'), charbon: realStock(u, 'charbon') };
  let r = mine(u, { diamant: 1, coffre_bois: 1, pierre: 4 });
  assert.deepStrictEqual(r.credited, { pierre: 1, diamant: 4 }, 'skip 1 pierre, 3 pierres → 3 diamants, +1 diamant naturel');
  assert.strictEqual(runes.activeEffect('real', u).remaining, 7);
  // Sauvegarde 2 : 3 charbons + 2 pierres (les moins précieux d'abord : pierre puis charbon)
  r = mine(u, { charbon: 3, pierre: 2 });
  assert.deepStrictEqual(r.credited, { diamant: 5 });
  assert.strictEqual(runes.activeEffect('real', u).remaining, 2);
  // Sauvegarde 3 : 5 pierres → 2 converties, effet terminé, 3 pierres normales
  r = mine(u, { pierre: 5 });
  assert.deepStrictEqual(r.credited, { pierre: 3, diamant: 2 });
  assert.strictEqual(runes.activeEffect('real', u), null);
  r = mine(u, { pierre: 2 });
  assert.deepStrictEqual(r.credited, { pierre: 2 }, 'effet terminé : plus aucune conversion');
  assert.deepStrictEqual([realStock(u, 'pierre') - before.pierre, realStock(u, 'diamant') - before.diamant, realStock(u, 'charbon') - before.charbon],
    [6, 11, 0], '10 diamants transformés + 1 naturel ; total crédité = blocs validés (14 + 1 coffre exclu)');
  const conv = db.getDb().prepare('SELECT SUM(qty) q FROM rune_conversions WHERE user_id = ?').get(u).q;
  assert.strictEqual(conv, 10);
  const led = db.getDb().prepare("SELECT SUM(delta) q FROM inventory_ledger WHERE user_id = ? AND kind = 'rune'").get(u).q;
  assert.strictEqual(led, 10);
  const st = runes.stateFor(u);
  assert.deepStrictEqual([st.active, st.lastDone.item, st.lastDone.total], [null, 'diamant', 10]);
  // Une 2e rune peut maintenant être activée
  assert.strictEqual(runes.activate(u, { item: 'diamant', requestId: rid() }).effect.remaining, 10);
  assert.throws(() => db.getDb().prepare('DELETE FROM rune_conversions').run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare("DELETE FROM rune_effects WHERE scope = 'real'").run(), /conservés/);
});

test('pas de perte : drapeau OFF = pause, saison suivante, plusieurs sauvegardes ; reprise ensuite', () => {
  const u = player();
  runes.buy(u, { item: 'charbon', qty: 1, unitCents: 33000, requestId: rid() });
  runes.activate(u, { item: 'charbon', requestId: rid() });
  setMode(KEY, 'off');
  let r = mine(u, { pierre: 4 });
  assert.deepStrictEqual(r.credited, { pierre: 4 }, 'OFF : conversion en pause');
  setMode(KEY, 'public');
  assert.strictEqual(runes.activeEffect('real', u).remaining, 10, 'effet intact');
  // Nouvelle saison : les compteurs de blocs ne sont jamais remis à zéro, l'effet continue
  const s = db.getActiveSeason();
  if (s) db.getDb().prepare('UPDATE badge_tracking SET season_id = NULL WHERE user_id = ?').run(u);
  r = mine(u, { pierre: 6 });
  assert.deepStrictEqual(r.credited, { charbon: 6 });
  r = mine(u, { gres: 9 });
  assert.deepStrictEqual(r.credited, { charbon: 4, gres: 5 });
  assert.strictEqual(runes.activeEffect('real', u), null);
});

test('runes de TEST : aucune pièce, le réel ne bouge jamais, reset du bac à sable', () => {
  const u = player(500);
  setMode(KEY, 'private', { privateAccounts: [u] });
  try {
    const v = runes.playerView(u);
    assert.strictEqual(v.sandbox, true);
    const r = runes.buy(u, { item: 'diamant', qty: 1, unitCents: 12800000, requestId: rid() });
    assert.deepStrictEqual([r.sandbox, r.coinsCents], [true, undefined]);
    assert.strictEqual(saveOf(u).data.coinsCents, 500, 'aucune pièce');
    runes.activate(u, { item: 'diamant', requestId: rid() });
    const d0 = realStock(u, 'diamant'), p0 = realStock(u, 'pierre');
    const res = mine(u, { pierre: 3 });
    assert.deepStrictEqual(res.credited, { pierre: 3 }, 'inventaire réel : crédit ordinaire inchangé');
    assert.deepStrictEqual([realStock(u, 'diamant') - d0, realStock(u, 'pierre') - p0], [0, 3]);
    assert.strictEqual(previews.stock(KEY, u).find(x => x.item === 'diamant').qty, 3, 'diamants de TEST');
    assert.strictEqual(runes.activeEffect('sandbox', u).remaining, 7);
    // Un autre compte (non listé) : 404
    err(() => runes.playerView(player()), 'preview_off');
    previews.resetSandbox(KEY, u, { confirm: KEY });
    assert.deepStrictEqual([runes.stockOf('sandbox', u), runes.activeEffect('sandbox', u)], [{}, null]);
  } finally { setMode(KEY, 'public'); }
});

test('décision du propriétaire : appliquée une fois, sans écraser un choix du panel', () => {
  const k = db.getDb().prepare("SELECT 1 FROM preview_features WHERE feature_key = 'runes'").get();
  assert.ok(k, 'drapeau déjà réglé par les tests');
  const id = `test-runes-${rid()}`;
  const out = runes.applyOwnerDecisions([{ id, note: 'test' }]);
  assert.deepStrictEqual(out[0].done, { runes: 'inchangé (public)' });
  assert.deepStrictEqual(runes.applyOwnerDecisions([{ id, note: 'test' }]), [], 'une seule fois');
  assert.strictEqual(runes.OWNER_DECISIONS[0].id, 'issue144-public-runes-2026-12-17');
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_RUNES || '3249';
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

test('HTTP : achats et activations parallèles, un seul effet actif, état après sauvegarde, barème admin', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-runes-144-http-');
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
    assert.strictEqual((await guest('GET', '/api/runes')).status, 401);
    assert.strictEqual((await guest('POST', '/api/runes/buy', {})).status, 401);
    const p = client();
    assert.strictEqual((await p('POST', '/api/register', { username: 'runer', email: 'runer@example.invalid', password: 'secret123' })).status, 200);
    assert.strictEqual((await p('POST', '/api/me/save', { data: { coins: 1000, coinsCents: 100000, coinSub: 0, walletV: 2 } })).status, 200);
    let r = await p('GET', '/api/runes');
    assert.deepStrictEqual([r.status, r.body.code], [404, 'preview_off'], 'OFF par défaut hors production');
    for (const k of [INV, KEY]) {
      r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #144' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    }
    raw = new Database(dbFile);
    raw.pragma('busy_timeout = 5000');
    const uid = raw.prepare("SELECT id FROM users WHERE username = 'runer'").get().id;
    raw.prepare("INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'blocks:pierre', 5)").run(uid);
    r = await p('GET', '/api/runes');
    const pierre = r.body.items.find(i => i.item === 'pierre');
    assert.deepStrictEqual([r.status, r.body.sandbox, pierre.unlocked, pierre.priceCents, r.body.coinsCents, r.body.active], [200, false, true, 5000, 100000, null]);
    // 6 achats parallèles de 4 runes (1 000 pièces, 200 par lot) : 5 réussis, pièces exactes
    const buys = await Promise.all(Array.from({ length: 6 }, () => p('POST', '/api/runes/buy', { item: 'pierre', qty: 4, unitCents: 5000, requestId: rid() })));
    assert.strictEqual(buys.filter(x => x.status === 200).length, 5, buys.map(x => `${x.status}:${x.body?.code}`).join(','));
    assert.ok(buys.filter(x => x.status !== 200).every(x => x.body.code === 'insufficient_coins'));
    const coins = () => JSON.parse(raw.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents;
    assert.strictEqual(coins(), 0);
    // Même clé d'achat 5 fois : un seul débit (on recrédite des pièces pour l'essai)
    raw.prepare('UPDATE user_saves SET data = ? WHERE user_id = ?').run(JSON.stringify({ coins: 100, coinsCents: 10000, coinSub: 0, walletV: 2 }), uid);
    const same = rid();
    const dup = await Promise.all(Array.from({ length: 5 }, () => p('POST', '/api/runes/buy', { item: 'pierre', qty: 1, unitCents: 5000, requestId: same })));
    assert.ok(dup.every(x => x.status === 200) && dup.filter(x => x.body.duplicate === false).length === 1);
    assert.strictEqual(coins(), 5000);
    // 5 activations parallèles (clés différentes) : un seul effet, une seule rune débitée
    const acts = await Promise.all(Array.from({ length: 5 }, () => p('POST', '/api/runes/activate', { item: 'pierre', requestId: rid() })));
    assert.strictEqual(acts.filter(x => x.status === 200).length, 1, acts.map(x => `${x.status}:${x.body?.code}`).join(','));
    assert.ok(acts.filter(x => x.status !== 200).every(x => x.body.code === 'already_active'));
    assert.strictEqual(raw.prepare("SELECT qty FROM rune_stock WHERE scope = 'real' AND user_id = ? AND item = 'pierre'").get(uid).qty, 20);
    // L'état de l'effet revient après chaque sauvegarde (compteur du client)
    r = await p('POST', '/api/me/save', { data: { coins: 50, coinsCents: 5000, coinSub: 0, walletV: 2 } });
    assert.deepStrictEqual([r.status, r.body.runes.active.item, r.body.runes.active.remaining], [200, 'pierre', 10]);
    // Barème admin
    r = await admin('PUT', '/api/admin/runes', { prices: { pierre: { priceCents: 50 } } });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'below_resale']);
    r = await admin('PUT', '/api/admin/runes', { pct: 200 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.prices.find(x => x.item === 'pierre').priceCents, 10000);
    assert.ok(r.body.telemetry.total.buys >= 6 && r.body.active.length === 1);
    r = await p('POST', '/api/runes/buy', { item: 'pierre', qty: 1, unitCents: 5000, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code, r.body.unitCents], [409, 'price_changed', 10000]);
  } finally {
    if (raw) raw.close();
    server.kill('SIGTERM');
    await new Promise(r => server.once('exit', r));
  }
});

test('interface : textes FR/EN/NL/ES complets, rayon Runes, compteur, carte admin', () => {
  const ui = require('../public/js/runes.js');
  const fr = Object.keys(ui._txt.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(ui._txt[l]).sort(), fr.slice().sort(), l);
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.includes('js/runes.js') && html.includes('id="rune-hud"'));
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.ok(main.includes('shop-runes-anchor') && main.includes('/api/runes/activate') && main.includes('DigRunes.onSaveState'));
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.ok(adm.includes('id="rn-card"'));
});
