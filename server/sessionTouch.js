'use strict';
/**
 * sessionTouch.js — prolongation de session sans écrire sur le disque à chaque requête (#140, mesure de charge).
 *
 * Le magasin réécrivait le fichier de session, disque attendu, à CHAQUE réponse, seulement pour repousser l'échéance de 7 jours.
 * Il l'écrit au plus une fois par EVERY_MS et par session. Connexion, déconnexion et tout changement de session s'écrivent aussitôt (`set`, `destroy`).
 * Effet : une session peut expirer sur le serveur jusqu'à 10 min plus tôt, sur 7 jours. Le cookie du navigateur est toujours prolongé.
 */
const EVERY_MS = 10 * 60_000, MAX = 50_000;

function throttle(store, { everyMs = EVERY_MS, now = Date.now } = {}) {
  const touch = store.touch.bind(store), destroy = store.destroy.bind(store), last = new Map();
  store.touch = (sid, session, cb) => {
    const t = now();
    if (t - (last.get(sid) ?? -Infinity) < everyMs) return cb ? setImmediate(cb, null) : undefined;
    if (last.size >= MAX) last.clear();
    last.set(sid, t);
    touch(sid, session, (err, ...r) => { if (err) last.delete(sid); if (cb) cb(err, ...r); });
  };
  store.destroy = (sid, cb) => { last.delete(sid); return destroy(sid, cb); };
  return store;
}
module.exports = { throttle, EVERY_MS };
