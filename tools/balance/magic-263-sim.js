#!/usr/bin/env node
'use strict';
/**
 * magic-263-sim.js — magie du mineur (#263) : ce que retire un sort et ce que coûte un lot de mana, face au minage à la main.
 *   node tools/balance/magic-263-sim.js [--curve 1]   (0 : PV actuels ; 1 : PV adoucis de la saison du 04/01/2027)
 * Aucune base lue : catalogue d'origine, vrais PV (miningCurve), vraie formule du sort (SpellGesture.damage), barème de magic.DEFAULTS.
 */
const catalog = require('../../server/blockCatalog'), C = require('../../public/js/miningCurve'), G = require('../../public/js/spellGesture'), M = require('../../server/magic').DEFAULTS;
const i = process.argv.indexOf('--curve'), CURVE = i > 0 ? Number(process.argv[i + 1]) : 0, CPS = 5, ANIM = 0.25;
const PLAYERS = [[150, 11], [250, 13], [500, 15], [500, 23], [886, 23]];
const pool = depth => { const l = catalog.originTypes().filter(t => t.active !== false && depth >= t.minDepth).map(t => ({ ...t, w: t.fadeFrom != null && depth > t.fadeFrom ? t.fadeWeight : t.weight })), sum = l.reduce((a, t) => a + t.w, 0); return l.map(t => ({ ...t, p: t.w / sum })); };
console.log(`PV ${CURVE ? 'adoucis (04/01)' : 'actuels'}, ${CPS} coups/s. Lot : ${M.lot} mana = ${M.coins} pièces, ${JSON.stringify(M.materials)}\n`);
console.log('| Profondeur, pioche | PV moyens | Dégâts moyens du sort | Part du bloc | Temps gagné | Pièces par minute | Lot en pièces | Blocs pour les matériaux |\n|---|---|---|---|---|---|---|---|');
for (const [depth, dmg] of PLAYERS) {
  const l = pool(depth), hp = t => (CURVE ? C.hpProposed(l, t.hpBase, depth) : C.hpNow(t.hpBase, depth)), avg = fn => l.reduce((a, t) => a + t.p * fn(t), 0);
  const HP = avg(hp), D = avg(t => G.damage({ hitDamage: dmg, hits: M.hits, capPct: M.capPct, maxHp: hp(t), hp: hp(t) })), coins = avg(t => t.reward * (1 + (depth - 1) * 0.05)), perMin = coins * 60 / (HP / dmg / CPS + ANIM);
  const mats = Math.max(...Object.entries(M.materials).map(([k, q]) => q / l.find(t => t.id === k).p));
  console.log(`| ${depth} m, ${dmg} | ${Math.round(HP)} | ${Math.round(D)} | ${(D / HP * 100).toFixed(1)} % | ${(D / dmg / CPS).toFixed(1)} s | ${Math.round(perMin)} | ${(M.coins / perMin).toFixed(1)} min | ${mats.toFixed(0)} |`);
}
