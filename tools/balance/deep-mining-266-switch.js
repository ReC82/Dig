#!/usr/bin/env node
/**
 * deep-mining-266-switch.js — effet attendu de la bascule du 04/01/2027 (#266) : effort à 762 m et au-delà de 1 000 m, puis matériaux et pièces par heure
 * et par saison, avec les lots des coffres (#274) et le Rendement de la Forge (#204). Vrai tirage du jeu, aucune base du jeu lue.
 *
 * Lancer : node tools/balance/deep-mining-266-switch.js [--runs 30]        (moins d'une minute)
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || require('path').join(require('os').tmpdir(), `dig-switch-266-${process.pid}.sqlite`);
const sim = require('./economy-sim'), C = require('../../server/miningCurve'), Lots = require('../../public/js/chestLots'), Y = require('../../server/yield');
const { V5_MATERIALS } = require('../../server/rewardTables'), B = sim.G.Blocks;
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : Number(process.argv[i + 1]); };
const f = (x, d = 0) => x.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const table = (head, rows) => console.log(`\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}`);
const LOT = Object.fromEntries(Object.entries(V5_MATERIALS).map(([k, l]) => [k, Lots.stats(l).mean])), FORGE = new Set(['pierre', 'gres', 'granite']);
const pools = new Map(), poolOf = d => { if (!pools.has(d)) { const p = B._pool(d, 1), t = p.reduce((s, e) => s + e.w, 0); pools.set(d, p.map(e => ({ hpBase: e.type.hpBase, p: e.w / t }))); } return pools.get(d); };
const HP = { Avant: (d, h, r) => C.hpNow(h, d, r), Après: (d, h, r) => C.hpProposed(poolOf(d), h, d, r) };
const yieldOf = { Avant: () => 1, Après: (id, d) => C.yieldOf(id, d) };
sim.G.GameState.relicBonuses = { luckPct: 0 };

function dist(side, d, red) { const l = poolOf(d).map(e => [HP[side](d, e.hpBase, red), e.p]).sort((a, b) => a[0] - b[0]); const q = x => { let s = 0; for (const [h, p] of l) { s += p; if (s >= x - 1e-12) return h; } return l.at(-1)[0]; }; return { l, q, max: l.at(-1)[0] }; }
console.log('## 1. Coups par bloc, à la main seule (ni Auto-Dig, ni Rage, ni relique de PV) : médiane / P90 / pire bloc ; durée du pire bloc à 5,5 coups/s');
table(['Profondeur', 'Dégâts', 'PV avant (médiane / max)', 'PV après (médiane / max)', 'Coups avant', 'Coups après', 'Pire bloc'], [762, 1000, 1500, 2000].flatMap(d => [9, 15, 24.56, 29.56].map(g => {
  const a = dist('Avant', d, 0), b = dist('Après', d, 0), h = x => f(Math.ceil(x / g)), t = x => `${f(x / g / 5.5)} s`;
  return [`${d} m`, f(g, 2), `${f(a.q(0.5))} / ${f(a.max)}`, `${f(b.q(0.5))} / ${f(b.max)}`, `${h(a.q(0.5))} / ${h(a.q(0.9))} / ${h(a.max)}`, `${h(b.q(0.5))} / ${h(b.q(0.9))} / ${h(b.max)}`, `${t(a.max)} → ${t(b.max)}`];
})));

const GEAR = { 'Débutant (pioche 9, Chance 4)': { g: 9, auto: 2, cps: 4, luck: 4, red: 0, forge: 0 }, 'Expérimenté (24,56 dégâts, Chance 12, Rendement 3)': { g: 24.56, auto: 8, cps: 5.5, luck: 12, red: 0.1, forge: 3 } };
for (const [name, p] of Object.entries(GEAR)) {
  console.log(`\n## 2. Par heure de minage à la main — ${name} : avant → après`);
  table(['Profondeur', 'Blocs', 'Pièces de base (k)', 'Pierre', 'Charbon', 'dont lots de coffres (pierre · charbon)'], [100, 250, 500, 762, 1000, 1500].map(d => {
    const at = side => {
      const s = poolOf(d).reduce((a, e) => a + e.p * (Math.max(1, Math.ceil(HP[side](d, e.hpBase, p.red) / (p.g + p.auto / p.cps))) / p.cps + 0.35), 0), n = 3600 / s, o = { n, coins: 0, pierre: 0, charbon: 0, lp: 0, lc: 0 };
      for (const e of B.blockOdds(d, p.luck)) {
        const id = B.idOf(e.type), lot = { vieille_caisse: 'commun', coffre_bois: 'rare', coffre_fer: 'epique' }[id]; o.coins += n * e.p * e.type.reward * (1 + (d - 1) * 0.05);
        if (id === 'pierre' || id === 'charbon') o[id] += n * e.p * (yieldOf[side](id, d) + (FORGE.has(id) ? Y.FORGE_BONUS[p.forge] / 100 : 0));
        if (lot) { o.lp += n * e.p * (LOT[lot].pierre ?? 0); o.lc += n * e.p * (LOT[lot].charbon ?? 0); }
      }
      return o;
    }, a = at('Avant'), b = at('Après'), x = (k, dg = 0) => `${f(a[k], dg)} → ${f(b[k], dg)}`, w = (k, l) => `${f(a[k] + a[l])} → ${f(b[k] + b[l])}`;
    return [`${d} m`, x('n'), `${f(a.coins / 1000)} → ${f(b.coins / 1000)}`, w('pierre', 'lp'), w('charbon', 'lc'), `${f(b.lp)} · ${f(b.lc)}`];
  }));
}

const runs = arg('runs', 30), PLAYERS = { 'Débutant (20 min/j, 4 j/7), 1re saison': ['debutant', 1], 'Régulier (1 h/j), 1re saison': ['regulier', 1], 'Régulier (1 h/j), 6e saison': ['regulier', 6] };
console.log(`\n## 3. Saison complète (${runs} joueurs simulés par case, médianes) ; lots de coffres compris, sans Forge`);
table(['Joueur', 'Règle', 'Profondeur', 'Pièces gagnées (M)', 'Pierre', 'Charbon', 'Gemmes'], Object.entries(PLAYERS).flatMap(([name, [id, seasons]]) => Object.keys(HP).map(side => {
  const rows = Array.from({ length: runs }, (_, r) => {
    let st = null, m = null;
    const onBlock = (t, d, _t, _h, s) => { if (s !== st) { st = s; m = { pierre: 0, charbon: 0 }; } const k = B.idOf(t), lot = { vieille_caisse: 'commun', coffre_bois: 'rare', coffre_fer: 'epique' }[k]; if (k in m) m[k] += yieldOf[side](k, d); if (lot) for (const i of ['pierre', 'charbon']) m[i] += LOT[lot][i] ?? 0; };
    const res = sim.simulatePlayers({ profile: sim.PROFILES[id], rules: { ...sim.currentRules(), fragmentShop: false, blockHp: ({ depth, hpType, hpRed }) => HP[side](depth, hpType.hpBase, hpRed) }, runs: 1, seasons, seed: 2660 + r, options: { onBlock } })[0][seasons - 1];
    return { ...res, ...m };
  }), med = k => sim.describe(rows.map(x => x[k])).p50;
  return [name, side, f(med('maxDepth')), f(med('coinsEarned') / 1e6, 1), f(med('pierre')), f(med('charbon')), f(med('gemsEarned'))];
})));
