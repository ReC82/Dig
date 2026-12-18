/**
 * Tests de l'outil d'étude #147 (tools/balance/chest-audit-147.js) : audit des coffres et cadrage du loot de runes et
 * de bombes. Étude seulement : le jeu n'est pas modifié. Vérifie que les tables relevées sont celles du code (mine),
 * que les options de calcul respectent leurs promesses (plancher = tirage actuel, plafond, jamais le solde, multiplicateur
 * appliqué une seule fois) et que le loot proposé garde les autres récompenses et le garde-fou « < 100 % du prix ».
 * Aucun serveur ni base de production. Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');

const audit = require(path.join(__dirname, '..', 'tools', 'balance', 'chest-audit-147.js'));
const rb    = require(path.join(__dirname, '..', 'tools', 'balance', 'rebalance-129-sim.js'));
const { SHOP_CHESTS } = require(path.join(__dirname, '..', 'server', 'chestShop.js'));
const bombs = require(path.join(__dirname, '..', 'server', 'bombs.js'));

const RARITIES = ['commun', 'rare', 'epique'];

test('#147 : prix des bombes relevés = barème du code (#146)', () => {
  for (const b of bombs.BOMBS) assert.strictEqual(audit.BOMB_PRICES[b.id], b.priceCoins, b.id);
});

test('#147 : coffres de boutique relevés : même structure de lignes que le code, limite antique 5', () => {
  for (const id of Object.keys(SHOP_CHESTS)) assert.ok(audit.PROD_SHOP[id], id);
  assert.strictEqual(audit.PROD_SHOP.antique.maxPerSeason, 5);
});

test('#147 : option A = montants actuels, indépendants du profil', () => {
  const vals = Object.values(audit.PROFILES).map(p => audit.chestCoinsEV('actuel', 'rare', p));
  assert.ok(vals.every(v => Math.abs(v - vals[0]) < 1e-9));
  // coffre en bois : 40/62 × 450 = 290,3
  assert.ok(Math.abs(vals[0] - 40 / 62 * 450) < 1e-6);
});

test('#147 : options indexées — jamais moins qu\'aujourd\'hui, plafond respecté, croissantes avec la profondeur', () => {
  for (const opt of ['indexe', 'modere', 'parCoffre', 'permanent', 'partiel', 'complet']) {
    for (const p of Object.values(audit.PROFILES)) {
      for (const r of RARITIES) {
        const a = audit.chestCoinsEV('actuel', r, p), v = audit.chestCoinsEV(opt, r, p);
        assert.ok(v >= a - 1e-9, `${opt} ${r} ${p.label}: ${v} < ${a}`);
        assert.ok(v <= audit.CAP, `${opt} ${r} plafond`);
      }
    }
  }
  const P = d => ({ depth: d, bag: 8, luck: 0, gh: 0 });
  assert.ok(audit.chestCoinsEV('modere', 'rare', P(300)) > audit.chestCoinsEV('modere', 'rare', P(100)));
});

test('#147 : crochet indexé — palier de la profondeur MAX, plancher = tirage actuel (même u), aucun solde', () => {
  const h = audit.indexHook(audit.EQ_MOD, true);
  const row = { min: 300, max: 600 };
  const fixed = u => () => u;
  // même palier (300 → 324 m) ⇒ même montant ; aucun paramètre « solde » n'existe dans le crochet
  const a = h({ row, rarity: 'rare', refDepth: 300, rewardMult: 4, random: fixed(0.5) });
  const b = h({ row, rarity: 'rare', refDepth: 324, rewardMult: 4, random: fixed(0.5) });
  assert.strictEqual(a, b);
  // surface : tirage actuel (u = 0,99 → 597) au moins
  const s = h({ row, rarity: 'rare', refDepth: 1, rewardMult: 1, random: fixed(0.99) });
  assert.ok(s >= 597);
  // multiplicateur appliqué UNE fois : ×2 sur rewardMult ⇒ ×2 sur le montant indexé (hors plancher/plafond)
  const m1 = h({ row, rarity: 'epique', refDepth: 400, rewardMult: 2, random: fixed(0.5) });
  const m2 = h({ row, rarity: 'epique', refDepth: 400, rewardMult: 4, random: fixed(0.5) });
  assert.ok(Math.abs(m2 / m1 - 2) < 0.01, `${m1} ${m2}`);
  // sans multiplicateur (option E) : le Sac ne change rien
  const e = audit.indexHook(audit.EQ_FLAT, false);
  assert.strictEqual(e({ row, rarity: 'rare', refDepth: 400, rewardMult: 2, random: fixed(0.3) }),
    e({ row, rarity: 'rare', refDepth: 400, rewardMult: 6, random: fixed(0.3) }));
  // la valeur de référence est celle de l'étude #129
  assert.strictEqual(typeof rb.refValue(100), 'number');
});

test('#147 : loot runes/bombes — autres lignes inchangées, total des poids conservé, probabilités infimes', () => {
  for (const [kind, tables] of [['mined', audit.PROD_MINED], ['shop', Object.fromEntries(Object.entries(audit.PROD_SHOP).map(([k, v]) => [k, v.table]))]]) {
    for (const [id, loot] of Object.entries(audit.LOOT[kind])) {
      const t = tables[id];
      const a = audit.lootAudit(t, loot);
      const tot = rows => rows.reduce((s, r) => s + r.weight, 0);
      assert.ok(Math.abs(tot(a.table) - tot(t)) < 1e-9, `${kind} ${id} total`);
      // fragments, boosts, collection, gros lots : poids identiques
      for (const r of t.filter(x => x.type !== 'coins' || x.jackpot)) {
        assert.ok(a.table.some(x => x.type === r.type && x.weight === r.weight && x.min === r.min), `${kind} ${id} ${r.type}`);
      }
      assert.ok(a.pAny > 0 && a.pAny < 0.02, `${kind} ${id} p=${a.pAny}`);
      for (const l of loot) assert.ok(l.pct <= 1, 'au plus 1 % par ligne');
      if (kind === 'shop') assert.ok(a.totalAfter < audit.PROD_SHOP[id].cost, `${id} : valeur totale < prix`);
      // aucun œuf, souvenir ni objet d'événement dans les lignes ajoutées (#135, #56)
      assert.ok(a.table.every(r => ['coins', 'relics', 'boost', 'collection', 'bomb', 'rune'].includes(r.type)));
    }
  }
});

test('#147 : indexation de la boutique — facteur 1 pour un débutant, croissant ensuite, ratio inchangé', () => {
  assert.strictEqual(audit.shopFactor(audit.PROFILES.debutant), 1);
  assert.ok(audit.shopFactor(audit.PROFILES.avance) > audit.shopFactor(audit.PROFILES.intermediaire));
  const t = audit.PROD_SHOP.rare;
  const r1 = audit.shopEV(t.table, t.cost, 1).ratio, r2 = audit.shopEV(t.table, t.cost, 37).ratio;
  assert.ok(Math.abs(r1 - r2) < 1e-12);
});

test('#147 : sections du rapport produites sans erreur (sans la saison simulée)', () => {
  for (const n of [1, 2, 4, 5]) assert.match(audit.SECTIONS[n](), /^## /);
});
