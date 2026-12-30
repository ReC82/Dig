/**
 * chests.js
 * Tables de récompenses des coffres et logique d'ouverture.
 * Dépend de : GameState
 *
 * Chaque coffre correspond à un rarityKey de blocks.js :
 *   commun  → Vieille caisse
 *   rare    → Coffre en bois
 *   epique  → Coffre en fer
 */
const Chests = {

  // ── Tables de récompenses ─────────────────────────────────────────────────
  // Chaque entrée : { weight, type, + champs selon type }
  //   coins  → { min, max }   (coins aléatoires dans [min, max])
  //   relics → { amount }     (fragments de relique fixes)
  //   boost  → { mult, minutes }
  TABLES: {
    commun: [
      { weight: 50, type: 'coins',  min:  80, max:  180 },
      { weight: 30, type: 'coins',  min: 200, max:  400 },
      { weight: 20, type: 'relics', amount: 1 },
    ],
    rare: [
      { weight: 40, type: 'coins',  min: 300, max:  600 },
      { weight: 30, type: 'relics', amount: 1 },
      { weight: 20, type: 'boost',  mult: 2, minutes: 3 },
      { weight: 10, type: 'relics', amount: 2 },
    ],
    epique: [
      { weight: 30, type: 'coins',  min: 600, max: 1200 },
      { weight: 25, type: 'boost',  mult: 3, minutes: 5 },
      { weight: 25, type: 'relics', amount: 2 },
      { weight: 20, type: 'relics', amount: 3 },
    ],
  },

  /**
   * Remplace les tables par celles publiées dans l'admin (#37, GET /api/shop/chests → `mined`).
   * Réponse absente ou incomplète → tables actuelles conservées (hors ligne : jeu inchangé).
   * @returns {boolean} true si les tables ont été appliquées
   */
  applyTables(mined) {
    if (!mined || typeof mined !== 'object') return false;
    const ok = row => row && row.weight > 0 && (
      (row.type === 'coins'  && Number.isInteger(row.min) && Number.isInteger(row.max) && row.min <= row.max) ||
      (row.type === 'relics' && Number.isInteger(row.amount) && row.amount > 0) ||
      (row.type === 'boost'  && row.mult > 1 && row.minutes > 0) || row.type === 'bomb' || row.type === 'rune');
    for (const key of Object.keys(this.TABLES)) {
      if (!Array.isArray(mined[key]) || !mined[key].length || !mined[key].every(ok)) return false;
    }
    for (const key of Object.keys(this.TABLES)) this.TABLES[key] = mined[key];
    return true;
  },

  /** Lots de matériaux en plus de la récompense (#274, champ `minedMaterials`) ; null tant que les tables ne sont pas reçues. */
  LOTS: null,
  applyLots(materials) {
    const next = materials ?? {};
    if (!DigChestLots.valid(next)) return false;
    this.LOTS = next;
    return true;
  },
  /** « +5 Pierre, +3 Charbon » */
  lotLabel(lot) { return (lot ?? []).map(i => `+${i.qty} ${this.materialName(i.item)}`).join(', '); },
  materialName(id) { const b = Blocks.byId(id); return b ? Blocks.displayName(b) : id; },

  // ── Utilitaires ───────────────────────────────────────────────────────────

  _rand(min, max, random = Math.random) {
    return min + Math.floor(random() * (max - min + 1));
  },

  _pick(table, random = Math.random) {
    const total = table.reduce((s, r) => s + r.weight, 0);
    let rand = random() * total;
    for (const row of table) {
      rand -= row.weight;
      if (rand <= 0) return row;
    }
    return table[table.length - 1];
  },

  // ── Ouverture ─────────────────────────────────────────────────────────────

  /**
   * Tire une récompense SANS l'appliquer (ouverture simulée des clés de recette, #182).
   * @param {string} rarityKey  'commun' | 'rare' | 'epique'
   * @param {Function} [random]  générateur (reproductible pour un coffre-bloc, #35)
   * Bombe ou rune (#147) : `amount` = pièces rendues à la place si elle ne peut pas être versée (même tirage que server/mineLoot.js).
   * @returns {{ type: string, amount?: number, mult?: number, minutes?: number, pending?: boolean }}
   */
  roll(rarityKey, random = Math.random) {
    const table = this.TABLES[rarityKey] ?? this.TABLES.commun, entry = this._pick(table, random);
    if (entry.type === 'bomb' || entry.type === 'rune') {
      const main = table.find(r => r.type === 'coins' && !r.jackpot) ?? table.find(r => r.type === 'coins');
      return { type: entry.type, pending: true, amount: main ? this._rand(main.min, main.max, random) : 0 };
    }
    if (entry.type === 'coins')  return { type: 'coins', amount: this._rand(entry.min, entry.max, random) };
    if (entry.type === 'relics') return { type: 'relics', amount: entry.amount + (GameState.relicBonuses?.relicFragmentBonus ?? 0) };
    if (entry.type === 'boost')  return { type: 'boost', mult: entry.mult, minutes: entry.minutes };
    return { type: entry.type };
  },

  /**
   * Tire une récompense, l'applique à GameState et la retourne (mêmes paramètres que `roll`). Bombe ou rune : rien n'est crédité ici, le
   * serveur décide (`account`) ; sans compte, la ligne de pièces à la place.
   */
  open(rarityKey, random = Math.random, { account = false } = {}) {
    let result = this.roll(rarityKey, random);
    if (result.pending && !account) result = { type: 'coins', amount: result.amount };
    if (result.type === 'coins') {
      GameState.addCoins(result.amount);
      GameState.stats.totalCoinsEarned += result.amount;
    } else if (result.type === 'relics') {
      GameState.relicFragments += result.amount;
    } else if (result.type === 'boost') {
      GameState.setCoinBoost(result.mult, result.minutes * 60_000);
    }
    return result;
  },

  /**
   * Contenus notés au Journal (#189), liste explicite des types des tables (mine #37 et boutique #20/#147) : fragments
   * de relique, objet de collection, bombe, rune. Jamais les pièces (même un gros lot) ni les boosts de quelques minutes.
   */
  REMARKABLE_TYPES: ['relics', 'collection', 'bomb', 'rune'],
  isRemarkable(reward) { return !!reward && !reward.pending && this.REMARKABLE_TYPES.includes(reward.type); },

  // ── Libellé ───────────────────────────────────────────────────────────────

  /** Retourne le texte affiché dans la popup de coffre. */
  rewardLabel(reward) {
    if (reward.pending) return t('ui.chest_reward_pending');   // #147 : bombe ou rune en cours de versement par le serveur
    if (reward.type === 'bomb' || reward.type === 'rune') return _shopChestRewardLabel(reward);
    // Trésors (#147) : « 185 × 25 = 4 625 pièces »
    if (reward.type === 'coins' && reward.mult > 1) {
      const n = v => v.toLocaleString(I18n.getCurrent());
      return t('ui.chest_reward_coins_mult', { base: n(reward.amount), mult: n(reward.mult), amount: n(reward.amount * reward.mult) });
    }
    if (reward.type === 'coins')
      return t('ui.chest_reward_coins', { amount: reward.amount });
    if (reward.type === 'relics')
      return t('ui.chest_reward_relics', { amount: reward.amount, s: reward.amount > 1 ? 's' : '' });
    if (reward.type === 'boost')
      return t('ui.chest_reward_boost', { mult: reward.mult, minutes: reward.minutes });
    return '';
  },
};
