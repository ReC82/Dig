/**
 * originMove.js — changement d'adresse du jeu (#140). Chargé seulement si le serveur connaît une ancienne adresse
 * (DIG_PREVIOUS_ORIGINS). La partie d'un INVITÉ n'existe que dans son navigateur, rangée par adresse : l'ancienne page la transmet
 * ici une fois, dans le fragment (#…), jamais envoyé à un serveur. Acceptée seulement si elle vient vraiment de l'ancienne adresse
 * (referrer) et si rien n'existe déjà ici : aucune partie n'est jamais remplacée. Un joueur inscrit retrouve sa partie en se connectant.
 */
(function (root) {
  'use strict';
  const SAVE = 'dig_save_v1', KEYS = [SAVE, 'dig_guest_backup_v1', 'dig_guest_reminder_v1', 'dig_tutorial', 'dig_lang', 'dig_ref', 'dig_invite'], MAX = 400_000;

  function accept({ hash, referrer, origins, storage }) {
    if (!hash.startsWith('#move=')) return false;
    let from; try { from = new URL(referrer).origin; } catch (_) { return false; }
    if (!origins.includes(from) || hash.length > MAX || storage.getItem(SAVE)) return false;
    let data; try { data = JSON.parse(decodeURIComponent(hash.slice(6))); } catch (_) { return false; }
    if (!data || typeof data !== 'object' || typeof data[SAVE] !== 'string') return false;
    try { const s = JSON.parse(data[SAVE]); if (!s || typeof s !== 'object' || Array.isArray(s)) return false; } catch (_) { return false; }
    for (const k of KEYS) if (typeof data[k] === 'string') storage.setItem(k, data[k]);
    return true;
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { accept, KEYS }; return; }
  const meta = document.querySelector('meta[name="dig-previous-origins"]');
  if (!meta || !location.hash.startsWith('#move=')) return;
  try { accept({ hash: location.hash, referrer: document.referrer, origins: meta.content.split(' '), storage: root.localStorage }); } catch (_) { /* stockage refusé : rien de perdu, l'ancienne adresse garde la partie */ }
  history.replaceState(null, '', location.pathname + location.search);
})(typeof window !== 'undefined' ? window : globalThis);
