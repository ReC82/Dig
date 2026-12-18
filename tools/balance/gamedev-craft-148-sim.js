#!/usr/bin/env node
/**
 * gamedev-craft-148-sim.js — audit économique reproductible (#148, phase 3, 18/12/2026).
 * ÉTUDE EN LECTURE SEULE : aucun prix, taux ni réglage n'est modifié ; aucune base n'est ouverte (les valeurs de
 * production utilisées sont des RELEVÉS datés, copiés ci-dessous depuis une copie en lecture seule du 18/12).
 *
 * Moteur : simulateur de saisons #49/#71/#129 (economy-sim.js : vrai code du jeu chargé en vm — blocs, probabilités,
 * PV, coffres de la mine, reliques, récompenses quotidiennes, missions, Auto-Dig, pioche à charges) avec les règles
 * de production de #129 (rebalance-129-sim.prodRules : tables de coffres v2 publiées, boutique de fragments suspendue).
 * Ajouts de cette étude, par les crochets facultatifs `onBlock` / `onDayEnd` d'economy-sim (inactifs par défaut) :
 *   - inventaire permanent des matériaux (#132) : 1 matériau par bloc MANUEL validé de cette nature (règle any_hit #118) ;
 *   - collection de la semaine (#39/#100) : barème publié 2026-W51 (3 communs 4 %, 2 peu communs 2 %, rare 2 % + 0,1 pt,
 *     légendaire 3 % + 0,3 pt), chaîne client + tirage serveur à chance croissante (comme collection-drop-sim.js) ;
 *     7/7 ⇒ trophée : +1 fragment une fois et +1 % de pièces (sans plafond, #100) ;
 *   - mon village (#136) : recettes réelles relevées (pièces + matériaux), achats dans l'ordre utile ;
 *   - runes (#144) : achat d'une rune de fer par jour (profil 300 min seulement), 10 blocs manuels suivants convertis ;
 *   - arbres permanents de la pioche en gemmes (capacité / vitesse) ;
 *   - bonus du jour des missions #68 (+10 % de pièces) approché par un multiplicateur constant.
 *
 * Horizons 1 / 7 / 30 / 90 jours : un joueur neuf arrive le lundi d'ouverture d'une saison. Saisons de 7 jours : pièces,
 * profondeur, améliorations et Auto-Dig remis à zéro ; gemmes plafonnées à 100 ; fragments, reliques, inventaire,
 * village, arbres de la pioche et trophées conservés. 30 j = 4 saisons + 2 jours ; 90 j = 12 saisons + 6 jours.
 * Les horizons partagent les mêmes graines : les 4 premières saisons de l'horizon 30 j sont identiques à celles de 90 j.
 *
 * Lancer : node tools/balance/gamedev-craft-148-sim.js [--runs 100] [--seed 148] [--only matrix,loot,conso,village,sensi]
 *          [--profiles p10,p30] [--horizons 1,7] [--json]
 */

'use strict';

const os   = require('os');
const path = require('path');

process.env.DB_FILE = process.env.DB_FILE || path.join(os.tmpdir(), `dig-gamedev-148-sim-${process.pid}.sqlite`);

const sim = require(path.join(__dirname, 'economy-sim.js'));
const R   = require(path.join(__dirname, 'rebalance-129-sim.js'));
const VillageGrid = require(path.join(__dirname, '..', '..', 'public', 'js', 'villageGrid.js'));
const bombsMod = require(path.join(__dirname, '..', '..', 'server', 'bombs.js'));

const G = sim.G;
const ALL = [0, 1, 2, 3, 4, 5, 6];
const DAY_S = 86_400;

// ── Relevés de production (copie en lecture seule du 18/12/2026 ; aucune donnée personnelle) ──────────────────

/** Pioche à charges (pickaxe_charge_settings) : 5 000 / 10 s, reprise dès 1 charge (#145), arbres en gemmes. */
const CHARGES = {
  capacity: 5000, regenS: 10, threshold: 0, coinsPerCharge: 3,
  capacityMult: [1, 1.5, 2.25, 3.25, 4.75, 7, 10, 15], capacityPrices: [5, 10, 20, 40, 80, 150, 300],
  speedMult: [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3], speedPrices: [5, 10, 20, 40, 80, 150, 300],
};

/** Prix des runes en pièces (runes.priceTable, après ×10 du 18/12) — 1 rune = 10 blocs manuels convertis. */
const RUNE_PRICES = {
  terre_meuble: 45_000, argile: 63_000, pierre: 100_000, gres: 130_000, granite: 270_000, charbon: 310_000,
  minerai_fer: 470_000, quartz: 560_000, obsidienne: 420_000, minerai_or: 1_400_000, minerai_argent: 2_200_000,
  minerai_platine: 3_100_000, rubis: 5_100_000, emeraude: 7_500_000, diamant: 11_000_000, saphir: 8_800_000,
  amethyste: 10_000_000, fer_meteorique: 15_000_000, cristal_ancien: 19_000_000,
};
const RUNE_BLOCKS = 10;

/** Revente / achat des matériaux (#134) : 2 % / 50 % de la récompense de base, plafond quotidien éteint. */
const SALE_PCT = 0.02, BUY_PCT = 0.5;

/** Mon village (#136) : village_settings + village_catalog actifs (le « Bientôt » n'est pas achetable). */
const VILLAGE = {
  land:   { coins: 5000, materials: { pierre: 40, gres: 25, charbon: 10 } },
  parcel: { coins: 8000, materials: { pierre: 40, gres: 20, granite: 15 } }, parcelGrowth: 1.5, maxParcels: 9,
  catalog: {
    maison:   { coins: 8000, materials: { pierre: 60, granite: 30, minerai_fer: 15 } },
    entrepot: { coins: 4000, materials: { pierre: 30, gres: 20, minerai_fer: 5 } },
    atelier:  { coins: 5000, materials: { granite: 25, charbon: 10, minerai_fer: 5 } },
    champ:    { coins: 1500, materials: { terre_meuble: 10, argile: 5 } },
    fontaine: { coins: 2000, materials: { pierre: 20, quartz: 2 } },
  },
  soon: {
    forge:      { coins: 10_000, materials: { granite: 40, minerai_fer: 30, charbon: 30 } },
    incubateur: { coins: 12_000, fragments: 2, materials: { quartz: 10, obsidienne: 10 } },
  },
};
/**
 * Ordre d'achat supposé (géométrie : un bâtiment 3×3 occupe une parcelle 4×4 ; quatre 2×2 par parcelle) :
 * terrain → maison → (extension → bâtiment)… jusqu'à tout le catalogue actif. 15 étapes.
 */
