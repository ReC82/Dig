#!/usr/bin/env node
/**
 * village-start-271-sim.js — temps de jeu actif d'un compte neuf jusqu'au premier terrain puis à la maison (#271).
 * Vrai tirage du jeu (types avec Chance, PV sans Chance), vrais coûts de pioche/Sac/Auto-Dig/Chance, récompenses par profondeur.
 * Hors modèle, donc temps plutôt surestimé : Rage, missions, connexion quotidienne, publicité, boutique de ressources, hors ligne.
 *
 * Joueur simulé : achète l'amélioration la moins chère tant qu'il lui manque un matériau pour l'étape en cours, puis garde ses pièces pour elle.
 * Un matériau par bloc cassé à la main ; 1,5 s par coffre, 3 s par achat, 0,35 s d'animation par bloc. Aucune base de données.
 *
 * Lancer : node tools/balance/village-start-271-sim.js [--runs 4000]        (moins de 30 s)
 */
'use strict';
const path = require('path');
const sim = require(path.join(__dirname, 'economy-sim.js'));
const { G } = sim, B = G.Balance;
const i = process.argv.indexOf('--runs'), RUNS = i < 0 ? 4000 : Number(process.argv[i + 1]);

const R = (coins, materials) => ({ coins, materials });
const OLD = [R(5000, { pierre: 40, gres: 25, charbon: 10 }), R(8000, { pierre: 60, granite: 30, minerai_fer: 15 })];
const PLANS = {
  'Avant': OLD,
  'Terrain seul allégé (maison inchangée)': [R(1500, { pierre: 12, gres: 8, charbon: 3 }), OLD[1]],
  'Maison 2 500 + 20 pierre, 8 granite, 3 fer': [R(1500, { pierre: 12, gres: 8, charbon: 3 }), R(2500, { pierre: 20, granite: 8, minerai_fer: 3 })],
  'Maison 2 000 + 15 pierre, 8 grès, 5 granite': [R(1500, { pierre: 12, gres: 8, charbon: 3 }), R(2000, { pierre: 15, gres: 8, granite: 5 })],
  'Maison 2 000 + 15 pierre, 8 grès, 4 granite': [R(1500, { pierre: 12, gres: 8, charbon: 3 }), R(2000, { pierre: 15, gres: 8, granite: 4 })],
  'Terrain 1 200/10/6/2, maison 2 000 + 15/8/4': [R(1200, { pierre: 10, gres: 6, charbon: 2 }), R(2000, { pierre: 15, gres: 8, granite: 4 })],
  'Terrain 1 200/10/6/2, maison 2 000 + 15/6/4': [R(1200, { pierre: 10, gres: 6, charbon: 2 }), R(2000, { pierre: 15, gres: 6, granite: 4 })],
};
const PROFILES = { 'Calme (2,5 coups/s)': 2.5, 'Typique (4 coups/s)': 4, 'Rapide (5,5 coups/s)': 5.5 };

function pick(table, r) { const x = r * table.cum[table.cum.length - 1]; for (let k = 0; k < table.cum.length; k++) if (x <= table.cum[k]) return table.types[k]; return table.types.at(-1); }
const rules = sim.currentRules();

function play(steps, cps, random) {
  const s = { coins: 0, depth: 1, pick: 1, bag: 0, luck: 0, auto: 0 }, stock = {}, at = [];
  let t = 0;
  for (let n = 0; n < 20000 && at.length < steps.length; n++) {
    const odds = sim.oddsAt(s.depth, s.luck, 0), type = pick(odds.type, random()), hpBase = pick(odds.hp, random()).hpBase;
    const hp = Math.ceil(hpBase * (1 + (s.depth - 1) * 0.12));
    t += Math.max(1, Math.ceil(hp / (s.pick + s.auto / cps))) / cps + 0.35;
    if (type.isChest) {
      t += 1.5;
      const rows = rules.mineTables[type.rarityKey] ?? rules.mineTables.commun; let x = random() * rows.reduce((a, r) => a + r.weight, 0);
      const row = rows.find(r => (x -= r.weight) <= 0) ?? rows.at(-1);
      if (row.type === 'coins') s.coins += row.min + Math.floor(random() * (row.max - row.min + 1));
    } else {
      s.coins += Math.ceil(Math.ceil(type.reward * (1 + (s.depth - 1) * 0.05)) * (1 + s.bag * 0.3));
      const id = G.Blocks.idOf(type); stock[id] = (stock[id] || 0) + 1;
    }
    s.depth++;
    for (;;) {   // étape payée dès que possible, sinon amélioration la moins chère tant qu'il manque un matériau
      const need = steps[at.length]; if (!need) break;
      const mats = Object.entries(need.materials).every(([k, q]) => (stock[k] || 0) >= q);
      if (mats && s.coins >= need.coins) { s.coins -= need.coins; for (const [k, q] of Object.entries(need.materials)) stock[k] -= q; at.push({ t, blocks: s.depth - 1 }); continue; }
      if (mats) break;
      const offers = [['pick', B.PICKAXE[s.pick - 1]], ['bag', B.BAG[s.bag]], ['luck', B.LUCK[s.luck]], ['auto', B.AUTODIG[s.auto]?.gems ? null : B.AUTODIG[s.auto]?.coins]]
        .filter(o => o[1] > 0 && o[1] <= s.coins).sort((a, b) => a[1] - b[1]);
      if (!offers.length) break;
      s.coins -= offers[0][1]; s[offers[0][0]]++; t += 3;
    }
  }
  return at;
}
const q = (v, p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
const f = (x, d = 1) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
console.log(`${RUNS} comptes neufs par case. Minutes de jeu actif : médiane (P10–P90), écart type.\n`);
console.log('| Barème | Joueur | Terrain | Terrain + maison | Écart type | Blocs (médiane) |\n|---|---|---|---|---|---|');
for (const [name, steps] of Object.entries(PLANS)) for (const [who, cps] of Object.entries(PROFILES)) {
  const random = sim.rng(271), runs = Array.from({ length: RUNS }, () => play(steps, cps, random));
  const col = (k, key) => runs.map(r => r[k][key]).sort((a, b) => a - b);
  const land = col(0, 't').map(x => x / 60), all = col(1, 't').map(x => x / 60), mean = all.reduce((a, b) => a + b, 0) / RUNS;
  const sd = Math.sqrt(all.reduce((a, b) => a + (b - mean) ** 2, 0) / RUNS), m = v => `${f(q(v, 0.5))} (${f(q(v, 0.1))}–${f(q(v, 0.9))})`;
  console.log(`| ${name} | ${who} | ${m(land)} | ${m(all)} | ${f(sd)} | ${q(col(0, 'blocks'), 0.5)} puis ${q(col(1, 'blocks'), 0.5)} |`);
}
