'use strict';
/**
 * sealData.js — Catalogue des sceaux de maîtrise (#232). Données seulement, aucune logique.
 *
 * Un sceau = une compétence de combat active. `effect` : effets de wildCaveCombat.js (réglables au panel, figés au départ du combat).
 * `types` : types de Digling compatibles, null = tous. `minLevel` : niveau du Digling. Jamais de lien avec la rareté du Digling.
 * La rareté dit la difficulté à trouver et la finesse d'usage, pas la force (simulation : tools/balance/seals-232-sim.js).
 * Ajouter un sceau : une entrée ici, son image (tools/creatures/generate-seal.js) et, si besoin, son geste dans public/js/combatArena.js.
 */
const N = (fr, en, nl, es) => ({ fr, en, nl, es });
const img = id => `/assets/creatures/seals/v1/${id}.webp`;
const seal = s => ({ ...s, image: img(s.id) });

const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];

const SEALS = [
  seal({ id: 'frappe_fissurante', rarity: 'commun', types: null, minLevel: 1, color: '#e08a3c', effect: { mult: 1.5, pierce: 0.6, first: 2, cooldown: 3 },
    names: N('Frappe fissurante', 'Cracking strike', 'Splijtslag', 'Golpe agrietador'),
    texts: N('Un coup précis qui traverse la carapace et une partie de la défense.', 'A precise blow that goes through shells and part of the defence.',
      'Een precieze klap die dwars door het pantser en een deel van de verdediging gaat.', 'Un golpe preciso que atraviesa el caparazón y parte de la defensa.') }),
  seal({ id: 'voile_mineral', rarity: 'peu-commun', types: ['roche', 'terre', 'cristal', 'glace'], minLevel: 1, color: '#4fae7a', effect: { mult: 1.2, ward: 0.35, wardTurns: 1, first: 1, cooldown: 3 },
    names: N('Voile minéral', 'Mineral veil', 'Mineraalsluier', 'Velo mineral'),
    texts: N('Frappe tout en se couvrant : les dégâts reçus ce tour sont fortement réduits.', 'Strikes while covered: damage taken this turn is greatly reduced.',
      'Slaat toe achter een schild: de schade van deze beurt wordt sterk verminderd.', 'Ataca a cubierto: el daño recibido en este turno se reduce mucho.') }),
  seal({ id: 'ronce_vive', rarity: 'rare', types: ['nature', 'terre', 'eau', 'air'], minLevel: 2, color: '#5aa64a', effect: { mult: 0.8, thorns: 1.2, thornsTurns: 3, first: 1, cooldown: 4 },
    names: N('Ronce vive', 'Living bramble', 'Levende braam', 'Zarza viva'),
    texts: N('Griffe, puis se couvre d\'épines pendant 3 tours : chaque coup reçu blesse l\'adversaire.', 'Scratches, then grows thorns for 3 turns: every hit taken hurts the opponent.',
      'Krabt en krijgt 3 beurten lang doornen: elke klap die hij krijgt, doet de tegenstander pijn.', 'Araña y se cubre de espinas durante 3 turnos: cada golpe recibido hiere al rival.') }),
  seal({ id: 'second_souffle', rarity: 'rare', types: null, minLevel: 3, color: '#e8788a', effect: { heal: 35, first: 2, cooldown: 1, uses: 1 },
    names: N('Second souffle', 'Second wind', 'Tweede adem', 'Segundo aliento'),
    texts: N('Rend une partie des points de vie, une seule fois par combat.', 'Restores part of its health, only once per fight.',
      'Herstelt een deel van zijn levenspunten, één keer per gevecht.', 'Recupera parte de sus puntos de vida, una sola vez por combate.') }),
  seal({ id: 'elan_cristallin', rarity: 'epique', types: ['cristal', 'feu', 'foudre', 'glace', 'air'], minLevel: 3, color: '#b45fd6', effect: { mult: 3, first: 3, cooldown: 5 },
    names: N('Élan cristallin', 'Crystal surge', 'Kristalstoot', 'Ímpetu cristalino'),
    texts: N('Une charge très puissante, mais longue à préparer.', 'A very powerful charge that takes a long time to prepare.',
      'Een heel krachtige stoot, maar het duurt lang om hem voor te bereiden.', 'Una carga muy potente, pero lenta de preparar.') }),
  seal({ id: 'rempart_astral', rarity: 'legendaire', types: null, minLevel: 4, color: '#5b8df0', effect: { mult: 1, ward: 0.25, wardTurns: 3, first: 1, cooldown: 5 },
    names: N('Rempart astral', 'Astral rampart', 'Astrale wal', 'Muralla astral'),
    texts: N('Frappe et dresse un rempart d\'étoiles : dégâts reçus fortement réduits pendant 3 tours.', 'Strikes and raises a rampart of stars: damage taken is greatly reduced for 3 turns.',
      'Slaat en bouwt een wal van sterren: 3 beurten lang veel minder schade.', 'Golpea y alza una muralla de estrellas: mucho menos daño recibido durante 3 turnos.') }),
];

/**
 * Barème de départ, réglable au panel. `chances` : par million de blocs éligibles (naturels, ordinaires, finis à la main), un seul jet par bloc, un sceau au plus.
 * Un joueur actif valide 200 à 400 blocs manuels par semaine : 3 à 9 sceaux, dont un rare ou presque ; un épique demande plusieurs semaines, un légendaire bien plus.
 */
const DEFAULTS = {
  intro: { enabled: true, sealId: 'frappe_fissurante', depth: 40 },
  drop: { enabled: true, dailyMax: 4, chances: { commun: 12_000, 'peu-commun': 7_000, rare: 4_000, epique: 1_200, legendaire: 400 }, minDepth: { commun: 20, 'peu-commun': 60, rare: 150, epique: 300, legendaire: 450 } },
  prices: { commun: 300, 'peu-commun': 800, rare: 2_500, epique: 8_000, legendaire: 25_000 },
};
/** Bornes des effets : aucun réglage ne peut rendre un Digling invulnérable ni donner un soin sans limite. */
const LIMITS = {
  depth: [1, 10_000], dailyMax: [0, 50], chance: [0, 200_000], minDepth: [1, 10_000], price: [0, 1_000_000], minLevel: [1, 50],
  effect: { mult: [0.1, 4], pierce: [0, 1], ward: [0.2, 1], wardTurns: [1, 4], thorns: [0.1, 2], thornsTurns: [1, 5], heal: [1, 50], first: [0, 6], cooldown: [1, 10], uses: [1, 3] },
};

module.exports = { SEALS, RARITIES, DEFAULTS, LIMITS };
