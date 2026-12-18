#!/usr/bin/env node
/**
 * chest-audit-147.js — audit économique des coffres et cadrage du loot de consommables rares (#147, 18/12/2026).
 * ÉTUDE EN LECTURE SEULE : rien n'est appliqué au jeu, aucune base n'est ouverte, aucune valeur n'est modifiée.
 *
 * Complète l'étude #129 (rebalance-129-sim.js : valeur de référence d'un bloc, coffres de la mine indexés) avec :
 *   1. Exemple réel « coffre de 154 pièces pour ~4 M » reproduit avec le code du jeu.
 *   2. Valeur exacte d'un coffre par profil (débutant / intermédiaire / avancé / max) et par option de calcul
 *      des pièces : actuel, multiplicateur complet, multiplicateur permanent, multiplicateur partiel (½),
 *      barème indexé #129, barème indexé par coffre sans multiplicateur — en pièces, en « blocs équivalents » et
 *      en inflation à l'état stable (pièces / 100 blocs).
 *   3. Saison simulée (vrai code, catalogue publié, pioche à charges) : inflation et part des coffres par option.
 *   4. Coffres de la boutique : rendement actuel (tables v2 publiées) et indexation prix + pièces.
 *   5. Runes (#144) et bombes (#146) dans les coffres : tables proposées à probabilités infimes, valeur attendue
 *      au prix boutique, nombre attendu par saison, garde-fou « valeur rendue < 80 % du prix ».
 *
 * Lancer : node tools/balance/chest-audit-147.js [--runs 40] [--only 1,2,5]
 */

'use strict';

const os   = require('os');
const path = require('path');

process.env.DB_FILE = process.env.DB_FILE || path.join(os.tmpdir(), `dig-chest-audit-147-${process.pid}.sqlite`);

const sim = require(path.join(__dirname, 'economy-sim.js'));
const R   = require(path.join(__dirname, 'rebalance-129-sim.js'));

const G = sim.G;

// ── Relevés de production (lecture seule d'une copie de la base, 18/12/2026 ; agrégats anonymes) ─────────────

/** Tables publiées : reward_table_versions v2 du 10/11 (« équilibrage frag »), inchangées depuis. */
const PROD_MINED = R.PROD_MINED;
const PROD_SHOP = {
  simple:  { cost: 800,    maxPerSeason: null, table: [
    { weight: 63.38, type: 'coins', min: 500, max: 600 }, { weight: 1.41, type: 'relics', amount: 1 },
    { weight: 21.13, type: 'boost', mult: 2, minutes: 5 }, { weight: 14.08, type: 'coins', min: 2000, max: 3500, jackpot: true }] },
  rare:    { cost: 15_000, maxPerSeason: null, table: [
    { weight: 40, type: 'coins', min: 5000, max: 9000 }, { weight: 10, type: 'relics', amount: 1 },
    { weight: 8, type: 'boost', mult: 2, minutes: 15 }, { weight: 8, type: 'collection', amount: 1 },
    { weight: 2, type: 'coins', min: 15000, max: 25000, jackpot: true }] },
  antique: { cost: 80_000, maxPerSeason: 5, table: [
    { weight: 30, type: 'coins', min: 25000, max: 40000 }, { weight: 25, type: 'relics', amount: 1 },
    { weight: 18, type: 'relics', amount: 2 }, { weight: 10, type: 'boost', mult: 3, minutes: 20 },
    { weight: 12, type: 'collection', amount: 1 }, { weight: 1, type: 'coins', min: 100000, max: 150000, jackpot: true }] },
};

