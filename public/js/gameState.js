/**
 * gameState.js
 * Source unique de vérité pour l'état du joueur.
 * Aucune dépendance sur d'autres modules.
 */
const GameState = {

  // ── Ressources ──────────────────────────────
  // Portefeuille au centime réel (#113, 06/12) : `coinsCents` (entier) fait foi ; `coins` n'est qu'une vue en
  // pièces (coinsCents / 100) pour l'affichage et les anciens appels. `coinSub` = fraction plus petite que
  // 0,01 pièce en cours d'accumulation (bonus « % de pièces »), en millionièmes de pièce (0 … 9 999),
  // créditée dès qu'elle atteint un centime. Aucun calcul de règle n'utilise de flottant accumulé.
  coinsCents:     0,
  coinSub:        0,
  get coins()  { return this.coinsCents / 100; },
  set coins(v) { const n = Number(v); this.coinsCents = Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; },
  gems:           0,
  relicFragments: 0,

  // ── Progression ─────────────────────────────
  depth:        1,
  pickaxeLevel: 1,
  damage:       1,

  // ── Niveaux d'upgrades ───────────────────────
  upgrades: {
    luck:          0,
    bag:           0,
    treasure:      0,   // Trésors (#147) : pièces des coffres trouvés en minant
    autodig:       0,
    fragment_shop: 0,   // fragments achetés cette saison
    block_reroll:  0,   // rerolls utilisés cette saison
  },

  // ── Bloc courant reproductible (#35) ─────────
  // blockSeed : graine propre à la sauvegarde ; blockSeq : numéro du dernier bloc tiré.
  // Le bloc courant lui-même (type, PV restants…) est sauvegardé via Blocks.snapshot().
  blockSeed: 0,
  blockSeq:  0,
  // Rune active (#144) : blocs transformés cassés pour l'effet `effectId`, par nature d'origine { effectId, from: { id: n } }
  runeUse:   null,

  // ── Coffres achetés cette saison ─────────────
  shopChestsBought: { simple: 0, rare: 0, antique: 0 },
  lootClaims: [],       // coffres à bombe ou rune qui attendent le serveur (#147)
  lotClaims: [],        // coffres de la mine dont le lot de matériaux attend le serveur (#274)
  treasureClaims: [],   // coffres ouverts dont le bonus Trésors attend le serveur (#147)

  // ── Collection & Objectifs ───────────────────
  collection: [],
  collectionMeta: {},   // { id: { at, n, season } } — date/quantité trouvées (#39)
  quests:     {},

  // ── Statistiques ────────────────────────────
  stats: {
    blocksDestroyed:     0,
    totalCoinsEarned:    0,
    earnedCentsCarry:    0,   // centimes des bonus % pas encore comptés en pièce entière dans la statistique (#113)
    gemsFound:           0,
    chestsFound:         0,
    totalUpgradesBought: 0,
    minedByType:         {},   // { idBloc: n } cumulé — badges #38 (crédité par le serveur, borné)
    rageHits:            0,    // frappes manuelles à pleine charge (jauge de Rage #166, écart borné par le serveur)
  },

  // ── Récompense quotidienne ────────────────────
  daily: {
    lastClaimDate: null,
    streakDay:     0,
    history:       [],   // reçus de connexion [{ date, day, coins, gems, boost }] (#116)
  },

  // ── Missions quotidiennes ─────────────────────
  // missions[] : [{ id, target, reward: {coins,gems}, claimed }]
  // baselineStats : snapshot des stats au moment de génération (progression = actuel - baseline)
  dailyMissions: {
    date:          null,
    missions:      [],
    baselineStats: null,
  },

  // ── Boost temporaire ──────────────────────────
  coinBoost: {
    multiplier: 1,
    expiresAt:  0,
  },

  // ── Reliques ──────────────────────────────────
  relics: {},             // { [id]: level } — 0/absent = verrouillée, 1–5 = niveau
  relicBonuses: {         // cache calculé — NON sauvegardé, recalculé par Relics.applyBonuses()
    damageFlat:          0,   // dégâts supplémentaires par clic
    coinsPct:            0,   // multiplicateur de pièces (ex. 0.25 = +25%)
    relicFragmentBonus:  0,   // fragments supplémentaires par coffre
    luckPct:             0,   // bonus de luck pour blocs rares
    hpReduction:         0,   // réduction de HP des blocs (ex. 0.15 = -15%)
    autodigBonus:        0,   // dégâts auto supplémentaires par seconde
  },

  // ── Micro-bonus des souvenirs d'événements (#81, décision du propriétaire du 04/12) ─────────────
  // Un effet par TYPE de souvenir possédé, calculé par le serveur (GET /api/me/souvenir-bonuses) ;
  // NON sauvegardé (rechargé au démarrage, après une découverte et périodiquement). Entrée unique :
  // setEventBonuses, qui valide chaque effet. AUCUN plafond de cumul (décision du 05/12/2026) : les
  // « caps » ne sont plus que les bornes techniques MicroBonus.SAFETY_BOUNDS (inatteignables).
  eventBonuses: [],
  eventBonusCaps: { damage: 0, coinsPct: 0, chargeSavePct: 0 },
  // Ancien reliquat de pièces des souvenirs (#81, 05/12, < 1 pièce) : depuis #113 il est converti à la lecture
  // de la sauvegarde (centimes + coinSub) et vaut toujours 0 ; gardé pour les sauvegardes et clients anciens.
  microCarry: { coins: 0 },
  // Trophées de collection hebdomadaire complète (#100) : { <série>: vue serveur }. NON sauvegardé : le serveur fait foi.
  weeklyTrophies: {},
  // 🎁 Bonus du jour des missions (#68, 06/12) : { pct, endsAt } reçu du serveur (missions, réclamation,
  // GET /api/me/souvenir-bonuses). NON sauvegardé : le serveur fait foi ; pièces des blocs détruits seulement.
  dayBoost: { pct: 0, endsAt: 0 },

  setEventBonuses(list, caps) {
    const ok = [];
    for (const b of Array.isArray(list) ? list.slice(0, 5000) : []) {
      try { ok.push({ ...MicroBonus.normalize(b), source: b.source }); } catch (_) { /* effet illisible : ignoré */ }
    }
    this.eventBonuses = ok;
    // Borne du serveur si elle est un nombre fini, sinon la borne technique locale ; jamais au-delà de celle-ci
    const S = MicroBonus.SAFETY_BOUNDS;
    const bound = (v, max) => { const n = Number(v); return v != null && Number.isFinite(n) && n >= 0 ? Math.min(n, max) : max; };
    this.eventBonusCaps = ok.length ? {
      damage: bound(caps?.damage, S.damage),
      coinsPct: bound(caps?.coinsPct, S.coinsPct),
      chargeSavePct: bound(caps?.chargeSavePct, S.chargeSavePct),
    } : { damage: 0, coinsPct: 0, chargeSavePct: 0 };
  },

  // ── Monétisation ─────────────────────────────
  // Note : non réinitialisé par reset() — les achats sont persistants.
  monetization: {
    adLastWatched: 0,     // timestamp ms ; cooldown publicité
    pickaxeSkin:   null,  // null | 'golden' | 'diamond'
  },

  // ── Pioche à charges (#71) ────────────────────
  // Réserve de coups et arbres permanents en gemmes ; conservés par reset() (comme les achats) et par
  // le changement de saison. charges/at à null : réserve pleine à la première activation.
  pickaxe: {
    charges: null, at: 0, depleted: false,
    capLevel: 0, speedLevel: 0,
    fullHits: 0, refilled: 0, refillCoins: 0,
    freeHits: 0,              // Potion de Dextérité (#275) : coups sans usure (cumul)
    saved: 0, saveCarry: 0,   // pioche économe des souvenirs (#81 v2) : coups gratuits (cumul) et report
  },

  // ── Saison compétitive ────────────────────────
  seasonStats: {
    seasonId:       0,     // ID de la saison active au dernier sync serveur
    curve:          0,     // courbe des PV de cette saison, donnée par le serveur (#266, miningCurve.js)
    maxDepth:       0,     // profondeur maximale atteinte pendant la saison
    manualBlocks:   0,     // blocs détruits manuellement (hors autodig) pendant la saison
    handFinalBlocks: 0,    // blocs achevés par un coup manuel (jamais par l'Auto-Dig, même mixtes) — œufs fossilisés #135
    manualByType: {},      // { idBloc: n } blocs ordinaires comptés manuels (ni rune, ni bombe, ni coffre) — bonus de récolte #210
    handFinalByType: {},   // { idBloc: n } blocs NATURELS (ni rune ni bombe) achevés par un coup manuel — matériau ciblé des œufs #153
    autoBlocks:     0,     // blocs détruits par l'autodig pendant la saison
    manualClicks:   0,     // total de clics sur le bloc (y compris sans destruction)
    suspiciousScore: 0,     // cumul de clics suspects détectés par l'anti-autoclicker
    suspiciousBlocks: 0,    // blocs cassés par un coup suspect (ni manuels ni auto, #74)
    suspiciousValidBlocks: 0, // parmi eux, blocs déjà touchés par un coup valide (diagnostic #118, aucun effet)
    fastManualBlocks: 0,    // blocs classés finis par une tape trop rapide, après un coup valide (mesure #118)
    fastOnlyBlocks:  0,     // blocs non classés depuis la règle du 26/12 : aucun coup valide reçu (#118)
    throttledHits:   0,     // coups au-delà de la cadence maximale, sans dégât (#74)
    regularityScore: 0,     // régularité des intervalles (0=humain, 1=robotique)
    isActive:        false, // true dès le 1er bloc manuel → joueur actif dans la saison
  },

  // ── Helpers ──────────────────────────────────

  // Précision des dégâts et PV (#81) : calculs en centièmes entiers (virgule fixe), jamais en
  // flottants accumulés. Une valeur a au plus 2 décimales ; 0,1 + 0,2 donne exactement 0,3.
  toCents(v)   { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : 0; },
  fromCents(c) { return c / 100; },
  /** Quantité de dégâts/PV ramenée au centième, jamais négative (entiers inchangés). */
  normAmount(v) { return Math.max(0, this.toCents(v)) / 100; },

  // ── Portefeuille au centime (#113) ───────────
  /** Millionièmes de pièce par centime : granularité des fractions plus petites que 0,01. */
  SUB_PER_CENT: 10_000,
  /** Montant en pièces (prix, récompense) → centimes entiers ; 10,1 → 1010. */
  coinsToCents(v) { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : 0; },
  /** Crédite un montant en pièces (entier ou au centime). */
  addCoins(amount)   { this.addCents(this.coinsToCents(amount)); },
  addCents(cents)    { const c = Math.trunc(Number(cents)) || 0; if (c > 0) this.coinsCents += c; },
  /** Fonds suffisants, comparés en centimes entiers (9,99 ne paie jamais 10). */
  canAfford(amount)  { return this.coinsCents >= this.coinsToCents(amount); },
  /** Débite un prix ; refusé (false, rien débité) si les fonds manquent. */
  spendCoins(amount) {
    const c = this.coinsToCents(amount);
    if (!(c >= 0) || this.coinsCents < c) return false;
    this.coinsCents -= c;
    return true;
  },
  /**
   * Ajoute une fraction de pièce exprimée en millionièmes (bonus « % de pièces » calculé en une fois) :
   * crédite les centimes entiers atteints, garde le reste dans coinSub. @returns centimes crédités
   */
  addMicroCoins(micro) {
    const m = Math.round(Number(micro));
    if (!(m > 0)) return 0;
    const total = this.coinSub + m;
    const cents = Math.floor(total / this.SUB_PER_CENT);
    this.coinSub = total - cents * this.SUB_PER_CENT;
    this.coinsCents += cents;
    return cents;
  },
  /** Même calcul que addMicroCoins, sans rien modifier (fiche Pièces #108). */
  previewMicroCoins(micro, sub = this.coinSub) {
    const m = Math.max(0, Math.round(Number(micro)) || 0);
    const total = sub + m;
    const cents = Math.floor(total / this.SUB_PER_CENT);
    return { cents, subAfter: total - cents * this.SUB_PER_CENT };
  },
  /**
   * Portefeuille lu dans une sauvegarde (client ET serveur, #113) — fonction pure, idempotente :
   *  - format 2 (`walletV: 2`) : `coinsCents` + `coinSub` (si `coins` a été modifié seul par un ancien outil,
   *    c'est `coins` qui fait foi, au centime) ; l'ancien `microCarry` est ignoré (déjà converti) ;
   *  - ancien format : coinsCents = 100·coins + ⌊100·r⌋ et coinSub = reste de r (r = microCarry.coins,
   *    reliquat < 1 pièce du MÊME portefeuille), jamais compté deux fois puisque la sauvegarde écrite
   *    ensuite est au format 2 avec microCarry à 0.
   * @returns {{ cents: number, sub: number, migrated: boolean, legacy: { coins: number, carry: number } | null }}
   */
  walletFromSave(data) {
    const d = data && typeof data === 'object' ? data : {};
    const SUB = 10_000;
    const n = Number(d.coins);
    const fromCoins = Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
    const okSub = v => Number.isSafeInteger(v) && v >= 0 && v < SUB;
    if (d.walletV === 2 && Number.isSafeInteger(d.coinsCents) && d.coinsCents >= 0) {
      const cents = d.coins === undefined || fromCoins === d.coinsCents ? d.coinsCents : fromCoins;
      return { cents, sub: okSub(d.coinSub) ? d.coinSub : 0, migrated: false, legacy: null };
    }
    const r = Number(d.microCarry && d.microCarry.coins);
    const carry = Number.isFinite(r) && r > 0 && r < 1 ? r : 0;
    // Reliquat en millionièmes (arrondi à la granularité interne), puis séparé en centimes et reste
    const micro = Math.round(carry * 1_000_000);
    const carryCents = Math.floor(micro / SUB);
    return { cents: fromCoins + carryCents, sub: micro - carryCents * SUB, migrated: true,
      legacy: { coins: Number.isFinite(n) ? n : 0, carry } };
  },
  /** Champs du portefeuille à écrire dans une sauvegarde (format 2). */
  walletFields(cents, sub) {
    return { coins: cents / 100, coinsCents: cents, coinSub: sub, walletV: 2 };
  },
  spendGems(amount)  { this.gems  -= amount; },
  nextDepth() {
    this.depth += 1;
    if (this.depth > this.seasonStats.maxDepth) this.seasonStats.maxDepth = this.depth;
  },

  /**
   * Statistique « pièces gagnées » (entière, missions « gagner N pièces ») : les centimes des bonus % s'y
   * ajoutent par pièce entière complète (stats.earnedCentsCarry < 100, sauvegardé) — même total qu'avant #113.
   * @returns pièces entières à ajouter à totalCoinsEarned
   */
  earnedFromCents(cents) {
    const c = Math.max(0, Math.trunc(Number(cents)) || 0);
    if (!c) return 0;
    const total = (Number.isSafeInteger(this.stats.earnedCentsCarry) ? this.stats.earnedCentsCarry : 0) + c;
    this.stats.earnedCentsCarry = total % 100;
    return Math.floor(total / 100);
  },

  recordDestroy(reward, type) {
    this.stats.blocksDestroyed  += 1;
    this.stats.totalCoinsEarned += reward;
    if (type.isGem)   { this.gems += 1; this.stats.gemsFound   += 1; }
    if (type.isChest) { this.stats.chestsFound += 1; }
  },

  getCoinBoostMultiplier(now = Date.now()) {
    return (this.coinBoost.expiresAt > now) ? this.coinBoost.multiplier : 1;
  },

  /** Bonus du jour (#68) : vue serveur { pct, endsAt } ou null. Borné (1–25 %, au plus 48 h d'avance). */
  setDayBoost(view, now = Date.now()) {
    const pct = Number(view && view.pct), end = Number(view && view.endsAt);
    this.dayBoost = (Number.isFinite(pct) && pct > 0 && pct <= 25 && Number.isFinite(end) && end > now && end <= now + 49 * 3_600_000)
      ? { pct, endsAt: end } : { pct: 0, endsAt: 0 };
  },

  /** Multiplicateur du bonus du jour sur les pièces des blocs détruits (1 si inactif ou expiré). */
  getDayBoostMultiplier(now = Date.now()) {
    return this.dayBoost && this.dayBoost.endsAt > now && this.dayBoost.pct > 0 ? 1 + this.dayBoost.pct / 100 : 1;
  },

  /**
   * Accorde un boost de pièces (coffre, pub, bonus quotidien, boutique).
   * Un nouveau boost ne réduit JAMAIS la durée restante (#47) : sa durée
   * s'ajoute au temps restant, et le multiplicateur le plus fort est conservé
   * (même règle que le bouton pub, qui prolongeait déjà le boost actif).
   */
  setCoinBoost(multiplier, durationMs, now = Date.now()) {
    const mult = Number(multiplier);
    const ms   = Number(durationMs);
    if (!Number.isFinite(mult) || mult <= 1 || !Number.isFinite(ms) || ms <= 0) return;
    const active = this.coinBoost.expiresAt > now;
    this.coinBoost.multiplier = active ? Math.max(this.coinBoost.multiplier, mult) : mult;
    this.coinBoost.expiresAt  = (active ? this.coinBoost.expiresAt : now) + ms;
  },

  reset() {
    this.coins          = 0;
    this.coinSub        = 0;   // fraction < 0,01 du portefeuille remis à zéro (#113)
    this.gems           = 0;
    this.relicFragments = 0;
    this.depth          = 1;
    this.pickaxeLevel = 1;
    this.damage       = 1;
    this.upgrades          = { luck: 0, bag: 0, treasure: 0, autodig: 0, fragment_shop: 0, block_reroll: 0 };
    this.treasureClaims    = [];
    this.lootClaims        = [];
    this.lotClaims         = [];
    this.shopChestsBought  = { simple: 0, rare: 0, antique: 0 };
    this.collection        = [];
    this.collectionMeta    = {};
    this.quests       = {};
    this.stats        = {
      blocksDestroyed: 0, totalCoinsEarned: 0, earnedCentsCarry: 0,
      gemsFound: 0, chestsFound: 0, totalUpgradesBought: 0, minedByType: {}, rageHits: 0,
    };
    this.daily        = { lastClaimDate: null, streakDay: 0, history: [] };
    this.relics        = {};
    this.relicBonuses  = { damageFlat: 0, coinsPct: 0, relicFragmentBonus: 0, luckPct: 0, hpReduction: 0, autodigBonus: 0 };
    this.dailyMissions = { date: null, missions: [], baselineStats: null };
    this.coinBoost    = { multiplier: 1, expiresAt: 0 };
    // blockSeed/blockSeq préservés : la suite des blocs continue (aucune relance, #35)
    // monetization intentionnellement préservé (achats et cooldown persistants)
    // pickaxe préservé (#71) : niveaux achetés en gemmes et réserve de coups
  },
};

// Serveur (#113) : même lecture du portefeuille que le jeu (GameState.walletFromSave), sans autre dépendance
if (typeof module !== 'undefined' && module.exports) module.exports = GameState;
