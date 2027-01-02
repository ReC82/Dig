#!/usr/bin/env node
'use strict';
/**
 * magic-263-sim.js — magie du mineur (#263, puissance revue en #300) : coups et temps épargnés par un sort, et prix d'un lot de mana face au minage à la main.
 *   node tools/balance/magic-263-sim.js     (PV actuels, puis PV adoucis de la saison du 04/01/2027)
 * Aucune base lue : catalogue d'origine, vrais PV (miningCurve), vraie formule du sort (SpellGesture), barème de magic.DEFAULTS. Instantané.
 */
const catalog = require('../../server/blockCatalog'), C = require('../../public/js/miningCurve'), G = require('../../public/js/spellGesture'), M = require('../../server/magic').DEFAULTS;
const CPS = 5, ANIM = 0.25, PLAYERS = [[150, 11], [250, 13], [500, 15], [955, 23.56], [1000, 23.56], [1500, 23.56]], n = (v, d = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });
const pool = depth => { const l = catalog.originTypes().filter(t => t.active !== false && depth >= t.minDepth).map(t => ({ ...t, w: t.fadeFrom != null && depth > t.fadeFrom ? t.fadeWeight : t.weight })), sum = l.reduce((a, t) => a + t.w, 0); return l.map(t => ({ ...t, p: t.w / sum })); };
console.log(`${CPS} coups/s. Un sort : ${M.mana} mana. Un lot : ${M.lot} mana = ${M.coins} pièces, ${JSON.stringify(M.materials)}, ${M.minutes} min.`);
console.log(`\n| Niveau du joueur | Part des PV max | Cas réel : grès de 36 377 PV | Coups épargnés (pioche 23,56) | Temps épargné |\n|---|---|---|---|---|\n| avant #300 | 1,26 % | 460 | 20 | 4 s |`);
for (const lv of [1, 10, 15, 21, 40]) { const pct = G.share(M, lv), d = G.damage({ pct, maxHp: 36377, hp: 36377 }); console.log(`| ${lv} | ${n(pct, 2)} % | ${n(d, 2)} | ${n(d / 23.56)} | ${n(d / 23.56 / CPS)} s |`); }
for (const soft of [false, true]) {
  console.log(`\nPV ${soft ? 'adoucis (04/01)' : 'actuels'}, niveau 1, bloc moyen\n\n| Profondeur, pioche | PV moyens | Coups par bloc | Coups épargnés par sort | Temps épargné | Avant #300 | Pièces par minute à la main | Un lot, en minutes de minage | Bloc le plus dur (part des blocs) | Temps épargné dessus |\n|---|---|---|---|---|---|---|---|---|---|`);
  for (const [depth, dmg] of PLAYERS) {
    const l = pool(depth), hp = t => (soft ? C.hpProposed(l, t.hpBase, depth) : C.hpNow(t.hpBase, depth)), avg = fn => l.reduce((a, t) => a + t.p * fn(t), 0);
    const HP = avg(hp), D = avg(t => G.damage({ pct: G.share(M), maxHp: hp(t), hp: hp(t) })), old = avg(t => Math.min(dmg * 20, hp(t) / 4)), perMin = avg(t => t.reward * (1 + (depth - 1) * 0.05)) * 60 / (HP / dmg / CPS + ANIM);
    const top = Math.max(...l.map(hp)), odds = l.filter(t => hp(t) === top).reduce((a, t) => a + t.p, 0), best = G.damage({ pct: G.share(M), maxHp: top, hp: top }) / dmg / CPS;   // les PV sont tirés à part du matériau (#32)
    console.log(`| ${depth} m, ${n(dmg, 2)} | ${n(HP)} | ${n(HP / dmg)} | ${n(D / dmg)} | ${n(D / dmg / CPS, 1)} s | ${n(old / dmg / CPS, 1)} s | ${n(perMin)} | ${n(M.coins / perMin, 1)} | ${n(top)} PV (${n(odds * 100, 1)} %) | ${n(best)} s |`);
  }
}
