'use strict';
/**
 * accessiblePrices134.js — barème économique accessible (#134, GO du propriétaire du 26/12/2026 : « 1A matériaux,
 * 2A runes, 3B bombes, 4 oui », commentaire 8091335271).
 *
 * Appliqué UNE fois (admin_config_decisions), en UNE transaction : revente puis achat des 19 matériaux, 17 runes,
 * 4 bombes. Prix lus ensuite dans le vrai code : si un plancher anti-boucle ou un réglage empêchait un seul prix d'être
 * exact, tout est annulé. Le panel garde la main ensuite. Jamais touchés : plafond de revente (50 000/jour), stocks,
 * stock commun, achats passés, activations, compatibilités, classement, œufs.
 *
 * Runes de terre et d'argile : 4 000 / 8 000 au lieu de 45 000 / 63 000, possible SEULEMENT parce que la bombe doit
 * désormais détruire aussi le matériau d'origine (bombs.js, `canDestroy`). Revenir à un code plus ancien sans remonter ces
 * deux prix rouvrirait le contournement rune de terre + pétard (retour arrière : docs/OPERATIONS.md).
 */
const db = require('./db');

/** Pièces. materials : [achat, revente]. */
const TABLE = Object.freeze({
  materials: {
    terre_meuble: [200, 100], argile: [250, 125], pierre: [600, 300], gres: [750, 375], granite: [1200, 600], charbon: [1500, 750],
    obsidienne: [2000, 1000], minerai_fer: [2500, 1250], quartz: [3000, 1500], minerai_or: [7500, 3000], minerai_argent: [10000, 4000],
    minerai_platine: [15000, 6000], rubis: [25000, 10000], emeraude: [35000, 14000], saphir: [40000, 16000], amethyste: [50000, 20000],
    diamant: [60000, 24000], fer_meteorique: [75000, 30000], cristal_ancien: [100000, 40000],
  },
  runes: {
    terre_meuble: 4000, argile: 8000, pierre: 12000, gres: 18000, granite: 30000, charbon: 40000, obsidienne: 55000, minerai_fer: 70000,
    quartz: 90000, minerai_or: 250000, minerai_argent: 400000, minerai_platine: 600000, rubis: 1200000, emeraude: 1600000,
    saphir: 2000000, amethyste: 2500000, diamant: 3000000,
  },
  bombs: { petard_terre: 3500, bombe_roche: 18000, charge_minerai: 120000, charge_gemmes: 500000 },
});
const DECISION = { id: 'issue134-accessible-prices-2026-12-26', table: TABLE,
  note: 'GO du propriétaire du 26/12/2026 (#134) : matériaux A, runes A (terre 4 000, argile 8 000), bombes B, bombe liée au matériau d\'origine' };

/** Prix effectifs (pièces), même forme que TABLE. */
function current() {
  const sell = require('./materialSale').priceTable(), buy = require('./materialShop').buyTable();
  return {
    materials: Object.fromEntries(Object.keys(sell).map(id => [id, [buy[id].buyCents / 100, sell[id].unitCents / 100]])),
    runes: Object.fromEntries(Object.entries(require('./runes').priceTable()).map(([id, r]) => [id, r.priceCents / 100])),
    bombs: Object.fromEntries(require('./bombs').catalog().map(b => [b.item, b.priceCents / 100])),
  };
}

function applyDecision(d = DECISION) {
  const c = db.getDb();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const by = { actor: `décision ${d.id}` };
      const before = current();
      const cents = (o, f) => Object.fromEntries(Object.entries(o).map(([id, v]) => [id, f(v)]));
      // Revente d'abord : elle fixe les planchers de l'achat, des runes et des bombes
      require('./materialSale').updateSettings({ prices: cents(d.table.materials, v => ({ priceCents: v[1] * 100 })) }, by);
      require('./materialShop').updateSettings({ buyPrices: cents(d.table.materials, v => ({ buyCents: v[0] * 100 })) }, by);
      require('./runes').updateSettings({ prices: cents(d.table.runes, v => ({ priceCents: v * 100 })) }, by);
      require('./bombs').updateSettings({ items: cents(d.table.bombs, v => ({ priceCents: v * 100 })) }, by);
      const after = current();
      for (const group of Object.keys(d.table)) for (const [id, v] of Object.entries(d.table[group])) {
        if (String(after[group][id]) !== String(v)) throw new Error(`${group}/${id} : ${after[group][id]} au lieu de ${v} (plancher anti-boucle)`);
      }
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, 'accessible_prices_134', JSON.stringify(before), JSON.stringify(d.table), 'applied');
      return { id: d.id, before, after };
    });
    if (done) console.log(`[barème] Décision ${d.id} appliquée : 19 matériaux, 17 runes, 4 bombes`);
    return done;
  } catch (err) {
    console.warn(`[barème] Décision ${d.id} non appliquée, aucun prix changé (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { TABLE, DECISION, current, applyDecision };
