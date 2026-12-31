/**
 * save.js
 * Persistance via localStorage avec versioning et migration.
 * Dépend de : GameState
 *
 * Versions :
 *   v0 — coins, depth, pickaxeLevel, damage
 *   v1 — + gems, stats
 *   v2 — + upgrades { luck, bag, autodig }
 *   v3 — + collection[], quests{}, stats.totalUpgradesBought
 *   v4 — + daily{}, coinBoost{}
 *   v5 — + monetization{ adLastWatched, pickaxeSkin }
 *   v6 — + relicFragments
 *   v7 — + dailyMissions{ date, missions[], baselineStats }
 *   v8 — + relics[] (relicBonuses non sauvegardé — calculé au chargement)
 *   v9 — + lastSaveTime (timestamp, non stocké dans GameState)
 *   v10 — + seasonStats { seasonId, maxDepth, manualBlocks, isActive }
 *   v11 — + seasonStats { autoBlocks, manualClicks, suspiciousScore }
 *   v12 — + seasonStats { regularityScore }
 *   v13 — + upgrades { fragment_shop, block_reroll }
 *   v14 — relics[] → relics{} (multi-niveaux : { id: level })
 *   v15 — + shopChestsBought { simple, rare, antique }
 *   v16 — + blockSeed, blockSeq, block { name, hp, maxHp, reward, depth, seq } (bloc courant
 *         repris à l'identique, #35 ; absents des anciennes saves : bloc suivant tiré au chargement)
 *         + collectionMeta { id: { at, n, season } } facultatif (#39 : date/quantité trouvées ;
 *         absent des anciennes saves, aucune date inventée — sans changement de version)
 *         + pickaxe { charges, at, depleted, capLevel, speedLevel, fullHits, refilled, refillCoins }
 *         facultatif (#71 : pioche à charges ; absent = réserve pleine à l'activation, niveaux 0 —
 *         sans changement de version)
 *         + coinsCents, coinSub, walletV: 2 (#113 : portefeuille au centime réel ; `coins` = coinsCents / 100
 *         gardé pour les anciens lecteurs ; ancien reliquat microCarry converti une fois, puis écrit à 0 —
 *         sans changement de version, voir GameState.walletFromSave)
 */
