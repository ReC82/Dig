'use strict';
/**
 * resonance.js — Résonance d'un Digling (#215) : particularité individuelle rare, tirée UNE fois à l'éclosion, seulement cosmétique.
 *
 * Distincte de la rareté de l'espèce, de son type, de sa variante (#135) et des pierres d'affinité (#183). Aucun effet de jeu.
 * Le tirage a lieu dans la transaction de l'éclosion (creatures.hatch) : rien n'est décidé ni lisible avant. Colonne `creatures.resonance`
 * figée par un déclencheur ; NULL = Digling éclos avant #215, affiché Normal sans être réécrit.
 *
 * Provenances autorisées (liste fermée, lue sur l'œuf émis par le serveur ; tout le reste → Normal) :
 *   - canal « mining », source « mining » ou « rage » : œuf fossilisé réellement trouvé en minant (#153, #177) ;
 *   - canal « cave », source « wild_cave » : œuf de récompense d'une grotte réelle (#184).
 */
const crypto = require('crypto');

const LEVELS = ['normal', 'rare', 'epique', 'legendaire'];
const TOTAL = 1_000_000;                                    // parts par million : 0,1 % = 1 000
const DEFAULT_ODDS = Object.freeze({ normal: 950_000, rare: 40_000, epique: 9_000, legendaire: 1_000 });
const SOURCES = Object.freeze({ mining: ['mining', 'rage'], cave: ['wild_cave'] });

/** Répartition valide : quatre parts entières ≥ 0 dont la somme fait exactement 100 %. */
function validOdds(o) {
  return !!o && typeof o === 'object' && LEVELS.every(l => Number.isSafeInteger(o[l]) && o[l] >= 0) && LEVELS.reduce((a, l) => a + o[l], 0) === TOTAL;
}
/** Pourcentages du panel (4 décimales au plus) → parts par million, ou null si la répartition est refusée. */
function oddsFromPct(pct) {
  if (!pct || typeof pct !== 'object') return null;
  const out = {};
  for (const l of LEVELS) {
    if (typeof pct[l] !== 'number' || !Number.isFinite(pct[l])) return null;
    out[l] = Math.round(pct[l] * 10_000);
    if (Math.abs(pct[l] * 10_000 - out[l]) > 1e-6) return null;
  }
  return validOdds(out) ? out : null;
}
const oddsToPct = o => Object.fromEntries(LEVELS.map(l => [l, o[l] / 10_000]));

/** Réglages enregistrés → réglages utilisables (répartition illisible : valeurs par défaut). */
function normalize(s) {
  return { enabled: s?.enabled === true, odds: validOdds(s?.odds) ? Object.fromEntries(LEVELS.map(l => [l, s.odds[l]])) : { ...DEFAULT_ODDS } };
}

/** Œuf éligible ? Toujours d'après la provenance écrite par le serveur à l'émission, jamais d'après le client. */
function eligible(egg, edition) {
  if (!egg || egg.scope !== 'real' || egg.synthetic || egg.test) return false;
  if (!edition || edition.category !== 'ordinary') return false;
  return Object.hasOwn(SOURCES, egg.channel) && SOURCES[egg.channel].includes(egg.provenance?.source);
}

/** Niveau correspondant à un tirage n (0 … 999 999) : légendaire, épique, rare, puis Normal. */
function levelOf(n, odds) {
  let r = n;
  for (const l of ['legendaire', 'epique', 'rare']) { if (r < odds[l]) return l; r -= odds[l]; }
  return 'normal';
}

/** Tirage d'une éclosion. `roll` n'est appelé qu'une fois, et jamais pour un œuf non éligible. */
function draw(egg, edition, settings, roll = () => crypto.randomInt(TOTAL)) {
  if (!settings.enabled) return { level: 'normal', eligible: false, reason: 'off' };
  if (!eligible(egg, edition)) return { level: 'normal', eligible: false, reason: 'source' };
  return { level: levelOf(roll(), settings.odds), eligible: true, odds: settings.odds };
}

module.exports = { LEVELS, TOTAL, DEFAULT_ODDS, SOURCES, validOdds, oddsFromPct, oddsToPct, normalize, eligible, levelOf, draw };
