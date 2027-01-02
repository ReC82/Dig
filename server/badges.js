/**
 * server/badges.js — Badges et succès honorifiques (#38).
 *
 * Purement honorifiques : aucun badge ne donne de pièces, gemmes, fragments, reliques, points de
 * récompense ni place au classement. Ce module n'écrit dans aucune table économique.
 *
 * Statistiques fiables (aucun compteur déclaré par le client n'est cru tel quel) :
 *   - `max_depth`      : profondeur RETENUE par le serveur (player_depth_tracking.accepted_depth,
 *                        validée par #9 et bornée par le budget de dégâts #25) ;
 *   - `blocks:<id>`    : blocs d'un type minés. Le client déclare des compteurs cumulés
 *                        (`stats.minedByType`) ; le serveur ne crédite que l'écart depuis la dernière
 *                        valeur vue, borné par les mètres nouvellement retenus (un bloc détruit = un
 *                        mètre), seulement pour un type publié du catalogue (#37) dont la profondeur
 *                        d'apparition est atteinte. Le surplus reste en attente (jamais crédité
 *                        sans mètre validé) ;
 *   - `blocks_total`   : somme des blocs crédités ; `chests_opened` : blocs crédités de catégorie
 *                        « coffre » ; `distinct_types` : types crédités au moins une fois ;
 *   - `play_days`      : jours actifs distincts (Europe/Brussels). Depuis le lot 2 (05/12) : journée où
 *                        les blocs cassés à la main et validés par le serveur ont augmenté ;
 *   - `manual_blocks`  : blocs manuels validés (classement #73, toutes saisons : MIN(effective, manual)) ;
 *   - `streak_current` / `streak_best` : jours actifs consécutifs (calendrier de Bruxelles) ;
 *   - `seasons_played` / `season_podiums` / `season_wins` : classements officiels figés (season_standings) ;
 *   - `family:<cat>`   : somme des blocs crédités des types d'une famille du catalogue (calculée).
 * Statistiques de minage suivies depuis l'activation de #38 (30/10) ; blocs manuels repris des
 * classements persistés ; séries suivies depuis le lot 2 (aucune série passée inventée).
 *
 * Attribution : une seule fois par joueur et par badge (clé primaire, INSERT OR IGNORE), dans la
 * même transaction que la mise à jour des statistiques. Un badge archivé ou désactivé reste dans la
 * collection de ceux qui l'ont obtenu. Badge d'événement (dates de début/fin) : attribuable
 * seulement pendant la période ; ses compteurs partent de la valeur du joueur au début de sa
 * participation (aucun crédit de ce qui a été fait avant l'événement).
 */

'use strict';

const db           = require('./db');
const blockCatalog = require('./blockCatalog');

const CONDITIONS = ['max_depth', 'blocks_total', 'blocks_of_type', 'distinct_types', 'chests_opened', 'play_days',
  // Extension du 05/12 (lot 2) : familles de blocs, blocs manuels validés, séries, saisons officielles
  'blocks_of_family', 'manual_blocks', 'streak_days', 'seasons_played', 'season_podiums', 'season_wins'];
// Conditions « système » : statistique posée par un module serveur, jamais proposées par l'IA ni au formulaire de
// création. #119 : statut Pionnier de l'Early Access (server/earlyAccess.js).
const SYSTEM_CONDITIONS = ['early_access'];
const STATUSES   = ['active', 'inactive', 'archived'];
const VISIBILITY = ['visible', 'hidden'];
const CATEGORIES = ['profondeur', 'minage', 'exploration', 'coffres', 'fidelite', 'evenement', 'serie', 'competition'];
// Familles de blocs (catégories du catalogue #37) ; les coffres ont leur propre compteur (chests_opened)
const FAMILIES   = ['terre', 'pierre', 'minerai', 'gemme'];
// Statistiques qui ne dépendent pas d'un événement : la progression d'avant la période ne se soustrait pas
const ABSOLUTE   = new Set(['max_depth', 'streak_days', 'seasons_played', 'season_podiums', 'season_wins', 'early_access']);
const MAX_PINNED = 3;
const LANGS      = [...require('./languages').CONTENT_LANGS];
const MAX_BADGES = 300;
const MAX_TYPES_PER_SAVE = 200;
const MAX_THRESHOLD = 1e9;
const TZ = 'Europe/Brussels';

const ID_RE    = /^[a-z][a-z0-9_]{1,39}$/;
const IMAGE_RE = /^(\/assets\/[A-Za-z0-9_\-/.]+\.(webp|png|svg)|\/media\/(blocks|icons)\/[a-f0-9]{16}\.webp|\/api\/collections\/images\/[0-9a-f]{64}\.(png|jpg|webp))$/;
const DATE_RE  = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$/;

class BadgeError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

const conn = () => db.getDb();

// ── Première série (proposée) ─────────────────────────────────────────────────
// Seuls les deux exemples demandés par le propriétaire sont actifs ; les autres paliers sont des
// brouillons désactivés, à activer depuis le panel après validation (aucun barème imposé).

const SEED = [
  { id: 'profondeur_100', status: 'active', category: 'profondeur', icon: '🕳️', condition: 'max_depth', threshold: 100,
    names: { fr: 'Cent mètres sous terre', en: '100 metres deep', nl: 'Honderd meter diep', es: 'Cien metros bajo tierra' },
    descriptions: { fr: 'Atteindre 100 m de profondeur.', en: 'Reach a depth of 100 m.', nl: 'Bereik een diepte van 100 m.', es: 'Alcanza 100 m de profundidad.' } },
  { id: 'pierre_100', status: 'active', category: 'minage', icon: '🪨', condition: 'blocks_of_type', blockId: 'pierre', threshold: 100,
    names: { fr: 'Tailleur de pierre', en: 'Stonecutter', nl: 'Steenhouwer', es: 'Cantero' },
    descriptions: { fr: 'Miner 100 blocs de pierre.', en: 'Mine 100 stone blocks.', nl: 'Hak 100 stenen blokken.', es: 'Pica 100 bloques de piedra.' } },
  { id: 'profondeur_500', status: 'inactive', category: 'profondeur', icon: '⛰️', condition: 'max_depth', threshold: 500,
    names: { fr: 'Cinq cents mètres', en: 'Five hundred metres', nl: 'Vijfhonderd meter', es: 'Quinientos metros' },
    descriptions: { fr: 'Atteindre 500 m de profondeur.', en: 'Reach a depth of 500 m.', nl: 'Bereik een diepte van 500 m.', es: 'Alcanza 500 m de profundidad.' } },
  { id: 'profondeur_1000', status: 'inactive', category: 'profondeur', icon: '🌋', condition: 'max_depth', threshold: 1000,
    names: { fr: 'Le kilomètre', en: 'The kilometre', nl: 'De kilometer', es: 'El kilómetro' },
    descriptions: { fr: 'Atteindre 1 000 m de profondeur.', en: 'Reach a depth of 1,000 m.', nl: 'Bereik een diepte van 1.000 m.', es: 'Alcanza 1000 m de profundidad.' } },
  { id: 'blocs_1000', status: 'inactive', category: 'minage', icon: '⛏️', condition: 'blocks_total', threshold: 1000,
    names: { fr: 'Mille coups de pioche', en: 'A thousand swings', nl: 'Duizend houwen', es: 'Mil golpes de pico' },
    descriptions: { fr: 'Miner 1 000 blocs.', en: 'Mine 1,000 blocks.', nl: 'Hak 1.000 blokken.', es: 'Pica 1000 bloques.' } },
  { id: 'explorateur_10', status: 'inactive', category: 'exploration', icon: '🧭', condition: 'distinct_types', threshold: 10,
    names: { fr: 'Explorateur', en: 'Explorer', nl: 'Ontdekkingsreiziger', es: 'Explorador' },
    descriptions: { fr: 'Miner 10 types de blocs différents.', en: 'Mine 10 different block types.', nl: 'Hak 10 verschillende soorten blokken.', es: 'Pica 10 tipos de bloques distintos.' } },
  { id: 'premier_coffre', status: 'inactive', category: 'coffres', icon: '🧰', condition: 'chests_opened', threshold: 1,
    names: { fr: 'Premier trésor', en: 'First treasure', nl: 'Eerste schat', es: 'Primer tesoro' },
    descriptions: { fr: 'Ouvrir un coffre en minant.', en: 'Open a chest while mining.', nl: 'Open een kist tijdens het hakken.', es: 'Abre un cofre mientras picas.' } },
  { id: 'fidele_7', status: 'inactive', category: 'fidelite', icon: '📆', condition: 'play_days', threshold: 7,
    names: { fr: 'Une semaine à la mine', en: 'A week in the mine', nl: 'Een week in de mijn', es: 'Una semana en la mina' },
    descriptions: { fr: 'Miner pendant 7 jours différents.', en: 'Mine on 7 different days.', nl: 'Hak op 7 verschillende dagen.', es: 'Pica durante 7 días distintos.' } },
];

