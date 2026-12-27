'use strict';
/**
 * Rage naturelle : 500 → 400 frappes (#207). Calcul exact (espérances), aucune écriture, aucune base réelle :
 *   DB_FILE=/tmp/…/sim.sqlite node tools/balance/rage-207-sim.js
 * Cycle = S frappes à pleine charge (S / cadence) puis Rage de 30 s. Coups moyens par bloc : catalogue publié, probabilités et PV de la
 * profondeur, dégâts d'un profil typique. Blocs par Rage : 6 (moyenne constatée en production, 47 blocs pour 8 Rages) et 9 (maximum pratique).
 * Hypothèse haute : minage continu, réserve de pioche jamais vide. « Réserve seule » : 5 000 charges, sans recharge.
 */
if (!process.env.DB_FILE) throw new Error('DB_FILE de test obligatoire.');
require('../../server/db').initDb();
const catalog = require('../../server/blockCatalog');
if (catalog.init) catalog.init();
const types = catalog.getPublished().types.filter(t => !t.festive);
const PROFILES = [[60, 9], [150, 11], [270, 13], [500, 18], [880, 23]];   // [profondeur, dégâts]
const hitsPerBlock = (depth, dmg) => {
  const by = new Map(types.map(t => [t.id, t]));
  let h = 0, p = 0;
  for (const o of catalog.odds(types, depth)) { h += o.p * Math.ceil(Math.ceil(by.get(o.id).hpBase * (1 + (depth - 1) * 0.12)) / dmg); p += o.p; }
  return h / p;
};
const hour = (S, cps, H, R) => { const n = 3600 / (S / cps + 30); return { n, blocks: n * (S / H + R), rage: n * R }; };
const f = (x, d = 0) => x.toFixed(d).replace('.', ',');
console.log('| Profondeur (dégâts) | Coups/bloc | Coups/s | Rages/h 500 → 400 | Blocs/h, 6 par Rage | Écart | Blocs/h, 9 par Rage | Écart |\n|---|---|---|---|---|---|---|---|');
for (const [d, dmg] of PROFILES) {
  const H = hitsPerBlock(d, dmg);
  for (const cps of [3, 5, 7]) {
    const [a, b, a9, b9] = [hour(500, cps, H, 6), hour(400, cps, H, 6), hour(500, cps, H, 9), hour(400, cps, H, 9)];
    const pc = (x, y) => `${y >= x ? '+' : '−'}${f(Math.abs(y / x - 1) * 100, 1)} %`;
    console.log(`| ${d} m (${dmg}) | ${f(H, 1)} | ${cps} | ${f(a.n, 1)} → ${f(b.n, 1)} | ${f(a.blocks)} → ${f(b.blocks)} | ${pc(a.blocks, b.blocks)} | ${f(a9.blocks)} → ${f(b9.blocks)} | ${pc(a9.blocks, b9.blocks)} |`);
  }
}
console.log('\n| Réserve seule (5 000 charges) | Rages | Blocs par Rage (6) | Blocs totaux à 60 m | à 270 m | à 880 m |\n|---|---|---|---|---|---|');
for (const S of [500, 400]) console.log(`| ${S} frappes | ${f(5000 / S, 1)} | ${f(5000 / S * 6)} | ${[[60, 9], [270, 13], [880, 23]].map(([d, g]) => f(5000 / hitsPerBlock(d, g) + 5000 / S * 6)).join(' | ')} |`);
