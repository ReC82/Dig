/**
 * activityTrials.js — essais rapides de la sacoche (#213), du camp d'entraînement (#214) et des cultures (#171/#172), en moins d'une minute (#219),
 * du carnivore de Glace (#224), et des extensions de parcelles simultanées (#233).
 * Une scène (Digling prêté ou parcelle) et une seule action à la fois ; tout l'état vient du serveur (/api/quick-trial/<essai>), sur un stock
 * d'essai. Fenêtre, réseau, compte à rebours : quickTrial.js. Styles : forge-yield.css (.fyd-*).
 */
const DigActivityTrials = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { orchard: 'Verger : essai rapide', o_none: 'Parcelle libre', o_soil: 'Terrain prêt', o_young: 'Jeune plante', o_adult: 'Plante adulte', o_ripe: 'Fruits mûrs !', o_n: 'Récoltes : {n} / {m}', o_s1: '1. Le terrain', o_s2: '2. La graine', o_s3: '3. L\'eau', o_s4: '4. Les fruits', o_prep: 'Préparer le terrain', o_prep_w: 'Préparation : {t}', o_plant: 'Planter', o_water: 'Arroser', o_grow_w: 'Pousse : {t}', o_fruit_w: 'Fruits en pousse : {t}', o_take: 'Récolter les fruits', o_stay: 'La plante est toujours là : elle refera des fruits, sans nouvelle graine ni nouvelle eau.', o_drop: 'En vrai, la graine se trouve en minant à la main dès {d} m : {p} % de chance par bloc ordinaire.',
      climate: 'Climats et Pharmacie : essai rapide', k_s1: '1. Un remède d\'avance', k_s2: '2. Une récolte par mauvais temps', k_s3: '3. Soigner ou attendre', k_go: 'Préparer', k_brew: 'Préparation : {t}', k_take: 'Récupérer le remède', k_send: 'Envoyer les deux', k_away: 'Récolte : {t}', k_back: 'Voir le retour', k_heal: 'Donner le remède', k_wait: 'Guérison sans remède : {t}', k_real: 'En vrai, il guérit tout seul en {t}. Ici, la maladie est imposée : le vrai risque est affiché ci-dessus.', k_pct: 'risque {p} %', k_res: 'résistance {n}', k_sick: 'Malade : {i}', k_ok: 'En forme', k_remedy: 'Guéri par le remède !', k_self: 'Guéri tout seul, sans rien dépenser.', k_kept: 'Le butin est arrivé en entier.', k_night: 'Passer minuit', k_day: 'Nouveau jour, nouveau climat : c\'est un autre type qui est fragile.',
      compost: 'Composteur : essai rapide', c_empty: 'Composteur vide', c_rot: 'Fermentation : {t}', c_ready: 'Engrais prêt', c_stock: 'Engrais : {n}', c_s1: '1. Le compost', c_s2: '2. Deux champs identiques', c_s3: '3. L\'engrais', c_go: 'Composter', c_take: 'Récupérer l\'engrais', c_sow: 'Semer et arroser les deux', c_use: 'Mettre l\'engrais sur le champ de gauche', c_more: 'Encore un engrais à gauche', c_n: '🌱 {n} engrais : −{p} % en tout', c_with: 'Avec engrais', c_without: 'Sans engrais', c_left: 'Pousse : {t}', c_ripe: 'Mûr !', c_got: '+{n} récoltés', c_eff: '−{p} % du temps restant, à chaque engrais', c_real: 'En vrai, posé juste après l\'arrosage : {a} → {b}', c_done: 'Le champ avec engrais a mûri plus tôt, avec la même règle de récolte.', c_done0: 'Les deux champs ont mûri ensemble : l\'engrais n\'a pas été posé.',
      well: 'Puits évolutif : essai rapide', we_lvl: 'Puits niveau {n}', we_qty: '🪣 Seaux par collecte\u00a0: {n}', we_col: 'La collecte', we_lower: 'Descendre ×{n}', we_raise: 'Récupérer ×{n}', we_fill: 'Remplissage ×{n} : {t}', we_up: 'L\'amélioration', we_next: 'Seaux par collecte\u00a0: {n}\u00a0→\u00a0{m}', we_up_go: 'Améliorer au niveau {n}', we_work: 'Travaux : {t}', we_got: 'Eau récoltée : +{n}', we_done: 'Le puits remonte {n} seaux à la fois\u00a0!', we_kept: 'Cette collecte garde sa quantité (×{n}), même si les travaux finissent avant.',
      seeds: 'Graine garantie : essai rapide', sd_trip: 'Récolte', sd_n: 'Retours sans graine : {n}\u00a0/\u00a0{m}', sd_send: 'Envoyer {n} Diglings', sd_why: '{p} % de chance de graine à chaque retour. Ici, la malchance est préparée.', sd_take: 'Récupérer les {n} retours', sd_got: 'Graine garantie au {n}e retour\u00a0!', sd_real: 'En vrai, une graine trouvée plus tôt remet le compteur à zéro.',
      places: 'Choisir une destination : essai rapide', dst_who: '1. Le Digling', dst_where: '2. Le lieu', dst_go: 'Envoyer · {p}', dst_mystery: 'Digling mystère · {t}', dst_backs: 'Retours', dst_from: 'Retour de {p}',
      parcels: 'Plusieurs extensions : essai rapide', l_pick: 'Choisis une parcelle', l_ext: 'Extension {n}', l_go: 'Aménager cette parcelle', l_count: 'Aménagements en cours : {n}/{m}', l_full: 'Tous les emplacements de travaux sont occupés.', l_house: 'Maison niveau {n}', l_up: 'Extensions en même temps\u00a0:\u00a0{n}\u00a0→\u00a0{m}', l_up_go: 'Améliorer la maison au niveau {n}', l_up_wait: 'Niveau {n} dans {t}', l_lack: 'Pas assez de ressources pour une extension de plus.', l_done: 'Tes {n} parcelles sont prêtes !', l_free: 'Parcelle à aménager', l_work: 'Parcelle en travaux', l_own: 'Ton terrain',
      world: 'Digling de Noël : essai rapide', s_ord: 'Récolte ordinaire', s_special: 'Monde exclusif · {a} / {b}', special_go: 'Partir : {p}', full: 'Limite du jour atteinte : reviens demain. Les récoltes ordinaires restent ouvertes.', w_done: 'Limite du jour atteinte, et il repart quand même !', w_xp: '+{n} XP',
      potion: 'Potions de Rage : essai rapide', s_potion: '{n}. {item}', p_go: 'Préparer la potion', p_work: 'En préparation : {t}', p_take: 'Récupérer la potion', p_effect: '🔥 Rage de {s} s', p_none: 'Prête à préparer', p_got: '+1 {item} !', p_all: 'Les trois potions sont prêtes !',
      farm: 'Ferme : essai rapide', s_farm: '1. La Ferme', s_farm_up: '2. L\'amélioration', s_sow: '3. La culture', f_build: 'Construire la Ferme', f_up: 'Améliorer au niveau {n}', f_work: 'Travaux : {t}', f_lvl: 'Ferme niveau {n}', f_none: 'Pas encore de Ferme', f_pct: '🌱 {p} % de chance de graine', f_sow: 'Planter et arroser', f_sure: 'Graine assurée dans cet essai. En vrai\u00a0: {p}\u00a0% de chance, contre {b}\u00a0% sans Ferme.',
      replant: 'Replanter la graine', seed_sure: 'Graine assurée dans cet essai. En vrai : {p} % de chance.', adventure: 'Découverte de lieux : essai rapide', s_adv: '1. La découverte', s_exp: '2. La récolte', s_brew: '3. L\'alchimie', unknown: 'Lieu inconnu', adv_go: 'Découvrir un lieu', adv_away: 'En découverte : {t}', adv_found: 'Révéler le lieu', brew_go: 'Fabriquer le catalyseur', brewed: '+1 {item}, fait avec ta récolte !',
      hidden: 'Œufs cachés : essai rapide', s_mine: '1. La mine', mine_go: 'Casser {n} blocs ordinaires', mined: 'Blocs cassés : {n} / {g}', odds: '1 chance sur {k} par bloc, œuf garanti au bloc {g}', no_egg: 'Pas encore d\'œuf. Continue !', got_egg: 'Un œuf caché, trouvé au bloc {n} !',
      hunt: 'Carnivore de Glace : essai rapide', s_egg: '1. L\'œuf', s_hunt: '2. La chasse', egg: 'Œuf · {t}', mystery: 'Digling mystère', prey: 'Peut rapporter', brood: 'Couver l\'œuf', brooding: 'Au chaud : {t}', hatch: 'Faire éclore l\'œuf', again: 'Repartir récolter', back: 'Retour de récolte !', bag: 'Rapporté en {n} sorties',
      satchel: 'Sacoche : essai rapide', camp: 'Camp : essai rapide', crops: 'Cultures : essai rapide', 
      lent: '{name}, Digling prêté', lvl: 'Niveau {l}', xp: '{a} / {b} XP', worn: 'Sacoche mise', bare: 'Sans sacoche', water: 'Eau {a} / {b}', field: 'Champ vide', field_kept: 'Le champ reste en place pour la prochaine graine.', field_clear: 'Réaffecter le terrain', empty: 'Parcelle libre', sown: 'Graine semée', growing: 'En pleine pousse', ripe: 'Mûr !',
      s_craft: '1. La sacoche', s_equip: '2. Le Digling', s_trip: '3. La récolte', s_site: '1. Le chantier', s_train: '2. La séance', s_seed: '1. La graine', s_well: '2. Le puits', s_water: '3. L\'arrosage', s_ripe: '4. La récolte',
      craft: 'Fabriquer', crafting: 'Fabrication : {t}', take: 'Récupérer la sacoche', equip: 'Mettre la sacoche', go: 'Partir récolter', away: 'En récolte : {t}', loot: 'Récupérer le butin', build: 'Construire le camp', building: 'Chantier : {t}', train: 'Entraîner (+{n} XP)', training: 'Entraînement : {t}', gain: 'Récupérer +{n} XP', up: 'Niveau {l} atteint !',
      plant: 'Planter', lower: 'Descendre le seau', filling: 'Le seau se remplit : {t}', raise: 'Remonter le seau', pour: 'Arroser', grow: 'Pousse : {t}', harvest: 'Récolter', got: '+{n} {item} !', by_satchel: 'Dont +{n} {item} grâce à la sacoche', by_level: 'Dont +{n} {item} grâce au niveau {l}' },
    en: { orchard: 'Orchard: quick trial', o_none: 'Free plot', o_soil: 'Land ready', o_young: 'Young plant', o_adult: 'Adult plant', o_ripe: 'Ripe fruit!', o_n: 'Harvests: {n} / {m}', o_s1: '1. The land', o_s2: '2. The seed', o_s3: '3. The water', o_s4: '4. The fruit', o_prep: 'Prepare the land', o_prep_w: 'Preparing: {t}', o_plant: 'Plant', o_water: 'Water', o_grow_w: 'Growing: {t}', o_fruit_w: 'Fruit growing: {t}', o_take: 'Harvest the fruit', o_stay: 'The plant is still there: it will bear fruit again, with no new seed or water.', o_drop: 'For real, you find the seed by mining by hand from {d} m down: {p}% chance per ordinary block.',
      climate: 'Climates and Pharmacy: quick trial', k_s1: '1. A remedy in advance', k_s2: '2. Gathering in bad weather', k_s3: '3. Heal or wait', k_go: 'Prepare', k_brew: 'Preparing: {t}', k_take: 'Collect the remedy', k_send: 'Send both', k_away: 'Gathering: {t}', k_back: 'See the return', k_heal: 'Give the remedy', k_wait: 'Recovers without a remedy in {t}', k_real: 'For real, it recovers on its own in {t}. Here the illness is forced: the real risk is shown above.', k_pct: '{p}% risk', k_res: 'resistance {n}', k_sick: 'Sick: {i}', k_ok: 'Fine', k_remedy: 'Healed by the remedy!', k_self: 'Recovered on its own, at no cost.', k_kept: 'The loot arrived in full.', k_night: 'Go past midnight', k_day: 'New day, new climate: another type is fragile now.',
      compost: 'Compost bin: quick trial', c_empty: 'Empty compost bin', c_rot: 'Composting: {t}', c_ready: 'Fertiliser ready', c_stock: 'Fertiliser: {n}', c_s1: '1. The compost', c_s2: '2. Two identical fields', c_s3: '3. The fertiliser', c_go: 'Compost', c_take: 'Collect the fertiliser', c_sow: 'Sow and water both', c_use: 'Use the fertiliser on the left field', c_more: 'One more on the left field', c_n: '🌱 {n} fertiliser: −{p}% in total', c_with: 'With fertiliser', c_without: 'Without fertiliser', c_left: 'Growing: {t}', c_ripe: 'Ripe!', c_got: '+{n} harvested', c_eff: '−{p}% of the remaining time, with each fertiliser', c_real: 'For real, used right after watering: {a} → {b}', c_done: 'The field with fertiliser ripened sooner, with the same harvest rule.', c_done0: 'Both fields ripened together: the fertiliser was not used.',
      well: 'Upgradable well: quick trial', we_lvl: 'Well level {n}', we_qty: '🪣 Buckets per collection: {n}', we_col: 'The collection', we_lower: 'Lower ×{n}', we_raise: 'Collect ×{n}', we_fill: 'Filling ×{n}: {t}', we_up: 'The upgrade', we_next: 'Buckets per collection: {n}\u00a0→\u00a0{m}', we_up_go: 'Upgrade to level {n}', we_work: 'Works: {t}', we_got: 'Water collected: +{n}', we_done: 'The well pulls up {n} buckets at once!', we_kept: 'This collection keeps its amount (×{n}), even if the works end first.',
      seeds: 'Guaranteed seed: quick trial', sd_trip: 'Gathering', sd_n: 'Returns without a seed: {n}\u00a0/\u00a0{m}', sd_send: 'Send {n} Diglings', sd_why: '{p}% seed chance on each return. Here, the bad luck is set up.', sd_take: 'Collect the {n} returns', sd_got: 'Guaranteed seed on return {n}!', sd_real: 'In the real game, a seed found earlier resets the counter.',
      places: 'Choosing a destination: quick trial', dst_who: '1. The Digling', dst_where: '2. The place', dst_go: 'Send · {p}', dst_mystery: 'Mystery Digling · {t}', dst_backs: 'Returns', dst_from: 'Back from {p}',
      parcels: 'Several extensions: quick trial', l_pick: 'Choose a plot', l_ext: 'Extension {n}', l_go: 'Prepare this plot', l_count: 'Plots under works: {n}/{m}', l_full: 'All work slots are taken.', l_house: 'House level {n}', l_up: 'Extensions at once:\u00a0{n}\u00a0→\u00a0{m}', l_up_go: 'Upgrade the house to level {n}', l_up_wait: 'Level {n} in {t}', l_lack: 'Not enough resources for one more extension.', l_done: 'Your {n} plots are ready!', l_free: 'Plot to prepare', l_work: 'Plot under works', l_own: 'Your land',
      world: 'Christmas Digling: quick trial', s_ord: 'Ordinary gathering', s_special: 'Exclusive world · {a} / {b}', special_go: 'Go: {p}', full: 'Daily limit reached: come back tomorrow. Ordinary gathering trips stay open.', w_done: 'Daily limit reached, and it still sets off!', w_xp: '+{n} XP',
      potion: 'Rage potions: quick trial', s_potion: '{n}. {item}', p_go: 'Brew the potion', p_work: 'Brewing: {t}', p_take: 'Collect the potion', p_effect: '🔥 {s} s of Rage', p_none: 'Ready to brew', p_got: '+1 {item}!', p_all: 'All three potions are ready!',
      farm: 'Farm: quick trial', s_farm: '1. The Farm', s_farm_up: '2. The upgrade', s_sow: '3. The crop', f_build: 'Build the Farm', f_up: 'Upgrade to level {n}', f_work: 'Works: {t}', f_lvl: 'Farm level {n}', f_none: 'No Farm yet', f_pct: '🌱 {p}% seed chance', f_sow: 'Plant and water', f_sure: 'Seed guaranteed in this trial. In the real game: {p}% chance, instead of {b}% without a Farm.',
      replant: 'Plant the seed again', seed_sure: 'Seed guaranteed in this trial. In the real game: {p}% chance.', adventure: 'Place discovery: quick trial', s_adv: '1. Discovery', s_exp: '2. Gathering', s_brew: '3. Alchemy', unknown: 'Unknown place', adv_go: 'Discover a place', adv_away: 'Discovering: {t}', adv_found: 'Reveal the place', brew_go: 'Craft the catalyst', brewed: '+1 {item}, made from your harvest!',
      hidden: 'Hidden eggs: quick trial', s_mine: '1. The mine', mine_go: 'Break {n} ordinary blocks', mined: 'Blocks broken: {n} / {g}', odds: '1 chance in {k} per block, egg guaranteed at block {g}', no_egg: 'No egg yet. Keep going!', got_egg: 'A hidden egg, found at block {n}!',
      hunt: 'Ice carnivore: quick trial', s_egg: '1. The egg', s_hunt: '2. The hunt', egg: '{t} egg', mystery: 'Mystery Digling', prey: 'Can bring back', brood: 'Incubate the egg', brooding: 'Keeping warm: {t}', hatch: 'Hatch the egg', again: 'Go gathering again', back: 'Back from gathering!', bag: 'Brought back in {n} trips',
      satchel: 'Satchel: quick trial', camp: 'Camp: quick trial', crops: 'Crops: quick trial', 
      lent: '{name}, Digling on loan', lvl: 'Level {l}', xp: '{a} / {b} XP', worn: 'Satchel on', bare: 'No satchel', water: 'Water {a} / {b}', field: 'Empty field', field_kept: 'The field stays there for the next seed.', field_clear: 'Free up this land', empty: 'Free plot', sown: 'Seed planted', growing: 'Growing', ripe: 'Ripe!',
      s_craft: '1. The satchel', s_equip: '2. The Digling', s_trip: '3. Gathering', s_site: '1. The building site', s_train: '2. The session', s_seed: '1. The seed', s_well: '2. The well', s_water: '3. Watering', s_ripe: '4. The harvest',
      craft: 'Craft', crafting: 'Crafting: {t}', take: 'Collect the satchel', equip: 'Put on the satchel', go: 'Go gathering', away: 'Gathering: {t}', loot: 'Collect the loot', build: 'Build the camp', building: 'Building: {t}', train: 'Train (+{n} XP)', training: 'Training: {t}', gain: 'Collect +{n} XP', up: 'Level {l} reached!',
      plant: 'Plant', lower: 'Lower the bucket', filling: 'The bucket is filling: {t}', raise: 'Raise the bucket', pour: 'Water', grow: 'Growing: {t}', harvest: 'Harvest', got: '+{n} {item}!', by_satchel: 'Including +{n} {item} from the satchel', by_level: 'Including +{n} {item} from level {l}' },
    nl: { orchard: 'Boomgaard: snel uitproberen', o_none: 'Vrij perceel', o_soil: 'Grond klaar', o_young: 'Jonge plant', o_adult: 'Volwassen plant', o_ripe: 'Rijpe vruchten!', o_n: 'Oogsten: {n} / {m}', o_s1: '1. De grond', o_s2: '2. Het zaad', o_s3: '3. Het water', o_s4: '4. De vruchten', o_prep: 'Grond voorbereiden', o_prep_w: 'Voorbereiding: {t}', o_plant: 'Planten', o_water: 'Begieten', o_grow_w: 'Groei: {t}', o_fruit_w: 'Vruchten groeien: {t}', o_take: 'Vruchten oogsten', o_stay: 'De plant staat er nog: ze geeft opnieuw vruchten, zonder nieuw zaad of water.', o_drop: 'In het echt vind je het zaad door met de hand te graven vanaf {d} m: {p}% kans per gewoon blok.',
      climate: 'Klimaten en Apotheek: snel uitproberen', k_s1: '1. Een remedie op voorhand', k_s2: '2. Verzamelen bij slecht weer', k_s3: '3. Genezen of wachten', k_go: 'Maken', k_brew: 'In bereiding: {t}', k_take: 'Remedie ophalen', k_send: 'Beide sturen', k_away: 'Verzamelen: {t}', k_back: 'De terugkeer bekijken', k_heal: 'De remedie geven', k_wait: 'Geneest zonder remedie over {t}', k_real: 'In het echt geneest hij vanzelf in {t}. Hier is de ziekte verplicht: het echte risico staat hierboven.', k_pct: '{p}% risico', k_res: 'weerstand {n}', k_sick: 'Ziek: {i}', k_ok: 'Gezond', k_remedy: 'Genezen door de remedie!', k_self: 'Vanzelf genezen, zonder kosten.', k_kept: 'De buit is volledig aangekomen.', k_night: 'Voorbij middernacht', k_day: 'Nieuwe dag, nieuw klimaat: nu is een ander type kwetsbaar.',
      compost: 'Compostbak: snel uitproberen', c_empty: 'Lege compostbak', c_rot: 'Composteren: {t}', c_ready: 'Meststof klaar', c_stock: 'Meststof: {n}', c_s1: '1. De compost', c_s2: '2. Twee gelijke velden', c_s3: '3. De meststof', c_go: 'Composteren', c_take: 'Meststof ophalen', c_sow: 'Beide zaaien en begieten', c_use: 'Meststof op het linkerveld doen', c_more: 'Nog een op het linkerveld', c_n: '🌱 {n} meststof: −{p}% in totaal', c_with: 'Met meststof', c_without: 'Zonder meststof', c_left: 'Groei: {t}', c_ripe: 'Rijp!', c_got: '+{n} geoogst', c_eff: '−{p}% van de resterende tijd, bij elke meststof', c_real: 'In het echt, meteen na het begieten: {a} → {b}', c_done: 'Het veld met meststof was eerder rijp, met dezelfde oogstregel.', c_done0: 'Beide velden waren samen rijp: de meststof is niet gebruikt.',
      well: 'Verbeterbare waterput: snel uitproberen', we_lvl: 'Waterput niveau {n}', we_qty: '🪣 Emmers per keer: {n}', we_col: 'Het water', we_lower: '×{n} laten zakken', we_raise: 'Ophalen ×{n}', we_fill: 'Vullen ×{n}: {t}', we_up: 'De verbetering', we_next: 'Emmers per keer: {n}\u00a0→\u00a0{m}', we_up_go: 'Verbeteren naar niveau {n}', we_work: 'Werken: {t}', we_got: 'Water opgehaald: +{n}', we_done: 'De waterput haalt {n} emmers tegelijk op!', we_kept: 'Deze beurt houdt haar hoeveelheid (×{n}), ook als de werken eerder klaar zijn.',
      seeds: 'Gegarandeerd zaadje: snelle proef', sd_trip: 'Verzamelen', sd_n: 'Terug zonder zaadje: {n}\u00a0/\u00a0{m}', sd_send: '{n} Diglings sturen', sd_why: '{p}% kans op een zaadje per terugkeer. Hier is de pech voorbereid.', sd_take: 'De {n} terugkeren ophalen', sd_got: 'Gegarandeerd zaadje bij terugkeer {n}!', sd_real: 'In het echt zet een eerder gevonden zaadje de teller op nul.',
      places: 'Een bestemming kiezen: snelle proef', dst_who: '1. De Digling', dst_where: '2. De plek', dst_go: 'Sturen · {p}', dst_mystery: 'Mysterieuze Digling · {t}', dst_backs: 'Teruggekeerd', dst_from: 'Terug van {p}',
      parcels: 'Meerdere uitbreidingen: snelle proef', l_pick: 'Kies een perceel', l_ext: 'Uitbreiding {n}', l_go: 'Dit perceel aanleggen', l_count: 'Percelen in aanleg: {n}/{m}', l_full: 'Alle werkplaatsen zijn bezet.', l_house: 'Huis niveau {n}', l_up: 'Uitbreidingen tegelijk:\u00a0{n}\u00a0→\u00a0{m}', l_up_go: 'Huis verbeteren naar niveau {n}', l_up_wait: 'Niveau {n} over {t}', l_lack: 'Niet genoeg grondstoffen voor nog een uitbreiding.', l_done: 'Je {n} percelen zijn klaar!', l_free: 'Perceel om aan te leggen', l_work: 'Perceel in aanleg', l_own: 'Jouw terrein',
      world: 'Kerst-Digling: snel uitproberen', s_ord: 'Gewone verzameltocht', s_special: 'Exclusieve wereld · {a} / {b}', special_go: 'Vertrek: {p}', full: 'Daglimiet bereikt: kom morgen terug. Gewone verzameltochten blijven open.', w_done: 'Daglimiet bereikt, en hij gaat toch op pad!', w_xp: '+{n} XP',
      potion: 'Woededranken: snelle proef', s_potion: '{n}. {item}', p_go: 'De drank brouwen', p_work: 'Wordt gebrouwen: {t}', p_take: 'De drank ophalen', p_effect: '🔥 {s} s Woede', p_none: 'Klaar om te brouwen', p_got: '+1 {item}!', p_all: 'De drie dranken zijn klaar!',
      farm: 'Boerderij: snel uitproberen', s_farm: '1. De Boerderij', s_farm_up: '2. De verbetering', s_sow: '3. Het gewas', f_build: 'Boerderij bouwen', f_up: 'Verbeteren naar niveau {n}', f_work: 'Werken: {t}', f_lvl: 'Boerderij niveau {n}', f_none: 'Nog geen Boerderij', f_pct: '🌱 {p}% kans op zaad', f_sow: 'Planten en water geven', f_sure: 'Zaad gegarandeerd in deze proef. In het echte spel: {p}% kans, tegenover {b}% zonder Boerderij.',
      replant: 'Zaad opnieuw planten', seed_sure: 'Zaad gegarandeerd in deze proef. In het echte spel: {p}% kans.', adventure: 'Plekken ontdekken: snel uitproberen', s_adv: '1. De ontdekking', s_exp: '2. Het verzamelen', s_brew: '3. Alchemie', unknown: 'Onbekende plek', adv_go: 'Een plek ontdekken', adv_away: 'Op ontdekking: {t}', adv_found: 'Plek onthullen', brew_go: 'Katalysator maken', brewed: '+1 {item}, gemaakt van je oogst!',
      hidden: 'Verborgen eieren: snel uitproberen', s_mine: '1. De mijn', mine_go: 'Breek {n} gewone blokken', mined: 'Gebroken blokken: {n} / {g}', odds: '1 kans op {k} per blok, ei gegarandeerd bij blok {g}', no_egg: 'Nog geen ei. Ga door!', got_egg: 'Een verborgen ei, gevonden bij blok {n}!',
      hunt: 'IJscarnivoor: snel uitproberen', s_egg: '1. Het ei', s_hunt: '2. De jacht', egg: 'Ei: {t}', mystery: 'Mysterieuze Digling', prey: 'Kan meebrengen', brood: 'Ei uitbroeden', brooding: 'Blijft warm: {t}', hatch: 'Ei laten uitkomen', again: 'Nog eens verzamelen', back: 'Terug van het verzamelen!', bag: 'Meegebracht in {n} tochten',
      satchel: 'Tas: snel uitproberen', camp: 'Kamp: snel uitproberen', crops: 'Gewassen: snel uitproberen', 
      lent: '{name}, geleende Digling', lvl: 'Niveau {l}', xp: '{a} / {b} XP', worn: 'Tas om', bare: 'Zonder tas', water: 'Water {a} / {b}', field: 'Leeg veld', field_kept: 'Het veld blijft liggen voor het volgende zaadje.', field_clear: 'Terrein vrijmaken', empty: 'Vrij perceel', sown: 'Zaad geplant', growing: 'Aan het groeien', ripe: 'Rijp!',
      s_craft: '1. De tas', s_equip: '2. De Digling', s_trip: '3. Het verzamelen', s_site: '1. De bouw', s_train: '2. De sessie', s_seed: '1. Het zaad', s_well: '2. De waterput', s_water: '3. Water geven', s_ripe: '4. De oogst',
      craft: 'Maken', crafting: 'Wordt gemaakt: {t}', take: 'Tas ophalen', equip: 'Tas omdoen', go: 'Gaan verzamelen', away: 'Verzamelt: {t}', loot: 'Buit ophalen', build: 'Kamp bouwen', building: 'In aanbouw: {t}', train: 'Trainen (+{n} XP)', training: 'Training: {t}', gain: '+{n} XP ophalen', up: 'Niveau {l} bereikt!',
      plant: 'Planten', lower: 'Emmer laten zakken', filling: 'De emmer vult zich: {t}', raise: 'Emmer ophalen', pour: 'Water geven', grow: 'Groei: {t}', harvest: 'Oogsten', got: '+{n} {item}!', by_satchel: 'Waarvan +{n} {item} dankzij de tas', by_level: 'Waarvan +{n} {item} dankzij niveau {l}' },
    es: { orchard: 'Huerto de frutales: prueba rápida', o_none: 'Parcela libre', o_soil: 'Terreno listo', o_young: 'Planta joven', o_adult: 'Planta adulta', o_ripe: '¡Frutos maduros!', o_n: 'Cosechas: {n} / {m}', o_s1: '1. El terreno', o_s2: '2. La semilla', o_s3: '3. El agua', o_s4: '4. Los frutos', o_prep: 'Preparar el terreno', o_prep_w: 'Preparación: {t}', o_plant: 'Plantar', o_water: 'Regar', o_grow_w: 'Crecimiento: {t}', o_fruit_w: 'Frutos creciendo: {t}', o_take: 'Cosechar los frutos', o_stay: 'La planta sigue ahí: volverá a dar frutos, sin otra semilla ni más agua.', o_drop: 'De verdad, la semilla se encuentra picando a mano desde {d} m: {p} % de probabilidad por bloque normal.',
      climate: 'Climas y Farmacia: prueba rápida', k_s1: '1. Un remedio con antelación', k_s2: '2. Recolectar con mal tiempo', k_s3: '3. Curar o esperar', k_go: 'Preparar', k_brew: 'Preparando: {t}', k_take: 'Recoger el remedio', k_send: 'Enviar a los dos', k_away: 'Recolección: {t}', k_back: 'Ver el regreso', k_heal: 'Dar el remedio', k_wait: 'Se cura sin remedio en {t}', k_real: 'De verdad, se cura solo en {t}. Aquí la enfermedad es forzada: el riesgo real se muestra arriba.', k_pct: 'riesgo {p} %', k_res: 'resistencia {n}', k_sick: 'Enfermo: {i}', k_ok: 'En forma', k_remedy: '¡Curado con el remedio!', k_self: 'Se ha curado solo, sin gastar nada.', k_kept: 'El botín ha llegado entero.', k_night: 'Pasar la medianoche', k_day: 'Nuevo día, nuevo clima: ahora es frágil otro tipo.',
      compost: 'Compostera: prueba rápida', c_empty: 'Compostera vacía', c_rot: 'Compostando: {t}', c_ready: 'Abono listo', c_stock: 'Abono: {n}', c_s1: '1. El compost', c_s2: '2. Dos campos iguales', c_s3: '3. El abono', c_go: 'Compostar', c_take: 'Recoger el abono', c_sow: 'Sembrar y regar los dos', c_use: 'Poner el abono en el campo izquierdo', c_more: 'Otro abono en el campo izquierdo', c_n: '🌱 {n} de abono: −{p} % en total', c_with: 'Con abono', c_without: 'Sin abono', c_left: 'Crecimiento: {t}', c_ripe: '¡Maduro!', c_got: '+{n} cosechados', c_eff: '−{p} % del tiempo restante, con cada abono', c_real: 'De verdad, justo después de regar: {a} → {b}', c_done: 'El campo con abono maduró antes, con la misma regla de cosecha.', c_done0: 'Los dos campos maduraron a la vez: no se usó el abono.',
      well: 'Pozo mejorable: prueba rápida', we_lvl: 'Pozo nivel {n}', we_qty: '🪣 Cubos por recogida: {n}', we_col: 'La recogida', we_lower: 'Bajar ×{n}', we_raise: 'Recoger ×{n}', we_fill: 'Llenado ×{n}: {t}', we_up: 'La mejora', we_next: 'Cubos por recogida: {n}\u00a0→\u00a0{m}', we_up_go: 'Mejorar al nivel {n}', we_work: 'Obras: {t}', we_got: 'Agua recogida: +{n}', we_done: '¡El pozo sube {n} cubos a la vez!', we_kept: 'Esta recogida mantiene su cantidad (×{n}), aunque las obras terminen antes.',
      seeds: 'Semilla garantizada: prueba rápida', sd_trip: 'Recolección', sd_n: 'Regresos sin semilla: {n}\u00a0/\u00a0{m}', sd_send: 'Enviar {n} Diglings', sd_why: '{p} % de probabilidad de semilla en cada regreso. Aquí, la mala suerte está preparada.', sd_take: 'Recoger los {n} regresos', sd_got: '¡Semilla garantizada en el regreso {n}!', sd_real: 'En el juego real, una semilla encontrada antes pone el contador a cero.',
      places: 'Elegir un destino: prueba rápida', dst_who: '1. El Digling', dst_where: '2. El lugar', dst_go: 'Enviar · {p}', dst_mystery: 'Digling misterioso · {t}', dst_backs: 'Regresos', dst_from: 'De vuelta de {p}',
      parcels: 'Varias ampliaciones: prueba rápida', l_pick: 'Elige una parcela', l_ext: 'Ampliación {n}', l_go: 'Acondicionar esta parcela', l_count: 'Parcelas en obras: {n}/{m}', l_full: 'Todos los puestos de obra están ocupados.', l_house: 'Casa nivel {n}', l_up: 'Ampliaciones a la vez:\u00a0{n}\u00a0→\u00a0{m}', l_up_go: 'Mejorar la casa al nivel {n}', l_up_wait: 'Nivel {n} en {t}', l_lack: 'No tienes recursos para otra ampliación.', l_done: '¡Tus {n} parcelas están listas!', l_free: 'Parcela por acondicionar', l_work: 'Parcela en obras', l_own: 'Tu terreno',
      world: 'Digling de Navidad: prueba rápida', s_ord: 'Recolección normal', s_special: 'Mundo exclusivo · {a} / {b}', special_go: 'Salir: {p}', full: 'Límite del día alcanzado: vuelve mañana. Las recolecciones normales siguen abiertas.', w_done: 'Límite del día alcanzado, ¡y aun así sale!', w_xp: '+{n} XP',
      potion: 'Pociones de Furia: prueba rápida', s_potion: '{n}. {item}', p_go: 'Preparar la poción', p_work: 'En preparación: {t}', p_take: 'Recoger la poción', p_effect: '🔥 {s} s de Furia', p_none: 'Lista para preparar', p_got: '¡+1 {item}!', p_all: '¡Las tres pociones están listas!',
      farm: 'Granja: prueba rápida', s_farm: '1. La Granja', s_farm_up: '2. La mejora', s_sow: '3. El cultivo', f_build: 'Construir la Granja', f_up: 'Mejorar al nivel {n}', f_work: 'Obras: {t}', f_lvl: 'Granja nivel {n}', f_none: 'Aún sin Granja', f_pct: '🌱 {p} % de probabilidad de semilla', f_sow: 'Plantar y regar', f_sure: 'Semilla asegurada en esta prueba. En el juego real: {p} % de probabilidad, frente a {b} % sin Granja.',
      replant: 'Plantar la semilla otra vez', seed_sure: 'Semilla asegurada en esta prueba. En el juego real: {p} % de probabilidad.', adventure: 'Descubrir lugares: prueba rápida', s_adv: '1. El descubrimiento', s_exp: '2. La recolección', s_brew: '3. La alquimia', unknown: 'Lugar desconocido', adv_go: 'Descubrir un lugar', adv_away: 'Descubriendo: {t}', adv_found: 'Revelar el lugar', brew_go: 'Fabricar el catalizador', brewed: '¡+1 {item}, hecho con tu cosecha!',
      hidden: 'Huevos ocultos: prueba rápida', s_mine: '1. La mina', mine_go: 'Romper {n} bloques normales', mined: 'Bloques rotos: {n} / {g}', odds: '1 posibilidad entre {k} por bloque, huevo garantizado en el bloque {g}', no_egg: 'Aún no hay huevo. ¡Sigue!', got_egg: '¡Un huevo oculto, encontrado en el bloque {n}!',
      hunt: 'Carnívoro de Hielo: prueba rápida', s_egg: '1. El huevo', s_hunt: '2. La caza', egg: 'Huevo de {t}', mystery: 'Digling misterioso', prey: 'Puede traer', brood: 'Incubar el huevo', brooding: 'Al calor: {t}', hatch: 'Hacer nacer el huevo', again: 'Salir otra vez', back: '¡De vuelta de la recolección!', bag: 'Traído en {n} salidas',
      satchel: 'Zurrón: prueba rápida', camp: 'Campo: prueba rápida', crops: 'Cultivos: prueba rápida', 
      lent: '{name}, Digling prestado', lvl: 'Nivel {l}', xp: '{a} / {b} XP', worn: 'Zurrón puesto', bare: 'Sin zurrón', water: 'Agua {a} / {b}', field: 'Campo vacío', field_kept: 'El campo queda listo para la próxima semilla.', field_clear: 'Liberar el terreno', empty: 'Parcela libre', sown: 'Semilla plantada', growing: 'Creciendo', ripe: '¡Maduro!',
      s_craft: '1. El zurrón', s_equip: '2. El Digling', s_trip: '3. La recolección', s_site: '1. La obra', s_train: '2. La sesión', s_seed: '1. La semilla', s_well: '2. El pozo', s_water: '3. El riego', s_ripe: '4. La cosecha',
      craft: 'Fabricar', crafting: 'Fabricando: {t}', take: 'Recoger el zurrón', equip: 'Poner el zurrón', go: 'Salir a recolectar', away: 'Recolectando: {t}', loot: 'Recoger el botín', build: 'Construir el campo', building: 'En obras: {t}', train: 'Entrenar (+{n} XP)', training: 'Entrenando: {t}', gain: 'Recoger +{n} XP', up: '¡Nivel {l} alcanzado!',
      plant: 'Plantar', lower: 'Bajar el cubo', filling: 'El cubo se llena: {t}', raise: 'Subir el cubo', pour: 'Regar', grow: 'Crecimiento: {t}', harvest: 'Cosechar', got: '¡+{n} {item}!', by_satchel: 'Incluye +{n} {item} gracias al zurrón', by_level: 'Incluye +{n} {item} gracias al nivel {l}' },
  };
  const tr = Q.translator(TXT);
  let moved = false;   // l'étape vient de changer : animation jouée une fois

  /** Image et deux lignes d'état ; `over` = petit objet posé dessus. */
  function scene(ui, src, lines, over) {
    const { el } = ui, row = el('div', 'fyd-mine'), pic = el('div', `fyd-pic${moved ? ' is-new' : ''}`), im = el('img'), info = el('div', 'fyd-info');
    if (src && src.nodeType) pic.appendChild(src); else if (src) { im.alt = ''; im.src = src; pic.appendChild(im); }
    if (over) { const o = ui.icon(over); o.classList.add('fyd-over'); pic.appendChild(o); }
    for (const [cls, t] of lines) info.appendChild(typeof t === 'string' ? el('p', cls, t) : t);
    row.append(pic, info); ui.body.appendChild(row);
  }
  /** Carte d'étape : titre, coût, durées, puis UN bouton ou l'attente. `s` = { title, vars, label, act, wait, view } */
  function step(ui, s) {
    const { el, btn } = ui, d = ui.data, card = el('section', 'fyd-card'); ui.body.appendChild(card);
    card.appendChild(el('b', null, tr(s.title, s.vars)));
    if (d.job && ui.left() > 0) { card.appendChild(ui.progress(t => tr(s.wait, { t }))); return; }
    const v = s.view && d.steps[s.view];
    if (v && (v.recipe.coins || v.recipe.gems || v.recipe.fragments || Object.keys(v.recipe.materials).length)) card.appendChild(ui.cost(v.recipe));
    if (v && v.durationSec) card.appendChild(el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(v.durationSec * 1000), here: ui.dur(v.trialMs) })}`));
    card.appendChild(btn('btn btn-primary wc-go', s.label, () => ui.act(s.act), 'main'));
  }
  function done(ui, title, loot, why, again, more) {
    const { el, btn } = ui, card = el('section', 'fyd-card'), p = el('p', 'fyd-done', title); p.setAttribute('role', 'status'); card.appendChild(p);
    if (loot) { const list = el('ul', 'fyd-cost fyd-loot'); for (const [k, q] of Object.entries(loot)) { const li = el('li'); li.append(ui.icon(k), el('span', null, ui.name(k)), el('b', null, `+${ui.num(q)}`)); list.appendChild(li); } card.appendChild(list); }
    for (const w of why || []) card.appendChild(el('p', 'fyd-got', w));
    if (again) card.appendChild(btn('btn btn-primary wc-go', again[0], () => ui.act(again[1]), 'main'));
    if (more) card.appendChild(btn('btn btn-secondary fyd-wide', more[0], () => ui.act(more[1]), 'more'));
    card.appendChild(btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), again ? 'reset' : 'main')); ui.body.appendChild(card);
  }
  const petLine = ui => ['fyd-note', tr('lent', { name: ui.pick(ui.data.digling.names) })];
  const trip = (ui, view) => step(ui, { title: 's_trip', wait: 'away', view: ui.data.job ? null : view, ...(ui.data.job ? { label: tr('loot'), act: 'claim' } : { label: tr('go'), act: 'depart' }) });
  const bonusOf = (ui, k, v = {}) => Object.entries(ui.data.trip.bonus).map(([item, n]) => tr(k, { n: ui.num(n), item: ui.name(item).toLowerCase(), ...v }));

  const DRAW = {
    satchel(ui) {
      const d = ui.data;
      scene(ui, d.digling.image, [petLine(ui), ['fyd-per', tr(d.worn ? 'worn' : 'bare')]], d.worn ? d.item : null);
      if (d.step === 'done') { done(ui, tr('got', { n: ui.num(d.trip.loot.bois || 0), item: ui.name('bois').toLowerCase() }), d.trip.loot, bonusOf(ui, 'by_satchel')); return; }
      if (d.step === 'start') step(ui, { title: 's_craft', label: tr('craft'), act: 'craft', view: 'start' });
      else if (d.step === 'craft') step(ui, { title: 's_craft', wait: 'crafting', label: tr('take'), act: 'collect' });
      else if (d.step === 'owned') step(ui, { title: 's_equip', label: tr('equip'), act: 'equip' });
      else trip(ui, 'worn');
    },
    camp(ui) {
      const d = ui.data, p = d.digling.progress, bar = ui.el('span', 'fyd-bar'), fill = ui.el('span'); fill.style.width = `${p.max ? 100 : p.into / p.need * 100}%`; bar.appendChild(fill);
      scene(ui, d.built ? d.digling.image : VillageAssets.buildingUrl('training-1', 256), [petLine(ui), [`fyd-per${moved && d.step === 'up' ? ' fx-gain' : ''}`, tr('lvl', { l: p.level })], ['', bar], ['fyd-note', p.max ? '' : tr('xp', { a: ui.num(p.into), b: ui.num(p.need) })]]);
      if (d.step === 'done') { done(ui, tr('got', { n: ui.num(d.trip.loot.bois || 0), item: ui.name('bois').toLowerCase() }), d.trip.loot, [...bonusOf(ui, 'by_level', { l: d.up.level }), ...(d.trip.xp ? [`+${ui.num(d.trip.xp)} XP`] : [])]); return; }
      if (d.step === 'start' || d.step === 'site') step(ui, { title: 's_site', wait: 'building', label: tr('build'), act: 'build', view: 'start' });
      else if (d.step === 'built') step(ui, { title: 's_train', label: tr('train', { n: ui.num(d.sessionXp) }), act: 'train', view: 'built' });
      else if (d.step === 'train') step(ui, { title: 's_train', wait: 'training', label: tr('gain', { n: ui.num(d.sessionXp) }), act: 'collect' });
      else {
        if (d.step === 'up' && d.up.level > d.up.from) { const n = ui.el('p', 'fyd-done', tr('up', { l: d.up.level })); n.setAttribute('role', 'status'); ui.body.appendChild(n); }
        trip(ui, 'up');
      }
    },
    crops(ui) {
      const d = ui.data, ripe = d.step === 'ripe', art = d.step === 'fill' || d.step === 'well' ? 'well-bucket-empty' : d.step === 'bucket' ? 'well-bucket-full' : d.step === 'done' ? VillageAssets.FIELD_FILE : d.step === 'start' ? null : d.stage === 'sown' ? 'crop-sown' : `crop-${d.plant}-${d.stage}`;
      scene(ui, art ? VillageAssets.buildingUrl(art, 256) : (d.items[d.seed] || {}).image, [['fyd-per', tr(d.step === 'done' ? 'field' : d.step === 'start' ? 'empty' : ripe ? 'ripe' : d.step === 'grow' ? 'growing' : 'sown')], ['fyd-note', d.step === 'done' ? '' : tr('water', { a: d.waterGiven, b: d.waterNeeded })]]);
      if (d.step === 'done') { done(ui, tr('got', { n: ui.num(d.qty), item: ui.name(d.harvest).toLowerCase() }), d.seedQty ? { [d.seed]: d.seedQty } : null, [tr('field_kept'), tr('seed_sure', { p: ui.num(d.chancePct) })], d.stock.materials[d.seed] > 0 ? [tr('replant'), 'plant'] : null, d.field ? [tr('field_clear'), 'clear'] : null); return; }   // #227, #235 : le champ reste
      step(ui, { start: { title: 's_seed', label: tr('plant'), act: 'plant', view: 'start' }, well: { title: 's_well', label: tr('lower'), act: 'lower', view: 'well' }, fill: { title: 's_well', wait: 'filling' }, bucket: { title: 's_well', label: tr('raise'), act: 'raise' },
        water: { title: 's_water', label: tr('pour'), act: 'water', view: 'water' }, grow: { title: 's_ripe', wait: 'grow' }, ripe: { title: 's_ripe', label: tr('harvest'), act: 'harvest' } }[d.step]);
    },
  };
  /** #227 : la Ferme, son premier niveau, puis une récolte ; la chance réelle est écrite à chaque étape. */
  DRAW.farm = ui => {
    const d = ui.data, crop = ['grow', 'ripe', 'done'].includes(d.step), art = d.step === 'done' ? VillageAssets.FIELD_FILE : crop ? `crop-${d.plant}-${d.step === 'ripe' ? 'ripe' : 'grow'}` : 'farm-1';
    scene(ui, art ? VillageAssets.buildingUrl(art, 256) : (d.items[d.harvest] || {}).image, [['fyd-per', d.level ? tr('f_lvl', { n: d.level }) : tr('f_none')], [`fyd-note${moved && !crop ? ' fx-gain' : ''}`, tr('f_pct', { p: ui.num(crop ? d.frozenPct : d.chancePct) })]]);
    if (d.step === 'done') { done(ui, tr('got', { n: ui.num(d.qty), item: ui.name(d.harvest).toLowerCase() }), d.seedQty ? { [d.seed]: d.seedQty } : null, [tr('f_sure', { p: ui.num(d.frozenPct), b: ui.num(d.basePct) })], d.stock.materials[d.seed] > 0 ? [tr('replant'), 'plant'] : null); return; }
    step(ui, { start: { title: 's_farm', label: tr('f_build'), act: 'build', view: 'start' }, built: { title: 's_farm_up', label: tr('f_up', { n: d.level + 1 }), act: 'upgrade', view: 'built' }, works: { title: 's_farm_up', wait: 'f_work' },
      up: { title: 's_sow', label: tr('f_sow'), act: 'plant', view: 'up' }, grow: { title: 's_sow', wait: 'grow' }, ripe: { title: 's_sow', label: tr('harvest'), act: 'harvest' } }[d.step]);
  };
  /** #241 : la même plante, du terrain à la deuxième récolte. */
  DRAW.orchard = ui => {
    const d = ui.data, art = VillageAssets.orchardFile(d.step === 'start' || d.step === 'prep' || d.step === 'ready' ? null : d.plant, d.stage);
    const state = { start: 'o_none', prep: 'o_none', ready: 'o_soil', water: 'o_young', grow: 'o_young', ripe: 'o_ripe' }[d.step] || 'o_adult', planted = d.stage && d.stage !== 'ready';
    scene(ui, VillageAssets.buildingUrl(art, 256), [['fyd-per', planted ? ui.pick(d.names) : tr(state)], ...(planted ? [['fyd-note', tr(state)]] : []), ['fyd-note', tr('o_n', { n: d.cycles, m: d.rounds })]]);
    if (d.step === 'done') { done(ui, tr('got', { n: ui.num(d.got), item: ui.name(d.fruit).toLowerCase() }), { [d.fruit]: d.got }, [tr('o_stay'), ...(d.drop ? [tr('o_drop', { d: ui.num(d.drop.depth), p: ui.num(d.drop.pct) })] : [])]); return; }
    if (d.last && d.step === 'fruiting') { const p = ui.el('p', 'fyd-done', tr('got', { n: ui.num(d.last), item: ui.name(d.fruit).toLowerCase() })); p.setAttribute('role', 'status'); ui.body.appendChild(p); }
    step(ui, { start: { title: 'o_s1', label: tr('o_prep'), act: 'prepare', view: 'start' }, prep: { title: 'o_s1', wait: 'o_prep_w' }, ready: { title: 'o_s2', label: tr('o_plant'), act: 'plant', view: 'ready' },
      water: { title: 'o_s3', label: tr('o_water'), act: 'water', view: 'water' }, grow: { title: 'o_s3', wait: 'o_grow_w' }, fruiting: { title: 'o_s4', wait: 'o_fruit_w' }, ripe: { title: 'o_s4', label: tr('o_take'), act: 'harvest' } }[d.step]);
  };
  /** #279 : le climat, les deux Diglings côte à côte (vrai risque de chacun), le remède, puis le soin ou l'attente. */
  DRAW.climate = ui => {
    const { el, btn } = ui, d = ui.data, own = d.stock.materials[d.remedy.id] || 0, type = d.climate.type;
    scene(ui, d.climate.image, [['fyd-per', ui.pick(d.climate.names)], ['fyd-note', `${type.icon || ''} ${ui.pick(type.names)} · ${ui.pick(d.climate.why)}`]]);
    const row = el('div', 'fyd-duo');
    d.pair.forEach((x, i) => {
      const c = el('section', 'fyd-card'), im = el('img', 'fyd-field'), ill = !i && d.sick; im.alt = ''; im.src = x.image;
      c.append(el('b', null, ui.pick(x.names)), im, el('p', 'fyd-note', `${tr('k_res', { n: ui.num(x.resist) })} · ${tr('k_pct', { p: ui.num(x.pct) })}`), el('p', ill ? 'fyd-got' : 'fyd-note', ill ? `🤒 ${tr('k_sick', { i: ui.pick(d.ill) })}` : d.trip ? `✅ ${tr('k_ok')}` : '')); row.appendChild(c);
    });
    ui.body.appendChild(row);
    if (d.step === 'sick') {
      const c = el('section', 'fyd-card'); c.append(el('b', null, tr('k_s3')), el('p', 'fyd-got', `🎒 ${tr('k_kept')}`), ui.progress(t => tr('k_wait', { t }), d.sick), btn('btn btn-primary wc-go', `${tr('k_heal')} (${ui.pick(d.remedy.names)} ×${own})`, () => ui.act('heal'), 'main'), el('p', 'fyd-note', tr('k_real', { t: ui.dur(d.healMs) }))); ui.body.appendChild(c); return;
    }
    if (d.step === 'healed' || d.step === 'done') { const n = d.step === 'done'; done(ui, tr(n ? 'k_day' : d.healed === 'self' ? 'k_self' : 'k_remedy'), null, null, n ? null : [tr('k_night'), 'midnight']); return; }
    step(ui, { start: { title: 'k_s1', label: tr('k_go'), act: 'brew', view: 'start' }, brew: { title: 'k_s1', wait: 'k_brew', label: tr('k_take'), act: 'collect' }, ready: { title: 'k_s2', label: tr('k_send'), act: 'depart', view: 'ready' }, trip: { title: 'k_s2', wait: 'k_away', label: tr('k_back'), act: 'claim' } }[d.step]);
  };
  /** #239 : le composteur, puis deux champs identiques côte à côte ; seul celui de gauche reçoit les engrais (un à trois). */
  DRAW.compost = ui => {
    const { el, btn } = ui, d = ui.data, own = d.stock.materials[d.item] || 0;
    const has = d.fields || d.step === 'sow';
    scene(ui, has ? d.items[d.item].image : VillageAssets.buildingUrl('compost-1', 256), [['fyd-per', has ? tr('c_stock', { n: own }) : tr(d.step === 'ready' ? 'c_ready' : 'c_empty')], ...(has ? [] : [['fyd-note', tr('c_stock', { n: own })]]), ['fyd-note', tr('c_eff', { p: d.pct })]]);
    if (!d.fields) { step(ui, { start: { title: 'c_s1', label: tr('c_go'), act: 'compost', view: 'start' }, compost: { title: 'c_s1', wait: 'c_rot' }, ready: { title: 'c_s1', label: tr('c_take'), act: 'collect' }, sow: { title: 'c_s2', label: tr('c_sow'), act: 'sow', view: 'sow' } }[d.step]); return; }
    if (d.step === 'apply') ui.body.appendChild(btn('btn btn-primary wc-go', tr(d.fields[0].boostPct ? 'c_more' : 'c_use'), () => ui.act('fertilize'), 'main'));
    const row = el('div', 'fyd-duo');
    d.fields.forEach((f, i) => {
      const c = el('section', `fyd-card${f.boostPct ? ' is-fert' : ''}`), im = el('img', 'fyd-field'), ripe = f.state === 'ripe';
      im.alt = ''; im.src = VillageAssets.buildingUrl(f.got ? VillageAssets.FIELD_FILE : f.stage === 'sown' ? 'crop-sown' : `crop-${d.plant}-${f.stage}`, 256);
      c.append(el('b', null, tr(i || (!f.boostPct && d.step === 'done') ? 'c_without' : 'c_with')), im);
      if (f.boostPct) c.appendChild(el('p', 'fyd-note', tr('c_n', { n: f.boostCount, p: ui.num(Math.round(f.boostPct * 10) / 10) })));
      if (f.got) c.appendChild(el('p', 'fyd-note', tr('c_got', { n: ui.num(f.got) })));
      else if (ripe) c.append(el('p', 'fyd-note', tr('c_ripe')), btn('btn btn-primary fyd-wide', tr('harvest'), () => ui.act('harvest', { field: i }), i ? 'h1' : d.step === 'apply' ? 'h0' : 'main'));
      else c.appendChild(ui.progress(t => tr('c_left', { t }), f));
      row.appendChild(c);
    });
    ui.body.appendChild(row);
    ui.body.appendChild(el('p', 'fyd-note', tr('c_real', { a: ui.dur(d.realMs), b: [1, 2, 3].map(n => ui.dur(d.realMs * ((100 - d.pct) / 100) ** n)).join(' → ') })));
    if (d.step === 'done') done(ui, tr(d.fields[0].boostPct ? 'c_done' : 'c_done0'));
  };
  /** #236 : deux cartes, comme au village — la collecte (quantité figée au lancement) et l'amélioration, qui avancent ensemble. */
  DRAW.well = ui => {
    const { el, btn } = ui, d = ui.data, b = d.bucket, full = b && b.state === 'ready', times = v => el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(v.durationSec * 1000), here: ui.dur(v.trialMs) })}`);
    scene(ui, VillageAssets.buildingUrl(full ? 'well-bucket-full' : b ? 'well-bucket-empty' : 'well-1', 256), [['fyd-per', tr('we_lvl', { n: d.level })], ['fyd-note', tr('we_qty', { n: d.qty })], ['fyd-note', `💧 ${ui.num(d.water)}`]]);
    if (d.got) { const p = el('p', 'fyd-done', tr('we_got', { n: d.got })); p.setAttribute('role', 'status'); ui.body.appendChild(p); }
    if (d.step === 'done' && !b) { done(ui, tr('we_done', { n: d.qty })); return; }
    const col = el('section', 'fyd-card'); col.appendChild(el('b', null, tr('we_col')));
    if (b && !full) { col.appendChild(ui.progress(t => tr('we_fill', { n: b.qty, t }), b)); if (d.job || b.qty < d.qty) col.appendChild(el('p', 'fyd-note', tr('we_kept', { n: b.qty }))); }
    else { if (!full) col.appendChild(times(d.steps.start)); col.appendChild(btn('btn btn-primary wc-go', tr(full ? 'we_raise' : 'we_lower', { n: full ? b.qty : d.qty }), () => ui.act(full ? 'raise' : 'lower'), 'main')); }
    ui.body.appendChild(col);
    const up = d.steps.up; if (!up) return;
    const card = el('section', 'fyd-card'); card.append(el('b', null, tr('we_up')), el('p', 'fyd-note', tr('we_next', { n: d.qty, m: d.next })));
    if (d.job) card.appendChild(ui.progress(t => tr('we_work', { t })));
    else card.append(ui.cost(up.recipe), times(up), btn('btn btn-secondary fyd-wide', tr('we_up_go', { n: d.level + 1 }), () => ui.act('upgrade'), 'up'));
    ui.body.appendChild(card);
  };
  /** #224 : le Digling de Glace reste en silhouette ; les prises possibles viennent du vrai lieu et du vrai régime. */
  DRAW.hunt = ui => {
    const { el, btn } = ui, d = ui.data, prey = el('div', 'fyd-prey');
    prey.appendChild(el('span', 'fyd-note', tr('prey')));
    for (const k of d.prey) { const i = ui.icon(k); i.removeAttribute('aria-hidden'); i.setAttribute('role', 'img'); i.setAttribute('aria-label', ui.name(k)); i.title = ui.name(k); prey.appendChild(i); }
    scene(ui, d.hatched ? d.silhouette : d.eggImage, [['fyd-per', d.hatched ? tr('mystery') : tr('egg', { t: d.type ? ui.pick(d.type.names) : '' })], ['fyd-note', d.diet ? `${d.diet.icon} ${ui.pick(d.diet.names)}` : ''], ['', prey]]);
    if (d.step === 'start') step(ui, { title: 's_egg', label: tr('brood'), act: 'incubate', view: 'start' });
    else if (d.step === 'egg') step(ui, { title: 's_egg', wait: 'brooding', label: tr('hatch'), act: 'hatch' });
    else if (d.step !== 'done') step(ui, { title: 's_hunt', wait: 'away', view: d.job ? null : 'hatched', ...(d.job ? { label: tr('loot'), act: 'claim' } : { label: tr('go'), act: 'depart' }) });
    else {
      const card = el('section', 'fyd-card'), p = el('p', 'fyd-done', tr('back')); p.setAttribute('role', 'status'); card.appendChild(p);
      const list = loot => { const u = el('ul', 'fyd-cost fyd-loot'); for (const [k, q] of Object.entries(loot)) { const li = el('li'); li.append(ui.icon(k), el('span', null, ui.name(k)), el('b', null, `+${ui.num(q)}`)); u.appendChild(li); } return u; };
      card.appendChild(list(d.trip.loot)); ui.body.appendChild(card);
      card.appendChild(btn('btn btn-primary wc-go', tr('again'), () => ui.act('depart'), 'main'));
      if (d.trips > 1) { const sum = el('section', 'fyd-card'); sum.append(el('b', null, tr('bag', { n: ui.num(d.trips) })), list(d.bag)); ui.body.appendChild(sum); }
      ui.body.appendChild(btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'reset'));
    }
  };
  /** #225 : miner jusqu'à l'œuf caché, puis le même parcours que la chasse. */
  DRAW.hidden = ui => {
    const d = ui.data, odds = tr('odds', { k: ui.num(Math.max(1, Math.round(100 / (d.chancePct || 100)))), g: ui.num(d.guarantee) });
    if (d.step !== 'mine') { DRAW.hunt(ui); if (d.step === 'start') { const p = ui.el('p', 'fyd-done', tr('got_egg', { n: ui.num(d.blocks) })); p.setAttribute('role', 'status'); ui.body.insertBefore(p, ui.body.children[1] || null); } return; }
    const bar = ui.el('span', 'fyd-bar'), fill = ui.el('span'); fill.style.width = `${Math.min(100, d.blocks / d.guarantee * 100)}%`; bar.appendChild(fill);
    const rock = ui.icon('pierre'); rock.classList.add('fyd-rock');
    scene(ui, rock, [['fyd-per', tr('mined', { n: ui.num(d.blocks), g: ui.num(d.guarantee) })], ['', bar], ['fyd-note', d.blocks ? tr('no_egg') : odds]]);
    step(ui, { title: 's_mine', label: tr('mine_go', { n: ui.num(d.dig) }), act: 'search' });
  };
  /** #228 : les trois potions, l'une après l'autre ; durée de Rage et recette du vrai barème. */
  DRAW.potion = ui => {
    const d = ui.data, end = d.step === 'done', id = end ? d.last : d.potion, got = moved && d.last && !d.job;
    scene(ui, d.items[id].image, [['fyd-per', ui.name(id)], ['fyd-note', tr('p_effect', { s: ui.num(d.secs[id]) })], [`fyd-note${got ? ' fx-gain' : ''}`, d.last && !d.job ? tr('p_got', { item: ui.name(d.last) }) : d.job ? '' : tr('p_none')]]);
    if (end) done(ui, tr('p_all'), Object.fromEntries(Object.keys(d.secs).map(k => [k, 1])));
    else step(ui, { title: 's_potion', vars: { n: ui.num(d.made + 1), item: ui.name(id) }, wait: 'p_work', view: d.job ? null : 'start', ...(d.job ? { label: tr('p_take'), act: 'collect' } : { label: tr('p_go'), act: 'brew' }) });
  };
  /** #188 : un lieu inconnu, sa récolte, puis un catalyseur fabriqué avec ce qui en revient. */
  DRAW.adventure = ui => {
    const d = ui.data, p = d.place, done1 = d.step === 'done';
    const view = ui.el('div', `fyd-place${moved && d.step === 'found' ? ' is-new' : ''}`); view.style.backgroundImage = `url("${p ? p.image : d.unknown}")`; view.appendChild(ui.el('b', null, p ? ui.pick(p.names) : tr('unknown'))); ui.body.appendChild(view);
    scene(ui, done1 ? d.items[d.brew].image : d.digling.image, [done1 ? ['fyd-per', `⏱ −${ui.num(d.minutes)} min`] : petLine(ui)]);
    if (d.step === 'start') step(ui, { title: 's_adv', label: tr('adv_go'), act: 'explore', view: 'start' });
    else if (d.step === 'adventure') step(ui, { title: 's_adv', wait: 'adv_away', label: tr('adv_found'), act: 'discover' });
    else if (d.step === 'found' || d.step === 'trip') step(ui, { title: 's_exp', wait: 'away', view: d.job ? null : 'found', ...(d.job ? { label: tr('loot'), act: 'claim' } : { label: tr('go'), act: 'depart' }) });
    else if (d.step === 'back') step(ui, { title: 's_brew', label: tr('brew_go'), act: 'craft', view: 'back' });
    else done(ui, tr('brewed', { item: ui.name(d.brew) }));
  };
  /** #229 : expédition ordinaire (XP, niveau) et sorties limitées dans son monde, au choix ; la limite du jour ne bloque que les secondes. */
  DRAW.world = ui => {
    const { el } = ui, d = ui.data, p = d.digling.progress, t = d.trip, bar = el('span', 'fyd-bar'), fill = el('span'), up = t && t.level > t.from; fill.style.width = `${p.max ? 100 : p.into / p.need * 100}%`; bar.appendChild(fill);
    scene(ui, d.digling.image, [['fyd-note', d.digling.names ? tr('lent', { name: ui.pick(d.digling.names) }) : tr('mystery')], [`fyd-per${moved && up && !d.job ? ' fx-gain' : ''}`, tr('lvl', { l: p.level })], ['', bar], ['fyd-note', p.max ? '' : tr('xp', { a: ui.num(p.into), b: ui.num(p.need) })]]);
    const special = () => step(ui, { title: 's_special', vars: { a: ui.num(d.used), b: ui.num(d.max) }, wait: 'away', view: d.job ? null : 'special', ...(d.job ? { label: tr('loot'), act: 'claim' } : { label: tr('special_go', { p: ui.pick(d.place) }), act: 'special' }) });
    const ordinary = () => step(ui, { title: 's_ord', wait: 'away', view: d.job ? null : 'start', ...(d.job ? { label: tr('loot'), act: 'claim' } : { label: tr('go'), act: 'depart' }) });
    if (d.job) { (d.job.kind === 'special' ? special : ordinary)(); return; }
    const why = t ? [...(t.xp ? [tr('w_xp', { n: ui.num(t.xp) })] : []), ...(up ? [tr('up', { l: t.level })] : [])] : [];
    if (d.step === 'done') { done(ui, tr('w_done'), t.loot, why, [tr('again'), 'depart']); return; }
    if (t) { const c = el('section', 'fyd-card'), h = el('p', 'fyd-done', tr('back')), ul = el('ul', 'fyd-cost fyd-loot'); h.setAttribute('role', 'status'); for (const [k, q] of Object.entries(t.loot)) { const li = el('li'); li.append(ui.icon(k), el('span', null, ui.name(k)), el('b', null, `+${ui.num(q)}`)); ul.appendChild(li); } c.append(h, ul, ...why.map(w => el('p', 'fyd-got', w))); ui.body.appendChild(c); }
    ordinary();
    if (d.used < d.max) special();
    else { const c = el('section', 'fyd-card'); c.append(el('b', null, tr('s_special', { a: ui.num(d.used), b: ui.num(d.max) })), el('p', 'fyd-note', tr('full'))); ui.body.appendChild(c); }
  };
  /** #233 : petit plan du village ; chaque parcelle libre se touche, chaque chantier porte son temps et sa barre. */
  let cell = null;
  DRAW.parcels = ui => {
    const { el, btn } = ui, d = ui.data, k = p => `${p.px},${p.py}`, own = new Set(d.parcels.map(k)), open = new Set(d.open.map(k)), works = new Map(d.works.map(w => [k(w), w]));
    const next = d.steps.start, lack = next && (['coins', 'gems', 'fragments'].some(c => next.recipe[c] > d.stock[c]) || Object.entries(next.recipe.materials).some(([m, q]) => q > (d.stock.materials[m] || 0)));
    if (!open.has(cell)) cell = d.open.length ? k(d.open[0]) : null;
    const map = el('div', 'fyd-land'); map.setAttribute('role', 'group'); map.setAttribute('aria-label', tr('l_pick'));
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      const p = { px: d.home.px + x, py: d.home.py + y }, id = k(p), w = works.get(id), free = open.has(id) && d.step !== 'done';
      const c = free ? btn(`fyd-plot is-free${id === cell ? ' is-on' : ''}`, '', () => { cell = id; ui.redraw(); }, `plot-${id}`) : el('div', `fyd-plot${own.has(id) ? ' is-own' : w ? ' is-work' : ''}`);
      if (free) { c.setAttribute('aria-pressed', String(id === cell)); c.setAttribute('aria-label', `${tr('l_free')} (${x}, ${y})`); c.appendChild(el('span', null, '+')); }
      else if (w) c.appendChild(ui.progress(t => t, w));
      else if (own.has(id) && !x && !y) { const im = el('img'); im.alt = tr('l_own'); im.src = VillageAssets.buildingUrl('house-1', 256); c.appendChild(im); }
      map.appendChild(c);
    }
    ui.body.appendChild(map);
    const n = el('p', 'fyd-per fyd-land-n', tr('l_count', { n: works.size, m: d.house.slots })); n.setAttribute('role', 'status'); ui.body.appendChild(n);
    if (d.step === 'done') { done(ui, tr('l_done', { n: ui.num(d.more) })); return; }
    const times = v => `⏱ ${ui.tr('times', { real: ui.dur(v.durationSec * 1000), here: ui.dur(v.trialMs) })}`, ready = !!(next && cell && !d.house.full);
    if (d.house.full) ui.body.appendChild(el('p', 'fyd-note fyd-land-n', tr('l_full')));
    if (ready) {
      const card = el('section', 'fyd-card'), go = btn('btn btn-primary wc-go', tr('l_go'), () => { const [px, py] = cell.split(',').map(Number); ui.act('prepare', { px, py }); }, 'main'); go.disabled = !!lack;
      card.append(el('b', null, tr('l_ext', { n: d.parcels.length + works.size })), ui.cost(next.recipe), el('p', 'fyd-note', lack ? tr('l_lack') : times(next)), go); ui.body.appendChild(card);
    }
    // La maison : son niveau acquis donne le nombre de chantiers à la fois
    const up = d.steps.house, lv = d.house.level; if (!up) return;
    const home = el('section', 'fyd-card'); home.append(el('b', null, tr('l_house', { n: lv })), el('p', 'fyd-note', tr('l_up', { n: lv, m: lv + 1 })));
    if (d.house.work) home.appendChild(ui.progress(t => tr('l_up_wait', { n: d.house.work.target, t }), d.house.work));
    else home.append(ui.cost(up.recipe), el('p', 'fyd-note', times(up)), btn(`btn ${ready ? 'btn-secondary fyd-wide' : 'btn-primary wc-go'}`, tr('l_up_go', { n: lv + 1 }), () => ui.act('house'), ready ? 'house' : 'main'));
    ui.body.appendChild(home);
  };
  /** #253 : qui, où, avec les vraies chances ; chaque retour s'ajoute à la liste pour comparer. */
  let pWho = 0, pWhere = null;
  DRAW.places = ui => {
    const { el, btn } = ui, d = ui.data, nameOf = w => (w.names ? ui.pick(w.names) : tr('dst_mystery', { t: w.type ? ui.pick(w.type.names) : '' })), placeOf = id => d.places.find(p => p.id === id) || d.places[0], pct = n => `${ui.num(Math.round(n * 100) / 100)}\u00a0%`;
    if (d.job) { const w = d.who[d.away.who]; scene(ui, w.image, [['fyd-per', nameOf(w)], ['fyd-note', ui.pick(placeOf(d.away.place).names)]]); step(ui, { title: 's_trip', wait: 'away', label: tr('loot'), act: 'claim' }); return; }
    const place = placeOf(pWhere), card = el('section', 'fyd-card'), who = el('div', 'fyd-choice'), where = el('div', 'fyd-choice'), list = el('ul', 'fyd-odds');
    d.who.forEach((w, i) => { const b = btn(`fyd-opt${i === pWho ? ' is-on' : ''}`, null, () => { pWho = i; ui.redraw(); }, `who-${i}`), im = el('img'); im.src = w.image; im.alt = ''; b.append(im, el('span', null, nameOf(w)), el('small', null, w.diet ? `${w.diet.icon} ${ui.pick(w.diet.names)}` : '')); b.setAttribute('aria-pressed', String(i === pWho)); who.appendChild(b); });
    d.places.forEach(p => { const b = btn(`fyd-opt${p === place ? ' is-on' : ''}`, null, () => { pWhere = p.id; ui.redraw(); }, `place-${p.id}`), im = el('img', 'is-wide'); im.src = p.image; im.alt = ''; b.append(im, el('span', null, ui.pick(p.names))); b.setAttribute('aria-pressed', String(p === place)); where.appendChild(b); });
    for (const e of place.loot[pWho]) { const li = el('li'); li.append(ui.icon(e.item), el('span', null, ui.name(e.item)), el('b', null, pct(e.pct))); list.appendChild(li); }
    card.append(el('b', null, tr('dst_who')), who, el('b', null, tr('dst_where')), where, list, btn('btn btn-primary wc-go', tr('dst_go', { p: ui.pick(place.names) }), () => ui.act('depart', { who: pWho, place: place.id }), 'main'));
    const v = d.steps.start; card.appendChild(el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(v.durationSec * 1000), here: ui.dur(v.trialMs) })}`)); ui.body.appendChild(card);
    if (!d.trips.length) return;
    const back = el('section', 'fyd-card'), h = el('p', 'fyd-done', tr('dst_backs')); h.setAttribute('role', 'status'); back.appendChild(h);
    for (const t of d.trips) { const ul = el('ul', 'fyd-cost fyd-loot'); for (const [k, q] of Object.entries(t.loot)) { const li = el('li'); li.append(ui.icon(k), el('span', null, ui.name(k)), el('b', null, `+${ui.num(q)}`)); ul.appendChild(li); } back.append(el('p', 'fyd-note', `${nameOf(d.who[t.who])} · ${tr('dst_from', { p: ui.pick(placeOf(t.place).names) })}`), ul); }
    back.appendChild(btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'reset')); ui.body.appendChild(back);
  };
  /** #227 : la série avance, retour par retour, jusqu'à la graine garantie. */
  DRAW.seeds = ui => {
    const { el } = ui, d = ui.data, bar = el('span', 'fyd-bar'), fill = el('span'), n = { n: ui.num(d.streak), m: ui.num(d.max) }; fill.style.width = `${d.streak / d.max * 100}%`; bar.appendChild(fill);
    scene(ui, d.place.image, [['fyd-note', ui.pick(d.place.names)], ['fyd-per', tr('sd_n', n)], ['', bar]]);
    if (d.step === 'done') done(ui, tr('sd_got', { n: ui.num(d.max) }), { [d.given]: 1 }, [tr('sd_real')]);
    else {
      step(ui, { title: 'sd_trip', wait: 'away', view: d.job ? null : 'start', ...(d.job ? { label: tr('sd_take', { n: d.diets.length }), act: 'claim' } : { label: tr('sd_send', { n: d.diets.length }), act: 'send' }) });
      if (!d.job) ui.body.lastChild.insertBefore(el('p', 'fyd-note', tr('sd_why', { p: ui.num(d.chancePct) })), ui.body.lastChild.lastChild);
    }
    if (!d.back.length) return;
    const card = el('section', 'fyd-card'); card.appendChild(el('b', null, tr('dst_backs')));
    for (const b of [...d.back].reverse()) {
      const x = d.diets.find(t => t.key === b.diet), ul = el('ul', 'fyd-cost fyd-loot'); for (const [k, q] of Object.entries(b.loot)) { const li = el('li', k === b.sure ? 'is-sure' : null); li.append(ui.icon(k), el('span', null, ui.name(k)), el('b', null, `+${ui.num(q)}`)); ul.appendChild(li); }
      card.append(el('p', 'fyd-note', `${ui.num(b.n)}. ${x ? `${x.icon} ${ui.pick(x.names)}` : ''}`), ul);
    }
    ui.body.appendChild(card);
  };
  const KINDS = Object.keys(DRAW), WIN = {};
  for (const k of KINDS) WIN[k] = Q.create({ id: `trial-${k}-modal`, api: `/api/quick-trial/${k}`, title: () => tr(k), taken: (d, was) => { moved = !!was && was.step !== d.step; }, draw: ui => { DRAW[k](ui); moved = false; } });
  return { open: k => WIN[k].open(), isOpen: () => KINDS.some(k => WIN[k].isOpen()), close: () => { for (const k of KINDS) WIN[k].close(); }, tr, KINDS, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigActivityTrials;
