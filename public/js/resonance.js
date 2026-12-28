/**
 * resonance.js — apparence d'une Résonance (#215), commune au jeu et à l'aperçu du panel : halo minéral, lueurs et cristaux ajoutés autour
 * d'un portrait. L'illustration du Digling n'est ni modifiée ni recolorée. Normal ou niveau inconnu : élément rendu tel quel.
 */
const DigResonance = (() => {
  'use strict';
  const LEVELS = ['rare', 'epique', 'legendaire'];
  const image = l => `/assets/creatures/resonance/v1/${l}.webp`;
  function apply(node, level) {
    const n = LEVELS.indexOf(level);
    if (n < 0) return node;
    node.classList.add('cr-res', `res-${level}`);
    const fx = document.createElement('span'); fx.className = 'cr-res-fx'; fx.setAttribute('aria-hidden', 'true');
    const im = document.createElement('img'); im.src = image(level); im.alt = ''; fx.appendChild(im);
    for (let i = 0; i <= n; i++) fx.appendChild(document.createElement('i'));
    node.appendChild(fx);
    return node;
  }
  return { LEVELS, image, apply };
})();
if (typeof module !== 'undefined') module.exports = DigResonance;
