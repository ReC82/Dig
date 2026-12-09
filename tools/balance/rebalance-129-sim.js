#!/usr/bin/env node
/**
 * rebalance-129-sim.js — étude de rééquilibrage avant VIP (#129, 09/12/2026). Lecture seule : rien n'est
 * appliqué au jeu, aucune base de production n'est ouverte.
 *
 * Réutilise le simulateur de saisons de #49/#71/#123 (economy-sim.js : vrai code du jeu, catalogue de
 * blocs publié, pioche à charges) et celui des collections (collection-drop-sim.js). Les crochets
 * facultatifs ajoutés à economy-sim.js pour cette étude (rules.costMult, rules.mineChestCoins,
 * rules.blockReward, rules.hpScale) sont inactifs par défaut : les résultats existants sont identiques.
 *
 * Sections :
 *   1. Rendement de référence par profondeur (calcul exact, sans hasard) : pièces moyennes d'un bloc
 *      ordinaire, PV moyens, pièces par PV, et le cas « bloc commun aux PV de gemme » (#32).
 *   2. État actuel par profil (saison de 7 jours, nouveau joueur) : profondeur, blocs au clic,
 *      pièces gagnées et restantes, heure de jeu où tout est au maximum.
 *   3. Réserve de la pioche : 500 / 750 / 1 000 / 2 500 / 5 000 coups (et variantes de recharge).
 *   4. Coûts progressifs des améliorations (multiplicateurs par arbre).
 *   5. Coffres de la mine indexés sur la progression saisonnière (équivalents blocs).
 *   6. Récompense liée à la résistance tirée (« 10 000 PV pour 640 pièces »).
 *   7. Collections hebdomadaires : série complète fin J2 (mardi) / J3 / J5 / J7 selon le barème.
 *   8. Combinaison recommandée (pioche inchangée + coûts ×3 + coffres indexés + prime de résistance).
 *
 * Lancer : node tools/balance/rebalance-129-sim.js [--runs 100] [--only 1,2,5]
 */

'use strict';

process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-rebalance-129-sim-${process.pid}.sqlite`;

const path = require('path');
const sim = require(path.join(__dirname, 'economy-sim.js'));

const G = sim.G;
const ALL = [0, 1, 2, 3, 4, 5, 6];
const BASE_CH = { capacity: 5000, regenS: 10, threshold: 0.1 };   // production depuis le 05/12 (#71)

/** Tables des coffres de la mine publiées en production (reward_table_versions v2 du 10/11, relevé 09/12). */
const PROD_MINED = {
  commun: [{ weight: 50, type: 'coins', min: 80, max: 180 }, { weight: 30, type: 'coins', min: 200, max: 400 }, { weight: 1, type: 'relics', amount: 1 }],
  rare:   [{ weight: 40, type: 'coins', min: 300, max: 600 }, { weight: 20, type: 'boost', mult: 2, minutes: 3 }, { weight: 2, type: 'relics', amount: 1 }],
  epique: [{ weight: 30, type: 'coins', min: 600, max: 1200 }, { weight: 25, type: 'boost', mult: 3, minutes: 5 }, { weight: 4, type: 'relics', amount: 2 }],
};

/** Règles de production : réglages admin du 09/12 + tables publiées, boutique de fragments suspendue (#69). */
function prodRules() {
  const r = sim.currentRules({ ...sim.PROD_CONFIG, chest_cost_simple: '800' });
  r.mineTables = structuredClone(PROD_MINED);
  r.fragmentShop = false;
  return r;
}

// Profils : priorité au jeu gratuit occasionnel (séances de 5 à 10 min, demande du 09/12).
const PROFILES = {
  occasionnel: { label: 'Occasionnel (2 × 6 min/j, 5 j/7)', activeMin: 12, cps: 5, idleMin: 0, idleCheckMin: 10, sessions: 2, days: [0, 1, 3, 4, 6], ad: false, chests: 'none' },
  casual:      { label: 'Casual quotidien (3 × 10 min/j, bonus pub)', activeMin: 30, cps: 6, idleMin: 0, idleCheckMin: 10, sessions: 3, days: ALL, ad: true, chests: 'none' },
  regulier:    { ...sim.PROFILES.regulier, label: 'Régulier (1 h/j + 1 h onglet, bonus pub)' },
  assidu:      { ...sim.PROFILES.assidu, label: 'Assidu (3 h/j + 4 h onglet, recharges en pièces)', chests: 'none', refill: true },
};
const BOT = { label: 'Bot nocturne (8 clics/s, 8 h, 7/7)', activeMin: 480, cps: 8, idleMin: 0, idleCheckMin: 10, sessions: 1, days: ALL, ad: false, chests: 'none', refill: true };

function median(v) {
  const s = v.filter(x => x !== null && x !== undefined && Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const i = (s.length - 1) / 2;
  return (s[Math.floor(i)] + s[Math.ceil(i)]) / 2;
}
const share = v => v.filter(x => x !== null && x !== undefined).length / v.length;

const f0 = v => (v === null || v === undefined || Number.isNaN(v) ? '—' : Math.round(v).toLocaleString('fr-FR'));
const f1 = v => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toLocaleString('fr-FR'));
const pc = v => (v === null || v === undefined ? '—' : `${Math.round(v * 100)} %`);
const sgn = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${v >= 0 ? '+' : ''}${(Math.round(v * 1000) / 10).toLocaleString('fr-FR')} %`);

