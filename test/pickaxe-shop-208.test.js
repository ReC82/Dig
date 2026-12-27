/**
 * Rayon Pioche compact (#208) : recharge en pièces avant les améliorations en gemmes, confirmation avec devis plafonné,
 * aucun achat automatique, textes dans toutes les langues. Règles et tarifs : test/pickaxe-charges.test.js (inchangés).
 */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const main = read('public/js/main.js'), css = read('public/css/style.css');
const fn = name => { const i = main.search(new RegExp(`^(async )?function ${name}\\(`, 'm')); assert.ok(i >= 0, name); return main.slice(i, main.indexOf('\n}\n', i) + 3); };

/** Achat réel (_buyPickaxeRefill) sur une réserve simulée ; `confirm(n)` répond à la n-ième fenêtre. */
function setup({ charges = 1000, coins = 1e6, depth = 1, confirm }) {
  const seen = [], toasts = [];
  const GameState = { depth, coinsCents: coins * 100, gems: 0,
    pickaxe: { charges, at: 0, depleted: false, capLevel: 0, speedLevel: 0, refilled: 0, refillCoins: 0 },
    canAfford(c) { return this.coinsCents >= c * 100; }, spendCoins(c) { if (!this.canAfford(c)) return false; this.coinsCents -= c * 100; return true; } };
  const ctx = { GameState, console, clock: 1_000_000, saves: 0, seen, toasts };
  ctx.Date = { now: () => ctx.clock };
  GameState.pickaxe.at = ctx.clock;
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/pickaxeCharges.js')}
    const t = (k, v) => k + (v ? JSON.stringify(v) : ''); const _fmtN = n => String(Math.floor(n));
    const UiIcons = { url: () => null }, NumFmt = { coinsExact: c => String(c / 100) };
    const Save = { save() { saves++; } }, renderStats = () => {}, renderCharges = () => {}, renderShop = () => {}, isViewActive = () => true;
    const showAchievement = (i, m) => toasts.push(m);
    let _pickRefillBusy = false; async function _shopConfirm(o) { seen.push(o); return answer(seen.length, ctxRef); }
    ${fn('_buyPickaxeRefill')}
    this.P = PickaxeCharges; this.buy = _buyPickaxeRefill;`, Object.assign(ctx, { answer: confirm, ctxRef: ctx }));
  ctx.P.applyConfig({ enabled: true, capacity: 5000, regenSeconds: 10, resumeThreshold: 0, capacityMult: [1], capacityPrices: [], speedMult: [1], speedPrices: [], refillPacks: [10, 25, 50], refillCoinsPerCharge: 3 }, ctx.clock);
  return ctx;
}

test('annulation : rien n\'est débité ni rechargé', async () => {
  const c = setup({ charges: 4900, confirm: async () => false });
  await c.buy(10);
  assert.deepStrictEqual([c.seen.length, c.GameState.coinsCents, c.GameState.pickaxe.charges, c.saves], [1, 1e8, 4900, 0]);
});

test('double toucher : une seule fenêtre, un seul achat au devis affiché', async () => {
  const c = setup({ charges: 4900, confirm: async () => true });
  await Promise.all([c.buy(10), c.buy(10)]);
  assert.deepStrictEqual([c.seen.length, c.GameState.coinsCents, c.GameState.pickaxe.charges, c.GameState.pickaxe.refilled, c.saves], [1, 1e8 - 30000, 5000, 100, 1]);
});

test('recharge naturelle pendant la confirmation : quantité et débit réduits, sans seconde fenêtre', async () => {
  const c = setup({ charges: 4900, confirm: async (n, x) => { x.clock += 200_000; return true; } });   // +20 charges
  await c.buy(10);
  assert.deepStrictEqual([c.seen.length, c.GameState.pickaxe.refilled, c.GameState.coinsCents], [1, 80, 1e8 - 24000]);
});

test('réserve devenue pleine pendant la confirmation : aucun débit', async () => {
  const c = setup({ charges: 4990, confirm: async (n, x) => { x.clock += 3600_000; return true; } });
  await c.buy(10);
  assert.deepStrictEqual([c.GameState.coinsCents, c.GameState.pickaxe.refilled], [1e8, 0]);
});

test('prix monté (profondeur) : nouvelle confirmation au nouveau prix, refus possible', async () => {
  const up = ok => async (n, x) => { if (n === 1) { x.GameState.depth = 101; return true; } return ok; };
  const no = setup({ charges: 0, confirm: up(false) });
  await no.buy(10);
  assert.deepStrictEqual([no.seen.length, no.GameState.coinsCents], [2, 1e8]);
  assert.match(no.seen[1].note, /refill_price_changed/);
  const yes = setup({ charges: 0, confirm: up(true) });
  await yes.buy(10);
  assert.deepStrictEqual([yes.seen.length, yes.GameState.coinsCents], [2, 1e8 - 9000 * 100]);   // 500 × 3 × 6
});

test('pièces insuffisantes : aucune fenêtre', async () => {
  const c = setup({ charges: 0, coins: 10, confirm: async () => true });
  await c.buy(10);
  assert.deepStrictEqual([c.seen.length, c.GameState.coinsCents], [0, 1000]);
});

test('rayon : réserve, recharge, puis améliorations ; achat seulement par le bouton', () => {
  const html = fn('_pickaxeShopHtml');
  const at = s => { const i = html.indexOf(s); assert.ok(i >= 0, s); return i; };
  assert.ok(at('pick-reserve') < at('id="pick-now"') && at('id="pick-now"') < html.lastIndexOf("tree('cap')"));
  assert.match(html, /id="pick-help"\$\{_pickHelpOpen \? '' : ' hidden'\}/);
  assert.strictEqual((main.match(/_buyPickaxeRefill\(/g) || []).length, 2, 'définition + clic');
  assert.doesNotMatch(fn('_showPickaxeRefill') + fn('_openShopTab') + fn('_tickPickaxeShop'), /_buyPickaxe|buyRefill|buyTree/);
  assert.match(fn('_openShopTab'), /if \(id === 'pickaxe'\) _showPickaxeRefill\(\);/);
  assert.match(css, /\.shop-btn\.pick-row-btn \{[^}]*min-height: 44px;/);
});

test('textes du rayon : chaque clé existe en fr, en, nl, es', () => {
  const src = [main.slice(main.indexOf('// Rayon ⛏ Pioche (#71, compact'), main.indexOf('// ── Logique de jeu ──'))].join('');
  const keys = [...new Set([...src.matchAll(/t\('pickaxe\.(\w+)'/g)].map(m => m[1]))];
  assert.ok(keys.length > 20);
  const { builtinDictionaries, flatten } = require('../tools/i18n/lib');
  const d = builtinDictionaries();
  for (const l of ['fr', 'en', 'nl', 'es']) { const f = flatten(d[l]); for (const k of keys) assert.ok(f[`pickaxe.${k}`], `${l} : ${k}`); }
});
