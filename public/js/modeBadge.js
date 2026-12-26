/**
 * modeBadge.js — pastille BÊTA / TEST d'un écran (#139, décision du propriétaire du 26/12/2026).
 * Le statut vient du serveur (previews.playerMode) : 'beta', 'test' ou rien. BÊTA : pastille seule, avertissement au toucher.
 * TEST : avertissement toujours visible, le joueur doit savoir avant d'agir que rien n'est réel.
 */
const DigModeBadge = (() => {
  'use strict';
  const TXT = {
    fr: { beta: 'BÊTA', beta_t: 'Les règles peuvent encore évoluer. Tes ressources et ta progression sont réelles.', test: 'TEST', test_t: 'Essai gratuit : aucune ressource réelle utilisée, aucun gain réel.' },
    en: { beta: 'BETA', beta_t: 'The rules may still change. Your resources and progress are real.', test: 'TEST', test_t: 'Free trial: no real resources used, no real rewards.' },
    nl: { beta: 'BÈTA', beta_t: 'De regels kunnen nog veranderen. Je grondstoffen en voortgang zijn echt.', test: 'TEST', test_t: 'Gratis uitproberen: geen echte grondstoffen gebruikt, geen echte beloningen.' },
    es: { beta: 'BETA', beta_t: 'Las reglas aún pueden cambiar. Tus recursos y tu progreso son reales.', test: 'PRUEBA', test_t: 'Prueba gratuita: no se usan recursos reales ni se obtienen recompensas reales.' },
  };
  const text = (mode, lang) => { const t = TXT[lang] || TXT.fr; return mode === 'beta' || mode === 'test' ? { tag: t[mode], note: t[`${mode}_t`] } : null; };
  /** Élément prêt à insérer, ou null (fonctionnalité stable ou statut inconnu). */
  function node(mode, lang) {
    const t = text(mode, lang);
    if (!t) return null;
    const box = document.createElement(mode === 'beta' ? 'details' : 'p'), tag = document.createElement(mode === 'beta' ? 'summary' : 'b'), note = document.createElement('span');
    box.className = `mode-badge is-${mode}`; box.dataset.mode = mode;
    const pill = document.createElement('span'); pill.className = 'mode-badge-tag'; pill.textContent = t.tag; tag.appendChild(pill);
    if (mode === 'beta') { const i = document.createElement('span'); i.className = 'mode-badge-i'; i.setAttribute('aria-hidden', 'true'); i.textContent = 'ⓘ'; tag.appendChild(i); }
    note.className = 'mode-badge-note'; note.textContent = t.note;
    box.append(tag, note);
    return box;
  }
  return { text, node, LANGS: Object.keys(TXT) };
})();
if (typeof module !== 'undefined') module.exports = DigModeBadge;
