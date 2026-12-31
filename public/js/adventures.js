/**
 * adventures.js — « Exploration » (#253, d'abord Aventures #188) : on choisit un LIEU, on voit ce qu'on y trouve et les vraies chances, puis qui envoyer.
 * Fenêtre plein écran ouverte depuis Mes Diglings, la fiche d'un Digling ou un atelier du village (ressource manquante). Trois onglets : expéditions (lieux
 * connus), aventures (lieu inconnu) et sorties en cours. Tout vient du serveur (GET /api/adventures) : tables des lieux et butin par régime sont celles du
 * tirage, jamais recalculés ici ; scène de trajet et rapport de retour : creatures.js. Une découverte s'affiche jusqu'à ce qu'elle soit lue.
 */
const DigAdventures = (() => {
  'use strict';
  const TXT = {
    fr: {
      sel_all: 'Tout sélectionner ({n})', sel_f: 'Sélectionner les filtrés ({n})', sel_not: 'Désélectionner les filtrés ({n})', cnt: 'Sélection : {s} · Disponibles : {m} sur {t}', cnt_f: 'Sélection : {s} · Filtrés : {m} sur {t}', filter: 'Filtrer', f_del: 'Retirer le filtre {f}', f_res: 'Peut rapporter', f_cart: 'Déjà attelée', out: 'Dans l\'envoi mais hors du filtre : {n}', out_del: 'Retirer', dropped: 'Retirés de la sélection, indisponibles pour ce départ : {n}', sending: 'Envoi : {k} sur {n}…', not_sent_n: 'Restés sur place : {n}. {r}', // #289
      bag_no: 'rien pour elle ici', bags_n: '{n} sacoche(s) portée(s)', load: 'charge +{n} %',
      adv: 'Découvrir un lieu', adv_t: 'Découvre un lieu inconnu, garanti.', all_discovered: 'Tous les lieux sont découverts.', all_res: 'Toutes les ressources',
      all_reserved: 'Tes découvertes en cours visent déjà les derniers lieux.', any: 'Tous', any_seed: 'Toutes les graines', back_nav: 'Retour', busy_one: 'Une sortie est déjà en cours dans ces lieux.', by_base: 'Ordre habituel',
      by_bonus: 'Bonus de bois', by_chance: 'Chance', by_level: 'Niveau', by_name: 'Nom', by_new: 'Découverts récemment', by_stamina: 'Énergie', camp: 'Au camp · {t}', choose: 'Choisir un {DIGLING}', claim: 'Récupérer le butin',
      claim_all: 'Tout récupérer ({n})', claim_s: 'Récupérer', clear: 'Tout désélectionner', close: 'Fermer', closed: 'Fermé pour le moment', confirm: 'Envoyer · {t} · ⚡{c}', confirm_n: 'Envoyer les {n} · {t} · ⚡{c} chacun',
      count: 'Lieux découverts', daily: '{u}/{m} aujourd\'hui', daily_done: 'Plus de sortie ici aujourd\'hui. Retour possible dans {t}.', diet: 'Régime', discover: 'Révéler le lieu', e_home: 'Sur le retour : {p}',
      e_out: 'En route : {p}', e_there: 'Récolte : {p}', everyone: 'Tous les {DIGLINGS}', exclusive: 'Lieux exclusifs · {w}', fav_add: 'Ajouter aux favoris', fav_del: 'Retirer des favoris',
      found: 'Nouveau lieu découvert !', found_go: 'Voir ses butins', free_n: '{n} disponibles', g_build: 'Construction', g_hunt: 'Chasse et pêche', g_plant: 'Cueillette', g_seed: 'Graines', g_sure: 'Toujours', go: '{t} · ⚡{c}',
      got: 'Ajouté à ton inventaire :', got_n: '{n} retours récupérés',
      h1: 'Récolte ({e}, ⚡{x}) : rapporte les ressources du lieu choisi. Découverte ({a}, ⚡{c}) : révèle un lieu inconnu, sans butin ni XP. Le lieu décide de ce qu\'on trouve ; le régime compte seulement pour ce qui se mange ou se chasse. Les chances affichées sont celles d\'en rapporter au moins un. L\'énergie revient au repos.',
      help: 'Règles', here: 'Dans ce lieu', k_adv: 'Découverte', k_exp: 'Récolte', k_new: 'Nouveau lieu', left: 'Retour dans {t}', level: 'Niv. {n}', loading: 'Chargement…', loot_h: 'Ce qu\'on y trouve', maybe: 'Butin possible',
      maybe_n: 'Butin possible des {n} réunis', mine_0: 'Aucun des tiens', mine_n: '{n} des tiens', more: 'Voir la suite ({n})', mystery: 'Lieu à découvrir', n_build: 'un seul par sortie', n_finds: '{n} trouvailles par sortie',
      n_seed: 'une au plus par sortie', name: 'Nom ou numéro', need: 'Il faut : {d}', net: 'Pas de réseau : réessaie.', no_runs: 'Personne n\'est en route.', nobody: 'Aucun {DIGLING} ne correspond.',
      none: 'Fais éclore un œuf : ton premier {DIGLING} pourra partir en découverte.', not_sent: '{d} n\'est pas parti : {r}', nowhere: 'Dans aucun lieu connu. Pars en découverte pour en trouver d\'autres.', places: '{k}/{n} lieux',
      ready_n: '{n} de retour', rest: 'Repos · {t}', s_adv: 'En découverte', s_cave: 'Au combat', s_exp: 'En récolte', s_found: 'Découverte prête', s_loot: 'Butin prêt', search: 'Que cherches-tu ?',
      seed_run: 'Série sans graine : {n}\u00a0/\u00a0{m} retours. Graine garantie au {m}e.', seed_next: 'Graine garantie au retour de ta prochaine récolte dans ce lieu.', seed_not: 'Graine rare seulement : ce lieu ne compte pas pour la graine garantie.', seed_up: 'Le niveau du {DIGLING} ajoute un peu de chance de graine.', seed_why: 'Graine : {b} % dans ce lieu, +{l} point(s) grâce au niveau.', send_one: 'Envoyer {d}', sent_1: '{d} est en route.',
      sent_n: '{n} {DIGLINGS} sont en route.', sort: 'Trier', special: 'Spécialité du lieu', t_away: 'Retour dans {t}', t_back: 'Un {DIGLING} a trouvé un lieu', t_found: 'Nouveau lieu découvert !', t_open: 'Des lieux restent à découvrir',
      tab_adv: 'Découverte', tab_exp: 'Récolte', tab_runs: 'En cours', there: '{n} sur place', title: 'Exploration', type: 'Type', w_home: 'Sur le chemin du retour', w_out: 'En route vers l\'inconnu', w_there: 'Explore les environs',
      wait: 'Repos : {t}', who_adv: 'Qui part en découverte ?', who_exp: 'Qui part récolter ?'
    },
    en: {
      sel_all: 'Select all ({n})', sel_f: 'Select filtered ({n})', sel_not: 'Deselect filtered ({n})', cnt: 'Selected: {s} · Available: {m} of {t}', cnt_f: 'Selected: {s} · Filtered: {m} of {t}', filter: 'Filter', f_del: 'Remove the {f} filter', f_res: 'Can bring back', f_cart: 'Already hitched', out: 'Being sent but outside the filter: {n}', out_del: 'Remove', dropped: 'Removed from the selection, unavailable for this trip: {n}', sending: 'Sending: {k} of {n}…', not_sent_n: 'Stayed behind: {n}. {r}', // #289
      bag_no: 'nothing for it here', bags_n: '{n} satchel(s) worn', load: 'load +{n}%',
      adv: 'Discover a place', adv_t: 'Discover an unknown place, guaranteed.', all_discovered: 'Every place has been discovered.', all_res: 'All resources',
      all_reserved: 'Your current discovery trips are already heading for the last places.', any: 'All', any_seed: 'All seeds', back_nav: 'Back', busy_one: 'A trip to these places is already under way.', by_base: 'Usual order',
      by_bonus: 'Wood bonus', by_chance: 'Chance', by_level: 'Level', by_name: 'Name', by_new: 'Recently discovered', by_stamina: 'Energy', camp: 'At camp · {t}', choose: 'Choose a {DIGLING}', claim: 'Collect the loot',
      claim_all: 'Collect all ({n})', claim_s: 'Collect', clear: 'Clear selection', close: 'Close', closed: 'Closed for now', confirm: 'Send · {t} · ⚡{c}', confirm_n: 'Send all {n} · {t} · ⚡{c} each', count: 'Places discovered',
      daily: '{u}/{m} today', daily_done: 'No more trips here today. Possible again in {t}.', diet: 'Diet', discover: 'Reveal the place', e_home: 'Coming back: {p}', e_out: 'On the way: {p}', e_there: 'Gathering: {p}',
      everyone: 'All {DIGLINGS}', exclusive: 'Exclusive places · {w}', fav_add: 'Add to favourites', fav_del: 'Remove from favourites', found: 'New place discovered!', found_go: 'See its loot',
      free_n: '{n} available', g_build: 'Building', g_hunt: 'Hunting and fishing', g_plant: 'Foraging', g_seed: 'Seeds', g_sure: 'Always', go: '{t} · ⚡{c}', got: 'Added to your inventory:', got_n: '{n} returns collected',
      h1: 'Gathering ({e}, ⚡{x}): brings back resources from the place you choose. Discovery ({a}, ⚡{c}): reveals an unknown place, no loot or XP. The place decides what can be found; diet only matters for what is eaten or hunted. The chances shown are for bringing back at least one. Energy returns at rest.',
      help: 'Rules', here: 'In this place', k_adv: 'Discovery', k_exp: 'Gathering', k_new: 'New place', left: 'Back in {t}', level: 'Lv. {n}', loading: 'Loading…', loot_h: 'What you can find', maybe: 'Possible loot',
      maybe_n: 'Possible loot of all {n} together', mine_0: 'None of yours', mine_n: '{n} of yours', more: 'Show more ({n})', mystery: 'Place to discover', n_build: 'one per trip', n_finds: '{n} finds per trip',
      n_seed: 'one at most per trip', name: 'Name or number', need: 'You need: {d}', net: 'No connection: try again.', no_runs: 'Nobody is out.', nobody: 'No {DIGLING} matches.',
      none: 'Hatch an egg: your first {DIGLING} can then go discovering.', not_sent: '{d} did not leave: {r}', nowhere: 'In none of your known places. Go discovering to find more.', places: '{k}/{n} places',
      ready_n: '{n} back', rest: 'Resting · {t}', s_adv: 'Discovering', s_cave: 'In a fight', s_exp: 'Gathering', s_found: 'Discovery ready', s_loot: 'Loot ready', search: 'What are you looking for?',
      seed_run: 'Without a seed: {n}\u00a0/\u00a0{m} returns. Seed guaranteed on return {m}.', seed_next: 'Seed guaranteed when your next gathering trip to this place returns.', seed_not: 'Rare seed only: this place does not count towards the guaranteed seed.', seed_up: 'The {DIGLING}\'s level adds a little seed chance.', seed_why: 'Seed: {b}% in this place, +{l} point(s) from its level.', send_one: 'Send {d}', sent_1: '{d} is on the way.', sent_n: '{n} {DIGLINGS} are on the way.',
      sort: 'Sort', special: 'Local speciality', t_away: 'Back in {t}', t_back: 'A {DIGLING} has found a place', t_found: 'New place discovered!', t_open: 'There are places left to discover', tab_adv: 'Discovery', tab_exp: 'Gathering',
      tab_runs: 'Under way', there: '{n} there now', title: 'Exploration', type: 'Type', w_home: 'On the way home', w_out: 'Heading into the unknown', w_there: 'Exploring the area', wait: 'Resting: {t}',
      who_adv: 'Who is going discovering?', who_exp: 'Who is going gathering?'
    },
    nl: {
      sel_all: 'Alles selecteren ({n})', sel_f: 'Gefilterde selecteren ({n})', sel_not: 'Gefilterde deselecteren ({n})', cnt: 'Geselecteerd: {s} · Beschikbaar: {m} van {t}', cnt_f: 'Geselecteerd: {s} · Gefilterd: {m} van {t}', filter: 'Filteren', f_del: 'Filter {f} verwijderen', f_res: 'Kan meebrengen', f_cart: 'Al ingespannen', out: 'Gaat mee maar valt buiten de filter: {n}', out_del: 'Weghalen', dropped: 'Uit de selectie gehaald, niet beschikbaar voor dit vertrek: {n}', sending: 'Versturen: {k} van {n}…', not_sent_n: 'Achtergebleven: {n}. {r}', // #289
      bag_no: 'hier niets voor', bags_n: '{n} tas(sen) gedragen', load: 'last +{n}%',
      adv: 'Een plek ontdekken', adv_t: 'Ontdek gegarandeerd een onbekende plek.', all_discovered: 'Alle plekken zijn ontdekt.', all_res: 'Alle grondstoffen',
      all_reserved: 'Je lopende ontdekkingstochten gaan al naar de laatste plekken.', any: 'Alle', any_seed: 'Alle zaden', back_nav: 'Terug', busy_one: 'Er is al een tocht naar deze plekken bezig.', by_base: 'Gewone volgorde',
      by_bonus: 'Houtbonus', by_chance: 'Kans', by_level: 'Niveau', by_name: 'Naam', by_new: 'Onlangs ontdekt', by_stamina: 'Energie', camp: 'In het kamp · {t}', choose: 'Kies een {DIGLING}', claim: 'Buit ophalen',
      claim_all: 'Alles ophalen ({n})', claim_s: 'Ophalen', clear: 'Selectie wissen', close: 'Sluiten', closed: 'Voorlopig gesloten', confirm: 'Sturen · {t} · ⚡{c}', confirm_n: 'Alle {n} sturen · {t} · ⚡{c} elk',
      count: 'Ontdekte plekken', daily: '{u}/{m} vandaag', daily_done: 'Vandaag geen tochten meer. Weer mogelijk over {t}.', diet: 'Dieet', discover: 'Plek onthullen', e_home: 'Op de terugweg: {p}', e_out: 'Onderweg: {p}',
      e_there: 'Verzamelt: {p}', everyone: 'Alle {DIGLINGS}', exclusive: 'Exclusieve plekken · {w}', fav_add: 'Toevoegen aan favorieten', fav_del: 'Uit favorieten halen',
      found: 'Nieuwe plek ontdekt!', found_go: 'Bekijk de buit', free_n: '{n} beschikbaar', g_build: 'Bouw', g_hunt: 'Jacht en visvangst', g_plant: 'Planten', g_seed: 'Zaden', g_sure: 'Altijd', go: '{t} · ⚡{c}',
      got: 'Toegevoegd aan je inventaris:', got_n: '{n} terugkeren opgehaald',
      h1: 'Verzamelen ({e}, ⚡{x}): brengt grondstoffen mee van de gekozen plek. Ontdekking ({a}, ⚡{c}): onthult een onbekende plek, zonder buit of XP. De plek bepaalt wat je vindt; het dieet telt alleen voor wat gegeten of gejaagd wordt. De getoonde kansen gelden voor minstens één stuk. Energie komt terug tijdens rust.',
      help: 'Regels', here: 'Op deze plek', k_adv: 'Ontdekking', k_exp: 'Verzamelen', k_new: 'Nieuwe plek', left: 'Terug over {t}', level: 'Niv. {n}', loading: 'Laden…', loot_h: 'Wat je er vindt', maybe: 'Mogelijke buit',
      maybe_n: 'Mogelijke buit van alle {n} samen', mine_0: 'Geen van jou', mine_n: '{n} van jou', more: 'Meer tonen ({n})', mystery: 'Nog te ontdekken', n_build: 'één per tocht', n_finds: '{n} vondsten per tocht',
      n_seed: 'hoogstens één per tocht', name: 'Naam of nummer', need: 'Nodig: {d}', net: 'Geen verbinding: probeer opnieuw.', no_runs: 'Niemand is onderweg.', nobody: 'Geen enkele {DIGLING} komt overeen.',
      none: 'Laat een ei uitkomen: je eerste {DIGLING} kan dan op ontdekking.', not_sent: '{d} is niet vertrokken: {r}', nowhere: 'In geen enkele bekende plek. Ga op ontdekking om er meer te vinden.', places: '{k}/{n} plekken',
      ready_n: '{n} terug', rest: 'Rust · {t}', s_adv: 'Op ontdekking', s_cave: 'In gevecht', s_exp: 'Verzamelt', s_found: 'Ontdekking klaar', s_loot: 'Buit klaar', search: 'Wat zoek je?',
      seed_run: 'Zonder zaadje: {n}\u00a0/\u00a0{m} terugkeren. Zaadje gegarandeerd bij terugkeer {m}.', seed_next: 'Zaadje gegarandeerd bij de terugkeer van je volgende verzameltocht naar deze plek.', seed_not: 'Alleen een zeldzaam zaadje: deze plek telt niet mee voor het gegarandeerde zaadje.', seed_up: 'Het niveau van de {DIGLING} geeft iets meer kans op zaad.', seed_why: 'Zaad: {b}% op deze plek, +{l} punt(en) door het niveau.', send_one: 'Stuur {d}', sent_1: '{d} is onderweg.', sent_n: '{n} {DIGLINGS} zijn onderweg.',
      sort: 'Sorteren', special: 'Specialiteit van de plek', t_away: 'Terug over {t}', t_back: 'Een {DIGLING} heeft een plek gevonden', t_found: 'Nieuwe plek ontdekt!', t_open: 'Er zijn nog plekken te ontdekken', tab_adv: 'Ontdekking',
      tab_exp: 'Verzamelen', tab_runs: 'Onderweg', there: '{n} ter plaatse', title: 'Verkenning', type: 'Type', w_home: 'Op weg naar huis', w_out: 'Op weg naar het onbekende', w_there: 'Verkent de omgeving', wait: 'Rust: {t}',
      who_adv: 'Wie gaat op ontdekking?', who_exp: 'Wie gaat verzamelen?'
    },
    es: {
      sel_all: 'Seleccionar todo ({n})', sel_f: 'Seleccionar los filtrados ({n})', sel_not: 'Quitar los filtrados ({n})', cnt: 'Selección: {s} · Disponibles: {m} de {t}', cnt_f: 'Selección: {s} · Filtrados: {m} de {t}', filter: 'Filtrar', f_del: 'Quitar el filtro {f}', f_res: 'Puede traer', f_cart: 'Ya enganchada', out: 'En el envío pero fuera del filtro: {n}', out_del: 'Quitar', dropped: 'Fuera de la selección, no disponibles para esta salida: {n}', sending: 'Enviando: {k} de {n}…', not_sent_n: 'Se quedaron: {n}. {r}', // #289
      bag_no: 'nada para él aquí', bags_n: '{n} zurrón(es) puesto(s)', load: 'carga +{n} %',
      adv: 'Descubrir un lugar', adv_t: 'Descubre un lugar desconocido, garantizado.', all_discovered: 'Todos los lugares están descubiertos.', all_res: 'Todos los recursos',
      all_reserved: 'Tus descubrimientos en curso ya van a los últimos lugares.', any: 'Todos', any_seed: 'Todas las semillas', back_nav: 'Volver', busy_one: 'Ya hay una salida en curso en estos lugares.', by_base: 'Orden habitual',
      by_bonus: 'Bono de madera', by_chance: 'Probabilidad', by_level: 'Nivel', by_name: 'Nombre', by_new: 'Descubiertos hace poco', by_stamina: 'Energía', camp: 'En el campo · {t}', choose: 'Elegir un {DIGLING}',
      claim: 'Recoger el botín', claim_all: 'Recoger todo ({n})', claim_s: 'Recoger', clear: 'Quitar selección', close: 'Cerrar', closed: 'Cerrado por ahora', confirm: 'Enviar · {t} · ⚡{c}',
      confirm_n: 'Enviar a los {n} · {t} · ⚡{c} cada uno', count: 'Lugares descubiertos', daily: '{u}/{m} hoy', daily_done: 'No quedan salidas aquí hoy. De nuevo en {t}.', diet: 'Dieta', discover: 'Revelar el lugar',
      e_home: 'De regreso: {p}', e_out: 'En camino: {p}', e_there: 'Recolecta: {p}', everyone: 'Todos los {DIGLINGS}', exclusive: 'Lugares exclusivos · {w}', fav_add: 'Añadir a favoritos', fav_del: 'Quitar de favoritos',
      found: '¡Nuevo lugar descubierto!', found_go: 'Ver su botín', free_n: '{n} disponibles', g_build: 'Construcción', g_hunt: 'Caza y pesca', g_plant: 'Plantas', g_seed: 'Semillas',
      g_sure: 'Siempre', go: '{t} · ⚡{c}', got: 'Añadido a tu inventario:', got_n: '{n} regresos recogidos',
      h1: 'Recolección ({e}, ⚡{x}): trae recursos del lugar elegido. Descubrimiento ({a}, ⚡{c}): revela un lugar desconocido, sin botín ni XP. El lugar decide qué se encuentra; la dieta solo cuenta para lo que se come o se caza. Las probabilidades mostradas son de traer al menos uno. La energía vuelve con el descanso.',
      help: 'Reglas', here: 'En este lugar', k_adv: 'Descubrimiento', k_exp: 'Recolección', k_new: 'Lugar nuevo', left: 'Vuelve en {t}', level: 'Niv. {n}', loading: 'Cargando…', loot_h: 'Qué se encuentra', maybe: 'Botín posible',
      maybe_n: 'Botín posible de los {n} juntos', mine_0: 'Ninguno de los tuyos', mine_n: '{n} de los tuyos', more: 'Ver más ({n})', mystery: 'Lugar por descubrir', n_build: 'uno por salida', n_finds: '{n} hallazgos por salida',
      n_seed: 'una como máximo por salida', name: 'Nombre o número', need: 'Hace falta: {d}', net: 'Sin conexión: inténtalo de nuevo.', no_runs: 'Nadie está en camino.', nobody: 'Ningún {DIGLING} coincide.',
      none: 'Haz nacer un huevo: tu primer {DIGLING} podrá salir a descubrir lugares.', not_sent: '{d} no ha salido: {r}', nowhere: 'En ningún lugar conocido. Sal a descubrir lugares para encontrar más.', places: '{k}/{n} lugares', ready_n: '{n} de vuelta',
      rest: 'Descanso · {t}', s_adv: 'Descubriendo', s_cave: 'En combate', s_exp: 'Recolectando', s_found: 'Hallazgo listo', s_loot: 'Botín listo', search: '¿Qué buscas?',
      seed_run: 'Sin semilla: {n}\u00a0/\u00a0{m} regresos. Semilla garantizada en el regreso {m}.', seed_next: 'Semilla garantizada al volver de tu próxima recolección en este lugar.', seed_not: 'Solo semilla rara: este lugar no cuenta para la semilla garantizada.', seed_up: 'El nivel del {DIGLING} añade un poco de probabilidad de semilla.', seed_why: 'Semilla: {b} % en este lugar, +{l} punto(s) por el nivel.', send_one: 'Enviar a {d}', sent_1: '{d} está en camino.',
      sent_n: '{n} {DIGLINGS} están en camino.', sort: 'Ordenar', special: 'Especialidad del lugar', t_away: 'Vuelve en {t}', t_back: 'Un {DIGLING} ha encontrado un lugar', t_found: '¡Nuevo lugar descubierto!',
      t_open: 'Quedan lugares por descubrir', tab_adv: 'Descubrir', tab_exp: 'Recolectar', tab_runs: 'En curso', there: '{n} en el lugar', title: 'Exploración', type: 'Tipo', w_home: 'De camino a casa', w_out: 'Rumbo a lo desconocido',
      w_there: 'Explora los alrededores', wait: 'Descanso: {t}', who_adv: '¿Quién va a descubrir?', who_exp: '¿Quién va a recolectar?'
    },
    it: {
      sel_all: 'Seleziona tutto ({n})', sel_f: 'Seleziona i filtrati ({n})', sel_not: 'Deseleziona i filtrati ({n})', cnt: 'Selezione: {s} · Disponibili: {m} su {t}', cnt_f: 'Selezione: {s} · Filtrati: {m} su {t}', filter: 'Filtra', f_del: 'Togli il filtro {f}', f_res: 'Può riportare', f_cart: 'Già attaccato', out: 'Nell\'invio ma fuori dal filtro: {n}', out_del: 'Togli', dropped: 'Tolti dalla selezione, non disponibili per questa uscita: {n}', sending: 'Invio: {k} su {n}…', not_sent_n: 'Rimasti qui: {n}. {r}', // #289
      bag_no: 'qui nulla per lei', bags_n: '{n} borsa/e indossata/e', load: 'carico +{n}%',
      adv: 'Scopri un luogo', adv_t: 'Scopri un luogo sconosciuto, garantito.', all_discovered: 'Tutti i luoghi sono scoperti.', all_res: 'Tutte le risorse',
      all_reserved: 'Le tue scoperte in corso puntano già agli ultimi luoghi.', any: 'Tutti', any_seed: 'Tutti i semi', back_nav: 'Indietro', busy_one: 'C\'è già un\'uscita in corso in questi luoghi.', by_base: 'Ordine abituale',
      by_bonus: 'Bonus legno', by_chance: 'Probabilità', by_level: 'Livello', by_name: 'Nome', by_new: 'Scoperti di recente', by_stamina: 'Energia', camp: 'Al campo · {t}', choose: 'Scegli un {DIGLING}',
      claim: 'Ritira il bottino', claim_all: 'Ritira tutto ({n})', claim_s: 'Ritira', clear: 'Deseleziona tutto', close: 'Chiudi', closed: 'Chiuso per il momento', confirm: 'Manda · {t} · ⚡{c}',
      confirm_n: 'Manda tutti e {n} · {t} · ⚡{c} ciascuno', count: 'Luoghi scoperti', daily: '{u}/{m} oggi', daily_done: 'Niente più uscite qui oggi. Di nuovo tra {t}.', diet: 'Dieta', discover: 'Rivela il luogo',
      e_home: 'Sulla via del ritorno: {p}', e_out: 'In viaggio: {p}', e_there: 'Raccolta: {p}', everyone: 'Tutti i {DIGLINGS}', exclusive: 'Luoghi esclusivi · {w}', fav_add: 'Aggiungi ai preferiti', fav_del: 'Togli dai preferiti',
      found: 'Nuovo luogo scoperto!', found_go: 'Vedi il bottino', free_n: '{n} disponibili', g_build: 'Costruzione', g_hunt: 'Caccia e pesca', g_plant: 'Piante', g_seed: 'Semi', g_sure: 'Sempre',
      go: '{t} · ⚡{c}', got: 'Aggiunto al tuo inventario:', got_n: '{n} ritorni ritirati',
      h1: 'Raccolta ({e}, ⚡{x}): porta risorse dal luogo scelto. Scoperta ({a}, ⚡{c}): rivela un luogo sconosciuto, senza bottino né XP. Il luogo decide che cosa si trova; la dieta conta solo per ciò che si mangia o si caccia. Le probabilità mostrate sono di portarne almeno uno. L\'energia torna con il riposo.',
      help: 'Regole', here: 'In questo luogo', k_adv: 'Scoperta', k_exp: 'Raccolta', k_new: 'Luogo nuovo', left: 'Torna tra {t}', level: 'Liv. {n}', loading: 'Caricamento…', loot_h: 'Che cosa si trova', maybe: 'Bottino possibile',
      maybe_n: 'Bottino possibile di tutti e {n}', mine_0: 'Nessuno dei tuoi', mine_n: '{n} dei tuoi', more: 'Mostra altri ({n})', mystery: 'Luogo da scoprire', n_build: 'uno per uscita', n_finds: '{n} ritrovamenti per uscita',
      n_seed: 'al massimo uno per uscita', name: 'Nome o numero', need: 'Serve: {d}', net: 'Nessuna connessione: riprova.', no_runs: 'Nessuno è in viaggio.', nobody: 'Nessun {DIGLING} corrisponde.',
      none: 'Fai schiudere un uovo: il tuo primo {DIGLING} potrà esplorare.', not_sent: '{d} non è partito: {r}', nowhere: 'In nessun luogo conosciuto. Parti alla scoperta per trovarne altri.', places: '{k}/{n} luoghi',
      ready_n: '{n} di ritorno', rest: 'A riposo · {t}', s_adv: 'Alla scoperta', s_cave: 'In combattimento', s_exp: 'In raccolta', s_found: 'Scoperta pronta', s_loot: 'Bottino pronto', search: 'Che cosa cerchi?',
      seed_run: 'Senza semi: {n}\u00a0/\u00a0{m} ritorni. Seme garantito al ritorno {m}.', seed_next: 'Seme garantito al ritorno della tua prossima raccolta in questo luogo.', seed_not: 'Solo seme raro: questo luogo non conta per il seme garantito.', seed_up: 'Il livello del {DIGLING} aggiunge un po\' di probabilità di seme.', seed_why: 'Seme: {b}% in questo luogo, +{l} punto/i grazie al livello.', send_one: 'Manda {d}', sent_1: '{d} è in viaggio.',
      sent_n: '{n} {DIGLINGS} sono in viaggio.', sort: 'Ordina', special: 'Specialità del luogo', t_away: 'Torna tra {t}', t_back: 'Un {DIGLING} ha trovato un luogo', t_found: 'Nuovo luogo scoperto!', t_open: 'Restano luoghi da scoprire',
      tab_adv: 'Scoperta', tab_exp: 'Raccolta', tab_runs: 'In corso', there: '{n} sul posto', title: 'Esplorazione', type: 'Tipo', w_home: 'Sulla via del ritorno', w_out: 'Verso l\'ignoto', w_there: 'Esplora i dintorni',
      wait: 'Riposo: {t}', who_adv: 'Chi parte alla scoperta?', who_exp: 'Chi parte per la raccolta?'
    },
  };
  const ERRORS = ['all_discovered', 'all_reserved'];
  const LOT = 24, BATCH = 60 /* départs par requête, limite du serveur : au-delà, plusieurs requêtes à la suite */, SEEDS = 'seeds';

  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(k, v = {}) {
    let s = (TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k;
    s = typeof DigNaming !== 'undefined' ? DigNaming.apply(s, lang()) : s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling');
    return s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  }
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const num = (n, d = 0) => Number(n || 0).toLocaleString(lang(), { maximumFractionDigits: d });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); if (k) b.dataset.k = k; return b; };
  const hide = n => { n.setAttribute('aria-hidden', 'true'); return n; };
  const dur = ms => DigCreatures.dur(ms), exact = ms => (typeof DigStats !== 'undefined' ? DigStats.exact(ms) : dur(ms));   // #254 : durée propre à chaque Digling, à la seconde
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };
  const pic = (x, cls) => { const s = hide(el('span', cls)); if (x.image) { const i = el('img'); i.src = x.image; i.alt = ''; i.loading = 'lazy'; i.onerror = () => i.replaceWith(x.icon || ''); s.appendChild(i); } else s.textContent = x.icon || ''; return s; };
  const _get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
  const _put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* stockage refusé : gardé pour la session */ } };

  let root = null, body = null, opener = null, onClose = null, data = null, seenAt = 0, busy = false, msg = null, report = null, key = null, touched = false, clock = null;
  /** Où l'on est : onglet, puis pile d'écrans ({ k: 'place' | 'pick' | 'run', … }) ; un niveau de Retour chacun. `with_` : Digling choisi à l'ouverture (fiche). */
  let tab = 'exp', nav = [], with_ = null, want = '', sort = 'base', pick = null;
  let refusal = null;   // #289 : départs refusés de la dernière réponse
  let far = false, aim = null;   // #281 : récolte longue choisie ; lieu demandé à l'ouverture (fiche)
  /** Vue du serveur : les durées sont décomptées depuis cet instant, sans lire l'heure du téléphone. */
  function take(d) { data = d; seenAt = performance.now(); }
  const since = () => performance.now() - seenAt;
  const leftOf = r => Math.max(0, r.leftMs - since());
  const outs = () => data.diglings.filter(d => d.run);
  const dig = id => data.diglings.find(d => d.id === id) || null;
  const nameOf = d => loc(d.names);
  const top = () => nav[nav.length - 1] || null;

  // ── Lieux : connus, puis exclusifs (monde d'un Digling événementiel) ; mêmes champs pour l'écran ──
  const worldOf = id => data.worlds.find(w => w.zones.some(z => z.id === id)) || null;
  function place(id) {
    const p = data.places.find(x => x.id === id); if (p) return p;
    const w = worldOf(id), z = w && w.zones.find(x => x.id === id);
    return z ? { ...z, world: w, table: { rewards: z.rewards } } : null;
  }
  const rulesOf = p => (p.world ? { ms: p.world.rules.durationMinutes * 60_000, cost: p.world.rules.staminaCost } : { ms: data.rules.expeditionMs, cost: data.rules.expeditionCost });
  // #281 — récolte longue : lieux ordinaires seulement, avec une carriole attelée ou rangée
  const carts = p => (p && !p.world && data.carts && data.carts.open ? data.carts : null);
  const isLong = p => far && !!carts(p);
  const longRules = () => { const l = data.carts.items[0].long; return { ms: l.durationMinutes * 60_000, cost: l.staminaCost, rounds: l.rounds }; };
  const hasCart = d => !!(d.long && d.long.item), kindOf = run => (run.kind === 'adventure' ? { i: '🧭', s: tr('s_adv'), k: tr('k_adv') } : run.long ? { i: '🛒', s: DigCart.tr('long'), k: DigCart.tr('long') } : { i: '🧺', s: tr('s_exp'), k: tr('k_exp') });
  const at = id => outs().filter(d => d.run.kind !== 'adventure' && d.run.placeId === id);
  /** Ce que CE Digling peut rapporter de ce lieu : calculé par le serveur avec les règles du tirage. */
  const lootOf = (d, p) => (p.world ? p.table : (data.finds[d.diet] || {})[p.id] || null);

  // ── Ressources ──
  function iname(id) {
    try { const t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; if (t) return Blocks.displayName(t); } catch (_) {}
    return loc((data.items[id] || {}).names) || id;
  }
  function iicon(id) {
    const it = data.items[id] || {};
    if (it.image) return pic(it, 'dst-ico');
    const s = hide(el('span', 'dst-ico'));
    try { const t = Blocks.byId(id); if (t && typeof IconLibrary !== 'undefined') { IconLibrary.render(s, t); return s; } } catch (_) {}
    s.textContent = it.icon || '•'; return s;
  }
  const qty = (a, b) => (a === b ? num(b) : `${num(a)}–${num(b)}`);
  const pct = (a, b = a, d = 1) => { const x = num(a, d), y = num(b, d); return `${x === y ? x : `${x}–${y}`}\u00a0%`; };
  /** Contenu d'un lieu en lignes : { g, item, min, max, lo, hi, diets?, only? } ; `lo`–`hi` = vraie chance (%). `t` : table du lieu, ou butin d'un Digling. */
  function lines(t, rounds = 1) {
    if (!t) return [];
    if (rounds > 1) return DigCart.grow(lines(t), rounds);   // #281
    const out = t.rewards.map(r => ({ g: 'sure', item: r.item, min: r.min, max: r.max, lo: 100, hi: 100 })), b = t.build, f = t.forage;
    if (b) for (const e of b.items) out.push({ g: 'build', item: e.item, min: e.min, max: e.max, lo: b.chancePct / b.items.length, hi: b.chancePct / b.items.length });
    if (f) {
      for (const e of f.items) { const n = { g: gathered(e.item) ? 'plant' : 'hunt', item: e.item, min: e.min, max: e.max, lo: e.pctMin ?? e.pct, hi: e.pctMax ?? e.pct, diets: e.diets || null, only: e.only, rarity: e.rarity }; out.push(n); }
      for (const e of f.seeds) out.push({ g: 'seed', item: e.item, min: e.min, max: e.max, lo: e.pct, hi: e.pct, only: e.only });
    }
    return out;
  }
  /** Récolte (plante, ou trouvaille que tout Digling peut porter) ou chasse, d'après la table du serveur. */
  const gathered = item => { for (const p of data.places) { const e = p.table && p.table.forage && p.table.forage.items.find(x => x.item === item); if (e) return e.food === 'plant' || !e.diets; } return true; };
  const GROUPS = ['sure', 'build', 'plant', 'hunt', 'seed'];
  /** Ligne(s) d'une ressource cherchée ; « n'importe quelle graine » : le jet est unique, c'est la chance du lieu. */
  function found(t, item, rounds = 1) {
    const l = lines(t, rounds);
    if (item !== SEEDS) return l.find(x => x.item === item) || null;
    const s = l.filter(x => x.g === 'seed'); return s.length ? { g: 'seed', item, lo: t.forage.seedChancePct, hi: t.forage.seedChancePct } : null;
  }
  const able = (p, item) => data.diglings.filter(d => (p.world ? d.world === p.world.id : d.ordinary) && found(lootOf(d, p), item));
  const dietText = keys => data.diets.filter(x => keys.includes(x.key)).map(x => `${x.icon}\u00a0${loc(x.names)}`).join(', ');

  // ── Ouverture, chargement, fermeture ──
  /** `uuid` : Digling choisi à l'ouverture (fiche) ; `item` : ressource à chercher (id, ou « seeds »). */
  async function open(done, uuid = null, { item = '', tab: first = 'exp', place: to = null, long = false } = {}) {
    if (root) return;
    opener = document.activeElement; onClose = done || null;
    data = null; msg = null; report = null; key = null; touched = false; pick = null; nav = []; tab = first; want = item; with_ = uuid; aim = to; far = long; sort = _get('dig_places_sort', 'base');
    root = el('div', 'wc-modal xpl-modal'); root.id = 'adventures-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'xpl-title');
    root.addEventListener('keydown', _keys);
    body = el('div', 'wc-box xpl-box'); root.appendChild(body); document.body.appendChild(root);
    document.addEventListener('visibilitychange', _wake);
    draw();
    await Promise.all([load(true), DigCreatures.available() ? null : DigCreatures.load()]);
  }
  function _wake() { if (!document.hidden && root && data && !busy) load(); }
  async function load(first = false) {
    let r = null;
    try { r = await _apiFetch('GET', '/api/adventures'); } catch (_) { r = null; }
    if (!root || busy) return;   // une action est partie entre-temps : sa réponse est plus récente
    if (r && r.ok) {
      take(r.data); msg = null; if (typeof DigDiscover !== 'undefined') DigDiscover.visit('cre:adventures');
      if (first && with_) { const d = dig(with_); if (!d) with_ = null; else if (d.run) { tab = 'runs'; nav = [{ k: 'run', id: d.id }]; with_ = null; } }
      if (first && aim && place(aim) && !(top() && top().k === 'run')) { const p = place(aim), d = with_ && dig(with_); nav = [{ k: 'place', id: aim }]; if (d && canGo(d, p) && !(isLong(p) && !hasCart(d) && !DigCart.free(data.carts))) { openPick('exp', aim, d.id); return; } }   // #281
    } else {
      msg = tr('net');
      if (data) { for (const { run } of outs()) run.leftMs = run.leftMs > 0 ? Math.max(leftOf(run), 5000) : 0; seenAt = performance.now(); }   // retour sans réseau : nouvel essai dans 5 s
    }
    draw();
  }
  function up() { nav.pop(); msg = null; pick = null; draw(true); }
  function _keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (nav.length && data && !busy) up(); else close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary, select, input')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
    if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function close() {
    if (!root) return;
    clearInterval(clock); document.removeEventListener('visibilitychange', _wake);
    root.remove(); root = null; body = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus();
    if (touched && onClose) onClose();
  }

  // ── Actions : tout est décidé par le serveur ──
  /** Une action à la fois. Renvoie la réponse, ou null après avoir préparé le message d'erreur. */
  async function act(kind, payload) {
    refusal = null; if (busy || !root) return null;
    busy = true; msg = null; report = null; touched = true;
    body.querySelectorAll('button:not(.wc-close)').forEach(b => { b.disabled = true; });
    let r = null;
    try { r = await _apiFetch('POST', `/api/adventures/${kind}`, payload); } catch (_) { r = null; }
    busy = false;
    if (r && r.data && r.data.adventures) take(r.data.adventures);
    if (r && r.ok) { if (['depart', 'send'].includes(kind) && typeof DigTrips !== 'undefined') DigTrips.refresh(); return r.data; }
    msg = !r || !r.data ? tr('net') : why(r.data);
    refusal = (r && r.data && r.data.refused) || null;
    if (r) key = null;   // refusé : la prochaine demande est nouvelle ; sans réponse, la même clé évite un double départ
    draw();
    return null;
  }
  const why = x => (ERRORS.includes(x.code) ? tr(x.code) : (typeof DigCart !== 'undefined' && DigCart.err(x.code)) || DigCreatures.errorText(x.code) || x.error || tr('net'));
  /** Même clé tant que la même demande n'a pas eu de réponse : rien n'est joué deux fois. */
  async function go(kind, id, payload) {
    const k = `${kind}:${id}`;
    if (!key || key.id !== k) key = { id: k, req: reqId() };
    const r = await act(kind, { ...payload, requestId: key.req });
    if (r) key = null;
    return r;
  }
  const _stock = () => { try { if (typeof DigMonuments !== 'undefined' && DigMonuments.load) DigMonuments.load(); } catch (_) {} };
  async function claim(d) {
    const r = await go('claim', d.id, { creatureUuid: d.id }); if (!r) return;
    if (!r.result.adventure) { report = { ...r.result, who: nameOf(d) }; _stock(); _recap(); }
    if (top() && top().k === 'run') nav.pop();
    draw(true);
  }
  async function claimAll(zoneId) {
    const r = await go('claim-all', zoneId || '', zoneId ? { zoneId } : {}); if (!r) return;
    report = { loot: r.result.loot, seedSure: r.result.seedSure, who: tr('got_n', { n: num(r.result.count) }) }; _stock(); _recap(); draw(true);
  }
  /** #259 — fiche de retour commune ; le compte rendu en ligne ne reste que si elle n'a pas pu être lue. */
  function _recap() { if (typeof DigTrips === 'undefined') return; const mine = report; DigTrips.show().then(ok => { if (ok && root && report === mine) { report = null; draw(); } }).catch(() => {}); }
  async function send() {
    const { kind, placeId, sel } = pick, ids = [...sel], long = isLong(placeId && place(placeId));
    const sky = data.climate ? { climate: data.climate.key } : {};   // #283 : climat des durées affichées
    if (kind === 'adv') { const r = await go('depart', ids[0], { creatureUuid: ids[0], ...sky }); if (!r) return; report = { sent: [ids[0]], refused: [] }; nav.pop(); }
    else {   // #289 : par lots ; chaque lot garde sa clé, un lot resté sans réponse est donc redemandé à l'identique
      const sent = [], refused = [];
      for (let i = 0; i < ids.length; i += BATCH) {
        const lot = ids.slice(i, i + BATCH), b = ids.length > BATCH && body && body.querySelector('[data-k="send"]'); if (b) b.textContent = tr('sending', { k: num(i), n: num(ids.length) });
        const r = await go('send', `${placeId}:${lot.join()}${long ? ':long' : ''}`, { creatureUuids: lot, zoneId: placeId, ...sky, ...(long ? { long } : {}) });
        if (r) { sent.push(...r.result.sent.map(x => x.creatureUuid)); refused.push(...r.result.refused); for (const x of lot) sel.delete(x); }
        else if (refusal && !refusal.some(x => x.code === 'climate_changed')) refused.push(...refusal);
        else { if (sent.length && root) { report = { sent, refused }; draw(); } return; }   // réseau, climat changé : le reste de la sélection attend un nouvel accord
      }
      if (!sent.length || !root) return;
      msg = null; report = { sent, refused }; nav.pop();
    }
    pick = null; with_ = null; draw(true);
  }
  async function read(p) { const r = await act('seen', { placeId: p.id }); if (r) { tab = 'exp'; nav = [{ k: 'place', id: p.id }]; draw(true); } }

  // ── Dessin ──
  function draw(fresh = false) {
    if (!root) return;
    const kept = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null, y = fresh ? 0 : root.scrollTop;
    body.textContent = ''; clearInterval(clock);
    const head = el('header', 'wc-head'), s = top(), x = btn('wc-close', '✕', close, 'close');
    x.setAttribute('aria-label', tr('close'));
    if (data && s) { const b = btn('dst-back', '‹', up, 'back'); b.setAttribute('aria-label', tr('back_nav')); head.appendChild(b); }
    const h = el('h2', null, !data || !s ? tr('title') : s.k === 'place' ? loc(place(s.id).names) : s.k === 'run' ? nameOf(dig(s.id)) : tr(`who_${s.kind}`));
    h.id = 'xpl-title'; head.append(h); if (data && s && s.k === 'place' && !place(s.id).world) head.appendChild(favButton(s.id));
    if (data && !s && typeof DigTrips !== 'undefined') head.appendChild(DigTrips.historyButton());   // #259
    head.append(x); body.appendChild(head);
    if (data) { const mb = DigModeBadge.node(data.mode, lang()); if (mb) body.appendChild(mb); }
    const m = el('p', `wc-msg${msg ? '' : ' is-empty'}`, msg || ''); m.setAttribute('role', 'status');
    const news = data && data.places.find(p => p.isNew);
    root.dataset.backDepth = String(1 + (data && !news ? nav.length : 0));   // #196 : un Retour par écran ouvert
    if (!data) { body.append(msg ? m : el('p', 'wc-note', tr('loading'))); if (msg) body.appendChild(btn('btn btn-primary wc-go', '↻', () => { msg = null; draw(); load(true); })); }
    else {
      body.appendChild(m);
      if (news) drawFound(news); else if (s) ({ place: drawPlace, pick: drawPick, run: drawRun })[s.k](s); else drawHome();
      if (!news) clock = setInterval(tick, 1000);
    }
    root.scrollTop = y;
    (body.querySelector(`[data-k="${kept || 'main'}"]:not(:disabled)`) || body.querySelector('[data-k="back"]') || body.querySelector('[data-k="main"]:not(:disabled)') || x).focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }
  function drawFound(p) {
    const c = el('section', 'xpl-found'), im = hide(el('div', 'xpl-found-pic')); im.style.backgroundImage = `url("${p.image}")`;
    c.append(el('p', 'xpl-found-kicker', tr('found')), im, el('h3', null, loc(p.names)), el('p', 'wc-note', loc(p.descriptions)), btn('btn btn-primary wc-go', tr('found_go'), () => read(p), 'main'));
    body.appendChild(c);
  }
  /** Compte rendu du dernier geste : départs (et refus, un par un), ou butin réellement reçu. */
  function drawReport() {
    if (!report) return;
    const g = el('section', 'wc-card xpl-got'); g.setAttribute('role', 'status');
    if (report.sent) {
      const n = report.sent.length, d = n === 1 && dig(report.sent[0]);
      g.appendChild(el('p', 'dst-sent', `✓ ${d ? tr('sent_1', { d: nameOf(d) }) : tr('sent_n', { n: num(n) })}`));
      const by = new Map(); for (const r of report.refused) { const w = why(r); by.set(w, (by.get(w) || 0) + 1); }
      if (report.refused.length > 3) for (const [r, k] of by) g.appendChild(el('p', 'wc-note', tr('not_sent_n', { n: num(k), r })));
      else for (const r of report.refused) { const q = dig(r.creatureUuid); g.appendChild(el('p', 'wc-note', tr('not_sent', { d: q ? nameOf(q) : '?', r: why(r) }))); }
    } else { if (report.who) g.appendChild(el('strong', null, report.who)); g.append(el('p', 'wc-note', tr('got')), ...DigCreatures.tripReport(report)); }
    body.appendChild(g);
  }
  function rules() {
    const r = data.rules, h = el('details', 'cri-rules');
    h.append(el('summary', null, `ⓘ ${tr('help')}`), el('p', 'cri-muted', tr('h1', { a: dur(r.adventureMs), c: r.adventureCost, e: dur(r.expeditionMs), x: r.expeditionCost }))); body.appendChild(h);
  }

  // ── Accueil : trois onglets ──
  function drawHome() {
    const t = el('div', 'dst-tabs'), n = outs().length, back = outs().filter(d => leftOf(d.run) <= 0).length; t.setAttribute('role', 'tablist');
    for (const [k, i] of [['exp', '🧺'], ['adv', '🧭'], ['runs', '⏱️']]) {
      const b = btn(`dst-tab${tab === k ? ' is-on' : ''}`, null, () => { tab = k; msg = null; report = null; draw(true); }, `tab-${k}`);
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(tab === k)); b.append(hide(el('span', null, i)), el('b', null, tr(`tab_${k}`)));
      if (k === 'runs' && n) { const c = el('span', `dst-count${back ? ' is-ready' : ''}`, num(n)); b.appendChild(c); if (back) b.setAttribute('aria-label', `${tr('tab_runs')} : ${num(n)}, ${tr('ready_n', { n: num(back) })}`); }
      t.appendChild(b);
    }
    body.appendChild(t);
    if (tab !== 'runs' && data.diglings.length) { const c = DigClimate.bar(data.climate); if (c) body.appendChild(c); }   // #279
    if (with_ && tab !== 'runs') { const d = dig(with_), b = btn('dst-with', null, () => { with_ = null; draw(); }, 'with'); b.append(pic(d, 'dst-with-pic'), el('span', null, nameOf(d)), hide(el('span', null, '✕'))); b.setAttribute('aria-label', `${nameOf(d)} — ${tr('clear')}`); body.appendChild(b); }
    drawReport();
    if (!data.diglings.length && tab !== 'exp') body.appendChild(el('p', 'wc-card xpl-none', tr('none')));
    ({ exp: drawPlaces, adv: drawAdventure, runs: drawRuns })[tab]();
    rules();
  }
  const favs = () => [].concat(_get('dig_place_favs', []));
  function favButton(id) {
    const on = favs().includes(id), b = btn('dst-fav', on ? '★' : '☆', () => { const f = favs(); _put('dig_place_favs', f.includes(id) ? f.filter(x => x !== id) : [...f, id]); draw(); }, 'fav');
    b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', tr(on ? 'fav_del' : 'fav_add')); return b;
  }
  function select(cls, label, value, opts, fn, k) {
    const s = el('select', cls); s.setAttribute('aria-label', label); s.dataset.k = k;
    for (const [v, t, group] of opts) { let into = s; if (group) { into = [...s.children].find(g => g.label === group); if (!into) { into = document.createElement('optgroup'); into.label = group; s.appendChild(into); } } const o = el('option', null, t); o.value = v; into.appendChild(o); }
    s.value = value; s.addEventListener('change', () => fn(s.value)); return s;
  }
  /** Lieux connus : recherche par ressource, tri, puis une carte par lieu. */
  function drawPlaces() {
    const all = data.places, has = new Map(), bar = el('div', 'dst-bar');
    for (const p of [...all, ...data.worlds.flatMap(w => w.zones.map(z => place(z.id)))]) for (const l of lines(p.table)) if (!has.has(l.item)) has.set(l.item, l.g);
    const opts = [['', tr('all_res')]];
    for (const g of GROUPS) { const list = [...has].filter(x => x[1] === g).map(x => [x[0], iname(x[0]), tr(`g_${g}`)]).sort((a, b) => a[1].localeCompare(b[1])); if (g === 'seed' && list.length > 1) list.unshift([SEEDS, tr('any_seed'), tr('g_seed')]); opts.push(...list); }
    const gone = want && want !== SEEDS && !has.has(want) || want === SEEDS && ![...has.values()].includes('seed');
    if (gone) opts.push([want, want === SEEDS ? tr('g_seed') : iname(want)]);
    const lab = el('label', 'dst-find'); lab.append(el('span', null, `🔍 ${tr('search')}`), select('dst-sel', tr('search'), want, opts, v => { want = v; if (!v && sort === 'chance') sort = 'base'; if (v) sort = 'chance'; draw(); }, 'want')); bar.appendChild(lab);
    if (all.length > 2) { const l = el('label', 'dst-find is-sort'); l.append(el('span', null, tr('sort')), select('dst-sel', tr('sort'), sort, [...(want ? ['chance'] : []), 'base', 'new', 'name'].map(k => [k, tr(`by_${k}`)]), v => { sort = v; if (v !== 'chance') _put('dig_places_sort', v); draw(); }, 'sort')); bar.appendChild(l); }
    body.appendChild(bar);
    if (gone) { const p = el('div', 'wc-card'); p.append(el('p', 'wc-note', tr('nowhere')), btn('btn btn-secondary wc-go', `🧭 ${tr('tab_adv')}`, () => { tab = 'adv'; draw(true); })); body.appendChild(p); return; }
    const f = favs(), i = new Map(all.map((p, n) => [p.id, n])), chance = p => (found(p.table, want) || { hi: 0 }).hi;
    const cmp = { base: () => 0, chance: (a, b) => chance(b) - chance(a), new: (a, b) => (b.discoveredMs || 0) - (a.discoveredMs || 0), name: (a, b) => loc(a.names).localeCompare(loc(b.names)) }[sort] || (() => 0);
    const list = all.filter(p => !want || found(p.table, want)).sort((a, b) => f.includes(b.id) - f.includes(a.id) || cmp(a, b) || i.get(a.id) - i.get(b.id));
    const g = el('div', 'dst-grid'); list.forEach(p => g.appendChild(placeCard(p, f.includes(p.id)))); body.appendChild(g);
    for (const w of data.worlds) {
      const z = w.zones.map(x => place(x.id)).filter(p => !want || found(p.table, want)); if (!z.length) continue;
      const h = el('h3', 'dst-h is-world', tr('exclusive', { w: loc(w.names) })); h.appendChild(el('small', null, tr('daily', { u: num(w.daily.used), m: num(w.daily.max) })));
      const gw = el('div', 'dst-grid'); z.forEach(p => gw.appendChild(placeCard(p))); body.append(h, gw);
    }
    body.appendChild(el('p', 'dst-known', `${tr('count')} : ${num(data.known)}/${num(data.total)}`));
  }
  function placeCard(p, fav = false) {
    const b = btn(`dst-card${p.closed ? ' is-closed' : ''}${p.world ? ' is-world' : ''}`, null, () => { nav.push({ k: 'place', id: p.id }); msg = null; report = null; draw(true); }, `place-${p.id}`);
    const im = hide(el('span', 'dst-pic')), r = rulesOf(p), here = at(p.id), back = here.filter(d => leftOf(d.run) <= 0).length, foot = el('span', 'dst-foot');
    im.style.backgroundImage = `url("${p.thumb}")`; if (fav) im.appendChild(el('span', 'dst-star', '★'));
    b.append(im, el('strong', null, loc(p.names)));
    if (p.closed) b.appendChild(el('small', null, tr('closed')));
    else if (want) { const l = found(p.table, want), n = able(p, want).length; b.append(el('b', 'dst-chance', l.g === 'sure' ? `${tr('g_sure')} · ${qty(l.min, l.max)}` : pct(l.lo, l.hi, l.g === 'seed' ? 2 : 1)), el('small', n ? null : 'is-warn', n ? tr('mine_n', { n: num(n) }) : l.diets ? tr('need', { d: dietText(l.diets) }) : tr('mine_0'))); }
    else {
      const l = lines(p.table), own = l.filter(x => x.only || p.world), rest = l.filter(x => !own.includes(x) && x.g !== 'build'), pics = hide(el('span', 'dst-icos')), show = [...own, ...rest].slice(0, 5);
      show.forEach(x => pics.appendChild(iicon(x.item))); if (l.length > show.length) pics.appendChild(el('small', null, `+${num(l.length - show.length)}`));
      b.append(pics, el('small', null, tr('go', { t: dur(r.ms), c: r.cost })));
    }
    if (back) foot.appendChild(el('span', 'dst-tag is-ready', `🎒 ${tr('ready_n', { n: num(back) })}`));
    if (here.length - back) foot.appendChild(el('span', 'dst-tag', `🧺 ${tr('there', { n: num(here.length - back) })}`));
    if (foot.childElementCount) b.appendChild(foot);
    return b;
  }

  // ── Fiche d'un lieu ──
  /** Pourquoi ce lieu n'accepte personne maintenant (monde exclusif, fermeture) ; '' = ouvert. */
  function shut(p) {
    if (p.closed) return tr('closed');
    if (!p.world) return '';
    const d = p.world.daily; if (d.used >= d.max) return tr('daily_done', { t: dur(Math.max(0, d.resetInMs - since())) });
    return outs().some(x => x.run.placeId && worldOf(x.run.placeId) === p.world) ? tr('busy_one') : '';
  }
  /** #281 — récolte normale ou longue ; sans carriole, où en fabriquer une. */
  function kindRow(p) {
    const c = carts(p); if (!c) return [];
    const r = rulesOf(p), out = [DigCart.choice({ long: far, view: c, normal: { ms: r.ms, cost: r.cost }, extra: longRules(), set: v => { far = v; msg = null; draw(); } })];
    if (far && !DigCart.owned(c)) {
      const n = el('div', 'wc-card ct-need'), v = typeof DigVillage !== 'undefined' && DigVillage.goTo && DigVillage.isAllowed(); n.appendChild(el('p', 'wc-note', DigCart.tr('need')));
      if (v) n.appendChild(btn('btn btn-primary wc-go', DigCart.tr('to_shop'), () => { close(); DigVillage.goTo(c.buildType); }, 'saw')); out.push(n);
    }
    return out;
  }
  const canGo = (d, p) => !stateOf(d, p) && (p.world ? d.world === p.world.id : d.ordinary && !!lootOf(d, p));
  function drawPlace(s) {
    const p = place(s.id), long = isLong(p), r = long ? longRules() : rulesOf(p), none = long && !DigCart.owned(data.carts), hero = el('div', 'dst-hero'), t = el('div', 'dst-hero-txt'), no = shut(p), n = data.diglings.filter(d => canGo(d, p)).length, w = with_ && dig(with_);
    hero.style.backgroundImage = `linear-gradient(180deg, rgba(16, 20, 32, 0) 20%, rgba(16, 20, 32, 0.92) 85%), url("${p.image}")`;
    t.append(el('p', null, loc(p.descriptions)), el('b', null, [tr('go', { t: dur(r.ms), c: r.cost }), p.world ? tr('daily', { u: num(p.world.daily.used), m: num(p.world.daily.max) }) : ''].filter(Boolean).join(' · '))); hero.appendChild(t); body.appendChild(hero);
    drawReport();
    if (no) body.appendChild(el('p', 'wc-note is-warn', no));
    else if (!data.diglings.length) body.appendChild(el('p', 'wc-card xpl-none', tr('none')));
    else {
      body.append(...(p.world ? [] : DigClimate.effects(data.climate, 'harvest')), ...kindRow(p));   // #283
      const mine = w && canGo(w, p) && (!long || hasCart(w) || DigCart.free(data.carts) > 0), b = btn('btn btn-primary wc-go dst-choose', mine ? tr('send_one', { d: nameOf(w) }) : tr('choose'), () => openPick('exp', p.id, mine ? w.id : null), 'main');
      b.appendChild(el('small', null, tr('free_n', { n: num(n) }))); if (!none) body.appendChild(b);
    }
    const here = at(p.id).sort((a, b) => leftOf(a.run) - leftOf(b.run));
    if (here.length) { body.appendChild(el('h3', 'dst-h', tr('here'))); runList(here, p.id); }
    body.appendChild(el('h3', 'dst-h', tr('loot_h')));
    const all = lines(p.table, long ? r.rounds : 1), f = p.table && p.table.forage;
    if (long) body.appendChild(el('p', 'dst-hint', `🛒 ${DigCart.tr('is_on', { n: num(r.rounds) })}. ${DigCart.tr('once')}`));
    for (const g of GROUPS) {
      const l = all.filter(x => x.g === g); if (!l.length) continue;
      const box = el('section', `dst-loot is-${g}`), h = el('h4', null, tr(`g_${g}`)), note = g === 'build' ? (long ? '' : tr('n_build')) : g === 'seed' ? `${pct(f.seedChancePct, f.seedChancePct, 2)} · ${tr('n_seed')}` : g === 'plant' || g === 'hunt' ? tr('n_finds', { n: qty(f.findsMin * (long ? r.rounds : 1), f.finds * (long ? r.rounds : 1)) }) : '';
      if (note) h.appendChild(el('small', null, note)); box.appendChild(h);
      const ul = el('ul'); l.forEach(x => ul.appendChild(lootRow(p, x))); box.appendChild(ul);
      if (g === 'seed') box.appendChild(el('p', 'dst-hint', tr('seed_up')));
      const run = g === 'seed' && !p.world && data.seedSeries;   // #227 : garantie au plus tard au retour n° max
      if (run) box.appendChild(el('p', 'dst-hint dst-sure', !f.seedCounts ? tr('seed_not') : run.n + 1 >= run.max ? `🌱 ${tr('seed_next')}` : tr('seed_run', { n: num(run.n), m: num(run.max) })));
      body.appendChild(box);
    }
  }
  function lootRow(p, x) {
    const li = el('li', x.item === want ? 'is-want' : null), t = el('span', 'dst-lt'), who = el('small'), n = able(p, x.item).length;
    t.appendChild(el('b', null, iname(x.item)));
    if (x.g === 'plant' || x.g === 'hunt') who.textContent = x.diets ? dietText(x.diets) : tr('everyone');
    if (x.only) who.textContent = [tr('special'), who.textContent].filter(Boolean).join(' · ');
    if (who.textContent) t.appendChild(who);
    if (x.diets && data.diglings.length) t.appendChild(el('small', n ? 'is-ok' : 'is-warn', n ? `✓ ${tr('mine_n', { n: num(n) })}` : tr('mine_0')));
    li.append(iicon(x.item), t, el('span', 'dst-q', qty(x.min, x.max)), el('b', 'dst-p', x.g === 'sure' ? '100\u00a0%' : pct(x.lo, x.hi, x.g === 'seed' ? 2 : 1)));
    return li;
  }

  // ── Choix des Diglings ──
  /** Temps avant la guérison (#279), 0 = en forme. */
  const sickOf = d => (d.health && d.health.sick ? Math.max(0, d.health.sick.leftMs - since()) : 0);
  const restIn = (d, p) => (!p ? d.adventureInMs : p.world ? d.worldInMs || 0 : isLong(p) && d.long ? d.long.readyInMs : d.expeditionInMs);
  /** Raison d'indisponibilité pour ce départ, ou null. `p` = lieu, null = aventure. */
  function stateOf(d, p) {
    if (d.run) { const a = d.run.kind === 'adventure', l = leftOf(d.run); const o = kindOf(d.run); return l > 0 ? { i: o.i, t: `${o.s} · ${dur(l)}` } : { i: a ? '🗺️' : '🎒', t: tr(a ? 's_found' : 's_loot') }; }
    const camp = d.campMs - since(), rest = restIn(d, p) - since();
    return camp > 0 ? { i: '🎯', t: tr('camp', { t: dur(camp) }) } : d.inCave ? { i: '⚔️', t: tr('s_cave') } : sickOf(d) > 0 ? { i: '🤒', t: `${DigClimate.say('sick')} · ${dur(sickOf(d))}` } : rest > 0 ? { i: '💤', t: tr('rest', { t: dur(rest) }) } : null;
  }
  /**
   * #289 — groupe d'un geste. `rows` : Diglings affichés qui peuvent partir, dans l'ordre ; `sel` : ids déjà choisis (même hors du filtre) ; `free` : carrioles
   * rangées (Infinity en récolte normale). Rend { on : affichés déjà choisis, add : ceux qu'on peut ajouter, left : carrioles encore libres }.
   */
  function plan(rows, sel, own, free = Infinity) {
    let left = free; if (free !== Infinity) for (const id of sel) if (!own(id)) left--;
    const on = [], add = []; let n = left;
    for (const { id } of rows) { if (sel.has(id)) on.push(id); else if (own(id)) add.push(id); else if (n > 0) { add.push(id); n--; } }
    return { on, add, left };
  }
  /** Régime seul (« carnivore/insectivore ») : la clé du serveur porte aussi le bonus de graine du niveau (« herbivore/+0.25 »). */
  const dietOf = d => String(d.diet || '').replace(/\+.*$/, '').replace(/\/$/, '');
  function openPick(kind, placeId, uuid) {
    pick = { kind, placeId, sel: new Set(uuid ? [uuid] : []), q: '', type: '', diet: '', res: '', cart: '', dropped: 0, sort: want && placeId ? 'chance' : 'stamina', open: false, shown: LOT };
    nav.push({ k: 'pick', kind, id: placeId }); msg = null; report = null; draw(true);
  }
  function drawPick() {
    drawReport();   // #289 : une partie du groupe est déjà partie, le reste attend
    const { kind, placeId } = pick, p = placeId ? place(placeId) : null, many = kind === 'exp' && !p.world, item = p && want && found(p.table, want) ? want : '';
    const pool = data.diglings.filter(d => (p && p.world ? d.world === p.world.id : p ? d.ordinary : true));
    const by = new Map(pool.map(d => [d.id, d])), long = isLong(p), rounds = long ? longRules().rounds : 1, can = d => (p ? canGo(d, p) : !stateOf(d, null)), was = pick.sel.size;
    for (const id of [...pick.sel]) if (!by.has(id) || !can(by.get(id))) pick.sel.delete(id);
    /** Carrioles rangées (#281) : chaque Digling choisi sans carriole en prend une. */
    const carts_ = long ? DigCart.free(data.carts) : Infinity;
    if (long) { let over = [...pick.sel].filter(id => !hasCart(by.get(id))).length - carts_; for (const id of [...pick.sel].reverse()) if (over > 0 && !hasCart(by.get(id))) { pick.sel.delete(id); over--; } }
    if (was > pick.sel.size) pick.dropped = was - pick.sel.size;
    const wood = d => Object.values(d.bonus || {}).reduce((a, q) => a + q, 0), chance = d => { const l = item && found(lootOf(d, p), item, rounds); return l ? l.hi : 0; };
    if (p) { const l = el('p', 'dst-to', null); const im = hide(el('span', 'dst-to-pic')); im.style.backgroundImage = `url("${p.thumb}")`; l.append(im, el('b', null, loc(p.names))); if (item) l.appendChild(el('span', null, `🔍 ${item === SEEDS ? tr('g_seed') : iname(item)}`)); body.append(l, ...kindRow(p)); if (long && !DigCart.owned(data.carts)) return; if (long) body.appendChild(el('p', 'dst-hint', DigCart.tr('left', { n: num(DigCart.free(data.carts)) }))); }
    else body.append(el('p', 'wc-note', tr('adv_t')), ...DigClimate.effects(data.climate, 'discovery'));
    const tools = el('div', 'dst-tools'), panel = el('div', 'dgg-panel'), state = el('div', 'dst-state'), list = el('div', 'dst-list'), foot = el('div', 'dst-foot-bar');
    // #289 — filtres combinables : seulement ce qui départage vraiment les Diglings de ce départ ; le régime et le butin sont ceux du serveur
    const brings = new Map(), itemsOf = d => { const k = p && !p.world ? d.diet : ''; if (!brings.has(k)) brings.set(k, new Set(p ? lines(lootOf(d, p)).map(x => x.item) : [])); return brings.get(k); };
    const typesIn = new Set(pool.map(d => d.type)), dietsIn = new Set(pool.map(dietOf)), some = [...new Set(pool.flatMap(d => [...itemsOf(d)]))].filter(x => pool.some(d => !itemsOf(d).has(x)));
    const FILTERS = [
      { k: 'type', label: tr('type'), opts: data.types.filter(t => typesIn.has(t.id)).map(t => [t.id, `${t.icon || ''} ${loc(t.names)}`.trim()]), ok: (d, v) => d.type === v },
      { k: 'diet', label: tr('diet'), opts: data.diets.filter(x => dietsIn.has(x.key)).map(x => [x.key, `${x.icon || ''} ${loc(x.names)}`.trim()]), ok: (d, v) => dietOf(d) === v },
      { k: 'res', label: tr('f_res'), opts: some.map(x => [x, iname(x)]).sort((x, y) => x[1].localeCompare(y[1])), ok: (d, v) => itemsOf(d).has(v) },
      { k: 'cart', label: long ? DigCart.tr('slot') : '', opts: long && pool.some(hasCart) && !pool.every(hasCart) ? [['on', `🛒 ${tr('f_cart')}`]] : [], ok: d => hasCart(d) }
    ].filter(f => f.opts.length > 1 || f.k === 'cart' && f.opts.length || (pick[f.k] = ''));
    const hit = (d, skip = '') => { const q = norm(pick.q); return (!q || norm(nameOf(d)).includes(q) || norm(loc(d.species)).includes(q) || norm(d.no).includes(q)) && FILTERS.every(f => f.k === skip || !pick[f.k] || f.ok(d, pick[f.k])); };
    const active = () => [...(norm(pick.q) ? ['q'] : []), ...FILTERS.filter(f => pick[f.k]).map(f => f.k)];
    const sels = {}, q = el('input', 'dgg-q'), again = () => { pick.shown = LOT; paint(); };
    const more = btn('dgg-more dst-filter', '', () => { pick.open = !pick.open; paint(); if (pick.open) q.focus({ preventScroll: true }); }, 'filters');
    if (pool.length > 1) {
      q.type = 'search'; q.value = pick.q; q.placeholder = tr('name'); q.maxLength = 40; q.autocomplete = 'off'; q.setAttribute('aria-label', tr('name')); q.dataset.k = 'q'; q.addEventListener('input', () => { pick.q = q.value; again(); });
      const f = (label, value, opts, fn, k) => { const l = el('label', 'dgg-f', label), s = select('', label, value, opts, v => { fn(v); again(); }, k); l.appendChild(s); panel.appendChild(l); return s; };
      panel.id = 'dst-panel'; more.setAttribute('aria-controls', panel.id); panel.append(q);
      for (const x of FILTERS) sels[x.k] = f(x.label, pick[x.k], [['', tr('any')], ...x.opts], v => { pick[x.k] = v; }, `p${x.k}`);
      f(tr('sort'), pick.sort, [...(item ? ['chance'] : []), 'stamina', 'level', ...(p && !p.world ? ['bonus'] : []), 'name'].map(k => [k, tr(`by_${k}`)]), v => { pick.sort = v; }, 'psort');
      tools.appendChild(more);
    }
    /** Un geste ajoute (ou retire) le groupe affiché, jamais ce que le filtre cache. */
    const all = btn('btn btn-secondary dst-all', '', () => { const g = group(); if (g.add.length) for (const id of g.add) pick.sel.add(id); else for (const id of g.on) pick.sel.delete(id); pick.dropped = 0; paint(); }, 'all'); if (many) tools.appendChild(all);
    if (tools.childElementCount) body.append(tools, panel);
    body.append(state, list, foot);
    const cmp = { chance: (a, b) => chance(b) - chance(a), stamina: (a, b) => b.stamina - a.stamina, level: (a, b) => b.level - a.level, bonus: (a, b) => wood(b) - wood(a), name: () => 0 };
    const shown = () => pool.filter(d => hit(d)).map(d => [d, !!stateOf(d, p)]).sort((a, b) => a[1] - b[1] || cmp[pick.sort](a[0], b[0]) || nameOf(a[0]).localeCompare(nameOf(b[0])) || a[0].no.localeCompare(b[0].no, 'en', { numeric: true })).map(x => x[0]);
    const group = (rows = shown()) => plan(rows.filter(can), pick.sel, id => hasCart(by.get(id)), carts_);
    let left = Infinity;   // carrioles rangées encore libres pour cette sélection
    function paint() {
      const rows = shown(), k = document.activeElement && list.contains(document.activeElement) ? document.activeElement.dataset.k : null, g = group(rows), on = active(); left = g.left; list.replaceChildren();
      if (!rows.length) list.appendChild(el('p', 'wc-note', tr('nobody')));
      for (const d of rows.slice(0, pick.shown)) list.appendChild(row(d));
      if (rows.length > pick.shown) list.appendChild(btn('btn dst-more', tr('more', { n: num(rows.length - pick.shown) }), () => { pick.shown += LOT; paint(); }));
      if (k) { const b = [...list.children].find(x => x.dataset.k === k); if (b) b.focus({ preventScroll: true }); }
      const n = num(g.on.length + g.add.length), off = !g.add.length && g.on.length; all.disabled = !g.on.length && !g.add.length;
      all.textContent = on.length ? tr(off ? 'sel_not' : 'sel_f', { n }) : off ? tr('clear') : tr('sel_all', { n });
      panel.hidden = !pick.open; more.textContent = `${tr('filter')}${on.length ? ` · ${num(on.length)}` : ''} ${pick.open ? '▴' : '▾'}`; more.classList.toggle('is-on', !!on.length); more.setAttribute('aria-expanded', String(pick.open));
      for (const f of FILTERS) if (sels[f.k]) { const free = pool.filter(d => hit(d, f.k) && can(d)); f.opts.forEach(([v, t], i) => { sels[f.k].options[i + 1].textContent = `${t} (${num(free.filter(d => f.ok(d, v)).length)})`; }); }
      bar(rows, g, on, off); footer(pick.sel.size - g.on.length);
    }
    /** Compteurs, filtres actifs (un tap les retire) et « Tout désélectionner », toujours à portée. */
    function bar(rows, g, on, off) {
      const at_ = state.contains(document.activeElement); state.replaceChildren(); if (pool.length < 2) return;
      const l = el('p', 'dst-count-line', null); l.appendChild(el('span', null, tr(on.length ? 'cnt_f' : 'cnt', { s: num(pick.sel.size), m: num(g.on.length + g.add.length), t: num(rows.length) }))); l.firstChild.setAttribute('role', 'status');
      if (many && pick.sel.size && !(off && !on.length)) l.appendChild(btn('dgg-link', tr('clear'), () => { pick.sel.clear(); pick.dropped = 0; paint(); }, 'clear'));
      state.appendChild(l);
      if (on.length) {
        const c = el('div', 'dst-on'); for (const k of on) { const f = FILTERS.find(x => x.k === k), t = f ? f.opts.find(x => x[0] === pick[k])[1] : `« ${pick.q.trim()} »`, b = btn('dst-on-b', `${t} ✕`, () => { pick[k] = ''; if (f) sels[k].value = ''; else q.value = ''; again(); }, `on-${k}`); b.setAttribute('aria-label', tr('f_del', { f: t })); c.appendChild(b); }
        state.appendChild(c);
      }
      if (pick.dropped) { const w = el('p', 'dst-hint is-warn', tr('dropped', { n: num(pick.dropped) })); w.setAttribute('role', 'status'); state.appendChild(w); }
      if (at_) (all.isConnected && !all.disabled ? all : more).focus({ preventScroll: true });
    }
    const msOf = d => (!p ? d.advMs : p.world ? rulesOf(p).ms : long && d.long ? d.long.durationMs : d.tripMs);
    /** #283 — effet du climat (%) sur la durée de CE départ, et durée sans lui. */
    const fxOf = d => (!p ? d.advPct : p.world ? 0 : (long && d.long ? d.long.weatherPct : d.weatherPct)) || 0, plainOf = d => (!p ? data.rules.adventureMs : p.world ? 0 : long && d.long ? d.long.plainMs : d.plainMs);
    function row(d) {
      const on = pick.sel.has(d.id), no = stateOf(d, p) || (!on && !hasCart(d) && left <= 0 ? { i: '🛒', t: DigCart.tr('no_cart'), cart: true } : null), b = btn(`dst-dig${on ? ' is-on' : ''}${no ? ' is-off' : ''}`, null, () => {
        if (on) pick.sel.delete(d.id); else { if (!many) pick.sel.clear(); pick.sel.add(d.id); }
        pick.dropped = 0; paint();
      }, `dig-${d.id}`), t = el('span', 'dst-dig-txt'), type = data.types.find(x => x.id === d.type), info = [tr('level', { n: num(d.level) }), type && type.icon, loc(d.dietNames), `⚡${num(d.stamina)}`].filter(Boolean).join(' · ');
      b.disabled = !!no; b.setAttribute('aria-pressed', String(on));
      t.append(el('b', null, nameOf(d)), el('small', null, `${d.no} · ${info}`));
      if (no) { const s = el('small', 'dst-no', `${no.i} ${no.t}`); if (!no.cart) s.dataset.why = d.id; t.appendChild(s); }
      else if (p) {
        const l = item && found(lootOf(d, p), item, rounds), x = p.world ? [] : Object.entries(d.bonus || {}).map(([i, q]) => `+${num(q * rounds)} ${iname(i).toLowerCase()}`);
        t.appendChild(el('small', 'dst-yes', [exact(msOf(d)), ...x].join(' · ')));
        if (!p.world && d.gear && data.bags) { const g = hide(el('span', 'dst-bags')); for (const b of d.gear.bags) g.appendChild(DigBags.pic(DigBags.find(data.bags, b.item), 'bg-mini')); g.appendChild(el('small', null, tr('load', { n: num(d.gear.load) }))); t.appendChild(g); }   // #256
        if (item) t.appendChild(el('small', l ? 'dst-chance' : 'dst-no', l ? (l.g === 'sure' ? tr('g_sure') : pct(l.lo, l.hi, l.g === 'seed' ? 2 : 1)) : '0\u00a0%'));
      }
      if (!no && fxOf(d)) { if (!p) t.appendChild(el('small', 'dst-yes', exact(msOf(d)))); t.appendChild(DigClimate.day(fxOf(d))); }
      if (!no && !(p && p.world) && d.health && d.health.pct > 0) t.appendChild(el('small', 'clm-risk', `🤒 ${DigClimate.say('pick', { p: DigClimate.pct(d.health.pct) })}`));   // #279
      b.append(pic(d, 'dst-dig-pic'), t, hide(el('span', 'dst-check', on ? '✓' : ''))); return b;
    }
    /** Ce que la sélection peut rapporter, puis la confirmation : rien ne part sans ce bouton. */
    function footer(out = 0) {
      foot.replaceChildren(); const sel = [...pick.sel].map(dig).filter(Boolean); foot.hidden = !sel.length; if (!sel.length) return;
      const n = sel.length;
      if (out > 0) { const w = el('p', 'dst-out', null); w.append(el('span', null, tr('out', { n: num(out) })), btn('dgg-link', tr('out_del'), () => { for (const id of [...pick.sel]) if (!hit(by.get(id))) pick.sel.delete(id); paint(); }, 'out')); foot.appendChild(w); }   // #289
      if (p) foot.appendChild(expected(sel, p, rounds));
      if (!(p && p.world)) { const w = DigClimate.pickNote(sel.map(d => d.health), data.climate); if (w) foot.appendChild(w); }   // #279 : risque réel, avant l'envoi
      const wx = n === 1 ? DigClimate.time(data.climate, msOf(sel[0]), plainOf(sel[0])) : DigClimate.many(data.climate, sel.map(fxOf)); if (wx) foot.appendChild(wx);
      const ms = sel.map(msOf), lo = Math.min(...ms), hi = Math.max(...ms), v = { n: num(n), t: lo === hi ? exact(lo) : `${exact(lo)} – ${exact(hi)}`, c: p ? (long ? longRules().cost : rulesOf(p).cost) : data.rules.adventureCost };
      const b = btn('btn btn-primary wc-go', tr(n > 1 ? 'confirm_n' : 'confirm', v), send, 'send'); b.disabled = busy; foot.appendChild(b);
    }
    paint();
  }
  /** Butin possible d'une sélection : garanties additionnées (bonus compris), chance réunie d'en rapporter au moins un. */
  function expected(sel, p, rounds = 1) {
    const box = el('details', 'dst-exp'), sum = new Map(), n = sel.length; box.open = pick.exp ?? innerHeight >= 760;   // #289 : replié sur petit écran, le butin garanti reste dans le titre
    box.addEventListener('toggle', () => { if (pick) pick.exp = box.open; });
    for (const d of sel) for (const x of lines(lootOf(d, p), rounds)) { const s = sum.get(x.item) || { g: x.g, item: x.item, min: 0, max: 0, miss: 1 }, plus = p.world ? 0 : ((d.bonus || {})[x.item] || 0) * rounds; if (x.g === 'sure') { s.min += x.min + plus; s.max += x.max + plus; } else if (rounds > 1) { s.min = s.max ? Math.min(s.min, x.min) : x.min; s.max += x.max; } s.miss *= 1 - x.lo / 100; sum.set(x.item, s); }
    const ul = el('ul', 'dst-chips'); for (const s of [...sum.values()].sort((a, b) => GROUPS.indexOf(a.g) - GROUPS.indexOf(b.g))) { const li = el('li', `is-${s.g}`); li.append(iicon(s.item), el('span', null, `${iname(s.item)} `), el('b', null, s.g === 'sure' ? qty(s.min, s.max) : `${rounds > 1 && s.g !== 'seed' ? `${qty(s.min, s.max)} · ` : ''}${pct(100 * (1 - s.miss), undefined, s.g === 'seed' ? 2 : 1)}`)); ul.appendChild(li); }
    const title = el('summary', null, n > 1 ? tr('maybe_n', { n: num(n) }) : tr('maybe')), brief = el('span', 'dst-brief'); for (const s of sum.values()) if (s.g === 'sure') brief.append(iicon(s.item), el('b', null, qty(s.min, s.max))); title.appendChild(hide(brief)); box.append(title, ul);
    const f = n === 1 && (lootOf(sel[0], p) || {}).forage, xp = sel.reduce((a, d) => a + (p.world ? d.worldXp || 0 : (rounds > 1 && d.long ? d.long.xp : d.xp) || 0), 0);
    if (f && f.seedBonus && f.seeds.length) box.appendChild(el('p', 'dst-hint', tr('seed_why', { b: num(f.seedChancePct - f.seedBonus, 2), l: num(f.seedBonus, 2) })));
    if (xp) box.appendChild(el('p', 'dst-hint', `+${num(xp)} XP`));
    if (rounds > 1) { const l = el('p', 'dst-hint dst-bag'); l.append(DigBags.pic(data.carts.items[0], 'bg-mini'), el('span', null, `${DigCart.tr('is_on', { n: num(rounds) })}. ${DigCart.tr('once')}`)); box.appendChild(l); }   // #281
    const packs = p.world || !data.bags ? [] : sel.flatMap(d => (d.gear ? d.gear.bags.map(b => ({ d, b, it: DigBags.find(data.bags, b.item) })) : [])).filter(x => x.it);   // #256 : effet visé, et s'il peut servir dans ce lieu pour ce Digling
    if (n > 1 && packs.length) box.appendChild(el('p', 'dst-hint', tr('bags_n', { n: num(packs.length) })));
    else for (const { d, b, it } of packs) if (it.target !== 'wood') { const ok = b.items.some(i => found(lootOf(d, p), i)), l = el('p', `dst-hint dst-bag${ok ? '' : ' is-off'}`); l.append(DigBags.pic(it, 'bg-mini'), el('span', null, `${loc(it.names)} : ${ok ? loc(it.effect) : tr('bag_no')}`)); box.appendChild(l); }
    return box;
  }

  // ── Aventures ──
  function drawAdventure() {
    const c = el('section', `xpl-hero${data.blocked ? ' is-off' : ''}`), t = el('div', 'xpl-hero-txt'), r = data.rules, w = with_ && dig(with_), out = outs().filter(d => d.run.kind === 'adventure').sort((a, b) => leftOf(a.run) - leftOf(b.run));
    c.style.backgroundImage = `linear-gradient(180deg, rgba(16, 20, 32, 0) 15%, rgba(16, 20, 32, 0.78) 50%, rgba(16, 20, 32, 0.94)), url("${data.unknown.image}")`;
    t.append(el('h3', null, tr('adv')), el('p', null, tr(data.blocked || 'adv_t')));
    if (!data.blocked && data.diglings.length) { const mine = w && !stateOf(w, null), b = btn('btn btn-primary wc-go xpl-go', mine ? tr('send_one', { d: nameOf(w) }) : tr('choose'), () => openPick('adv', null, mine ? w.id : null), 'main'); b.appendChild(el('small', null, tr('go', { t: dur(r.adventureMs), c: r.adventureCost }))); t.appendChild(b); }
    c.appendChild(t); body.appendChild(c);
    if (out.length) runList(out);
    const g = el('div', 'xpl-grid'); body.append(el('p', 'dst-known', `${tr('count')} : ${num(data.known)}/${num(data.total)}`), g);
    for (const p of data.places) { const b = btn('xpl-tilep', null, () => { tab = 'exp'; nav = [{ k: 'place', id: p.id }]; draw(true); }, `known-${p.id}`); b.style.backgroundImage = `linear-gradient(180deg, transparent 40%, rgba(12, 15, 25, 0.9)), url("${p.thumb}")`; b.appendChild(el('span', null, loc(p.names))); g.appendChild(b); }
    for (let i = data.known; i < data.total; i++) { const q = el('span', 'xpl-tilep is-unknown', '?'); q.setAttribute('role', 'img'); q.setAttribute('aria-label', tr('mystery')); g.appendChild(q); }
  }

  // ── Sorties en cours ──
  function drawRuns() {
    const l = outs().sort((a, b) => leftOf(a.run) - leftOf(b.run));
    if (l.length) runList(l); else if (data.diglings.length) body.appendChild(el('p', 'wc-note', tr('no_runs')));
  }
  let runsShown = LOT;
  function runList(list, zoneId = null) {
    const due = list.filter(d => d.run.kind !== 'adventure' && leftOf(d.run) <= 0).length, ul = el('ul', 'dst-runs');
    if (due > 1) body.appendChild(btn('btn btn-primary wc-go', `🎒 ${tr('claim_all', { n: num(due) })}`, () => claimAll(zoneId), 'claim-all'));
    for (const d of list.slice(0, runsShown)) {
      const adv = d.run.kind === 'adventure', p = _runPlace(d.run), li = el('li', `is-${adv ? 'adv' : 'exp'}`), b = btn('dst-run', null, () => { nav.push({ k: 'run', id: d.id }); msg = null; report = null; draw(true); }, `run-${d.id}`), t = el('span', 'dst-dig-txt'), bar = el('span', 'cr-bar');
      bar.appendChild(el('span')); hide(bar);
      const s = el('small'); s.dataset.run = d.run.uuid; t.append(el('b', null, nameOf(d)), el('small', 'dst-kind', `${kindOf(d.run).i} ${kindOf(d.run).s} · ${adv ? tr('k_new') : p ? loc(p.names) : ''}`), s, bar); b.append(pic(d, 'dst-dig-pic'), t); li.appendChild(b);
      if (leftOf(d.run) <= 0) { const g = btn('btn btn-primary dst-claim', tr(adv ? 'discover' : 'claim_s'), () => claim(d), `claim-${d.id}`); g.setAttribute('aria-label', `${g.textContent} — ${nameOf(d)}`); li.appendChild(g); }
      ul.appendChild(li); live(s, d.run);
    }
    body.appendChild(ul);
    if (list.length > runsShown) body.appendChild(btn('btn dst-more', tr('more', { n: num(list.length - runsShown) }), () => { runsShown += LOT; draw(); }));
  }
  function live(s, run) {
    const l = leftOf(run), adv = run.kind === 'adventure'; s.textContent = l > 0 ? tr('left', { t: dur(l) }) : tr(adv ? 's_found' : 's_loot'); s.classList.toggle('dst-ready', l <= 0);
    const f = s.parentNode && s.parentNode.querySelector('.cr-bar > span'); if (f) f.style.width = `${(Math.min(1, 1 - l / Math.max(1, run.durationMs)) * 100).toFixed(1)}%`;
  }
  /** Lieu d'une sortie : connu, ou décrit par le serveur (monde exclusif, #229) ; null = aventure. */
  const _runPlace = run => (run.placeId ? place(run.placeId) || run.place || null : null);
  function drawRun(s) {
    const d = dig(s.id), run = d && d.run; if (!run) { nav.pop(); draw(true); return; }
    const left = leftOf(run), p = _runPlace(run), c = el('section', 'wc-card xpl-run'), adv = run.kind === 'adventure', kind = el('p', `xpl-kind is-${adv ? 'adv' : 'exp'}`);
    c.dataset.run = run.uuid;
    const sc = DigCreatures.scene(p || data.unknown, { variant: d.variant, resonance: d.resonance, species: { image: d.image, icon: d.icon, facing: d.facing } }), row = el('div', 'crx-row'), bar = el('div', 'cr-bar crx-bar');
    row.append(el('span', 'crx-state'), el('span', 'crx-left')); bar.appendChild(el('span'));
    kind.append(el('b', null, `${kindOf(run).i} ${kindOf(run).k}`), el('span', null, adv ? tr('k_new') : p ? loc(p.names) : ''));   // #252 : le lieu d'une aventure reste inconnu
    c.append(kind, sc, row, bar);
    if (left <= 0) c.appendChild(btn('btn btn-primary wc-go', tr(adv ? 'discover' : 'claim'), () => claim(d), 'main'));
    body.appendChild(c); stage(c, run);
  }
  function stage(c, run) {
    const left = leftOf(run), f = Math.min(1, 1 - left / Math.max(1, run.durationMs)), ph = DigCreatures.sceneAt(c.querySelector('.crx-scene'), f), p = _runPlace(run);
    c.querySelector('.crx-state').textContent = ph === 'back' ? tr(run.kind === 'adventure' ? 's_found' : 's_loot') : tr(`${p ? 'e' : 'w'}_${{ depart: 'out', explore: 'there', return: 'home' }[ph]}`, { p: p ? loc(p.names) : '' });
    c.querySelector('.crx-left').textContent = left > 0 ? tr('left', { t: dur(left) }) : '';
    c.querySelector('.crx-bar > span').style.width = `${(f * 100).toFixed(2)}%`;
  }
  /** Chaque seconde : comptes à rebours ; à un retour ou à une fin de repos, UNE relecture du serveur (sans déranger une saisie). */
  function tick() {
    if (!root || busy || !data) return;
    const s = top(), waits = s && s.k === 'pick' ? data.diglings.filter(d => !d.run).flatMap(d => [d.campMs, d.health && d.health.sick ? d.health.sick.leftMs : 0, restIn(d, s.id ? place(s.id) : null)]).filter(x => x > 0) : [];
    const due = (data.climate && DigClimate.changesIn(data.climate) <= 0) || outs().some(d => d.run.leftMs > 0 && leftOf(d.run) <= 0) || waits.some(x => x - since() <= 0), a = document.activeElement;
    if (due && !(a && /^(INPUT|SELECT)$/.test(a.tagName) && body.contains(a))) { clearInterval(clock); load(); return; }
    const runs = new Map(outs().map(d => [d.run.uuid, d.run]));
    body.querySelectorAll('small[data-run]').forEach(n => { const r = runs.get(n.dataset.run); if (r) live(n, r); });
    body.querySelectorAll('[data-why]').forEach(n => { const d = dig(n.dataset.why), no = d && stateOf(d, s && s.id ? place(s.id) : null); if (no) n.textContent = `${no.i} ${no.t}`; });
    const c = body.querySelector('.xpl-run'), run = c && runs.get(c.dataset.run); if (run) stage(c, run);
  }

  /** Entrée des pages Diglings et Maison ; `s` = résumé du serveur, null si fermé pour ce compte. */
  function tile(s, done) {
    if (!s) return null;
    const b = btn(`xpl-tile${s.found || s.back ? ' has-news' : ''}`, null, () => open(done));
    b.dataset.discNode = 'cre:adventures';   // #164
    b.style.backgroundImage = `linear-gradient(90deg, rgba(16, 20, 32, 0.92) 30%, rgba(16, 20, 32, 0.25)), url("${s.image}")`;
    const t = el('span', 'xpl-tile-txt'), title = el('b', null, tr('title')), k = s.found ? 't_found' : s.back ? 't_back' : s.away ? 't_away' : s.blocked ? s.blocked : 't_open';
    t.append(title, el('small', null, tr('places', { k: s.known, n: s.total })), el('small', 'xpl-tile-state', tr(k, { t: dur(s.nextMs || 0) })));
    b.append(t, el('span', 'xpl-tile-chev', '›')); return b;
  }
  /** Raccourci de la fiche d'un Digling. */
  function shortcut(s, uuid, done) { return s ? btn('btn btn-secondary xpl-short', `🧭 ${tr('adv')}`, () => open(done, uuid, { tab: 'adv' })) : null; }
  return { open, close, tile, shortcut, plan, dietOf, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigAdventures;