const VILLAGE_PLAN = [
  ['land'], ['b', 'maison'], ['x', 1], ['b', 'entrepot'], ['x', 2], ['b', 'atelier'], ['x', 3],
  ['b', 'champ'], ['b', 'champ'], ['b', 'champ'], ['b', 'champ'], ['x', 4], ['b', 'fontaine'], ['b', 'fontaine'], ['b', 'fontaine'],
];
function villageStep(step) {
  const [k, v] = step;
  if (k === 'land') return VILLAGE.land;
  if (k === 'x') return VillageGrid.scaleRecipe(VILLAGE.parcel, v, VILLAGE.parcelGrowth);   // vraie fonction (#136)
  return VILLAGE.catalog[v];
}

/** Collection hebdomadaire publiée 2026-W51 (« Le Butin des Explorateurs »), ordre du catalogue = ordre des tirages. */
const WEEKLY = [
  { id: 'boussole_plein_sud',    rarity: 'legendaire', from: ['gemme'],             minDepth: 100, chance: 0.03, pityStep: 0.003 },
  { id: 'caillou_polyglotte',    rarity: 'commun',     from: ['terre', 'pierre'],   minDepth: 5,   chance: 0.04 },
  { id: 'caisse_the_detrempee',  rarity: 'peu-commun', from: ['pierre', 'minerai'], minDepth: 20,  chance: 0.02 },
  { id: 'pioche_douze_secondes', rarity: 'rare',       from: ['minerai'],           minDepth: 40,  chance: 0.02, pityStep: 0.001 },
  { id: 'casse_cailloux',        rarity: 'peu-commun', from: ['pierre', 'minerai'], minDepth: 20,  chance: 0.02 },
  { id: 'chaine_de_marley',      rarity: 'commun',     from: ['terre', 'pierre'],   minDepth: 5,   chance: 0.04 },
  { id: 'quatre_ampoules',       rarity: 'commun',     from: ['terre', 'pierre'],   minDepth: 5,   chance: 0.04 },
];
const TROPHY_COIN_PCT = 0.01, TROPHY_FRAGMENTS = 1;   // #100
const DAY_BONUS = 1.10;                               // #68 : +10 % de pièces minées pendant 24 h, missions réussies

// ── Profils (temps total par jour = actif + onglet ouvert ; tous inscrits, 7 j/7) ──────────────────────────────

const PROFILES = {
  p10: { key: 'p10', label: '10 min/j', minPerDay: 10, activeMin: 10, idleMin: 0, idleCheckMin: 10, cps: 4, sessions: 2,
    ad: false, dayBonus: false, refillPct: 0, shopOpenings: 0, runesPerDay: 0,
    policy: '2 × 5 min, 4 clics/s, sans bonus pub, missions non terminées (calibrées 30 min), améliorations + village, aucun consommable' },
  p30: { key: 'p30', label: '30 min/j', minPerDay: 30, activeMin: 30, idleMin: 0, idleCheckMin: 10, cps: 5, sessions: 3,
    ad: true, dayBonus: true, refillPct: 0, shopOpenings: 0, runesPerDay: 0,
    policy: '3 × 10 min, 5 clics/s, bonus pub, bonus du jour, améliorations + village, pas de recharge ni coffre de boutique' },
  p120: { key: 'p120', label: '120 min/j', minPerDay: 120, activeMin: 90, idleMin: 30, idleCheckMin: 10, cps: 5, sessions: 2,
    ad: true, dayBonus: true, refillPct: 25, shopOpenings: 30, runesPerDay: 0,
    policy: '2 × (45 min actif + 15 min onglet), 5 clics/s, bonus pub et du jour, recharge 25 % à chaque panne, ≤ 30 coffres de boutique/saison' },
  p300: { key: 'p300', label: '300 min/j', minPerDay: 300, activeMin: 180, idleMin: 120, idleCheckMin: 15, cps: 6, sessions: 3,
    ad: true, dayBonus: true, refillPct: 50, shopOpenings: 300, runesPerDay: 1,
    policy: '3 × (1 h actif + 40 min onglet), 6 clics/s, bonus pub et du jour, recharge 50 % à chaque panne, ≤ 300 coffres de boutique/saison, 1 rune de fer/jour une fois tout au max' },
};
const HORIZONS = [1, 7, 30, 90];

// ── Outils ─────────────────────────────────────────────────────────────────────────────────────────────────────

const isMaterial = type => !type.isChest && type.category !== 'coffre' && !type.festive && !String(G.Blocks.idOf(type)).startsWith('festif_');
const baseReward = id => (G.Blocks.TYPES.find(t => G.Blocks.idOf(t) === id)?.reward ?? 0);

