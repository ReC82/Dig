/**
 * chestLots.js — lot de matériaux communs des coffres trouvés en minant (#274), en plus de leur récompense habituelle.
 *
 * Règle partagée par le jeu, le serveur (server/mineLots.js) et l'essai rapide : même tirage, même bloc, même contenu. Tables publiées avec celles
 * des coffres (server/rewardTables.js, `materials`) : { commun|rare|epique: [{ weight, items: [{ item, min, max }] }] }. Le générateur a son
 * propre sel : la récompense habituelle, les bombes, les runes et leurs chances ne bougent pas d'un tirage.
 */
const DigChestLots = (() => {
  'use strict';
  /** Matériaux ordinaires seulement : ni rare, ni limité, ni fabriqué. */
  const ITEMS = ['pierre', 'charbon', 'gres', 'granite', 'terre_meuble', 'argile'];
  const SALT = 'chest_lot';   // Blocks.rewardRng(SALT), soit 'reward:chest_lot'

  /** @returns {{ item: string, qty: number }[]} vide si ce coffre n'a pas de lot */
  function roll(lots, random) {
    if (!Array.isArray(lots) || !lots.length) return [];
    let r = random() * lots.reduce((s, l) => s + l.weight, 0), lot = lots[lots.length - 1];
    for (const l of lots) { r -= l.weight; if (r <= 0) { lot = l; break; } }
    return lot.items.map(i => ({ item: i.item, qty: i.min + Math.floor(random() * (i.max - i.min + 1)) }));
  }
  /** Chance (%) de chaque lot et quantité moyenne par coffre, par matériau. */
  function stats(lots) {
    const total = (lots ?? []).reduce((s, l) => s + l.weight, 0) || 1, mean = {};
    const rows = (lots ?? []).map(l => {
      const p = l.weight / total;
      for (const i of l.items) mean[i.item] = (mean[i.item] ?? 0) + p * (i.min + i.max) / 2;
      return { ...l, chance: Math.round(p * 1e6) / 1e4 };
    });
    return { rows, mean: Object.fromEntries(Object.entries(mean).map(([k, v]) => [k, Math.round(v * 100) / 100])) };
  }
  const valid = t => !!t && typeof t === 'object' && Object.values(t).every(lots => Array.isArray(lots) && lots.every(l => l && l.weight > 0 && Array.isArray(l.items) && l.items.length
    && l.items.every(i => ITEMS.includes(i.item) && Number.isInteger(i.min) && Number.isInteger(i.max) && i.min > 0 && i.min <= i.max)));
  return { ITEMS, SALT, roll, stats, valid };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigChestLots;
