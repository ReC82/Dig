#!/usr/bin/env node
/**
 * village-parcels-136-sim.js — prix des extensions de terrain de « Mon village » (#136, retour du propriétaire du
 * 20/12/2026 : « ~12 000 pièces beaucoup trop bon marché »). Lecture seule : rien n'est appliqué au jeu, aucune
 * base de production n'est ouverte (les observations réelles de la bêta sont des constantes anonymes du rapport).
 *
 * Point clé : les PIÈCES repartent de zéro à chaque saison (une semaine, `_applySeasonReset`), alors que matériaux,
 * fragments et parcelles sont permanents. Une extension se paie donc avec les pièces d'UNE semaine : un prix supérieur
 * au solde de fin de semaine d'un profil lui est inaccessible pour toujours (on ne peut pas économiser).
 *
 * Revenu hebdomadaire par profil : simulateur de saison #49/#129 (vrai code du jeu, catalogue publié, pioche à
 * charges 5 000 / 10 s) — pièces restantes en fin de saison APRÈS les améliorations (Pioche/Sac/Chance), blocs
 * manuels (1 matériau par bloc manuel validé, #132) et fragments gagnés. Variante « coûts des améliorations ×3 »
 * (piste #129) : moins de pièces disponibles pour le village.
 *
 * Achat simulé : chaque semaine, le joueur achète dans l'ordre (terrain + maison la 1re semaine, puis extensions)
 * tout ce que permettent les pièces de la semaine, ses matériaux cumulés et ses fragments cumulés. Règle des couronnes
 * (arbitrage du 19/12) : extensions 1–4 = 4 parcelles cardinales avec la maison niv. 1 ; au-delà, maison niv. 2.
 *
 * Lancer : node tools/balance/village-parcels-136-sim.js [--runs 60] [--weeks 12] [--json]
 */

'use strict';