/** Prix réels des bombes (#146, bomb_settings vide = barème) et des runes (#144, courbe 4472 × √récompense × rareté). */
const BOMB_PRICES = { petard_terre: 5_000, bombe_roche: 25_000, charge_minerai: 150_000, charge_gemmes: 600_000 };   // ×10 le 18/12 (#146)
const RUNE_PRICES = {
  commun:       { terre_meuble: 4_500, argile: 6_300, pierre: 10_000, gres: 13_000 },
  'peu-commun': { granite: 27_000, charbon: 31_000, minerai_fer: 47_000, quartz: 56_000, obsidienne: 42_000 },
  rare:         { minerai_or: 140_000, minerai_argent: 220_000, minerai_platine: 310_000 },
};
const avg = o => { const v = Object.values(o); return v.reduce((s, x) => s + x, 0) / v.length; };
/** Valeur d'une rune tirée au hasard dans un palier de rareté (moyenne des prix boutique du palier). */
const RUNE_TIER_VALUE = Object.fromEntries(Object.entries(RUNE_PRICES).map(([k, o]) => [k, avg(o)]));

// ── Profils (dérivés des 5 sauvegardes actives des 14 derniers jours, arrondis, anonymes) ──────────────────────

const PROFILES = {
  debutant:      { label: 'Débutant',       depth: 10,  bag: 0,  luck: 0,  gh: 0 },
  intermediaire: { label: 'Intermédiaire',  depth: 75,  bag: 6,  luck: 6,  gh: 0 },
  avance:        { label: 'Avancé',         depth: 250, bag: 10, luck: 10, gh: 0 },
  max:           { label: 'Max réel',       depth: 600, bag: 12, luck: 12, gh: 2 },
  maxTheo:       { label: 'Max théorique',  depth: 600, bag: 12, luck: 12, gh: 5 },
};
const GH = [0, 0.15, 0.30, 0.50, 0.75, 1.00];   // Cœur d'or (relics.js, catalogue publié v2)

/** Multiplicateur permanent de pièces du joueur : Sac × Cœur d'or × réglage admin (= 1 en production). */
const permMult = p => (1 + p.bag * 0.3) * (1 + GH[p.gh]);

// ── Valeurs exactes (aucun hasard) ──────────────────────────────────────────────────────────────────────────

/** Probabilités des natures à `depth` / Chance `luck` (moteur du jeu), séparées en coffres et blocs ordinaires. */
function oddsSplit(depth, luck) {
  const odds = G.Blocks.blockOdds(depth, luck);
  const tot = odds.reduce((s, e) => s + e.p, 0);
  const chest = { commun: 0, rare: 0, epique: 0 };
  let ordP = 0, ordE = 0;
  for (const e of odds) {
    const p = e.p / tot;
    if (e.type.isChest) chest[e.type.rarityKey] += p;
    else { ordP += p; ordE += p * e.type.reward; }
  }
  const scale = 1 + (depth - 1) * 0.05;   // blocks.js : pièces × (1 + 0,05 × (prof − 1))
  return { chest, chestP: chest.commun + chest.rare + chest.epique, ordP, blockBase: ordP ? (ordE / ordP) * scale : 0 };
}

const BAND = 25, CAP = 250_000;
const EQ_129 = { commun: [3, 6], rare: [5, 10], epique: [10, 20] };
/** Option recommandée : indexé modéré (les coffres sont ≈ 9 % des blocs : 3–20 blocs coûtent +26 à +35 % d'inflation). */
const EQ_MOD = { commun: [1, 2], rare: [2, 4], epique: [4, 8] };
/** Option « barème par coffre sans multiplicateur » : équivalents ×3 (≈ Sac 7) pour un montant identique pour tous. */
const EQ_FLAT = { commun: [9, 18], rare: [15, 30], epique: [30, 60] };

/**
 * Pièces moyennes d'une ligne « pièces » d'un coffre miné selon l'option.
 * `boost` = multiplicateur temporaire actif (boost de coffre / pub / gemmes), `day` = bonus du jour (#68).
 */
