'use strict';
/**
 * gameLook.js — habillage du jeu (#282, GO du propriétaire du 31/12/2026 : direction B « Galerie des mineurs » de l'étude #265).
 *
 * L'habillage tient dans UNE feuille, public/css/gallery.css, chargée après toutes les autres. Réglage `game_look` (panel → Config → Affichage) :
 *   - galerie   (défaut) : page servie telle quelle ;
 *   - classique : la même page sans cette feuille et avec l'ancienne couleur de barre système. C'est le retour arrière : immédiat, sans
 *     redéploiement, visible au chargement suivant de chaque joueur.
 * Présentation seulement : aucune donnée de joueur, aucune règle de jeu.
 */
const KEY = 'game_look', LOOKS = Object.freeze(['galerie', 'classique']);
const SHEET = /^[ \t]*<link rel="stylesheet" href="css\/gallery\.css[^"]*">[ \t]*\r?\n?/m;
const BAR = { galerie: '#2a180d', classique: '#0f0f1a' };

const lookOf = config => (String(config?.[KEY] ?? '').trim() === 'classique' ? 'classique' : 'galerie');

/** Page d'accueil dans l'habillage voulu. */
function apply(html, look) {
  return look !== 'classique' ? html : html.replace(SHEET, '').replace(`<meta name="theme-color" content="${BAR.galerie}">`, `<meta name="theme-color" content="${BAR.classique}">`);
}

function validateConfigValue(key, raw) {
  if (key !== KEY) return null;
  const value = String(raw).trim();
  return LOOKS.includes(value) ? { value } : { error: `${KEY} : galerie ou classique attendu.` };
}

module.exports = { KEY, LOOKS, BAR, lookOf, apply, validateConfigValue };