// ── Deuxième série (décision du propriétaire du 05/12/2026) ──────────────────
// Catalogue de progression publié d'office (honorifique, sans boost) : seuils éditoriaux ajustables
// dans le panel. Les deux badges d'origine et leurs dates ne sont jamais modifiés.

const _NUM = {
  fr: n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '),
  en: n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','),
  nl: n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  es: n => (n >= 10000 ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : String(n)),
};
const _ROMAN = ['I', 'II', 'III', 'IV', 'V'];
/** Descriptions FR/EN/NL/ES à partir de modèles « {n} ». */
const _desc = (tpl, n) => Object.fromEntries(Object.entries(tpl).map(([l, x]) => [l, x.replace('{n}', _NUM[l](n))]));
const _same = (name) => ({ fr: name, en: name, nl: name, es: name });

function _tiered(prefix, category, icon, condition, extra, thresholds, baseNames, descTpl, sort0) {
  return thresholds.map((n, i) => ({
    id: `${prefix}_${n}`, status: 'active', category, icon, condition, threshold: n, ...extra,
    names: Object.fromEntries(Object.entries(baseNames).map(([l, x]) => [l, `${x} ${_ROMAN[i]}`])),
    descriptions: _desc(descTpl, n), sort: sort0 + i,
  }));
}

const DESC = {
  depth:   { fr: 'Atteindre {n} m de profondeur.', en: 'Reach a depth of {n} m.', nl: 'Bereik een diepte van {n} m.', es: 'Alcanza {n} m de profundidad.' },
  stone:   { fr: 'Miner {n} blocs de pierre.', en: 'Mine {n} stone blocks.', nl: 'Hak {n} stenen blokken.', es: 'Pica {n} bloques de piedra.' },
  terre:   { fr: 'Miner {n} blocs de terre (terre meuble, argile).', en: 'Mine {n} earth blocks (loose soil, clay).', nl: 'Hak {n} aardeblokken (losse aarde, klei).', es: 'Pica {n} bloques de tierra (tierra suelta, arcilla).' },
  minerai: { fr: 'Miner {n} blocs de minerai (charbon, fer, or…).', en: 'Mine {n} ore blocks (coal, iron, gold…).', nl: 'Hak {n} ertsblokken (steenkool, ijzer, goud…).', es: 'Pica {n} bloques de mineral (carbón, hierro, oro…).' },
  gemme:   { fr: 'Miner {n} gemmes (rubis, émeraude, diamant…).', en: 'Mine {n} gems (ruby, emerald, diamond…).', nl: 'Hak {n} edelstenen (robijn, smaragd, diamant…).', es: 'Pica {n} gemas (rubí, esmeralda, diamante…).' },
  charbon: { fr: 'Miner {n} blocs de charbon.', en: 'Mine {n} coal blocks.', nl: 'Hak {n} steenkoolblokken.', es: 'Pica {n} bloques de carbón.' },
  or:      { fr: 'Miner {n} blocs de minerai d’or.', en: 'Mine {n} gold ore blocks.', nl: 'Hak {n} gouderts-blokken.', es: 'Pica {n} bloques de mineral de oro.' },
  diamant: { fr: 'Miner {n} diamants.', en: 'Mine {n} diamonds.', nl: 'Hak {n} diamanten.', es: 'Pica {n} diamantes.' },
  chests:  { fr: 'Ouvrir {n} coffres en minant.', en: 'Open {n} chests while mining.', nl: 'Open {n} kisten tijdens het hakken.', es: 'Abre {n} cofres mientras picas.' },
  manual:  { fr: 'Casser {n} blocs à la main (blocs validés par le serveur, hors Auto-Dig).', en: 'Break {n} blocks by hand (server-validated blocks, Auto-Dig excluded).', nl: 'Breek {n} blokken met de hand (door de server gevalideerd, zonder Auto-Dig).', es: 'Rompe {n} bloques a mano (validados por el servidor, sin Auto-Dig).' },
  streak:  { fr: 'Jouer {n} jours de suite (au moins un bloc cassé à la main chaque jour, heure de Bruxelles).', en: 'Play {n} days in a row (at least one block broken by hand each day, Brussels time).', nl: 'Speel {n} dagen op rij (elke dag minstens één blok met de hand gebroken, Brusselse tijd).', es: 'Juega {n} días seguidos (al menos un bloque roto a mano cada día, hora de Bruselas).' },
  days:    { fr: 'Jouer {n} jours différents (pas forcément d’affilée).', en: 'Play on {n} different days (not necessarily in a row).', nl: 'Speel op {n} verschillende dagen (niet per se op rij).', es: 'Juega {n} días distintos (no necesariamente seguidos).' },
  types:   { fr: 'Miner {n} types de blocs différents.', en: 'Mine {n} different block types.', nl: 'Hak {n} verschillende soorten blokken.', es: 'Pica {n} tipos de bloques distintos.' },
  seasons: { fr: 'Être classé à la clôture de {n} saisons.', en: 'Be ranked when {n} seasons close.', nl: 'Sta in het klassement bij de afsluiting van {n} seizoenen.', es: 'Estar clasificado al cierre de {n} temporadas.' },
  podium:  { fr: 'Finir dans les 3 premiers du classement final de {n} saison(s).', en: 'Finish in the top 3 of the final ranking of {n} season(s).', nl: 'Eindig bij de eerste 3 in de eindstand van {n} seizoen(en).', es: 'Termina entre los 3 primeros de la clasificación final de {n} temporada(s).' },
  wins:    { fr: 'Gagner {n} saison(s) (1re place du classement final).', en: 'Win {n} season(s) (1st place in the final ranking).', nl: 'Win {n} seizoen(en) (1e plaats in de eindstand).', es: 'Gana {n} temporada(s) (1.er puesto en la clasificación final).' },
};