function rowCoins(option, row, rarity, p, { boost = 1, day = 1 } = {}) {
  const mean = (row.min + row.max) / 2;
  const M = permMult(p);
  const palier = Math.max(1, Math.floor(p.depth / BAND) * BAND);
  const idx = (eq, mult) => {
    const [a, b] = eq[rarity];
    // Plancher = tirage ACTUEL avec le même nombre aléatoire u : min(CAP, max(min + u·(max−min), (a + u·(b−a)) × Réf × mult)),
    // donc personne ne reçoit jamais moins qu'aujourd'hui. Moyenne exacte approchée par 400 points (pas d'aléa).
    let s = 0; const n = 400;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      s += Math.min(CAP, Math.max(row.min + u * (row.max - row.min), (a + (b - a) * u) * R.refValue(palier) * mult));
    }
    return s / n;
  };
  switch (option) {
    case 'actuel':   return mean;
    case 'complet':  return mean * M * boost * day;
    case 'permanent': return mean * M;
    case 'partiel':  return mean * (1 + (M - 1) / 2);
    case 'indexe':   return idx(EQ_129, M);
    case 'modere':   return idx(EQ_MOD, M);
    case 'parCoffre': return idx(EQ_FLAT, 1);
    default: throw new Error(`option inconnue ${option}`);
  }
}

/** Espérance en pièces d'un coffre miné (lignes non « pièces » : 0 pièce, poids inchangés). */
function chestCoinsEV(option, rarity, p, ctx) {
  const t = PROD_MINED[rarity];
  const tot = t.reduce((s, r) => s + r.weight, 0);
  return t.reduce((s, r) => s + (r.type === 'coins' ? r.weight * rowCoins(option, r, rarity, p, ctx) : 0), 0) / tot;
}

/** Pièces pour 100 blocs à l'état stable (profondeur et Chance du profil, sans boost) et part des coffres. */
function per100(option, p) {
  const o = oddsSplit(p.depth, p.luck);
  const blocks = 100 * o.ordP * o.blockBase * permMult(p);
  const chests = 100 * ['commun', 'rare', 'epique'].reduce((s, k) => s + o.chest[k] * chestCoinsEV(option, k, p), 0);
  return { blocks, chests, total: blocks + chests, share: chests / (blocks + chests) };
}

const OPTIONS = {
  actuel:    'A. Actuel (montants fixes)',
  complet:   'B. Multiplicateur complet (Sac × Cœur × boost × bonus du jour ; ici sans boost actif)',
  permanent: 'C. Multiplicateur permanent (Sac × Cœur)',
  partiel:   'C½. Multiplicateur partiel (moitié du bonus permanent)',
  indexe:    'D. Indexé #129 (3–6 / 5–10 / 10–20 blocs × Sac × Cœur)',
  modere:    'D′. Indexé modéré (1–2 / 2–4 / 4–8 blocs × Sac × Cœur)',
  parCoffre: 'E. Barème par coffre et palier, sans multiplicateur (9–18 / 15–30 / 30–60 blocs)',
};

// ── Coffres de la boutique ────────────────────────────────────────────────────────────────────────────────────

/** Espérance d'un coffre de boutique : pièces, fragments, et part du prix rendue en pièces. */
function shopEV(table, cost, factor = 1) {
  const tot = table.reduce((s, r) => s + r.weight, 0);
  let coins = 0, frags = 0, boostMin = 0;
  for (const r of table) {
    const w = r.weight / tot;
    if (r.type === 'coins') coins += w * (r.min + r.max) / 2 * factor;
    else if (r.type === 'relics') frags += w * r.amount;
    else if (r.type === 'boost') boostMin += w * r.minutes;
  }
  return { coins, frags, boostMin, ratio: coins / (cost * factor) };
}

/**
 * Facteur d'indexation proposé pour la boutique : valeur d'un bloc de référence du joueur (Réf(palier) × Sac × Cœur)
 * divisée par celle d'un joueur de départ (25 m, Sac 3), au moins 1 : le prix garde le même nombre de « blocs ».
 */
const SHOP_BASE = { depth: 25, bag: 3, gh: 0 };
function shopFactor(p) {
  const palier = Math.max(BAND, Math.floor(p.depth / BAND) * BAND);
  return Math.max(1, (R.refValue(palier) * permMult(p)) / (R.refValue(SHOP_BASE.depth) * permMult(SHOP_BASE)));
}

// ── Runes et bombes dans les coffres (proposition, rien d'activé) ───────────────────────────────────────────────

