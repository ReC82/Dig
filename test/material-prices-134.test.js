/**
 * Barème « ancré » et plafond quotidien de revente (#134, GO du propriétaire du 19/12/2026).
 *
 * Décision appliquée une fois : plafond 50 000 pièces/jour activé AVANT la hausse, 19 prix de vente/achat de l'annexe
 * du 18/12, aucun prix de rune ni de bombe modifié (planchers anti-boucle, prix ×10 du 18/12), prix et plafond du
 * panel gardés, refus en bloc si un plancher bougeait. Plafond : jour civil de Bruxelles, remise à zéro explicite,
 * cumul de toutes les ventes du compte (plusieurs appareils), vente refusée en entier sans aucun effet.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-prices-134-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const sale         = require('../server/materialSale');
const shop         = require('../server/materialShop');
const runes        = require('../server/runes');
const bombs        = require('../server/bombs');

let seq = 0;
const rid = () => crypto.randomBytes(8).toString('hex');
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`price_user_${++seq}`, 'x').lastInsertRowid;
const pub = key => previews.updateSettings(key, { mode: 'public', go: 'GO', note: 'test #134' });
const coinsOf = uid => JSON.parse(db.getUserSave(uid).data).coinsCents;
const runeBomb = () => JSON.stringify([Object.entries(runes.priceTable()).map(([k, r]) => [k, r.priceCents]), bombs.catalog().map(b => [b.item, b.priceCents])]);
function realPlayer(stock) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: 100, coinsCents: 10000, coinSub: 0, walletV: 2 }));
  for (const [it, q] of Object.entries(stock)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
const reset = () => {
  db.getDb().prepare('DELETE FROM material_sale_prices').run();
  db.getDb().prepare('UPDATE material_sale_settings SET daily_cap_cents = NULL WHERE id = 1').run();
};

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); sale.init(); shop.init(); runes.init(); bombs.init();
  // Comme en production : runes et bombes à leurs prix du 18/12 (×10) avant la décision des matériaux
  runes.applyOwnerDecisions(); bombs.applyOwnerDecisions();
});

test('table : 19 matériaux du catalogue, valeurs de l\'annexe du 18/12, achat = 2,5 × revente, sous les plafonds de saisie', () => {
  const T = sale.ANCHORED_2026_12_19;
  assert.deepStrictEqual(Object.keys(T).sort(), [...monuments.materials().keys()].sort(), 'tous les matériaux vendables, rien d\'autre');
  assert.deepStrictEqual([T.pierre, T.gres, T.diamant, T.emeraude, T.saphir, T.amethyste], [[400, 1000], [520, 1300], [24000, 60000], [24000, 60000], [24000, 60000], [24000, 60000]]);
  for (const [it, [s, b]] of Object.entries(T)) {
    assert.strictEqual(b, s * 2.5, it);
    assert.ok(s * 100 <= 10_000_000, `${it} : revente sous le plafond de saisie (100 000)`);
  }
  // L'annexe est bien la source : chaque valeur y figure dans la colonne « D ancré »
  const doc = fs.readFileSync(path.join(__dirname, '..', 'docs/claude-reports/2026-12-18_ticket-134-simulations-baremes.md'), 'utf8');
  for (const [it, [s, b]] of Object.entries(T)) {
    const line = doc.split('\n').find(l => l.startsWith(`| ${it} |`));
    assert.ok(line && line.replace(/\s/g, '').endsWith(`|${s}/${b}|`), `${it} : ${line}`);
  }
});

test('décision : plafond 50 000 puis 19 prix, runes et bombes inchangées, UNE seule fois', () => {
  reset();
  const before = runeBomb();
  const D = [{ ...sale.PRICE_DECISIONS[0], id: `t134-${rid()}` }];
  const r = sale.applyPriceDecisions(D);
  assert.strictEqual(r[0].done.cap, 5_000_000);
  assert.strictEqual(Object.keys(r[0].done.prices).length, 19);
  assert.strictEqual(sale.settings().dailyCapCents, 5_000_000);
  const st = sale.priceTable(), bt = shop.buyTable();
  for (const [it, [s, b]] of Object.entries(sale.ANCHORED_2026_12_19)) {
    assert.strictEqual(st[it].unitCents, s * 100, it); assert.strictEqual(bt[it].buyCents, b * 100, it);
    assert.ok(st[it].enabled && bt[it].enabled, it);
  }
  assert.strictEqual(runeBomb(), before, 'aucun prix de rune ni de bombe ne bouge (prix ×10 actuels)');
  // Marges des planchers : rune ≥ 10 × revente + 1, bombe ≥ revente max + 1 — largement respectées
  for (const [id, p] of Object.entries(runes.priceTable())) assert.ok(p.priceCents > p.floorCents, `rune ${id}`);
  for (const b of bombs.catalog()) assert.ok(b.priceCents > b.floorCents, `bombe ${b.item}`);
  assert.deepStrictEqual(sale.applyPriceDecisions(D), [], 'jamais rejouée');
  const row = db.getDb().prepare('SELECT * FROM admin_config_decisions WHERE id = ?').get(D[0].id);
  assert.strictEqual(row.outcome, 'applied');
  assert.ok(db.getDb().prepare("SELECT 1 FROM material_sale_audit WHERE action = 'owner_decision' AND details LIKE ?").get(`%${D[0].id}%`));
  // Le panel garde la main ensuite : retour au barème par défaut possible, la décision n'est pas rejouée
  sale.updateSettings({ prices: { pierre: { priceCents: null } } });
  assert.strictEqual(sale.applyPriceDecisions(D).length, 0);
  assert.strictEqual(sale.priceTable().pierre.source, 'default');
});

test('décision : un prix ou un plafond déjà choisi dans le panel l\'emporte', () => {
  reset();
  sale.updateSettings({ dailyCapCents: 123_400, prices: { granite: { priceCents: 777 } } });
  const r = sale.applyPriceDecisions([{ ...sale.PRICE_DECISIONS[0], id: `t134-${rid()}` }]);
  assert.strictEqual(r[0].done.cap, 'inchangé (123400)');
  assert.ok(r[0].done.kept.includes('granite (prix du panel)'));
  assert.strictEqual(sale.priceTable().granite.unitCents, 777);
  assert.strictEqual(sale.priceTable().pierre.unitCents, 40_000);
  assert.strictEqual(sale.settings().dailyCapCents, 123_400);
});

test('garde-fou : un barème qui ferait monter une rune ou une bombe est refusé en bloc, rien n\'est appliqué', () => {
  reset();
  // Avec les prix ×10 actuels, AUCUN prix de revente saisissable (≤ 100 000) n'atteint un plancher : pour éprouver le
  // garde-fou, on baisse d'abord la charge à gemmes dans le panel (30 000), puis on propose un diamant à 99 000.
  const gem = bombs.catalog().find(b => b.compat.includes('diamant') && b.priceCents >= 3_000_000);
  assert.ok(gem, 'une bombe à gemmes');
  bombs.updateSettings({ items: { [gem.item]: { priceCents: 3_000_000 } } });
  const before = runeBomb();
  const bad = { ...sale.ANCHORED_2026_12_19, diamant: [99_000, 200_000] };
  const id = `t134-${rid()}`;
  const r = sale.applyPriceDecisions([{ id, capCents: 5_000_000, table: bad, note: 'test' }]);
  assert.match(r[0].error, /Barème refusé/);
  assert.strictEqual(sale.settings().dailyCapCents, null, 'plafond annulé avec le reste');
  assert.strictEqual(sale.priceTable().pierre.source, 'default');
  assert.strictEqual(runeBomb(), before);
  assert.strictEqual(db.getDb().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(id), undefined, 'retentée plus tard');
  bombs.updateSettings({ items: { [gem.item]: { priceCents: null } } });
});

test('jour du plafond : minuit heure de Belgique, hiver comme été', () => {
  const w = sale.capDay(Date.parse('2026-12-20T10:00:00Z'));
  assert.deepStrictEqual([new Date(w.startMs).toISOString(), new Date(w.resetMs).toISOString()], ['2026-12-19T23:00:00.000Z', '2026-12-20T23:00:00.000Z']);
  const late = sale.capDay(Date.parse('2026-12-20T23:30:00Z'));   // 00:30 le 21 à Bruxelles
  assert.strictEqual(new Date(late.startMs).toISOString(), '2026-12-20T23:00:00.000Z');
  const s = sale.capDay(Date.parse('2026-07-01T23:30:00Z'));      // 01:30 le 2 juillet (UTC+2)
  assert.deepStrictEqual([new Date(s.startMs).toISOString(), new Date(s.resetMs).toISOString()], ['2026-07-01T22:00:00.000Z', '2026-07-02T22:00:00.000Z']);
  const dst = sale.capDay(Date.parse('2027-03-28T12:00:00Z'));    // jour du passage à l'heure d'été (23 h)
  assert.deepStrictEqual([new Date(dst.startMs).toISOString(), new Date(dst.resetMs).toISOString()], ['2027-03-27T23:00:00.000Z', '2027-03-28T22:00:00.000Z']);
});

test('plafond : cumul de toutes les ventes du compte (plusieurs appareils), refus entier sans effet, reste et remise à zéro affichés', () => {
  reset();
  sale.applyPriceDecisions([{ ...sale.PRICE_DECISIONS[0], id: `t134-${rid()}` }]);
  pub('inventory'); pub('material_sale'); pub('material_shop');
  const u = realPlayer({ pierre: 200 });
  const other = realPlayer({ pierre: 200 });
  const v0 = sale.playerView(u);
  assert.strictEqual(v0.dailyCapCents, 5_000_000);
  assert.strictEqual(v0.capLeftCents, 5_000_000);
  assert.strictEqual(v0.capUsedCents, 0);
  assert.strictEqual(v0.capResetAt, new Date(sale.capDay().resetMs).toISOString());
  assert.strictEqual(v0.prices.pierre, 40_000);
  // « Appareil A » puis « appareil B » (autre contrôleur valide) : le reste est commun au compte
  sale.sell(u, { item: 'pierre', qty: 100, unitCents: 40_000, requestId: rid() }, { mayWrite: () => true });   // 40 000
  sale.sell(u, { item: 'pierre', qty: 20, unitCents: 40_000, requestId: rid() }, { mayWrite: () => true });    // 48 000
  assert.strictEqual(sale.playerView(u).capLeftCents, 200_000);
  const snap = () => ({ coins: coinsOf(u), stock: monuments.stockOf('real', u).pierre, pool: shop.poolOf('real').pierre,
    sales: db.getDb().prepare('SELECT COUNT(*) n FROM material_sales WHERE user_id = ?').get(u).n });
  const s0 = snap();
  assert.throws(() => sale.sell(u, { item: 'pierre', qty: 6, unitCents: 40_000, requestId: rid() }),
    e => e.code === 'daily_cap' && e.extra.capLeftCents === 200_000 && e.extra.capResetAt === v0.capResetAt);
  assert.deepStrictEqual(snap(), s0, 'refus entier : ni pièce, ni stock, ni stock commun, ni journal');
  sale.sell(u, { item: 'pierre', qty: 5, unitCents: 40_000, requestId: rid() });
  assert.strictEqual(sale.playerView(u).capLeftCents, 0);
  assert.strictEqual(coinsOf(u), 10_000 + 5_000_000, 'exactement 50 000 pièces créditées');
  assert.strictEqual(sale.playerView(other).capLeftCents, 5_000_000, 'plafond par joueur');
  // Lendemain (après minuit, heure de Belgique) : de nouveau 50 000
  const tomorrow = sale.capDay().resetMs + 60_000;
  assert.strictEqual(sale.playerView(u, { nowMs: tomorrow }).capLeftCents, 5_000_000);
  assert.strictEqual(sale.sell(u, { item: 'pierre', qty: 1, unitCents: 40_000, requestId: rid() }, { nowMs: tomorrow }).totalCents, 40_000);
  // Historique et stocks préservés : chaque vente a alimenté le stock commun (125 + 1)
  assert.strictEqual(shop.poolOf('real').pierre, 126);
});

test('interface : plafond du jour, remise à zéro et quantité limitée, en FR/EN/NL/ES', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'public/js/monuments.js'), 'utf8');
  for (const k of ['sell_cap', 'sell_cap_max', 'sell_cap_zero']) assert.strictEqual((js.match(new RegExp(`\\b${k}: '`, 'g')) || []).length, 4, k);
  assert.match(js, /capResetAt/);
  assert.match(js, /Math\.min\(have, capQty\)/);
  assert.ok(!/quelques pièces|a few coins|paar munten|unas monedas/.test(js), 'plus de « quelques pièces »');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'server/content/changelog/2026-12-20-revente-nouveaux-prix.json')));
});
