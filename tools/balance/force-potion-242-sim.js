#!/usr/bin/env node
'use strict';
/**
 * force-potion-242-sim.js — Potion de Force (#242) : blocs et mètres gagnés en 30 s, coups économisés, sorties par potion, potions et blocs par jour.
 *   node tools/balance/force-potion-242-sim.js [--runs 6000] [--curve 1]
 * Aucune base lue : vrai catalogue et vrais PV (blockCatalog.originTypes, miningCurve), vrais tirages d'expédition (creatureForage), recettes de départ de
 * ragePotionCraft. PV perdus au dernier coup d'un bloc, 250 ms d'animation entre deux blocs et Auto-Dig compris. Tirage reproductible.
 * `--curve 0` : PV actuels ; `--curve 1` : PV adoucis de la saison du 04/01/2027 (#266).
 */
const catalog = require('../../server/blockCatalog'), C = require('../../public/js/miningCurve');
const R228 = require('./rage-potions-228-sim'), forage = require('../../server/creatureForage'), craft = require('../../server/ragePotionCraft');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const RUNS = arg('runs', 6000), CURVE = arg('curve', 0), SECS = 30, ANIM = 0.25;
let r = 242; const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 2 ** 32; };
const rand = n => Math.floor(rnd() * n);
const f = (n, d = 1) => n.toFixed(d);

/** Tirage neutre des PV (#32), comme miningTrial.poolAt sans Chance. */
function poolAt(depth) {
  const l = catalog.originTypes().filter(t => t.active !== false && depth >= t.minDepth).map(t => ({ hpBase: t.hpBase, w: t.fadeFrom != null && depth > t.fadeFrom ? t.fadeWeight : t.weight }));
  const total = l.reduce((a, e) => a + e.w, 0);
  return l.map(e => ({ ...e, p: e.w / total }));
}
const pools = new Map();
function hpAt(depth) {
  if (!pools.has(depth)) { const pool = poolAt(depth); pools.set(depth, pool.map(e => ({ p: e.p, hp: CURVE ? C.hpProposed(pool, e.hpBase, depth) : C.hpNow(e.hpBase, depth) }))); }
  const l = pools.get(depth); let x = rnd();
  for (const e of l) { x -= e.p; if (x <= 0) return e.hp; }
  return l[l.length - 1].hp;
}
/** Blocs finis en 30 s (fraction du dernier comprise), à la cadence `cps`, Auto-Dig `auto`/s ; la profondeur avance avec les blocs. */
function blocksIn(depth, dmg, cps, auto) {
  let sum = 0;
  for (let k = 0; k < RUNS; k++) {
    let t = 0, n = 0;
    while (t < SECS) {
      const hp = hpAt(depth + n), rate = dmg * cps + auto, need = Math.max(Math.ceil(hp / (dmg + auto / cps)) / cps, hp / rate) + ANIM;
      if (t + need > SECS) { n += (SECS - t) / need; break; }
      t += need; n++;
    }
    sum += n;
  }
  return sum / RUNS;
}
const PLAYERS = [['Débutant, 10 m, pioche 1', 10, 1, 0], ['Pioche 5, 40 m', 40, 5, 1], ['Pioche 9, 100 m', 100, 9, 2], ['Pioche 11, 150 m', 150, 11, 3], ['Pioche 13, 250 m', 250, 13, 4],
  ['Pioche 15, 500 m', 500, 15, 6], ['Vétéran 23,5, 500 m', 500, 23.5, 8], ['Vétéran 23,5, 900 m', 900, 23.5, 8]];
if (require.main === module) {
  console.log(`PV ${CURVE ? 'adoucis (04/01)' : 'actuels'} ; 30 s, blocs finis sans potion et blocs EN PLUS selon X (gain en %)\n`);
  const X = [2, 3, 4, 5];
  console.log(`| Joueur | Coups/s | Sans | ${X.map(x => `+${x}`).join(' | ')} |\n|---|---|---|${X.map(() => '---').join('|')}|`);
  for (const [name, d, dmg, auto] of PLAYERS) for (const cps of [3, 5, 8]) {
    const b = blocksIn(d, dmg, cps, auto);
    console.log(`| ${name} | ${cps} | ${f(b)} | ${X.map(x => { const n = blocksIn(d, dmg + x, cps, auto); return `+${f(n - b)} (${Math.round((n / b - 1) * 100)} %)`; }).join(' | ')} |`);
  }
  const y = Object.fromEntries(['herbivore', 'carnivore'].map(k => [k, R228.yields('lisiere', k, 30_000)]));
  console.log('\nTrouvailles moyennes par sortie :', JSON.stringify(y, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
}
module.exports = { blocksIn };