function quant(v, q) {
  const s = v.filter(x => x !== null && x !== undefined && Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const i = (s.length - 1) * q;
  return s[Math.floor(i)] + (s[Math.ceil(i)] - s[Math.floor(i)]) * (i - Math.floor(i));
}
const median = v => quant(v, 0.5);
const shareOf = (v, f) => v.filter(f).length / v.length;

/** Minutes jouées (actif + onglet) à l'horloge de saison `t`, même découpage que economy-sim.playSeason. */
function playedMinAt(pr, seasonIdx, t) {
  const sessLen = (pr.activeMin + pr.idleMin) * 60 / pr.sessions;
  const period = DAY_S / pr.sessions;
  const x = t - 8 * 3600;
  const day = Math.max(0, Math.floor(x / DAY_S));
  const within = x - day * DAY_S;
  const k = Math.min(pr.sessions - 1, Math.floor(within / period));
  const inS = Math.max(0, Math.min(sessLen, within - k * period));
  return ((seasonIdx * 7 + day) * (pr.activeMin + pr.idleMin) * 60 + k * sessLen + inS) / 60;
}

// ── Un joueur sur un horizon ───────────────────────────────────────────────────────────────────────────────────

/**
 * Simule un joueur neuf pendant `days` jours. `seed`, `r` : graine de l'étude et numéro du joueur (hasard du jeu
 * = mulberry32(seed × 100 003 + r), hasard de la collection séparé). Retourne les métriques cumulées.
 */
function runPlayer(pr0, days, { seed = 148, r = 0, variant = null } = {}) {
  // Variante de sensibilité (section 5) : champs de profil remplacés, seuil de reprise de la pioche, arbres coupés
  const pr = variant?.pr ? { ...pr0, ...variant.pr } : pr0;
  const threshold = variant?.threshold ?? CHARGES.threshold;
  const random = sim.rng(seed * 100_003 + r);
  const crand = sim.rng((seed * 7919 + r) * 31 + 1);
  const charges = { capacity: CHARGES.capacity, regenS: CHARGES.regenS, threshold,
    refillPct: pr.refillPct, coinsPerCharge: CHARGES.coinsPerCharge };
  const p = sim.newPlayer({ charges });
  const st = {
    inv: {}, invEver: {}, mined: {}, materialsTotal: 0,
    village: { step: 0, coins: 0, mats: 0, doneDay: null },
    runes: { bought: 0, coins: 0, left: 0, units: 0 },
    trees: { cap: 0, speed: 0, gems: 0 },
    trophies: 0, collItems: 0, seriesDone: 0, seriesDay: [],
    events: [], firstFrag: null, firstColl: null, firstRelic: null,
    sanity: { idx: null, n: 0 }, sanityLast: { idx: null, n: 0 },
  };
  const full = Math.floor(days / 7), rem = days % 7;
  const nSeasons = full + (rem ? 1 : 0);
  const tot = { manual: 0, coinsEarned: 0, refill: 0, shop: 0, lost: 0, gemsEarned: 0, gemsSpentAuto: 0, gemsLost: 0,
    frags: 0, mineChests: 0, shopChests: 0, hits: 0, fullHits: 0, depletions: 0, bestDepth: 0 };
  let last = null, curS = null, seasonIdx = -1, rules = null, coinBase = 1, lastFrag = 0, lastRelics = 0, owned = null, fails = null;

  const relicTotal = () => Object.values(p.relics).reduce((a, b) => a + b, 0);
  const event = (kind, min) => {
    st.events.push(min);
    if (kind === 'frag' && st.firstFrag === null) st.firstFrag = min;
    if (kind === 'coll' && st.firstColl === null) st.firstColl = min;
  };
  const applyTrees = () => {
    p.ch.capacity = CHARGES.capacity * CHARGES.capacityMult[st.trees.cap];
    p.ch.regenS = CHARGES.regenS * CHARGES.speedMult[st.trees.speed];
  };

  const onBlock = (type, depth, t, manual, s) => {
    const min = playedMinAt(pr, seasonIdx, t);
    // Fragments gagnés depuis le bloc précédent (coffres de la mine), reliques achetées
    const fr = s.m.frags.mineChests + s.m.frags.shopChests;
    if (fr > lastFrag) { event('frag', min); lastFrag = fr; }
    const rl = relicTotal();
    if (rl > lastRelics) { if (st.firstRelic === null) st.firstRelic = min; lastRelics = rl; }
    // Inventaire permanent (#132) : bloc manuel validé ; rune active (#144) : nature remplacée par la cible
    if (manual && isMaterial(type)) {
      let id = G.Blocks.idOf(type);
      if (st.runes.left > 0 && id !== 'minerai_fer') { id = 'minerai_fer'; st.runes.left--; st.runes.units++; }
      st.inv[id] = (st.inv[id] || 0) + 1; st.mined[id] = (st.mined[id] || 0) + 1; st.invEver[id] = true; st.materialsTotal++;
    }
    // Collection de la semaine : chaîne client (au plus un objet), puis tirage serveur à chance croissante
    const day = Math.min(6, Math.floor(t / DAY_S));
    const eligible = f => !owned.has(f.id) && depth >= f.minDepth && f.from.includes(type.category);
    const take = f => { owned.add(f.id); st.collItems++; event('coll', min); };
    // Contrôle (1 − p)^n : premier objet de la chaîne client, et dernier commun (précédé d'autres tirages)
    if (seasonIdx === 0) {
      if (st.sanity.idx === null && eligible(WEEKLY[1])) st.sanity.n++;
      if (st.sanityLast.idx === null && eligible(WEEKLY[6])) st.sanityLast.n++;
    }
    for (const f of WEEKLY) {
      if (f.pityStep || !eligible(f)) continue;
      if (crand() < f.chance) { take(f); break; }
    }
    for (const f of WEEKLY) {
      if (!f.pityStep || !eligible(f)) continue;
      if (crand() < Math.min(1, f.chance + f.pityStep * (fails[f.id] || 0))) take(f);
      else fails[f.id] = (fails[f.id] || 0) + 1;
    }
    if (seasonIdx === 0) {
      if (st.sanity.idx === null && owned.has(WEEKLY[1].id)) st.sanity.idx = st.sanity.n;
      if (st.sanityLast.idx === null && owned.has(WEEKLY[6].id)) st.sanityLast.idx = st.sanityLast.n;
    }
    if (owned.size === WEEKLY.length && !owned.done) {
      owned.done = true;
      st.seriesDone++; st.seriesDay.push(day + 1); st.trophies++;
      p.frags += TROPHY_FRAGMENTS; s.m.frags.trophy = (s.m.frags.trophy || 0) + TROPHY_FRAGMENTS; sim.spendFragments(p, s);
      event('frag', min);
      rules.economy.coinGainMultiplier = coinBase * (1 + TROPHY_COIN_PCT * st.trophies);
    }
  };

  const onDayEnd = ({ s, day, seasonIndex }) => {
    const lastDayOfSeason = day === 6;
    // Village : étapes dans l'ordre, dès que pièces ET matériaux suffisent
    while (st.village.step < VILLAGE_PLAN.length) {
      const rc = villageStep(VILLAGE_PLAN[st.village.step]);
      if (s.coins < rc.coins || Object.entries(rc.materials).some(([k, q]) => (st.inv[k] || 0) < q)) break;
      s.coins -= rc.coins; st.village.coins += rc.coins;
      for (const [k, q] of Object.entries(rc.materials)) { st.inv[k] -= q; st.village.mats += q; }
      st.village.step++;
      if (st.village.step === VILLAGE_PLAN.length) st.village.doneDay = seasonIndex * 7 + day + 1;
    }
    // Runes : une rune de fer par jour, tout au max, fer déjà découvert, solde ≥ 2 × prix
    for (let k = 0; k < pr.runesPerDay; k++) {
      const price = RUNE_PRICES.minerai_fer;
      if (s.m.maxedAt === null || !st.invEver.minerai_fer || s.coins < 2 * price) break;
      s.coins -= price; st.runes.coins += price; st.runes.bought++; st.runes.left += RUNE_BLOCKS;
    }
    // Arbres permanents de la pioche (gemmes) : après l'Auto-Dig de la saison, ou le surplus au-dessus du plafond le dernier jour
    for (;;) {
      const capP = st.trees.cap < CHARGES.capacityPrices.length ? CHARGES.capacityPrices[st.trees.cap] : Infinity;
      const spdP = st.trees.speed < CHARGES.speedPrices.length ? CHARGES.speedPrices[st.trees.speed] : Infinity;
      const price = Math.min(capP, spdP);
      if (variant?.noTrees || !Number.isFinite(price) || p.gems < price) break;
      const allowed = s.auto >= 6 || (lastDayOfSeason && p.gems - price >= 100);   // surplus perdu au plafond sinon
      if (!allowed) break;
      p.gems -= price; st.trees.gems += price;
      if (capP <= spdP) st.trees.cap++; else st.trees.speed++;
      applyTrees();
    }
  };

  let m = null;
  for (let k = 0; k < nSeasons; k++) {
    const partial = k === full;
    seasonIdx = k;
    owned = new Set(); fails = {}; lastFrag = 0;
    rules = R.prodRules();
    coinBase = pr.dayBonus ? DAY_BONUS : 1;
    rules.economy = { ...rules.economy, coinGainMultiplier: coinBase * (1 + TROPHY_COIN_PCT * st.trophies) };
    const o = {
      activeMin: pr.activeMin, idleMin: pr.idleMin, idleCheckMin: pr.idleCheckMin, cps: pr.cps, sessions: pr.sessions,
      days: partial ? ALL.slice(0, rem) : ALL, ad: pr.ad, chests: 'none',
      shopBuy: !partial && pr.shopOpenings > 0, shopOpenings: pr.shopOpenings,
      charges, onBlock: (type, depth, t, manual, s) => { if (s !== curS) curS = s; onBlock(type, depth, t, manual, s); }, onDayEnd,
    };
    curS = null;
    m = sim.playSeason(p, rules, o, random, k);
    tot.manual += m.manualBlocks;
    tot.coinsEarned += m.coinsEarned;
    tot.refill += m.refillCoins ?? 0;
    tot.shop += m.shop.simple * rules.economy.chestCosts.simple + m.shop.rare * rules.economy.chestCosts.rare + m.shop.antique * rules.economy.chestCosts.antique;
    tot.shopChests += m.shopChestsBought;
    if (!partial) tot.lost += m.coinsEnd;
    tot.gemsEarned += m.gemsEarned; tot.gemsSpentAuto += m.gemsSpent; tot.gemsLost += m.gemsLostCap;
    tot.frags += m.fragsEarned;   // coffres de la mine + coffres de boutique + trophées (s.m.frags.trophy)
    tot.hits += m.hits ?? 0; tot.fullHits += m.fullHits ?? 0; tot.depletions += m.depletions ?? 0;
    tot.bestDepth = Math.max(tot.bestDepth, m.maxDepth);
    tot.mineChests += curS ? curS.stats.chests : 0;
  }
  last = m;
  const totalMin = days * (pr.activeMin + pr.idleMin);
  // Plus longue sécheresse (minutes jouées) entre récompenses de butin (fragment, objet de collection), fin d'horizon comprise
  const ev = [0, ...st.events.sort((a, b) => a - b), totalMin];
  let drought = 0;
  for (let i = 1; i < ev.length; i++) drought = Math.max(drought, ev[i] - ev[i - 1]);
  // Horizon en fin de saison (7, 14… j) : le solde final est compté « perdu à la remise à zéro » (tot.lost)
  const remaining = full * 7 === days ? 0 : last.coinsEnd;
  const village = st.village.coins, runes = st.runes.coins;
  const upgrades = tot.coinsEarned - tot.refill - tot.shop - village - runes - tot.lost - remaining;
  const saleValue = Object.entries(st.inv).reduce((a, [id, q]) => a + q * baseReward(id) * SALE_PCT, 0);
  return {
    depthNow: last.maxDepth, bestDepth: tot.bestDepth, manual: tot.manual, manualLast: last.manualBlocks,
    coinsEarned: tot.coinsEarned, spentUpgrades: upgrades, spentRefill: tot.refill, spentShop: tot.shop,
    spentVillage: village, spentRunes: runes, lostReset: tot.lost, remaining,
    gemsEarned: tot.gemsEarned, gemsSpentAuto: tot.gemsSpentAuto, gemsTrees: st.trees.gems, gemsLost: tot.gemsLost, gemsNow: p.gems,
    frags: tot.frags, relicLevels: relicTotal(), fragsLeft: p.frags,
    shopChests: tot.shopChests, mineChests: tot.mineChests,
    collItems: st.collItems, seriesDone: st.seriesDone, seriesDay: st.seriesDay, trophies: st.trophies,
    pick: last.levels.pick, bag: last.levels.bag, luck: last.levels.luck, auto: last.levels.auto,
    fullShare: tot.hits ? tot.fullHits / tot.hits : 1, depletions: tot.depletions, treeCap: st.trees.cap, treeSpeed: st.trees.speed,
    materials: st.materialsTotal, mined: st.mined, invNow: Object.values(st.inv).reduce((a, b) => a + b, 0), saleValue,
    villageStep: st.village.step, villageDay: st.village.doneDay, runesBought: st.runes.bought, runeUnits: st.runes.units,
    firstFrag: st.firstFrag, firstColl: st.firstColl, firstRelic: st.firstRelic,
    firstUseful: [st.firstFrag, st.firstColl].filter(x => x !== null).reduce((a, b) => Math.min(a, b), Infinity),
    drought, totalMin, sanity: st.sanity, sanityLast: st.sanityLast,
  };
}

/** Une case de la matrice : `runs` joueurs, mêmes graines pour tous les profils et horizons. */
function runCell(profileKey, days, { runs = 100, seed = 148, variant = null } = {}) {
  const pr = PROFILES[profileKey];
  const res = [];
  for (let r = 0; r < runs; r++) res.push(runPlayer(pr, days, { seed, r, variant }));
  const med = f => median(res.map(f));
  return {
    profile: profileKey, days, runs, seed, raw: res,
    depthNow: med(x => x.depthNow), bestDepth: med(x => x.bestDepth),
    manual: med(x => x.manual), manualP10: quant(res.map(x => x.manual), 0.1), manualP90: quant(res.map(x => x.manual), 0.9),
    coinsEarned: med(x => x.coinsEarned), spentUpgrades: med(x => x.spentUpgrades), spentRefill: med(x => x.spentRefill),
    spentShop: med(x => x.spentShop), spentVillage: med(x => x.spentVillage), spentRunes: med(x => x.spentRunes),
    lostReset: med(x => x.lostReset), remaining: med(x => x.remaining),
    lostShare: med(x => (x.coinsEarned ? x.lostReset / x.coinsEarned : 0)),
    gemsEarned: med(x => x.gemsEarned), gemsSpentAuto: med(x => x.gemsSpentAuto), gemsTrees: med(x => x.gemsTrees),
    gemsLost: med(x => x.gemsLost), gemsNow: med(x => x.gemsNow),
    frags: med(x => x.frags), relicLevels: med(x => x.relicLevels), fragsLeft: med(x => x.fragsLeft), zeroFrag: shareOf(res, x => x.frags === 0),
    shopChests: med(x => x.shopChests), mineChests: med(x => x.mineChests),
    collItems: med(x => x.collItems), trophies: med(x => x.trophies),
    seriesShare: median(res.map(x => x.seriesDone)) / Math.max(1, Math.ceil(days / 7)),
    firstSeriesComplete: shareOf(res, x => x.seriesDone > 0),
    pick: med(x => x.pick), bag: med(x => x.bag), luck: med(x => x.luck), auto: med(x => x.auto),
    fullShare: med(x => x.fullShare), depletions: med(x => x.depletions), treeCap: med(x => x.treeCap), treeSpeed: med(x => x.treeSpeed),
    materials: med(x => x.materials), invNow: med(x => x.invNow), saleValue: med(x => x.saleValue),
    villageStep: med(x => x.villageStep), villageDone: shareOf(res, x => x.villageStep === VILLAGE_PLAN.length),
    villageHouse: shareOf(res, x => x.villageStep >= 2),
    runesBought: med(x => x.runesBought),
    firstUseful: med(x => (Number.isFinite(x.firstUseful) ? x.firstUseful : null)), firstUsefulShare: shareOf(res, x => Number.isFinite(x.firstUseful)),
    firstFrag: med(x => x.firstFrag), firstFragShare: shareOf(res, x => x.firstFrag !== null),
    drought: med(x => x.drought), droughtP90: quant(res.map(x => x.drought), 0.9), totalMin: res[0].totalMin,
  };
}

// ── Mise en forme ──────────────────────────────────────────────────────────────────────────────────────────────

const f0 = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : Math.round(v).toLocaleString('fr-FR'));
const f1 = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : (Math.round(v * 10) / 10).toLocaleString('fr-FR'));
const pc = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${Math.round(v * 100)} %`);
const big = v => {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e6) return `${(Math.round(v / 1e5) / 10).toLocaleString('fr-FR')} M`;
  if (a >= 1e4) return `${Math.round(v / 1e3).toLocaleString('fr-FR')} k`;
  return f0(v);
};
const hm = min => (min === null || min === undefined || !Number.isFinite(min) ? '—' : min < 60 ? `${f0(min)} min` : `${f1(min / 60)} h`);

function matrixSection(cells, profiles, horizons) {
  const out = ['## 1. Matrice profils × horizons (médianes)', ''];
  for (const d of horizons) {
    const rows = profiles.map(k => cells[`${k}|${d}`]);
    out.push(`### Horizon ${d} jour${d > 1 ? 's' : ''} (${rows[0].runs} joueurs par case, graine ${rows[0].seed})`, '');
    out.push('**Progression**', '',
      '| Profil | Prof. actuelle | Meilleure prof. (saison) | Blocs au clic cumulés (p10–p90) | Pioche / Sac / Chance / Auto-Dig | Coups à pleine puissance | Pannes | Arbres capacité / vitesse |',
      '|---|---|---|---|---|---|---|---|');
    for (const c of rows) out.push(`| ${PROFILES[c.profile].label} | ${f0(c.depthNow)} m | ${f0(c.bestDepth)} m | ${f0(c.manual)} (${f0(c.manualP10)}–${f0(c.manualP90)}) | ${f0(c.pick)} / ${f0(c.bag)} / ${f0(c.luck)} / ${f0(c.auto)} | ${pc(c.fullShare)} | ${f0(c.depletions)} | ${f0(c.treeCap)} / ${f0(c.treeSpeed)} |`);
    out.push('', '**Pièces (gagnées et puits)**', '',
      '| Profil | Gagnées | Améliorations | Recharges | Coffres boutique | Village | Runes | Perdues aux remises à zéro (dont fin d’horizon si fin de saison) | Part perdue | Solde (saison en cours) |',
      '|---|---|---|---|---|---|---|---|---|---|');
    for (const c of rows) out.push(`| ${PROFILES[c.profile].label} | ${big(c.coinsEarned)} | ${big(c.spentUpgrades)} | ${big(c.spentRefill)} | ${big(c.spentShop)} | ${big(c.spentVillage)} | ${big(c.spentRunes)} | ${big(c.lostReset)} | ${pc(c.lostShare)} | ${big(c.remaining)} |`);
    out.push('', '**Gemmes, fragments, coffres, collection, matériaux**', '',
      '| Profil | Gemmes gagnées · Auto-Dig · arbres · perdues au plafond · en poche | Fragments (niv. de reliques ; en réserve) | 0 fragment | Coffres minés · boutique | Objets de collection · trophées | Matériaux minés · en stock · valeur de revente | Village (étape / 15 ; maison ; complet) | Runes |',
      '|---|---|---|---|---|---|---|---|---|');
    for (const c of rows) out.push(`| ${PROFILES[c.profile].label} | ${f0(c.gemsEarned)} · ${f0(c.gemsSpentAuto)} · ${f0(c.gemsTrees)} · ${f0(c.gemsLost)} · ${f0(c.gemsNow)} | ${f0(c.frags)} (${f0(c.relicLevels)} ; ${f0(c.fragsLeft)}) | ${pc(c.zeroFrag)} | ${f0(c.mineChests)} · ${f0(c.shopChests)} | ${f0(c.collItems)} · ${f0(c.trophies)} | ${f0(c.materials)} · ${f0(c.invNow)} · ${f1(c.saleValue)} | ${f0(c.villageStep)} ; ${pc(c.villageHouse)} ; ${pc(c.villageDone)} | ${f0(c.runesBought)} |`);
    out.push('', '**Rythme des récompenses (minutes jouées)**', '',
      '| Profil | Temps joué | 1re récompense utile (fragment ou objet) ; part | 1er fragment ; part | Plus longue sécheresse (méd. ; p90) |',
      '|---|---|---|---|---|');
    for (const c of rows) out.push(`| ${PROFILES[c.profile].label} | ${hm(c.totalMin)} | ${hm(c.firstUseful)} ; ${pc(c.firstUsefulShare)} | ${hm(c.firstFrag)} ; ${pc(c.firstFragShare)} | ${hm(c.drought)} ; ${hm(c.droughtP90)} |`);
    out.push('');
  }
  return out.join('\n');
}

