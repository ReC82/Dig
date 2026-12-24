/**
 * naming.js — nom collectif des créatures (#163, décision du propriétaire du 24/12 : « Digling » / « Diglings »,
 * provisoire). Terme UNIQUE pour toutes les interfaces joueur : les textes écrivent {DIGLING} (singulier) ou {DIGLINGS}
 * (pluriel), remplacés ici (I18n.t et DigCreatures.tr). Valeur par défaut ci-dessous, remplacée par celle du panel
 * (⚙ Diglings → 🌱 Premier œuf & types → Nom collectif) reçue avec GET /api/creatures. Renommer = changer ce réglage :
 * aucun identifiant technique, nom d'espèce ni donnée n'en dépend.
 */
const DigNaming = (() => {
  'use strict';
  const LANGS = ['fr', 'en', 'nl', 'es'];
  const DEFAULT = Object.freeze({ singular: 'Digling', plural: 'Diglings' });
  const cur = { singular: {}, plural: {} };
  const ok = v => typeof v === 'string' && v.trim().length >= 2 && v.length <= 24;
  /** Réglage du serveur ({ singular: { fr… }, plural: { fr… } }) ; valeur invalide ignorée (défaut conservé). */
  function set(n) {
    if (!n || typeof n !== 'object') return;
    for (const g of ['singular', 'plural']) for (const l of LANGS) if (n[g] && ok(n[g][l])) cur[g][l] = n[g][l].trim();
  }
  function one(lang) { return cur.singular[lang] || cur.singular.fr || DEFAULT.singular; }
  function many(lang) { return cur.plural[lang] || cur.plural.fr || DEFAULT.plural; }
  /** Remplace {DIGLING} / {DIGLINGS} dans un texte déjà traduit. */
  function apply(str, lang) {
    return typeof str === 'string' ? str.replace(/\{DIGLINGS?\}/g, m => (m === '{DIGLINGS}' ? many(lang) : one(lang))) : str;
  }
  return { set, one, many, apply, DEFAULT };
})();
if (typeof module !== 'undefined') module.exports = DigNaming;
