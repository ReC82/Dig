#!/usr/bin/env node
'use strict';
/**
 * vip-pvp-130-sim.js — Étude #130 : impact d'un quota PvP différencié (gratuit 1 combat/jour, VIP jusqu'à 3)
 * sur les fragments, donc sur les reliques PERMANENTES (dont l'Œil du mineur, +2 à +10 dégâts par clic).
 *
 * Ne modifie rien : lit le simulateur d'économie (#49/#129) pour le revenu de fragments « hors PvP » par
 * profil et par saison, puis ajoute l'espérance PvP de chaque scénario. Aucune base, aucun réseau.
 *
 *   node tools/balance/vip-pvp-130-sim.js [--runs 40] [--weeks 12] [--code-tables] [--json]
 *
 * Hypothèses (documentées dans le rapport #130) :
 *   - barème #126 : 60 s → 1 🔮, 120 s → 2 🔮, 180 s → 3 🔮, chaque palier au plus une fois par jour ;
 *   - un défi ne rapporte que s'il est relevé (population faible : taux d'acceptation `accept`) et gagné
 *     (`win`, 0,5 en moyenne sur la population : un duel a un gagnant, sauf égalité) ;
 *   - le joueur gratuit à 1 combat choisit le palier qui rapporte le plus (180 s → 3 🔮) sauf variante « 1 min » ;
 *   - les fragments hors PvP viennent de `economy-sim` avec les tables de coffres minés PUBLIÉES en production
 *     (v2) et la boutique de fragments fermée, + 1 🔮 de trophée hebdomadaire (régulier, assidu) ;
 *     `--code-tables` reprend les tables d'origine du code (≈ 15 fois plus généreuses en fragments).
 */

const E = require('./economy-sim');

/** Coûts du catalogue de reliques publié (production, version courante, lecture du 09/12/2026). */
const RELIC_COSTS = {
  eye_of_miner:  [5, 12, 22, 35, 55],
  golden_heart:  [8, 18, 35, 55, 80],
  shard_magnet:  [12, 25, 40, 60, 85],
  cracked_lens:  [15, 30, 50, 75, 110],
  obsidian_claw: [20, 40, 65, 95, 130],
  ancient_engine: [25, 50, 80, 120, 165],
};
const EYE_TOTAL = RELIC_COSTS.eye_of_miner.reduce((a, b) => a + b, 0);                       // 129
const ALL_TOTAL = Object.values(RELIC_COSTS).flat().reduce((a, b) => a + b, 0);                // 1 617

/** Scénarios de quota PvP : fragments espérés par JOUR ACTIF selon acceptation et victoire. */
const SCENARIOS = {
  none:      { label: 'Sans PvP (référence)',                               tiers: [],        cap: 0 },
  free1:     { label: 'Gratuit 1 combat/j (palier au choix → 3 🔮 max)',      tiers: [3],       cap: 3 },
  free1min:  { label: 'Gratuit 1 combat/j limité à 1 min (1 🔮 max)',          tiers: [1],       cap: 1 },
  all3:      { label: '#126 actuel : 3 combats/j pour tous (6 🔮 max)',        tiers: [1, 2, 3], cap: 6 },
  vip3:      { label: 'VIP 3 combats/j (6 🔮 max)',                           tiers: [1, 2, 3], cap: 6 },
  vip3cap:   { label: 'VIP 3 combats/j, plafond commun 3 🔮/j (honorifique)',  tiers: [1, 2, 3], cap: 3 },
};

/** Espérance de fragments PvP par jour actif. Le plafond s'applique au total gagné le jour même. */
function pvpPerDay(sc, { accept, win }) {
  const p = accept * win;
  if (!sc.tiers.length) return 0;
  // Énumère les issues (chaque combat gagné indépendamment avec probabilité p), applique le plafond.
  let exp = 0;
  const n = sc.tiers.length;
  for (let mask = 0; mask < (1 << n); mask++) {
    let pr = 1, gain = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) { pr *= p; gain += sc.tiers[i]; } else pr *= (1 - p);
    }
    exp += pr * Math.min(gain, sc.cap);
  }
  return exp;
}

/**
 * Tables des coffres MINÉS publiées en production (version 2 du 10/11/2026, « équilibrage frag »),
 * lecture du 09/12/2026 : ≈ 0,01 / 0,03 / 0,14 🔮 par coffre commun / rare / épique, contre 0,2 / 0,5 / 1,1
 * pour les tables d'origine du code. Configuration de jeu, aucune donnée de joueur.
 */
const PROD_MINED_V2 = {
  commun: [{ weight: 50, type: 'coins', min: 80, max: 180 }, { weight: 30, type: 'coins', min: 200, max: 400 }, { weight: 1, type: 'relics', amount: 1 }],
  rare:   [{ weight: 40, type: 'coins', min: 300, max: 600 }, { weight: 20, type: 'boost', mult: 2, minutes: 3 }, { weight: 2, type: 'relics', amount: 1 }],
  epique: [{ weight: 30, type: 'coins', min: 600, max: 1200 }, { weight: 25, type: 'boost', mult: 3, minutes: 5 }, { weight: 4, type: 'relics', amount: 2 }],
};
/** Sources fixes hors coffres, par semaine : trophée hebdomadaire 7/7 (#100, 1 🔮). Hors événements ponctuels. */
const FIXED_WEEKLY = { debutant: 0, regulier: 1, assidu: 1 };

