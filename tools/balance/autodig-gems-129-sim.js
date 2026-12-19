#!/usr/bin/env node
/**
 * autodig-gems-129-sim.js — audit Auto-Dig et gemmes (#129, retour du propriétaire du 19/12/2026).
 * Lecture seule : rien n'est appliqué au jeu, aucune base de production n'est ouverte.
 *
 * Question du propriétaire : « à ~niveau 15 sur les améliorations hebdo, l'Auto-Dig paraît impossible à
 * maximiser avec les gemmes disponibles ». Ce script chiffre :
 *   1. les coûts cumulés par branche et par niveau (pièces, gemmes) et l'effet obtenu ;
 *   2. les gains de gemmes réels par profil, sur 4 saisons hebdomadaires consécutives (nouveau joueur,
 *      gemmes reportées et plafonnées à 100, Auto-Dig remis à 0 chaque saison) ;
 *   3. le niveau d'Auto-Dig atteint et l'heure de jeu où il l'est, pour chaque barème étudié ;
 *   4. l'effet de l'Auto-Dig sur la production passive et le classement (blocs « à la main », #73/#118).
 *
 * Réutilise economy-sim.js (vrai code du jeu, catalogue publié, pioche à charges 5 000 / 10 s, seuil 0 #145).
 * Crochets ajoutés le 19/12 à economy-sim.js, inactifs par défaut : rules.autodigCoinAlt, options.keepAutodig.
 *
 * Lancer : node tools/balance/autodig-gems-129-sim.js [--runs 60] [--seasons 4]
 */

'use strict';

process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-autodig-129-sim-${process.pid}.sqlite`;

const fs = require('fs');
const path = require('path');
const sim = require(path.join(__dirname, 'economy-sim.js'));

const G = sim.G;
const ALL = [0, 1, 2, 3, 4, 5, 6];
const CH = { capacity: 5000, regenS: 10, threshold: 0 };   // production : 5 000 / 10 s (#71), reprise à 0 (#145)
const TREE_PRICES = [5, 10, 20, 40, 80, 150, 300];        // arbres capacité / vitesse de la pioche (server/pickaxeCharges.js)

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? Number(args[i + 1]) : d; };
const RUNS = arg('--runs', 60);
const SEASONS = arg('--seasons', 4);

// Profils : mêmes que l'étude du 09/12 (rebalance-129-sim.js), plus « Sans série » (joue mais rate des jours).
const PROFILES = {
  occasionnel: { label: 'Occasionnel (2 × 6 min/j, 5 j/7)', activeMin: 12, cps: 5, idleMin: 0, idleCheckMin: 10, sessions: 2, days: [0, 1, 3, 4, 6], ad: false, chests: 'none' },
  casual:      { label: 'Casual quotidien (3 × 10 min/j)', activeMin: 30, cps: 6, idleMin: 0, idleCheckMin: 10, sessions: 3, days: ALL, ad: true, chests: 'none' },
  regulier:    { ...sim.PROFILES.regulier, label: 'Régulier (1 h/j + 1 h onglet)' },
  assidu:      { ...sim.PROFILES.assidu, label: 'Assidu (3 h/j + 4 h onglet)', chests: 'none', refill: true },
};

function rulesBase() {
  const r = sim.currentRules({ ...sim.PROD_CONFIG, chest_cost_simple: '800' });
  r.fragmentShop = false;   // suspendue en production (#69)
  return r;
}

const AD = (gems, coins = [0, 0, 0, 0]) => [{ coins: 800, gems: 0 }, { coins: 3_000, gems: 0 },
  ...gems.map((g, i) => ({ coins: coins[i], gems: g }))];

/** Barèmes étudiés (niveaux 1→6 ; 1 et 2 restent en pièces). AUCUN n'est appliqué au jeu. */
const VARIANTS = {
  actuel:    { label: 'Actuel : 4 / 8 / 18 / 35 💎 (65), remis à 0 chaque saison', rules: r => { r.autodigCosts = AD([4, 8, 18, 35]); } },
  courbe:    { label: 'A. Courbe réduite : 3 / 5 / 8 / 12 💎 (28), remis à 0', rules: r => { r.autodigCosts = AD([3, 5, 8, 12]); } },
  mixte:     { label: 'B. Mixte : 4 / 8 / 18 / 35 💎 OU 150 k / 400 k / 1 M / 2,5 M 🪙', rules: r => { r.autodigCosts = AD([4, 8, 18, 35]); r.autodigCoinAlt = [0, 0, 150_000, 400_000, 1_000_000, 2_500_000]; } },
  permanent: { label: 'C. Permanent : 4 / 8 / 18 / 35 💎, niveau conservé entre saisons', rules: r => { r.autodigCosts = AD([4, 8, 18, 35]); }, opts: { keepAutodig: true } },
  reco:      { label: 'D. Recommandé : 3 / 5 / 8 / 12 💎 OU 100 k / 300 k / 800 k / 2 M 🪙, remis à 0', rules: r => { r.autodigCosts = AD([3, 5, 8, 12]); r.autodigCoinAlt = [0, 0, 100_000, 300_000, 800_000, 2_000_000]; } },
};

function median(v) {
  const s = v.filter(x => x !== null && x !== undefined && Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const i = (s.length - 1) / 2;
  return (s[Math.floor(i)] + s[Math.ceil(i)]) / 2;
}
const f0 = v => (v === null || v === undefined || Number.isNaN(v) ? '—' : Math.round(v).toLocaleString('fr-FR'));
const f1 = v => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toLocaleString('fr-FR'));
const pc = v => (v === null || v === undefined ? '—' : `${Math.round(v * 100)} %`);
const sgn = v => (v === null || !Number.isFinite(v) ? '—' : `${v >= 0 ? '+' : ''}${(Math.round(v * 1000) / 10).toLocaleString('fr-FR')} %`);

/** Joue `SEASONS` saisons pour `runs` joueurs ; métriques [joueur][saison]. */
function play(profile, variant, extra = {}) {
  const rules = rulesBase();
  variant.rules?.(rules);
  const ch = profile.refill ? { ...CH, refillPct: 50 } : CH;
  return sim.simulatePlayers({ profile, rules, runs: RUNS, seasons: SEASONS, seed: 1219,
    options: { charges: ch, ...(variant.opts || {}), ...extra } });
}

const out = [];
const P = (...l) => out.push(...l);

// ── 1. Coûts cumulés par branche ─────────────────────────────────────────────
P('# Audit Auto-Dig et gemmes (#129, 19/12/2026) — annexe chiffrée', '',
  `Généré par \`node tools/balance/autodig-gems-129-sim.js --runs ${RUNS} --seasons ${SEASONS}\`. Lecture seule, aucune valeur du jeu modifiée.`, '',
  '## 1. Coûts cumulés par branche (barème publié v1 = code du jeu)', '');
