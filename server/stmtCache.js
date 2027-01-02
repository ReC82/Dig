'use strict';
/**
 * stmtCache.js — ordres SQL gardés compilés (#140, mesure de charge).
 *
 * Le code écrit partout `conn().prepare(sql).get(…)` : SQLite recompilait le même texte à chaque appel, plusieurs centaines de fois par sauvegarde.
 * `install(db)` rend le même ordre compilé pour le même texte. Aucun résultat n'est gardé : chaque appel relit la base.
 * Un ordre partagé ne change jamais de mode : `iterate`, `pluck`, `raw`, `expand`, `bind`, `safeIntegers` et `columns` travaillent sur un ordre neuf.
 */
const MAX = 2000;   // texte construit à la volée (listes de « ? ») : borne simple, tout est oublié au-delà
const OWN = ['iterate', 'pluck', 'raw', 'expand', 'bind', 'safeIntegers', 'columns'];

function install(db) {
  const fresh = db.prepare.bind(db), exec = db.exec.bind(db), cache = new Map();
  db.prepare = sql => {
    const hit = cache.get(sql);
    if (hit) return hit;
    const s = fresh(sql);
    if (typeof sql !== 'string' || !/^\s*(SELECT|INSERT|UPDATE|DELETE|REPLACE|WITH)\b/i.test(sql)) return s;
    for (const m of OWN) if (typeof s[m] === 'function') s[m] = (...a) => fresh(sql)[m](...a);
    if (cache.size >= MAX) cache.clear();
    cache.set(sql, s);
    return s;
  };
  db.exec = sql => { cache.clear(); return exec(sql); };   // schéma peut-être modifié
  return db;
}
module.exports = { install };
