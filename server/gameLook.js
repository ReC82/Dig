'use strict';
/**
 * gameLook.js — habillage du jeu (#282, GO du propriétaire du 31/12/2026 : direction B « Galerie des mineurs » de l'étude #265).
 *
 * L'habillage tient dans UNE feuille, public/css/gallery.css, chargée après toutes les autres. Réglage `game_look` (panel → Config → Affichage) :
 *   - galerie   (défaut) : page servie telle quelle ;
 *   - classique : la même page sans cette feuille et avec l'ancienne couleur de barre système. C'est le retour arrière : immédiat, sans
 *     redéploiement, visible au chargement suivant de chaque joueur.
 * Décor de la galerie (#285) : `game_look_veil` = voile sombre sur le dessin seul (0 à 40 %), `game_look_lanterns` = flammes animées (on) ou
 * lueur fixe (off). Valeurs par défaut : page inchangée ; sinon, elles sont posées sur <html>.
 * Vie du village (#290) : `village_fx` = brume mobile et effets des bâtiments au travail (on) ou village immobile (off), indépendant des lanternes.
 * Présentation seulement : aucune donnée de joueur, aucune règle de jeu.
 */
const KEY = 'game_look', LOOKS = Object.freeze(['galerie', 'classique']);
const SHEET = /^[ \t]*<link rel="stylesheet" href="css\/gallery\.css[^"]*">[ \t]*\r?\n?/m;
const BAR = { galerie: '#2a180d', classique: '#0f0f1a' };

const VEIL = 'game_look_veil', LANTERNS = 'game_look_lanterns', VILLAGE = 'village_fx', VEIL_DEFAULT = 26, VEIL_MAX = 40, ROOT = '<html lang="fr" data-screen="dig">';

const lookOf = config => (String(config?.[KEY] ?? '').trim() === 'classique' ? 'classique' : 'galerie');

const veilOf = config => { const raw = String(config?.[VEIL] ?? '').trim(); return /^\d{1,2}$/.test(raw) && Number(raw) <= VEIL_MAX ? Number(raw) : VEIL_DEFAULT; };
const _off = (config, key) => String(config?.[key] ?? '').trim() === 'off';
const stillOf = config => _off(config, LANTERNS);

/** Page servie selon la configuration du panel. */
function page(html, config) {
  const look = lookOf(config), veil = veilOf(config), gallery = look !== 'classique';
  const cls = [gallery && stillOf(config) && 'lanterns-still', _off(config, VILLAGE) && 'village-still'].filter(Boolean).join(' ');   // le village ne dépend pas de l'habillage
  const attrs = (cls ? ` class="${cls}"` : '') + (!gallery || veil === VEIL_DEFAULT ? '' : ` style="--decor-veil: ${veil / 100}"`);
  return apply(!attrs ? html : html.replace(ROOT, ROOT.replace('>', `${attrs}>`)), look);
}

/** Page d'accueil dans l'habillage voulu. */
function apply(html, look) {
  return look !== 'classique' ? html : html.replace(SHEET, '').replace(`<meta name="theme-color" content="${BAR.galerie}">`, `<meta name="theme-color" content="${BAR.classique}">`);
}

function validateConfigValue(key, raw) {
  if (key === VEIL) return /^\d{1,2}$/.test(String(raw).trim()) && Number(raw) <= VEIL_MAX ? { value: String(Number(raw)) } : { error: `${VEIL} : nombre entier de 0 à ${VEIL_MAX} attendu.` };
  if (key === LANTERNS || key === VILLAGE) return ['on', 'off'].includes(String(raw).trim()) ? { value: String(raw).trim() } : { error: `${key} : on ou off attendu.` };
  if (key !== KEY) return null;
  const value = String(raw).trim();
  return LOOKS.includes(value) ? { value } : { error: `${KEY} : galerie ou classique attendu.` };
}

module.exports = { KEY, LOOKS, BAR, VEIL, VEIL_DEFAULT, VEIL_MAX, LANTERNS, VILLAGE, lookOf, veilOf, apply, page, validateConfigValue };
