/**
 * pickaxeCharges.js — Pioche à charges (#71, bêta).
 * Dépend de : GameState
 *
 * Réserve de coups : chaque coup MANUEL à pleine puissance consomme 1 charge (quels que soient les PV
 * du bloc ou la profondeur). À 0, la pioche est émoussée : 1 dégât par coup, sans les bonus de la
 * pioche (niveau, relique Œil du mineur), et les coups ne consomment plus rien jusqu'à ce que la
 * réserve remonte au seuil de reprise. Recharge continue, y compris hors ligne (calculée à partir de
 * l'horodatage `at`). L'Auto-Dig et les bonus de pièces ne sont pas concernés. Jamais de blocage.
 *
 * Inactif tant que le serveur ne l'active pas pour ce joueur (GET /api/pickaxe/config, drapeau OFF par
 * défaut) : le jeu est alors strictement inchangé, la réserve sauvegardée n'est pas touchée.
 * Mêmes formules que server/pickaxeCharges.js (vérifiées par test).
 *
 * État sauvegardé (GameState.pickaxe) :
 *   charges    : réserve (décimale : la recharge est continue)
 *   at         : horodatage (ms) de la dernière mise à jour de la réserve
 *   depleted   : true après une panne, jusqu'au seuil de reprise
 *   capLevel, speedLevel : niveaux des arbres permanents achetés en gemmes
 *   fullHits   : coups à pleine puissance (cumul, contrôle serveur)
 *   refilled   : charges achetées en pièces (cumul, contrôle serveur) ; refillCoins : pièces dépensées
 *   freeHits   : coups gratuits d'une Potion de Dextérité (#275, cumul, contrôle serveur)
 *   saved      : coups à pleine puissance gratuits « pioche économe » des souvenirs (#81 v2, cumul, contrôle serveur)
 *   saveCarry  : report de la pioche économe, dans [0, 1) (déterministe : 2 % = 1 coup gratuit sur 50)
 */
