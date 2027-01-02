'use strict';
/**
 * workSlots.js — Emplacements de travail parallèles d'un bâtiment (#297, GO du propriétaire du 02/01/2027) : Camp, Fonderie, Scierie.
 *
 *   - NOMBRE : effet `slots` du niveau ACQUIS du bâtiment (table des niveaux, réglable au panel). Aucun maximum écrit ici.
 *   - Un travail occupe un emplacement (colonne `slot`, 1 par défaut) ; un travail d'avant #297 est à l'emplacement 1, inchangé.
 *   - RETOUR ARRIÈRE : l'index « un seul travail actif » garde son NOM et gagne la colonne `slot`. L'ancien code (« IF NOT EXISTS ») redémarre donc même avec
 *     plusieurs travaux actifs, et les rend l'un après l'autre.
 *   - Capacité baissée au panel : les travaux au-delà se terminent et se récupèrent, aucun autre n'y part.
 */
const db = require('./db');
const village = require('./village');
const { VillageError } = village;

/** Colonne et index, dans l'ordre : ajout seul, idempotent. `cols` et `where` : ceux de l'index d'origine. */
function migrate(table, index, cols, where) {
  const c = db.getDb();
  if (!c.prepare(`PRAGMA table_info(${table})`).all().some(x => x.name === 'slot')) c.exec(`ALTER TABLE ${table} ADD COLUMN slot INTEGER NOT NULL DEFAULT 1 CHECK (slot >= 1)`);
  const sql = c.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = ?").get(index)?.sql ?? '';
  if (/\bslot\b/.test(sql)) return;
  db.runTransaction(() => { c.exec(`DROP INDEX IF EXISTS ${index}`); c.exec(`CREATE UNIQUE INDEX ${index} ON ${table} (${cols}, slot) WHERE ${where}`); });
}

/** Emplacements d'un bâtiment à ce niveau ; 1 sans table de niveaux. */
const capacity = (type, level) => Math.max(1, village.effectsAt(type, level ?? 1)?.slots ?? 1);

/**
 * `n` emplacements libres : celui demandé (`asked`, pour un seul travail), sinon les premiers libres. null = pas assez de place.
 * `used` : numéros occupés, prêts compris (un travail fini garde sa place jusqu'à la récupération).
 */
function pick(used, cap, asked, n = 1) {
  const taken = new Set(used);
  if (asked !== undefined && n === 1) {
    if (!Number.isSafeInteger(asked) || asked < 1) throw new VillageError(400, 'Emplacement invalide.', 'bad_slot');
    if (asked > cap) throw new VillageError(409, 'Cet emplacement n\'est pas encore ouvert.', 'slot_locked');
    return taken.has(asked) ? null : [asked];
  }
  const free = Array.from({ length: cap }, (_, i) => i + 1).filter(i => !taken.has(i));
  return free.length >= n ? free.slice(0, n) : null;
}

module.exports = { migrate, capacity, pick };