/** Contrôles « loot » : (1 − p)^n, part sans série complète, jour de la série, bornes. */
function lootSection(cells, profiles) {
  const out = ['## 2. Contrôles de la collection de la semaine et des bornes', ''];
  out.push('### 2.1 (1 − p)^n : objet commun 4 % (premier de la chaîne client) et dernier commun (précédé de 4 tirages)', '',
    '| Profil (saison 1) | n blocs éligibles | Sans « caillou » après n (simulé) | (1 − 0,04)^n | Sans « quatre ampoules » après n (simulé) |', '|---|---|---|---|---|');
  // Une seule cohorte : le hasard de la collection ne dépend que de la graine et du joueur (mêmes tirages pour tous les profils)
  const k0 = profiles.find(k => cells[`${k}|7`]) ?? profiles[0];
  const c0 = cells[`${k0}|7`] ?? Object.values(cells).find(c => c.profile === k0);
  for (const n of [10, 25, 50, 75]) {
    const pool = c0.raw.filter(x => x.sanity.n >= n || x.sanity.idx !== null);
    const miss = pool.filter(x => x.sanity.idx === null || x.sanity.idx > n).length / Math.max(1, pool.length);
    const poolL = c0.raw.filter(x => x.sanityLast.n >= n || x.sanityLast.idx !== null);
    const missL = poolL.filter(x => x.sanityLast.idx === null || x.sanityLast.idx > n).length / Math.max(1, poolL.length);
    out.push(`| ${PROFILES[k0].label} | ${n} (${pool.length} joueurs) | ${pc(miss)} | ${pc(0.96 ** n)} | ${pc(missL)} |`);
  }
  out.push('', '### 2.2 Série 7/7 et trophées', '', '| Profil | Horizon | Série complète au moins une fois | Séries complètes / saisons (méd.) | Jour de complétion (méd. des séries) | Trophées (méd.) |', '|---|---|---|---|---|---|');
  for (const k of profiles) for (const d of HORIZONS) {
    const c = cells[`${k}|${d}`];
    if (!c) continue;
    const daysDone = c.raw.flatMap(x => x.seriesDay);
    out.push(`| ${PROFILES[k].label} | ${d} j | ${pc(c.firstSeriesComplete)} | ${pc(c.seriesShare)} | ${daysDone.length ? `J${f0(median(daysDone))}` : '—'} | ${f0(c.trophies)} |`);
  }
  out.push('', 'Doublons : aucun dans la collection de la semaine (un objet possédé n\'est plus tiré) — part de doublons = 0 par construction. Les doubles #93 ne concernent que les souvenirs d\'événement (non modélisés).', '');
  return out.join('\n');
}