process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-village-136-sim-${process.pid}.sqlite`;

const path = require('path');
const R = require(path.join(__dirname, 'rebalance-129-sim.js'));
const sim = require(path.join(__dirname, 'economy-sim.js'));
const VillageGrid = require(path.join(__dirname, '..', '..', 'public', 'js', 'villageGrid.js'));

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? Number(args[i + 1]) : d; };
const RUNS = opt('runs', 60);
const WEEKS = opt('weeks', 12);
const JSON_OUT = args.includes('--json');

// Recettes de production (réglages du 20/12, relevé en lecture seule).
const LAND = { coins: 5000, fragments: 0, materials: { pierre: 40, gres: 25, charbon: 10 } };
const HOUSE = { coins: 8000, fragments: 0, materials: { pierre: 60, granite: 30, minerai_fer: 15 } };
const PARCEL_BASE = { coins: 8000, gems: 0, fragments: 0, materials: { pierre: 40, gres: 20, granite: 15 } };
const GROWTH = 1.5;

/**
 * Part de chaque matériau dans les blocs manuels (inventaire réel #132 observé le 18/12 : ≈ 200 matériaux/jour,
 * pierre 58, grès 39, granite 24, charbon 20, quartz/fer/or ≈ 15, obsidienne 6). Hypothèse : identique pour tous
 * les profils (les joueurs plus profonds ont en réalité moins de pierre et plus de minerais).
 */
const SHARE = { pierre: 0.29, gres: 0.195, granite: 0.12, charbon: 0.10, minerai_fer: 0.075 };

/** Barèmes comparés : pièces et fragments par rang d'extension (1 = première extension). */
const SCENARIOS = {
  actuel: { label: 'Actuel (8 000 × 1,5ⁿ⁻¹, sans fragment)', coins: null, fragments: [], house2: 100_000 },
  proprietaire: { label: 'Proposition du 20/12 (100 k → 5 M ; fragments 0/0/1/1/2/3/4/5)',
    coins: [100_000, 200_000, 400_000, 750_000, 1_250_000, 2_000_000, 3_000_000, 5_000_000], fragments: [0, 0, 1, 1, 2, 3, 4, 5], house2: 100_000 },
  recommande: { label: 'Variante recommandée (couronne 1 accessible : 50 k → 5 M ; maison niv. 2 = 500 k)',
    coins: [50_000, 100_000, 200_000, 400_000, 1_250_000, 2_000_000, 3_000_000, 5_000_000], fragments: [0, 0, 1, 1, 2, 3, 4, 5], house2: 500_000 },
};
const HOUSE2_MATERIALS = { pierre: 60, granite: 40, minerai_fer: 20 };

/** Recette de l'extension de rang n (même règle que server/village.js nextParcelRecipe). */
function parcelRecipe(sc, n) {
  const r = VillageGrid.scaleRecipe(PARCEL_BASE, n, GROWTH);
  if (sc.coins && sc.coins.length) r.coins = sc.coins[Math.min(n, sc.coins.length) - 1];
  if (sc.fragments.length) r.fragments += sc.fragments[Math.min(n, sc.fragments.length) - 1];
  return r;
}

const q = (v, p) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return null; const i = (s.length - 1) * p; return s[Math.floor(i)] + (s[Math.ceil(i)] - s[Math.floor(i)]) * (i - Math.floor(i)); };

/** Revenu d'une semaine (nouveau joueur ; chaque saison repart de zéro pour les pièces, la pioche et la profondeur). */
function weekly(profile, rules) {
  const ch = profile.refill ? { capacity: 5000, regenS: 10, threshold: 0.1, refillPct: 50 } : { capacity: 5000, regenS: 10, threshold: 0.1 };
  const res = sim.simulatePlayers({ profile, rules, runs: RUNS, seed: 136, options: { charges: ch } }).map(l => l[0]);
  const pick = f => res.map(f);
  return {
    coins: { p25: q(pick(m => m.coinsEnd), 0.25), p50: q(pick(m => m.coinsEnd), 0.5), p75: q(pick(m => m.coinsEnd), 0.75) },
    blocks: q(pick(m => m.manualBlocks), 0.5),
    depth: q(pick(m => m.maxDepth), 0.5),
    frags: q(pick(m => m.fragsEarned ?? 0), 0.5),
  };
}

/** Semaines d'achat (1 = première semaine) de chaque extension, pour un revenu hebdomadaire constant. */
function purchases(sc, inc, coinsPerWeek, { maxExt = 8 } = {}) {
  const mats = {}; let frags = 0; let ext = 0; let house = 0; const at = [];
  const has = r => Object.entries(r.materials || {}).every(([k, v]) => (mats[k] || 0) >= v) && frags >= (r.fragments || 0);
  const pay = r => { for (const [k, v] of Object.entries(r.materials || {})) mats[k] -= v; frags -= r.fragments || 0; };
  for (let w = 1; w <= WEEKS; w++) {
    for (const [k, s] of Object.entries(SHARE)) mats[k] = (mats[k] || 0) + inc.blocks * s;
    frags += inc.frags;
    let coins = coinsPerWeek;
    const buy = r => { if (coins < r.coins || !has(r)) return false; coins -= r.coins; pay(r); return true; };
    if (house === 0) { if (!buy({ coins: LAND.coins + HOUSE.coins, materials: { pierre: 100, gres: 25, charbon: 10, granite: 30, minerai_fer: 15 } })) continue; house = 1; }
    for (;;) {
      if (ext >= maxExt) break;
      if (ext >= 4 && house < 2) { if (!buy({ coins: sc.house2, materials: HOUSE2_MATERIALS })) break; house = 2; }
      if (!buy(parcelRecipe(sc, ext + 1))) break;
      ext++; at.push(w);
    }
  }
  return at;
}

function main() {
  const base = R.prodRules();
  const x3 = { ...R.prodRules(), costMult: { pick: 3, bag: 3, luck: 3 } };
  const profiles = { ...R.PROFILES, bot: R.BOT };
  const out = { weekly: {}, recipes: {}, purchases: {} };
  for (const [k, p] of Object.entries(profiles)) {
    out.weekly[k] = { label: p.label, actuel: weekly(p, base), couts_x3: weekly(p, x3) };
  }
  for (const [sk, sc] of Object.entries(SCENARIOS)) {
    out.recipes[sk] = Array.from({ length: 8 }, (_, i) => parcelRecipe(sc, i + 1));
    out.purchases[sk] = {};
    for (const [k, w] of Object.entries(out.weekly)) {
      out.purchases[sk][k] = {
        actuel: purchases(sc, w.actuel, w.actuel.coins.p50), actuel_p25: purchases(sc, w.actuel, w.actuel.coins.p25),
        couts_x3: purchases(sc, w.couts_x3, w.couts_x3.coins.p50),
      };
    }
  }
  if (JSON_OUT) { console.log(JSON.stringify(out, null, 1)); return; }
  const f0 = v => (v == null ? '—' : Math.round(v).toLocaleString('fr-FR'));
  const say = s => console.log(s);
  say('## Revenu d\'une semaine par profil (médiane ; pièces restantes en fin de saison après améliorations)\n');
  say('| Profil | Profondeur | Blocs manuels | Fragments | Pièces p25 / médiane / p75 | Pièces si améliorations ×3 (#129) |');
  say('|---|---|---|---|---|---|');
  for (const w of Object.values(out.weekly)) {
    say(`| ${w.label} | ${f0(w.actuel.depth)} m | ${f0(w.actuel.blocks)} | ${f0(w.actuel.frags)} | ${f0(w.actuel.coins.p25)} / ${f0(w.actuel.coins.p50)} / ${f0(w.actuel.coins.p75)} | ${f0(w.couts_x3.coins.p50)} |`);
  }
  for (const [sk, sc] of Object.entries(SCENARIOS)) {
    say(`\n## ${sc.label}\n`);
    say(`Recettes : ${out.recipes[sk].map((r, i) => `E${i + 1} ${f0(r.coins)} 🪙${r.fragments ? ` + ${r.fragments} 🔮` : ''} + ${Object.values(r.materials).reduce((a, b) => a + b, 0)} mat.`).join(' · ')} ; maison niv. 2 ${f0(sc.house2)} 🪙\n`);
    say('| Profil | Semaine d\'achat E1…E8 (médiane) | Joueur p25 | Améliorations ×3 |');
    say('|---|---|---|---|');
    for (const [k, p] of Object.entries(out.purchases[sk])) {
      const fmt = a => (a.length ? `${a.map(w => `S${w}`).join(' ')}${a.length < 8 ? ` · bloqué à ${a.length}` : ''}` : 'aucune');
      say(`| ${out.weekly[k].label} | ${fmt(p.actuel)} | ${fmt(p.actuel_p25)} | ${fmt(p.couts_x3)} |`);
    }
  }
}

if (require.main === module) main();
module.exports = { SCENARIOS, parcelRecipe, purchases };
