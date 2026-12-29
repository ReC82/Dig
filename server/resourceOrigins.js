'use strict';
/**
 * resourceOrigins.js — D'où peut venir un objet de l'inventaire (#226) : minage, fabrication, expéditions, cultures, puits.
 *
 * AFFICHAGE seulement : aucun stock, aucune recette, aucun suivi historique. Chaque module déclare les identifiants qu'il PRODUIT, lus dans
 * ses propres tables (lieux, cultures, recettes) : un nouveau contenu est classé sans rien ajouter ici. Un objet peut avoir plusieurs
 * provenances POSSIBLES (pierre : mine et expéditions) ; on ne prétend jamais savoir combien d'unités viennent de chacune.
 * Aucune provenance déclarée : liste vide, l'écran affiche « Autre » et l'objet reste dans « Tout ».
 *
 * Objets fabriqués rangés hors de `inventory_stock` (clés #182, sacoches #213) : `registerOwned` les montre en lecture seule.
 */
const ORIGINS = ['mining', 'crafting', 'expedition', 'crops', 'well'];
const _producers = new Map();   // nom du module → { origin, fn }
const _owned = new Map();       // nom du module → fn(userId)

function register(name, origin, fn) {
  if (!ORIGINS.includes(origin) || typeof fn !== 'function') throw new Error(`resourceOrigins : provenance invalide (${name}, ${origin})`);
  _producers.set(name, { origin, fn });
}
function registerOwned(name, fn) { _owned.set(name, fn); }

const _safe = (name, fn) => { try { return [...(fn() ?? [])]; } catch (err) { console.warn(`[inventaire] Provenance ${name} illisible : ${err.message}`); return []; } };

/** Map identifiant → provenances possibles, toujours dans l'ordre de ORIGINS. `resources` : catalogue commun (monuments.resources()). */
function all(resources) {
  const sets = new Map(ORIGINS.map(o => [o, new Set()]));
  for (const [id, r] of resources) if (r.source === 'mining') sets.get('mining').add(id);
  for (const [name, p] of _producers) for (const id of _safe(name, p.fn)) sets.get(p.origin).add(id);
  const out = new Map();
  for (const o of ORIGINS) for (const id of sets.get(o)) out.set(id, [...(out.get(id) ?? []), o]);
  return out;
}

/** Objets fabriqués possédés, rangés ailleurs que dans l'inventaire commun : [{ item, qty, worn?, names, image, icon, rarity, source }]. */
function owned(userId) {
  return [..._owned].flatMap(([name, fn]) => _safe(name, () => fn(userId)).filter(x => x.qty > 0).map(x => ({ ...x, source: name })));
}

module.exports = { ORIGINS, register, registerOwned, all, owned };
