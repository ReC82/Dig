'use strict';
/**
 * sealData.js — Catalogue des sceaux de maîtrise (#232). Données seulement, aucune logique.
 *
 * Un sceau = une compétence de combat active. `kind` : attack | guard | support = son emplacement (#255) ; `legacy` : sceau de #232, aussi accepté comme talent.
 * `element` : affinité (null = universel). `weight` : part du tirage DANS sa rareté, la fréquence totale n'en dépend pas. `effect` : effets de wildCaveCombat.js (réglables au panel, figés au départ du combat).
 * `types` : types de Digling compatibles, null = tous. `minLevel` : niveau du Digling. Jamais de lien avec la rareté du Digling.
 * La rareté dit la difficulté à trouver et la finesse d'usage, pas la force (simulation : tools/balance/seals-232-sim.js).
 * Ajouter un sceau : une entrée ici, son image (tools/creatures/generate-seal.js) et, si besoin, son geste dans public/js/combatArena.js.
 */
const N = (fr, en, nl, es) => ({ fr, en, nl, es });
const img = id => `/assets/creatures/seals/v1/${id}.webp`;
const seal = s => ({ weight: 1, ...s, image: img(s.id) });

const KINDS = ['attack', 'guard', 'support'];
const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];

const SEALS = [
  seal({ id: 'frappe_fissurante', kind: 'attack', legacy: true, element: null, rarity: 'commun', types: null, minLevel: 1, color: '#e08a3c', effect: { mult: 1.5, pierce: 0.6, first: 2, cooldown: 3 },
    names: N('Frappe fissurante', 'Cracking strike', 'Splijtslag', 'Golpe agrietador'),
    texts: N('Un coup précis qui traverse la carapace et une partie de la défense.', 'A precise blow that goes through shells and part of the defence.',
      'Een precieze klap die dwars door het pantser en een deel van de verdediging gaat.', 'Un golpe preciso que atraviesa el caparazón y parte de la defensa.') }),
  seal({ id: 'voile_mineral', kind: 'guard', legacy: true, element: 'roche', rarity: 'peu-commun', types: ['roche', 'terre', 'cristal', 'glace'], minLevel: 1, color: '#4fae7a', effect: { mult: 1.2, ward: 0.35, wardTurns: 1, first: 1, cooldown: 3 },
    names: N('Voile minéral', 'Mineral veil', 'Mineraalsluier', 'Velo mineral'),
    texts: N('Frappe tout en se couvrant : les dégâts reçus ce tour sont fortement réduits.', 'Strikes while covered: damage taken this turn is greatly reduced.',
      'Slaat toe achter een schild: de schade van deze beurt wordt sterk verminderd.', 'Ataca a cubierto: el daño recibido en este turno se reduce mucho.') }),
  seal({ id: 'ronce_vive', kind: 'attack', legacy: true, element: 'nature', rarity: 'rare', types: ['nature', 'terre', 'eau', 'air'], minLevel: 2, color: '#5aa64a', effect: { mult: 0.8, thorns: 1.2, thornsTurns: 3, first: 1, cooldown: 4 },
    names: N('Ronce vive', 'Living bramble', 'Levende braam', 'Zarza viva'),
    texts: N('Griffe, puis se couvre d\'épines pendant 3 tours : chaque coup reçu blesse l\'adversaire.', 'Scratches, then grows thorns for 3 turns: every hit taken hurts the opponent.',
      'Krabt en krijgt 3 beurten lang doornen: elke klap die hij krijgt, doet de tegenstander pijn.', 'Araña y se cubre de espinas durante 3 turnos: cada golpe recibido hiere al rival.') }),
  seal({ id: 'second_souffle', kind: 'support', legacy: true, element: null, rarity: 'rare', types: null, minLevel: 3, color: '#e8788a', effect: { heal: 35, first: 2, cooldown: 1, uses: 1 },
    names: N('Second souffle', 'Second wind', 'Tweede adem', 'Segundo aliento'),
    texts: N('Rend une partie des points de vie, une seule fois par combat.', 'Restores part of its health, only once per fight.',
      'Herstelt een deel van zijn levenspunten, één keer per gevecht.', 'Recupera parte de sus puntos de vida, una sola vez por combate.') }),
  seal({ id: 'elan_cristallin', kind: 'attack', legacy: true, element: 'cristal', rarity: 'epique', types: ['cristal', 'feu', 'foudre', 'glace', 'air'], minLevel: 3, color: '#b45fd6', effect: { mult: 3, first: 3, cooldown: 5 },
    names: N('Élan cristallin', 'Crystal surge', 'Kristalstoot', 'Ímpetu cristalino'),
    texts: N('Une charge très puissante, mais longue à préparer.', 'A very powerful charge that takes a long time to prepare.',
      'Een heel krachtige stoot, maar het duurt lang om hem voor te bereiden.', 'Una carga muy potente, pero lenta de preparar.') }),
  seal({ id: 'rempart_astral', kind: 'guard', legacy: true, element: null, rarity: 'legendaire', types: null, minLevel: 4, color: '#5b8df0', effect: { mult: 1, ward: 0.25, wardTurns: 3, first: 1, cooldown: 5 },
    names: N('Rempart astral', 'Astral rampart', 'Astrale wal', 'Muralla astral'),
    texts: N('Frappe et dresse un rempart d\'étoiles : dégâts reçus fortement réduits pendant 3 tours.', 'Strikes and raises a rampart of stars: damage taken is greatly reduced for 3 turns.',
      'Slaat en bouwt een wal van sterren: 3 beurten lang veel minder schade.', 'Golpea y alza una muralla de estrellas: mucho menos daño recibido durante 3 turnos.') }),
  // ── #255 : catalogue par affinité, chacun dans son emplacement ──
  seal({ id: 'garde_profonde', kind: 'guard', element: null, rarity: 'commun', types: null, minLevel: 1, color: '#8fa3b8', effect: { ward: 0.2, wardTurns: 1, first: 0, cooldown: 2 },
    names: N('Garde profonde', 'Deep guard', 'Diepe dekking', 'Guardia profunda'),
    texts: N('Se cale contre la roche : un coup puissant ne fait presque plus rien.', 'Braces against the rock: even a powerful blow barely hurts.',
      'Zet zich schrap tegen de rots: zelfs een zware klap doet bijna niets.', 'Se afianza contra la roca: ni un golpe potente le hace apenas daño.') }),
  seal({ id: 'eclat_schiste', kind: 'attack', element: 'roche', rarity: 'commun', types: ['roche', 'terre', 'cristal'], minLevel: 1, color: '#a08468', effect: { mult: 1.6, first: 1, cooldown: 3 },
    names: N('Éclat de schiste', 'Shale shard', 'Leisteensplinter', 'Esquirla de esquisto'),
    texts: N('Projette une gerbe d\'éclats de pierre. Simple et solide.', 'Hurls a burst of stone shards. Simple and solid.',
      'Slingert een regen van steensplinters. Eenvoudig en stevig.', 'Lanza una ráfaga de esquirlas de piedra. Simple y sólido.') }),
  seal({ id: 'heurt_argile', kind: 'attack', element: 'terre', rarity: 'commun', types: ['terre', 'roche', 'nature'], minLevel: 1, color: '#c9744a', effect: { mult: 1.2, windup: 2, first: 1, cooldown: 3 },
    names: N('Heurt d\'argile', 'Clay ram', 'Kleistoot', 'Embate de arcilla'),
    texts: N('Une charge lourde, terrible contre un adversaire qui prend son élan.', 'A heavy charge, terrible against an opponent that is winding up.',
      'Een zware stoot, vreselijk voor een tegenstander die een aanloop neemt.', 'Una carga pesada, terrible contra un rival que toma impulso.') }),
  seal({ id: 'manteau_ecorce', kind: 'guard', element: 'nature', rarity: 'commun', types: ['nature', 'terre', 'eau'], minLevel: 1, color: '#7a9a4e', effect: { heal: 10, first: 1, cooldown: 4, uses: 2 },
    names: N('Manteau d\'écorce', 'Bark cloak', 'Schorsmantel', 'Manto de corteza'),
    texts: N('S\'enveloppe d\'écorce et reprend un peu de forces.', 'Wraps itself in bark and recovers a little strength.',
      'Hult zich in schors en komt een beetje op krachten.', 'Se envuelve en corteza y recupera algo de fuerzas.') }),
  seal({ id: 'onde_cavernes', kind: 'attack', element: 'eau', rarity: 'peu-commun', types: ['eau', 'glace', 'nature'], minLevel: 1, color: '#35b6c4', effect: { mult: 1.3, recharge: 1, first: 1, cooldown: 3 },
    names: N('Onde des cavernes', 'Cavern wave', 'Grottengolf', 'Onda de las cavernas'),
    texts: N('Une vague qui frappe et ramène plus vite ses autres compétences.', 'A wave that strikes and brings its other skills back sooner.',
      'Een golf die toeslaat en zijn andere vaardigheden sneller terugbrengt.', 'Una ola que golpea y recupera antes sus otras habilidades.') }),
  seal({ id: 'flamme_forge', kind: 'attack', element: 'feu', rarity: 'peu-commun', types: ['feu', 'roche', 'foudre'], minLevel: 2, color: '#ff8a3c', effect: { mult: 1.4, low: 2.3, first: 1, cooldown: 3 },
    names: N('Flamme de forge', 'Forge flame', 'Smidsvlam', 'Llama de forja'),
    texts: N('Brûle plus fort quand il est en difficulté.', 'Burns hotter when it is in trouble.',
      'Brandt feller als hij het moeilijk heeft.', 'Arde con más fuerza cuando está en apuros.') }),
  seal({ id: 'voute_glaise', kind: 'guard', element: 'terre', rarity: 'peu-commun', types: ['terre', 'roche', 'feu'], minLevel: 2, color: '#b5764c', effect: { ward: 0.65, wardTurns: 3, first: 1, cooldown: 5 },
    names: N('Voûte de glaise', 'Clay vault', 'Kleigewelf', 'Bóveda de barro'),
    texts: N('Se protège, puis reste à l\'abri d\'une voûte encore deux tours.', 'Guards, then stays sheltered under a vault for two more turns.',
      'Beschermt zich en blijft daarna nog twee beurten onder een gewelf schuilen.', 'Se protege y sigue a cubierto bajo una bóveda dos turnos más.') }),
  seal({ id: 'remous_protecteur', kind: 'guard', element: 'eau', rarity: 'peu-commun', types: ['eau', 'air', 'glace'], minLevel: 1, color: '#4aa3e0', effect: { recharge: 2, first: 1, cooldown: 4 },
    names: N('Remous protecteur', 'Shielding eddy', 'Beschermende kolk', 'Remolino protector'),
    texts: N('Détourne le coup et fait revenir bien plus vite ses autres compétences.', 'Turns the blow aside and brings its other skills back much sooner.',
      'Leidt de klap af en brengt zijn andere vaardigheden veel sneller terug.', 'Desvía el golpe y recupera mucho antes sus otras habilidades.') }),
  seal({ id: 'tourbillon_garde', kind: 'guard', element: 'air', rarity: 'peu-commun', types: ['air', 'foudre', 'nature'], minLevel: 1, color: '#b9d9ea', effect: { swift: 3, first: 1, cooldown: 4 },
    names: N('Tourbillon de garde', 'Guarding whirl', 'Wervelende dekking', 'Torbellino de guardia'),
    texts: N('Se protège, puis agit en premier pendant les deux tours suivants.', 'Guards, then acts first for the next two turns.',
      'Beschermt zich en handelt daarna twee beurten lang als eerste.', 'Se protege y luego actúa primero durante los dos turnos siguientes.') }),
  seal({ id: 'concentration', kind: 'support', element: null, rarity: 'peu-commun', types: null, minLevel: 2, color: '#e8b03c', effect: { focus: 2.6, first: 0, cooldown: 2 },
    names: N('Concentration', 'Focus', 'Concentratie', 'Concentración'),
    texts: N('Ne frappe pas ce tour, mais rend son prochain coup bien plus fort.', 'Does not strike this turn, but makes its next blow much stronger.',
      'Slaat deze beurt niet, maar maakt zijn volgende klap veel sterker.', 'No golpea este turno, pero hace mucho más fuerte su próximo golpe.') }),
  seal({ id: 'aiguille_polaire', kind: 'attack', element: 'glace', rarity: 'rare', types: ['glace', 'eau', 'cristal'], minLevel: 2, color: '#a9e4f5', effect: { mult: 1.4, ward: 0.7, wardTurns: 2, first: 2, cooldown: 4 },
    names: N('Aiguille polaire', 'Polar needle', 'Poolnaald', 'Aguja polar'),
    texts: N('Pique et engourdit : l\'adversaire frappe moins fort pendant 2 tours.', 'Stings and numbs: the opponent hits less hard for 2 turns.',
      'Prikt en verdooft: de tegenstander slaat 2 beurten minder hard.', 'Pincha y entumece: el rival golpea con menos fuerza durante 2 turnos.') }),
  seal({ id: 'rafale_cisaillante', kind: 'attack', element: 'air', rarity: 'rare', types: ['air', 'foudre', 'glace'], minLevel: 2, color: '#d5eef5', effect: { mult: 1.8, swift: 1, first: 1, cooldown: 3 },
    names: N('Rafale cisaillante', 'Shearing gust', 'Snijdende windvlaag', 'Ráfaga cortante'),
    texts: N('Frappe avant tout le monde, même contre un adversaire plus rapide.', 'Strikes before anyone else, even against a faster opponent.',
      'Slaat als eerste toe, zelfs tegen een snellere tegenstander.', 'Golpea antes que nadie, incluso contra un rival más rápido.') }),
  seal({ id: 'couronne_braises', kind: 'guard', element: 'feu', rarity: 'rare', types: ['feu', 'terre', 'foudre'], minLevel: 3, color: '#ff6a3a', effect: { thorns: 1.1, thornsTurns: 2, first: 1, cooldown: 4 },
    names: N('Couronne de braises', 'Crown of embers', 'Gloeiende kroon', 'Corona de brasas'),
    texts: N('Se protège derrière des braises : qui le touche se brûle, pendant 2 tours.', 'Guards behind embers: whoever hits it gets burned, for 2 turns.',
      'Schuilt achter gloeiende kolen: wie hem raakt, verbrandt zich, 2 beurten lang.', 'Se protege tras las brasas: quien lo toque se quema, durante 2 turnos.') }),
  seal({ id: 'carapace_givre', kind: 'guard', element: 'glace', rarity: 'rare', types: ['glace', 'eau', 'air'], minLevel: 3, color: '#8fd0f2', effect: { shield: 14, first: 1, cooldown: 5 },
    names: N('Carapace de givre', 'Frost shell', 'Rijppantser', 'Caparazón de escarcha'),
    texts: N('Se protège et se couvre de glace : un bouclier qui reste après le tour.', 'Guards and covers itself in ice: a shield that stays after the turn.',
      'Beschermt zich met een laag ijs: een schild dat na de beurt blijft.', 'Se protege y se cubre de hielo: un escudo que dura más allá del turno.') }),
  seal({ id: 'arc_profondeurs', kind: 'attack', element: 'foudre', rarity: 'epique', types: ['foudre', 'feu', 'air'], minLevel: 3, color: '#ffd84a', effect: { mult: 2.3, breach: 1, first: 2, cooldown: 4 },
    names: N('Arc des profondeurs', 'Arc of the depths', 'Diepteboog', 'Arco de las profundidades'),
    texts: N('Un éclair souterrain qui passe à travers tous les boucliers.', 'Underground lightning that passes through every shield.',
      'Een ondergrondse bliksem die door elk schild gaat.', 'Un rayo subterráneo que atraviesa todos los escudos.') }),
  seal({ id: 'ecran_conducteur', kind: 'guard', element: 'foudre', rarity: 'epique', types: ['foudre', 'cristal', 'air'], minLevel: 3, color: '#f0c02e', effect: { focus: 1.8, recharge: 1, first: 1, cooldown: 4 },
    names: N('Écran conducteur', 'Conducting screen', 'Geleidend scherm', 'Pantalla conductora'),
    texts: N('Se protège et garde l\'énergie : son prochain coup est renforcé.', 'Guards and stores the energy: its next blow is stronger.',
      'Beschermt zich en slaat de energie op: zijn volgende klap is sterker.', 'Se protege y guarda la energía: su próximo golpe es más fuerte.') }),
  seal({ id: 'elan_echo', kind: 'support', element: null, rarity: 'epique', types: null, minLevel: 3, color: '#6fe0b0', effect: { mult: 1.9, swift: 1, recharge: 2, first: 2, cooldown: 4 },
    names: N('Élan d\'écho', 'Echo dash', 'Echosprong', 'Ímpetu de eco'),
    texts: N('Bondit en premier et fait revenir plus vite son attaque et sa protection.', 'Leaps first and brings its attack and guard back sooner.',
      'Springt als eerste en brengt zijn aanval en dekking sneller terug.', 'Salta primero y recupera antes su ataque y su protección.') }),
  seal({ id: 'rayon_prismatique', kind: 'attack', element: 'cristal', rarity: 'legendaire', types: ['cristal', 'feu', 'foudre', 'glace'], minLevel: 4, color: '#ff9be0', effect: { mult: 1.7, finish: 3.2, first: 1, cooldown: 4 },
    names: N('Rayon prismatique', 'Prismatic ray', 'Prismastraal', 'Rayo prismático'),
    texts: N('Une lumière décisive contre un adversaire presque à terre.', 'A decisive light against an opponent that is almost down.',
      'Een beslissende straal tegen een tegenstander die bijna verslagen is.', 'Una luz decisiva contra un rival casi vencido.') }),
];