const B = G.Balance;
const cum = a => a.reduce((acc, x) => { acc.push((acc.at(-1) ?? 0) + x); return acc; }, []);
P('| Branche | Remise à 0 | Niveaux | Coût total | Coût des 3 derniers niveaux | Effet au max |', '|---|---|---|---|---|---|');
P(`| ⛏ Pioche | chaque saison | 1→15 | ${f0(cum(B.PICKAXE).at(-1))} 🪙 | ${f0(B.PICKAXE.slice(-3).reduce((a, b) => a + b, 0))} 🪙 | 15 dégâts/clic |`);
P(`| 🍀 Chance | chaque saison | 0→12 | ${f0(cum(B.LUCK).at(-1))} 🪙 | ${f0(B.LUCK.slice(-3).reduce((a, b) => a + b, 0))} 🪙 | poids rares ×2,2 |`);
P(`| 🎒 Sac | chaque saison | 0→12 | ${f0(cum(B.BAG).at(-1))} 🪙 | ${f0(B.BAG.slice(-3).reduce((a, b) => a + b, 0))} 🪙 | pièces ×4,6 |`);
const adG = B.AUTODIG.map(c => c.gems), adC = B.AUTODIG.map(c => c.coins);
P(`| ⚙ Auto-Dig | chaque saison | 0→6 | ${f0(cum(adC).at(-1))} 🪙 + ${cum(adG).at(-1)} 💎 | ${adG.slice(-3).reduce((a, b) => a + b, 0)} 💎 | 6 dégâts/s (+ reliques, ≤ 20) |`);
P(`| 🔋 Capacité pioche | jamais | 0→7 | ${cum(TREE_PRICES).at(-1)} 💎 | ${TREE_PRICES.slice(-3).reduce((a, b) => a + b, 0)} 💎 | réserve ×15 |`);
P(`| ⚡ Vitesse pioche | jamais | 0→7 | ${cum(TREE_PRICES).at(-1)} 💎 | ${TREE_PRICES.slice(-3).reduce((a, b) => a + b, 0)} 💎 | recharge ×0,3 |`, '');
P('Auto-Dig niveau par niveau :', '', '| Niveau | Prix | Cumul 💎 | Dégâts/s ajoutés | 💎 par dégât/s |', '|---|---|---|---|---|');
let cg = 0;
B.AUTODIG.forEach((c, i) => { cg += c.gems; P(`| ${i}→${i + 1} | ${c.gems ? `${c.gems} 💎` : `${f0(c.coins)} 🪙`} | ${cg} | +1 | ${c.gems || '—'} |`); });
P('', 'Lecture : la pioche, la Chance et le Sac se paient en pièces, qui deviennent surabondantes en fin de saison ; l\'Auto-Dig 3→6 coûte 65 💎 **chaque semaine**, et le dernier niveau (35 💎) coûte 54 % du total pour +1 dégât/s.', '');

