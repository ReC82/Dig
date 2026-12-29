'use strict';
/** survivalData.js — Épreuve des profondeurs (#245) : décor, faune et barème des récompenses. Données seulement ; règles de combat : survivalCore.js. */
const { RULES } = require('./survivalCore');

const ARENA = { id: 'profondeurs', image: '/assets/creatures/caves/v4/profondeurs.webp' };
/** Faune montrée à tous ; s'y ajoutent les espèces que CE joueur a déjà fait éclore : aucune espèce encore cachée n'est dévoilée. */
const FAUNA = ['karsto', 'hexlo', 'mousselin'];
const POOL_MAX = 8;

/**
 * Seuils du jour : chacun payé une fois par compte et par jour de Bruxelles, au Digling engagé (XP) et à l'inventaire. Repère : une expédition ordinaire de
 * 30 min rapporte 5 XP et 2 à 4 bois, une victoire de grotte 10 XP. Un joueur qui atteint la vague 10 touche 9 XP par jour, moins de deux expéditions.
 */
const DEFAULTS = {
  staminaCost: 15, rules: RULES,
  tiers: [
    { wave: 3, xp: 2, items: { bois: 2 } }, { wave: 5, xp: 3, items: { herbes: 2, baies: 1 } }, { wave: 10, xp: 4, items: { bois: 3, roseau: 2 } },
    { wave: 15, xp: 5, items: { viande: 2, herbes: 3 } }, { wave: 20, xp: 6, items: { cuir: 1, croc: 1 } },
  ],
  firsts: [{ wave: 5, sealId: 'frappe_fissurante' }, { wave: 10, sealId: 'voile_mineral' }, { wave: 20, sealId: 'second_souffle' }],   // une fois par compte, à vie
};
const REWARD_ITEMS = ['bois', 'herbes', 'baies', 'roseau', 'insectes', 'viande', 'cuir', 'croc'];
const LIMITS = {
  staminaCost: [0, 100], wave: [1, 200], xp: [0, 20], qty: [0, 20], tiers: 8, firsts: 5,
  rules: { levelPct: [0, 10], choiceEvery: [1, 10], healPct: [1, 30], shieldPct: [1, 40], bossEvery: [2, 20], maxWaves: [10, 200] },
  foe: { hp: [[10, 200], [0.5, 30]], atk: [[1, 50], [0.1, 10]], def: [[0, 100], [0, 10]], shield: [[0, 100], [0, 10]], speed: [[0, 50], [0, 5]] },   // jamais de pas nul en PV ni en attaque : la série doit finir
  boss: { hp: [1, 3], atk: [1, 2] },
};

module.exports = { ARENA, FAUNA, POOL_MAX, DEFAULTS, REWARD_ITEMS, LIMITS };
