#!/usr/bin/env node
/**
 * chest-materials-274-sim.js — lots de matériaux des coffres de la mine (#274) : apport par 100 blocs et par heure, comparé au minage, avec les PV
 * actuels et la courbe proposée (#266), et quelques besoins du village. Espérances exactes du vrai tirage (Blocks.blockOdds) et de V5_MATERIALS ;
 * contrôle par tirages. Aucune base lue ni écrite dans le jeu.
 *
 * Lancer : node tools/balance/chest-materials-274-sim.js        (quelques secondes)
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || require('path').join(require('os').tmpdir(), `dig-chest-materials-274-${process.pid}.sqlite`);
const sim = require('./economy-sim'), C = require('../../server/miningCurve'), Lots = require('../../public/js/chestLots');
const { V5_MATERIALS } = require('../../server/rewardTables'), B = sim.G.Blocks;
const f = (x, d = 1) => x.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const table = (head, rows) => console.log(`\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}`);
const MEAN = Object.fromEntries(Object.entries(V5_MATERIALS).map(([k, l]) => [k, Lots.stats(l).mean]));
const CHESTS = { vieille_caisse: 'commun', coffre_bois: 'rare', coffre_fer: 'epique' }, MATS = ['pierre', 'charbon'];
const PLAYERS = { 'Débutant (pioche 9, Chance 4)': { dmg: 9, auto: 2, cps: 4, luck: 4 }, 'Ancien (23,6 dégâts, Chance 12)': { dmg: 23.58, auto: 8, cps: 5.5, luck: 12 } };
sim.G.GameState.relicBonuses = { luckPct: 0 };
/** Par bloc cassé : part de coffres, matériaux minés et matériaux des lots ; secondes par bloc avec chaque courbe de PV. */
function at(depth, p) {
  const odds = B.blockOdds(depth, p.luck), neutral = B.blockOdds(depth, 0).map(o => ({ hpBase: o.type.hpBase, p: o.p })), out = { chests: 0, mined: {}, lots: {}, sec: { now: 0, next: 0 } };
  for (const o of odds) {
    const id = B.idOf(o.type), r = CHESTS[id];
    if (MATS.includes(id)) out.mined[id] = (out.mined[id] ?? 0) + o.p;
    if (r) { out.chests += o.p; for (const m of MATS) out.lots[m] = (out.lots[m] ?? 0) + o.p * (MEAN[r][m] ?? 0); }
  }
  for (const n of neutral) for (const [k, hp] of [['now', C.hpNow(n.hpBase, depth)], ['next', C.hpProposed(neutral, n.hpBase, depth)]]) out.sec[k] += n.p * (Math.max(1, Math.ceil(hp / (p.dmg + p.auto / p.cps))) / p.cps + 0.35);
  return out;
}
console.log('## 1. Lot moyen par coffre'); table(['Coffre', 'Pierre', 'Charbon'], Object.entries(MEAN).map(([k, m]) => [k, f(m.pierre, 2), f(m.charbon, 2)]));
for (const [name, p] of Object.entries(PLAYERS)) {
  console.log(`\n## ${name}`);
  table(['Profondeur', 'Coffres /100 blocs', 'Pierre minée → avec lots /100', 'Charbon miné → avec lots /100', 'Blocs/h actuel · proposé', 'Pierre des lots/h', 'Charbon des lots/h'], [10, 30, 100, 250, 500, 900].map(d => {
    const x = at(d, p), h = k => 3600 / x.sec[k], pair = m => `${f(100 * (x.mined[m] ?? 0))} → ${f(100 * ((x.mined[m] ?? 0) + x.lots[m]))}`, hour = m => `${f(h('now') * x.lots[m], 0)} · ${f(h('next') * x.lots[m], 0)}`;
    return [`${d} m`, f(100 * x.chests), pair('pierre'), pair('charbon'), `${f(h('now'), 0)} · ${f(h('next'), 0)}`, hour('pierre'), hour('charbon')];
  }));
}
let s = 274; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
console.log('\n## Contrôle : 200 000 lots tirés par coffre'); table(['Coffre', 'Pierre', 'Charbon'], Object.entries(V5_MATERIALS).map(([k, l]) => { const g = { pierre: 0, charbon: 0 }; for (let i = 0; i < 2e5; i++) for (const x of Lots.roll(l, rnd)) g[x.item] += x.qty; return [k, f(g.pierre / 2e5, 2), f(g.charbon / 2e5, 2)]; }));