// ── Consommables : coût par bloc (calcul exact, sans hasard) ───────────────────────────────────────────────────

const BOMB_LIST = bombsMod.BOMBS.map(b => ({ id: b.id, price: b.priceCoins, compat: new Set(b.compat) }));

function consoSection() {
  const out = ['## 3. Consommables et recharges : coût par bloc et rentabilité (calcul exact, catalogue publié)', '',
    'Joueur équipé « tout au max » de la saison (Pioche 15, Sac 12, Chance 12, Auto-Dig 6, 5 clics/s, sans relique). PV d\'un bloc = PV tirés à part de la nature (#32). Bombe : détruit le bloc sans pièce ni bloc au clic (+1 m, +1 matériau). Recharge : 3 × (1 + 5 %/m) pièces par charge.', '',
    '| Profondeur | PV moyens | Temps moyen d\'un bloc (pleine puissance ; émoussée) | Pièces moyennes d\'un bloc (Sac 12) | Recharge pour un bloc moyen | Part des natures détruites par pétard / roche / minerai / gemmes | Bombe la moins chère compatible (moyenne) = blocs de revenu |',
    '|---|---|---|---|---|---|---|'];
  for (const d of [50, 100, 200, 300, 600, 1000, 1700]) {
    const pool = G.Blocks._pool(d, 1);
    const tw = pool.reduce((s, e) => s + e.w, 0);
    const hp = pool.reduce((s, e) => s + e.w / tw * e.type.hpBase, 0) * (1 + (d - 1) * 0.12);
    const dps = 15 * 5 + 6, dpsBlunt = 1 * 5 + 6;
    const coins = R.refValue(d) * 4.6;
    const refill = Math.ceil(hp / 15) * 3 * (1 + (d - 1) * 0.05);
    const odds = G.Blocks.blockOdds(d, 12).filter(e => !e.type.isChest);
    const totP = odds.reduce((s, e) => s + e.p, 0);
    const shareBy = BOMB_LIST.map(b => odds.filter(e => b.compat.has(G.Blocks.idOf(e.type))).reduce((s, e) => s + e.p, 0) / totP);
    let cheapest = 0, covered = 0;
    for (const e of odds) {
      const b = BOMB_LIST.find(x => x.compat.has(G.Blocks.idOf(e.type)));
      if (b) { cheapest += e.p / totP * b.price; covered += e.p / totP; }
    }
    cheapest = covered ? cheapest / covered : null;
    out.push(`| ${d} m | ${f0(hp)} | ${f1(hp / dps)} s ; ${f1(hp / dpsBlunt)} s | ${big(coins)} | ${big(refill)} | ${shareBy.map(pc).join(' / ')} | ${big(cheapest)} = ${f1(cheapest / coins)} bloc(s) |`);
  }
  out.push('', '### Runes (#144) : prix par matériau converti, comparé au minage naturel et à la revente', '',
    '| Rune | Prix | Prix par unité | Revente d\'une unité (2 %) | Récupéré à la revente | Blocs manuels pour 10 unités naturelles à 300 m |', '|---|---|---|---|---|---|');
  const odds300 = G.Blocks.blockOdds(300, 12);
  const tot300 = odds300.reduce((s, e) => s + e.p, 0);
  for (const id of ['pierre', 'granite', 'minerai_fer', 'quartz', 'obsidienne', 'minerai_or', 'diamant']) {
    const pU = RUNE_PRICES[id] / RUNE_BLOCKS;
    const sale = baseReward(id) * SALE_PCT;
    const pNat = odds300.filter(e => G.Blocks.idOf(e.type) === id).reduce((s, e) => s + e.p, 0) / tot300;
    out.push(`| ${id} | ${big(RUNE_PRICES[id])} | ${big(pU)} | ${f1(sale)} | ${(sale / pU * 100).toLocaleString('fr-FR', { maximumSignificantDigits: 2 })} % | ${pNat ? f0(10 / pNat) : 'absent à 300 m'} |`);
  }
  out.push('');
  return out.join('\n');
}