/** Une saison (nouveau joueur) par profil et réglage ; médianes sur `runs` joueurs, mêmes graines. */
function season(profile, { rules = prodRules(), charges = BASE_CH, runs = 100, seed = 129 } = {}) {
  const ch = profile.refill ? { ...charges, refillPct: 50 } : charges;
  const res = sim.simulatePlayers({ profile, rules, runs, seed, options: { charges: ch } }).map(l => l[0]);
  const med = f => median(res.map(f));
  return {
    maxDepth: med(m => m.maxDepth),
    manualBlocks: med(m => m.manualBlocks),
    coinsEarned: med(m => m.coinsEarned),
    coinsEnd: med(m => m.coinsEnd),
    chestCoins: med(m => m.coins.mineChests),
    chestShare: med(m => (m.coinsEarned ? m.coins.mineChests / m.coinsEarned : 0)),
    maxedAt: med(m => m.maxedAt), maxedShare: share(res.map(m => m.maxedAt)),
    pickMaxAt: med(m => m.pickMaxAt), pickMaxShare: share(res.map(m => m.pickMaxAt)),
    pickEnd: med(m => m.levels.pick), bagEnd: med(m => m.levels.bag), luckEnd: med(m => m.levels.luck),
    playedH: med(m => m.playedH),
    fullShare: med(m => (m.hits ? (m.fullHits ?? 0) / m.hits : 1)),
    depletions: med(m => m.depletions ?? 0),
    refillCoins: med(m => m.refillCoins ?? 0),
  };
}

// ── 1. Rendement de référence par profondeur (exact) ─────────────────────────

const DEPTHS = [10, 25, 50, 100, 150, 200, 300, 400, 500];

/** Pièces moyennes (base, Chance 0, sans Sac ni boost) d'un bloc ordinaire (hors coffres) à `depth`. */
function refBlockValue(depth) {
  const odds = G.Blocks.blockOdds(depth, 0).filter(e => !e.type.isChest);
  const tot = odds.reduce((s, e) => s + e.p, 0);
  const e = odds.reduce((s, x) => s + x.p * x.type.reward, 0) / tot;
  return e * (1 + (depth - 1) * 0.05);
}
const _refCache = new Map();
function refValue(depth) {
  const d = Math.max(1, Math.floor(depth));
  if (!_refCache.has(d)) _refCache.set(d, refBlockValue(d));
  return _refCache.get(d);
}