const PickaxeCharges = {

  /** Configuration effective (null = inactif). */
  config: null,

  isActive() { return !!this.config?.enabled; },

  /** Applique la configuration reçue du serveur. @returns {boolean} true si l'état actif a changé */
  applyConfig(cfg, now = Date.now()) {
    const was = this.isActive();
    if (was) this.sync(now);   // #160 : la recharge passée se calcule avec l'ancienne capacité, une capacité plus grande n'offre aucune charge
    this.config = cfg && cfg.enabled === true && Number.isFinite(cfg.capacity) && Number.isFinite(cfg.regenSeconds)
      && Array.isArray(cfg.capacityMult) && Array.isArray(cfg.speedMult) ? cfg : null;
    if (this.isActive()) this._ensureState(now);
    return was !== this.isActive();
  },

  _ensureState(now) {
    const p = GameState.pickaxe;
    // Première activation : réserve pleine
    if (!Number.isFinite(p.charges) || !Number.isFinite(p.at) || p.at <= 0) {
      p.charges = this.capacity();
      p.at = now;
      p.depleted = false;
    }
  },

  _level(v, list) {
    return Number.isSafeInteger(v) && v >= 0 ? Math.min(v, list.length - 1) : 0;
  },

  capacity(capLevel = GameState.pickaxe.capLevel) {
    const c = this.config;
    if (!c) return 0;
    const base = Math.round(c.capacity * c.capacityMult[this._level(capLevel, c.capacityMult)]);
    return c.capacityPct > 0 ? Math.round(base * (100 + c.capacityPct) / 100) : base;   // #160 : Endurance du mineur
  },

  regenSeconds(speedLevel = GameState.pickaxe.speedLevel) {
    const c = this.config;
    return c ? c.regenSeconds * c.speedMult[this._level(speedLevel, c.speedMult)] : 0;
  },

  /** Réserve à recharger avant le retour des bonus après une panne. */
  resumeAt() {
    return Math.max(1, Math.ceil((this.config?.resumeThreshold ?? 0) * this.capacity()));
  },

  /** Recharge jusqu'à `now` (horloge locale ; une date future est ignorée) et fin de panne au seuil. */
  sync(now = Date.now()) {
    if (!this.isActive()) return;
    const p = GameState.pickaxe;
    this._ensureState(now);
    const cap = this.capacity();
    // Surplus (#71, 05/12) : après une baisse de la base, une réserve au-dessus du maximum est conservée
    // (jamais rognée) mais ne se recharge pas ; la recharge reprend une fois sous le maximum.
    if (now > p.at) {
      if (p.charges < cap) p.charges = Math.min(cap, p.charges + (now - p.at) / 1000 / this.regenSeconds());
      p.at = now;
    } else if (now < p.at - 60_000) {
      p.at = now;   // horloge reculée (autre appareil) : pas de recharge négative ni d'attente
    }
    if (p.depleted && p.charges >= this.resumeAt()) p.depleted = false;
  },

  /** true si le prochain coup est à pleine puissance. */
  isFull(now = Date.now()) {
    if (!this.isActive()) return true;
    this.sync(now);
    return !GameState.pickaxe.depleted && GameState.pickaxe.charges >= 1;
  },

  /**
   * Coup manuel : consomme une charge si possible et renvoie les dégâts du coup.
   * @param {number} fullDamage  dégâts normaux (GameState.damage)
   * @param {number} savePct     pioche économe des souvenirs (#81 v2), % de coups gratuits (somme des souvenirs, bornée à 100 %)
   * @param {boolean} free       Potion de Dextérité active (#275) : aucune charge consommée, pioche économe laissée intacte
   * @returns {{ damage: number, full: boolean, emptied: boolean, saved: boolean, free?: true }}
   */
  hit(fullDamage, now = Date.now(), savePct = 0, free = false) {
    if (!this.isActive()) return { damage: fullDamage, full: true, emptied: false, saved: false };
    const p = GameState.pickaxe;
    if (!this.isFull(now)) return { damage: 1, full: false, emptied: false, saved: false };
    let saved = false;
    if (!free && savePct > 0 && typeof MicroBonus !== 'undefined') {
      const st = MicroBonus.chargeSaveStep(p.saveCarry, savePct);
      p.saveCarry = st.carry;
      saved = st.free;
    }
    if (free) p.freeHits = (p.freeHits || 0) + 1;
    else if (saved) p.saved = (p.saved || 0) + 1;
    else p.charges -= 1;
    p.fullHits = (p.fullHits || 0) + 1;
    let emptied = false;
    if (p.charges < 1) { p.depleted = true; emptied = true; }
    return { damage: fullDamage, full: true, emptied, saved, ...(free ? { free: true } : {}) };
  },

  /** Millisecondes avant le retour des bonus (0 si la pioche n'est pas émoussée). */
  msUntilResume(now = Date.now()) {
    if (!this.isActive()) return 0;
    this.sync(now);
    const p = GameState.pickaxe;
    if (!p.depleted) return 0;
    return Math.max(0, (this.resumeAt() - p.charges) * this.regenSeconds() * 1000);
  },

  /**
   * Millisecondes avant la prochaine charge entière (#145 : rend la recharge visible, y compris en panne).
   * 0 si la réserve est pleine ou au-dessus du maximum (pas de recharge).
   */
  msUntilNextCharge(now = Date.now()) {
    if (!this.isActive()) return 0;
    this.sync(now);
    const c = GameState.pickaxe.charges;
    if (c >= this.capacity()) return 0;
    const frac = c - Math.floor(c);
    return Math.max(0, (1 - frac) * this.regenSeconds() * 1000);
  },

  /**
   * État de la panne pour l'affichage (#145) : réserve réelle, seuil de reprise, part déjà rechargée vers
   * ce seuil (0–1), prochaine charge et temps restant jusqu'à la puissance normale. null hors panne.
   * @returns {{ charges: number, resumeAt: number, progress: number, nextMs: number, resumeMs: number } | null}
   */
  bluntStatus(now = Date.now()) {
    if (!this.isActive()) return null;
    this.sync(now);
    const p = GameState.pickaxe;
    if (!p.depleted) return null;
    const resumeAt = this.resumeAt();
    return {
      charges: Math.max(0, p.charges),
      resumeAt,
      progress: Math.max(0, Math.min(1, p.charges / resumeAt)),
      nextMs: this.msUntilNextCharge(now),
      resumeMs: this.msUntilResume(now),
    };
  },

  /** Réserve au-dessus du maximum (surplus conservé après une baisse de la base), 0 sinon. */
  surplus(now = Date.now()) {
    if (!this.isActive()) return 0;
    this.sync(now);
    return Math.max(0, GameState.pickaxe.charges - this.capacity());
  },

  /** Secondes pour remplir une réserve vide au niveau actuel (capacité × recharge). */
  fullRefillSeconds() {
    return this.isActive() ? this.capacity() * this.regenSeconds() : 0;
  },

  /** Millisecondes avant la réserve pleine. */
  msUntilFull(now = Date.now()) {
    if (!this.isActive()) return 0;
    this.sync(now);
    return Math.max(0, (this.capacity() - GameState.pickaxe.charges) * this.regenSeconds() * 1000);
  },

  // ── Recharges partielles en pièces ─────────────────────────────────────────

  /** Prix en pièces de `add` charges à cette profondeur (indexé comme la récompense des blocs). */
  refillCost(add, depth = GameState.depth) {
    const d = Number.isFinite(depth) && depth >= 1 ? Math.floor(depth) : 1;
    return Math.ceil(add * (this.config?.refillCoinsPerCharge ?? 0) * (1 + (d - 1) * 0.05));
  },

  /** Prix d'une charge (non arrondi) à cette profondeur : affiché pour expliquer le tarif (#109). */
  refillPricePerCharge(depth = GameState.depth) {
    const d = Number.isFinite(depth) && depth >= 1 ? Math.floor(depth) : 1;
    return (this.config?.refillCoinsPerCharge ?? 0) * (1 + (d - 1) * 0.05);
  },

  /**
   * Offre d'une formule (+pct % de la capacité) : charges RÉELLEMENT ajoutées (plafonnées par la place
   * libre, en charges entières) et coût proportionnel, jamais de surfacturation près du maximum.
   * `fill` : la formule est plafonnée par la place libre (elle complète la réserve).
   * @returns {{ pct, add, nominal, fill, cost, affordable }}
   */
  refillOffer(pct, now = Date.now()) {
    this.sync(now);
    const cap = this.capacity();
    const room = Math.max(0, Math.floor(cap - GameState.pickaxe.charges));
    const nominal = Math.round(cap * pct / 100);
    const add = Math.min(room, nominal);
    const cost = this.refillCost(add);
    return { pct, add, nominal, fill: nominal >= room, cost, affordable: add > 0 && GameState.canAfford(cost) };
  },

  /**
   * Offres à afficher (#109) : les formules qui entrent entières dans la réserve, puis UNE seule offre
   * « Compléter la réserve » pour toutes celles que la place libre ramène au même nombre de charges
   * (même quantité, même prix : jamais trois choix trompeurs). `same` liste les formules regroupées ;
   * l'achat passe par la plus petite d'entre elles (même résultat que les autres).
   * @returns {Array<{ pct, add, nominal, fill, cost, affordable, same: number[] }>}
   */
  refillOffers(now = Date.now()) {
    if (!this.isActive()) return [];
    const out = [];
    let fill = null;
    for (const pct of this.config.refillPacks || []) {
      const o = this.refillOffer(pct, now);
      if (!o.fill) { out.push({ ...o, same: [pct] }); continue; }
      if (fill) fill.same.push(pct);
      else fill = { ...o, same: [pct] };
    }
    if (fill) out.push(fill);
    return out;
  },

  /**
   * Achète une recharge partielle au prix recalculé à l'instant de l'achat (la recharge automatique a pu
   * avancer : jamais de paiement pour une charge déjà revenue seule).
   * @param {number} [maxCost]  devis affiché : refus si le prix recalculé est plus élevé (profondeur
   *                            gagnée entre-temps) — le joueur ne paie jamais plus que le devis vu.
   * @returns {object|null} l'offre appliquée, null si refusée (rien n'est débité)
   */
  buyRefill(pct, now = Date.now(), maxCost = Infinity) {
    if (!this.isActive() || !(this.config.refillPacks || []).includes(pct)) return null;
    const o = this.refillOffer(pct, now);
    if (!o.affordable || !(o.cost <= maxCost)) return null;
    const p = GameState.pickaxe;
    const cap = this.capacity();
    if (!GameState.spendCoins(o.cost)) return null;   // fonds comparés en centimes (#113)
    // Compléter la réserve : la fraction de charge en cours de recharge (< 1) est offerte, la réserve
    // affiche bien son maximum ; seules les charges entières sont facturées et comptées.
    p.charges = o.fill ? Math.max(p.charges, cap) : Math.min(cap, p.charges + o.add);
    p.refilled = (p.refilled || 0) + o.add;
    p.refillCoins = (p.refillCoins || 0) + o.cost;
    if (p.depleted && p.charges >= this.resumeAt()) p.depleted = false;
    return o;
  },

  // ── Arbres permanents en gemmes ─────────────────────────────────────────────

  /**
   * Prochain niveau d'un arbre ('cap' ou 'speed') : valeur actuelle, suivante et prix ; null au maximum.
   * @returns {{ kind, level, price, now, next, affordable } | null}
   */
  treeNext(kind) {
    if (!this.isActive()) return null;
    const c = this.config;
    const p = GameState.pickaxe;
    const isCap = kind === 'cap';
    const mult = isCap ? c.capacityMult : c.speedMult;
    const prices = isCap ? c.capacityPrices : c.speedPrices;
    const level = this._level(isCap ? p.capLevel : p.speedLevel, mult);
    if (level >= mult.length - 1) return null;
    const price = prices[level];
    const now  = isCap ? this.capacity(level) : this.regenSeconds(level);
    const next = isCap ? this.capacity(level + 1) : this.regenSeconds(level + 1);
    return { kind, level, maxLevel: mult.length - 1, price, now, next, affordable: GameState.gems >= price };
  },

  /** Achète le niveau suivant d'un arbre (gemmes). La réserve gagnée en capacité n'est pas remplie. */
  buyTree(kind, now = Date.now()) {
    const o = this.treeNext(kind);
    if (!o || !o.affordable) return null;
    this.sync(now);   // recharge acquise à l'ancienne vitesse
    GameState.spendGems(o.price);
    if (kind === 'cap') GameState.pickaxe.capLevel = o.level + 1;
    else GameState.pickaxe.speedLevel = o.level + 1;
    return o;
  },
};