/** Revenu de fragments hors PvP par semaine (médiane par saison) pour un profil. */
function baseFragments(profileKey, { runs, weeks, tables = 'prod' }) {
  const rules = { ...E.currentRules(), fragmentShop: false };
  if (tables === 'prod') rules.mineTables = structuredClone(PROD_MINED_V2);
  const res = E.simulatePlayers({ profile: E.PROFILES[profileKey], rules, runs, seasons: weeks, options: { chests: 'none' } });
  const fixed = tables === 'prod' ? FIXED_WEEKLY[profileKey] ?? 0 : 0;
  return Array.from({ length: weeks }, (_, i) => E.summarize(res, i).fragsEarned.p50 + fixed);
}

/** Semaines (fractionnaires) pour cumuler `target` fragments. */
function weeksTo(target, base, pvpWeek) {
  let cum = 0;
  for (let w = 0; w < 520; w++) {
    const inc = (base[w] ?? base[base.length - 1]) + pvpWeek;
    if (cum + inc >= target) return w + (target - cum) / inc;
    cum += inc;
  }
  return Infinity;
}

function run({ runs = 40, weeks = 12, tables = 'prod' } = {}) {
  const profiles = { debutant: 4, regulier: 7, assidu: 7 };  // jours actifs par semaine
  const markets = [
    { key: 'faible', accept: 0.3, win: 0.5 },
    { key: 'median', accept: 0.6, win: 0.5 },
    { key: 'fort',   accept: 0.9, win: 0.5 },
  ];
  const out = { tables, eyeTotal: EYE_TOTAL, allTotal: ALL_TOTAL, perDay: {}, profiles: {} };
  for (const m of markets) {
    out.perDay[m.key] = Object.fromEntries(Object.entries(SCENARIOS).map(([k, sc]) => [k, +pvpPerDay(sc, m).toFixed(2)]));
  }
  for (const [pk, days] of Object.entries(profiles)) {
    const base = baseFragments(pk, { runs, weeks, tables });
    const row = { baseWeek1: base[0], baseWeek4: base[3] ?? null, scenarios: {} };
    for (const m of markets) {
      for (const [k] of Object.entries(SCENARIOS)) {
        const wk = out.perDay[m.key][k] * days;
        row.scenarios[`${m.key}:${k}`] = {
          pvpWeek: +wk.toFixed(1),
          eyeWeeks: +weeksTo(EYE_TOTAL, base, wk).toFixed(1),
          allWeeks: +weeksTo(ALL_TOTAL, base, wk).toFixed(1),
        };
      }
    }
    out.profiles[pk] = row;
  }
  return out;
}

function markdown(r) {
  const lines = [];
  lines.push(`Tables des coffres : ${r.tables === 'prod' ? 'production v2 (10/11)' : 'origine du code'}.`);
  lines.push('');
  lines.push(`Fragments PvP espérés par jour actif (victoire 50 %) :`);
  lines.push('');
  lines.push(`| Scénario | ${Object.keys(r.perDay).map(k => `acceptation ${k}`).join(' | ')} |`);
  lines.push(`|---|${Object.keys(r.perDay).map(() => '---').join('|')}|`);
  for (const [k, sc] of Object.entries(SCENARIOS)) lines.push(`| ${sc.label} | ${Object.values(r.perDay).map(d => d[k]).join(' | ')} |`);
  lines.push('');
  lines.push(`Semaines pour l'Œil du mineur au maximum (${r.eyeTotal} 🔮, +10 dégâts/clic) · toutes les reliques (${r.allTotal} 🔮), acceptation médiane :`);
  lines.push('');
  lines.push(`| Profil (🔮 hors PvP semaine 1) | ${Object.keys(SCENARIOS).map(k => SCENARIOS[k].label).join(' | ')} |`);
  lines.push(`|---|${Object.keys(SCENARIOS).map(() => '---').join('|')}|`);
  for (const [pk, row] of Object.entries(r.profiles)) {
    lines.push(`| ${pk} (${row.baseWeek1}) | ${Object.keys(SCENARIOS).map(k => {
      const s = row.scenarios[`median:${k}`];
      return `${s.eyeWeeks} · ${s.allWeeks}`;
    }).join(' | ')} |`);
  }
  return lines.join('\n');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
  const r = run({ runs: opt('--runs', 40), weeks: opt('--weeks', 12), tables: args.includes('--code-tables') ? 'code' : 'prod' });
  console.log(args.includes('--json') ? JSON.stringify(r, null, 1) : markdown(r));
}

module.exports = { PROD_MINED_V2, FIXED_WEEKLY, baseFragments, RELIC_COSTS, EYE_TOTAL, ALL_TOTAL, SCENARIOS, pvpPerDay, weeksTo, run };
