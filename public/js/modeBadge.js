/**
 * modeBadge.js — mention « Essai gratuit » à l'entrée d'une activité isolée (#139, #211).
 * Le statut vient du serveur (previews.playerMode) : 'beta', 'test' ou rien. #211 (décision du propriétaire du 27/12/2026) : la bêta
 * est expliquée une seule fois, par le bandeau global (beta.js), donc rien pour 'beta' ; plus d'étiquette TEST. Une activité isolée
 * dit en une phrase, à l'entrée, que rien n'y est réel : le joueur le sait avant d'agir.
 */
const DigModeBadge = (() => {
  'use strict';
  const TXT = {
    fr: { try: 'Essai', test: 'Essai gratuit : aucune ressource réelle utilisée, aucun gain réel.' },
    en: { try: 'Try', test: 'Free trial: no real resources used, no real rewards.' },
    nl: { try: 'Proef', test: 'Gratis uitproberen: geen echte grondstoffen gebruikt, geen echte beloningen.' },
    es: { try: 'Probar', test: 'Prueba gratuita: no se usan recursos reales ni se obtienen recompensas reales.' },
  };
  /** { short, note } d'une activité isolée ; null pour une progression réelle ou un statut inconnu. */
  const text = (mode, lang) => { const t = TXT[lang] || TXT.fr; return mode === 'test' ? { short: t.try, note: t.test } : null; };
  /** Phrase prête à insérer à l'entrée de l'activité, ou null. */
  function node(mode, lang) {
    const t = text(mode, lang);
    if (!t) return null;
    const p = document.createElement('p');
    p.className = 'mode-note'; p.dataset.mode = mode; p.textContent = t.note;
    return p;
  }
  return { text, node, LANGS: Object.keys(TXT) };
})();
if (typeof module !== 'undefined') module.exports = DigModeBadge;