/**
 * Barème de départ, réglable au panel. `chances` : par million de blocs éligibles (naturels, ordinaires, finis à la main), un seul jet par bloc, un sceau au plus.
 * `fitBoost` : dans la rareté tirée, poids multiplié pour un sceau qu'un Digling du joueur peut encore apprendre (évite les séries inutilisables).
 * Un joueur actif valide 200 à 400 blocs manuels par semaine : 3 à 9 sceaux, dont un rare ou presque ; un épique demande plusieurs semaines, un légendaire bien plus.
 */
const DEFAULTS = {
  intro: { enabled: true, sealId: 'frappe_fissurante', depth: 40 },
  drop: { enabled: true, dailyMax: 4, fitBoost: 3, chances: { commun: 12_000, 'peu-commun': 7_000, rare: 4_000, epique: 1_200, legendaire: 400 }, minDepth: { commun: 20, 'peu-commun': 60, rare: 150, epique: 300, legendaire: 450 } },
  prices: { commun: 300, 'peu-commun': 800, rare: 2_500, epique: 8_000, legendaire: 25_000 },
};
/** Bornes des effets : aucun réglage ne peut rendre un Digling invulnérable ni donner un soin sans limite. */
const LIMITS = {
  depth: [1, 10_000], dailyMax: [0, 50], chance: [0, 200_000], minDepth: [1, 10_000], price: [0, 1_000_000], minLevel: [1, 50], weight: [0, 100], fitBoost: [1, 10],
  effect: { mult: [0.1, 4], pierce: [0, 1], ward: [0.2, 1], wardTurns: [1, 4], thorns: [0.1, 2], thornsTurns: [1, 5], heal: [1, 50], first: [0, 6], cooldown: [1, 10], uses: [1, 3],
    windup: [1, 4], low: [1, 4], finish: [1, 4], breach: [0, 1], shield: [1, 30], focus: [1, 3], swift: [1, 3], recharge: [1, 3] },
};

/** Effets réglables en décimales ; les autres sont des entiers. */
const DECIMALS = ['mult', 'pierce', 'ward', 'thorns', 'windup', 'low', 'finish', 'focus'];

module.exports = { SEALS, KINDS, DECIMALS, RARITIES, DEFAULTS, LIMITS };