function section1() {
  const out = ['## 1. Rendement de référence par profondeur (calcul exact, catalogue publié)', '',
    'Bloc ordinaire = hors coffres, Chance 0, sans Sac ni boost. PV et nature sont tirés séparément (#32) : un bloc commun peut porter les PV d\'une gemme.', '',
    '| Profondeur | Pièces moy. d\'un bloc (base) | ×4,6 (Sac 12) | PV moyens | Pièces / 100 PV | vs 25 m | P(bloc ≤ 10 pièces de base avec PV de minerai rare / gemme) |',
    '|---|---|---|---|---|---|---|'];
  let ref25 = null;
  for (const d of DEPTHS) {
    const odds = G.Blocks.blockOdds(d, 0);
    const pool = G.Blocks._pool(d, 1);
    const tw = pool.reduce((s, e) => s + e.w, 0);
    const hp = pool.reduce((s, e) => s + e.w / tw * e.type.hpBase, 0) * (1 + (d - 1) * 0.12);
    // coins/PV moyen sur blocs ordinaires (nature ⟂ PV)
    const v = refValue(d);
    const cph = v / hp * 100;
    if (d === 25) ref25 = cph;
    const cheap = odds.filter(e => !e.type.isChest && e.type.reward <= 10).reduce((s, e) => s + e.p, 0);
    const hard = pool.filter(e => e.type.hpBase >= 90).reduce((s, e) => s + e.w / tw, 0);
    out.push(`| ${d} m | ${f0(v)} | ${f0(v * 4.6)} | ${f0(hp)} | ${f1(cph)} | ${ref25 ? sgn(cph / ref25 - 1) : '—'} | ${pc(cheap * hard)} |`);
  }
  out.push('', 'Lecture : les PV croissent de +12 %/m et les pièces de +5 %/m, mais les blocs profonds (minerais de l\'étape B, gemmes) rapportent beaucoup plus : **en moyenne, 100 PV rapportent 2 à 3 fois plus à 300–500 m qu\'à 25 m**. Le cas observé (≈ 10 000 PV pour ≈ 640 pièces : une pierre tirée avec les PV d\'un diamant vers 230 m, Sac 12 et bonus ×2) est la variance voulue par #32 (nature et PV tirés séparément) : 3 à 5 % des blocs au-delà de 50 m.', '');
  out.push('### Recharges de la pioche : rentables dès ≈ 200–300 m', '',
    'Joueur équipé comme les joueurs observés (Pioche = min(15, 1 + prof/20), Sac = min(12, prof/25), sans relique). Prix actuel d\'une charge = 3 × (1 + 5 %/m).', '',
    '| Profondeur | Dégâts | Sac | Pièces par coup à pleine puissance | Prix d\'une charge | Rendement de la recharge |', '|---|---|---|---|---|---|');
  for (const d of [50, 100, 200, 300, 500]) {
    const pool = G.Blocks._pool(d, 1);
    const tw = pool.reduce((s, e) => s + e.w, 0);
    const hp = pool.reduce((s, e) => s + e.w / tw * e.type.hpBase, 0) * (1 + (d - 1) * 0.12);
    const dmg = Math.min(15, 1 + Math.floor(d / 20));
    const bag = Math.min(12, Math.floor(d / 25));
    const perHit = refValue(d) * (1 + bag * 0.3) / (hp / dmg);
    const price = 3 * (1 + (d - 1) * 0.05);
    out.push(`| ${d} m | ${dmg} | ${bag} | ${f1(perHit)} | ${f1(price)} | ×${f1(perHit / price)} |`);
  }
  out.push('', 'Au-delà de ≈ 200–300 m, une charge achetée rapporte autant ou plus de pièces qu\'elle n\'en coûte (×2 de plus pendant un bonus) : les pièces se transforment en blocs au clic, donc en classement, presque sans limite. Toute hausse des revenus en pièces profite d\'abord aux joueurs qui rechargent (assidus, bots).', '');
  return out.join('\n');
}

// ── 2. État actuel ─────────────────────────────────────────────────────────

function section2(runs) {
  const out = ['## 2. Situation actuelle par profil (saison de 7 jours, nouveau joueur, pioche 5 000 / 10 s)', '',
    '| Profil | Heures jouées | Profondeur | Blocs au clic | Pièces gagnées | Pièces restantes en fin de saison | Pioche niv. 15 (h ; part) | Tout au max (h ; part) | Pièces des coffres minés | Recharges payées |',
    '|---|---|---|---|---|---|---|---|---|---|'];
  for (const p of [...Object.values(PROFILES), BOT]) {
    const r = season(p, { runs });
    out.push(`| ${p.label} | ${f1(r.playedH)} | ${f0(r.maxDepth)} m | ${f0(r.manualBlocks)} | ${f0(r.coinsEarned)} | ${f0(r.coinsEnd)} | ${f1(r.pickMaxAt)} ; ${pc(r.pickMaxShare)} | ${f1(r.maxedAt)} ; ${pc(r.maxedShare)} | ${pc(r.chestShare)} | ${f0(r.refillCoins)} |`);
  }
  out.push('');
  return out.join('\n');
}

// ── 3. Réserve de la pioche ──────────────────────────────────────────────────

