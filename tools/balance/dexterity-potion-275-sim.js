#!/usr/bin/env node
'use strict';
/**
 * dexterity-potion-275-sim.js — Potion de Dextérité (#275) : frappes préservées en 30 s, valeur en recharge naturelle et en pièces, blocs, sorties par potion.
 *   node tools/balance/dexterity-potion-275-sim.js [--runs 1500] [--curve 1]
 * Aucune base lue. Réserve de production (décisions #71 : 5 000 frappes, +1 toutes les 10 s), arbres et prix de pickaxeCharges, vrais blocs (sim #242),
 * vrais tirages d'expédition (creatureForage). Une frappe pendant l'animation entre deux blocs n'est pas comptée. Tirage reproductible.
 */
const { blocksIn } = require('./force-potion-242-sim'), { yields } = require('./rage-potions-228-sim'), P = require('../../server/pickaxeCharges'), craft = require('../../server/ragePotionCraft');
const S = { ...P.DEFAULTS, capacity: 5000, regenSeconds: 10 }, SECS = craft.DEFAULTS.dexterity.secs, R = craft.DEFAULTS.recipes.dexterity.materials, f = (n, d = 1) => n.toFixed(d);
if (require.main === module) {
  const top = [S.capacityMult.length - 1, S.speedMult.length - 1];
  console.log('| Joueur | Coups/s | Frappes préservées | Part de la réserve | Recharge naturelle gagnée | Recharge en pièces | Blocs correspondants |\n|---|---|---|---|---|---|---|');
  for (const [name, d, dmg, auto, lv] of [['Débutant, 10 m, pioche 1, réserve de base', 10, 1, 0, [0, 0]], ['150 m, pioche 11, réserve de base', 150, 11, 3, [0, 0]], ['500 m, pioche 15, réserve de base', 500, 15, 6, [0, 0]], ['500 m, vétéran, arbres au maximum', 500, 23.5, 8, top]]) {
    for (const cps of [3, 5, 8]) {
      const cap = P.capacityAt(S, lv[0]), regen = P.regenSecondsAt(S, lv[1]), blocks = blocksIn(d, dmg, cps, auto), hits = Math.max(0, SECS - blocks * 0.25) * cps;
      console.log(`| ${name} | ${cps} | ${f(hits, 0)} | ${f(hits / cap * 100)} % | ${f(hits * regen / 60, 0)} min | ${P.refillCost(S, Math.round(hits), d).toLocaleString('fr')} | ${f(blocks)} |`);
    }
  }
  // Sorties : un seul omnivore pour tout, ou un herbivore puis un carnivore
  let r = 275; const rand = n => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return Math.floor(r / 2 ** 32 * n); }, forage = require('../../server/creatureForage');
  const cfg = { ...forage.publicCfg(forage.normalize({})), finds: 2, findsMin: 1, seedChancePct: 6.25 }, N = 5000;
  const trips = pick => { let n = 0; for (let k = 0; k < N; k++) { const bag = {}; while (Object.entries(R).some(([m, q]) => (bag[m] ?? 0) < q)) { for (const [m, q] of Object.entries(forage.roll(cfg, 'lisiere', pick(bag), rand))) bag[m] = (bag[m] ?? 0) + q; n++; } } return n / N; };
  console.log(`\nRecette ${JSON.stringify(R)} : ${f(trips(() => 'omnivore'))} sorties d'omnivore, ou ${f(trips(b => ((b.herbes ?? 0) < R.herbes ? 'herbivore' : 'carnivore')))} sorties herbivore + carnivore.`);
  console.log('Omnivore, par sortie :', JSON.stringify(yields('lisiere', 'omnivore', 20_000), (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
}
