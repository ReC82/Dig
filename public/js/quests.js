/**
 * quests.js — anciens objectifs personnels, retirés du jeu (#217, décision du propriétaire du 28/12/2026).
 * Dépend de : GameState
 *
 * Il n'y a plus ni écran ni nouvel objectif. Il reste le solde des parties d'avant le retrait : la récompense d'un objectif déjà
 * atteint mais pas encore versé est créditée au chargement (Save, saveVersion < 17), une seule fois grâce à `GameState.quests`.
 * Les objectifs accomplis restent dans la sauvegarde.
 */
const Quests = {

  DEFS: [
    { id: 'break10',  reward: { coins: 50,  gems: 0 }, check: () => GameState.stats.blocksDestroyed >= 10 },
    { id: 'depth25',  reward: { coins: 100, gems: 0 }, check: () => GameState.depth >= 25 },
    { id: 'coins100', reward: { coins: 30,  gems: 0 }, check: () => GameState.stats.totalCoinsEarned >= 100 },
    { id: 'find_gem', reward: { coins: 200, gems: 1 }, check: () => GameState.stats.gemsFound >= 1 },
    { id: 'upgrade5', reward: { coins: 150, gems: 0 }, check: () => GameState.stats.totalUpgradesBought >= 5 },
  ],

  /** Verse les récompenses déjà gagnées et jamais versées ; un objectif déjà payé ne l'est plus jamais. */
  settle() {
    for (const def of this.DEFS) {
      if (GameState.quests[def.id] === true || !def.check()) continue;
      GameState.quests[def.id] = true;
      GameState.addCoins(def.reward.coins);
      GameState.gems += def.reward.gems;
    }
  },
};