// ── 1 bis. Chance de gemme par bloc et blocs nécessaires ──────────────────────
P('## 1 bis. Gemmes par bloc selon la profondeur (calcul exact, catalogue publié)', '',
  '| Profondeur | 💎 par bloc (Chance 0) | 💎 par bloc (Chance 12) | Blocs pour 58 💎 (65 − série complète 7), Chance 12 | Blocs pour 21 💎 (barème D 28 − 7), Chance 12 |', '|---|---|---|---|---|');
for (const d of [35, 70, 120, 200, 300, 500, 700, 1000]) {
  const g = l => G.Blocks.blockOdds(d, l).filter(e => e.type.isGem).reduce((a, e) => a + e.p, 0);
  P(`| ${d} m | ${f1(g(0) * 100)} % | ${f1(g(12) * 100)} % | ${f0(58 / g(12))} | ${f0(21 / g(12))} |`);
}
P('', 'Lecture : au-delà de 120 m, un bloc donne une gemme environ 1 fois sur 18 avec la Chance au maximum. Maximiser l\'Auto-Dig chaque semaine demande ≈ 1 000 à 1 100 blocs au-delà de 120 m ; en bêta, les joueurs les plus actifs détruisent 250 à 500 blocs par semaine (classements S50–S51).', '');

// ── 2–3. Gains de gemmes et niveau d'Auto-Dig par profil (barème actuel) ─────
P('## 2. Gemmes gagnées et Auto-Dig atteint — barème actuel', '',
  `Nouveau joueur, ${SEASONS} saisons de 7 jours consécutives, ${RUNS} joueurs par profil (médianes). Les gemmes non dépensées passent à la saison suivante (plafond 100). Le joueur achète l\'Auto-Dig dès que ses gemmes suffisent (aucun autre achat en gemmes).`, '');
P('| Profil | Saison | 💎 gagnées (blocs / série / missions / objectif) | Profondeur max | Auto-Dig fin | Part des joueurs à 6 | Heure de jeu du niveau 6 | 💎 restantes |', '|---|---|---|---|---|---|---|---|');
const base = {};
for (const [k, prof] of Object.entries(PROFILES)) {
  base[k] = play(prof, VARIANTS.actuel);
  for (let s = 0; s < SEASONS; s++) {
    const col = base[k].map(l => l[s]);
    const med = f => median(col.map(f));
    const at6 = col.filter(m => m.levels.auto >= 6);
    P(`| ${prof.label} | S${s + 1} | ${f0(med(m => m.gemsEarned))} (${f0(med(m => m.gems.blocks))} / ${f0(med(m => m.gems.daily))} / ${f0(med(m => m.gems.missions))} / ${f0(med(m => m.gems.quest))}) | ${f0(med(m => m.maxDepth))} m | ${f0(med(m => m.levels.auto))} | ${pc(at6.length / col.length)} | ${at6.length ? `${f1(median(at6.map(m => m.autodigAt[5] ?? 0)))} h` : '—'} | ${f0(med(m => m.gemsBeforeCap - m.gemsLostCap))} |`);
  }
}
P('', 'Lecture : les gemmes viennent surtout des blocs de gemmes (rubis ≥ 35 m, émeraude ≥ 70 m, diamant ≥ 120 m, 1 💎 chacun ; saphir, améthyste et cristal n\'en donnent pas) et de la série quotidienne (7 💎/semaine si elle est complète). Les missions du simulateur suivent l\'ancien tirage du navigateur : en production, les missions graduées (#68) n\'ont versé **aucune** gemme du 08/12 au 19/12.', '');