/**
 * Lignes ajoutées par coffre. Probabilités en % ; leur poids est PRIS sur la ligne « pièces » principale (la plus
 * fréquente) : fragments, boosts, objets de collection et gros lots gardent exactement leur probabilité.
 * Mine : tirage aujourd'hui dans le navigateur ⇒ ces lignes exigent une réclamation serveur (phase 2).
 */
const LOOT = {
  mined: {
    commun: [{ kind: 'bomb', item: 'petard_terre', pct: 0.5 }],
    rare:   [{ kind: 'bomb', item: 'petard_terre', pct: 1 }, { kind: 'bomb', item: 'bombe_roche', pct: 0.3 },
             { kind: 'rune', tier: 'commun', pct: 0.2 }],
    epique: [{ kind: 'bomb', item: 'bombe_roche', pct: 1 }, { kind: 'bomb', item: 'charge_minerai', pct: 0.3 },
             { kind: 'rune', tier: 'peu-commun', pct: 0.2 }, { kind: 'bomb', item: 'charge_gemmes', pct: 0.05 }],
  },
  shop: {
    simple:  [{ kind: 'bomb', item: 'petard_terre', pct: 0.5 }, { kind: 'bomb', item: 'bombe_roche', pct: 0.1 }],   // ÷2 le 18/12 : bombes ×10 (#146), valeur < prix
    rare:    [{ kind: 'bomb', item: 'bombe_roche', pct: 1 }, { kind: 'bomb', item: 'charge_minerai', pct: 0.3 },
              { kind: 'rune', tier: 'commun', pct: 0.3 }],
    antique: [{ kind: 'bomb', item: 'charge_minerai', pct: 1 }, { kind: 'rune', tier: 'peu-commun', pct: 0.5 },
              { kind: 'bomb', item: 'charge_gemmes', pct: 0.2 }, { kind: 'rune', tier: 'rare', pct: 0.1 }],
  },
};
const lootValue = l => (l.kind === 'bomb' ? BOMB_PRICES[l.item] : RUNE_TIER_VALUE[l.tier]);

/** Table complétée : les lignes consommables prennent leur poids sur la ligne « pièces » la plus fréquente. */
function withLoot(table, loot) {
  const tot = table.reduce((s, r) => s + r.weight, 0);
  const out = table.map(r => ({ ...r }));
  const main = out.filter(r => r.type === 'coins' && !r.jackpot).sort((a, b) => b.weight - a.weight)[0];
  for (const l of loot) {
    const w = tot * l.pct / 100;
    if (!main || main.weight - w <= 0) throw new Error('ligne pièces insuffisante pour le loot');
    main.weight -= w;
    out.push(l.kind === 'bomb' ? { weight: w, type: 'bomb', item: l.item, qty: 1 } : { weight: w, type: 'rune', tier: l.tier, qty: 1 });
  }
  return out;
}

/** Valeur attendue d'un coffre (pièces + consommables au prix boutique) avant/après loot. */
function lootAudit(table, loot, coinsOf = r => (r.min + r.max) / 2) {
  const tot = table.reduce((s, r) => s + r.weight, 0);
  const ev = t => t.reduce((s, r) => s + r.weight / tot * (r.type === 'coins' ? coinsOf(r) : 0), 0);
  const t2 = withLoot(table, loot);
  const coinsBefore = ev(table), coinsAfter = ev(t2);
  const consum = loot.reduce((s, l) => s + l.pct / 100 * lootValue(l), 0);
  const pAny = 1 - loot.reduce((s, l) => s * (1 - l.pct / 100), 1);
  return { coinsBefore, coinsAfter, consum, totalAfter: coinsAfter + consum, pAny, table: t2 };
}

// ── Formatage ───────────────────────────────────────────────────────────────────────────────────────────────

const f0 = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : Math.round(v).toLocaleString('fr-FR'));
const f1 = v => (!Number.isFinite(v) ? '—' : (Math.round(v * 10) / 10).toLocaleString('fr-FR'));
const f2 = v => (!Number.isFinite(v) ? '—' : (Math.round(v * 100) / 100).toLocaleString('fr-FR'));
const pc = v => (!Number.isFinite(v) ? '—' : `${(Math.round(v * 1000) / 10).toLocaleString('fr-FR')} %`);
const sgn = v => (!Number.isFinite(v) ? '—' : `${v >= 0 ? '+' : ''}${(Math.round(v * 1000) / 10).toLocaleString('fr-FR')} %`);
const plab = p => `${p.label} (${p.depth} m, Sac ${p.bag}${p.gh ? `, Cœur d'or ${p.gh}` : ''})`;