/** Village (#136) : coût total du catalogue actif et part des besoins par matériau. */
function villageSection(cells, profiles) {
  const tot = { coins: 0, materials: {} };
  for (const s of VILLAGE_PLAN) {
    const rc = villageStep(s);
    tot.coins += rc.coins;
    for (const [k, q] of Object.entries(rc.materials)) tot.materials[k] = (tot.materials[k] || 0) + q;
  }
  const totalMats = Object.values(tot.materials).reduce((a, b) => a + b, 0);
  const out = ['## 4. Mon village (#136) : coût du catalogue actif et vitesse de construction', '',
    `Plan simulé (${VILLAGE_PLAN.length} étapes : terrain, maison, 4 extensions, entrepôt, atelier, 4 parcelles cultivables, 3 fontaines) : **${f0(tot.coins)} pièces** et **${f0(totalMats)} matériaux** (${Object.entries(tot.materials).map(([k, q]) => `${k} ${q}`).join(', ')}).`, '',
    '| Profil | Horizon | Étape médiane | Maison construite | Village complet | Jour médian de fin (parmi les complets) | Pièces dépensées au village / gagnées |', '|---|---|---|---|---|---|---|'];
  for (const k of profiles) for (const d of HORIZONS) {
    const c = cells[`${k}|${d}`];
    if (!c) continue;
    const days = c.raw.map(x => x.villageDay).filter(x => x !== null);
    out.push(`| ${PROFILES[k].label} | ${d} j | ${f0(c.villageStep)} / ${VILLAGE_PLAN.length} | ${pc(c.villageHouse)} | ${pc(c.villageDone)} | ${days.length ? `J${f0(median(days))}` : '—'} | ${c.coinsEarned ? (c.spentVillage / c.coinsEarned * 100).toLocaleString('fr-FR', { maximumSignificantDigits: 2 }) + ' %' : '—'} |`);
  }
  // Matériaux minés en 7 jours (médiane) face aux besoins du plan : quel matériau limite le village ?
  const need = tot.materials;
  out.push('', '### Matériaux minés en une saison (médiane, 7 j) face aux besoins du plan', '',
    `| Profil | ${Object.keys(need).join(' | ')} |`, `|---|${Object.keys(need).map(() => '---').join('|')}|`,
    `| Besoin total du plan | ${Object.values(need).map(f0).join(' | ')} |`);
  for (const k of profiles) {
    const c = cells[`${k}|7`];
    if (!c) continue;
    out.push(`| ${PROFILES[k].label} | ${Object.keys(need).map(id => f0(median(c.raw.map(x => x.mined[id] || 0)))).join(' | ')} |`);
  }
  out.push('');
  return out.join('\n');
}

