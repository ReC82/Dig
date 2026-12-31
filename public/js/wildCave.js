/**
 * wildCave.js — Grottes sauvages PvE des Diglings (#184). Fenêtre plein écran ouverte depuis la page des Diglings (inventaire) ou la
 * maison du village : carte de la grotte, combat au tour par tour, nid. Tout vient du serveur (GET /api/caves) : étapes, attentes, dégâts.
 * L'animation rejoue les événements renvoyés ; elle ne décide de rien. Fermer pendant un combat le suspend.
 */
const DigWildCave = (() => {
  'use strict';
  const TXT = {
    fr: { a_first: 'agit en premier', special: 'Spéciale : {t}', sh_up: 'bouclier +{n}', a_focus: 'prochain coup ×{n}', st_swift: 'En premier, encore {n} tour(s)', st_focus: 'Prochain coup ×{n}', first: '{n} agit en premier', first_a: 'Initiative : {a} contre {b}. {n} agit en premier.', h6: 'Initiative (💨) : le plus rapide agit en premier, à égalité chacun son tour. Se protéger marche toujours, même si tu es plus lent.', fighting: 'Déjà au combat', e_in_cave: 'Ton {DIGLING} est déjà au combat.', yes_r: 'Cette étape sera à refaire. L\'énergie dépensée n\'est pas rendue.', spend: 'Énergie de {n} : {a} → {b}', camp: 'Au camp : {t}', e_in_training: 'Ton {DIGLING} s\'entraîne au camp.', xp: '+{n} XP', xp_lvl: '+{n} XP · niveau {l}\u00a0!', go_next: 'Entrer dans la grotte niveau {n}', h5: 'L\'œuf est exclusif à cette grotte : un seul par compte. Le recueillir ouvre la grotte suivante. Tant qu\'un combat n\'est pas fini, ton {DIGLING} ne part pas en exploration.', swap: 'Changer', spent: 'Déjà utilisé', hp_up: '+{n} PV', thorn: 'épines {n}', st_ward: 'Protégé, encore {n} tour(s)', st_thorns: 'Épines, encore {n} tour(s)', close: 'Fermer', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', cave_level: 'Grotte niveau {n}', step: 'Étape {n}', level: 'Niveau {n}', guardian: 'Gardienne', pct: 'Conquête : {p} %', won: 'Gagnée', locked: 'Verrouillée', open: 'À conquérir',
      fight: 'Combattre', resume: 'Reprendre le combat', tired: 'Repos : {t}', sick: 'Malade : {t}', away: 'En exploration : {t}', none: 'Il te faut un {DIGLING} pour entrer. Casse des blocs à la main jusqu\'à ton premier œuf, puis fais-le éclore dans un incubateur du village.', who: 'Qui entre ?',
      attack: 'Attaquer', guard: 'Se protéger', skill: 'Compétence', wait: 'Dans {n} tours', wait1: 'Dans 1 tour', turn: 'Tour {n}', dmg: '{n} dégâts', dmg1: '1 dégât', parry: '{a} → {b} dégâts', parry0: 'Rien à parer', parry_aria: '{b} dégâts reçus au lieu de {a}', leave: 'Quitter', leave_q: 'Quitter le combat\u00a0?', pause: 'Faire une pause', pause_t: 'Tu reprendras à ce tour.', yes: 'Abandonner', yes_t: 'Cette étape sera à refaire.', no: 'Rester',
      i_strike: '{n} va attaquer', i_gather: '{n} prend son élan', i_smash: '{n} prépare un coup puissant', i_shell: '{n} se met en boule', shield: 'bouclier {n}',
      r_won: 'Étape gagnée\u00a0!', r_won_t: '«\u00a0{s}\u00a0» est à toi pour de bon.', r_lost: 'Repoussé…', r_lost_t: 'Tes étapes gagnées restent acquises. Lis ses gestes et retente.', map: 'Voir la grotte', retry: 'Retenter',
      nest_open: 'Le nid est à toi', claim: 'Recueillir l\'œuf', claimed: 'Œuf recueilli. Place-le dans un incubateur.', nest: 'Nid',
      help: 'Règles', h2: 'L\'adversaire annonce son geste. Protège-toi du coup puissant, frappe quand il prend son élan. Aucun hasard.',
      tile: 'Grottes sauvages', t_battle: 'Combat en cours', t_ready: 'Une étape t\'attend', t_egg: 'Un œuf t\'attend', t_done: 'Conquise',
      e_tired: 'Ton {DIGLING} doit se reposer.', e_already_away: 'Ton {DIGLING} est en exploration.', e_stale_turn: 'Tour déjà joué.', e_rate: 'Doucement : réessaie dans un instant.', err: 'Action impossible pour le moment.',
      resting: 'La colonie se repose. Prochaine étape dans', h1: 'Gagne chaque étape pour atteindre le nid et son œuf. Entre deux étapes gagnées, la colonie se repose : {w} dans cette grotte.', h3: 'Un combat coûte {c} d\'énergie. Une défaite ne retire rien, tu peux retenter aussitôt et ton {DIGLING} ne risque rien.', h4: 'Tu joues avec une copie de tes {DIGLINGS} : leur énergie, leurs sorties et ton inventaire ne changent pas. L\'œuf et la créature d\'essai restent ici.', t_wait: 'Prochaine étape dans {t}', free: 'Essai gratuit, aucun gain réel', loan: 'Prêté pour l\'essai', loan_t: 'Tu n\'as pas encore de {DIGLING} : en voici un pour l\'essai. Pour avoir le tien, casse des blocs à la main jusqu\'à ton premier œuf, puis fais-le éclore.', e_resting: 'La colonie se repose encore un peu.', e_level_locked: 'Termine d\'abord le niveau précédent.', egg_t: 'Œuf d\'essai recueilli', hatch: 'Faire éclore l\'œuf d\'essai', born: 'Un {n} est né\u00a0!', born_t: 'C\'était un essai : il reste dans la grotte et ne rejoint pas ta collection.', lvl_done: 'Terminée', lvl_open: 'En cours', lvl_locked: 'Verrouillée', lvl_coming: 'À venir', next_t: 'Grotte niveau {n} débloquée', next_b: 'Elle arrivera plus tard. Attente prévue entre deux étapes : {w}.' },
    en: { a_first: 'acts first', special: 'Special: {t}', sh_up: 'shield +{n}', a_focus: 'next blow ×{n}', st_swift: 'Acts first, {n} turn(s) left', st_focus: 'Next blow ×{n}', first: '{n} acts first', first_a: 'Initiative: {a} against {b}. {n} acts first.', h6: 'Initiative (💨): the fastest acts first; on a tie, they take turns. Guarding always works, even if you are slower.', fighting: 'Already fighting', e_in_cave: 'Your {DIGLING} is already fighting.', yes_r: 'You\'ll have to redo this stage. Energy already spent isn\'t returned.', spend: '{n}\'s energy: {a} → {b}', camp: 'At the camp: {t}', e_in_training: 'Your {DIGLING} is training at the camp.', xp: '+{n} XP', xp_lvl: '+{n} XP · level {l}!', go_next: 'Enter cave level {n}', h5: 'The egg is exclusive to this cave: only one per account. Collecting it opens the next cave. Until a fight is over, your {DIGLING} can\'t go exploring.', swap: 'Change', spent: 'Already used', hp_up: '+{n} HP', thorn: 'thorns {n}', st_ward: 'Protected, {n} turn(s) left', st_thorns: 'Thorns, {n} turn(s) left', close: 'Close', loading: 'Loading…', net: 'No network: try again.', cave_level: 'Cave level {n}', step: 'Stage {n}', level: 'Level {n}', guardian: 'Guardian', pct: 'Conquest: {p}%', won: 'Won', locked: 'Locked', open: 'To conquer',
      fight: 'Fight', resume: 'Resume the fight', tired: 'Resting: {t}', sick: 'Sick: {t}', away: 'Out exploring: {t}', none: 'You need a {DIGLING} to enter. Break blocks by hand until you find your first egg, then hatch it in a village incubator.', who: 'Who goes in?',
      attack: 'Attack', guard: 'Guard', skill: 'Skill', wait: 'In {n} turns', wait1: 'In 1 turn', turn: 'Turn {n}', dmg: '{n} damage', dmg1: '1 damage', parry: '{a} → {b} damage', parry0: 'Nothing to block', parry_aria: '{b} damage taken instead of {a}', leave: 'Leave', leave_q: 'Leave the fight?', pause: 'Take a break', pause_t: 'You\'ll resume at this turn.', yes: 'Give up', yes_t: 'You\'ll have to redo this stage.', no: 'Stay',
      i_strike: '{n} is about to attack', i_gather: '{n} is winding up', i_smash: '{n} readies a powerful blow', i_shell: '{n} curls up', shield: 'shield {n}',
      r_won: 'Stage won!', r_won_t: '“{s}” is yours for good.', r_lost: 'Driven back…', r_lost_t: 'The stages you won stay yours. Read its moves and try again.', map: 'See the cave', retry: 'Try again',
      nest_open: 'The nest is yours', claim: 'Collect the egg', claimed: 'Egg collected. Place it in an incubator.', nest: 'Nest',
      help: 'Rules', h2: 'Your opponent shows its next move. Guard against the powerful blow, strike while it winds up. No luck involved.',
      tile: 'Wild caves', t_battle: 'Fight in progress', t_ready: 'A stage awaits', t_egg: 'An egg awaits', t_done: 'Conquered',
      e_tired: 'Your {DIGLING} needs rest.', e_already_away: 'Your {DIGLING} is out exploring.', e_stale_turn: 'Turn already played.', e_rate: 'Easy: try again in a moment.', err: 'Not possible right now.',
      resting: 'The colony is resting. Next stage in', h1: 'Win every stage to reach the nest and its egg. Between two won stages the colony rests: {w} in this cave.', h3: 'A fight costs {c} energy. Losing takes nothing away, you can retry at once and your {DIGLING} is never at risk.', h4: 'You play with a copy of your {DIGLINGS}: their energy, their outings and your inventory don\'t change. The trial egg and creature stay here.', t_wait: 'Next stage in {t}', free: 'Free trial, no real rewards', loan: 'On loan for the trial', loan_t: 'You don\'t have a {DIGLING} yet: here is one for the trial. To get your own, break blocks by hand until you find your first egg, then hatch it.', e_resting: 'The colony needs a little more rest.', e_level_locked: 'Finish the previous level first.', egg_t: 'Trial egg collected', hatch: 'Hatch the trial egg', born: 'A {n} is born!', born_t: 'This was a trial: it stays in the cave and doesn\'t join your collection.', lvl_done: 'Completed', lvl_open: 'In progress', lvl_locked: 'Locked', lvl_coming: 'Coming', next_t: 'Cave level {n} unlocked', next_b: 'It will come later. Planned wait between two stages: {w}.' },
    nl: { a_first: 'handelt eerst', special: 'Speciaal: {t}', sh_up: 'schild +{n}', a_focus: 'volgende klap ×{n}', st_swift: 'Eerst aan zet, nog {n} beurt(en)', st_focus: 'Volgende klap ×{n}', first: '{n} handelt eerst', first_a: 'Initiatief: {a} tegen {b}. {n} handelt eerst.', h6: 'Initiatief (💨): de snelste handelt eerst, bij gelijke stand om de beurt. Afweren werkt altijd, ook als je trager bent.', fighting: 'Al in gevecht', e_in_cave: 'Je {DIGLING} is al in gevecht.', yes_r: 'Je moet deze etappe opnieuw doen. Verbruikte energie krijg je niet terug.', spend: 'Energie van {n}: {a} → {b}', camp: 'In het kamp: {t}', e_in_training: 'Je {DIGLING} traint in het kamp.', xp: '+{n} XP', xp_lvl: '+{n} XP · niveau {l}!', go_next: 'Naar grot niveau {n}', h5: 'Het ei vind je alleen in deze grot: één per account. Als je het meeneemt, gaat de volgende grot open. Zolang een gevecht bezig is, kan je {DIGLING} niet op verkenning.', swap: 'Wijzigen', spent: 'Al gebruikt', hp_up: '+{n} LP', thorn: 'doornen {n}', st_ward: 'Beschermd, nog {n} beurt(en)', st_thorns: 'Doornen, nog {n} beurt(en)', close: 'Sluiten', loading: 'Laden…', net: 'Geen netwerk: probeer opnieuw.', cave_level: 'Grot niveau {n}', step: 'Etappe {n}', level: 'Niveau {n}', guardian: 'Wachter', pct: 'Verovering: {p} %', won: 'Gewonnen', locked: 'Vergrendeld', open: 'Te veroveren',
      fight: 'Vechten', resume: 'Gevecht hervatten', tired: 'Rust: {t}', sick: 'Ziek: {t}', away: 'Op verkenning: {t}', none: 'Je hebt een {DIGLING} nodig. Breek blokken met de hand tot je je eerste ei vindt en broed het uit in een broedmachine in het dorp.', who: 'Wie gaat naar binnen?',
      attack: 'Aanvallen', guard: 'Afweren', skill: 'Vaardigheid', wait: 'Over {n} beurten', wait1: 'Over 1 beurt', turn: 'Beurt {n}', dmg: '{n} schade', dmg1: '1 schade', parry: '{a} → {b} schade', parry0: 'Geen klap', parry_aria: '{b} schade in plaats van {a}', leave: 'Verlaten', leave_q: 'Gevecht verlaten?', pause: 'Even pauzeren', pause_t: 'Je gaat verder bij deze beurt.', yes: 'Opgeven', yes_t: 'Je moet deze etappe opnieuw doen.', no: 'Blijven',
      i_strike: '{n} gaat aanvallen', i_gather: '{n} neemt een aanloop', i_smash: '{n} haalt zwaar uit', i_shell: '{n} rolt zich op', shield: 'schild {n}',
      r_won: 'Etappe gewonnen!', r_won_t: '“{s}” is voorgoed van jou.', r_lost: 'Teruggedreven…', r_lost_t: 'Je gewonnen etappes blijven van jou. Lees zijn bewegingen en probeer opnieuw.', map: 'Grot bekijken', retry: 'Opnieuw',
      nest_open: 'Het nest is van jou', claim: 'Ei meenemen', claimed: 'Ei meegenomen. Leg het in een broedmachine.', nest: 'Nest',
      help: 'Regels', h2: 'Je tegenstander toont zijn volgende zet. Bescherm je tegen de zware klap, sla toe tijdens zijn aanloop. Geen geluk.',
      tile: 'Wilde grotten', t_battle: 'Gevecht bezig', t_ready: 'Een etappe wacht', t_egg: 'Een ei wacht', t_done: 'Veroverd',
      e_tired: 'Je {DIGLING} moet rusten.', e_already_away: 'Je {DIGLING} is op verkenning.', e_stale_turn: 'Beurt al gespeeld.', e_rate: 'Rustig: probeer zo opnieuw.', err: 'Nu niet mogelijk.',
      resting: 'De kolonie rust. Volgende etappe over', h1: 'Win elke etappe om het nest en zijn ei te bereiken. Tussen twee gewonnen etappes rust de kolonie: {w} in deze grot.', h3: 'Een gevecht kost {c} energie. Verliezen kost niets, je mag meteen opnieuw proberen en je {DIGLING} loopt geen gevaar.', h4: 'Je speelt met een kopie van je {DIGLINGS}: hun energie, hun uitstappen en je inventaris veranderen niet. Het proefei en het proefwezen blijven hier.', t_wait: 'Volgende etappe over {t}', free: 'Gratis proef, geen echte beloningen', loan: 'Geleend voor de proef', loan_t: 'Je hebt nog geen {DIGLING}: hier is er een voor de proef. Breek blokken met de hand tot je je eerste ei vindt en broed het uit om er zelf een te krijgen.', e_resting: 'De kolonie moet nog even rusten.', e_level_locked: 'Voltooi eerst het vorige niveau.', egg_t: 'Proefei meegenomen', hatch: 'Proefei uitbroeden', born: 'Er is een {n} geboren!', born_t: 'Dit was een proef: hij blijft in de grot en komt niet in je verzameling.', lvl_done: 'Voltooid', lvl_open: 'Bezig', lvl_locked: 'Vergrendeld', lvl_coming: 'Binnenkort', next_t: 'Grot niveau {n} ontgrendeld', next_b: 'Ze komt later. Voorziene wachttijd tussen twee etappes: {w}.' },
    es: { a_first: 'actúa primero', special: 'Especial: {t}', sh_up: 'escudo +{n}', a_focus: 'próximo golpe ×{n}', st_swift: 'Actúa primero, {n} turno(s) más', st_focus: 'Próximo golpe ×{n}', first: '{n} actúa primero', first_a: 'Iniciativa: {a} contra {b}. {n} actúa primero.', h6: 'Iniciativa (💨): el más rápido actúa primero; si empatan, se alternan. Protegerse funciona siempre, aunque seas más lento.', fighting: 'Ya en combate', e_in_cave: 'Tu {DIGLING} ya está en combate.', yes_r: 'Tendrás que repetir esta etapa. La energía gastada no se devuelve.', spend: 'Energía de {n}: {a} → {b}', camp: 'En el campamento: {t}', e_in_training: 'Tu {DIGLING} está entrenando en el campamento.', xp: '+{n} XP', xp_lvl: '+{n} XP · ¡nivel {l}!', go_next: 'Entrar en la cueva nivel {n}', h5: 'El huevo es exclusivo de esta cueva: solo uno por cuenta. Al recogerlo se abre la cueva siguiente. Mientras un combate no termine, tu {DIGLING} no puede salir a explorar.', swap: 'Cambiar', spent: 'Ya usado', hp_up: '+{n} PV', thorn: 'espinas {n}', st_ward: 'Protegido, {n} turno(s) más', st_thorns: 'Espinas, {n} turno(s) más', close: 'Cerrar', loading: 'Cargando…', net: 'Sin red: inténtalo de nuevo.', cave_level: 'Cueva nivel {n}', step: 'Etapa {n}', level: 'Nivel {n}', guardian: 'Guardiana', pct: 'Conquista: {p} %', won: 'Ganada', locked: 'Bloqueada', open: 'Por conquistar',
      fight: 'Combatir', resume: 'Seguir el combate', tired: 'Descanso: {t}', sick: 'Enfermo: {t}', away: 'Explorando: {t}', none: 'Necesitas un {DIGLING} para entrar. Rompe bloques a mano hasta encontrar tu primer huevo y haz que nazca en una incubadora de la aldea.', who: '¿Quién entra?',
      attack: 'Atacar', guard: 'Protegerse', skill: 'Habilidad', wait: 'En {n} turnos', wait1: 'En 1 turno', turn: 'Turno {n}', dmg: '{n} de daño', dmg1: '1 de daño', parry: '{a} → {b} de daño', parry0: 'Nada que parar', parry_aria: '{b} de daño en vez de {a}', leave: 'Salir', leave_q: '¿Salir del combate?', pause: 'Hacer una pausa', pause_t: 'Seguirás en este turno.', yes: 'Abandonar', yes_t: 'Tendrás que repetir esta etapa.', no: 'Quedarme',
      i_strike: '{n} va a atacar', i_gather: '{n} toma impulso', i_smash: '{n} prepara un golpe potente', i_shell: '{n} se hace una bola', shield: 'escudo {n}',
      r_won: '¡Etapa ganada!', r_won_t: '«{s}» es tuya para siempre.', r_lost: 'Rechazado…', r_lost_t: 'Conservas las etapas ganadas. Lee sus gestos e inténtalo de nuevo.', map: 'Ver la cueva', retry: 'Reintentar',
      nest_open: 'El nido es tuyo', claim: 'Recoger el huevo', claimed: 'Huevo recogido. Ponlo en una incubadora.', nest: 'Nido',
      help: 'Reglas', h2: 'El rival anuncia su gesto. Protégete del golpe potente y ataca cuando toma impulso. Sin azar.',
      tile: 'Cuevas salvajes', t_battle: 'Combate en curso', t_ready: 'Te espera una etapa', t_egg: 'Te espera un huevo', t_done: 'Conquistada',
      e_tired: 'Tu {DIGLING} necesita descansar.', e_already_away: 'Tu {DIGLING} está explorando.', e_stale_turn: 'Turno ya jugado.', e_rate: 'Con calma: inténtalo en un momento.', err: 'No es posible ahora.',
      resting: 'La colonia descansa. Próxima etapa en', h1: 'Gana cada etapa para llegar al nido y a su huevo. Entre dos etapas ganadas la colonia descansa: {w} en esta cueva.', h3: 'Un combate cuesta {c} de energía. Perder no quita nada, puedes reintentar enseguida y tu {DIGLING} no corre peligro.', h4: 'Juegas con una copia de tus {DIGLINGS}: su energía, sus salidas y tu inventario no cambian. El huevo y la criatura de prueba se quedan aquí.', t_wait: 'Próxima etapa en {t}', free: 'Prueba gratuita, sin recompensas reales', loan: 'Prestado para la prueba', loan_t: 'Aún no tienes un {DIGLING}: aquí tienes uno para la prueba. Para tener el tuyo, rompe bloques a mano hasta tu primer huevo y haz que nazca.', e_resting: 'La colonia necesita descansar un poco más.', e_level_locked: 'Termina antes el nivel anterior.', egg_t: 'Huevo de prueba recogido', hatch: 'Hacer nacer el huevo de prueba', born: '¡Ha nacido un {n}!', born_t: 'Era una prueba: se queda en la cueva y no se une a tu colección.', lvl_done: 'Terminada', lvl_open: 'En curso', lvl_locked: 'Bloqueada', lvl_coming: 'Próximamente', next_t: 'Cueva nivel {n} desbloqueada', next_b: 'Llegará más adelante. Espera prevista entre dos etapas: {w}.' },
  };
  /** Place des étapes sur l'illustration (en %), dans l'ordre ; le nid ferme la marche. */
  const SPOTS = { calcaire: { stages: [[9, 84], [30, 67], [47, 79], [63, 60], [79, 67]], nest: [90, 32] },
    basalte: { stages: [[10, 30.8], [27, 52.5], [45, 40.5], [61, 62.5], [77, 50.6]], nest: [90, 76] } };
  /** Points de sol du décor de combat (en % de l'image 3:2) : centre des deux dalles claires, où se posent les pattes (#198). */
  const GROUND = { calcaire: { me: [26, 69.5], foe: [74.5, 62.3] }, basalte: { me: [24.5, 69.2], foe: [75, 59.5] }, profondeurs: { me: [26, 69.3], foe: [74.6, 62.3] } };   // #245 : décor de l'Épreuve des profondeurs
  const ICON = {
    attack: 'M14.5 3h6.500v6.500l-9.300 9.300-2-2L17 9.500 14.500 7 7.200 14.300l-2-2zM4 14l6 6-2 1.500-1.800-1.800L3.500 22 2 20.500l2.300-2.700L2.500 16z',
    guard: 'M12 2l8.500 3v6.500c0 5-3.500 8.700-8.500 10.500-5-1.800-8.500-5.500-8.500-10.500V5z',
    skill: 'M12 1.500l2.600 7.200 7.400 2.800-7.400 2.800L12 22l-2.600-7.700L2 11.500l7.400-2.800z',
    gather: 'M12 3a9 9 0 1 1-8.500 6h3.200A6 6 0 1 0 12 6v3.500L6.500 5 12 .5z',
    smash: 'M12 1l2.400 5.300L20 4l-1.800 5.700L23 12l-4.800 2.300L20 20l-5.600-2.300L12 23l-2.400-5.300L4 20l1.800-5.700L1 12l4.800-2.300L4 4l5.600 2.300z',
    shell: 'M12 4c6 0 10 4.500 10 10v3H2v-3C2 8.500 6 4 12 4zM6 14h3l1-5zm5 0h3l-1.500-6zm5 0h3l-3.500-4z',
    lock: 'M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm2.500 0h5V7a2.500 2.500 0 0 0-5 0z',
    check: 'M9.500 18.500L3 12l2.200-2.200 4.300 4.300L18.800 5 21 7.200z',
  };
  ICON.strike = ICON.attack;
  ICON.exit = 'M4 3h9v4h-2.500V5.500h-4v13h4V17H13v4H4zM15.500 7l5.500 5-5.500 5v-3.500H9v-3h6.500z';
  /** Illustrations des trois actions (#198), communes à toutes les espèces. */
  const ACT_IMG = k => `/assets/creatures/combat/v1/${k}.webp`;

  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(k, v = {}) {
    let s = (TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k;
    s = typeof DigNaming !== 'undefined' ? DigNaming.apply(s, lang()) : s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling');
    return s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  }
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const num = n => { try { return Number(n).toLocaleString(lang()); } catch (_) { return String(n); } };
  /** Coupures permises dans les mots plus larges qu'une carte à 320 px. */
  const LONG = /(Concentra|Leisteen|Bescher|Profundi|Mineraal|Schors|Prisma)(?=tion|ción|tie|splinter|mende|dades|sluier|mantel|straal)/gi, soft = s => s.replace(LONG, '$1\u00AD');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const dur = ms => (typeof DigCreatures !== 'undefined' ? DigCreatures.dur(ms) : `${Math.ceil(ms / 60000)} min`);
  function icon(k) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'wc-ico'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[k]); p.setAttribute('fill', 'currentColor'); p.setAttribute('fill-rule', 'evenodd'); s.appendChild(p); return s;
  }
  const portrait = (x, cls) => { const s = el('span', cls); if (x.image) { const i = el('img'); i.src = x.image; i.alt = ''; s.appendChild(i); } else s.textContent = x.icon || ''; return s; };
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };

  let root = null, body = null, opener = null, data = null, busy = false, msg = null, result = null, asking = false, pick = null, startKey = null, touched = false, onClose = null, caveId = null, arena = null, clock = null, seenAt = 0;
  const api = (m, p, b) => _apiFetch(m, p, b);
  /** Grotte affichée : celle du combat, sinon celle choisie, sinon le niveau ouvert en cours, sinon le dernier terminé. */
  function cave() {
    const open = data.caves.filter(c => c.unlocked), id = data.battle ? data.battle.caveId : caveId;
    return open.find(c => c.id === id) || open.find(c => !c.nest.claimed) || open[open.length - 1];
  }
  const every = ms => { const m = Math.round(ms / 60000); return m && m % 60 === 0 ? `${m / 60} h` : `${m} min`; };
  const hms = ms => { const t = Math.max(0, Math.ceil(ms / 1000)), p = n => String(n).padStart(2, '0'), h = Math.floor(t / 3600); return `${h ? `${h}:` : ''}${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`; };
  /** Vue du serveur reçue : les attentes sont décomptées depuis cet instant, sans lire l'heure du téléphone. */
  function take(d) { data = d; seenAt = performance.now(); }
  const waitLeft = c => Math.max(0, c.wait.leftMs - (performance.now() - seenAt));

  async function open(done) {
    if (root) return;
    opener = document.activeElement; onClose = done || null;
    data = null; msg = null; result = null; asking = false; touched = false; caveId = null;
    arena = null;
    root = el('div', 'wc-modal'); root.id = 'wild-cave-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'wc-title');
    root.addEventListener('keydown', _keys);
    body = el('div', 'wc-box'); root.appendChild(body); document.body.appendChild(root);
    document.addEventListener('visibilitychange', _wake);
    draw();
    await load();
  }
  /** Retour sur l'onglet : l'attente a pu finir pendant la veille du téléphone. */
  function _wake() { if (!document.hidden && root && data && !busy && !result && !data.battle) load(); }
  async function load() {
    let r = null;
    try { r = await api('GET', '/api/caves'); } catch (_) { r = null; }
    if (!root) return;
    if (busy) return;   // une action est partie entre-temps : sa réponse est plus récente
    if (r && r.ok) { take(r.data); if (!data.test && typeof DigDiscover !== 'undefined') DigDiscover.visit('cre:caves'); } else {
      msg = tr('net');
      if (data) { for (const c of data.caves) c.wait.leftMs = c.wait.open ? 0 : Math.max(waitLeft(c), 5000); seenAt = performance.now(); }   // attente finie sans réseau : nouvel essai dans 5 s
    }
    draw();
  }
  function _keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (asking) ask(false); else close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...(root.querySelector('.wc-ask') || root).querySelectorAll('button:not(:disabled), summary')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
    if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function close() {
    if (!root) return;
    clearInterval(clock); document.removeEventListener('visibilitychange', _wake);
    root.remove(); root = null; body = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus();
    if (touched && onClose) onClose();   // stamina et résumé relus par la page des Diglings
  }

  /** Une action à la fois. Renvoie la réponse utile, ou null après avoir affiché l'erreur. */
  async function act(kind, payload) {
    if (busy || !root) return null;
    busy = true; msg = null; touched = true;
    body.querySelectorAll('button').forEach(b => { if (!b.classList.contains('wc-close') && !b.classList.contains('wc-quit')) b.disabled = true; });
    let r = null;
    try { r = await api('POST', `/api/caves/${kind}`, payload); } catch (_) { r = null; }
    busy = false;
    if (!root) return null;
    if (r && r.ok) return r.data;
    const code = r && r.data && r.data.code;
    msg = !r ? tr('net') : r.status === 429 ? tr('e_rate') : TXT.fr[`e_${code}`] ? tr(`e_${code}`) : tr('err');
    if (r && r.data && r.data.caves) take(r.data.caves);
    if (r) startKey = null;   // réponse reçue : la prochaine tentative est une nouvelle demande
    draw();
    return null;
  }
  async function fight(stageId, creatureUuid) {
    const k = `${stageId}:${creatureUuid}`;
    if (!startKey || startKey.k !== k) startKey = { k, id: reqId() };   // même clé après une coupure : un seul combat, une seule dépense
    const r = await act('start', { caveId: cave().id, stageId, creatureUuid, requestId: startKey.id });
    if (!r) return;
    startKey = null; result = null; take(r.caves); draw();
  }
  async function play(action) {
    const card = body.querySelector(`.wc-act.is-${action}`); if (card && !busy) card.classList.add('is-played');
    const b = data.battle, r = await act('turn', { battleUuid: b.uuid, turn: b.turn, action });
    if (!r) return;
    busy = true;
    try { await animate(b, r.events, action); } catch (_) { /* rendu interrompu : l'état du serveur est affiché juste après */ }
    busy = false;
    if (!root) return;
    take(r.caves);
    caveId = b.caveId;
    if (r.outcome) asking = false;
    if (r.outcome) result = { won: r.outcome === 'won', gain: r.gain || null, caveId: b.caveId, stageId: r.stage, creatureUuid: b.creatureUuid };
    draw();
  }
  async function leave() { const r = await act('leave', { battleUuid: data.battle.uuid }); if (r) { asking = false; take(r.caves); draw(); } }
  async function claim() {
    const r = await act('claim', { caveId: cave().id });
    if (!r) return;
    take(r.caves);
    if (data.test) { draw(); return; }   // essai : l'œuf reste dans la grotte
    close();
    if (typeof _creatureDiscoveries === 'function') _creatureDiscoveries();   // même fenêtre de découverte que les autres œufs (#163)
  }

  async function hatch() { const r = await act('hatch', { caveId: cave().id }); if (r) { take(r.caves); draw(); } }

  // ── Dessin ──
  function draw() {
    if (!root) return;
    const kept = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    body.textContent = ''; clearInterval(clock);
    root.classList.toggle('is-calm', DigCombatArena.calm());
    const b = data && data.battle, head = el('header', 'wc-head');
    const h = el('h2', null, data ? loc(cave().names) : tr('tile')); h.id = 'wc-title'; head.appendChild(h);
    // En combat, une seule sortie : « Quitter » propose la pause ou l'abandon (#198)
    const x = b ? btn('wc-quit', null, () => ask(true)) : btn('wc-close', '✕', close);
    if (b) x.append(icon('exit'), el('span', null, tr('leave'))); else x.setAttribute('aria-label', tr('close'));
    x.dataset.k = b ? 'quit' : 'close'; head.appendChild(x); body.classList.toggle('is-battle', !!b);
    body.appendChild(head);
    const mb = data && !b && typeof DigModeBadge !== 'undefined' ? DigModeBadge.node(data.mode, lang()) : null; if (mb) body.appendChild(mb);   // #139
    const m = el('p', `wc-msg${msg ? '' : ' is-empty'}`, msg || ''); m.setAttribute('role', 'status');
    if (!data) { body.append(msg ? m : el('p', 'wc-note', tr('loading'))); if (msg) body.appendChild(btn('btn btn-primary wc-go', '↻', () => { msg = null; draw(); load(); })); }
    else if (b) drawBattle(b, m); else if (result) drawResult(); else drawMap(m);
    if (b && asking) drawAsk();
    const f = (asking && body.querySelector('[data-k="stay"]')) || body.querySelector(`[data-k="${kept || 'main'}"]:not(:disabled)`) || body.querySelector('[data-k="main"]:not(:disabled)') || x;
    f.focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }
  function meter(pct, cls) { const o = el('div', `wc-bar ${cls || ''}`), i = el('span'); i.style.width = `${Math.max(0, Math.min(100, pct))}%`; o.appendChild(i); return o; }

  function drawMap(m) {
    const c = cave(), map = el('div', 'wc-map'), spots = SPOTS[c.id];
    map.style.backgroundImage = `url("${c.images.scene}")`;
    const next = c.stages.find(s => s.state === 'open');
    const list = el('ol', 'wc-spots');
    c.stages.forEach((s, i) => {
      const li = el('li', `wc-spot is-${s.state}${s.guardian ? ' is-boss' : ''}${s === next && c.wait.open ? ' is-next' : ''}`), [px, py] = spots.stages[i];
      li.style.left = `${px}%`; li.style.top = `${py}%`;
      if (s.state === 'open') li.appendChild(portrait(c.colony, 'wc-spot-pic')); else li.appendChild(icon(s.state === 'won' ? 'check' : 'lock'));
      li.appendChild(el('span', 'sr-only', `${loc(s.names)}, ${tr('step', { n: s.level })}, ${tr(s.state)}`));
      list.appendChild(li);
    });
    const n = el('li', `wc-spot wc-spot-nest${c.nest.open && !c.nest.claimed ? ' is-next' : ''}`); n.style.left = `${spots.nest[0]}%`; n.style.top = `${spots.nest[1]}%`; n.appendChild(el('span', 'sr-only', tr('nest'))); list.appendChild(n);
    map.appendChild(list); body.appendChild(map);
    const p = el('div', 'wc-pct'); p.appendChild(el('strong', null, tr('pct', { p: c.pct }))); p.appendChild(el('span', null, tr('cave_level', { n: c.level }))); body.append(p, meter(c.pct, 'is-conquest'), m);
    if (c.nest.open) drawNest(c); else drawStage(c, next);
    drawLevels(c);
    const d = el('details', 'wc-help'); d.appendChild(el('summary', null, `ⓘ ${tr('help')}`));
    for (const t of [tr('h1', { w: every(c.wait.everyMs) }), tr('h2'), tr('h6'), tr('h3', { c: data.staminaCost }), tr(data.test ? 'h4' : 'h5')]) d.appendChild(el('p', null, t));
    body.appendChild(d);
  }
  /** Niveaux : le niveau en cours, les niveaux terminés et le suivant. Une étape n'est pas un niveau (#184). */
  function drawLevels(c) {
    const shown = data.levels.filter((l, i) => l.state !== 'locked' || (i && data.levels[i - 1].state !== 'locked'));
    const row = el('div', 'wc-levels'), choice = data.caves.filter(x => x.unlocked).length > 1;   // une seule grotte : rien à choisir, simple état
    for (const l of shown) {
      const name = `${tr('level', { n: l.level })} · ${tr(`lvl_${l.state}`)}`, on = l.caveId === c.id;
      if (!choice || !l.caveId || !data.caves.find(x => x.id === l.caveId).unlocked) { row.appendChild(el('span', `wc-level is-${l.state}`, name)); continue; }
      const o = btn(`wc-level is-${l.state}${on ? ' is-on' : ''}`, name, () => { caveId = l.caveId; draw(); });
      o.setAttribute('aria-pressed', String(on)); o.dataset.k = `lvl:${l.level}`; row.appendChild(o);
    }
    body.appendChild(row);
  }
  /** Attente réelle, seconde par seconde ; à zéro, la vue est relue et l'étape s'ouvre sans recharger la page. */
  function countdown(c, done) {
    const p = el('p', 'wc-note wc-wait', `${tr('resting')} `), t = el('b', null, hms(waitLeft(c))); t.setAttribute('role', 'timer'); p.appendChild(t);
    clock = setInterval(() => {
      const left = waitLeft(c); t.textContent = hms(left);
      if (left > 0 || document.hidden) return;
      clearInterval(clock); done();
    }, 1000);
    return p;
  }
  function drawStage(c, s) {
    const card = el('section', 'wc-card'), t = el('div', 'wc-stage');
    t.appendChild(portrait(c.colony, 'wc-foe-pic'));
    const x = el('div'); x.appendChild(el('strong', null, loc(s.names))); x.appendChild(el('span', null, `${s.guardian ? tr('guardian') : loc(c.colony.names)} · ${tr('step', { n: s.level })}`)); t.appendChild(x); card.appendChild(t);
    if (!c.wait.open) { card.appendChild(countdown(c, load)); body.appendChild(card); return; }
    if (!data.fighters.length) { card.appendChild(el('p', 'wc-note', tr('none'))); body.appendChild(card); return; }
    const sel = data.fighters.find(f => f.uuid === pick) || data.fighters.find(f => f.state === 'ready') || data.fighters[0];
    const row = el('div', 'wc-team'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('who'));
    for (const f of data.fighters) {
      const o = btn(`wc-pick${f === sel ? ' is-on' : ''}`, null, () => { pick = f.uuid; draw(); });
      o.setAttribute('aria-pressed', String(f === sel)); o.dataset.k = `pick:${f.uuid}`;
      o.appendChild(portrait(f, 'wc-pick-pic'));
      const i = el('span', 'wc-pick-txt'); i.appendChild(el('b', null, loc(f.names))); if (f.loan) i.appendChild(el('small', 'wc-loan', tr('loan')));
      i.appendChild(el('small', null, f.state === 'ready' ? `⚡ ${f.stamina} / ${f.staminaMax}` : tr(f.camp ? 'camp' : f.state, { t: dur(f.readyInMs) }))); o.appendChild(i); row.appendChild(o);
    }
    card.appendChild(row);
    const sk = skillRow(sel); if (sk) card.appendChild(sk);   // #232
    const go = btn('btn btn-primary wc-go', `${tr('fight')} · ⚡ ${data.staminaCost}`, () => fight(s.id, sel.uuid)); go.dataset.k = 'main'; go.disabled = sel.state !== 'ready'; card.appendChild(go);
    if (!data.test && sel.state === 'ready') card.appendChild(el('p', 'wc-note wc-spend', tr('spend', { n: loc(sel.names), a: sel.stamina, b: sel.stamina - data.staminaCost })));
    if (sel.loan) card.appendChild(el('p', 'wc-note is-loan', tr('loan_t')));
    body.appendChild(card);
  }
  /** #232 : capacité que ce Digling jouera, avec l'accès au choix s'il connaît une compétence ou si un sceau attend. */
  function skillRow(f) {
    const v = data.seals, mine = v && v.creatures[f.uuid], name = f.ability ? f.ability.names : f.skill;
    if (!mine || !name || typeof DigSeals === 'undefined') return null;
    const p = el('div', 'wc-skill'); p.append(DigSeals.trio(f, f.skill));   // #255 : attaque, protection, talent
    if (mine.learned.length || v.list.some(x => x.qty > 0)) { const b = btn('btn btn-secondary', tr('swap'), () => DigSeals.open({ uuid: f.uuid, done: () => { touched = true; load(); } })); b.dataset.k = 'swap'; b.setAttribute('aria-label', `${tr('swap')} — ${loc(name)}`); p.appendChild(b); }
    return p;
  }
  function drawNest(c) {
    const card = el('section', 'wc-card wc-nest'), trial = data.test && c.nest.claimed, main = (label, fn) => { const b = btn('btn btn-primary wc-go', label, fn); b.dataset.k = 'main'; card.appendChild(b); };
    if (trial) {
      card.classList.add(c.nest.hatched ? 'is-born' : 'is-egg');
      card.appendChild(portrait(c.nest.hatched ? c.colony : { image: c.eggImage, icon: '🥚' }, 'wc-nest-pic'));
      card.appendChild(el('strong', null, c.nest.hatched ? tr('born', { n: loc(c.colony.names) }) : tr('egg_t')));
      if (c.nest.hatched) card.appendChild(el('p', 'wc-note', tr('born_t'))); else main(tr('hatch'), hatch);
    } else {
      const i = el('img'); i.src = c.images.nest; i.alt = ''; card.appendChild(i);
      if (c.nest.claimed) card.appendChild(el('p', 'wc-note', tr('claimed'))); else { card.appendChild(el('strong', null, tr('nest_open'))); main(tr('claim'), claim); }
    }
    body.appendChild(card);
    const next = c.nest.claimed && data.levels.find(l => l.level === c.level + 1);
    if (next && next.state === 'open' && next.caveId) { const go = btn('btn btn-primary wc-go', tr('go_next', { n: next.level }), () => { caveId = next.caveId; draw(); }); if (!card.querySelector('[data-k="main"]')) go.dataset.k = 'main'; body.appendChild(go); }
    if (next && next.state === 'coming') { const n = el('section', 'wc-card wc-next'); n.append(el('strong', null, tr('next_t', { n: next.level })), el('p', 'wc-note', tr('next_b', { w: every(next.everyMs) }))); body.appendChild(n); }
  }
  const turns = n => tr(n === 1 ? 'wait1' : 'wait', { n }), dmg = n => tr(n === 1 ? 'dmg1' : 'dmg', { n });
  /** Bouclier restant : pastille bleue à côté de la vie, absente à zéro. */
  function setShield(node, n) { node.textContent = ''; node.hidden = !(n > 0); if (n > 0) node.append(icon('guard'), el('span', 'sr-only', tr('shield', { n })), aria(el('b', null, n))); }
  const aria = node => { node.setAttribute('aria-hidden', 'true'); return node; };
  function plate(side, f, name, stage) {
    const w = el('div', `wc-f is-${side}`), info = el('div', 'wc-hp'), t = el('div', 'wc-hp-top'), line = el('div', 'wc-hp-line'), g = el('div', 'wc-gauge'), sh = el('span', 'wc-shield');
    t.appendChild(el('b', null, name)); if (stage) t.appendChild(el('span', 'wc-stage-n', stage));
    g.append(meter(100 * f.left / f.hp, 'is-hp'), el('span', 'wc-hp-n', `${f.left} / ${f.hp}`)); setShield(sh, f.shieldLeft);
    line.append(g, sh); info.append(t, line); w.append(info); return w;
  }
  function drawBattle(b, m) { const n = fightNodes(b, cave(), play); body.append(n.arena, m, n.acts); }
  /** Protections en cours sur mon Digling (#232). */
  function statusOf(b) {
    const w = el('span', 'wc-status');
    for (const [k, ico] of [['ward', '🛡'], ['thorns', '🌿'], ['swift', '💨'], ['focus', '✨']]) { const n = b.status ? b.status[k] : 0; if (n > 0) w.append(el('span', 'sr-only', tr(`st_${k}`, { n: num(n) })), aria(el('span', `is-${k}`, `${ico} ${k === 'focus' ? '×' : ''}${num(n)}`))); }
    return w.childNodes.length ? w : null;
  }
  /** Ordre du tour (#254) : initiatives des deux camps et qui agit en premier. */
  function order(b, c) {
    const f = b.forecast.first; if (!f) return '';
    const v = { a: b.me.speed, b: b.foe.speed, n: loc(f === 'me' ? b.me.names : c.colony.names) }, p = el('p', `wc-first is-${f}`);
    p.append(el('span', 'sr-only', tr('first_a', v)), aria(el('span', null, `💨 ${v.a} – ${v.b}`)), aria(el('b', null, tr('first', v)))); return p;
  }
  /** Ce que fera une compétence jouée maintenant (#232, #255), en lignes courtes. `cut` : dégâts reçus à annoncer (déjà dits par la carte Protection). */
  function planLines(f, a, cut = true) {
    const out = [];
    if (a.damage) out.push(dmg(a.damage));
    if (a.heal) out.push(tr('hp_up', { n: a.heal }));
    if (cut && a.incoming < f.incoming) out.push(`🛡 ${f.incoming} → ${a.incoming}`);
    if (a.shield) out.push(tr('sh_up', { n: a.shield }));
    if (a.thorns) out.push(tr('thorn', { n: a.thorns }));
    if (a.focus) out.push(tr('a_focus', { n: num(a.focus) }));
    if (a.first === 'me' && f.first === 'foe') out.push(tr('a_first'));
    return out;
  }
  function abilityLines(b) {
    const a = b.forecast.ability;
    if (a.left === 0) return [tr('spent')];
    if (b.cooldown > 0) return [turns(b.cooldown)];
    const out = planLines(b.forecast, a); return out.length ? out : [tr('hp_up', { n: 0 })];
  }
  /** Attaque ou protection (#255) : la compétence choisie quand elle est prête, sinon le geste normal et l'attente. */
  function slotCard(b, k) {
    const s = b.me[k === 'attack' ? 'strike' : 'cover'], f = b.forecast, a = s && f.slots && f.slots[k], left = s && b.cds ? b.cds[k] : 0;
    return { label: a ? loc(s.names) : tr(k), image: a ? s.image : null, plan: a || null, wait: s && !a ? tr('special', { t: left > 0 ? turns(left).toLowerCase() : tr('spent').toLowerCase() }) : null };
  }
  /** Scène, jauges et trois commandes d'un combat ; partagé avec l'essai des sceaux (#232). `onAct(action)`. */
  function fightNodes(b, c, onAct) {
    const s = c.stages.find(x => x.id === b.stageId), f = b.forecast, ar = el('div', `wc-arena${s.guardian ? ' is-boss' : ''}`);
    if (!arena || arena.of !== `${b.uuid}:${DigCombatArena.calm()}`) {   // même combat : même scène, sinon les images clignotent à chaque tour
      arena = DigCombatArena.build({ image: c.images.arena, ground: GROUND[c.id], me: b.me, foe: c.colony, boss: !!s.guardian, shieldIcon: () => icon('guard') }); arena.of = `${b.uuid}:${DigCombatArena.calm()}`;
    }
    const foe = plate('foe', { ...c.colony, ...b.foe }, s.guardian ? tr('guardian') : loc(c.colony.names), s.label || tr('step', { n: s.level }));
    const say = el('p', `wc-intent is-${f.intent}`), gem = el('span', 'wc-gem'); gem.appendChild(icon(f.intent));
    say.append(gem, el('span', null, tr(`i_${f.intent}`, { n: loc(c.colony.names) }))); if (f.incoming) say.appendChild(el('b', null, `−${f.incoming}`)); foe.appendChild(say);
    const me = plate('me', b.me, loc(b.me.names)), st = statusOf(b); if (st) me.querySelector('.wc-hp-top').appendChild(st);
    ar.append(arena.node, foe, me, order(b, c), el('span', 'wc-turn', tr('turn', { n: b.turn })));
    const row = el('div', 'wc-acts');
    const add = (k, label, subs, cooling, image) => {
      const x = btn(`wc-act is-${k}${cooling ? ' is-cooling' : ''}`, null, () => onAct(k)), i = el('img', 'wc-act-pic'); x.dataset.k = k === 'attack' ? 'main' : k; x.disabled = !!cooling;
      i.src = image || ACT_IMG(k); i.alt = ''; i.decoding = 'sync'; x.append(i, el('b', null, soft(label)), ...[].concat(subs).map(t => el('small', null, t))); row.appendChild(x); return x;
    };
    const at = slotCard(b, 'attack'), gd = slotCard(b, 'guard'), parry = f.incoming ? tr('parry', { a: f.incoming, b: f.guarded }) : tr('parry0'), more = gd.plan ? planLines(f, gd.plan, false) : [], extra = x => (x.wait ? [x.wait] : []);
    for (const [k, x, lines] of [['attack', at, [...(at.plan ? planLines(f, at.plan) : [dmg(f.attack)]), ...extra(at)]], ['guard', gd, [...(more.length && !f.incoming ? [] : [parry]), ...more, ...extra(gd)]]]) {
      const c2 = add(k, x.label, lines, false, x.image); if (x.plan) c2.classList.add('is-special');
      if (k === 'guard' && f.incoming) c2.setAttribute('aria-label', [x.label, tr('parry_aria', { a: f.incoming, b: f.guarded }), ...more, ...extra(x)].join(', '));
    }
    const learned = b.me.ability && f.ability;
    add('skill', b.me.skill ? loc(b.me.skill) : tr('skill'), learned ? abilityLines(b) : b.cooldown > 0 ? turns(b.cooldown) : dmg(f.skill), b.cooldown > 0 || (learned && f.ability.left === 0), learned ? b.me.ability.image : null);
    return { arena: ar, acts: row };
  }
  /** Sortie du combat. Pendant une animation, le choix s'affiche par-dessus sans redessiner : le tour continue. */
  function ask(on) {
    asking = on;
    if (!busy) { draw(); return; }
    if (on) { drawAsk(); body.querySelector('[data-k="stay"]').focus({ preventScroll: true }); return; }
    const q = body.querySelector('.wc-ask'); if (q) q.remove();
    for (const n of body.children) n.inert = false;
    body.querySelector('.wc-quit').focus({ preventScroll: true });
  }
  function drawAsk() {
    if (body.querySelector('.wc-ask')) return;
    for (const n of body.children) n.inert = true;
    const q = el('div', 'wc-ask'), card = el('div', 'wc-ask-card'), h = el('strong', null, tr('leave_q')); q.setAttribute('role', 'alertdialog'); q.setAttribute('aria-label', tr('leave_q'));
    const choice = (cls, k, title, sub, fn) => { const x = btn(`btn ${cls}`, null, fn); x.dataset.k = k; x.appendChild(el('b', null, title)); if (sub) x.appendChild(el('small', null, sub)); return x; };
    const give = choice('btn-secondary is-give', 'give', tr('yes'), tr(data.test ? 'yes_t' : 'yes_r'), leave); give.disabled = busy;   // tour en cours : l'abandon attend sa fin
    card.append(h, choice('btn-primary', 'stay', tr('no'), '', () => ask(false)), choice('btn-secondary is-pause', 'pause', tr('pause'), tr('pause_t'), close), give);
    q.appendChild(card); body.appendChild(q);
  }
  function drawResult() {
    const c = data.caves.find(x => x.id === result.caveId), s = c.stages.find(x => x.id === result.stageId), card = el('section', `wc-card wc-result ${result.won ? 'is-won' : 'is-lost'}`);
    const f = data.fighters.find(x => x.uuid === result.creatureUuid);
    card.appendChild(portrait(result.won && f ? f : c.colony, 'wc-result-pic'));
    card.appendChild(el('strong', null, tr(result.won ? 'r_won' : 'r_lost')));
    card.appendChild(el('p', null, result.won ? tr('r_won_t', { s: loc(s.names) }) : tr('r_lost_t')));
    if (result.won) { card.appendChild(el('span', 'wc-result-pct', tr('pct', { p: c.pct }))); card.appendChild(meter(c.pct, 'is-conquest')); }
    if (result.gain) card.appendChild(el('span', 'wc-xp', result.gain.level > result.gain.from ? tr('xp_lvl', { n: result.gain.xp, l: result.gain.level }) : tr('xp', { n: result.gain.xp })));   // #214
    if (result.won && !c.nest.open && !c.wait.open) card.appendChild(countdown(c, () => { result = null; load(); }));
    const back = btn(`btn ${result.won ? 'btn-primary' : 'btn-secondary'}`, tr('map'), () => { result = null; draw(); });
    if (!result.won && f && f.state === 'ready') { const g = btn('btn btn-primary', `${tr('retry')} · ⚡ ${data.staminaCost}`, () => fight(s.id, f.uuid)); g.dataset.k = 'main'; card.appendChild(g); } else back.dataset.k = 'main';
    card.appendChild(back); body.appendChild(card);
  }

  /** Rejoue le tour renvoyé par le serveur ; les jauges bougent à l'impact. Grotte fermée entre-temps : la suite est abandonnée. */
  const animate = (b, events, action) => { const mine = root; return replay(body, b, events, action, () => root === mine); };
  async function replay(host, b, events, action, alive) {
    const view = arena, side = { me: host.querySelector('.wc-f.is-me'), foe: host.querySelector('.wc-f.is-foe') };
    if (!view || !side.me) return;
    const intent = side.foe.querySelector('.wc-intent'); if (intent) intent.style.visibility = 'hidden';
    const shield = { me: b.me.shieldLeft, foe: b.foe.shieldLeft };
    const life = (who, left) => { const max = b[who].hp; side[who].querySelector('.is-hp > span').style.width = `${100 * left / max}%`; side[who].querySelector('.wc-hp-n').textContent = `${left} / ${max}`; };
    const up = events.reduce((n, e) => n + (e.who === 'me' && e.shield ? e.shield : 0), 0); if (up) { shield.me += up; setShield(side.me.querySelector('.wc-shield'), shield.me); }   // #255 : bouclier dressé avant les coups
    await view.play({ events, intent: b.forecast.intent, action, alive: () => alive() && arena === view, onHeal: (who, e) => life(who, e.hp), onHit: (who, e) => {
      shield[who] -= e.absorbed; life(who, e.left);
      setShield(side[who].querySelector('.wc-shield'), shield[who]);
    } });
  }

  /** Entrée de la page des Diglings ; `s` = résumé du serveur, null si les grottes sont fermées pour ce compte. */
  function tile(s, done) {
    if (!s) return null;
    const b = btn(`wc-tile${s.egg || s.battle ? ' has-news' : ''}`, null, () => open(done));
    b.dataset.discNode = 'cre:caves';   // #164
    b.style.backgroundImage = `linear-gradient(90deg, rgba(16, 20, 32, 0.92) 30%, rgba(16, 20, 32, 0.25)), url("${s.image}")`;
    const t = el('span', 'wc-tile-txt'), title = el('b', null, tr('tile')), k = s.egg ? 't_egg' : s.done ? 't_done' : s.battle ? 't_battle' : s.ready ? 't_ready' : 't_wait';
    const state = el('small', 'wc-tile-state', tr(k, { t: dur(s.waitMs) }));
    if (k === 't_wait') setTimeout(() => { if (state.isConnected) state.textContent = tr('t_ready'); }, Math.min(s.waitMs + 500, 2 ** 31 - 1));
    t.append(title); if (s.test) t.append(el('small', 'wc-tile-free', tr('free')));
    t.append(el('small', null, `${loc(s.names)} · ${tr('level', { n: s.level })} · ${s.pct} %`), state);
    if (typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);
    b.append(t, el('span', 'wc-tile-chev', '›')); return b;
  }
  return { open, close, tile, fight: { nodes: fightNodes, replay }, _txt: TXT, _spots: SPOTS, _ground: GROUND };
})();
if (typeof module !== 'undefined') module.exports = DigWildCave;