const RESERVES = {
  'Actuel 5 000 / 10 s': BASE_CH,
  '2 500 / 10 s': { ...BASE_CH, capacity: 2500 },
  '1 000 / 10 s': { ...BASE_CH, capacity: 1000 },
  '750 / 10 s': { ...BASE_CH, capacity: 750 },
  '500 / 10 s': { ...BASE_CH, capacity: 500 },
  '1 000 / 3 s (même débit/jour ×3,3)': { ...BASE_CH, capacity: 1000, regenS: 3 },
  '500 / 1,5 s': { ...BASE_CH, capacity: 500, regenS: 1.5 },
};

function section3(runs) {
  const out = ['## 3. Réserve de la pioche réduite (hypothèses 500 / 750 / 1 000)', '',
    'Mesure : blocs détruits au clic (classement #73) et part des coups à pleine puissance. Recharge en pièces : seulement pour l\'assidu et le bot (50 % à chaque panne), comme les joueurs observés.', ''];
  for (const p of [...Object.values(PROFILES), BOT]) {
    out.push(`#### ${p.label}`, '', '| Réserve | Blocs au clic | Écart | Profondeur | Coups à pleine puissance | Pannes / saison | Pièces en recharges |', '|---|---|---|---|---|---|---|');
    let ref = null;
    for (const [k, c] of Object.entries(RESERVES)) {
      const r = season(p, { runs, charges: c });
      if (ref === null) ref = r.manualBlocks;
      out.push(`| ${k} | ${f0(r.manualBlocks)} | ${sgn(ref ? r.manualBlocks / ref - 1 : null)} | ${f0(r.maxDepth)} m | ${pc(r.fullShare)} | ${f0(r.depletions)} | ${f0(r.refillCoins)} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

// ── 4. Coûts progressifs des améliorations ──────────────────────────────────

const COSTS = {
  'Actuel': null,
  '×2 partout': { pick: 2, bag: 2, luck: 2 },
  '×3 partout': { pick: 3, bag: 3, luck: 3 },
  'Pioche ×4, Sac ×3, Chance ×2': { pick: 4, bag: 3, luck: 2 },
  '×5 partout': { pick: 5, bag: 5, luck: 5 },
  'Niveaux hauts ×5 (Pioche 10→11 et +, Sac/Chance 8→9 et +)': { late: { from: { pick: 9, bag: 8, luck: 8 }, mult: 5 } },
  'Niveaux hauts ×10 (Pioche 10→11 et +, Sac/Chance 8→9 et +)': { late: { from: { pick: 9, bag: 8, luck: 8 }, mult: 10 } },
};

function section4(runs) {
  const out = ['## 4. Coûts progressifs des améliorations en pièces (Pioche, Sac, Chance)', '',
    'Multiplicateur appliqué au barème actuel (≈ 1,95 M + 0,62 M + 0,52 M = 3,1 M pièces pour tout acheter). Équivalent admin : `upgrade_cost_multiplier` (global) ou nouveau barème par arbre.', ''];
  for (const p of Object.values(PROFILES)) {
    out.push(`#### ${p.label}`, '', '| Coûts | Profondeur | Blocs au clic | Écart classement | Pioche finale | Sac / Chance | Pioche 15 (h ; part) | Tout au max (h ; part) | Pièces restantes |', '|---|---|---|---|---|---|---|---|---|');
    let ref = null;
    for (const [k, cm] of Object.entries(COSTS)) {
      const rules = prodRules();
      if (cm) rules.costMult = cm;
      const r = season(p, { runs, rules });
      if (ref === null) ref = r.manualBlocks;
      out.push(`| ${k} | ${f0(r.maxDepth)} m | ${f0(r.manualBlocks)} | ${sgn(ref ? r.manualBlocks / ref - 1 : null)} | ${f0(r.pickEnd)} | ${f0(r.bagEnd)} / ${f0(r.luckEnd)} | ${f1(r.pickMaxAt)} ; ${pc(r.pickMaxShare)} | ${f1(r.maxedAt)} ; ${pc(r.maxedShare)} | ${f0(r.coinsEnd)} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

// ── 5. Coffres de la mine indexés sur la progression ─────────────────────────

/**
 * Pièces d'un coffre miné = tirage uniforme dans [eqMin, eqMax] blocs de référence × valeur de référence
 * du PALIER de profondeur maximale de la saison (25 m, jamais le bloc courant ni le solde) × multiplicateur
 * de pièces du joueur (Sac + Cœur doré) appliqué une seule fois, sans boost ni bonus du jour ;
 * plancher = minimum actuel de la ligne (personne ne gagne moins qu'aujourd'hui), plafond `cap`.
 */
const CHEST_EQ = {
  'Proposé : caisse 3–6, bois 5–10, fer 10–20': { commun: [3, 6], rare: [5, 10], epique: [10, 20] },
  'Généreux : caisse 5–10, bois 10–20, fer 25–50': { commun: [5, 10], rare: [10, 20], epique: [25, 50] },
};
const CHEST_CAP = 250_000;
const BAND = 25;

function dynamicChest(eq, { cap = CHEST_CAP, band = BAND } = {}) {
  return ({ row, rarity, refDepth, rewardMult, random }) => {
    const [a, b] = eq[rarity] ?? eq.commun;
    const d = Math.max(1, Math.floor(refDepth / band) * band);
    const k = a + random() * (b - a);
    const v = Math.round(k * refValue(d) * rewardMult);
    return Math.min(cap, Math.max(row.min, v));
  };
}

function chestExample(eq, depth, bag) {
  const mult = 1 + bag * 0.3;
  const d = Math.max(1, Math.floor(depth / BAND) * BAND);
  return Object.fromEntries(Object.entries(eq).map(([k, [a, b]]) => [k,
    [Math.min(CHEST_CAP, Math.max(PROD_MINED[k][0].min, Math.round(a * refValue(d) * mult))), Math.min(CHEST_CAP, Math.round(b * refValue(d) * mult))]]));
}

function section5(runs) {
  const out = ['## 5. Coffres de la mine : pièces indexées sur la progression saisonnière', '',
    `Formule : pièces = U(min, max) blocs de référence × valeur moyenne d'un bloc ordinaire au palier de ${BAND} m de la **profondeur maximale de la saison** × (Sac + Cœur doré) une seule fois ; plancher = minimum actuel, plafond ${f0(CHEST_CAP)}. Jamais selon le solde, jamais × boost ni bonus du jour. Seules les lignes « pièces » changent (boosts et fragments : poids inchangés).`, '',
    '### Exemples (fourchette en pièces)', '',
    '| Barème | Profondeur · Sac | Vieille caisse | Coffre en bois | Coffre en fer |', '|---|---|---|---|---|'];
  out.push(`| Actuel (v2 publiée) | toutes | 80–400 | 300–600 | 600–1 200 |`);
  for (const [k, eq] of Object.entries(CHEST_EQ)) {
    for (const [d, bag] of [[25, 3], [100, 8], [200, 12], [300, 12], [500, 12]]) {
      const e = chestExample(eq, d, bag);
      out.push(`| ${k.split(' :')[0]} | ${d} m · Sac ${bag} | ${f0(e.commun[0])}–${f0(e.commun[1])} | ${f0(e.rare[0])}–${f0(e.rare[1])} | ${f0(e.epique[0])}–${f0(e.epique[1])} |`);
    }
  }
  out.push('', '### Effet sur une saison (médianes)', '');
  for (const p of Object.values(PROFILES)) {
    out.push(`#### ${p.label}`, '', '| Coffres | Pièces gagnées | Inflation | Part des coffres minés | Profondeur | Blocs au clic | Tout au max (h ; part) | Pièces restantes |', '|---|---|---|---|---|---|---|---|');
    let ref = null;
    const variants = { 'Actuel': null, ...CHEST_EQ };
    for (const [k, eq] of Object.entries(variants)) {
      const rules = prodRules();
      if (eq) rules.mineChestCoins = dynamicChest(eq);
      const r = season(p, { runs, rules });
      if (ref === null) ref = r.coinsEarned;
      out.push(`| ${k.split(' :')[0]} | ${f0(r.coinsEarned)} | ${sgn(r.coinsEarned / ref - 1)} | ${pc(r.chestShare)} | ${f0(r.maxDepth)} m | ${f0(r.manualBlocks)} | ${f1(r.maxedAt)} ; ${pc(r.maxedShare)} | ${f0(r.coinsEnd)} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

// ── 6. Prime de résistance ───────────────────────────────────────────────────

/** Récompense de base = max(nature, α × récompense du type qui a donné les PV) : un bloc « dur » rapporte au moins α de son équivalent. */
const hpBonus = alpha => (type, hpType) => Math.max(type.reward, alpha * hpType.reward);

function section6(runs) {
  const out = ['## 6. Bloc « dur mais pauvre » : prime de résistance', '',
    'Récompense de base = max(récompense de la nature, α × récompense du bloc dont les PV ont été tirés). La nature (et donc la Chance) reste le seul tirage qui décide de l\'apparence, des gemmes et des coffres ; les PV ne changent pas (aucun effet sur la descente).', '',
    '| Profil | Réglage | Pièces gagnées | Inflation | Profondeur | Tout au max (h) |', '|---|---|---|---|---|---|'];
  for (const p of Object.values(PROFILES)) {
    let ref = null;
    for (const [k, fn] of Object.entries({ 'Actuel': null, 'α = 0,5': hpBonus(0.5), 'α = 1 (récompense = la plus haute des deux)': hpBonus(1) })) {
      const rules = prodRules();
      if (fn) rules.blockReward = fn;
      const r = season(p, { runs, rules });
      if (ref === null) ref = r.coinsEarned;
      out.push(`| ${p.label} | ${k} | ${f0(r.coinsEarned)} | ${sgn(r.coinsEarned / ref - 1)} | ${f0(r.maxDepth)} m | ${f1(r.maxedAt)} |`);
    }
  }
  out.push('');
  return out.join('\n');
}

// ── 7. Collections hebdomadaires ─────────────────────────────────────────────

function section7(runs) {
  const csim = require(path.join(__dirname, 'collection-drop-sim.js'));
  const it = (id, rarity, from, minDepth, chance, pityStep) => ({ id, rarity, from, minDepth, chance, ...(pityStep ? { pityStep } : {}) });
  const SC = {
    ACTUEL: { label: 'Barème publié S50 (communs 4 %, peu communs 2 %, rare 2 % + 0,1 pt, légendaire 3 % + 0,3 pt)', items: [
      it('caillou', 'legendaire', ['gemme'], 100, 0.03, 0.003), it('lumignon', 'commun', ['terre', 'pierre'], 5, 0.04), it('de1', 'peu-commun', ['pierre', 'minerai'], 20, 0.02),
      it('meche', 'rare', ['minerai'], 40, 0.02, 0.001), it('chauve', 'commun', ['terre', 'pierre'], 5, 0.04), it('de2', 'peu-commun', ['pierre', 'minerai'], 20, 0.02),
      it('couronne', 'peu-commun', ['pierre', 'minerai'], 20, 0.02)] },
    MODERE: { label: 'Modéré (communs 2 %, peu communs 1 % dès 30 m, rare 0,8 % + 0,05 pt dès 60 m, légendaire 1,5 % + 0,1 pt dès 100 m)', items: [
      it('caillou', 'legendaire', ['gemme'], 100, 0.015, 0.001), it('lumignon', 'commun', ['terre', 'pierre'], 5, 0.02), it('de1', 'peu-commun', ['pierre', 'minerai'], 30, 0.01),
      it('meche', 'rare', ['minerai'], 60, 0.008, 0.0005), it('chauve', 'commun', ['terre', 'pierre'], 5, 0.02), it('de2', 'peu-commun', ['pierre', 'minerai'], 30, 0.01),
      it('couronne', 'peu-commun', ['pierre', 'minerai'], 30, 0.01)] },
    ACTUEL_2J: { label: 'Barème publié + quota 2 objets par jour écoulé (cumulatif : 2 lundi, 4 mardi… rattrapage possible)', maxPerDay: 2, items: null },
    MODERE_2J: { label: 'Modéré + quota 2 objets par jour écoulé (cumulatif)', maxPerDay: 2, items: null },
    DUR: { label: 'Dur (communs 1,5 %, peu communs 0,6 % dès 40 m, rare 0,4 % + 0,02 pt dès 80 m, légendaire 0,6 % + 0,04 pt dès 150 m)', items: [
      it('caillou', 'legendaire', ['gemme'], 150, 0.006, 0.0004), it('lumignon', 'commun', ['terre', 'pierre'], 5, 0.015), it('de1', 'peu-commun', ['pierre', 'minerai'], 40, 0.006),
      it('meche', 'rare', ['minerai'], 80, 0.004, 0.0002), it('chauve', 'commun', ['terre', 'pierre'], 5, 0.015), it('de2', 'peu-commun', ['pierre', 'minerai'], 40, 0.006),
      it('couronne', 'peu-commun', ['pierre', 'minerai'], 40, 0.006)] },
  };
  SC.ACTUEL_2J.items = SC.ACTUEL.items;
  SC.MODERE_2J.items = SC.MODERE.items;
  const keys = Object.keys(SC);
  const out = ['## 7. Collection de la semaine : à quel moment la série est-elle complète ?', '',
    'Moteur de #39 (collection-drop-sim.js), saison 1 = compte neuf, saison 4 = joueur installé. La série démarre le lundi (J1) : « fin J2 » = mardi soir.', ''];
  for (const k of keys) out.push(`- **${k}** : ${SC[k].label}`);
  out.push('', '| Profil | Saison | Barème | 7/7 fin J2 (mardi) | fin J3 | fin J5 | fin J7 | Légendaire en 7 j |', '|---|---|---|---|---|---|---|---|');
  for (const [pid, seasons] of [['debutant', [0, 3]], ['entrant', [0]], ['regulier', [0, 3]], ['assidu', [0, 3]]]) {
    for (const s of seasons) {
      const res = csim.run(keys, csim.PROFILES[pid], { runs, season: s, scales: SC });
      for (const k of keys) {
        const r = res[k];
        out.push(`| ${csim.PROFILES[pid].label} | ${s + 1} | ${k} | ${pc(r.byDay[1])} | ${pc(r.byDay[2])} | ${pc(r.byDay[4])} | ${pc(r.all)} | ${pc(r.found.caillou)} |`);
      }
    }
  }
  out.push('');
  return out.join('\n');
}

// ── 8. Combinaison recommandée ───────────────────────────────────────────────

const LATE5 = { late: { from: { pick: 9, bag: 8, luck: 8 }, mult: 5 } };

function section8(runs) {
  const combos = {
    'Actuel': () => prodRules(),
    'Niveaux hauts ×5': () => Object.assign(prodRules(), { costMult: LATE5 }),
    'Niveaux hauts ×5 + coffres indexés (proposé)': () => Object.assign(prodRules(), { costMult: LATE5, mineChestCoins: dynamicChest(CHEST_EQ['Proposé : caisse 3–6, bois 5–10, fer 10–20']) }),
    'Niveaux hauts ×5 + coffres indexés + prime α 0,5': () => Object.assign(prodRules(), { costMult: LATE5, mineChestCoins: dynamicChest(CHEST_EQ['Proposé : caisse 3–6, bois 5–10, fer 10–20']), blockReward: hpBonus(0.5) }),
  };
  const out = ['## 8. Combinaison recommandée (pioche 5 000 / 10 s inchangée)', '',
    '| Profil | Combinaison | Profondeur | Blocs au clic | Écart classement | Pièces gagnées | Pioche finale | Tout au max (h ; part) | Pièces restantes | Part coffres |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const p of [...Object.values(PROFILES), BOT]) {
    let ref = null;
    for (const [k, mk] of Object.entries(combos)) {
      const r = season(p, { runs, rules: mk() });
      if (ref === null) ref = r.manualBlocks;
      out.push(`| ${p.label} | ${k} | ${f0(r.maxDepth)} m | ${f0(r.manualBlocks)} | ${sgn(r.manualBlocks / ref - 1)} | ${f0(r.coinsEarned)} | ${f0(r.pickEnd)} | ${f1(r.maxedAt)} ; ${pc(r.maxedShare)} | ${f0(r.coinsEnd)} | ${pc(r.chestShare)} |`);
    }
  }
  out.push('');
  return out.join('\n');
}

const SECTIONS = { 1: () => section1(), 2: section2, 3: section3, 4: section4, 5: section5, 6: section6, 7: section7, 8: section8 };

module.exports = { PROFILES, BOT, PROD_MINED, prodRules, season, refValue, dynamicChest, chestExample, hpBonus, CHEST_EQ, SECTIONS };

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--runs');
  const runs = i >= 0 ? Number(args[i + 1]) : 100;
  const j = args.indexOf('--only');
  const only = j >= 0 ? args[j + 1].split(',').map(Number) : Object.keys(SECTIONS).map(Number);
  console.log(`# Simulations #129 — rééquilibrage avant VIP (${runs} joueurs par cas)\n`);
  for (const k of only) {
    const t0 = Date.now();
    console.log(SECTIONS[k](runs));
    console.error(`section ${k} : ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  try { require('fs').rmSync(process.env.DB_FILE, { force: true }); } catch { /* base temporaire */ }
}
