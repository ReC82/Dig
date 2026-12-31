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
 * Journal de minage (#106) : les événements utiles de la partie (trouvaille, gemme, fragment, coffre
 * au contenu rare, objectif…) sont rangés dans la catégorie « mine », filtrable ici et dans le Journal ouvert
 * depuis l'écran de minage. Jamais les dégâts, les clics, les pièces ordinaires ni les sauvegardes.
 *  - 200 entrées au plus (la 201e évince la plus ancienne) ;
 *  - `key` facultative : un même événement serveur (découverte, bloc festif…) n'est noté qu'une
 *    fois, même après F5 ou dans un second onglet ;
 *  - les événements de minage identiques ne sont regroupés (×N) que s'ils sont proches (2 min).
 *
 * Événements remarquables seulement (#189) : chaque producteur déclare le TYPE de l'événement (`ev`), et le tri se
 * fait à l'écriture, jamais sur le texte affiché. Liste fermée REMARKABLE : un événement de minage sans type, ou
 * d'un type absent de la liste (bombe, rune, Rage, pioche, coffre à pièces ou à boost…), garde son message à l'écran
 * mais n'entre pas dans l'historique, donc n'évince rien. Hors mine, `ev` n'est utile que pour écarter le banal.
 * Les anciennes entrées ordinaires (sans `ev`) reconnues de façon sûre sont écartées à la lecture.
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
  /** Types d'événements conservés (#189) : gain réellement crédité ou étape marquante, quel que soit le moyen de minage. */
  const REMARKABLE = Object.freeze({
    egg:        'œuf trouvé (premier œuf, fossile, événement)',
    seal:       'sceau de maîtrise trouvé',
    orchard_seed: 'graine de verger trouvée',
    grimoire:   'morceau de la page du Grimoire trouvé (#292)',
    gem:        'gemme réellement créditée',
    find:       'objet de collection',
    souvenir:   'souvenir d\'événement mensuel',
    trophy:     'trophée de collection complète',
    badge:      'badge débloqué',
    spell:      'sort lancé, mana dépensé (#263)',
    festive:    'fragment d\'un bloc festif',
    chest_rare: 'coffre au contenu rare (fragments, objet, bombe ou rune)',
    milestone:  'récompense unique de palier',
    quest:      'objectif terminé',
  });

  function _storage() {
    try { return root.localStorage || null; } catch (_) { return null; }
  }

  /** L'événement a-t-il sa place dans l'historique ? (décidé par type, jamais par le texte) */
  function accepts(entry) {
    const ev = entry && entry.ev;
    if (ev) return Object.prototype.hasOwnProperty.call(REMARKABLE, ev);
    return catOf(entry) !== 'mine';
  }

  // Producteurs d'avant #189 dont AUCUN message « mine » ne portait un gain : bombe, rune, Rage, pioche vide/reprise, clé refusée.
  const OLD_ROUTINE_ICONS = ['💣', '🔮', '🔥', '🪫', '⛏', '🗝️'];
  // Coffre d'avant #189 (« nom : contenu ») : contenu entièrement fait de pièces ou d'un boost, dans toutes les langues.
  const OLD_CHEST_ROUTINE = /:\s(?:💰\s[\d\s.,]+\p{L}+|⚡\s\P{Extended_Pictographic}*×\d\P{Extended_Pictographic}*)$/u;

  /** Ancienne entrée ordinaire reconnue à coup sûr ; au moindre doute, elle est conservée. */
  function _oldRoutine(e) {
    if (e.ev || e.key || catOf(e) !== 'mine') return false;
    if (OLD_ROUTINE_ICONS.includes(e.icon)) return true;
    return e.icon === '📦' && OLD_CHEST_ROUTINE.test(e.text);
  }

  function _read() {
    const ls = _storage();
    if (!ls) return [];
    try {
      const list = JSON.parse(ls.getItem(KEY));
      return Array.isArray(list) ? list.filter(e => e && typeof e.text === 'string' && !_oldRoutine(e)) : [];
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
   * @param {{ type?: string, icon?: string, text: string, at?: number, cat?: 'general'|'mine', ev?: string, key?: string }} entry
   * @returns {boolean} false si rien n'a été noté (événement ordinaire, texte vide, événement `key` déjà présent)
   */
  function add(entry) {
    const text = String(entry?.text ?? '').trim().slice(0, MAX_TEXT);
    if (!text || !accepts(entry)) return false;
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
      if (entry.ev) e.ev = entry.ev;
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

  const NotifLog = { KEY, MAX, DEDUP_MS, DEDUP_MINE_MS, TYPES, CATS, REMARKABLE, accepts, add, list, countSince, clear, typeForIcon };

  if (typeof module !== 'undefined' && module.exports) module.exports = NotifLog;
  else root.NotifLog = NotifLog;
})(typeof window !== 'undefined' ? window : this);