const _one = (id, category, icon, condition, threshold, names, descKey, sort, extra = {}) =>
  ({ id, status: 'active', category, icon, condition, threshold, names, descriptions: _desc(DESC[descKey], threshold), sort, ...extra });

const SEED_V2 = [
  // Profondeur (par saison : la profondeur repart de zéro chaque semaine)
  _one('profondeur_10', 'profondeur', '⛏️', 'max_depth', 10, { fr: 'Premiers mètres', en: 'First metres', nl: 'Eerste meters', es: 'Primeros metros' }, 'depth', 101),
  _one('profondeur_50', 'profondeur', '🪜', 'max_depth', 50, { fr: 'Cinquante mètres', en: 'Fifty metres', nl: 'Vijftig meter', es: 'Cincuenta metros' }, 'depth', 102),
  _one('profondeur_250', 'profondeur', '🏔️', 'max_depth', 250, { fr: 'Deux cent cinquante mètres', en: 'Two hundred and fifty metres', nl: 'Tweehonderdvijftig meter', es: 'Doscientos cincuenta metros' }, 'depth', 104),
  _one('profondeur_2500', 'profondeur', '🌌', 'max_depth', 2500, { fr: 'Les entrailles de la Terre', en: 'The bowels of the Earth', nl: 'Het binnenste van de aarde', es: 'Las entrañas de la Tierra' }, 'depth', 107, { status: 'inactive' }),
  // Pierre (type « pierre ») et emblèmes
  _one('pierre_10', 'minage', '🪨', 'blocks_of_type', 10, { fr: 'Premier caillou', en: 'First pebble', nl: 'Eerste kiezel', es: 'Primer guijarro' }, 'stone', 201, { blockId: 'pierre' }),
  _one('pierre_1000', 'minage', '🪨', 'blocks_of_type', 1000, { fr: 'Maître carrier', en: 'Master quarrier', nl: 'Meester-steenhouwer', es: 'Maestro cantero' }, 'stone', 203, { blockId: 'pierre' }),
  _one('pierre_10000', 'minage', '🪨', 'blocks_of_type', 10000, { fr: 'Briseur de roche', en: 'Rock breaker', nl: 'Rotsbreker', es: 'Rompedor de rocas' }, 'stone', 204, { blockId: 'pierre' }),
  _one('pierre_100000', 'minage', '🪨', 'blocks_of_type', 100000, { fr: 'Légende de la carrière', en: 'Quarry legend', nl: 'Legende van de groeve', es: 'Leyenda de la cantera' }, 'stone', 205, { blockId: 'pierre' }),
  ..._tiered('famille_terre', 'minage', '🟫', 'blocks_of_family', { blockId: 'terre' }, [10, 100, 1000, 10000], { fr: 'Fouisseur', en: 'Burrower', nl: 'Graver', es: 'Excavador' }, DESC.terre, 210),
  ..._tiered('famille_minerai', 'minage', '⚒️', 'blocks_of_family', { blockId: 'minerai' }, [10, 100, 1000, 10000], { fr: 'Prospecteur', en: 'Prospector', nl: 'Prospector', es: 'Prospector' }, DESC.minerai, 220),
  ..._tiered('famille_gemme', 'minage', '💎', 'blocks_of_family', { blockId: 'gemme' }, [10, 100, 1000, 10000], { fr: 'Joaillier', en: 'Jeweller', nl: 'Juwelier', es: 'Joyero' }, DESC.gemme, 230),
  ..._tiered('charbon', 'minage', '⚫', 'blocks_of_type', { blockId: 'charbon' }, [10, 100, 1000], { fr: 'Charbonnier', en: 'Coal miner', nl: 'Kolenmijner', es: 'Carbonero' }, DESC.charbon, 240),
  ..._tiered('or', 'minage', '🟡', 'blocks_of_type', { blockId: 'minerai_or' }, [10, 100, 1000], { fr: 'Chercheur d’or', en: 'Gold seeker', nl: 'Goudzoeker', es: 'Buscador de oro' }, DESC.or, 250),
  ..._tiered('diamant', 'minage', '💠', 'blocks_of_type', { blockId: 'diamant' }, [10, 100, 1000], { fr: 'Diamantaire', en: 'Diamond cutter', nl: 'Diamantslijper', es: 'Diamantista' }, DESC.diamant, 260),
  // Blocs cassés à la main, validés par le serveur (classement #73) — jamais les clics bruts ni l'Auto-Dig
  _one('manuel_100', 'minage', '✋', 'manual_blocks', 100, { fr: 'Coup de main', en: 'Handy', nl: 'Handwerk', es: 'Manos a la obra' }, 'manual', 270),
  _one('manuel_1000', 'minage', '✋', 'manual_blocks', 1000, { fr: 'À la force des bras', en: 'By sheer strength', nl: 'Met spierkracht', es: 'A pulso' }, 'manual', 271),
  _one('manuel_10000', 'minage', '💪', 'manual_blocks', 10000, { fr: 'Bras d’acier', en: 'Arms of steel', nl: 'Stalen armen', es: 'Brazos de acero' }, 'manual', 272),
  _one('manuel_100000', 'minage', '💪', 'manual_blocks', 100000, { fr: 'Infatigable', en: 'Tireless', nl: 'Onvermoeibaar', es: 'Incansable' }, 'manual', 273),
  // Exploration
  _one('explorateur_5', 'exploration', '🔦', 'distinct_types', 5, { fr: 'Curieux', en: 'Curious', nl: 'Nieuwsgierig', es: 'Curioso' }, 'types', 301),
  _one('explorateur_15', 'exploration', '🗺️', 'distinct_types', 15, { fr: 'Grand explorateur', en: 'Great explorer', nl: 'Grote ontdekkingsreiziger', es: 'Gran explorador' }, 'types', 303),
  _one('explorateur_20', 'exploration', '🧭', 'distinct_types', 20, { fr: 'Cartographe des profondeurs', en: 'Cartographer of the deep', nl: 'Cartograaf van de diepte', es: 'Cartógrafo de las profundidades' }, 'types', 304),
  // Coffres trouvés en minant (les coffres achetés ne comptent pas : aucune incitation à dépenser)
  _one('coffres_10', 'coffres', '🧰', 'chests_opened', 10, { fr: 'Chasseur de trésors', en: 'Treasure hunter', nl: 'Schattenjager', es: 'Cazatesoros' }, 'chests', 402),
  _one('coffres_50', 'coffres', '🧰', 'chests_opened', 50, { fr: 'Collectionneur de coffres', en: 'Chest collector', nl: 'Kistenverzamelaar', es: 'Coleccionista de cofres' }, 'chests', 403),
  _one('coffres_100', 'coffres', '💰', 'chests_opened', 100, { fr: 'Cent coffres', en: 'A hundred chests', nl: 'Honderd kisten', es: 'Cien cofres' }, 'chests', 404),
  _one('coffres_500', 'coffres', '💰', 'chests_opened', 500, { fr: 'Trésorier', en: 'Treasurer', nl: 'Schatbewaarder', es: 'Tesorero' }, 'chests', 405),
  _one('coffres_1000', 'coffres', '👑', 'chests_opened', 1000, { fr: 'Roi des trésors', en: 'Treasure king', nl: 'Schattenkoning', es: 'Rey del tesoro' }, 'chests', 406),
  // Série de jours consécutifs (Europe/Brussels) : record, suivi depuis la mise en service
  ...[[3, '🔥', 'Bien parti', 'Off to a good start', 'Goed begonnen', 'Buen comienzo'],
    [7, '🔥', 'Une semaine d’affilée', 'A week in a row', 'Een week op rij', 'Una semana seguida'],
    [14, '🔥', 'Deux semaines d’affilée', 'Two weeks in a row', 'Twee weken op rij', 'Dos semanas seguidas'],
    [30, '🌟', 'Un mois sans relâche', 'A month without a break', 'Een maand zonder pauze', 'Un mes sin descanso'],
    [60, '🌟', 'Deux mois sans relâche', 'Two months without a break', 'Twee maanden zonder pauze', 'Dos meses sin descanso'],
    [100, '🏅', 'Cent jours d’affilée', 'A hundred days in a row', 'Honderd dagen op rij', 'Cien días seguidos'],
    [180, '🏅', 'Six mois à la mine', 'Six months in the mine', 'Zes maanden in de mijn', 'Seis meses en la mina'],
    [365, '🏆', 'Une année entière', 'A whole year', 'Een heel jaar', 'Un año entero'],
  ].map(([n, icon, fr, en, nl, es], i) => _one(`serie_${n}`, 'serie', icon, 'streak_days', n, { fr, en, nl, es }, 'streak', 501 + i)),
  // Jours actifs cumulés (pas forcément consécutifs)
  _one('jours_30', 'fidelite', '📅', 'play_days', 30, { fr: 'Un mois à la mine', en: 'A month in the mine', nl: 'Een maand in de mijn', es: 'Un mes en la mina' }, 'days', 602),
  _one('jours_100', 'fidelite', '📅', 'play_days', 100, { fr: 'Cent jours à la mine', en: 'A hundred days in the mine', nl: 'Honderd dagen in de mijn', es: 'Cien días en la mina' }, 'days', 603),
  _one('jours_365', 'fidelite', '🗓️', 'play_days', 365, { fr: 'Habitué de la mine', en: 'Mine regular', nl: 'Vaste gast in de mijn', es: 'Habitual de la mina' }, 'days', 604),
  // Saisons : instantanés officiels de clôture (#29/#73), jamais une promotion de ligue (#98)
  _one('saisons_1', 'competition', '🎟️', 'seasons_played', 1, { fr: 'Première saison', en: 'First season', nl: 'Eerste seizoen', es: 'Primera temporada' }, 'seasons', 701),
  _one('saisons_5', 'competition', '🎟️', 'seasons_played', 5, { fr: 'Habitué des saisons', en: 'Season regular', nl: 'Seizoensvaste', es: 'Habitual de las temporadas' }, 'seasons', 702),
  _one('saisons_10', 'competition', '🎖️', 'seasons_played', 10, { fr: 'Vétéran', en: 'Veteran', nl: 'Veteraan', es: 'Veterano' }, 'seasons', 703),
  _one('saisons_25', 'competition', '🎖️', 'seasons_played', 25, { fr: 'Pilier de la mine', en: 'Pillar of the mine', nl: 'Pijler van de mijn', es: 'Pilar de la mina' }, 'seasons', 704),
  _one('saisons_52', 'competition', '🏛️', 'seasons_played', 52, { fr: 'Une année de saisons', en: 'A year of seasons', nl: 'Een jaar aan seizoenen', es: 'Un año de temporadas' }, 'seasons', 705),
  _one('podium_1', 'competition', '🥉', 'season_podiums', 1, { fr: 'Sur le podium', en: 'On the podium', nl: 'Op het podium', es: 'En el podio' }, 'podium', 711),
  _one('podium_5', 'competition', '🥈', 'season_podiums', 5, { fr: 'Habitué du podium', en: 'Podium regular', nl: 'Vaste podiumgast', es: 'Habitual del podio' }, 'podium', 712),
  _one('victoire_1', 'competition', '🥇', 'season_wins', 1, { fr: 'Champion de la semaine', en: 'Champion of the week', nl: 'Kampioen van de week', es: 'Campeón de la semana' }, 'wins', 721),
  _one('victoire_5', 'competition', '🏆', 'season_wins', 5, { fr: 'Quintuple champion', en: 'Five-time champion', nl: 'Vijfvoudig kampioen', es: 'Pentacampeón' }, 'wins', 722),
  _one('victoire_10', 'competition', '👑', 'season_wins', 10, { fr: 'Légende des saisons', en: 'Season legend', nl: 'Seizoenslegende', es: 'Leyenda de las temporadas' }, 'wins', 723),
];
// Brouillons de la première série publiés avec le lot 2 (s'ils n'ont jamais été touchés dans le panel).
// « blocs_1000 » reste désactivé : il compte aussi l'Auto-Dig (remplacé par « manuel_1000 »).
const V2_ACTIVATE = ['profondeur_500', 'profondeur_1000', 'premier_coffre', 'fidele_7'];

