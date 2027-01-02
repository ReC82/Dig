'use strict';
/**
 * viewCache.js — catalogues et réglages lus une seule fois pendant la construction d'UNE vue (#252).
 *
 * La page des Diglings relisait les mêmes catalogues (espèces, éditions, ressources, réglages) pour chaque Digling : 3,5 s de serveur
 * bloqué à 200 Diglings. `during(fn)` ouvre une mémoire le temps d'un calcul SYNCHRONE en lecture seule, puis l'oublie : rien n'est
 * gardé d'une requête à l'autre, donc rien à invalider quand le panel change un réglage. Hors de `during`, `once` calcule normalement.
 * Les valeurs sont partagées : une vue ne les modifie jamais.
 */
let store = null;

function during(fn) {
  if (store) return fn();
  store = new Map();
  try { return fn(); } finally { store = null; }
}
function once(key, compute) {
  if (!store) return compute();
  if (!store.has(key)) store.set(key, compute());
  return store.get(key);
}

/** Vue compacte : les blocs identiques d'un Digling à l'autre (espèce, édition, lieux) ne voyagent qu'une fois. Dépliée par `unpack` (creatures.js). */
function pack(view) {
  if (!view || !Array.isArray(view.creatures)) return view;
  const shared = [], at = new Map();
  const ref = v => {
    if (v == null) return null;
    const k = JSON.stringify(v);
    if (!at.has(k)) { at.set(k, shared.length); shared.push(v); }
    return at.get(k);
  };
  return { ...view, packed: 1, creatures: view.creatures.map(c => ({ ...c, species: ref(c.species), edition: ref(c.edition),
    ...(c.exploration ? { exploration: { ...c.exploration, zones: ref(c.exploration.zones) } } : {}) })), shared };
}

const active = () => !!store;

module.exports = { active, during, once, pack };
