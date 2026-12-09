/**
 * blockTrace.js — Calcul des pièces d'un bloc détruit, UNIQUE pour le jeu et pour sa fiche détaillée (#133).
 * Partagé par le navigateur (main.js crédite avec, hudSheets.js l'affiche) et Node (tests) : aucune dépendance.
 *
 * Avant #133, la destruction d'un bloc (main.js), la ligne sous le bloc (Upgrades.getRewardBreakdown) et la
 * fiche Pièces (#108) recopiaient chacune l'expression ; la fiche multipliait même dans un autre ordre, ce qui
 * peut changer l'arrondi au supérieur d'un flottant. Désormais une seule fonction calcule, dans l'ORDRE EXACT
 * du moteur depuis #20/#47/#68/#81/#113 (aucune formule économique modifiée) :
 *
 *   brut       = ((((pièces du bloc × Sac·Relique·Réglage) × boost) × bonus du jour)     groupe multiplicatif
 *   principal  = ⌈brut⌉                                                                   arrondi au supérieur
 *   part %     = brut × (Σ % des souvenirs et trophées actifs) / 100                       groupe additif, sur le BRUT
 *   millièmes  = arrondi(part × 1 000 000) → centimes crédités tout de suite + reste < 0,01 gardé (coinSub)
 *   crédit     = principal × 100 + centimes (en centimes)
 *
 * Rien n'est envoyé au serveur : la trace se calcule localement, sans appel réseau par coup.
 */
(function (root) {
  'use strict';

  const SUB_PER_CENT = 10_000;   // millionièmes de pièce par centime (#113, GameState.SUB_PER_CENT)
  const MICRO = 1_000_000;

  /**
   * Pièces d'un bloc normal détruit (fonction pure).
   * @param {{ reward: number, rewardMult?: number, boostMult?: number, dayMult?: number, pct?: number, sub?: number }} p
   *   rewardMult = Upgrades.getRewardMultiplier() (Sac × relique × réglage de saison, dans cet ordre)
   * @returns {{ base: number, raw: number, main: number, pct: number, part: number, micro: number,
   *   partCents: number, subBefore: number, subAfter: number, creditedCents: number, expected: number }}
   *   `expected` = récompense prévue exacte, en pièces (principal + part %, avant mise en réserve) ;
   *   `creditedCents` = crédit final ajouté au solde par CE bloc.
   */
  function coins({ reward, rewardMult = 1, boostMult = 1, dayMult = 1, pct = 0, sub = 0 } = {}) {
    const base = Number(reward) > 0 ? Number(reward) : 0;
    const raw = base * rewardMult * boostMult * dayMult;   // même association que main.js (ne pas regrouper les facteurs)
    const main = Math.ceil(raw);
    const p = Number(pct) > 0 ? Number(pct) : 0;
    const part = p > 0 && base > 0 ? raw * p / 100 : 0;
    const micro = part > 0 ? Math.max(0, Math.round(part * MICRO)) : 0;   // GameState.addMicroCoins arrondit ainsi
    const s0 = Number.isSafeInteger(sub) && sub >= 0 && sub < SUB_PER_CENT ? sub : 0;
    const tot = s0 + micro;
    const partCents = Math.floor(tot / SUB_PER_CENT);
    return { base, raw, main, pct: p, part, micro, partCents, subBefore: s0, subAfter: tot - partCents * SUB_PER_CENT,
      creditedCents: main * 100 + partCents, expected: main + part };
  }

  /**
   * Même calcul, avec l'état courant du jeu (navigateur) : appelé par la destruction d'un bloc (main.js) ET par
   * la fiche du bloc. Bonus « % de pièces » des souvenirs/trophées : MicroBonus.coinsPct (mêmes bornes).
   */
  function coinsNow(reward, blockType, nowMs = Date.now()) {
    /* global GameState, Upgrades, MicroBonus */
    const list = Array.isArray(GameState.eventBonuses) ? GameState.eventBonuses : [];
    const pct = list.length ? MicroBonus.coinsPct(list, { block: blockType, cap: GameState.eventBonusCaps?.coinsPct, nowMs }) : 0;
    return coins({
      reward,
      rewardMult: Upgrades.getRewardMultiplier(),
      boostMult: GameState.getCoinBoostMultiplier(nowMs),
      dayMult: typeof GameState.getDayBoostMultiplier === 'function' ? GameState.getDayBoostMultiplier(nowMs) : 1,
      pct,
      sub: GameState.coinSub,
    });
  }

  /** Coups nécessaires pour `hp` PV à `damage` par coup (centièmes entiers, comme Blocks.hitsToBreak). */
  function hitsToBreak(hp, damage) {
    const c = v => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) : 0);
    const d = c(damage);
    return d > 0 ? Math.ceil(Math.max(0, c(hp)) / d) : Infinity;
  }

  const api = { coins, coinsNow, hitsToBreak, SUB_PER_CENT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BlockTrace = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