// ── Sections ────────────────────────────────────────────────────────────────────────────────────────────────

function section1() {
  const p = PROFILES.max;
  const o = oddsSplit(p.depth, p.luck);
  const block = o.blockBase * permMult(p);
  return ['## 1. Exemple réel : « coffre de 154 pièces pour ~4 M »', '',
    `Profil réel le plus avancé (arrondi) : ${plab(p)}, multiplicateur permanent ×${f2(permMult(p))}.`, '',
    '| Élément | Valeur |', '|---|---|',
    `| Bloc ordinaire moyen à ${p.depth} m (Chance ${p.luck}, × Sac × Cœur) | ${f0(block)} pièces |`,
    `| Vieille caisse : ligne 80–180 (50/81) ou 200–400 (30/81), aucun multiplicateur | 80 à 400 pièces (moyenne ${f0(chestCoinsEV('actuel', 'commun', p))}) |`,
    `| Coffre en bois / en fer (moyenne pièces) | ${f0(chestCoinsEV('actuel', 'rare', p))} / ${f0(chestCoinsEV('actuel', 'epique', p))} pièces |`,
    `| « 154 pièces » exprimé en blocs ordinaires | ${f2(154 / block)} bloc |`,
    `| Part des coffres parmi les blocs à ${p.depth} m | ${pc(o.chestP)} (caisse ${pc(o.chest.commun)}, bois ${pc(o.chest.rare)}, fer ${pc(o.chest.epique)}) |`,
    `| Part des pièces venant des coffres miné(e)s | ${pc(per100('actuel', p).share)} |`, '',
    'Conclusion : 154 est un tirage normal de la vieille caisse (ligne 80–180). Le montant est fixe, indépendant de la profondeur, du Sac, du Cœur d\'or et des boosts, alors qu\'un bloc ordinaire est multiplié par tous ces facteurs. Ce n\'est pas un bug ; c\'est un barème figé depuis la création du jeu.', ''].join('\n');
}

function section2() {
  const out = ['## 2. Valeur d\'un coffre de la mine par profil et par option (calcul exact)', '',
    'Moyenne des pièces d\'UN coffre (lignes boosts et fragments incluses à 0 pièce, poids inchangés) ; « blocs » = ce montant divisé par la valeur d\'un bloc ordinaire du même joueur au même endroit. Option B : sans boost actif (avec un boost ×3 de coffre de fer, tout est ×3).', ''];
  for (const p of Object.values(PROFILES)) {
    const o = oddsSplit(p.depth, p.luck);
    const block = o.blockBase * permMult(p);
    out.push(`### ${plab(p)} — bloc ordinaire ≈ ${f0(block)} pièces, coffres = ${pc(o.chestP)} des blocs`, '',
      '| Option | Vieille caisse | Coffre en bois | Coffre en fer | Pièces / 100 blocs | Inflation | Part des coffres |', '|---|---|---|---|---|---|---|');
    const ref = per100('actuel', p).total;
    for (const [k, lab] of Object.entries(OPTIONS)) {
      const c = ['commun', 'rare', 'epique'].map(r => chestCoinsEV(k, r, p));
      const q = per100(k, p);
      out.push(`| ${lab} | ${c.map(v => `${f0(v)} (${f1(v / block)} bl.)`).join(' | ')} | ${f0(q.total)} | ${sgn(q.total / ref - 1)} | ${pc(q.share)} |`);
      if (k === 'complet') {
        const b3 = ['commun', 'rare', 'epique'].map(r => chestCoinsEV(k, r, p, { boost: 3, day: 1.25 }));
        out.push(`| B′. idem pendant un boost ×3 et un bonus du jour +25 % | ${b3.map(v => `${f0(v)} (${f1(v / block)} bl.)`).join(' | ')} | — | — | — |`);
      }
    }
    out.push('');
  }
  return out.join('\n');
}