// ── 4. Barèmes comparés ──────────────────────────────────────────────────────
P('## 3. Barèmes comparés (Auto-Dig 3→6)', '', 'Médianes ; « S1 » = première semaine d\'un nouveau joueur, « S4 » = quatrième semaine (gemmes reportées).', '');
P('| Barème | Profil | Part à 6 en S1 | Part à 6 en S4 | Heure du niveau 6 (S4) | Auto-Dig moyen sur la saison (S4) | 💎 restantes fin S4 | 💎 dépensées en Auto-Dig (S4) |', '|---|---|---|---|---|---|---|---|');
const res = {};
for (const [vk, v] of Object.entries(VARIANTS)) {
  res[vk] = {};
  for (const [k, prof] of Object.entries(PROFILES)) {
    const r = vk === 'actuel' ? base[k] : play(prof, v);
    res[vk][k] = r;
    const s1 = r.map(l => l[0]), sN = r.map(l => l[SEASONS - 1]);
    const at6 = sN.filter(m => m.levels.auto >= 6);
    // Niveau « moyen » de la saison : pondéré par le temps de jeu passé à chaque niveau
    const avgLvl = m => {
      const h = m.playedH || 1; let acc = 0;
      for (let l = 1; l <= 6; l++) { const t = m.autodigAt[l - 1]; if (m.levels.auto >= l) acc += (h - (t ?? 0)) / h; }
      return acc;
    };
    P(`| ${v.label} | ${prof.label.split(' (')[0]} | ${pc(s1.filter(m => m.levels.auto >= 6).length / s1.length)} | ${pc(at6.length / sN.length)} | ${at6.length ? `${f1(median(at6.map(m => m.autodigAt[5] ?? 0)))} h` : '—'} | ${f1(median(sN.map(avgLvl)))} | ${f0(median(sN.map(m => m.gemsBeforeCap - m.gemsLostCap)))} | ${f0(median(sN.map(m => m.gemsSpent)))} |`);
  }
}
P('', 'Lecture : « Heure du niveau 6 » = heures de jeu (actif + onglet ouvert) depuis le début de la saison. « 💎 restantes » = gemmes disponibles pour d\'autres usages (arbres de la pioche, futurs usages du village).', '');

// ── 5. Impact passif et classement ───────────────────────────────────────────
P('## 4. Effet de l\'Auto-Dig sur la production et le classement', '',
  'Même joueur, même graine : Auto-Dig plafonné à 2 (sans gemmes) contre Auto-Dig 6 offert dès le début (borne haute de l\'avantage). Le classement compte les blocs « à la main » (un bloc frappé à la main compte même si l\'Auto-Dig l\'a aidé, #118).', '');
P('| Profil | Blocs à la main (AD ≤ 2) | Blocs à la main (AD 6) | Écart classement | Profondeur (AD ≤ 2 → 6) | Pièces gagnées (AD ≤ 2 → 6) |', '|---|---|---|---|---|---|');
for (const [k, prof] of Object.entries(PROFILES)) {
  const no = play(prof, VARIANTS.actuel, { noGemAutodig: true }).map(l => l[0]);
  const free = play(prof, { rules: r => { r.autodigCosts = AD([0, 0, 0, 0]); } }).map(l => l[0]);
  const a = median(no.map(m => m.manualBlocks)), b = median(free.map(m => m.manualBlocks));
  const d0 = median(no.map(m => m.maxDepth)), d1 = median(free.map(m => m.maxDepth));
  const c0 = median(no.map(m => m.coinsEarned)), c1 = median(free.map(m => m.coinsEarned));
  P(`| ${prof.label} | ${f0(a)} | ${f0(b)} | ${sgn(b / a - 1)} | ${f0(d0)} → ${f0(d1)} m (${sgn(d1 / d0 - 1)}) | ${f0(c0)} → ${f0(c1)} (${sgn(c1 / c0 - 1)}) |`);
}
P('', 'Lecture : l\'Auto-Dig pèse surtout quand la pioche est émoussée (réserve vide : 1 dégât/coup) et quand l\'onglet reste ouvert sans cliquer ; il ne compte jamais seul pour le classement.', '');

const text = out.join('\n') + '\n';
const file = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
if (file) fs.writeFileSync(file, text);
process.stdout.write(text);
try { fs.unlinkSync(process.env.DB_FILE); } catch (_) { /* base temporaire absente */ }
for (const sfx of ['-wal', '-shm']) { try { fs.unlinkSync(process.env.DB_FILE + sfx); } catch (_) { /* rien */ } }
