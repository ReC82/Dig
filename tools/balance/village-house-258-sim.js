#!/usr/bin/env node
'use strict';
/**
 * #258 — maison 1 → 10 et parcelles 1 → 49 : où en est un joueur après chaque saison, au barème livré ? Joueurs simulés de #276 (gains d'après #266 et #274).
 * Il remplit le terrain possible, puis améliore sa maison, avec la MOITIÉ de ses pièces libres, matériaux et fragments (le reste : autres bâtiments, Forge, reliques).
 * Lingot = 3 fer + 1 charbon. Bois des planches (2 par planche, expéditions) : hors modèle, compté à part. Pièces remises à zéro à chaque saison.
 *
 *   node tools/balance/village-house-258-sim.js [--runs 12] [--seasons 6]
 */
const { play, PROFILES } = require('./coin-sinks-276-sim');
const V = require('../../server/village'), P = require('../../server/villageParcels');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const RUNS = arg('runs', 12), SEASONS = arg('seasons', 6), SHARE = 0.5;
const med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

const ranks = [...P.RANKS_199, ...P.RANKS_258], coins = [...V.PROPOSED_PARCEL_COINS, ...Array(4).fill(V.PROPOSED_PARCEL_COINS.at(-1)), ...P.COINS_258];
const houses = [...V.HOUSE_LEVELS_258]; houses.unshift(V.DEFAULT_LEVELS.maison[1]);
/** Ordre naturel : toutes les parcelles du niveau, puis le niveau suivant. */
const plan = [];
for (let lv = 1, i = 0; lv <= 10; lv++) {
  for (; i < ranks.length && ranks[i].houseLevel <= lv; i++) plan.push({ kind: 'parcel', coins: coins[i], frags: V.PROPOSED_PARCEL_FRAGMENTS[i] ?? V.PROPOSED_PARCEL_FRAGMENTS.at(-1), mats: ranks[i].materials, h: ranks[i].durationSec / 3600, slots: lv });
  if (lv < 10) { const r = houses[lv - 1]; plan.push({ kind: 'house', coins: r.recipe.coins, frags: 0, mats: r.recipe.materials, h: r.durationSec / 3600, slots: 1 }); }
}
function raw(m) { const o = { ...m }; if (o.lingot_fer) { o.minerai_fer = (o.minerai_fer || 0) + 3 * o.lingot_fer; o.charbon = (o.charbon || 0) + o.lingot_fer; } delete o.lingot_fer; delete o.planche_bois; return o; }
function run(seasons) {
  const stock = {}; let frags = 0, k = 0, house = 1, land = 1, wood = 0; const out = [];
  for (const s of seasons) {
    let money = s.coinsEnd * SHARE, hours = 168; frags += s.fragsEarned * SHARE; let why = 'rien';
    for (const [id, q] of Object.entries(s.mats)) stock[id] = (stock[id] || 0) + q * SHARE;
    for (; k < plan.length; k++) {
      const p = plan[k], m = raw(p.mats), t = p.h / p.slots, lack = p.coins > money ? 'pièces' : p.frags > frags ? 'fragments' : t > hours ? 'temps' : Object.keys(m).find(id => m[id] > (stock[id] || 0));
      if (lack) { why = lack; break; }
      money -= p.coins; frags -= p.frags; hours -= t; for (const id of Object.keys(m)) stock[id] -= m[id];
      wood += 2 * (p.mats.planche_bois || 0); if (p.kind === 'house') house++; else land++;
    }
    out.push({ house, land, wood, why });
  }
  return out;
}
if (require.main === module) {
  const sum = (kind, f) => plan.filter(p => p.kind === kind).reduce((n, p) => n + f(p), 0), M = x => `${(x / 1e6).toFixed(1)} M`;
  console.log(`# Maison et terrain (#258) : ${RUNS} joueurs par case, médianes, ${SHARE * 100} % des ressources\n\nTotal maison 2 → 10 : ${M(sum('house', p => p.coins))}. Total 48 parcelles : ${M(sum('parcel', p => p.coins))}, ${sum('parcel', p => p.frags)} fragments.\n`);
  console.log(`| Joueur | ${Array.from({ length: SEASONS }, (_, i) => `Saison ${i + 1}`).join(' | ')} | Bois des planches | Bloqué par |\n|${'---|'.repeat(SEASONS + 3)}`);
  for (const [name, p] of Object.entries(PROFILES)) {
    const all = Array.from({ length: RUNS }, (_, r) => run(play(p, false, 2580 + r))), why = {};
    for (const a of all) why[a.at(-1).why] = (why[a.at(-1).why] || 0) + 1;
    console.log(`| ${name} | ${Array.from({ length: SEASONS }, (_, i) => `niv. ${med(all.map(a => a[i].house))}, ${med(all.map(a => a[i].land))} parc.`).join(' | ')} | ${med(all.map(a => a.at(-1).wood))} | ${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${Math.round(n / RUNS * 100)} %`).join(', ')} |`);
  }
}