/** Sensibilité : chaque ligne ne change qu'un paramètre par rapport au profil de base (mêmes graines). */
const SENSITIVITY = [
  ['p10', 'Base', null],
  ['p10', 'Seuil de reprise 10 % (avant #145)', { threshold: 0.1 }],
  ['p30', 'Base', null],
  ['p30', '+ coffres de boutique (≤ 300 ouvertures/saison, pièces sans usage)', { pr: { shopOpenings: 300 } }],
  ['p30', 'Seuil de reprise 10 % (avant #145)', { threshold: 0.1 }],
  ['p30', 'Sans bonus du jour #68', { pr: { dayBonus: false } }],
  ['p300', 'Base', null],
  ['p300', 'Seuil de reprise 10 % (avant #145)', { threshold: 0.1 }],
  ['p300', 'Sans recharge en pièces', { pr: { refillPct: 0 } }],
  ['p300', 'Sans arbres de la pioche (gemmes)', { noTrees: true }],
  ['p300', 'Sans coffres de boutique', { pr: { shopOpenings: 0 } }],
  ['p300', 'Sans bonus du jour #68', { pr: { dayBonus: false } }],
];

function sensitivitySection({ runs, seed, days = 7 }) {
  const out = [`## 5. Sensibilité (${days} j, ${runs} joueurs par ligne, graine ${seed})`, '',
    '| Profil | Variante | Blocs au clic | Écart | Profondeur | Coups à pleine puissance | Pièces gagnées | Fragments (niv. de reliques) |',
    '|---|---|---|---|---|---|---|---|'];
  const base = {};
  for (const [k, label, variant] of SENSITIVITY) {
    const c = runCell(k, days, { runs, seed, variant });
    if (!variant) base[k] = c.manual;
    const d = base[k] ? c.manual / base[k] - 1 : null;
    out.push(`| ${PROFILES[k].label} | ${label} | ${f0(c.manual)} | ${d === null ? '—' : `${d >= 0 ? '+' : ''}${(Math.round(d * 1000) / 10).toLocaleString('fr-FR')} %`} | ${f0(c.depthNow)} m | ${pc(c.fullShare)} | ${big(c.coinsEarned)} | ${f0(c.frags)} (${f0(c.relicLevels)}) |`);
  }
  out.push('');
  return out.join('\n');
}