const Save = {

  KEY:          'dig_save_v1',
  SAVE_VERSION: 17,

  onSave: null,

  /** Timestamp de la dernière sauvegarde, lu au chargement pour les gains offline. */
  loadedSaveTime: null,

  /** Bloc courant de la dernière sauvegarde chargée (repris par Blocks.resume(), #35). */
  loadedBlock: null,

  // ── Sauvegarde ────────────────────────────────────────────────────────────

  /**
   * Sérialisation unique de GameState (utilisée pour localStorage et pour le cloud, #18).
   * @param {number} [lastSaveTime]  horodatage à enregistrer (par défaut : maintenant)
   */
  serialize(lastSaveTime = Date.now()) {
    // Pioche à charges (#145) : réserve recalculée à l'instant de la sauvegarde. Sans cela, un onglet en
    // arrière-plan (minuteries ralenties) envoyait une réserve datée de plusieurs minutes, et le contrôle
    // serveur voyait ensuite la recharge « rattrapée » d'un coup (faux écarts fast_regen). Aucun gain :
    // même formule, même horodatage `at`.
    if (typeof PickaxeCharges !== 'undefined') PickaxeCharges.sync();
    return {
      saveVersion:  this.SAVE_VERSION,
      lastSaveTime,
      ...GameState.walletFields(GameState.coinsCents, GameState.coinSub),   // portefeuille au centime (#113)
      gems:         GameState.gems,
      depth:        GameState.depth,
      pickaxeLevel: GameState.pickaxeLevel,
      damage:       GameState.damage,
      upgrades:     { ...GameState.upgrades },
      collection:   [...GameState.collection],
      collectionMeta: { ...GameState.collectionMeta },
      quests:       { ...GameState.quests },
      stats:        { ...GameState.stats, minedByType: { ...GameState.stats.minedByType } },
      daily:        { ...GameState.daily, history: Array.isArray(GameState.daily.history) ? GameState.daily.history.map(h => ({ ...h })) : [] },
      coinBoost:    { ...GameState.coinBoost },
      monetization:   { ...GameState.monetization },
      pickaxe:        { ...GameState.pickaxe },
      microCarry:     { coins: 0 },   // ancien reliquat (#81) : converti en centimes + coinSub depuis #113
      relicFragments:   GameState.relicFragments,
      relics:           { ...GameState.relics },
      shopChestsBought: { ...GameState.shopChestsBought },
      // Coffres de la mine dont le bonus Trésors attend le serveur (#147)
      ...(GameState.treasureClaims?.length ? { treasureClaims: GameState.treasureClaims.map(c => ({ ...c })) } : {}),
      ...(GameState.lootClaims?.length ? { lootClaims: GameState.lootClaims.map(c => ({ ...c })) } : {}),   // bombes et runes des coffres de la mine
      ...(GameState.lotClaims?.length ? { lotClaims: GameState.lotClaims.map(c => ({ ...c })) } : {}),   // lots de matériaux des coffres de la mine (#274)
      dailyMissions: {
        date:     GameState.dailyMissions.date,
        missions: GameState.dailyMissions.missions.map(m => ({
          id:      m.id,
          target:  m.target,
          reward:  { coins: m.reward.coins, gems: m.reward.gems },
          claimed: m.claimed,
          // Payée par le serveur (#83) : réclamée sans crédit local, jamais reproposée en mode OFF
          ...(m.serverPaid ? { serverPaid: true } : {}),
        })),
        baselineStats: GameState.dailyMissions.baselineStats
          ? { ...GameState.dailyMissions.baselineStats } : null,
      },
      seasonStats: { ...GameState.seasonStats },
      blockSeed:   GameState.blockSeed,
      blockSeq:    GameState.blockSeq,
      runeUse:     GameState.runeUse ? { effectId: GameState.runeUse.effectId, from: { ...GameState.runeUse.from } } : null,   // #144
      // Version du catalogue de blocs en usage (#77) : le serveur recalcule les PV avec ce catalogue
      blockCatalog: typeof Blocks !== 'undefined' ? Blocks.catalogVersion : undefined,
      block:       typeof Blocks !== 'undefined' && Blocks.current ? Blocks.snapshot() : this.loadedBlock,
    };
  },

  /**
   * Écrit l'état courant dans localStorage sans déclencher onSave (pas d'envoi cloud).
   * @param {number} [lastSaveTime]
   */
  writeLocal(lastSaveTime) {
    if (this.disabled) return;
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.serialize(lastSaveTime)));
    } catch (_) { /* localStorage indisponible */ }
  },

  /** true = cet onglet n'écrit plus rien (le jeu est ouvert dans un autre onglet, #18). */
  disabled: false,

  save() {
    if (this.disabled) return;
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.serialize()));
      if (typeof this.onSave === 'function') this.onSave();
    } catch (_) { /* localStorage indisponible */ }
  },

  // ── Chargement ────────────────────────────────────────────────────────────

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return false;
      this._applyParsed(this._migrate(JSON.parse(raw)));
      return true;
    } catch (_) {
      return false;
    }
  },

  /**
   * Applique un objet save (déjà parsé + migré) à GameState.
   * Utilisé par load() et loadFromData().
   */
  _applyParsed(data) {
    this.loadedSaveTime = data.lastSaveTime ?? null;

    // Portefeuille au centime (#113) : ancien reliquat microCarry converti UNE fois (pièces + centimes + coinSub)
    { const w = GameState.walletFromSave(data); GameState.coinsCents = w.cents; GameState.coinSub = w.sub; }
    GameState.gems         = data.gems          ?? 0;
    GameState.depth        = data.depth         ?? 1;
    GameState.pickaxeLevel = data.pickaxeLevel  ?? 1;
    GameState.damage       = data.damage        ?? 1;

    const u = data.upgrades ?? {};
    GameState.upgrades.luck          = u.luck          ?? 0;
    GameState.upgrades.bag           = u.bag           ?? 0;
    GameState.upgrades.treasure      = u.treasure      ?? 0;
    const claims = l => (Array.isArray(l) ? l : []).filter(c => c && Number.isSafeInteger(c.seq) && Number.isSafeInteger(c.depth)).slice(-100);
    GameState.treasureClaims = claims(data.treasureClaims);
    GameState.lootClaims     = claims(data.lootClaims);
    GameState.lotClaims      = claims(data.lotClaims);
    GameState.upgrades.autodig       = u.autodig       ?? 0;
    GameState.upgrades.fragment_shop = u.fragment_shop ?? 0;
    GameState.upgrades.block_reroll  = u.block_reroll  ?? 0;
    // Niveaux d'Auto-Dig payés en pièces cette saison (#129, bit 1 << niveau) : lu par le registre de gemmes
    if (Number.isInteger(u.autodig_coin_mask) && u.autodig_coin_mask > 0) GameState.upgrades.autodig_coin_mask = u.autodig_coin_mask & 0x7e;
    else delete GameState.upgrades.autodig_coin_mask;

    GameState.collection = Array.isArray(data.collection) ? data.collection : [];
    GameState.collectionMeta = (data.collectionMeta && typeof data.collectionMeta === 'object' && !Array.isArray(data.collectionMeta))
      ? data.collectionMeta : {};
    GameState.quests     = (data.quests && typeof data.quests === 'object') ? { ...data.quests } : {};

    const s = data.stats ?? {};
    GameState.stats.blocksDestroyed     = s.blocksDestroyed     ?? 0;
    GameState.stats.totalCoinsEarned    = s.totalCoinsEarned    ?? 0;
    GameState.stats.earnedCentsCarry    = Number.isSafeInteger(s.earnedCentsCarry) && s.earnedCentsCarry >= 0 && s.earnedCentsCarry < 100 ? s.earnedCentsCarry : 0;   // #113
    GameState.stats.gemsFound           = s.gemsFound           ?? 0;
    GameState.stats.chestsFound         = s.chestsFound         ?? 0;
    GameState.stats.totalUpgradesBought = s.totalUpgradesBought ?? 0;
    GameState.stats.minedByType         = s.minedByType && typeof s.minedByType === 'object' && !Array.isArray(s.minedByType) ? { ...s.minedByType } : {};
    GameState.stats.rageHits            = Number.isSafeInteger(s.rageHits) && s.rageHits >= 0 ? s.rageHits : 0;   // #166 : frappes éligibles (jauge, écart validé serveur)

    const dd = data.daily ?? {};
    GameState.daily.lastClaimDate = dd.lastClaimDate ?? null;
    GameState.daily.streakDay     = dd.streakDay     ?? 0;
    GameState.daily.history       = typeof Daily !== 'undefined' && Daily.sanitizeHistory ? Daily.sanitizeHistory(dd.history) : [];   // reçus de connexion (#116)

    const cb = data.coinBoost ?? {};
    GameState.coinBoost.multiplier = cb.multiplier ?? 1;
    GameState.coinBoost.expiresAt  = cb.expiresAt  ?? 0;

    const m = data.monetization ?? {};
    GameState.monetization.adLastWatched = m.adLastWatched ?? 0;
    GameState.monetization.pickaxeSkin   = m.pickaxeSkin   ?? null;

    GameState.relicFragments = data.relicFragments ?? 0;

    GameState.pickaxe = Save.pickaxeFrom(data.pickaxe);
    // Ancien reliquat de pièces (#81) : déjà intégré au portefeuille ci-dessus (#113), jamais recompté
    GameState.microCarry = { coins: 0 };

    const scb = data.shopChestsBought ?? {};
    GameState.shopChestsBought.simple  = scb.simple  ?? 0;
    GameState.shopChestsBought.rare    = scb.rare     ?? 0;
    GameState.shopChestsBought.antique = scb.antique  ?? 0;

    const rawRelics = data.relics;
    if (rawRelics && typeof rawRelics === 'object' && !Array.isArray(rawRelics)) {
      GameState.relics = {};
      for (const [id, level] of Object.entries(rawRelics)) {
        if (typeof level === 'number' && level >= 1) GameState.relics[id] = level;
      }
    } else {
      GameState.relics = {};
    }
    // relicBonuses est un cache : recalculé par Relics.applyBonuses() dans init()

    const dm = data.dailyMissions ?? {};
    GameState.dailyMissions.date = dm.date ?? null;
    GameState.dailyMissions.missions = Array.isArray(dm.missions)
      ? dm.missions.map(m => ({
          id:      String(m.id ?? ''),
          target:  Number(m.target ?? 0),
          reward:  { coins: Number(m.reward?.coins ?? 0), gems: Number(m.reward?.gems ?? 0) },
          claimed: Boolean(m.claimed),
          ...(m.serverPaid === true ? { serverPaid: true } : {}),
        }))
      : [];
    GameState.dailyMissions.baselineStats =
      (dm.baselineStats && typeof dm.baselineStats === 'object')
        ? { ...dm.baselineStats } : null;

    const ss = data.seasonStats ?? {};
    GameState.seasonStats.seasonId         = ss.seasonId         ?? 0;
    GameState.seasonStats.curve            = ss.curve === 1 ? 1 : 0;   // #266
    GameState.seasonStats.maxDepth         = ss.maxDepth         ?? 0;
    GameState.seasonStats.manualBlocks     = ss.manualBlocks     ?? 0;
    GameState.seasonStats.handFinalBlocks  = ss.handFinalBlocks  ?? 0;
    GameState.seasonStats.manualByType     = ss.manualByType && typeof ss.manualByType === 'object' && !Array.isArray(ss.manualByType) ? { ...ss.manualByType } : {};
    GameState.seasonStats.handFinalByType  = ss.handFinalByType && typeof ss.handFinalByType === 'object' && !Array.isArray(ss.handFinalByType) ? { ...ss.handFinalByType } : {};
    GameState.seasonStats.autoBlocks       = ss.autoBlocks       ?? 0;
    GameState.seasonStats.manualClicks     = ss.manualClicks     ?? 0;
    GameState.seasonStats.suspiciousScore  = ss.suspiciousScore  ?? 0;
    GameState.seasonStats.suspiciousBlocks = ss.suspiciousBlocks ?? 0;
    GameState.seasonStats.suspiciousValidBlocks = ss.suspiciousValidBlocks ?? 0;
    GameState.seasonStats.fastManualBlocks = ss.fastManualBlocks ?? 0;
    GameState.seasonStats.fastOnlyBlocks   = ss.fastOnlyBlocks   ?? 0;
    GameState.seasonStats.throttledHits    = ss.throttledHits    ?? 0;
    GameState.seasonStats.regularityScore  = ss.regularityScore  ?? 0;
    GameState.seasonStats.isActive         = ss.isActive         ?? false;

    GameState.blockSeed = Number.isSafeInteger(data.blockSeed) && data.blockSeed > 0 ? data.blockSeed : 0;
    GameState.blockSeq  = Number.isSafeInteger(data.blockSeq)  && data.blockSeq  > 0 ? data.blockSeq  : 0;
    this.loadedBlock    = (data.block && typeof data.block === 'object') ? { ...data.block } : null;
    // Runes (#144) : blocs transformés déjà cassés pour l'effet actif (compte du serveur, jamais de pièces)
    const ru = data.runeUse;
    GameState.runeUse = ru && typeof ru === 'object' && Number.isSafeInteger(ru.effectId) && ru.effectId > 0 && ru.from && typeof ru.from === 'object' && !Array.isArray(ru.from)
      ? { effectId: ru.effectId, from: Object.fromEntries(Object.entries(ru.from).filter(([k, v]) => /^[a-z0-9_]{1,40}$/.test(k) && Number.isSafeInteger(v) && v > 0)) }
      : null;

    // Objectifs personnels retirés (#217) : solde unique d'une partie d'avant la version 17. `data` garde son ancienne version :
    // relue avant d'avoir été réécrite, elle donne le même résultat.
    if ((data.saveVersion ?? 0) < 17 && typeof Quests !== 'undefined') Quests.settle();
  },

  /**
   * Charge une sauvegarde depuis un objet brut (sauvegarde cloud).
   * Applique les mêmes migrations que load().
   * @param   {object} rawData  Objet JS non stringifié (ex: réponse de /api/me/save)
   * @returns {boolean}
   */
  loadFromData(rawData) {
    try {
      this._applyParsed(this._migrate(rawData));
      return true;
    } catch (_) {
      return false;
    }
  },

  /** État de la pioche à charges (#71) relu d'une sauvegarde, valeurs invalides → défaut. */
  pickaxeFrom(raw) {
    const p = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const int = v => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
    const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
    return {
      charges: num(p.charges), at: num(p.at) ?? 0, depleted: p.depleted === true,
      capLevel: int(p.capLevel), speedLevel: int(p.speedLevel),
      fullHits: int(p.fullHits), refilled: int(p.refilled), refillCoins: int(p.refillCoins),
      freeHits: int(p.freeHits), saved: int(p.saved), saveCarry: (num(p.saveCarry) ?? 0) < 1 ? (num(p.saveCarry) ?? 0) : 0,   // pioche économe (#81 v2)
    };
  },

  // ── Reset ─────────────────────────────────────────────────────────────────

  /**
   * Purge complète de la progression locale (déconnexion, #18) : le compte suivant
   * part d'une sauvegarde vierge, achats cosmétiques compris (ils appartiennent au compte).
   */
  purge() {
    try { localStorage.removeItem(this.KEY); } catch (_) {}
    GameState.reset();
    GameState.monetization = { adLastWatched: 0, pickaxeSkin: null };
    GameState.pickaxe      = Save.pickaxeFrom(null);
    GameState.microCarry   = { coins: 0 };
    GameState.coinSub      = 0;
    GameState.seasonStats  = { seasonId: 0, curve: 0, maxDepth: 0, manualBlocks: 0, handFinalBlocks: 0, handFinalByType: {}, manualByType: {}, autoBlocks: 0, manualClicks: 0, suspiciousScore: 0, suspiciousBlocks: 0, suspiciousValidBlocks: 0, fastManualBlocks: 0, fastOnlyBlocks: 0, throttledHits: 0, regularityScore: 0, isActive: false };
    GameState.blockSeed    = 0;
    GameState.blockSeq     = 0;
    this.loadedSaveTime = null;
    this.loadedBlock    = null;
  },

  reset() {
    // On conserve la clé mais on sauvegarde juste la progression game
    // (GameState.reset() ne touche pas monetization, donc les skins persistent)
    localStorage.removeItem(this.KEY);
    GameState.reset();
  },

  // ── Migration ─────────────────────────────────────────────────────────────

  _migrate(data) {
    const v = data.saveVersion ?? 0;

    if (v < 1) {
      data.gems  = 0;
      data.stats = { blocksDestroyed: 0, totalCoinsEarned: 0, gemsFound: 0, chestsFound: 0 };
      data.saveVersion = 1;
    }
    if (v < 2) {
      data.upgrades = { luck: 0, bag: 0, autodig: 0 };
      data.saveVersion = 2;
    }
    if (v < 3) {
      data.collection = [];
      data.quests     = {};
      if (data.stats) data.stats.totalUpgradesBought = 0;
      data.saveVersion = 3;
    }
    if (v < 4) {
      data.daily     = { lastClaimDate: null, streakDay: 0 };
      data.coinBoost = { multiplier: 1, expiresAt: 0 };
      data.saveVersion = 4;
    }
    if (v < 5) {
      data.monetization = { adLastWatched: 0, pickaxeSkin: null };
      data.saveVersion = 5;
    }
    if (v < 6) {
      data.relicFragments = 0;
      data.saveVersion = 6;
    }
    if (v < 7) {
      data.dailyMissions = { date: null, missions: [], baselineStats: null };
      data.saveVersion = 7;
    }
    if (v < 8) {
      data.relics = [];
      data.saveVersion = 8;
    }
    if (v < 9) {
      // lastSaveTime est un champ hors-GameState : aucune migration nécessaire
      data.saveVersion = 9;
    }
    if (v < 10) {
      data.seasonStats = { seasonId: 0, maxDepth: 0, manualBlocks: 0, isActive: false };
      data.saveVersion = 10;
    }
    if (v < 11) {
      data.seasonStats = {
        ...(data.seasonStats ?? {}),
        autoBlocks:      0,
        manualClicks:    0,
        suspiciousScore: 0,
      };
      data.saveVersion = 11;
    }
    if (v < 12) {
      data.seasonStats = { ...(data.seasonStats ?? {}), regularityScore: 0 };
      data.saveVersion = 12;
    }
    if (v < 13) {
      if (data.upgrades) {
        data.upgrades.fragment_shop = data.upgrades.fragment_shop ?? 0;
        data.upgrades.block_reroll  = data.upgrades.block_reroll  ?? 0;
      }
      data.saveVersion = 13;
    }
    if (v < 14) {
      // Ancien format : tableau de strings → objet { id: niveau }
      if (Array.isArray(data.relics)) {
        const obj = {};
        for (const id of data.relics) {
          if (typeof id === 'string') obj[id] = 1;
        }
        data.relics = obj;
      } else if (!data.relics || typeof data.relics !== 'object') {
        data.relics = {};
      }
      data.saveVersion = 14;
    }
    if (v < 15) {
      data.shopChestsBought = { simple: 0, rare: 0, antique: 0 };
      data.saveVersion = 15;
    }
    if (v < 16) {
      // Pas de bloc sauvegardé : _applyParsed() laisse graine et numéro à 0 et le premier
      // bloc tiré crée la graine (aucune donnée existante modifiée).
      data.saveVersion = 16;
    }

    return data;
  },
};