/** Crochet economy-sim : tirage indexé, plancher = tirage actuel (même u), plafond CAP. */
function indexHook(eq, withMult) {
  return ({ row, rarity, refDepth, rewardMult, random }) => {
    const [a, b] = eq[rarity] ?? eq.commun;
    const d = Math.max(1, Math.floor(refDepth / BAND) * BAND);
    const u = random();
    const cur = row.min + Math.floor(u * (row.max - row.min + 1));
    return Math.min(CAP, Math.max(cur, Math.round((a + u * (b - a)) * R.refValue(d) * (withMult ? rewardMult : 1))));
  };
}

function section3(runs) {
  const out = ['## 3. Saison simulée (7 jours, nouveau joueur, vrai code du jeu, médianes)', '',
    `${runs} joueurs par cas, mêmes graines. Options indexées : palier de 25 m de la profondeur max de la saison, plancher = tirage actuel (même nombre aléatoire), plafond ${f0(CAP)}. Option B : × boost actif au moment du coffre (pub, coffres), sans le bonus du jour (non simulé).`, ''];
  const hooks = {
    actuel: null,
    complet: ({ row, rewardMult, boostMult, random }) => Math.round((row.min + random() * (row.max - row.min)) * rewardMult * (boostMult || 1)),
    permanent: ({ row, rewardMult, random }) => Math.round((row.min + random() * (row.max - row.min)) * rewardMult),
    partiel: ({ row, rewardMult, random }) => Math.round((row.min + random() * (row.max - row.min)) * (1 + (rewardMult - 1) / 2)),
    indexe: indexHook(EQ_129, true),
    modere: indexHook(EQ_MOD, true),
    parCoffre: indexHook(EQ_FLAT, false),
  };
  for (const prof of [R.PROFILES.occasionnel, R.PROFILES.casual, R.PROFILES.regulier, R.PROFILES.assidu]) {
    out.push(`#### ${prof.label}`, '', '| Option | Pièces gagnées | Inflation | Part des coffres minés | Profondeur max | Pièces restantes fin de saison |', '|---|---|---|---|---|---|');
    let ref = null;
    for (const [k, h] of Object.entries(hooks)) {
      const rules = R.prodRules();
      if (h) rules.mineChestCoins = h;
      const r = R.season(prof, { runs, rules });
      if (ref === null) ref = r.coinsEarned;
      out.push(`| ${OPTIONS[k].split(' (')[0]} | ${f0(r.coinsEarned)} | ${sgn(r.coinsEarned / ref - 1)} | ${pc(r.chestShare)} | ${f0(r.maxDepth)} m | ${f0(r.coinsEnd)} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

function section4() {
  const out = ['## 4. Coffres de la boutique (tables v2 publiées, prix 800 / 15 000 / 80 000)', '',
    '| Coffre | Prix | Pièces rendues (moy.) | Part du prix | Fragments (moy.) | Boost (min moy.) |', '|---|---|---|---|---|---|'];
  for (const [id, c] of Object.entries(PROD_SHOP)) {
    const e = shopEV(c.table, c.cost);
    out.push(`| ${id} | ${f0(c.cost)} | ${f0(e.coins)} | ${pc(e.ratio)} | ${f2(e.frags)} | ${f1(e.boostMin)} |`);
  }
  out.push('', '### Prix en « blocs équivalents » par profil, et indexation proposée (prix ET pièces × F)', '',
    'F = [Réf(palier de la profondeur max) × Sac × Cœur] ÷ [Réf(25 m) × Sac 3], au moins 1 : le coffre coûte toujours le même nombre de blocs de référence qu\'un joueur de départ. La part du prix rendue en pièces ne change pas.', '',
    '| Profil | Bloc moyen | Simple : prix actuel en blocs | F | Simple / Rare / Antique indexés |', '|---|---|---|---|---|');
  for (const p of Object.values(PROFILES)) {
    const o = oddsSplit(p.depth, p.luck);
    const block = o.blockBase * permMult(p);
    const F = shopFactor(p);
    out.push(`| ${plab(p)} | ${f0(block)} | ${f1(800 / block)} | ${f1(F)} | ${['simple', 'rare', 'antique'].map(id => f0(PROD_SHOP[id].cost * F)).join(' / ')} |`);
  }
  out.push('');
  return out.join('\n');
}

function section5() {
  const out = ['## 5. Runes et bombes dans les coffres (proposition, aucune activée)', '',
    `Prix boutique relevés : bombes ${Object.entries(BOMB_PRICES).map(([k, v]) => `${k} ${f0(v)}`).join(', ')} ; rune moyenne par palier : ${Object.entries(RUNE_TIER_VALUE).map(([k, v]) => `${k} ${f0(v)}`).join(', ')}.`,
    'Le poids des nouvelles lignes est pris sur la ligne « pièces » principale : fragments, boosts, objets de collection et gros lots gardent leur probabilité exacte.', ''];
  out.push('| Coffre | Lignes ajoutées | P(au moins 1 consommable) | Pièces moy. avant → après | Valeur consommables (prix boutique) | Valeur totale / prix |', '|---|---|---|---|---|---|');
  const desc = l => `${l.kind === 'bomb' ? l.item : `rune ${l.tier}`} ${f2(l.pct)} %`;
  for (const [id, loot] of Object.entries(LOOT.mined)) {
    const a = lootAudit(PROD_MINED[id], loot);
    out.push(`| mine ${id} | ${loot.map(desc).join(', ')} | ${pc(a.pAny)} | ${f0(a.coinsBefore)} → ${f0(a.coinsAfter)} | ${f0(a.consum)} | — (gratuit) |`);
  }
  for (const [id, loot] of Object.entries(LOOT.shop)) {
    const a = lootAudit(PROD_SHOP[id].table, loot);
    out.push(`| boutique ${id} | ${loot.map(desc).join(', ')} | ${pc(a.pAny)} | ${f0(a.coinsBefore)} → ${f0(a.coinsAfter)} | ${f0(a.consum)} | ${pc(a.totalAfter / PROD_SHOP[id].cost)} |`);
  }
  // Nombre attendu par saison selon le nombre de coffres trouvés
  out.push('', '### Consommables attendus par saison (coffres de la mine seulement)', '',
    '| Profil | Coffres / 100 blocs (caisse · bois · fer) | Pour 1 000 blocs : bombes | runes |', '|---|---|---|---|');
  for (const p of Object.values(PROFILES).slice(0, 4)) {
    const o = oddsSplit(p.depth, p.luck);
    let bombs = 0, runes = 0;
    for (const k of ['commun', 'rare', 'epique']) for (const l of LOOT.mined[k]) {
      const n = 1000 * o.chest[k] * l.pct / 100;
      if (l.kind === 'bomb') bombs += n; else runes += n;
    }
    out.push(`| ${plab(p)} | ${f1(100 * o.chest.commun)} · ${f1(100 * o.chest.rare)} · ${f1(100 * o.chest.epique)} | ${f2(bombs)} | ${f2(runes)} |`);
  }
  out.push('');
  return out.join('\n');
}

const SECTIONS = { 1: section1, 2: section2, 3: section3, 4: section4, 5: section5 };

function main() {
  const args = process.argv.slice(2);
  const get = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const runs = parseInt(get('--runs', '40'), 10);
  const only = (get('--only', '1,2,3,4,5')).split(',').map(Number);
  const out = ['# #147 — Audit des coffres (simulation, lecture seule)', ''];
  for (const n of only) out.push(SECTIONS[n](runs));
  process.stdout.write(out.join('\n') + '\n');
}

if (require.main === module) main();

module.exports = {
  PROD_MINED, PROD_SHOP, BOMB_PRICES, RUNE_PRICES, RUNE_TIER_VALUE, PROFILES, OPTIONS, LOOT, EQ_129, EQ_MOD, EQ_FLAT, CAP,
  indexHook,
  permMult, oddsSplit, rowCoins, chestCoinsEV, per100, shopEV, shopFactor, withLoot, lootAudit, SECTIONS,
};
