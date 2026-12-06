/**
 * notifLog.js — Historique local des notifications (ticket #26).
 *
 * Les toasts disparaissent en quelques secondes : chaque notification utile est aussi
 * enregistrée ici, consultable dans Paramètres → Historique des notifications.
 *  - stockage local (localStorage), borné à MAX entrées, conservé au rechargement ;
 *  - une répétition du même message (même type, même texte) dans DEDUP_MS remonte
 *    l'entrée existante et incrémente son compteur au lieu d'en créer une nouvelle ;
 *  - aucune donnée de compte : seulement l'heure, le type, l'icône et le texte affiché.
 * Toute erreur de stockage est ignorée : l'historique ne bloque jamais le jeu.
 *
 * Journal de minage (#106) : les événements utiles de la partie (trouvaille, gemme, coffre, fragment,
 * pioche, objectif…) sont rangés dans la catégorie « mine », filtrable ici et dans le Journal ouvert
 * depuis l'écran de minage. Jamais les dégâts, les clics, les pièces ordinaires ni les sauvegardes.
 *  - 200 entrées au plus (la 201e évince la plus ancienne) ;
 *  - `key` facultative : un même événement serveur (découverte, bloc festif…) n'est noté qu'une
 *    fois, même après F5 ou dans un second onglet ;
 *  - les événements de minage identiques ne sont regroupés (×N) que s'ils sont proches (2 min).
 * Chargé par le jeu ; exporté aussi pour les tests Node.
 */

(function (root) {
  const KEY      = 'dig_notif_log';
  const MAX      = 200;
  const MAX_TEXT = 500;
  const MAX_KEY  = 80;
  const DEDUP_MS = 10 * 60 * 1000;
  const DEDUP_MINE_MS = 2 * 60 * 1000;   // « événements identiques proches » (#106)
  const TYPES    = ['info', 'success', 'warning', 'error'];
  const CATS     = ['general', 'mine'];

  function _storage() {
    try { return root.localStorage || null; } catch (_) { return null; }
  }

  function _read() {
    const ls = _storage();
    if (!ls) return [];
    try {
      const list = JSON.parse(ls.getItem(KEY));
      return Array.isArray(list) ? list.filter(e => e && typeof e.text === 'string') : [];
    } catch (_) { return []; }
  }

  function _write(list) {
    const ls = _storage();
    if (!ls) return;
    try { ls.setItem(KEY, JSON.stringify(list)); } catch (_) {}
  }

  /** Type déduit de l'icône quand l'appelant n'en précise pas. */
  function typeForIcon(icon) {
    if (icon === '❌') return 'error';
    if (icon === '⚠️' || icon === '📱' || icon === '🗂️') return 'warning';
    if (icon === '☁️' || icon === '👤') return 'info';
    return 'success';
  }

  const catOf = e => (e && e.cat === 'mine' ? 'mine' : 'general');

  /**
   * Ajoute une entrée (la plus récente en tête).
   * @param {{ type?: string, icon?: string, text: string, at?: number, cat?: 'general'|'mine', key?: string }} entry
   * @returns {boolean} false si rien n'a été noté (texte vide, événement `key` déjà présent)
   */
  function add(entry) {
    const text = String(entry?.text ?? '').trim().slice(0, MAX_TEXT);
    if (!text) return false;
    const icon = String(entry.icon ?? '').slice(0, 8);
    const type = TYPES.includes(entry.type) ? entry.type : typeForIcon(icon);
    const cat  = catOf(entry);
    const key  = typeof entry.key === 'string' && entry.key ? entry.key.slice(0, MAX_KEY) : null;
    const at   = Number.isFinite(entry.at) ? entry.at : Date.now();
    const list = _read();
    if (key && list.some(e => e.key === key)) return false;   // même événement déjà noté (F5, autre onglet)
    const win = cat === 'mine' ? DEDUP_MINE_MS : DEDUP_MS;
    const i = key ? -1 : list.findIndex(e => !e.key && e.type === type && e.text === text && catOf(e) === cat && at - e.at < win);
    if (i >= 0) {
      const [prev] = list.splice(i, 1);
      list.unshift({ ...prev, icon, at, count: (prev.count || 1) + 1 });
    } else {
      const e = { at, type, icon, text, count: 1 };
      if (cat === 'mine') e.cat = 'mine';
      if (key) e.key = key;
      list.unshift(e);
    }
    _write(list.slice(0, MAX));
    return true;
  }

  /** @param {{ cat?: 'general'|'mine' }} [filter] sans filtre : tout l'historique */
  function list(filter) {
    const all = _read();
    return filter && CATS.includes(filter.cat) ? all.filter(e => catOf(e) === filter.cat) : all;
  }

  /** Événements notés après `since` (ms), pour la pastille du bouton Journal. */
  function countSince(since, filter) {
    return list(filter).filter(e => e.at > since).length;
  }

  function clear() {
    const ls = _storage();
    if (!ls) return;
    try { ls.removeItem(KEY); } catch (_) {}
  }

  const NotifLog = { KEY, MAX, DEDUP_MS, DEDUP_MINE_MS, TYPES, CATS, add, list, countSince, clear, typeForIcon };

  if (typeof module !== 'undefined' && module.exports) module.exports = NotifLog;
  else root.NotifLog = NotifLog;
})(typeof window !== 'undefined' ? window : this);