// ── Schéma ────────────────────────────────────────────────────────────────────

/** Tables en ajout seul et première série (une seule fois). Idempotent. */
function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS badges (
      id           TEXT    PRIMARY KEY,
      status       TEXT    NOT NULL DEFAULT 'inactive',
      category     TEXT    NOT NULL,
      visibility   TEXT    NOT NULL DEFAULT 'visible',
      icon         TEXT    NOT NULL,
      image        TEXT,
      condition    TEXT    NOT NULL,
      block_id     TEXT,
      threshold    INTEGER NOT NULL,
      names        TEXT    NOT NULL,
      descriptions TEXT    NOT NULL,
      starts_at    TEXT,
      ends_at      TEXT,
      sort         INTEGER NOT NULL DEFAULT 0,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS player_badges (
      user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_id  TEXT    NOT NULL,
      earned_at TEXT    NOT NULL,
      value     INTEGER NOT NULL,
      PRIMARY KEY (user_id, badge_id)
    );
    CREATE INDEX IF NOT EXISTS idx_player_badges_badge ON player_badges (badge_id);
    CREATE TABLE IF NOT EXISTS badge_player_stats (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      stat    TEXT    NOT NULL,
      value   INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, stat)
    );
    CREATE TABLE IF NOT EXISTS badge_tracking (
      user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      season_id  INTEGER,
      ref_depth  INTEGER NOT NULL DEFAULT 0,
      ref_counts TEXT    NOT NULL DEFAULT '{}',
      last_day   TEXT,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS badge_event_baselines (
      user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_id TEXT    NOT NULL,
      base     INTEGER NOT NULL,
      PRIMARY KEY (user_id, badge_id)
    );
    CREATE TABLE IF NOT EXISTS badge_audit (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      action     TEXT    NOT NULL,
      badge_id   TEXT,
      details    TEXT
    );
    CREATE TABLE IF NOT EXISTS badge_meta (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  // Notification de déblocage (recette #38-E) : colonne ajoutée, 1 par défaut → les badges déjà
  // obtenus comptent comme notifiés (aucune ligne réécrite, aucun toast rétroactif).
  if (!conn().prepare('PRAGMA table_info(player_badges)').all().some(c => c.name === 'notified')) {
    conn().exec('ALTER TABLE player_badges ADD COLUMN notified INTEGER NOT NULL DEFAULT 1');
  }
  // Badges épinglés (favoris, 3 au plus) : colonne ajoutée, NULL = non épinglé
  if (!conn().prepare('PRAGMA table_info(player_badges)').all().some(c => c.name === 'pinned_at')) {
    conn().exec('ALTER TABLE player_badges ADD COLUMN pinned_at TEXT');
  }
  // Somme des blocs manuels validés d'un joueur (toutes saisons) : index en ajout seul
  conn().exec('CREATE INDEX IF NOT EXISTS idx_season_rankings_user ON season_rankings (user_id)');
  const seeded = conn().prepare("SELECT value FROM badge_meta WHERE key = 'seeded'").get();
  if (!seeded) {
    db.runTransaction(() => {
      SEED.forEach((b, i) => {
        if (!getBadgeRow(b.id)) _insert(normalizeBadge({ ...b, sort: (i + 1) * 10 }));
      });
      conn().prepare("INSERT INTO badge_meta (key, value) VALUES ('seeded', ?)").run(new Date().toISOString());
      conn().prepare("INSERT OR IGNORE INTO badge_meta (key, value) VALUES ('activated_at', ?)").run(new Date().toISOString());
      _audit('seed', null, { ids: SEED.map(b => b.id) });
    });
  }
  _seedV2();
}

/**
 * Lot 2 (05/12) : badges ajoutés une seule fois (jamais réécrits), brouillons non touchés publiés,
 * blocs manuels validés repris des classements persistés (preuve : season_rankings), séries
 * suivies à partir de maintenant (aucune série passée inventée).
 */
function _seedV2() {
  if (conn().prepare("SELECT 1 FROM badge_meta WHERE key = 'seeded_v2'").get()) return;
  const nowIso = new Date().toISOString();
  db.runTransaction(() => {
    const added = [], skipped = [], activated = [];
    const known = _knownBlockIds();
    for (const b of SEED_V2) {
      if (getBadgeRow(b.id)) { skipped.push(b.id); continue; }
      try { _insert(normalizeBadge(b, { knownBlockIds: known })); added.push(b.id); }
      catch (err) { skipped.push(b.id); console.warn(`[badges] lot 2 : ${b.id} ignoré (${err.details?.join(' ') ?? err.message})`); }
    }
    const touched = new Set(conn().prepare("SELECT DISTINCT badge_id FROM badge_audit WHERE action IN ('update', 'status') AND badge_id IS NOT NULL").all().map(r => r.badge_id));
    for (const id of V2_ACTIVATE) {
      const row = getBadgeRow(id);
      if (row && row.status === 'inactive' && !touched.has(id)) {
        conn().prepare("UPDATE badges SET status = 'active', updated_at = datetime('now') WHERE id = ?").run(id);
        activated.push(id);
      }
    }
    // Blocs manuels validés déjà au classement : repris tels quels (référence des jours actifs)
    const upsert = conn().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?)
        ON CONFLICT(user_id, stat) DO NOTHING`);
    let players = 0;
    for (const r of conn().prepare(`SELECT user_id, SUM(MIN(effective_manual_blocks, manual_blocks)) AS n
        FROM season_rankings GROUP BY user_id`).all()) {
      const n = Math.max(0, r.n ?? 0);
      upsert.run(r.user_id, 'manual_seen', n);
      upsert.run(r.user_id, 'manual_blocks', n);
      players++;
    }
    conn().prepare("INSERT OR IGNORE INTO badge_meta (key, value) VALUES ('streak_since', ?)").run(nowIso);
    conn().prepare("INSERT INTO badge_meta (key, value) VALUES ('seeded_v2', ?)").run(nowIso);
    _audit('seed_v2', null, { added, skipped, activated, manualBackfillPlayers: players });
  });
}

function streakSince() {
  return conn().prepare("SELECT value FROM badge_meta WHERE key = 'streak_since'").get()?.value ?? null;
}

function activatedAt() {
  return conn().prepare("SELECT value FROM badge_meta WHERE key = 'activated_at'").get()?.value ?? null;
}

function _audit(action, badgeId, details) {
  conn().prepare('INSERT INTO badge_audit (action, badge_id, details) VALUES (?, ?, ?)')
    .run(action, badgeId, details ? JSON.stringify(details) : null);
}

// ── Lecture / normalisation ───────────────────────────────────────────────────

function _row(r) {
  if (!r) return null;
  return {
    id: r.id, status: r.status, category: r.category, visibility: r.visibility, icon: r.icon, image: r.image ?? null,
    condition: r.condition, blockId: r.block_id ?? null, threshold: r.threshold,
    names: JSON.parse(r.names), descriptions: JSON.parse(r.descriptions),
    startsAt: r.starts_at ?? null, endsAt: r.ends_at ?? null, sort: r.sort,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

function getBadgeRow(id) { return _row(conn().prepare('SELECT * FROM badges WHERE id = ?').get(id)); }
function listBadges() { return conn().prepare('SELECT * FROM badges ORDER BY sort, id').all().map(_row); }

function _str(v, max) { return typeof v === 'string' ? v.trim().slice(0, max) : ''; }

function _localized(input, max, label, errors) {
  const out = {};
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  for (const l of LANGS) { const s = _str(src[l], max); if (s) out[l] = s; }
  if (!out.fr) errors.push(`${label} : le français est obligatoire.`);
  return out;
}

function _date(v, label, errors) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !DATE_RE.test(v) || Number.isNaN(Date.parse(v))) {
    errors.push(`${label} : date ISO UTC attendue (ex. 2026-10-31T00:00:00Z).`);
    return null;
  }
  return new Date(v).toISOString();
}

/**
 * Valide et normalise un badge saisi. Lève BadgeError(400) avec la liste des erreurs.
 * `knownBlockIds` : types publiés au moins une fois (catalogue #37).
 */
function normalizeBadge(input, { knownBlockIds = _knownBlockIds() } = {}) {
  const errors = [];
  const b = input && typeof input === 'object' ? input : {};
  const id = _str(b.id, 40);
  if (!ID_RE.test(id)) errors.push('Identifiant : 2 à 40 caractères, minuscules, chiffres et « _ », commençant par une lettre.');
  const status = b.status ?? 'inactive';
  if (!STATUSES.includes(status)) errors.push('Statut inconnu.');
  if (!CATEGORIES.includes(b.category)) errors.push(`Catégorie : ${CATEGORIES.join(', ')}.`);
  const visibility = b.visibility ?? 'visible';
  if (!VISIBILITY.includes(visibility)) errors.push('Visibilité : visible ou hidden.');
  const icon = _str(b.icon, 16);
  if (!icon || /[<>"'&]/.test(icon)) errors.push('Icône : un emoji (16 caractères au plus).');
  const image = b.image ? _str(b.image, 200) : null;
  if (image && !IMAGE_RE.test(image)) errors.push('Image : chemin /assets/…, /media/blocks|icons/… ou /api/collections/images/… attendu.');
  if (!CONDITIONS.includes(b.condition) && !SYSTEM_CONDITIONS.includes(b.condition)) errors.push(`Condition : ${CONDITIONS.join(', ')}.`);
  let blockId = null;
  if (b.condition === 'blocks_of_type') {
    blockId = _str(b.blockId, 40);
    if (!knownBlockIds.has(blockId)) errors.push('Type de bloc : identifiant stable du catalogue de blocs attendu.');
  } else if (b.condition === 'blocks_of_family') {
    blockId = _str(b.blockId, 40);
    if (!FAMILIES.includes(blockId)) errors.push(`Famille de blocs : ${FAMILIES.join(', ')}.`);
  }
  const threshold = Number(b.threshold);
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > MAX_THRESHOLD) errors.push('Seuil : entier de 1 à 1 000 000 000.');
  const names = _localized(b.names, 60, 'Nom', errors);
  const descriptions = _localized(b.descriptions, 200, 'Description', errors);
  const startsAt = _date(b.startsAt, 'Début', errors);
  const endsAt   = _date(b.endsAt, 'Fin', errors);
  if (startsAt && endsAt && endsAt <= startsAt) errors.push('La fin doit être postérieure au début.');
  const sort = Number.isInteger(b.sort) ? Math.max(0, Math.min(1e6, b.sort)) : 0;
  if (errors.length) throw new BadgeError(400, 'Badge invalide.', errors);
  return { id, status, category: b.category, visibility, icon, image, condition: b.condition, blockId, threshold,
    names, descriptions, startsAt, endsAt, sort };
}

function _knownBlockIds() {
  const ids = blockCatalog.publishedIds();
  for (const t of blockCatalog.readPublished().types) ids.add(t.id);
  return ids;
}

function _insert(b) {
  conn().prepare(`INSERT INTO badges (id, status, category, visibility, icon, image, condition, block_id, threshold,
      names, descriptions, starts_at, ends_at, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(b.id, b.status, b.category, b.visibility, b.icon, b.image, b.condition, b.blockId, b.threshold,
      JSON.stringify(b.names), JSON.stringify(b.descriptions), b.startsAt, b.endsAt, b.sort);
}

// ── Administration ────────────────────────────────────────────────────────────

function createBadge(input) {
  const b = normalizeBadge(input);
  return db.runTransaction(() => {
    if (getBadgeRow(b.id)) throw new BadgeError(409, 'Un badge porte déjà cet identifiant.');
    if (conn().prepare('SELECT COUNT(*) AS n FROM badges').get().n >= MAX_BADGES) throw new BadgeError(400, 'Nombre maximal de badges atteint.');
    _insert(b);
    _audit('create', b.id, { after: b });
    return getBadgeRow(b.id);
  });
}

/** Modifie un badge (l'identifiant ne change jamais). Les badges déjà obtenus sont conservés. */
function updateBadge(id, input) {
  return db.runTransaction(() => {
    const before = getBadgeRow(id);
    if (!before) throw new BadgeError(404, 'Badge introuvable.');
    const b = normalizeBadge({ ...before, ...input, id, status: input?.status ?? before.status });
    conn().prepare(`UPDATE badges SET status = ?, category = ?, visibility = ?, icon = ?, image = ?, condition = ?,
        block_id = ?, threshold = ?, names = ?, descriptions = ?, starts_at = ?, ends_at = ?, sort = ?,
        updated_at = datetime('now') WHERE id = ?`)
      .run(b.status, b.category, b.visibility, b.icon, b.image, b.condition, b.blockId, b.threshold,
        JSON.stringify(b.names), JSON.stringify(b.descriptions), b.startsAt, b.endsAt, b.sort, id);
    // Changement de condition ou de période : les bases d'événement repartent de zéro
    if (before.condition !== b.condition || before.blockId !== b.blockId || before.startsAt !== b.startsAt) {
      conn().prepare('DELETE FROM badge_event_baselines WHERE badge_id = ?').run(id);
    }
    const { createdAt, updatedAt, ...prev } = before;
    _audit('update', id, { before: prev, after: b });
    return getBadgeRow(id);
  });
}

/** Active, désactive ou archive (jamais de suppression : les badges obtenus restent). */
function setStatus(id, status) {
  if (!STATUSES.includes(status)) throw new BadgeError(400, 'Statut inconnu.');
  return db.runTransaction(() => {
    const before = getBadgeRow(id);
    if (!before) throw new BadgeError(404, 'Badge introuvable.');
    conn().prepare("UPDATE badges SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
    _audit('status', id, { from: before.status, to: status });
    return getBadgeRow(id);
  });
}

function earnedCounts() {
  const out = {};
  for (const r of conn().prepare('SELECT badge_id, COUNT(*) AS n FROM player_badges GROUP BY badge_id').all()) out[r.badge_id] = r.n;
  return out;
}

function _statKey(b) {
  if (b.condition === 'blocks_of_type') return `blocks:${b.blockId}`;
  if (b.condition === 'blocks_of_family') return `family:${b.blockId}`;
  if (b.condition === 'streak_days') return 'streak_best';
  return b.condition;
}

/** Famille (catégorie du catalogue #37) de chaque type publié. */
function _familyMap() {
  return new Map(blockCatalog.readPublished().types.map(t => [t.id, t.category]));
}

/**
 * Prévisualisation d'un badge saisi (sans l'enregistrer) : validation, nombre de joueurs qui
 * rempliraient déjà la condition avec les statistiques suivies, et répartition de la progression.
 */
function previewBadge(input) {
  const b = normalizeBadge({ ...input, id: input?.id || 'apercu' });
  const players = conn().prepare('SELECT COUNT(DISTINCT user_id) AS n FROM badge_tracking').get().n;
  let reached = 0, halfway = 0;
  const per = new Map();
  for (const r of conn().prepare('SELECT user_id, stat, value FROM badge_player_stats').all()) {
    if (!per.has(r.user_id)) per.set(r.user_id, {});
    per.get(r.user_id)[r.stat] = r.value;
  }
  const fam = _familyMap(), key = _statKey(b);
  for (const stats of per.values()) {
    const v = _statValue(stats, key, fam);
    if (v >= b.threshold) reached++; else if (v * 2 >= b.threshold && v > 0) halfway++;
  }
  const windowed = !!(b.startsAt || b.endsAt);
  return {
    badge: b, playersTracked: players, wouldEarnNow: windowed ? 0 : reached, halfway,
    note: windowed
      ? "Badge d'événement : seule la progression réalisée pendant la période compte (aucun joueur ne l'obtient d'office)."
      : 'Joueurs remplissant déjà la condition : ils recevront le badge à leur prochaine sauvegarde si le badge est actif.',
  };
}

function listAudit({ limit = 100 } = {}) {
  const n = Math.max(1, Math.min(500, Number(limit) || 100));
  return conn().prepare('SELECT * FROM badge_audit ORDER BY id DESC LIMIT ?').all(n)
    .map(r => ({ id: r.id, createdAt: r.created_at, action: r.action, badgeId: r.badge_id, details: r.details ? JSON.parse(r.details) : null }));
}

function adminSummary() {
  const counts = earnedCounts();
  return {
    activatedAt: activatedAt(),
    conditions: CONDITIONS, categories: CATEGORIES, statuses: STATUSES, visibilities: VISIBILITY, langs: LANGS, families: FAMILIES,
    streakSince: streakSince(),
    blockTypes: blockCatalog.getPublished().types.map(t => ({ id: t.id, name: t.names?.fr ?? t.id, names: t.names ?? {}, icon: t.icon, category: t.category })),
    playersTracked: conn().prepare('SELECT COUNT(*) AS n FROM badge_tracking').get().n,
    badges: listBadges().map(b => ({ ...b, earnedCount: counts[b.id] ?? 0 })),
  };
}

// ── Statistiques fiables et attribution ───────────────────────────────────────

function _getStats(userId) {
  const out = {};
  for (const r of conn().prepare('SELECT stat, value FROM badge_player_stats WHERE user_id = ?').all(userId)) out[r.stat] = r.value;
  return out;
}

function _statValue(stats, key, fam = null) {
  if (key === 'distinct_types') return Object.keys(stats).filter(k => k.startsWith('blocks:') && stats[k] > 0).length;
  if (key.startsWith('family:')) {
    const family = key.slice(7), map = fam ?? _familyMap();
    let n = 0;
    for (const [k, v] of Object.entries(stats)) if (k.startsWith('blocks:') && map.get(k.slice(7)) === family) n += v;
    return n;
  }
  return stats[key] ?? 0;
}

function _dayInTz(ms) {
  return require('./dateFormat')('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

/** Veille d'un jour civil « AAAA-MM-JJ » (arithmétique de calendrier : insensible aux changements d'heure). */
function _prevDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Blocs cassés à la main et validés par le serveur, toutes saisons (classement #73) : jamais le client. */
function _manualValidated(userId) {
  return Math.max(0, conn().prepare(`SELECT COALESCE(SUM(MIN(effective_manual_blocks, manual_blocks)), 0) AS n
      FROM season_rankings WHERE user_id = ?`).get(userId).n);
}

/** Saisons clôturées où le joueur figure au classement officiel figé (#29/#73), podiums et victoires. */
function _seasonRecord(userId) {
  const r = conn().prepare(`SELECT COUNT(DISTINCT season_id) AS played, COALESCE(SUM(rank <= 3), 0) AS podiums,
      COALESCE(SUM(rank = 1), 0) AS wins FROM season_standings WHERE user_id = ? AND eligible = 1 AND rank IS NOT NULL`).get(userId);
  return { seasons_played: r.played, season_podiums: r.podiums, season_wins: r.wins };
}

/** Compteurs cumulés déclarés par le client : { id: entier ≥ 0 }, ids bien formés seulement. */
function sanitizeCounts(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let n = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (n >= MAX_TYPES_PER_SAVE) break;
    if (!ID_RE.test(k) || !Number.isSafeInteger(v) || v < 0) continue;
    out[k] = v; n++;
  }
  return out;
}

function _inWindow(b, nowIso) {
  return (!b.startsAt || nowIso >= b.startsAt) && (!b.endsAt || nowIso < b.endsAt);
}

/**
 * Traite une sauvegarde acceptée : crédite les statistiques fiables et attribue les badges.
 * Ne lève jamais vers l'appelant pour une donnée client invalide (ignorée).
 * @returns {Array<{id, icon, names}>} badges obtenus et pas encore notifiés au joueur (cette sauvegarde
 *   et les précédentes dont la réponse a été perdue) ; le client confirme par markNotified().
 */
function processSave(userId, data, { nowMs = Date.now() } = {}) {
  const season = db.getActiveSeason();
  const tracking = db.getDepthTracking(userId);
  return db.runTransaction(() => {
    const before = _getStats(userId);
    const after = { ...before };
    let t = conn().prepare('SELECT * FROM badge_tracking WHERE user_id = ?').get(userId);
    const reported = sanitizeCounts(data?.stats?.minedByType);
    if (!t) t = { user_id: userId, season_id: null, ref_depth: 0, ref_counts: '{}', last_day: null };
    const refCounts = JSON.parse(t.ref_counts || '{}');

    // Profondeur retenue par le serveur pour la saison active (jamais la valeur déclarée)
    const accepted = season && tracking && tracking.season_id === season.id ? tracking.accepted_depth : null;
    let seasonId = t.season_id, refDepth = t.ref_depth;
    if (accepted !== null && seasonId !== season.id) { seasonId = season.id; refDepth = 0; }

    // Compteur remis à zéro côté client (réinitialisation, autre appareil) : nouvelle référence
    for (const [id, v] of Object.entries(reported)) if ((refCounts[id] ?? 0) > v) refCounts[id] = v;

    let credited = 0;
    if (accepted !== null) {
      let budget = Math.max(0, accepted - refDepth);
      const types = new Map(blockCatalog.readPublished().types.map(x => [x.id, x]));
      const ids = Object.keys(reported).filter(id => reported[id] > (refCounts[id] ?? 0)).sort();
      for (const id of ids) {
        const type = types.get(id);
        if (!type || type.minDepth > accepted) continue;   // type inconnu ou hors de portée : jamais crédité
        const n = Math.min(reported[id] - (refCounts[id] ?? 0), budget);
        if (n <= 0) break;
        refCounts[id] = (refCounts[id] ?? 0) + n;
        budget -= n;
        credited += n;
        after[`blocks:${id}`] = (after[`blocks:${id}`] ?? 0) + n;
        if (type.category === 'coffre') after.chests_opened = (after.chests_opened ?? 0) + n;
      }
      refDepth += credited;
      if (accepted > (after.max_depth ?? 0)) after.max_depth = accepted;
    }
    if (credited > 0) after.blocks_total = (after.blocks_total ?? 0) + credited;

    // Journée active (05/12) : au moins un bloc cassé à la main ET validé par le serveur ce jour-là
    // (heure de Bruxelles, horloge du serveur). Ni un onglet ouvert, ni l'Auto-Dig seul, ni une
    // connexion ne suffisent ; plusieurs sauvegardes ou appareils le même jour = une seule journée.
    const manual = _manualValidated(userId);
    const active = manual > (after.manual_seen ?? 0);
    if (manual !== (after.manual_seen ?? 0)) after.manual_seen = manual;
    if (manual > (after.manual_blocks ?? 0)) after.manual_blocks = manual;
    let lastDay = t.last_day;
    if (active) {
      const day = _dayInTz(nowMs);
      if (!lastDay || day > lastDay) {
        after.play_days = (after.play_days ?? 0) + 1;
        // Série : aucune série antérieure inventée (suivi à partir de la mise en service)
        after.streak_current = after.streak_current === undefined || lastDay !== _prevDay(day) ? 1 : after.streak_current + 1;
        lastDay = day;
      } else if (after.streak_current === undefined) {
        after.streak_current = 1;
      }
      if (after.streak_current > (after.streak_best ?? 0)) after.streak_best = after.streak_current;
    }
    // Saisons : seulement les classements officiels figés à la clôture (jamais en baisse)
    for (const [k, v] of Object.entries(_seasonRecord(userId))) if (v > (after[k] ?? 0)) after[k] = v;

    conn().prepare(`INSERT INTO badge_tracking (user_id, season_id, ref_depth, ref_counts, last_day, updated_at)
        VALUES (?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(user_id) DO UPDATE SET season_id = excluded.season_id, ref_depth = excluded.ref_depth,
          ref_counts = excluded.ref_counts, last_day = excluded.last_day, updated_at = excluded.updated_at`)
      .run(userId, seasonId, refDepth, JSON.stringify(refCounts), lastDay);
    const upsert = conn().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?)
        ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value`);
    for (const [k, v] of Object.entries(after)) if (before[k] !== v) upsert.run(userId, k, v);

    _award(userId, before, after, nowMs);
    return pendingNotifications(userId);
  });
}

/** Badges obtenus dont le joueur n'a pas encore confirmé la notification (plus anciens d'abord). */
function pendingNotifications(userId) {
  return conn().prepare(`SELECT b.id, b.icon, b.image, b.names FROM player_badges pb JOIN badges b ON b.id = pb.badge_id
      WHERE pb.user_id = ? AND pb.notified = 0 ORDER BY pb.earned_at, b.id LIMIT 100`).all(userId)
    .map(r => ({ id: r.id, icon: r.icon, image: r.image, names: JSON.parse(r.names) }));
}

/** Le client a affiché la notification (toast + historique #26) : elle n'est plus renvoyée. */
function markNotified(userId, ids) {
  const list = Array.isArray(ids) ? ids.filter(x => typeof x === 'string' && x.length <= 64).slice(0, 50) : [];
  const upd = conn().prepare('UPDATE player_badges SET notified = 1 WHERE user_id = ? AND badge_id = ? AND notified = 0');
  return db.runTransaction(() => list.reduce((n, id) => n + upd.run(userId, id).changes, 0));
}

function _award(userId, before, after, nowMs) {
  const nowIso = new Date(nowMs).toISOString();
  const owned = new Set(conn().prepare('SELECT badge_id FROM player_badges WHERE user_id = ?').all(userId).map(r => r.badge_id));
  const getBase = conn().prepare('SELECT base FROM badge_event_baselines WHERE user_id = ? AND badge_id = ?');
  const setBase = conn().prepare('INSERT OR IGNORE INTO badge_event_baselines (user_id, badge_id, base) VALUES (?, ?, ?)');
  const insert  = conn().prepare('INSERT OR IGNORE INTO player_badges (user_id, badge_id, earned_at, value, notified) VALUES (?, ?, ?, ?, 0)');
  const earned = [];
  const fam = _familyMap();
  for (const b of listBadges()) {
    if (b.status !== 'active' || owned.has(b.id) || !_inWindow(b, nowIso)) continue;
    const key = _statKey(b);
    let value = _statValue(after, key, fam);
    if ((b.startsAt || b.endsAt) && !ABSOLUTE.has(b.condition)) {
      // Événement : seule la progression faite pendant la période compte
      let base = getBase.get(userId, b.id)?.base;
      if (base === undefined) { base = _statValue(before, key, fam); setBase.run(userId, b.id, base); }
      value -= base;
    }
    if (value >= b.threshold && insert.run(userId, b.id, nowIso, value).changes === 1) {
      earned.push({ id: b.id, icon: b.icon, image: b.image, names: b.names });
    }
  }
  return earned;
}

/** Vue joueur : badges visibles, obtenus ou non, avec progression chiffrée. */
function playerView(userId, { nowMs = Date.now() } = {}) {
  const nowIso = new Date(nowMs).toISOString();
  const stats = _getStats(userId);
  const owned = new Map(conn().prepare('SELECT * FROM player_badges WHERE user_id = ?').all(userId).map(r => [r.badge_id, r]));
  const bases = new Map(conn().prepare('SELECT badge_id, base FROM badge_event_baselines WHERE user_id = ?').all(userId).map(r => [r.badge_id, r.base]));
  const badges = [];
  const fam = _familyMap();
  const all = listBadges();
  const shown = all.filter(b => owned.has(b.id) || (b.status === 'active' && _inWindow(b, nowIso)));
  // Palier (1 = premier) parmi les badges affichés de la même famille de critère : couleur de la carte
  const groups = new Map();
  for (const b of shown) {
    if (b.startsAt || b.endsAt) continue;
    const g = _statKey(b);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(b.threshold);
  }
  for (const list of groups.values()) list.sort((a, c) => a - c);
  for (const b of shown) {
    const got = owned.get(b.id);
    const windowed = !!(b.startsAt || b.endsAt);
    const hidden = !got && b.visibility === 'hidden';
    let value = _statValue(stats, _statKey(b), fam);
    if (windowed && !ABSOLUTE.has(b.condition)) value = bases.has(b.id) ? value - bases.get(b.id) : 0;
    const tiers = windowed ? null : groups.get(_statKey(b));
    badges.push({
      id: b.id, category: b.category, icon: hidden ? '❔' : b.icon, image: hidden ? null : b.image,
      names: hidden ? null : b.names, descriptions: hidden ? null : b.descriptions, hidden,
      // Critère affiché dans la fiche du joueur (traduit côté client) ; jamais pour un badge secret non obtenu
      criterion: hidden ? null : { condition: b.condition, blockId: b.blockId, threshold: b.threshold },
      earned: !!got, earnedAt: got?.earned_at ?? null,
      progress: got ? null : { value: Math.min(Math.max(0, value), b.threshold), target: b.threshold },
      event: windowed ? { startsAt: b.startsAt, endsAt: b.endsAt } : null,
      archived: b.status === 'archived',
      group: windowed ? null : _statKey(b),
      tier: tiers ? tiers.indexOf(b.threshold) + 1 : 0,
      pinned: !!got?.pinned_at,
    });
  }
  // Série en cours : rompue si le dernier jour actif n'est ni aujourd'hui ni hier (heure de Bruxelles)
  const t = conn().prepare('SELECT last_day FROM badge_tracking WHERE user_id = ?').get(userId);
  const today = _dayInTz(nowMs);
  const alive = t?.last_day && (t.last_day === today || t.last_day === _prevDay(today));
  return {
    activatedAt: activatedAt(), earnedCount: owned.size, badges,
    streak: {
      current: alive ? (stats.streak_current ?? 0) : 0, best: stats.streak_best ?? 0,
      // « aujourd'hui compté » seulement pour une journée active comptée dans la série (pas l'ancien jour de minage)
      today: t?.last_day === today && (stats.streak_current ?? 0) > 0, since: streakSince(),
    },
    activeDays: stats.play_days ?? 0, manualBlocks: stats.manual_blocks ?? 0, maxPinned: MAX_PINNED,
  };
}

/** Épingle (favori, 3 au plus) ou désépingle un badge OBTENU. Idempotent. */
function setPinned(userId, badgeId, pinned) {
  const id = typeof badgeId === 'string' ? badgeId.slice(0, 64) : '';
  return db.runTransaction(() => {
    const row = conn().prepare('SELECT pinned_at FROM player_badges WHERE user_id = ? AND badge_id = ?').get(userId, id);
    if (!row) throw new BadgeError(404, 'Badge non obtenu.');
    if (!pinned) {
      conn().prepare('UPDATE player_badges SET pinned_at = NULL WHERE user_id = ? AND badge_id = ?').run(userId, id);
      return { pinned: false };
    }
    if (row.pinned_at) return { pinned: true };
    const n = conn().prepare('SELECT COUNT(*) AS n FROM player_badges WHERE user_id = ? AND pinned_at IS NOT NULL').get(userId).n;
    if (n >= MAX_PINNED) throw new BadgeError(409, `Trois badges épinglés au plus.`, ['pin_limit']);
    conn().prepare('UPDATE player_badges SET pinned_at = ? WHERE user_id = ? AND badge_id = ?').run(new Date().toISOString(), userId, id);
    return { pinned: true };
  });
}

module.exports = {
  init, BadgeError, CONDITIONS, SYSTEM_CONDITIONS, CATEGORIES, STATUSES, VISIBILITY, LANGS, SEED, SEED_V2, V2_ACTIVATE, FAMILIES, MAX_PINNED, setPinned, streakSince,
  normalizeBadge, listBadges, getBadgeRow, createBadge, updateBadge, setStatus, previewBadge, listAudit, adminSummary,
  sanitizeCounts, processSave, pendingNotifications, markNotified, playerView, activatedAt,
  validatedStats: _getStats,   // statistiques fiables (blocs validés par type) : drops des événements mensuels (#56)
};