function hypotheses(runs, seed) {
  const out = ['## 0. Hypothèses, graines, limites du moteur', '',
    `- Graine ${seed} ; joueur n° r : hasard du jeu mulberry32(${seed} × 100 003 + r), collection mulberry32((${seed} × 7 919 + r) × 31 + 1). ${runs} joueurs par case (r = 0…${runs - 1}). Mêmes graines pour tous les profils et horizons.`,
    '- Règles : code du jeu du dépôt (blocs v3 publiés, coffres de la mine v2, coûts des améliorations ×1, reliques, récompenses quotidiennes, missions client), pioche 5 000 / 10 s reprise dès 1 charge (#145), plafond de gemmes 100.',
    '- Saison de 7 jours alignée sur l\'arrivée du joueur (lundi). Fin de saison : pièces, profondeur, améliorations, Auto-Dig à zéro ; gemmes plafonnées ; fragments, reliques, matériaux, village, arbres de la pioche, trophées conservés.',
    '- Bonus du jour #68 : ×1,10 constant pour les profils ≥ 30 min (missions supposées réussies chaque jour, dès le jour 1) ; trophée #100 : +1 % de pièces par trophée (multiplicatif ici, additif en jeu : écart < 1 %).',
    '- Collection : tirage sur tous les blocs détruits (Auto-Dig compris, comme collection-drop-sim.js) ; inventaire : blocs manuels seulement.',
    '', '| Profil | Politique |', '|---|---|'];
  for (const p of Object.values(PROFILES)) out.push(`| ${p.label} | ${p.policy} |`);
  out.push('');
  return out.join('\n');
}

// ── Programme ──────────────────────────────────────────────────────────────────────────────────────────────────

function runMatrix({ runs, seed, profiles, horizons, onCell }) {
  const cells = {};
  for (const k of profiles) for (const d of horizons) {
    const t0 = Date.now();
    cells[`${k}|${d}`] = runCell(k, d, { runs, seed });
    if (onCell) onCell(k, d, Date.now() - t0);
  }
  return cells;
}

module.exports = { PROFILES, HORIZONS, CHARGES, RUNE_PRICES, VILLAGE, VILLAGE_PLAN, WEEKLY, villageStep, playedMinAt, runPlayer, runCell, runMatrix,
  matrixSection, lootSection, consoSection, villageSection, sensitivitySection, SENSITIVITY };

if (require.main === module) {
  const args = process.argv.slice(2);
  const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const runs = Number(arg('--runs', 100));
  const seed = Number(arg('--seed', 148));
  const only = arg('--only', 'matrix,loot,conso,village,sensi').split(',');
  const profiles = arg('--profiles', Object.keys(PROFILES).join(',')).split(',');
  const horizons = arg('--horizons', HORIZONS.join(',')).split(',').map(Number);
  const T0 = Date.now();
  const needCells = only.some(x => ['matrix', 'loot', 'village'].includes(x));
  const cells = needCells ? runMatrix({ runs, seed, profiles, horizons,
    onCell: (k, d, ms) => console.error(`${k} × ${d} j : ${(ms / 1000).toFixed(1)} s`) }) : {};
  if (args.includes('--json')) {
    const slim = Object.fromEntries(Object.entries(cells).map(([k, c]) => [k, { ...c, raw: undefined }]));
    console.log(JSON.stringify(slim, null, 1));
  } else {
    console.log(`# Simulations #148 — audit économique reproductible (${runs} joueurs par case, graine ${seed})\n`);
    console.log(`Commande : node tools/balance/gamedev-craft-148-sim.js --runs ${runs} --seed ${seed}${only.length < 5 ? ` --only ${only.join(',')}` : ''}\n`);
    console.log(hypotheses(runs, seed));
    if (only.includes('matrix')) console.log(matrixSection(cells, profiles, horizons));
    if (only.includes('loot')) console.log(lootSection(cells, profiles));
    if (only.includes('conso')) console.log(consoSection());
    if (only.includes('village')) console.log(villageSection(cells, profiles));
    if (only.includes('sensi')) console.log(sensitivitySection({ runs: Math.min(runs, 50), seed }));
  }
  console.error(`total : ${((Date.now() - T0) / 1000).toFixed(1)} s`);
  try { require('fs').rmSync(process.env.DB_FILE, { force: true }); } catch { /* base temporaire */ }
}
