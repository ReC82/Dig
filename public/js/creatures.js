/**
 * creatures.js — Œufs fossilisés, incubation interactive et créatures (#135). Dessine deux onglets de Collection
 * (Collection → 🎒 Inventaire) : « 🥚 Objets spéciaux » (œufs, incubation) et « 🦎 Créatures ». Tout vient du serveur
 * (GET /api/creatures) : un compte sans accès reçoit un 404 et ces onglets n'apparaissent pas.
 *
 * Incubation calculée par le serveur (hors ligne) : charbon consommé selon le temps réellement chauffé, caresse au
 * moins tous les X jours (sinon ralenti ou pause), l'œuf n'est jamais perdu. Chaque action porte une clé de requête
 * unique, réutilisée si le réseau coupe : rien n'est compté deux fois. Aucun visuel généré : œuf et réactions en CSS.
 */
const DigCreatures = (() => {
  'use strict';

  const TXT = {
    fr: {
      // #252 — fiche et activités
      vm_adv: '{n} en découverte', vm_found: '{n} lieu(x) découvert(s)', tb_act: 'Activité', tb_about: 'Aperçu', tb_skill: 'Compétences', tb_train: 'Entraînement', tb_gear: 'Équipement', tb_aria: 'Rubriques de la fiche', sh_harvest: 'Peut récolter', sh_places: 'Voir les lieux', sh_ability: 'Capacité en combat', sh_camp: 'Séances au camp', sh_busy: 'Occupé pour l\'instant.', x_adv: '🧭 Découverte',
      // #206 — œufs de progression
      hd_title: '🥚 Œufs cachés', hd_line: 'Un bloc ordinaire cassé à la main peut en cacher un, dès {d} m.', hd_done: 'Tu as trouvé tous les œufs cachés. Bravo !', hd_from: 'dès {d} m', hd_got: 'trouvé',
      hd_help: 'Un seul tirage par bloc. {odds} Chaque œuf se trouve une fois par compte, et d\'autres viendront. Les blocs légendaires et le diamant ont leur propre tirage : la collection fossile. Ni l\'Auto-Dig, ni les bombes, ni les runes, ni la Rage ne comptent.',
      hd_odds: '{r} : 1 chance sur {k}, au plus tard après {g} blocs.', o_hidden: 'Cachés', src_hidden: '⛏️ Caché sous un bloc ordinaire cassé à la main dès {d} m · 1 par compte',
      // #244 — provenance d'un œuf
      fr_hidden: 'Œuf caché', fr_fossil: 'Œuf fossilisé', fr_starter: 'Premier œuf, trouvé en minant à la main', fr_progress: 'Palier de {d} m atteint', fr_cave: 'Nid d\'une grotte sauvage, niveau {n}', fr_holiday: 'Cadeau de Noël', fr_referral: 'Cadeau de parrainage', fr_test: 'Œuf d\'essai', fr_unknown: 'Provenance non enregistrée', fr_about: 'vers {d} m', fr_several: 'bloc exact indéterminé', fr_unrecorded: 'bloc non enregistré', fr_rage: 'détruit par ta Rage', fr_help_btn: 'D\'où viennent les œufs ?',
      fr_help_h: 'Œufs cachés : sous un bloc ordinaire cassé à la main. {odds}', fr_help_f: 'Œufs fossilisés, en nombre limité : {m}, à la main{rage} dès {d} m, 1 chance sur {k}.', fr_help_r: 'La rareté de l\'œuf ne dépend pas de celle du bloc : un bloc commun peut cacher un œuf épique. Le nom du bloc s\'affiche seulement quand le jeu en est certain.',
      found_toast_hidden: 'Tu as trouvé un œuf caché ! 🥚', disc_title_hidden: 'Œuf caché découvert !', disc_story_hidden: 'Il dormait sous un bloc tout à fait ordinaire. Fais-le éclore pour découvrir le {DIGLING} qui s\'y cache.',
      bf_btn: 'Filtres', bf_search: 'Nom, type, rareté', bf_ph: 'Rechercher', bf_clear: 'Effacer la recherche', bf_depth: 'Profondeur', bf_upto: 'jusqu\'à {d} m', bf_count: 'Résultats : {n}', hd_more: 'Voir les {t} œufs et leur profondeur', bf_type: 'Type', bf_rar: 'Rareté', bf_diet: 'Régime', bf_all: 'Tous', bf_none: 'Aucun {DIGLING} ne correspond.', bf_secret: 'Le nom et le régime n\'apparaissent qu\'après l\'éclosion.', bf_reset: 'Tout afficher',
      egg_progress: 'Œuf de progression', disc_title_progress: 'Œuf de progression découvert !', disc_title_group: '{n} œufs de progression découverts !',
      disc_story_progress: 'Tu as atteint {d} m : cet œuf est pour toi.', disc_story_progress_first: 'Tu as atteint {d} m : cet œuf est pour toi. Fais-le éclore et ton {DIGLING} explorera pour rapporter des ressources à ton village.',
      disc_story_group: 'Tu as atteint ces profondeurs : ces œufs sont pour toi. Fais-les éclore et tes {DIGLINGS} exploreront pour ton village.', found_toast_progress: 'Œuf de progression découvert à {d} m ! 🥚', found_toast_group: '{n} œufs de progression t\'attendent ! 🥚',
      src_progress: '⛏️ Garanti en atteignant {d} m · 1 par compte', o_all: 'Tous', o_progress: 'Progression', o_fossil: 'Fossiles', o_cave: 'Grottes', src_cave: '🕳️ Dans le nid des grottes sauvages, niveau {n} · 1 par compte', o_event: 'Événements', o_other: 'Autres', o_aria: 'Filtrer par provenance', o_none: 'Aucun {DIGLING} de cette famille pour l\'instant.',
      pg_title: '⛏️ Œufs de progression', pg_count: '{o} / {t}', pg_help_btn: 'Comment ça marche ?', pg_help: 'Chaque profondeur atteinte te donne un œuf, à coup sûr et une seule fois par compte. Tout compte pour descendre, l\'Auto-Dig aussi. Une nouvelle saison ne redonne pas un œuf déjà reçu.',
      pg_got: '{d} m : œuf reçu', pg_todo: '{d} m : à atteindre', pg_view: 'Voir mes œufs', disc_secret_group: 'Les {DIGLINGS} qui dorment dedans restent un mystère jusqu\'à l\'éclosion.',
      an_title: '{n} prend vie', an_note: 'Démonstration : ce {DIGLING} ne rejoint pas les tiens.', an_before: 'Image fixe', an_idle: 'Repos', an_walk: 'Marche', an_toggle: 'Animer les {DIGLINGS} sur cet appareil', an_reduced: 'Ton appareil demande moins d\'animations : images fixes.',
      tab_special: '🥚 Objets spéciaux', tab_creatures: '🦎 {DIGLINGS}', sandbox: 'Avant-première : œufs et charbon de TEST, horloge accélérée (×{k}). Rien ne touche ta vraie partie.',
      egg: 'Œuf fossilisé', serial: 'n° {n} / {c}', serial_test: 'n° {n} (TEST)', found: 'Trouvé le {d}', edition: '{e}',
      no_special: 'Aucun objet spécial pour l\'instant. Les œufs fossilisés sont extrêmement rares : continue de miner !',
      talent_soon: 'bientôt actif',
      hunt_leg: 'Sous {d} m, chaque bloc légendaire ({m}) cassé à la main peut cacher un œuf fossilisé de l\'{e} : encore {r} / {c} à découvrir, 1 par joueur. Ni l\'Auto-Dig, ni les bombes, ni les runes ne comptent.',
      src_mining_leg: '⛏️ Bloc légendaire {m} cassé à la main dès {d} m · {r} / {c} œufs restants · 1 par joueur',
      fp_title: '🦴 Collection fossile', fp_line: '{o} type(s) à trouver · {r} / {c} œufs restants', fp_owned: 'obtenu', fp_sold: 'épuisé', fp_help_btn: 'Comment ça marche ?',
      fp_help: 'Sous {d} m, chaque bloc légendaire ({m}) cassé à la main{rage} a 1 chance sur {k} de cacher un œuf fossilisé — un seul tirage par bloc pour toute la collection. Le type est ensuite tiré au hasard parmi ceux encore disponibles pour toi : {n} œufs par type, 1 par joueur et par type. Ni l\'Auto-Dig, ni les bombes, ni les runes, ni les potions ne comptent. Le {DIGLING} reste secret jusqu\'à l\'éclosion.',
      fp_rage: ' ou détruit par ta Rage naturelle', fp_done: 'Tu as déjà un œuf de chaque type disponible. Bravo !',
      disc_story_fossil: 'Une forme ovale et lourde s\'est détachée de la roche : un œuf fossilisé de type {t}. Quelque chose dort à l\'intérieur depuis des millénaires…',
      src_pool: '🎲 1 chance sur {k} par bloc pour toute la collection fossile, type au hasard',
      hunt: 'Sous {d} m, un bloc de {m} cassé à la main peut cacher un œuf fossilisé de l\'{e} : encore {r} / {c} à découvrir, 1 par joueur. Ni l\'Auto-Dig, ni les bombes, ni les runes ne comptent.',
      no_creatures: 'Aucun {DIGLING} pour l\'instant. Fais éclore un œuf dans ton incubateur.',
      st_stored: 'Conservé dans ton inventaire', incubate: '🪺 Mettre en incubation', need_incubator: 'Construis d\'abord un incubateur dans 🏡 Mon village (après la maison).',
      incubator_busy: 'Tous les emplacements de ton incubateur sont occupés.',
      warm: '🔥 Au chaud', cold: '🥶 Froid : ajoute du charbon', slowed: '😴 Ralenti ({p} %) : caresse-le !', paused: '⏸️ En pause : caresse-le !', ready: '🐣 Prêt à éclore !',
      progress: 'Incubation : {p} %', fuel: 'Charbon : {f} / {m}', fuel_left: '≈ {t} de chaleur', care_last: 'Dernière caresse : il y a {t}', care_due: 'Prochaine caresse avant : {d}',
      care_late: 'Caresse en retard depuis {t}', eta: 'Éclosion estimée (au chaud et caressé) : dans {t}',
      add_fuel: '🔥 Ajouter', fuel_qty: 'Charbon à ajouter', stock: 'Ton stock : {n}', pet: '🤲 Caresser', hatch: '🐣 Faire éclore',
      rules: 'Garde l\'œuf au chaud ({f} charbon par heure, réserve max {m}) et caresse-le au moins toutes les {c} h. Sans charbon ou sans caresse, il attend : il n\'est jamais perdu. Durée : {d}.',
      petted: 'Tu caresses l\'œuf… il frémit doucement. 💛', fueled: '{q} charbon ajouté.', hatched: 'L\'œuf a éclos : voici {n} ! 🎉', incubated: 'Œuf placé dans l\'incubateur.',
      found_toast: 'Incroyable ! Tu as trouvé un œuf fossilisé (n° {n}) ! 🥚', err: 'Action impossible.', e_rate: 'Trop d\'actions d\'affilée : réessaie dans {s} s.', e_net: 'Réseau indisponible : réessaie, rien ne sera compté deux fois.',
      e_missing: 'Pas assez de charbon dans ton inventaire.', e_reserve_full: 'La réserve est trop pleine pour cette quantité (place : {room}).', e_not_ready: 'Pas encore prêt.',
      rz_s_rare: 'Rare', rz_s_epique: 'Épique', rz_s_legendaire: 'Légendaire', rz_rare: 'Résonance rare', rz_epique: 'Résonance épique', rz_legendaire: 'Résonance légendaire', rz_aria: 'Filtrer par Résonance', rz_all: 'Tous', rz_help_btn: 'Résonances',
      rz_help: 'Un {DIGLING} né d\'un {src} porte parfois une Résonance : rare {r} %, épique {e} %, légendaire {l} %. Elle change seulement son apparence et reste pour toujours. Les autres œufs n\'en donnent pas.', rz_src: 'œuf trouvé en minant', rz_src_cave: 'œuf trouvé en minant ou gagné dans une grotte',
      male: '♂ Mâle', female: '♀ Femelle', level: 'Niveau {n}', stamina: 'Stamina {a} / {b}', variant: 'Variante : {v}', born: 'Éclos le {d}', from_egg: 'Né de l\'œuf n° {n}, trouvé le {d}',
      stats: 'Statistiques', s_hp: 'PV', s_atk: 'Attaque', s_def: 'Défense', s_shield: 'Bouclier', s_speed: 'Initiative', skills: 'Compétences', active: 'Active', passive: 'Passive',
      cost_cd: 'coût {c} · recharge {s} s', test: 'TEST', soon_note: 'Bientôt : niveaux, récoltes et plus encore. Pour l\'instant, ton {DIGLING} est une pièce unique de ta collection.',
      disc_title: 'Œuf fossilisé découvert !', disc_story: 'Une forme ovale et lourde, fissurée d\'ambre, s\'est détachée de la roche. Quelque chose dort à l\'intérieur depuis des millénaires…',
      disc_note: 'Il est rangé dans Collection → 🎒 Inventaire → 🥚 Objets spéciaux. Son numéro est unique et le restera.', disc_edition: '{e} · n° {n} / {c}',
      incubation_soon: 'Garde-le précieusement : l\'incubation arrive bientôt.',
      e_incubation_closed: 'L\'incubation des œufs ouvre bientôt.', e_no_incubator: 'Construis d\'abord un incubateur dans ton village.', e_incubator_busy: 'Tous les emplacements de ton incubateur sont occupés.',
      i_title: 'Incubateur', i_empty: 'Aucun œuf à incuber pour l\'instant.', i_public_soon: '🔒 L\'incubation des œufs ouvre bientôt : garde tes œufs, ils ne craignent rien.', i_dur: '⏳ Éclosion en {t} au chaud et caressé',
      i_place: '🪺 Placer cet œuf', i_heat: 'Chaleur', i_heat_rate: '{f} charbon/h · œufs au chaud : {a}', i_heat_enough: 'Assez de chaleur', i_slots: 'Emplacements', i_add: 'Ajouter un œuf', i_pet_all: '🤲 Caresser tous les œufs', petted_all: 'Tu caresses tous tes œufs… ils frémissent doucement. 💛', i_s_ready: 'Prêt !', i_s_cold: 'Froid', i_s_care: 'À caresser', i_care: 'Soins', i_heat_ok: '≈ {t}', i_heat_none: 'Froid', i_care_ok: 'Encore {t}', i_care_late: 'Maintenant !',
      i_fuel1: '+1 🔥', i_fuel_fill: 'Remplir (+{n})', i_left: 'Éclosion dans ≈ {t}', i_paused: 'En pause — rien n\'est perdu', i_rules: 'Règles',
      i_rules_txt: 'Chaleur commune à tes œufs : {f} charbon/h et {m} de réserve par œuf (≈ {h}) ; sans œuf à couver, rien ne brûle. Soin : toutes les {c}. Sans chaleur ou sans soin, l\'incubation se met en pause sans rien perdre, et reprend dès que tu agis. Calculé par le serveur, même hors ligne. Durée : {d}.',
      i_test: 'Œuf d\'essai', i_test_c: '{DIGLING} d\'essai', i_test_note: 'Œuf expérimental : sans effet sur le classement ni bonus, non échangeable.', i_hatching: 'Éclosion…', i_meet: 'Voici {n} !',
      i_sheet: 'Toujours dans Collection → 🦎 {DIGLINGS}.', i_see: 'Voir {n}', i_close: 'Fermer', i_stock: 'Charbon en stock : {n}', i_retry: 'Réessayer',
      ch_referral: 'Cadeau de parrainage', ch_admin: 'Essai', disc_title_ref: 'Œuf de parrainage reçu !', disc_story_ref: 'Tes filleuls ont creusé profond : ce gros œuf chaud est ta récompense. Quelque chose bouge à l\'intérieur…',
      disc_title_test: 'Œuf expérimental reçu', disc_story_test: 'Un œuf d\'essai pour découvrir l\'incubateur : place-le dans ton incubateur du village.',
      d_line: 'Régime : {d}', x_got_bag: 'Butin d\'essai (non crédité) :', x_got_real: 'Ajouté à ton inventaire :', x_natural: '{n} trouvailles selon son régime{d}', x_natural_none: 'Rien pour son régime ({d}) ici', x_seed: '{p} %', x_seed_t: 'Trouvaille rare : {p} % de chance par sortie', x_sim: 'régime simulé', x_bag: 'Inventaire d\'essai (non crédité)',
      x_natural_txt: 'Le lieu décide de ce qui s\'y trouve, le régime de l\'espèce décide de ce que ton {DIGLING} rapporte. Les graines sont pour tous les régimes. Aucun besoin de le nourrir.', x_seed_sure: '🌱 Graine garantie après une longue série sans graine.', x_seed_lv: 'Graine : {p} % par sortie, dont +{b} grâce à son niveau',
      xh_btn: 'Historique', xh_title: 'Historique d\'XP', xh_none: 'Aucun gain d\'XP pour l\'instant.', xh_never: 'Ce {DIGLING} ne gagne pas d\'XP.', xh_max: 'Niveau maximum : il ne gagne plus d\'XP.', xh_since: 'Historique disponible à partir du {d}.', xh_partial: 'Les gains plus anciens ne sont pas détaillés.', xh_all: 'Toutes les sources', xh_more: 'Voir plus', xh_err: 'Historique indisponible.', xh_cap: 'limité par le niveau maximum', xh_lvl: 'Niveau {l} atteint', xh_expedition: 'Récolte', xh_training: 'Entraînement', xh_cave: 'Victoire en grotte', xh_survival: 'Survie',
      t_xp: '{a} / {b} XP', t_max: 'Niveau maximum', t_next: 'Niveau {l} : {b} par récolte', t_lvl: 'Niveau {l}', t_line: 'Niveau {l} · {b}', t_ret: '+{n} XP au retour', t_gain: '+{n} XP', t_up: 'Niveau {l} atteint !', t_go: 'S\'entraîner', t_on: 'S\'entraîne au camp : encore {t}', t_done: 'Séance terminée : son XP l\'attend au camp.', t_collect: 'Aller au camp', s_trained: 'XP à récupérer au camp', vm_train: '{n} à l\'entraînement', e_in_training: 'Ton {DIGLING} s\'entraîne au camp.',
      e_gear_full: 'Ses deux emplacements sont pris : retire d\'abord une sacoche.', g_title: 'Sacoches', e_gear_away: 'Attends son retour.', e_gear_none: 'Aucune sacoche rangée : retire-la d\'abord à un autre {DIGLING}.', e_gear_same: 'Il porte déjà cette sacoche.', e_gear_unfit: 'Ce {DIGLING} ne peut pas porter de sacoche.',
      x_title: '🧺 Récolte de ressources', x_test: 'Essai gratuit', x_pick: 'Choisis une zone', x_go: 'Partir · {t} · ⚡{c}', x_tired: 'Repos : encore {t}',
      xa_depart: '🥾 En route vers l\'inconnu…', xa_explore: '🔎 Explore les environs', xa_back: '🧭 Rentré : il a trouvé un lieu !', xa_claim: '🧭 Révéler le lieu',   // #188 : aventure
      x_depart: '🥾 En chemin…', x_explore: '🔎 Explore {z}', x_return: '🏃 Sur le retour…', x_back: '🏡 Rentrée avec un butin !', x_left: 'Retour dans {t}',
      x_claim: '🎒 Récupérer le butin', x_got: 'Butin rapporté : {l} — ajouté à ton inventaire', x_got_test: 'Butin d\'essai : {l} (non crédité)', x_nothing: 'rien cette fois',
      x_test_loot: 'Cumul de tes essais (non crédité) : {l}', x_test_legacy: '🗄️ Anciens essais, ressources de mine retirées (non créditées) : {l}', x_old: 'ancien', x_last_test: 'Dernier butin d\'essai (non crédité) : {l}', x_rules: 'Règles',
      x_rules_txt: 'Une récolte dure {d} et coûte ⚡{c} de stamina. La stamina revient à la maison (+{r} par heure) ; ton absence ne coûte rien. Une seule sortie à la fois. Chaque lieu affiche ce qu\'il peut donner. Le butin est tiré au départ et récupéré au retour, une seule fois.',
      x_test_txt: 'Essai gratuit : le butin est inscrit à part et n\'entre jamais dans ton inventaire.', x_last: 'Dernier butin : {l}',
      e_tired: 'Ton {DIGLING} est trop fatigué : laisse-le se reposer.', e_already_away: 'Ton {DIGLING} est déjà en exploration.', e_not_back: 'Pas encore rentrée.',
      e_nothing_to_claim: 'Butin déjà récupéré.', e_explore_closed: 'L\'exploration n\'est pas encore ouverte.', e_explore_soon: 'Les explorations arrivent bientôt.',
      // #163 — premier œuf, bestiaire, types, numéro public
      egg_cave: 'Œuf cavernicole', disc_title_cave: 'La colonie te confie un œuf', disc_story_cave: 'Tu as franchi chaque étape de la grotte. Au fond du nid, un œuf luit doucement : aucune mine n\'en cache de pareil.', e_in_cave: 'Ton {DIGLING} est au combat.',
      // #286 — œuf des missions du premier du mois
      fd_goal: 'Termine toutes tes missions du jour pour obtenir cet œuf', fd_got: 'Œuf du premier du mois obtenu !', fd_left: 'encore {t}', fd_see: 'Voir mon œuf', egg_first: 'Œuf du premier du mois', egg_rite: 'Œuf du Grimoire', fr_ritual: 'Incantation — Grimoire des voiles', src_ritual: '📖 Collection → Grimoire : réunis la page déchirée et prononce l\'incantation · 1 par compte', disc_title_rite: 'Un œuf est apparu !', disc_story_rite: 'Le voile s\'est levé et a laissé cet œuf derrière lui. Garde-le aussi longtemps que tu veux, puis fais-le éclore dans un incubateur.', fr_first_day: 'Missions du premier du mois', found_toast_first: 'Toutes tes missions sont terminées : tu reçois un œuf !', disc_title_first: 'Œuf du premier du mois !', disc_story_first: 'Tu as terminé toutes tes missions du jour. Garde-le aussi longtemps que tu veux, puis fais-le éclore dans un incubateur.', src_first_day: '🌅 Termine toutes tes missions du jour un premier du mois · 1 par compte · prochaine occasion : {d}', src_first_day_now: '🌅 Aujourd\'hui : termine toutes tes missions du jour · 1 par compte', src_first_day_off: '🌅 Missions du premier du mois · 1 par compte',
      egg_starter: 'Œuf moussu', serial_open: 'n° {n}', ch_starter: 'Premier œuf',
      starter_line: '🌱 Premier œuf : {b} / {g} blocs cassés à la main. Il arrive au plus tard au {g}e (l\'Auto-Dig ne compte pas).',
      found_toast_starter: 'Tu as trouvé ton premier œuf ! 🥚', disc_title_starter: 'Ton premier œuf !',
      disc_story_starter: 'Niché entre deux racines, un petit œuf tiède couvert de mousse. Quelque chose y ronronne doucement…',
      v_mine: '🦎 Mes {DIGLINGS} ({n})', v_bestiary: '📖 Bestiaire {d}/{t}', b_unknown: '???', b_back: '← Bestiaire',
      b_secret: 'Fais éclore un œuf de cette espèce pour la découvrir.', b_sources: 'Où la trouver', b_none_src: 'Source à venir.',
      b_egg_held: '🥚 Tu as un œuf de cette espèce.', b_mine: 'Tes {DIGLINGS}', b_none_mine: 'Tu n\'en possèdes pas encore.', b_empty: 'Aucune espèce à découvrir pour l\'instant.',
      src_mining: '⛏️ {m} cassé à la main dès {d} m · {r} / {c} œufs restants · 1 par joueur', src_referral: '🤝 Parrainage : {n} filleuls qui atteignent {d} m',
      src_starter: '🌱 Premier œuf : en cassant des blocs à la main, 1 par compte', r_commun: 'Commune', r_peu_commun: 'Peu commune', r_rare: 'Rare', r_epique: 'Épique', r_legendaire: 'Légendaire',
      e_incubator_incompatible: 'Cet incubateur n\'accepte pas ce type d\'œuf.',
      e_event_incubator_required: 'Cet œuf d\'événement se couve uniquement dans l\'Incubateur événementiel.', e_ordinary_incubator_required: 'L\'Incubateur événementiel est réservé aux œufs d\'événement.',
      need_event_inc: '❄️ Œuf d\'événement : il se couve dans l\'Incubateur événementiel du village.', build_inc: '🏗️ Construire l\'incubateur', open_village: '🏡 Ouvrir le village',
      i_wrong_event: 'Œuf d\'événement : à couver dans l\'Incubateur événementiel.', i_wrong_ordinary: 'Cet incubateur est réservé aux œufs d\'événement.', i_event_tag: '❄️ Événement',
      st_title: '🌱 Ton premier œuf', st_gift: 'Offert · 1 par compte', st_blocks: '{b} / {g} blocs', st_help: 'Casse des blocs à la main : ton premier œuf peut apparaître à chaque bloc, et au plus tard au {g}e. L\'Auto-Dig et les bombes ne comptent pas. Différent des œufs fossiles en édition limitée.', st_help_btn: 'Comment ça marche ?', rules_btn: 'Règles de l\'incubation', disc_secret: 'Le {DIGLING} qui dort dedans reste un mystère jusqu\'à l\'éclosion.', disc_inv: '🎒 Voir mon œuf', disc_ok: 'Génial !', disc_congrats: 'Bravo !', b_count: 'Espèces découvertes : {d} / {t}', b_test_note: 'Ton {DIGLING} d\'essai n\'entre pas dans le bestiaire.', b_type: 'Type', b_rarity: 'Rareté',
      cat_title: 'Catalyseurs', cat_get: '⚗️ Fabriquer des catalyseurs', cat_build: '⚗️ Construire l\'Atelier d\'alchimie', cat_need: 'D\'abord au chaud et caressé.', cat_eta: 'Reste {a} → {b}', cat_eta_ready: 'Reste {a} → prêt à éclore',
      cat_loss: '⚠️ {l} de ce catalyseur seront perdues.', cat_smaller: '{n} suffirait.', cat_use: 'Utiliser', cat_use_loss: 'Utiliser quand même', cat_cancel: 'Annuler', cat_stock: 'en stock : {n}',
      cat_done: '−{g} d\'incubation · reste {t}', cat_done_ready: '−{g} d\'incubation · ton œuf est prêt à éclore ! ✨',
      e_catalyst_waste: 'Une partie serait perdue : confirme ou choisis un plus petit catalyseur. Rien n\'a été utilisé.', e_catalyst_cold: 'Remets d\'abord du charbon : rien n\'a été utilisé.', e_catalyst_care: 'Caresse d\'abord ton œuf : rien n\'a été utilisé.',
      e_catalyst_test: 'Un œuf de test garde son temps réel : aucun catalyseur.', e_catalyst_off: 'Les catalyseurs sont en pause. Ton stock est conservé.', e_no_catalyst: 'Tu n\'as plus ce catalyseur.', e_recipe_changed: 'L\'effet de ce catalyseur vient de changer : vérifie-le. Rien n\'a été utilisé.',
      loading: 'Chargement…', d: 'j', h: 'h', m: 'min',
      // #168 — cadeau de Noël 2026 (œuf Niviko) et expéditions hivernales
      egg_xmas: 'Œuf de Noël', disc_title_xmas: 'Ton cadeau de Noël !', disc_kicker_xmas: '🎄 Joyeux Noël !',
      disc_story_xmas: 'Un œuf givré, noué d\'un ruban rouge, t\'attendait au pied du sapin. Joyeux Noël et belle année 2027 ! Place-le au chaud dans ton incubateur pour le faire éclore.',
      found_toast_xmas: 'Cadeau de Noël : un œuf givré t\'attend ! 🎄', xmas_gift: '🎁 Offert du {a} au {b} · 1 par compte',
      src_holiday: '🎄 Cadeau de Noël 2026 : offert à chaque compte connecté du {a} au {b}', src_holiday_past: '🎄 Cadeau de Noël 2026 (offert du {a} au {b})',
      // #136 (25/12) — accès direct depuis la maison du village
      vm_back_list: '← {DIGLINGS}', vm_title: '🦎 Mes {DIGLINGS}', vm_count: '{n} {DIGLINGS}', vm_one: '1 {DIGLING}', vm_open: 'Voir mes {DIGLINGS}',
      vm_away: '{n} en récolte', vm_back: '{n} butin prêt', vm_ready: '{n} prêt(s) à partir',
      vm_none: 'Pas encore de {DIGLING}. Casse des blocs à la main : ton premier œuf apparaît au plus tard au {g}e bloc, puis fais-le éclore dans un incubateur.',
      vm_none_egg: 'Pas encore de {DIGLING} : fais éclore ton œuf dans un incubateur.', vm_none_short: 'Pas encore de {DIGLING} : trouve un œuf en minant à la main, puis fais-le éclore dans un incubateur.',
      s_idle: 'Au repos', s_ready: '✅ Prêt à partir', s_done: '🌙 Sorties du jour faites',
      x_paused: 'Les récoltes ordinaires sont en pause.', x_daily: 'Sorties aujourd\'hui : {u} / {m}', x_daily_done: 'Reviens demain (dans {t}).',
      x_rules_givre: 'Lieux réservés à cette espèce, en plus de ses récoltes ordinaires. Une sortie dure {d} et coûte ⚡{c}. {m} sorties par jour pour ton compte, tous lieux confondus (minuit, heure de Bruxelles), une à la fois. Chacune rapporte la ressource du lieu et un peu de bois ; le niveau et la sacoche ne l\'augmentent pas.',
      e_daily_limit: 'Plus de sortie spéciale aujourd\'hui : reviens demain. Les récoltes ordinaires restent possibles.', e_givre_off: 'Ces sorties spéciales sont en pause.',
    },
    en: {
      // #252 — fiche et activités
      vm_adv: '{n} discovering', vm_found: '{n} place(s) discovered', tb_act: 'Activity', tb_about: 'Overview', tb_skill: 'Skills', tb_train: 'Training', tb_gear: 'Gear', tb_aria: 'Sheet sections', sh_harvest: 'Can gather', sh_places: 'See the places', sh_ability: 'Combat ability', sh_camp: 'Camp sessions', sh_busy: 'Busy for now.', x_adv: '🧭 Discovery',
      hd_title: '🥚 Hidden eggs', hd_line: 'An ordinary block broken by hand may hide one, from {d} m.', hd_done: 'You found every hidden egg. Well done!', hd_from: 'from {d} m', hd_got: 'found',
      hd_help: 'One draw per block. {odds} Each egg can be found once per account, and more will come. Legendary blocks and diamond have their own draw: the fossil collection. Auto-Dig, bombs, runes and Rage never count.',
      hd_odds: '{r}: 1 chance in {k}, after {g} blocks at the latest.', o_hidden: 'Hidden', src_hidden: '⛏️ Hidden under an ordinary block broken by hand from {d} m · 1 per account',
      // #244 — provenance d'un œuf
      fr_hidden: 'Hidden egg', fr_fossil: 'Fossil egg', fr_starter: 'First egg, found while mining by hand', fr_progress: 'Reached {d} m', fr_cave: 'Nest of a wild cave, level {n}', fr_holiday: 'Christmas present', fr_referral: 'Referral gift', fr_test: 'Trial egg', fr_unknown: 'Origin not recorded', fr_about: 'around {d} m', fr_several: 'exact block unknown', fr_unrecorded: 'block not recorded', fr_rage: 'destroyed by your Rage', fr_help_btn: 'Where do eggs come from?',
      fr_help_h: 'Hidden eggs: under an ordinary block broken by hand. {odds}', fr_help_f: 'Fossil eggs, in limited numbers: {m}, by hand{rage} from {d} m, 1 chance in {k}.', fr_help_r: 'The egg\'s rarity doesn\'t depend on the block\'s: a common block can hide an epic egg. The block\'s name only appears when the game is certain.',
      found_toast_hidden: 'You found a hidden egg! 🥚', disc_title_hidden: 'Hidden egg discovered!', disc_story_hidden: 'It was sleeping under a perfectly ordinary block. Hatch it to discover the {DIGLING} inside.',
      bf_btn: 'Filters', bf_search: 'Name, type, rarity', bf_ph: 'Search', bf_clear: 'Clear search', bf_depth: 'Depth', bf_upto: 'up to {d} m', bf_count: 'Results: {n}', hd_more: 'See all {t} eggs and their depth', bf_type: 'Type', bf_rar: 'Rarity', bf_diet: 'Diet', bf_all: 'All', bf_none: 'No {DIGLING} matches.', bf_secret: 'Name and diet only appear after hatching.', bf_reset: 'Show all',
      egg_progress: 'Progress egg', disc_title_progress: 'Progress egg discovered!', disc_title_group: '{n} progress eggs discovered!',
      disc_story_progress: 'You reached {d} m: this egg is yours.', disc_story_progress_first: 'You reached {d} m: this egg is yours. Hatch it and your {DIGLING} will explore and bring back resources for your village.',
      disc_story_group: 'You reached these depths: these eggs are yours. Hatch them and your {DIGLINGS} will explore for your village.', found_toast_progress: 'Progress egg discovered at {d} m! 🥚', found_toast_group: '{n} progress eggs are waiting for you! 🥚',
      src_progress: '⛏️ Guaranteed when you reach {d} m · 1 per account', o_all: 'All', o_progress: 'Progress', o_fossil: 'Fossils', o_cave: 'Caves', src_cave: '🕳️ In the nest of the wild caves, level {n} · 1 per account', o_event: 'Events', o_other: 'Others', o_aria: 'Filter by origin', o_none: 'No {DIGLINGS} from this family yet.',
      pg_title: '⛏️ Progress eggs', pg_count: '{o} / {t}', pg_help_btn: 'How does it work?', pg_help: 'Each depth you reach gives you an egg, guaranteed, once per account. Every way of digging down counts, Auto-Dig included. A new season never gives the same egg again.',
      pg_got: '{d} m: egg received', pg_todo: '{d} m: still to reach', pg_view: 'See my eggs', disc_secret_group: 'The {DIGLINGS} sleeping inside stay a mystery until they hatch.',
      an_title: '{n} comes to life', an_note: 'Demonstration: this one doesn\'t join your {DIGLINGS}.', an_before: 'Still image', an_idle: 'Idle', an_walk: 'Walk', an_toggle: 'Animate {DIGLINGS} on this device', an_reduced: 'Your device asks for reduced motion: still images.',
      tab_special: '🥚 Special items', tab_creatures: '🦎 {DIGLINGS}', sandbox: 'Preview: TEST eggs and coal, accelerated clock (×{k}). Nothing touches your real game.',
      egg: 'Fossil egg', serial: 'No. {n} / {c}', serial_test: 'No. {n} (TEST)', found: 'Found on {d}', edition: '{e}',
      no_special: 'No special items yet. Fossil eggs are extremely rare: keep digging!',
      talent_soon: 'active soon',
      hunt_leg: 'Below {d} m, every legendary block ({m}) broken by hand may hide a fossil egg from the {e}: {r} / {c} still to find, 1 per player. Auto-Dig, bombs and runes never count.',
      src_mining_leg: '⛏️ Legendary block {m} broken by hand from {d} m · {r} / {c} eggs left · 1 per player',
      fp_title: '🦴 Fossil collection', fp_line: '{o} type(s) to find · {r} / {c} eggs left', fp_owned: 'found', fp_sold: 'sold out', fp_help_btn: 'How does it work?',
      fp_help: 'Below {d} m, every legendary block ({m}) broken by hand{rage} has a 1 in {k} chance to hide a fossil egg — a single draw per block for the whole collection. The type is then picked at random among those still available to you: {n} eggs per type, 1 per player and per type. Auto-Dig, bombs, runes and potions never count. The {DIGLING} stays secret until it hatches.',
      fp_rage: ' or destroyed by your natural Rage', fp_done: 'You already have an egg of every available type. Well done!',
      disc_story_fossil: 'A heavy oval shape came loose from the rock: a {t} fossil egg. Something has been sleeping inside for millennia…',
      src_pool: '🎲 1 in {k} chance per block for the whole fossil collection, random type',
      hunt: 'Below {d} m, a {m} block broken by hand may hide a fossil egg from the {e}: {r} / {c} still to find, 1 per player. Auto-Dig, bombs and runes never count.',
      no_creatures: 'No {DIGLINGS} yet. Hatch an egg in your incubator.',
      st_stored: 'Kept in your inventory', incubate: '🪺 Place in incubator', need_incubator: 'First build an incubator in 🏡 My village (after the house).',
      incubator_busy: 'All your incubator slots are taken.',
      warm: '🔥 Warm', cold: '🥶 Cold: add coal', slowed: '😴 Slowed down ({p}%): pet it!', paused: '⏸️ Paused: pet it!', ready: '🐣 Ready to hatch!',
      progress: 'Incubation: {p}%', fuel: 'Coal: {f} / {m}', fuel_left: '≈ {t} of heat', care_last: 'Last petted: {t} ago', care_due: 'Pet it again before: {d}',
      care_late: 'Petting overdue for {t}', eta: 'Estimated hatching (kept warm and petted): in {t}',
      add_fuel: '🔥 Add', fuel_qty: 'Coal to add', stock: 'Your stock: {n}', pet: '🤲 Pet', hatch: '🐣 Hatch',
      rules: 'Keep the egg warm ({f} coal per hour, max reserve {m}) and pet it at least every {c} h. Without coal or petting it just waits: it is never lost. Duration: {d}.',
      petted: 'You pet the egg… it gently quivers. 💛', fueled: '{q} coal added.', hatched: 'The egg hatched: meet {n}! 🎉', incubated: 'Egg placed in the incubator.',
      found_toast: 'Amazing! You found a fossil egg (No. {n})! 🥚', err: 'Action not possible.', e_rate: 'Too many actions in a row: try again in {s} s.', e_net: 'Network unavailable: try again, nothing will be counted twice.',
      e_missing: 'Not enough coal in your inventory.', e_reserve_full: 'The reserve is too full for that amount (room: {room}).', e_not_ready: 'Not ready yet.',
      rz_s_rare: 'Rare', rz_s_epique: 'Epic', rz_s_legendaire: 'Legendary', rz_rare: 'Rare Resonance', rz_epique: 'Epic Resonance', rz_legendaire: 'Legendary Resonance', rz_aria: 'Filter by Resonance', rz_all: 'All', rz_help_btn: 'Resonances',
      rz_help: 'A {DIGLING} hatched from an {src} sometimes carries a Resonance: rare {r}%, epic {e}%, legendary {l}%. It only changes how it looks and lasts forever. Other eggs never give one.', rz_src: 'egg found while mining', rz_src_cave: 'egg found while mining or won in a cave',
      male: '♂ Male', female: '♀ Female', level: 'Level {n}', stamina: 'Stamina {a} / {b}', variant: 'Variant: {v}', born: 'Hatched on {d}', from_egg: 'Born from egg No. {n}, found on {d}',
      stats: 'Stats', s_hp: 'HP', s_atk: 'Attack', s_def: 'Defense', s_shield: 'Shield', s_speed: 'Initiative', skills: 'Skills', active: 'Active', passive: 'Passive',
      cost_cd: 'cost {c} · cooldown {s} s', test: 'TEST', soon_note: 'Coming soon: levels, gathering and more. For now, your {DIGLING} is a unique piece of your collection.',
      disc_title: 'Fossil egg discovered!', disc_story: 'A heavy oval shape, cracked with amber, came loose from the rock. Something has been sleeping inside for millennia…',
      disc_note: 'It is stored in Collection → 🎒 Inventory → 🥚 Special items. Its number is unique and will stay that way.', disc_edition: '{e} · No. {n} / {c}',
      incubation_soon: 'Keep it safe: incubation is coming soon.',
      e_incubation_closed: 'Egg incubation opens soon.', e_no_incubator: 'First build an incubator in your village.', e_incubator_busy: 'All your incubator slots are taken.',
      i_title: 'Incubator', i_empty: 'No egg to incubate yet.', i_public_soon: '🔒 Egg incubation opens soon: keep your eggs, they are safe.', i_dur: '⏳ Hatches in {t} kept warm and petted',
      i_place: '🪺 Place this egg', i_heat: 'Heat', i_heat_rate: '{f} coal/h · eggs kept warm: {a}', i_heat_enough: 'Warm enough', i_slots: 'Slots', i_add: 'Add an egg', i_pet_all: '🤲 Pet all eggs', petted_all: 'You pet all your eggs… they gently quiver. 💛', i_s_ready: 'Ready!', i_s_cold: 'Cold', i_s_care: 'Needs petting', i_care: 'Care', i_heat_ok: '≈ {t}', i_heat_none: 'Cold', i_care_ok: '{t} left', i_care_late: 'Now!',
      i_fuel1: '+1 🔥', i_fuel_fill: 'Fill (+{n})', i_left: 'Hatches in ≈ {t}', i_paused: 'Paused — nothing is lost', i_rules: 'Rules',
      i_rules_txt: 'Heat is shared by your eggs: {f} coal/h and a reserve of {m} per egg (≈ {h}); with no egg to warm, nothing burns. Care: every {c}. Without heat or care, incubation pauses without losing anything and resumes as soon as you act. Computed by the server, even offline. Duration: {d}.',
      i_test: 'Trial egg', i_test_c: 'Trial {DIGLING}', i_test_note: 'Experimental egg: no effect on rankings or bonuses, not tradable.', i_hatching: 'Hatching…', i_meet: 'Meet {n}!',
      i_sheet: 'Always in Collection → 🦎 {DIGLINGS}.', i_see: 'See {n}', i_close: 'Close', i_stock: 'Coal in stock: {n}', i_retry: 'Retry',
      ch_referral: 'Referral gift', ch_admin: 'Trial', disc_title_ref: 'Referral egg received!', disc_story_ref: 'Your friends dug deep: this big warm egg is your reward. Something is moving inside…',
      disc_title_test: 'Experimental egg received', disc_story_test: 'A trial egg to try the incubator: place it in your village incubator.',
      d_line: 'Diet: {d}', x_got_bag: 'Trial loot (not credited):', x_got_real: 'Added to your inventory:', x_natural: '{n} finds based on its diet{d}', x_natural_none: 'Nothing for its diet ({d}) here', x_seed: '{p}%', x_seed_t: 'Rare find: {p}% chance per trip', x_sim: 'simulated diet', x_bag: 'Trial inventory (not credited)',
      x_natural_txt: 'The place decides what can be found, the species\' diet decides what your {DIGLING} brings back. Seeds are for every diet. You never need to feed it.', x_seed_sure: '🌱 Guaranteed seed after a long run without one.', x_seed_lv: 'Seed: {p}% per trip, including +{b} from its level',
      xh_btn: 'History', xh_title: 'XP history', xh_none: 'No XP earned yet.', xh_never: 'This {DIGLING} doesn\'t earn XP.', xh_max: 'Maximum level: it no longer earns XP.', xh_since: 'History available from {d}.', xh_partial: 'Older gains are not listed.', xh_all: 'All sources', xh_more: 'Show more', xh_err: 'History unavailable.', xh_cap: 'limited by the maximum level', xh_lvl: 'Level {l} reached', xh_expedition: 'Gathering', xh_training: 'Training', xh_cave: 'Cave victory', xh_survival: 'Survival',
      t_xp: '{a} / {b} XP', t_max: 'Maximum level', t_next: 'Level {l}: {b} per gathering trip', t_lvl: 'Level {l}', t_line: 'Level {l} · {b}', t_ret: '+{n} XP on return', t_gain: '+{n} XP', t_up: 'Level {l} reached!', t_go: 'Train', t_on: 'Training at the camp: {t} left', t_done: 'Session finished: its XP is waiting at the camp.', t_collect: 'Go to the camp', s_trained: 'XP to collect at the camp', vm_train: '{n} training', e_in_training: 'Your {DIGLING} is training at the camp.',
      e_gear_full: 'Both slots are taken: take a satchel off first.', g_title: 'Satchels', e_gear_away: 'Wait until it is back.', e_gear_none: 'No satchel in store: take it off another {DIGLING} first.', e_gear_same: 'It is already wearing this satchel.', e_gear_unfit: 'This {DIGLING} can\'t wear a satchel.',
      x_title: '🧺 Resource gathering', x_test: 'Free trial', x_pick: 'Pick a zone', x_go: 'Go · {t} · ⚡{c}', x_tired: 'Resting: {t} left',
      xa_depart: '🥾 Heading into the unknown…', xa_explore: '🔎 Exploring the area', xa_back: '🧭 Back: it found a place!', xa_claim: '🧭 Reveal the place',   // #188 : aventure
      x_depart: '🥾 On the way…', x_explore: '🔎 Exploring {z}', x_return: '🏃 On the way back…', x_back: '🏡 Back with some loot!', x_left: 'Back in {t}',
      x_claim: '🎒 Collect the loot', x_got: 'Loot brought back: {l} — added to your inventory', x_got_test: 'Trial loot: {l} (not credited)', x_nothing: 'nothing this time',
      x_test_loot: 'All your trials (not credited): {l}', x_test_legacy: '🗄️ Older trials, mine resources removed (not credited): {l}', x_old: 'old', x_last_test: 'Last trial loot (not credited): {l}', x_rules: 'Rules',
      x_rules_txt: 'A gathering trip lasts {d} and costs ⚡{c} stamina. Stamina comes back at home (+{r} per hour); being away costs you nothing. One trip at a time. Each place shows what it can give. The loot is drawn at departure and collected on return, only once.',
      x_test_txt: 'Free trial: the loot is recorded separately and never enters your inventory.', x_last: 'Last loot: {l}',
      e_tired: 'Your {DIGLING} is too tired: let it rest.', e_already_away: 'Your {DIGLING} is already exploring.', e_not_back: 'Not back yet.',
      e_nothing_to_claim: 'Loot already collected.', e_explore_closed: 'Exploration is not open yet.', e_explore_soon: 'Explorations are coming soon.',
      egg_cave: 'Cave egg', disc_title_cave: 'The colony entrusts you with an egg', disc_story_cave: 'You made it through every stage of the cave. Deep in the nest, an egg glows softly: no mine hides one like it.', e_in_cave: 'Your {DIGLING} is in a fight.',
      // #286 — œuf des missions du premier du mois
      fd_goal: 'Complete all your daily missions to get this egg', fd_got: 'First of the month egg received!', fd_left: '{t} left', fd_see: 'See my egg', egg_first: 'First of the month egg', egg_rite: 'Grimoire egg', fr_ritual: 'Incantation — Grimoire of Veils', src_ritual: '📖 Collection → Grimoire: gather the torn page and speak the incantation · 1 per account', disc_title_rite: 'An egg has appeared!', disc_story_rite: 'The veil lifted and left this egg behind. Keep it as long as you like, then hatch it in an incubator.', fr_first_day: 'First of the month missions', found_toast_first: 'All your missions are done: you get an egg!', disc_title_first: 'First of the month egg!', disc_story_first: 'You completed all your daily missions. Keep it as long as you like, then hatch it in an incubator.', src_first_day: '🌅 Complete all your daily missions on the first of a month · 1 per account · next chance: {d}', src_first_day_now: '🌅 Today: complete all your daily missions · 1 per account', src_first_day_off: '🌅 First of the month missions · 1 per account',
      egg_starter: 'Mossy egg', serial_open: 'No. {n}', ch_starter: 'First egg',
      starter_line: '🌱 First egg: {b} / {g} blocks broken by hand. It arrives by block {g} at the latest (Auto-Dig does not count).',
      found_toast_starter: 'You found your first egg! 🥚', disc_title_starter: 'Your first egg!',
      disc_story_starter: 'Nestled between two roots, a small warm egg covered in moss. Something inside is softly purring…',
      v_mine: '🦎 My {DIGLINGS} ({n})', v_bestiary: '📖 Bestiary {d}/{t}', b_unknown: '???', b_back: '← Bestiary',
      b_secret: 'Hatch an egg of this species to discover it.', b_sources: 'Where to find it', b_none_src: 'Source coming later.',
      b_egg_held: '🥚 You have an egg of this species.', b_mine: 'Your {DIGLINGS}', b_none_mine: 'You don\'t own one yet.', b_empty: 'No species to discover yet.',
      src_mining: '⛏️ {m} broken by hand from {d} m · {r} / {c} eggs left · 1 per player', src_referral: '🤝 Referrals: {n} referees who reach {d} m',
      src_starter: '🌱 First egg: by breaking blocks by hand, 1 per account', r_commun: 'Common', r_peu_commun: 'Uncommon', r_rare: 'Rare', r_epique: 'Epic', r_legendaire: 'Legendary',
      e_incubator_incompatible: 'This incubator does not accept this type of egg.',
      e_event_incubator_required: 'This event egg can only be incubated in the Event incubator.', e_ordinary_incubator_required: 'The Event incubator is reserved for event eggs.',
      need_event_inc: '❄️ Event egg: it is incubated in the village Event incubator.', build_inc: '🏗️ Build the incubator', open_village: '🏡 Open the village',
      i_wrong_event: 'Event egg: incubate it in the Event incubator.', i_wrong_ordinary: 'This incubator is reserved for event eggs.', i_event_tag: '❄️ Event',
      st_title: '🌱 Your first egg', st_gift: 'Free · 1 per account', st_blocks: '{b} / {g} blocks', st_help: 'Break blocks by hand: your first egg can appear on any block, and at the latest on block {g}. Auto-Dig and bombs don\'t count. Different from the limited-edition fossil eggs.', st_help_btn: 'How does it work?', rules_btn: 'Incubation rules', disc_secret: 'The {DIGLING} sleeping inside stays a mystery until it hatches.', disc_inv: '🎒 See my egg', disc_ok: 'Awesome!', disc_congrats: 'Well done!', b_count: 'Species discovered: {d} / {t}', b_test_note: 'Your trial {DIGLING} is not part of the bestiary.', b_type: 'Type', b_rarity: 'Rarity',
      cat_title: 'Catalysts', cat_get: '⚗️ Craft catalysts', cat_build: '⚗️ Build the Alchemy workshop', cat_need: 'Warm and petted first.', cat_eta: '{a} left → {b}', cat_eta_ready: '{a} left → ready to hatch',
      cat_loss: '⚠️ {l} of this catalyst will be lost.', cat_smaller: '{n} would be enough.', cat_use: 'Use', cat_use_loss: 'Use anyway', cat_cancel: 'Cancel', cat_stock: 'in stock: {n}',
      cat_done: '−{g} of incubation · {t} left', cat_done_ready: '−{g} of incubation · your egg is ready to hatch! ✨',
      e_catalyst_waste: 'Part of it would be lost: confirm or pick a smaller catalyst. Nothing was used.', e_catalyst_cold: 'Add coal first: nothing was used.', e_catalyst_care: 'Pet your egg first: nothing was used.',
      e_catalyst_test: 'A test egg keeps its real time: no catalysts.', e_catalyst_off: 'Catalysts are paused. Your stock is kept.', e_no_catalyst: 'You no longer have this catalyst.', e_recipe_changed: 'This catalyst\'s effect has just changed: check it. Nothing was used.',
      loading: 'Loading…', d: 'd', h: 'h', m: 'min',
      egg_xmas: 'Christmas egg', disc_title_xmas: 'Your Christmas present!', disc_kicker_xmas: '🎄 Merry Christmas!',
      disc_story_xmas: 'A frosty egg tied with a red ribbon was waiting for you under the tree. Merry Christmas and happy 2027! Keep it warm in your incubator to hatch it.',
      found_toast_xmas: 'Christmas present: a frosty egg is waiting for you! 🎄', xmas_gift: '🎁 Free from {a} to {b} · 1 per account',
      src_holiday: '🎄 Christmas 2026 present: given to every account that logs in from {a} to {b}', src_holiday_past: '🎄 Christmas 2026 present (given from {a} to {b})',
      vm_back_list: '← {DIGLINGS}', vm_title: '🦎 My {DIGLINGS}', vm_count: '{n} {DIGLINGS}', vm_one: '1 {DIGLING}', vm_open: 'See my {DIGLINGS}',
      vm_away: '{n} gathering', vm_back: '{n} loot ready', vm_ready: '{n} ready to go',
      vm_none: 'No {DIGLING} yet. Break blocks by hand: your first egg shows up by block {g} at the latest, then hatch it in an incubator.',
      vm_none_egg: 'No {DIGLING} yet: hatch your egg in an incubator.', vm_none_short: 'No {DIGLING} yet: find an egg by mining by hand, then hatch it in an incubator.',
      s_idle: 'Resting', s_ready: '✅ Ready to go', s_done: '🌙 Done for today',
      x_paused: 'Ordinary gathering trips are paused.', x_daily: 'Trips today: {u} / {m}', x_daily_done: 'Come back tomorrow (in {t}).',
      x_rules_givre: 'Places only this species can reach, on top of its ordinary gathering trips. A trip lasts {d} and costs ⚡{c}. {m} trips per day for your account, all places combined (midnight, Brussels time), one at a time. Each brings back the place\'s resource and a little wood; level and satchel do not increase it.',
      e_daily_limit: 'No more special trips today: come back tomorrow. Ordinary gathering trips are still possible.', e_givre_off: 'These special trips are paused.',
    },
    nl: {
      // #252 — fiche et activités
      vm_adv: '{n} op ontdekking', vm_found: '{n} plek(ken) ontdekt', tb_act: 'Activiteit', tb_about: 'Overzicht', tb_skill: 'Vaardigheden', tb_train: 'Training', tb_gear: 'Uitrusting', tb_aria: 'Onderdelen van de fiche', sh_harvest: 'Kan verzamelen', sh_places: 'Plekken bekijken', sh_ability: 'Kracht in gevecht', sh_camp: 'Sessies in het kamp', sh_busy: 'Nu bezig.', x_adv: '🧭 Ontdekking',
      hd_title: '🥚 Verborgen eieren', hd_line: 'Een gewoon blok dat je met de hand breekt, kan er een verbergen, vanaf {d} m.', hd_done: 'Je hebt alle verborgen eieren gevonden. Bravo!', hd_from: 'vanaf {d} m', hd_got: 'gevonden',
      hd_help: 'Eén trekking per blok. {odds} Elk ei is één keer per account te vinden, en er komen er meer. Legendarische blokken en diamant hebben hun eigen trekking: de fossielencollectie. Auto-Dig, bommen, runen en Woede tellen nooit mee.',
      hd_odds: '{r}: 1 kans op {k}, uiterlijk na {g} blokken.', o_hidden: 'Verborgen', src_hidden: '⛏️ Verborgen onder een gewoon blok dat je met de hand breekt vanaf {d} m · 1 per account',
      // #244 — provenance d'un œuf
      fr_hidden: 'Verborgen ei', fr_fossil: 'Fossiel ei', fr_starter: 'Eerste ei, gevonden bij het graven met de hand', fr_progress: '{d} m bereikt', fr_cave: 'Nest van een wilde grot, niveau {n}', fr_holiday: 'Kerstcadeau', fr_referral: 'Cadeau voor uitnodigingen', fr_test: 'Proefei', fr_unknown: 'Herkomst niet geregistreerd', fr_about: 'rond {d} m', fr_several: 'exact blok onbekend', fr_unrecorded: 'blok niet geregistreerd', fr_rage: 'vernietigd door je Woede', fr_help_btn: 'Waar komen eieren vandaan?',
      fr_help_h: 'Verborgen eieren: onder een gewoon blok dat je met de hand breekt. {odds}', fr_help_f: 'Fossiele eieren, in beperkt aantal: {m}, met de hand{rage} vanaf {d} m, 1 kans op {k}.', fr_help_r: 'De zeldzaamheid van het ei hangt niet af van die van het blok: een gewoon blok kan een episch ei verbergen. De naam van het blok verschijnt alleen als het spel er zeker van is.',
      found_toast_hidden: 'Je hebt een verborgen ei gevonden! 🥚', disc_title_hidden: 'Verborgen ei ontdekt!', disc_story_hidden: 'Het sliep onder een doodgewoon blok. Broed het uit en ontdek welke {DIGLING} erin zit.',
      bf_btn: 'Filters', bf_search: 'Naam, type, zeldzaamheid', bf_ph: 'Zoeken', bf_clear: 'Zoekopdracht wissen', bf_depth: 'Diepte', bf_upto: 'tot {d} m', bf_count: 'Resultaten: {n}', hd_more: 'Bekijk de {t} eieren en hun diepte', bf_type: 'Type', bf_rar: 'Zeldzaamheid', bf_diet: 'Dieet', bf_all: 'Alle', bf_none: 'Geen enkele {DIGLING} past hierbij.', bf_secret: 'Naam en dieet verschijnen pas na het uitkomen.', bf_reset: 'Alles tonen',
      egg_progress: 'Voortgangsei', disc_title_progress: 'Voortgangsei ontdekt!', disc_title_group: '{n} voortgangseieren ontdekt!',
      disc_story_progress: 'Je hebt {d} m bereikt: dit ei is voor jou.', disc_story_progress_first: 'Je hebt {d} m bereikt: dit ei is voor jou. Broed het uit en je {DIGLING} gaat op verkenning en brengt grondstoffen mee voor je dorp.',
      disc_story_group: 'Je hebt deze dieptes bereikt: deze eieren zijn voor jou. Broed ze uit en je {DIGLINGS} gaan op verkenning voor je dorp.', found_toast_progress: 'Voortgangsei ontdekt op {d} m! 🥚', found_toast_group: 'Er wachten {n} voortgangseieren op je! 🥚',
      src_progress: '⛏️ Gegarandeerd als je {d} m bereikt · 1 per account', o_all: 'Alle', o_progress: 'Voortgang', o_fossil: 'Fossielen', o_cave: 'Grotten', src_cave: '🕳️ In het nest van de wilde grotten, niveau {n} · 1 per account', o_event: 'Evenementen', o_other: 'Andere', o_aria: 'Filteren op herkomst', o_none: 'Nog geen {DIGLINGS} uit deze familie.',
      pg_title: '⛏️ Voortgangseieren', pg_count: '{o} / {t}', pg_help_btn: 'Hoe werkt het?', pg_help: 'Elke diepte die je bereikt, geeft je gegarandeerd een ei, één keer per account. Alles telt om dieper te komen, ook Auto-Dig. Een nieuw seizoen geeft nooit hetzelfde ei opnieuw.',
      pg_got: '{d} m: ei ontvangen', pg_todo: '{d} m: nog te bereiken', pg_view: 'Bekijk mijn eieren', disc_secret_group: 'De {DIGLINGS} die erin slapen, blijven een geheim tot ze uitkomen.',
      an_title: '{n} komt tot leven', an_note: 'Demonstratie: deze komt niet bij jouw {DIGLINGS}.', an_before: 'Stilstaand', an_idle: 'Rust', an_walk: 'Wandelen', an_toggle: '{DIGLINGS} animeren op dit toestel', an_reduced: 'Je toestel vraagt minder animaties: stilstaande beelden.',
      tab_special: '🥚 Speciale voorwerpen', tab_creatures: '🦎 {DIGLINGS}', sandbox: 'Voorproef: TEST-eieren en -steenkool, versnelde klok (×{k}). Niets raakt je echte spel.',
      egg: 'Fossiel ei', serial: 'nr. {n} / {c}', serial_test: 'nr. {n} (TEST)', found: 'Gevonden op {d}', edition: '{e}',
      no_special: 'Nog geen speciale voorwerpen. Fossiele eieren zijn uiterst zeldzaam: blijf graven!',
      talent_soon: 'binnenkort actief',
      hunt_leg: 'Onder {d} m kan elk met de hand gebroken legendarisch blok ({m}) een fossiel ei van de {e} verbergen: nog {r} / {c} te vinden, 1 per speler. Auto-Dig, bommen en runen tellen nooit mee.',
      src_mining_leg: '⛏️ Legendarisch blok {m} met de hand gebroken vanaf {d} m · nog {r} / {c} eieren · 1 per speler',
      fp_title: '🦴 Fossielencollectie', fp_line: '{o} type(s) te vinden · nog {r} / {c} eieren', fp_owned: 'gevonden', fp_sold: 'uitverkocht', fp_help_btn: 'Hoe werkt het?',
      fp_help: 'Onder {d} m heeft elk met de hand gebroken legendarisch blok ({m}){rage} 1 kans op {k} om een fossiel ei te verbergen — één enkele trekking per blok voor de hele collectie. Het type wordt daarna willekeurig gekozen uit de types die nog voor jou beschikbaar zijn: {n} eieren per type, 1 per speler en per type. Auto-Dig, bommen, runen en drankjes tellen nooit mee. De {DIGLING} blijft geheim tot hij uitkomt.',
      fp_rage: ' of vernietigd door je natuurlijke Woede', fp_done: 'Je hebt al een ei van elk beschikbaar type. Bravo!',
      disc_story_fossil: 'Een zware ovale vorm kwam los uit de rots: een fossiel ei van het type {t}. Er slaapt al millennia iets in…',
      src_pool: '🎲 1 kans op {k} per blok voor de hele fossielencollectie, willekeurig type',
      hunt: 'Onder {d} m kan een met de hand gebroken blok {m} een fossiel ei van de {e} verbergen: nog {r} / {c} te vinden, 1 per speler. Auto-Dig, bommen en runen tellen nooit mee.',
      no_creatures: 'Nog geen {DIGLINGS}. Laat een ei uitkomen in je broedmachine.',
      st_stored: 'Bewaard in je inventaris', incubate: '🪺 In de broedmachine leggen', need_incubator: 'Bouw eerst een broedmachine in 🏡 Mijn dorp (na het huis).',
      incubator_busy: 'Alle plaatsen in je broedmachine zijn bezet.',
      warm: '🔥 Warm', cold: '🥶 Koud: voeg steenkool toe', slowed: '😴 Vertraagd ({p} %): aai het!', paused: '⏸️ Gepauzeerd: aai het!', ready: '🐣 Klaar om uit te komen!',
      progress: 'Broeden: {p} %', fuel: 'Steenkool: {f} / {m}', fuel_left: '≈ {t} warmte', care_last: 'Laatst geaaid: {t} geleden', care_due: 'Opnieuw aaien vóór: {d}',
      care_late: 'Aaien {t} te laat', eta: 'Verwacht uitkomen (warm gehouden en geaaid): over {t}',
      add_fuel: '🔥 Toevoegen', fuel_qty: 'Steenkool toevoegen', stock: 'Je voorraad: {n}', pet: '🤲 Aaien', hatch: '🐣 Laten uitkomen',
      rules: 'Houd het ei warm ({f} steenkool per uur, max. reserve {m}) en aai het minstens om de {c} u. Zonder steenkool of aaien wacht het gewoon: het gaat nooit verloren. Duur: {d}.',
      petted: 'Je aait het ei… het trilt zachtjes. 💛', fueled: '{q} steenkool toegevoegd.', hatched: 'Het ei is uitgekomen: maak kennis met {n}! 🎉', incubated: 'Ei in de broedmachine gelegd.',
      found_toast: 'Ongelooflijk! Je vond een fossiel ei (nr. {n})! 🥚', err: 'Actie niet mogelijk.', e_rate: 'Te veel acties na elkaar: probeer het over {s} s opnieuw.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw, niets wordt dubbel geteld.',
      e_missing: 'Niet genoeg steenkool in je inventaris.', e_reserve_full: 'De reserve is te vol voor deze hoeveelheid (ruimte: {room}).', e_not_ready: 'Nog niet klaar.',
      rz_s_rare: 'Zeldzaam', rz_s_epique: 'Episch', rz_s_legendaire: 'Legendarisch', rz_rare: 'Zeldzame Resonantie', rz_epique: 'Epische Resonantie', rz_legendaire: 'Legendarische Resonantie', rz_aria: 'Filteren op Resonantie', rz_all: 'Alle', rz_help_btn: 'Resonanties',
      rz_help: 'Een {DIGLING} uit een {src} draagt soms een Resonantie: zeldzaam {r}%, episch {e}%, legendarisch {l}%. Ze verandert alleen het uiterlijk en blijft voor altijd. Andere eieren geven er geen.', rz_src: 'ei dat je tijdens het mijnen vond', rz_src_cave: 'ei dat je tijdens het mijnen vond of in een grot won',
      male: '♂ Mannetje', female: '♀ Vrouwtje', level: 'Niveau {n}', stamina: 'Uithouding {a} / {b}', variant: 'Variant: {v}', born: 'Uitgekomen op {d}', from_egg: 'Geboren uit ei nr. {n}, gevonden op {d}',
      stats: 'Statistieken', s_hp: 'LP', s_atk: 'Aanval', s_def: 'Verde\u00ADdiging', s_shield: 'Schild', s_speed: 'Initiatief', skills: 'Vaardigheden', active: 'Actief', passive: 'Passief',
      cost_cd: 'kost {c} · herlaad {s} s', test: 'TEST', soon_note: 'Binnenkort: niveaus, verzameltochten en meer. Voorlopig is je {DIGLING} een uniek stuk van je collectie.',
      disc_title: 'Fossiel ei ontdekt!', disc_story: 'Een zware ovale vorm vol barnsteenbarsten kwam los uit de rots. Er slaapt al millennia iets in…',
      disc_note: 'Het ligt in Collectie → 🎒 Inventaris → 🥚 Speciale voorwerpen. Het nummer is uniek en blijft dat ook.', disc_edition: '{e} · nr. {n} / {c}',
      incubation_soon: 'Bewaar het goed: broeden komt binnenkort.',
      e_incubation_closed: 'Eieren uitbroeden kan binnenkort.', e_no_incubator: 'Bouw eerst een broedmachine in je dorp.', e_incubator_busy: 'Alle plaatsen in je broedmachine zijn bezet.',
      i_title: 'Broedmachine', i_empty: 'Nog geen ei om uit te broeden.', i_public_soon: '🔒 Eieren uitbroeden kan binnenkort: bewaar je eieren, ze zijn veilig.', i_dur: '⏳ Komt uit in {t} als het warm blijft en geaaid wordt',
      i_place: '🪺 Dit ei plaatsen', i_heat: 'Warmte', i_heat_rate: '{f} steenkool/u · warme eieren: {a}', i_heat_enough: 'Warm genoeg', i_slots: 'Plaatsen', i_add: 'Ei toevoegen', i_pet_all: '🤲 Alle eieren aaien', petted_all: 'Je aait al je eieren… ze trillen zachtjes. 💛', i_s_ready: 'Klaar!', i_s_cold: 'Koud', i_s_care: 'Aaien', i_care: 'Zorg', i_heat_ok: '≈ {t}', i_heat_none: 'Koud', i_care_ok: 'Nog {t}', i_care_late: 'Nu!',
      i_fuel1: '+1 🔥', i_fuel_fill: 'Vullen (+{n})', i_left: 'Komt uit over ≈ {t}', i_paused: 'Gepauzeerd — er gaat niets verloren', i_rules: 'Regels',
      i_rules_txt: 'Je eieren delen de warmte: {f} steenkool/u en een reserve van {m} per ei (≈ {h}); zonder ei verbrandt er niets. Zorg: om de {c}. Zonder warmte of zorg pauzeert het broeden zonder verlies en gaat het verder zodra je iets doet. Berekend door de server, ook offline. Duur: {d}.',
      i_test: 'Proefei', i_test_c: 'Proef-{DIGLING}', i_test_note: 'Experimenteel ei: geen effect op klassement of bonussen, niet ruilbaar.', i_hatching: 'Uitkomen…', i_meet: 'Maak kennis met {n}!',
      i_sheet: 'Altijd in Collectie → 🦎 {DIGLINGS}.', i_see: '{n} bekijken', i_close: 'Sluiten', i_stock: 'Steenkool in voorraad: {n}', i_retry: 'Opnieuw',
      ch_referral: 'Peterschapscadeau', ch_admin: 'Proef', disc_title_ref: 'Peterschapsei ontvangen!', disc_story_ref: 'Je vrienden groeven diep: dit grote warme ei is je beloning. Er beweegt iets binnenin…',
      disc_title_test: 'Experimenteel ei ontvangen', disc_story_test: 'Een proefei om de broedmachine te proberen: leg het in de broedmachine van je dorp.',
      d_line: 'Dieet: {d}', x_got_bag: 'Proefbuit (niet bijgeschreven):', x_got_real: 'Toegevoegd aan je inventaris:', x_natural: '{n} vondsten volgens zijn dieet{d}', x_natural_none: 'Hier is niets voor zijn dieet ({d})', x_seed: '{p}%', x_seed_t: 'Zeldzame vondst: {p}% kans per tocht', x_sim: 'gesimuleerd dieet', x_bag: 'Proefinventaris (niet bijgeschreven)',
      x_natural_txt: 'De plek bepaalt wat er te vinden is, het dieet van de soort bepaalt wat je {DIGLING} meebrengt. Zaden zijn er voor elk dieet. Je hoeft hem nooit te voeren.', x_seed_sure: '🌱 Gegarandeerd zaadje na een lange reeks zonder.', x_seed_lv: 'Zaad: {p}% per tocht, waarvan +{b} door zijn niveau',
      xh_btn: 'Logboek', xh_title: 'XP-logboek', xh_none: 'Nog geen XP verdiend.', xh_never: 'Deze {DIGLING} verdient geen XP.', xh_max: 'Hoogste niveau: hij verdient geen XP meer.', xh_since: 'Logboek beschikbaar vanaf {d}.', xh_partial: 'Oudere XP staat niet in de lijst.', xh_all: 'Alle bronnen', xh_more: 'Meer tonen', xh_err: 'Logboek niet beschikbaar.', xh_cap: 'beperkt door het hoogste niveau', xh_lvl: 'Niveau {l} bereikt', xh_expedition: 'Verzamelen', xh_training: 'Training', xh_cave: 'Overwinning in grot', xh_survival: 'Overleven',
      t_xp: '{a} / {b} XP', t_max: 'Hoogste niveau', t_next: 'Niveau {l}: {b} per verzameltocht', t_lvl: 'Niveau {l}', t_line: 'Niveau {l} · {b}', t_ret: '+{n} XP bij terugkeer', t_gain: '+{n} XP', t_up: 'Niveau {l} bereikt!', t_go: 'Trainen', t_on: 'Traint in het kamp: nog {t}', t_done: 'Sessie afgelopen: zijn XP wacht in het kamp.', t_collect: 'Naar het kamp', s_trained: 'XP op te halen in het kamp', vm_train: '{n} in training', e_in_training: 'Je {DIGLING} traint in het kamp.',
      e_gear_full: 'Beide plaatsen zijn bezet: doe eerst een tas af.', g_title: 'Tassen', e_gear_away: 'Wacht tot hij terug is.', e_gear_none: 'Geen tas over: doe ze eerst bij een andere {DIGLING} af.', e_gear_same: 'Hij draagt deze tas al.', e_gear_unfit: 'Deze {DIGLING} kan geen tas dragen.',
      x_title: '🧺 Grondstoffen verzamelen', x_test: 'Gratis proef', x_pick: 'Kies een zone', x_go: 'Vertrek · {t} · ⚡{c}', x_tired: 'Rust: nog {t}',
      xa_depart: '🥾 Op weg naar het onbekende…', xa_explore: '🔎 Verkent de omgeving', xa_back: '🧭 Terug: hij heeft een plek gevonden!', xa_claim: '🧭 Plek onthullen',   // #188 : aventure
      x_depart: '🥾 Onderweg…', x_explore: '🔎 Verkent {z}', x_return: '🏃 Op de terugweg…', x_back: '🏡 Terug met buit!', x_left: 'Terug over {t}',
      x_claim: '🎒 Buit ophalen', x_got: 'Meegebrachte buit: {l} — in je inventaris', x_got_test: 'Proefbuit: {l} (niet bijgeschreven)', x_nothing: 'niets deze keer',
      x_test_loot: 'Totaal van je proeven (niet bijgeschreven): {l}', x_test_legacy: '🗄️ Oudere proeven, mijngrondstoffen verwijderd (niet bijgeschreven): {l}', x_old: 'oud', x_last_test: 'Laatste proefbuit (niet bijgeschreven): {l}', x_rules: 'Regels',
      x_rules_txt: 'Een verzameltocht duurt {d} en kost ⚡{c} uithouding. Uithouding komt thuis terug (+{r} per uur); je afwezigheid kost niets. Eén tocht tegelijk. Elke plek toont wat ze kan opleveren. De buit wordt bij vertrek getrokken en bij terugkeer opgehaald, maar één keer.',
      x_test_txt: 'Gratis proef: de buit wordt apart genoteerd en komt nooit in je inventaris.', x_last: 'Laatste buit: {l}',
      e_tired: 'Je {DIGLING} is te moe: laat hem rusten.', e_already_away: 'Je {DIGLING} is al op verkenning.', e_not_back: 'Nog niet terug.',
      e_nothing_to_claim: 'Buit al opgehaald.', e_explore_closed: 'Verkennen is nog niet open.', e_explore_soon: 'Verkenningen komen binnenkort.',
      egg_cave: 'Grottenei', disc_title_cave: 'De kolonie vertrouwt je een ei toe', disc_story_cave: 'Je hebt elke etappe van de grot doorstaan. Diep in het nest gloeit zacht een ei: geen enkele mijn verbergt er zo een.', e_in_cave: 'Je {DIGLING} is in gevecht.',
      // #286 — œuf des missions du premier du mois
      fd_goal: 'Voltooi al je dagelijkse missies en krijg dit ei', fd_got: 'Ei van de eerste van de maand gekregen!', fd_left: 'nog {t}', fd_see: 'Mijn ei bekijken', egg_first: 'Ei van de eerste van de maand', egg_rite: 'Grimoire-ei', fr_ritual: 'Spreuk — Grimoire van de Sluiers', src_ritual: '📖 Collectie → Grimoire: verzamel de gescheurde bladzijde en spreek de spreuk uit · 1 per account', disc_title_rite: 'Er is een ei verschenen!', disc_story_rite: 'De sluier ging open en liet dit ei achter. Bewaar het zo lang je wilt en broed het dan uit in een broedmachine.', fr_first_day: 'Missies van de eerste van de maand', found_toast_first: 'Al je missies zijn klaar: je krijgt een ei!', disc_title_first: 'Ei van de eerste van de maand!', disc_story_first: 'Je hebt al je dagelijkse missies voltooid. Bewaar het zo lang je wilt en broed het dan uit in een broedmachine.', src_first_day: '🌅 Voltooi al je dagelijkse missies op de eerste van een maand · 1 per account · volgende kans: {d}', src_first_day_now: '🌅 Vandaag: voltooi al je dagelijkse missies · 1 per account', src_first_day_off: '🌅 Missies van de eerste van de maand · 1 per account',
      egg_starter: 'Bemost ei', serial_open: 'nr. {n}', ch_starter: 'Eerste ei',
      starter_line: '🌱 Eerste ei: {b} / {g} blokken met de hand gebroken. Het komt uiterlijk bij blok {g} (Auto-Dig telt niet).',
      found_toast_starter: 'Je hebt je eerste ei gevonden! 🥚', disc_title_starter: 'Je eerste ei!',
      disc_story_starter: 'Tussen twee wortels genesteld: een klein, lauw ei vol mos. Binnenin spint iets zachtjes…',
      v_mine: '🦎 Mijn {DIGLINGS} ({n})', v_bestiary: '📖 Bestiarium {d}/{t}', b_unknown: '???', b_back: '← Bestiarium',
      b_secret: 'Broed een ei van deze soort uit om hem te ontdekken.', b_sources: 'Waar te vinden', b_none_src: 'Bron volgt later.',
      b_egg_held: '🥚 Je hebt een ei van deze soort.', b_mine: 'Jouw {DIGLINGS}', b_none_mine: 'Je hebt er nog geen.', b_empty: 'Nog geen soorten om te ontdekken.',
      src_mining: '⛏️ {m} met de hand gebroken vanaf {d} m · nog {r} / {c} eieren · 1 per speler', src_referral: '🤝 Peterschap: {n} petekinderen die {d} m halen',
      src_starter: '🌱 Eerste ei: door blokken met de hand te breken, 1 per account', r_commun: 'Gewoon', r_peu_commun: 'Ongewoon', r_rare: 'Zeldzaam', r_epique: 'Episch', r_legendaire: 'Legendarisch',
      e_incubator_incompatible: 'Deze broedmachine accepteert dit soort ei niet.',
      e_event_incubator_required: 'Dit evenementei kan alleen in de Evenementbroedmachine uitbroeden.', e_ordinary_incubator_required: 'De Evenementbroedmachine is alleen voor evenementeieren.',
      need_event_inc: '❄️ Evenementei: het broedt in de Evenementbroedmachine van je dorp.', build_inc: '🏗️ Broedmachine bouwen', open_village: '🏡 Dorp openen',
      i_wrong_event: 'Evenementei: laat het uitbroeden in de Evenementbroedmachine.', i_wrong_ordinary: 'Deze broedmachine is alleen voor evenementeieren.', i_event_tag: '❄️ Evenement',
      st_title: '🌱 Je eerste ei', st_gift: 'Gratis · 1 per account', st_blocks: '{b} / {g} blokken', st_help: 'Breek blokken met de hand: je eerste ei kan bij elk blok verschijnen, en uiterlijk bij blok {g}. Auto-Dig en bommen tellen niet. Anders dan de fossiele eieren in beperkte oplage.', st_help_btn: 'Hoe werkt het?', rules_btn: 'Regels van het broeden', disc_secret: 'De {DIGLING} die erin slaapt, blijft een geheim tot het uitkomt.', disc_inv: '🎒 Bekijk mijn ei', disc_ok: 'Geweldig!', disc_congrats: 'Bravo!', b_count: 'Ontdekte soorten: {d} / {t}', b_test_note: 'Je proef-{DIGLING} telt niet mee in het bestiarium.', b_type: 'Type', b_rarity: 'Zeldzaamheid',
      cat_title: 'Katalysatoren', cat_get: '⚗️ Katalysatoren maken', cat_build: '⚗️ De Alchemistenwerkplaats bouwen', cat_need: 'Eerst warm en geaaid.', cat_eta: 'Nog {a} → {b}', cat_eta_ready: 'Nog {a} → klaar om uit te komen',
      cat_loss: '⚠️ {l} van deze katalysator gaat verloren.', cat_smaller: '{n} volstaat.', cat_use: 'Gebruiken', cat_use_loss: 'Toch gebruiken', cat_cancel: 'Annuleren', cat_stock: 'in voorraad: {n}',
      cat_done: '−{g} broedtijd · nog {t}', cat_done_ready: '−{g} broedtijd · je ei is klaar om uit te komen! ✨',
      e_catalyst_waste: 'Een deel zou verloren gaan: bevestig of kies een kleinere katalysator. Er is niets gebruikt.', e_catalyst_cold: 'Voeg eerst steenkool toe: er is niets gebruikt.', e_catalyst_care: 'Aai eerst je ei: er is niets gebruikt.',
      e_catalyst_test: 'Een testei behoudt zijn echte tijd: geen katalysatoren.', e_catalyst_off: 'Katalysatoren zijn gepauzeerd. Je voorraad blijft bewaard.', e_no_catalyst: 'Je hebt deze katalysator niet meer.', e_recipe_changed: 'Het effect van deze katalysator is net gewijzigd: controleer het. Er is niets gebruikt.',
      loading: 'Laden…', d: 'd', h: 'u', m: 'min',
      egg_xmas: 'Kerstei', disc_title_xmas: 'Je kerstcadeau!', disc_kicker_xmas: '🎄 Vrolijk kerstfeest!',
      disc_story_xmas: 'Een berijpt ei met een rood lint wachtte op je onder de kerstboom. Vrolijk kerstfeest en een fijn 2027! Houd het warm in je broedmachine om het te laten uitkomen.',
      found_toast_xmas: 'Kerstcadeau: er wacht een berijpt ei op je! 🎄', xmas_gift: '🎁 Gratis van {a} tot {b} · 1 per account',
      src_holiday: '🎄 Kerstcadeau 2026: voor elk account dat inlogt van {a} tot {b}', src_holiday_past: '🎄 Kerstcadeau 2026 (gegeven van {a} tot {b})',
      vm_back_list: '← {DIGLINGS}', vm_title: '🦎 Mijn {DIGLINGS}', vm_count: '{n} {DIGLINGS}', vm_one: '1 {DIGLING}', vm_open: 'Mijn {DIGLINGS} bekijken',
      vm_away: '{n} aan het verzamelen', vm_back: '{n} buit klaar', vm_ready: '{n} klaar om te vertrekken',
      vm_none: 'Nog geen {DIGLING}. Breek blokken met de hand: je eerste ei verschijnt uiterlijk bij blok {g}, laat het daarna uitkomen in een broedmachine.',
      vm_none_egg: 'Nog geen {DIGLING}: laat je ei uitkomen in een broedmachine.', vm_none_short: 'Nog geen {DIGLING}: vind een ei door met de hand te graven en laat het uitkomen in een broedmachine.',
      s_idle: 'In rust', s_ready: '✅ Klaar om te vertrekken', s_done: '🌙 Klaar voor vandaag',
      x_paused: 'Gewone verzameltochten zijn gepauzeerd.', x_daily: 'Tochten vandaag: {u} / {m}', x_daily_done: 'Kom morgen terug (over {t}).',
      x_rules_givre: 'Plekken die alleen deze soort bereikt, naast de gewone verzameltochten. Een tocht duurt {d} en kost ⚡{c}. {m} tochten per dag voor je account, alle plekken samen (middernacht, Brusselse tijd), één tegelijk. Elke tocht brengt de grondstof van de plek en wat hout mee; niveau en tas verhogen dit niet.',
      e_daily_limit: 'Vandaag geen speciale tocht meer: kom morgen terug. Gewone verzameltochten kunnen nog.', e_givre_off: 'Deze speciale tochten zijn gepauzeerd.',
    },
    es: {
      // #252 — fiche et activités
      vm_adv: '{n} descubriendo', vm_found: '{n} lugar(es) descubierto(s)', tb_act: 'Actividad', tb_about: 'Resumen', tb_skill: 'Habilidades', tb_train: 'Entrenamiento', tb_gear: 'Equipo', tb_aria: 'Secciones de la ficha', sh_harvest: 'Puede recoger', sh_places: 'Ver los lugares', sh_ability: 'Capacidad en combate', sh_camp: 'Sesiones en el campo', sh_busy: 'Ocupado por ahora.', x_adv: '🧭 Descubrimiento',
      hd_title: '🥚 Huevos ocultos', hd_line: 'Un bloque normal roto a mano puede esconder uno, desde {d} m.', hd_done: 'Has encontrado todos los huevos ocultos. ¡Bravo!', hd_from: 'desde {d} m', hd_got: 'encontrado',
      hd_help: 'Un solo sorteo por bloque. {odds} Cada huevo se encuentra una vez por cuenta, y llegarán más. Los bloques legendarios y el diamante tienen su propio sorteo: la colección fósil. Ni el Auto-Dig, ni las bombas, ni las runas, ni la Furia cuentan.',
      hd_odds: '{r}: 1 posibilidad entre {k}, como muy tarde tras {g} bloques.', o_hidden: 'Ocultos', src_hidden: '⛏️ Oculto bajo un bloque normal roto a mano desde {d} m · 1 por cuenta',
      // #244 — provenance d'un œuf
      fr_hidden: 'Huevo oculto', fr_fossil: 'Huevo fósil', fr_starter: 'Primer huevo, encontrado picando a mano', fr_progress: '{d} m alcanzados', fr_cave: 'Nido de una cueva salvaje, nivel {n}', fr_holiday: 'Regalo de Navidad', fr_referral: 'Regalo por invitar', fr_test: 'Huevo de prueba', fr_unknown: 'Origen no registrado', fr_about: 'hacia los {d} m', fr_several: 'bloque exacto desconocido', fr_unrecorded: 'bloque no registrado', fr_rage: 'destruido por tu Furia', fr_help_btn: '¿De dónde vienen los huevos?',
      fr_help_h: 'Huevos ocultos: bajo un bloque normal roto a mano. {odds}', fr_help_f: 'Huevos fósiles, en número limitado: {m}, a mano{rage} desde {d} m, 1 posibilidad entre {k}.', fr_help_r: 'La rareza del huevo no depende de la del bloque: un bloque común puede ocultar un huevo épico. El nombre del bloque solo aparece cuando el juego está seguro.',
      found_toast_hidden: '¡Has encontrado un huevo oculto! 🥚', disc_title_hidden: '¡Huevo oculto descubierto!', disc_story_hidden: 'Dormía bajo un bloque de lo más normal. Haz que nazca para descubrir el {DIGLING} que esconde.',
      bf_btn: 'Filtros', bf_search: 'Nombre, tipo, rareza', bf_ph: 'Buscar', bf_clear: 'Borrar la búsqueda', bf_depth: 'Profundidad', bf_upto: 'hasta {d} m', bf_count: 'Resultados: {n}', hd_more: 'Ver los {t} huevos y su profundidad', bf_type: 'Tipo', bf_rar: 'Rareza', bf_diet: 'Dieta', bf_all: 'Todos', bf_none: 'Ningún {DIGLING} coincide.', bf_secret: 'El nombre y la dieta solo aparecen tras la eclosión.', bf_reset: 'Mostrar todo',
      egg_progress: 'Huevo de progresión', disc_title_progress: '¡Huevo de progresión descubierto!', disc_title_group: '¡{n} huevos de progresión descubiertos!',
      disc_story_progress: 'Has llegado a {d} m: este huevo es para ti.', disc_story_progress_first: 'Has llegado a {d} m: este huevo es para ti. Hazlo eclosionar y tu {DIGLING} explorará y traerá recursos para tu aldea.',
      disc_story_group: 'Has alcanzado estas profundidades: estos huevos son para ti. Hazlos eclosionar y tus {DIGLINGS} explorarán para tu aldea.', found_toast_progress: '¡Huevo de progresión descubierto a {d} m! 🥚', found_toast_group: '¡Te esperan {n} huevos de progresión! 🥚',
      src_progress: '⛏️ Garantizado al llegar a {d} m · 1 por cuenta', o_all: 'Todos', o_progress: 'Progresión', o_fossil: 'Fósiles', o_cave: 'Cuevas', src_cave: '🕳️ En el nido de las cuevas salvajes, nivel {n} · 1 por cuenta', o_event: 'Eventos', o_other: 'Otros', o_aria: 'Filtrar por origen', o_none: 'Aún no hay {DIGLINGS} de esta familia.',
      pg_title: '⛏️ Huevos de progresión', pg_count: '{o} / {t}', pg_help_btn: '¿Cómo funciona?', pg_help: 'Cada profundidad que alcanzas te da un huevo, garantizado y una sola vez por cuenta. Todo cuenta para bajar, también el Auto-Dig. Una nueva temporada nunca vuelve a dar el mismo huevo.',
      pg_got: '{d} m: huevo recibido', pg_todo: '{d} m: por alcanzar', pg_view: 'Ver mis huevos', disc_secret_group: 'Los {DIGLINGS} que duermen dentro seguirán siendo un misterio hasta que nazcan.',
      an_title: '{n} cobra vida', an_note: 'Demostración: no se une a tus {DIGLINGS}.', an_before: 'Imagen fija', an_idle: 'Reposo', an_walk: 'Marcha', an_toggle: 'Animar los {DIGLINGS} en este dispositivo', an_reduced: 'Tu dispositivo pide menos animaciones: imágenes fijas.',
      tab_special: '🥚 Objetos especiales', tab_creatures: '🦎 {DIGLINGS}', sandbox: 'Vista previa: huevos y carbón de PRUEBA, reloj acelerado (×{k}). Nada toca tu partida real.',
      egg: 'Huevo fósil', serial: 'n.º {n} / {c}', serial_test: 'n.º {n} (PRUEBA)', found: 'Encontrado el {d}', edition: '{e}',
      no_special: 'Aún no tienes objetos especiales. Los huevos fósiles son extremadamente raros: ¡sigue cavando!',
      talent_soon: 'pronto activo',
      hunt_leg: 'Por debajo de {d} m, cada bloque legendario ({m}) roto a mano puede esconder un huevo fósil de la {e}: quedan {r} / {c} por descubrir, 1 por jugador. Ni el Auto-Dig, ni las bombas, ni las runas cuentan.',
      src_mining_leg: '⛏️ Bloque legendario {m} roto a mano desde {d} m · quedan {r} / {c} huevos · 1 por jugador',
      fp_title: '🦴 Colección fósil', fp_line: '{o} tipo(s) por encontrar · quedan {r} / {c} huevos', fp_owned: 'conseguido', fp_sold: 'agotado', fp_help_btn: '¿Cómo funciona?',
      fp_help: 'Por debajo de {d} m, cada bloque legendario ({m}) roto a mano{rage} tiene 1 posibilidad entre {k} de esconder un huevo fósil — un único sorteo por bloque para toda la colección. Después, el tipo se elige al azar entre los que aún tienes disponibles: {n} huevos por tipo, 1 por jugador y por tipo. Ni el Auto-Dig, ni las bombas, ni las runas, ni las pociones cuentan. El {DIGLING} sigue siendo un secreto hasta que eclosiona.',
      fp_rage: ' o destruido por tu Furia natural', fp_done: 'Ya tienes un huevo de cada tipo disponible. ¡Bravo!',
      disc_story_fossil: 'Una forma ovalada y pesada se ha desprendido de la roca: un huevo fósil de tipo {t}. Algo duerme dentro desde hace milenios…',
      src_pool: '🎲 1 posibilidad entre {k} por bloque para toda la colección fósil, tipo al azar',
      hunt: 'Por debajo de {d} m, un bloque de {m} roto a mano puede esconder un huevo fósil de la {e}: quedan {r} / {c} por descubrir, 1 por jugador. Ni el Auto-Dig, ni las bombas, ni las runas cuentan.',
      no_creatures: 'Aún no tienes {DIGLINGS}. Haz eclosionar un huevo en tu incubadora.',
      st_stored: 'Guardado en tu inventario', incubate: '🪺 Poner en la incubadora', need_incubator: 'Primero construye una incubadora en 🏡 Mi aldea (después de la casa).',
      incubator_busy: 'Todos los huecos de tu incubadora están ocupados.',
      warm: '🔥 Caliente', cold: '🥶 Frío: añade carbón', slowed: '😴 Ralentizado ({p} %): ¡acarícialo!', paused: '⏸️ En pausa: ¡acarícialo!', ready: '🐣 ¡Listo para eclosionar!',
      progress: 'Incubación: {p} %', fuel: 'Carbón: {f} / {m}', fuel_left: '≈ {t} de calor', care_last: 'Última caricia: hace {t}', care_due: 'Próxima caricia antes de: {d}',
      care_late: 'Caricia atrasada desde hace {t}', eta: 'Eclosión estimada (caliente y acariciado): en {t}',
      add_fuel: '🔥 Añadir', fuel_qty: 'Carbón a añadir', stock: 'Tu reserva: {n}', pet: '🤲 Acariciar', hatch: '🐣 Eclosionar',
      rules: 'Mantén el huevo caliente ({f} carbón por hora, reserva máx. {m}) y acarícialo al menos cada {c} h. Sin carbón o sin caricias, simplemente espera: nunca se pierde. Duración: {d}.',
      petted: 'Acaricias el huevo… tiembla suavemente. 💛', fueled: '{q} de carbón añadido.', hatched: 'El huevo ha eclosionado: ¡te presentamos a {n}! 🎉', incubated: 'Huevo colocado en la incubadora.',
      found_toast: '¡Increíble! ¡Has encontrado un huevo fósil (n.º {n})! 🥚', err: 'Acción imposible.', e_rate: 'Demasiadas acciones seguidas: vuelve a intentarlo en {s} s.', e_net: 'Red no disponible: vuelve a intentarlo, nada contará dos veces.',
      e_missing: 'No tienes suficiente carbón en tu inventario.', e_reserve_full: 'La reserva está demasiado llena para esa cantidad (espacio: {room}).', e_not_ready: 'Aún no está listo.',
      rz_s_rare: 'Rara', rz_s_epique: 'Épica', rz_s_legendaire: 'Legendaria', rz_rare: 'Resonancia rara', rz_epique: 'Resonancia épica', rz_legendaire: 'Resonancia legendaria', rz_aria: 'Filtrar por Resonancia', rz_all: 'Todos', rz_help_btn: 'Resonancias',
      rz_help: 'Un {DIGLING} nacido de un {src} a veces lleva una Resonancia: rara {r} %, épica {e} %, legendaria {l} %. Solo cambia su aspecto y dura para siempre. Los demás huevos no la dan.', rz_src: 'huevo encontrado al minar', rz_src_cave: 'huevo encontrado al minar o ganado en una cueva',
      male: '♂ Macho', female: '♀ Hembra', level: 'Nivel {n}', stamina: 'Energía {a} / {b}', variant: 'Variante: {v}', born: 'Eclosionó el {d}', from_egg: 'Nacido del huevo n.º {n}, encontrado el {d}',
      stats: 'Estadísticas', s_hp: 'PV', s_atk: 'Ataque', s_def: 'Defensa', s_shield: 'Escudo', s_speed: 'Iniciativa', skills: 'Habilidades', active: 'Activa', passive: 'Pasiva',
      cost_cd: 'coste {c} · recarga {s} s', test: 'PRUEBA', soon_note: 'Próximamente: niveles, recolecciones y más. Por ahora, tu {DIGLING} es una pieza única de tu colección.',
      disc_title: '¡Huevo fósil descubierto!', disc_story: 'Una forma ovalada y pesada, agrietada de ámbar, se ha desprendido de la roca. Algo duerme dentro desde hace milenios…',
      disc_note: 'Está guardado en Colección → 🎒 Inventario → 🥚 Objetos especiales. Su número es único y lo seguirá siendo.', disc_edition: '{e} · n.º {n} / {c}',
      incubation_soon: 'Guárdalo bien: la incubación llegará pronto.',
      e_incubation_closed: 'La incubación de huevos abrirá pronto.', e_no_incubator: 'Primero construye una incubadora en tu aldea.', e_incubator_busy: 'Todos los huecos de tu incubadora están ocupados.',
      i_title: 'Incubadora', i_empty: 'Aún no tienes huevos que incubar.', i_public_soon: '🔒 La incubación de huevos abrirá pronto: guarda tus huevos, están a salvo.', i_dur: '⏳ Eclosiona en {t} con calor y caricias',
      i_place: '🪺 Colocar este huevo', i_heat: 'Calor', i_heat_rate: '{f} de carbón/h · huevos al calor: {a}', i_heat_enough: 'Calor suficiente', i_slots: 'Huecos', i_add: 'Añadir un huevo', i_pet_all: '🤲 Acariciar todos', petted_all: 'Acaricias todos tus huevos… tiemblan suavemente. 💛', i_s_ready: '¡Listo!', i_s_cold: 'Frío', i_s_care: 'Acariciar', i_care: 'Cuidados', i_heat_ok: '≈ {t}', i_heat_none: 'Frío', i_care_ok: 'Quedan {t}', i_care_late: '¡Ahora!',
      i_fuel1: '+1 🔥', i_fuel_fill: 'Llenar (+{n})', i_left: 'Eclosiona en ≈ {t}', i_paused: 'En pausa — no se pierde nada', i_rules: 'Reglas',
      i_rules_txt: 'Tus huevos comparten el calor: {f} de carbón/h y una reserva de {m} por huevo (≈ {h}); sin huevos que calentar no se gasta nada. Cuidados: cada {c}. Sin calor o sin cuidados, la incubación se pausa sin perder nada y sigue en cuanto actúas. Calculado por el servidor, incluso sin conexión. Duración: {d}.',
      i_test: 'Huevo de prueba', i_test_c: '{DIGLING} de prueba', i_test_note: 'Huevo experimental: sin efecto en la clasificación ni bonus, no intercambiable.', i_hatching: 'Eclosionando…', i_meet: '¡Te presentamos a {n}!',
      i_sheet: 'Siempre en Colección → 🦎 {DIGLINGS}.', i_see: 'Ver a {n}', i_close: 'Cerrar', i_stock: 'Carbón en reserva: {n}', i_retry: 'Reintentar',
      ch_referral: 'Regalo de padrino', ch_admin: 'Prueba', disc_title_ref: '¡Huevo de padrino recibido!', disc_story_ref: 'Tus ahijados cavaron hondo: este gran huevo tibio es tu recompensa. Algo se mueve dentro…',
      disc_title_test: 'Huevo experimental recibido', disc_story_test: 'Un huevo de prueba para probar la incubadora: colócalo en la incubadora de tu aldea.',
      d_line: 'Dieta: {d}', x_got_bag: 'Botín de prueba (no acreditado):', x_got_real: 'Añadido a tu inventario:', x_natural: '{n} hallazgos según su dieta{d}', x_natural_none: 'Aquí no hay nada para su dieta ({d})', x_seed: '{p} %', x_seed_t: 'Hallazgo raro: {p} % de probabilidad por salida', x_sim: 'dieta simulada', x_bag: 'Inventario de prueba (no acreditado)',
      x_natural_txt: 'El lugar decide lo que se puede encontrar y la dieta de la especie decide lo que trae tu {DIGLING}. Las semillas son para todas las dietas. Nunca hace falta alimentarlo.', x_seed_sure: '🌱 Semilla garantizada tras una larga racha sin ninguna.', x_seed_lv: 'Semilla: {p} % por salida, con +{b} por su nivel',
      xh_btn: 'Historial', xh_title: 'Historial de XP', xh_none: 'Todavía no ha ganado XP.', xh_never: 'Este {DIGLING} no gana XP.', xh_max: 'Nivel máximo: ya no gana XP.', xh_since: 'Historial disponible desde el {d}.', xh_partial: 'Las ganancias anteriores no se detallan.', xh_all: 'Todas las fuentes', xh_more: 'Ver más', xh_err: 'Historial no disponible.', xh_cap: 'limitado por el nivel máximo', xh_lvl: 'Nivel {l} alcanzado', xh_expedition: 'Recolección', xh_training: 'Entrenamiento', xh_cave: 'Victoria en cueva', xh_survival: 'Supervivencia',
      t_xp: '{a} / {b} XP', t_max: 'Nivel máximo', t_next: 'Nivel {l}: {b} por recolección', t_lvl: 'Nivel {l}', t_line: 'Nivel {l} · {b}', t_ret: '+{n} XP al volver', t_gain: '+{n} XP', t_up: '¡Nivel {l} alcanzado!', t_go: 'Entrenar', t_on: 'Entrena en el campo: quedan {t}', t_done: 'Sesión terminada: su XP espera en el campo.', t_collect: 'Ir al campo', s_trained: 'XP por recoger en el campo', vm_train: '{n} entrenando', e_in_training: 'Tu {DIGLING} está entrenando en el campo.',
      e_gear_full: 'Los dos espacios están ocupados: quita antes un zurrón.', g_title: 'Zurrones', e_gear_away: 'Espera a que vuelva.', e_gear_none: 'No queda ningún zurrón: quítaselo antes a otro {DIGLING}.', e_gear_same: 'Ya lleva este zurrón.', e_gear_unfit: 'Este {DIGLING} no puede llevar zurrón.',
      x_title: '🧺 Recolección de recursos', x_test: 'Prueba gratuita', x_pick: 'Elige una zona', x_go: 'Partir · {t} · ⚡{c}', x_tired: 'Descanso: quedan {t}',
      xa_depart: '🥾 Rumbo a lo desconocido…', xa_explore: '🔎 Explora los alrededores', xa_back: '🧭 De vuelta: ¡ha encontrado un lugar!', xa_claim: '🧭 Revelar el lugar',   // #188 : aventure
      x_depart: '🥾 En camino…', x_explore: '🔎 Explora {z}', x_return: '🏃 De regreso…', x_back: '🏡 ¡De vuelta con botín!', x_left: 'Vuelve en {t}',
      x_claim: '🎒 Recoger el botín', x_got: 'Botín traído: {l} — añadido a tu inventario', x_got_test: 'Botín de prueba: {l} (no acreditado)', x_nothing: 'nada esta vez',
      x_test_loot: 'Total de tus pruebas (no acreditado): {l}', x_test_legacy: '🗄️ Pruebas antiguas, recursos de mina retirados (no acreditados): {l}', x_old: 'antiguo', x_last_test: 'Último botín de prueba (no acreditado): {l}', x_rules: 'Reglas',
      x_rules_txt: 'Una recolección dura {d} y cuesta ⚡{c} de energía. La energía vuelve en casa (+{r} por hora); tu ausencia no cuesta nada. Una sola salida a la vez. Cada lugar muestra lo que puede dar. El botín se sortea al salir y se recoge al volver, una sola vez.',
      x_test_txt: 'Prueba gratuita: el botín se anota aparte y nunca entra en tu inventario.', x_last: 'Último botín: {l}',
      e_tired: 'Tu {DIGLING} está demasiado cansado: déjalo descansar.', e_already_away: 'Tu {DIGLING} ya está explorando.', e_not_back: 'Aún no ha vuelto.',
      e_nothing_to_claim: 'Botín ya recogido.', e_explore_closed: 'La exploración aún no está abierta.', e_explore_soon: 'Las exploraciones llegan pronto.',
      egg_cave: 'Huevo cavernícola', disc_title_cave: 'La colonia te confía un huevo', disc_story_cave: 'Has superado cada etapa de la cueva. Al fondo del nido, un huevo brilla suavemente: ninguna mina esconde uno igual.', e_in_cave: 'Tu {DIGLING} está en combate.',
      // #286 — œuf des missions du premier du mois
      fd_goal: 'Completa todas tus misiones del día para conseguir este huevo', fd_got: '¡Huevo del primero de mes conseguido!', fd_left: 'quedan {t}', fd_see: 'Ver mi huevo', egg_first: 'Huevo del primero de mes', egg_rite: 'Huevo del Grimorio', fr_ritual: 'Conjuro — Grimorio de los Velos', src_ritual: '📖 Colección → Grimorio: reúne la página rota y pronuncia el conjuro · 1 por cuenta', disc_title_rite: '¡Ha aparecido un huevo!', disc_story_rite: 'El velo se levantó y dejó este huevo. Guárdalo todo el tiempo que quieras y luego incúbalo en una incubadora.', fr_first_day: 'Misiones del primero de mes', found_toast_first: 'Has completado todas tus misiones: ¡recibes un huevo!', disc_title_first: '¡Huevo del primero de mes!', disc_story_first: 'Has completado todas tus misiones del día. Guárdalo todo el tiempo que quieras y luego hazlo eclosionar en una incubadora.', src_first_day: '🌅 Completa todas tus misiones del día un primero de mes · 1 por cuenta · próxima ocasión: {d}', src_first_day_now: '🌅 Hoy: completa todas tus misiones del día · 1 por cuenta', src_first_day_off: '🌅 Misiones del primero de mes · 1 por cuenta',
      egg_starter: 'Huevo musgoso', serial_open: 'n.º {n}', ch_starter: 'Primer huevo',
      starter_line: '🌱 Primer huevo: {b} / {g} bloques rotos a mano. Llega como muy tarde en el bloque {g} (el Auto-Dig no cuenta).',
      found_toast_starter: '¡Has encontrado tu primer huevo! 🥚', disc_title_starter: '¡Tu primer huevo!',
      disc_story_starter: 'Entre dos raíces, un pequeño huevo tibio cubierto de musgo. Algo ronronea suavemente dentro…',
      v_mine: '🦎 Mis {DIGLINGS} ({n})', v_bestiary: '📖 Bestiario {d}/{t}', b_unknown: '???', b_back: '← Bestiario',
      b_secret: 'Haz eclosionar un huevo de esta especie para descubrirla.', b_sources: 'Dónde encontrarla', b_none_src: 'Fuente próximamente.',
      b_egg_held: '🥚 Tienes un huevo de esta especie.', b_mine: 'Tus {DIGLINGS}', b_none_mine: 'Aún no tienes ninguna.', b_empty: 'Aún no hay especies por descubrir.',
      src_mining: '⛏️ {m} roto a mano desde {d} m · quedan {r} / {c} huevos · 1 por jugador', src_referral: '🤝 Padrinazgo: {n} ahijados que llegan a {d} m',
      src_starter: '🌱 Primer huevo: rompiendo bloques a mano, 1 por cuenta', r_commun: 'Común', r_peu_commun: 'Poco común', r_rare: 'Rara', r_epique: 'Épica', r_legendaire: 'Legendaria',
      e_incubator_incompatible: 'Esta incubadora no acepta este tipo de huevo.',
      e_event_incubator_required: 'Este huevo de evento solo se incuba en la Incubadora de eventos.', e_ordinary_incubator_required: 'La Incubadora de eventos está reservada a los huevos de evento.',
      need_event_inc: '❄️ Huevo de evento: se incuba en la Incubadora de eventos de tu aldea.', build_inc: '🏗️ Construir la incubadora', open_village: '🏡 Abrir la aldea',
      i_wrong_event: 'Huevo de evento: incúbalo en la Incubadora de eventos.', i_wrong_ordinary: 'Esta incubadora está reservada a los huevos de evento.', i_event_tag: '❄️ Evento',
      st_title: '🌱 Tu primer huevo', st_gift: 'Gratis · 1 por cuenta', st_blocks: '{b} / {g} bloques', st_help: 'Rompe bloques a mano: tu primer huevo puede aparecer en cualquier bloque, y como muy tarde en el bloque {g}. El Auto-Dig y las bombas no cuentan. Distinto de los huevos fósiles de edición limitada.', st_help_btn: '¿Cómo funciona?', rules_btn: 'Reglas de la incubación', disc_secret: 'El {DIGLING} que duerme dentro seguirá siendo un misterio hasta que eclosione.', disc_inv: '🎒 Ver mi huevo', disc_ok: '¡Genial!', disc_congrats: '¡Bravo!', b_count: 'Especies descubiertas: {d} / {t}', b_test_note: 'Tu {DIGLING} de prueba no cuenta en el bestiario.', b_type: 'Tipo', b_rarity: 'Rareza',
      cat_title: 'Catalizadores', cat_get: '⚗️ Fabricar catalizadores', cat_build: '⚗️ Construir el Taller de alquimia', cat_need: 'Primero caliente y acariciado.', cat_eta: 'Quedan {a} → {b}', cat_eta_ready: 'Quedan {a} → listo para eclosionar',
      cat_loss: '⚠️ Se perderán {l} de este catalizador.', cat_smaller: 'Bastaría con {n}.', cat_use: 'Usar', cat_use_loss: 'Usar de todos modos', cat_cancel: 'Cancelar', cat_stock: 'en reserva: {n}',
      cat_done: '−{g} de incubación · quedan {t}', cat_done_ready: '−{g} de incubación · ¡tu huevo está listo para eclosionar! ✨',
      e_catalyst_waste: 'Se perdería una parte: confirma o elige un catalizador más pequeño. No se ha usado nada.', e_catalyst_cold: 'Añade antes carbón: no se ha usado nada.', e_catalyst_care: 'Acaricia antes tu huevo: no se ha usado nada.',
      e_catalyst_test: 'Un huevo de prueba conserva su tiempo real: sin catalizadores.', e_catalyst_off: 'Los catalizadores están en pausa. Tu reserva se conserva.', e_no_catalyst: 'Ya no tienes este catalizador.', e_recipe_changed: 'El efecto de este catalizador acaba de cambiar: compruébalo. No se ha usado nada.',
      loading: 'Cargando…', d: 'd', h: 'h', m: 'min',
      egg_xmas: 'Huevo de Navidad', disc_title_xmas: '¡Tu regalo de Navidad!', disc_kicker_xmas: '🎄 ¡Feliz Navidad!',
      disc_story_xmas: 'Un huevo escarchado, atado con una cinta roja, te esperaba al pie del árbol. ¡Feliz Navidad y feliz 2027! Mantenlo caliente en tu incubadora para que eclosione.',
      found_toast_xmas: 'Regalo de Navidad: ¡te espera un huevo escarchado! 🎄', xmas_gift: '🎁 Gratis del {a} al {b} · 1 por cuenta',
      src_holiday: '🎄 Regalo de Navidad 2026: para cada cuenta conectada del {a} al {b}', src_holiday_past: '🎄 Regalo de Navidad 2026 (entregado del {a} al {b})',
      vm_back_list: '← {DIGLINGS}', vm_title: '🦎 Mis {DIGLINGS}', vm_count: '{n} {DIGLINGS}', vm_one: '1 {DIGLING}', vm_open: 'Ver mis {DIGLINGS}',
      vm_away: '{n} recolectando', vm_back: '{n} botín listo', vm_ready: '{n} listo(s) para partir',
      vm_none: 'Aún no tienes {DIGLING}. Rompe bloques a mano: tu primer huevo aparece como muy tarde en el bloque {g}; luego haz que eclosione en una incubadora.',
      vm_none_egg: 'Aún no tienes {DIGLING}: haz eclosionar tu huevo en una incubadora.', vm_none_short: 'Aún no tienes {DIGLING}: encuentra un huevo minando a mano y haz que eclosione en una incubadora.',
      s_idle: 'Descansando', s_ready: '✅ Listo para partir', s_done: '🌙 Salidas de hoy hechas',
      x_paused: 'Las recolecciones normales están en pausa.', x_daily: 'Salidas hoy: {u} / {m}', x_daily_done: 'Vuelve mañana (en {t}).',
      x_rules_givre: 'Lugares reservados a esta especie, además de sus recolecciones normales. Una salida dura {d} y cuesta ⚡{c}. {m} salidas al día para tu cuenta, sumando todos los lugares (medianoche, hora de Bruselas), una a la vez. Cada una trae el recurso del lugar y algo de madera; el nivel y el zurrón no lo aumentan.',
      e_daily_limit: 'No más salidas especiales hoy: vuelve mañana. Las recolecciones normales siguen disponibles.', e_givre_off: 'Estas salidas especiales están en pausa.',
    },
  };
  // #220 — italien (langue en aperçu) : « Mes Diglings » et bestiaire ; le reste du module garde l'anglais
  const IT = {
    // #286 — œuf des missions du premier du mois
    fd_goal: 'Completa tutte le missioni del giorno per ottenere questo uovo', fd_got: 'Uovo del primo del mese ottenuto!', fd_left: 'ancora {t}', fd_see: 'Vedi il mio uovo', egg_first: 'Uovo del primo del mese', egg_rite: 'Uovo del Grimorio', fr_ritual: 'Incantesimo — Grimorio dei Veli', src_ritual: '📖 Collezione → Grimorio: riunisci la pagina strappata e pronuncia l\'incantesimo · 1 per account', disc_title_rite: 'È apparso un uovo!', disc_story_rite: 'Il velo si è alzato e ha lasciato questo uovo. Conservalo quanto vuoi, poi fallo schiudere in un\'incubatrice.', fr_first_day: 'Missioni del primo del mese', found_toast_first: 'Hai completato tutte le missioni: ricevi un uovo!', disc_title_first: 'Uovo del primo del mese!', disc_story_first: 'Hai completato tutte le missioni del giorno. Conservalo quanto vuoi, poi fallo schiudere in un\'incubatrice.', src_first_day: '🌅 Completa tutte le missioni del giorno il primo di un mese · 1 per account · prossima occasione: {d}', src_first_day_now: '🌅 Oggi: completa tutte le missioni del giorno · 1 per account', src_first_day_off: '🌅 Missioni del primo del mese · 1 per account',
    // #244 — provenance d'un œuf
    fr_hidden: 'Uovo nascosto', fr_fossil: 'Uovo fossile', fr_starter: 'Primo uovo, trovato scavando a mano', fr_progress: '{d} m raggiunti', fr_cave: 'Nido di una grotta selvaggia, livello {n}', fr_holiday: 'Regalo di Natale', fr_referral: 'Regalo per gli inviti', fr_test: 'Uovo di prova', fr_unknown: 'Provenienza non registrata', fr_about: 'intorno a {d} m', fr_several: 'blocco esatto sconosciuto', fr_unrecorded: 'blocco non registrato', fr_rage: 'distrutto dalla tua Furia', fr_help_btn: 'Da dove vengono le uova?',
    fr_help_h: 'Uova nascoste: sotto un blocco comune rotto a mano. {odds}', fr_help_f: 'Uova fossili, in numero limitato: {m}, a mano{rage} da {d} m, 1 possibilità su {k}.', fr_help_r: 'La rarità dell\'uovo non dipende da quella del blocco: un blocco comune può nascondere un uovo epico. Il nome del blocco appare solo quando il gioco ne è certo.', found: 'Trovato il {d}', found_toast_hidden: 'Hai trovato un uovo nascosto! 🥚', found_toast: 'Incredibile! Hai trovato un uovo fossile (n. {n})! 🥚', fp_rage: ' o distrutto dalla tua Furia naturale',
    // #252 — fiche et activités
    x_seed_sure: '🌱 Seme garantito dopo una lunga serie senza semi.',
    vm_adv: '{n} alla scoperta', vm_found: '{n} luogo/i scoperto/i', tb_act: 'Attività', tb_about: 'Panoramica', tb_skill: 'Abilità', tb_train: 'Allenamento', tb_gear: 'Equipaggiamento', g_title: 'Borse', e_gear_full: 'Entrambi i posti sono occupati: togli prima una borsa.', e_gear_away: 'Aspetta il suo ritorno.', e_gear_none: 'Nessuna borsa riposta: toglila prima a un altro {DIGLING}.', e_gear_same: 'Indossa già questa borsa.', tb_aria: 'Sezioni della scheda', sh_harvest: 'Può raccogliere', sh_places: 'Vedi i luoghi', sh_ability: 'Capacità in combattimento', sh_camp: 'Sessioni al campo', sh_busy: 'Occupato per ora.', x_adv: '🧭 Scoperta',
    loading: 'Caricamento…', e_net: 'Rete non disponibile: riprova, nulla verrà contato due volte.',
    v_mine: '🦎 I miei {DIGLINGS} ({n})', v_bestiary: '📖 Bestiario {d}/{t}', b_unknown: '???', b_back: '← Bestiario', b_secret: 'Fai schiudere un uovo di questa specie per scoprirla.',
    b_sources: 'Dove trovarla', b_none_src: 'Fonte in arrivo.', b_egg_held: '🥚 Hai un uovo di questa specie.', b_mine: 'I tuoi {DIGLINGS}', b_none_mine: 'Non ne possiedi ancora.', b_empty: 'Nessuna specie da scoprire per ora.',
    b_count: 'Specie scoperte: {d} / {t}', b_test_note: 'Il tuo {DIGLING} di prova non entra nel bestiario.', d_line: 'Dieta: {d}',
    bf_btn: 'Filtri', bf_search: 'Nome, tipo, rarità', bf_ph: 'Cerca', bf_clear: 'Cancella la ricerca', bf_depth: 'Profondità', bf_upto: 'fino a {d} m', bf_count: 'Risultati: {n}', hd_more: 'Vedi le {t} uova e la loro profondità', bf_type: 'Tipo', bf_rar: 'Rarità', bf_diet: 'Dieta', bf_all: 'Tutti', bf_none: 'Nessun {DIGLING} corrisponde.', bf_secret: 'Nome e dieta appaiono solo dopo la schiusa.', bf_reset: 'Mostra tutto',
    r_commun: 'Comune', r_peu_commun: 'Non comune', r_rare: 'Rara', r_epique: 'Epica', r_legendaire: 'Leggendaria',
    o_all: 'Tutti', o_progress: 'Progressione', o_hidden: 'Nascosti', o_fossil: 'Fossili', o_cave: 'Grotte', o_event: 'Eventi', o_other: 'Altri', o_aria: 'Filtra per provenienza', o_none: 'Nessun {DIGLING} di questa famiglia per ora.',
    src_progress: '⛏️ Garantito raggiungendo {d} m · 1 per account', src_hidden: '⛏️ Nascosto sotto un blocco comune rotto a mano da {d} m · 1 per account', src_cave: '🕳️ Nel nido delle grotte selvagge, livello {n} · 1 per account',
    src_mining: '⛏️ {m} rotto a mano da {d} m · {r} / {c} uova rimaste · 1 per giocatore', src_mining_leg: '⛏️ Blocco leggendario {m} rotto a mano da {d} m · {r} / {c} uova rimaste · 1 per giocatore',
    src_pool: '🎲 1 possibilità su {k} per blocco per tutta la collezione fossile, tipo a caso', src_referral: '🤝 Inviti: {n} amici che raggiungono {d} m', src_starter: '🌱 Primo uovo: rompendo blocchi a mano, 1 per account',
    src_holiday: '🎄 Regalo di Natale 2026: offerto a ogni account che accede dal {a} al {b}', src_holiday_past: '🎄 Regalo di Natale 2026 (offerto dal {a} al {b})',
    pg_title: '⛏️ Uova di progressione', pg_help_btn: 'Come funziona?', pg_got: '{d} m: uovo ricevuto', pg_todo: '{d} m: da raggiungere', pg_view: 'Vedi le mie uova',
    pg_help: 'Ogni profondità raggiunta ti dà un uovo, garantito e una sola volta per account. Tutto conta per scendere, anche l\'Auto-Dig. Una nuova stagione non ridà un uovo già ricevuto.',
    hd_title: '🥚 Uova nascoste', hd_line: 'Un blocco comune rotto a mano può nasconderne uno, da {d} m.', hd_done: 'Hai trovato tutte le uova nascoste. Bravo!', hd_from: 'da {d} m', hd_got: 'trovato', hd_odds: '{r}: 1 possibilità su {k}, al più tardi dopo {g} blocchi.',
    hd_help: 'Una sola estrazione per blocco. {odds} Ogni uovo si trova una volta per account, e altri arriveranno. I blocchi leggendari e il diamante hanno la loro estrazione: la collezione fossile. Auto-Dig, bombe, rune e Furia non contano.',
    vm_title: '🦎 I miei {DIGLINGS}', vm_open: 'Vedi i miei {DIGLINGS}', vm_away: '{n} in raccolta', vm_back: '{n} bottino pronto', vm_ready: '{n} pronti a partire', vm_train: '{n} in allenamento',
    vm_none: 'Ancora nessun {DIGLING}. Rompi blocchi a mano: il tuo primo uovo appare al più tardi al blocco {g}, poi fallo schiudere in un\'incubatrice.',
    vm_none_egg: 'Ancora nessun {DIGLING}: fai schiudere il tuo uovo in un\'incubatrice.', vm_none_short: 'Ancora nessun {DIGLING}: trova un uovo scavando a mano, poi fallo schiudere in un\'incubatrice.',
    s_idle: 'A riposo', s_ready: '✅ Pronto a partire', s_done: '🌙 Uscite di oggi finite', s_trained: 'XP da ritirare al campo',
  };
  const Cards = typeof DigDiglingCards !== 'undefined' ? DigDiglingCards : require('./diglingCards');   // #252 : galerie de « Mes Diglings »
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = (_lang() === 'it' ? IT[key] : null) ?? d[key] ?? TXT.fr[key] ?? key;
    // #163 : {DIGLING} / {DIGLINGS} = nom collectif réglable (naming.js), puis variables du texte
    const named = typeof DigNaming !== 'undefined' ? DigNaming.apply(s, _lang()) : s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling');
    return named.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  const loc = o => (o && (o[_lang()] || (_lang() === 'it' && o.en) || o.fr || o.en)) || '';   // comme village.js
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const num = (n, d = 0) => Number(n || 0).toLocaleString(_lang(), { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const _date = iso => { try { return new Date(String(iso).includes('T') ? iso : `${String(iso).replace(' ', 'T')}Z`); } catch (_) { return null; } };
  const day = iso => { const d = _date(iso); return d ? d.toLocaleDateString(_lang(), { day: 'numeric', month: 'long' }) : ''; };
  /** #168 — jour de Bruxelles d'un instant ; `excl` : fin exclue (01/01 00:00) → dernier jour inclus (31/12). */
  const _hd = (iso, excl) => { const t = Date.parse(iso); if (!Number.isFinite(t)) return ''; try { return new Date(excl ? t - 1 : t).toLocaleDateString(_lang(), { day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' }); } catch (_) { return ''; } };
  /** Nom d'un œuf selon sa source : premier œuf, œuf de Noël (#168), sinon œuf fossilisé. */
  const _eggName = e => tr(e && e.ritual ? 'egg_rite' : e && e.firstDay ? 'egg_first' : e && e.holiday ? 'egg_xmas' : e && e.channel === 'starter' ? 'egg_starter' : e && e.channel === 'progress' ? 'egg_progress' : e && e.channel === 'cave' ? 'egg_cave' : e && e.channel === 'hidden' ? 'fr_hidden' : 'egg');   // #244 : un œuf caché n'est pas un fossile
  const when = iso => { const d = _date(iso); return d ? d.toLocaleString(_lang(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; };
  /** Durée courte localisée : « 4 j 3 h », « 3 h 12 min », « 12 min ». `exact` (#169) : minutes gardées au-delà d'un jour. */
  function dur(ms, exact = false) {
    const m = Math.max(1, Math.round(Number(ms || 0) / 60000));
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
    if (d) return `${d} ${tr('d')}${h ? ` ${h} ${tr('h')}` : ''}${exact && mi ? ` ${mi} ${tr('m')}` : ''}`;
    if (h) return `${h} ${tr('h')}${mi ? ` ${mi} ${tr('m')}` : ''}`;
    return `${mi} ${tr('m')}`;
  }
  /** #169 : effet d'un catalyseur — minutes réellement retirées par le serveur, puis temps restant (0 = prêt à éclore). */
  function _catMsg(gainMs, leftMs) {
    const g = `${num(Math.max(1, Math.round(gainMs / 60_000)))} ${tr('m')}`;
    return leftMs > 0 ? tr('cat_done', { g, t: dur(leftMs, true) }) : tr('cat_done_ready', { g });
  }
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }

  let api = null, data = null, flash = null, busy = false, redraw = null;
  let _loadedAt = 0;
  // Clé de requête conservée par action tant qu'elle n'a pas abouti (renvoi après coupure réseau = même clé)
  const pendingKeys = new Map();

  async function load(apiFn) {
    api = apiFn || api || (typeof _apiFetch === 'function' ? _apiFetch : null);
    if (!api) return null;
    let r = null;
    try { r = await api('GET', '/api/creatures?compact=1'); } catch (_) { r = null; }
    // #252 : coupure ou serveur occupé → le dernier état connu reste affiché, et c'est dit ; session fermée → plus rien
    if (!r || (!r.ok && (r.status >= 500 || r.status === 429))) { _stale = true; return null; }
    data = r.ok ? _unpack(r.data) : null; _stale = false;
    if (data && data.naming && typeof DigNaming !== 'undefined') DigNaming.set(data.naming);   // #163 : nom collectif du panel
    if (data && data.nowMs) _skew = data.nowMs - Date.now();
    _loadedAt = _dataAt = Date.now();
    return data;
  }
  let _dataAt = 0, _stale = false;
  /** Vue compacte (#252) : espèce, édition et lieux communs remis sur chaque Digling (mêmes objets partagés). */
  function _unpack(v) {
    if (!v || !v.packed) return v;
    const of = i => (i == null ? null : v.shared[i]);
    for (const c of v.creatures) { c.species = of(c.species); c.edition = of(c.edition); if (c.exploration) c.exploration.zones = of(c.exploration.zones); }
    delete v.packed; delete v.shared;
    return v;
  }
  /** #191 — incubations réelles déjà connues ici (écran de l'incubateur), au format de la carte du village ; null si rien de lu. */
  function mapIncubations() {
    if (!data || !data.nowMs || data.sandbox) return null;
    const list = data.eggs.filter(e => e.incubation && e.incubation.buildingId > 0).map(({ incubation: i }) => ({ id: i.id, buildingId: i.buildingId, ready: i.ready,
      progressMs: i.progressMs, durationMs: i.durationMs, speed: i.speed, timeScale: i.timeScale, heatMs: i.fuelRealMsLeft, careMs: Math.max(0, Date.parse(i.careDueAt) - data.nowMs) }));
    return { at: _dataAt, list };
  }
  const available = () => !!data;
  const sandbox = () => !!(data && data.sandbox);

  async function _act(kind, egg, extra = {}) {
    if (busy || !api) return;
    // #169 : accepter la perte ne change pas de clé (un renvoi après coupure ne consomme jamais un second catalyseur)
    const k = `${kind}:${egg.uuid}:${JSON.stringify({ ...extra, acceptLoss: undefined })}`;
    if (!pendingKeys.has(k)) pendingKeys.set(k, _reqId());
    busy = true; flash = null;
    const scope = _inc;   // #168 : le message n'appartient qu'à l'incubateur (ouverture) d'où part l'action
    let r = null;
    try { r = await api('POST', `/api/creatures/${kind}?compact=1`, { eggUuid: egg.uuid, requestId: pendingKeys.get(k), ...extra }); }
    catch (_) { r = null; }
    busy = false;
    if (!r) { flash = { ok: false, text: tr('e_net'), inc: scope }; _redraw(); return; }
    pendingKeys.delete(k);
    if (r.data && r.data.creatures) { data = _unpack(r.data.creatures); _stale = false; _dataAt = Date.now(); }
    if (r.ok) { try { if (typeof DigNews !== 'undefined') DigNews.refreshSoon(); } catch (_) {} }   // #191 : avis « prêt à éclore » à jour
    if (!r.ok && r.status === 429) {
      // #168 : plafond anti-rafale — rien n'a été compté, message traduit avec le délai réel
      flash = { ok: false, text: tr('e_rate', { s: Math.max(1, Math.round(Number(r.data && r.data.retryAfter) || 60)) }) };
    } else if (!r.ok) {
      const c = r.data && r.data.code;
      const key = `e_${c}`;
      flash = { ok: false, text: TXT.fr[key] ? tr(key, { room: r.data.room ?? '' }) : (r.data && r.data.error) || tr('err') };
    } else if (kind === 'care') flash = { ok: true, text: tr(extra.all ? 'petted_all' : 'petted'), pet: egg.uuid, all: !!extra.all };
    else if (kind === 'fuel') flash = { ok: true, text: tr('fueled', { q: num(extra.qty) }), egg: egg.uuid };
    else if (kind === 'catalyst') {   // #169 : gain et temps restant réels renvoyés par le serveur
      const res = r.data.result || {};
      _cat = null;
      const gainMs = res.beforeMs - res.afterMs;
      // `gainMs` conservé tant que l'œuf n'est pas prêt : le temps restant du message suit alors le compte à rebours
      flash = { ok: true, text: _catMsg(gainMs, res.ready ? 0 : res.afterMs), egg: egg.uuid, boost: egg.uuid, gainMs: res.ready ? null : gainMs };
    }
    else if (kind === 'incubate') { flash = { ok: true, text: tr('incubated') }; if (_inc) _inc.sel = egg.uuid; }
    else if (kind === 'hatch') {
      const cr = r.data.result && r.data.result.creature;
      const sp = cr && data && data.creatures.find(x => x.uuid === cr.uuid);
      const name = sp ? loc(sp.species.names) : '';
      flash = { ok: true, text: tr('hatched', { n: name }) };
      try { if (typeof showAchievement === 'function') showAchievement('🐣', tr('hatched', { n: name }), 'success', { key: `creature-hatch:${egg.uuid}` }); } catch (_) {}
    }
    if (flash) flash.inc = scope;
    _redraw();
  }
  function _redraw() { if (typeof redraw === 'function') redraw(); }

  // ── Œufs ───────────────────────────────────────────────────────────────────────

  function _eggArt(e) {
    const inc = e.incubation;
    const cls = ['cr-egg'];
    if (inc) {
      cls.push(inc.ready ? 'is-ready' : inc.heating ? 'is-warm' : 'is-cold');
      if (inc.progress >= 0.5) cls.push('crack-1');
      if (inc.progress >= 0.85) cls.push('crack-2');
    }
    if (flash && flash.pet && (flash.all ? inc && !inc.ready : flash.pet === e.uuid) && (flash.inc || null) === (_inc || null)) cls.push('is-petted');
    const a = el('div', cls.join(' '));
    a.setAttribute('aria-hidden', 'true');
    if (e.eggImage) {   // visuel validé et publié (atelier d'icônes) ; repli : œuf dessiné en CSS
      cls.push('has-img'); a.className = cls.join(' ');
      const img = document.createElement('img'); img.src = e.eggImage; img.alt = ''; img.loading = 'lazy';
      img.onerror = () => { img.remove(); a.classList.remove('has-img'); };
      a.appendChild(img);
    }
    a.appendChild(el('span', 'cr-egg-shine'));
    return a;
  }

  /**
   * #168 — lien vers l'incubateur adapté à la classe de l'œuf : écran de l'incubateur s'il est déjà construit (bâtiment
   * du village), sinon catalogue de construction avec ce bâtiment mis en avant. null si le village est indisponible.
   */
  function _buildLink(cls, small = false) {
    if (typeof DigVillage === 'undefined' || !DigVillage.isAllowed() || typeof switchView !== 'function') return null;
    const type = data && data.incubatorTypes ? data.incubatorTypes[cls === 'event' ? 'event' : 'ordinary'] : null;
    const built = (data.incubators || []).some(i => i.eggClass === (cls === 'event' ? 'event' : 'ordinary'));
    const b = el('button', `btn ${small ? 'cri-btn' : 'cr-btn'}`, tr(built ? 'open_village' : 'build_inc')); b.type = 'button';
    b.addEventListener('click', () => { if (!built && type) DigVillage.openCatalog(type); switchView('village'); });
    return b;
  }

  // ── #244 : provenance d'un œuf (écrite par le serveur à la trouvaille), sur sa fiche, celle du {DIGLING}, la fenêtre et le journal ──
  const _rarM = r => { try { return I18n.t(`rarity.${String(r).replace(/-/g, '_')}`); } catch (_) { return _rar(r); } };   // « Commun » : accord avec œuf et bloc
  const _isMined = f => !!f && (f.kind === 'hidden' || f.kind === 'fossil');
  /** Bloc et profondeur d'une trouvaille de minage : jamais un bloc supposé, une profondeur approchée est dite comme telle. */
  function _fromMined(f) {
    const b = f.blockState === 'proven' && f.block ? _blockName(f.block.id) : null, out = [];
    if (b) out.push(f.block.rarity ? `${b} (${_rarM(f.block.rarity)})` : b);
    if (f.rage) out.push(tr('fr_rage'));
    if (f.depth != null) out.push(f.depthExact ? `${num(f.depth)} m` : tr('fr_about', { d: num(f.depth) }));
    if (!b) out.push(tr(f.blockState === 'several' ? 'fr_several' : 'fr_unrecorded'));
    return out;
  }
  /** « Œuf caché · Rubis (Épique) · 529 m » ; vide si le serveur n'a rien envoyé. */
  function fromLine(f) {
    if (!f || !TXT.fr[`fr_${f.kind}`]) return '';
    return [tr(`fr_${f.kind}`, { d: num(f.depth), n: num(f.level) }), ...(_isMined(f) ? _fromMined(f) : [])].join(' · ');
  }
  /** Ligne du journal d'un œuf trouvé en minant : `x` = { starter, holiday, hidden, serial, from } (réponse de sauvegarde, ou œuf de la liste). */
  function foundLog(x) {
    const head = tr(x.starter ? 'found_toast_starter' : x.holiday ? 'found_toast_xmas' : x.hidden ? 'found_toast_hidden' : 'found_toast', { n: x.serial }), f = x.from;
    if (!_isMined(f)) return head;
    return `${head} ${[f.type ? `${f.type.icon || ''} ${loc(f.type.names)}`.trim() : null, f.rarity ? _rarM(f.rarity) : null, ..._fromMined(f)].filter(Boolean).join(' · ')}`;
  }
  /** Œufs récents pas encore vus dont l'annonce a pu se perdre (rechargement, autre appareil) : même texte et même clé que l'annonce, donc jamais en double. */
  function missedLogs(eggs, nowMs = Date.now()) {
    const at = e => { const d = _date(e.foundAt); return d ? d.getTime() : 0; };
    return eggs.filter(e => e.real && !e.test && ['mining', 'hidden', 'starter'].includes(e.channel) && nowMs - at(e) < 86_400_000)
      .map(e => ({ key: `creature-find:${e.uuid}`, at: at(e), text: foundLog({ starter: e.channel === 'starter', hidden: e.channel === 'hidden', serial: e.serial, from: e.from }) }));
  }
  /** « D'où viennent les œufs ? » : les deux tirages du minage, avec les taux réglés au serveur. */
  function _fromHelp() {
    const h = data.hidden, d = data.discovery, out = [];
    if (h) out.push(tr('fr_help_h', { odds: _oddsText(h) }));
    if (d && d.live && d.chancePct > 0 && (d.materialId || (d.materials || []).length)) out.push(tr('fr_help_f', { m: _matsLabel(d, true), d: num(d.minDepth), k: num(Math.max(1, Math.round(100 / d.chancePct))), rage: d.rage ? tr('fp_rage') : '' }));
    return out.length ? _fold(tr('fr_help_btn'), [...out, tr('fr_help_r')].join('\n'), 'cr-from-help') : null;
  }

  function _eggCard(e) {
    const card = el('article', `cr-card cr-egg-card${e.synthetic || e.test ? ' is-test' : ''}`);
    const head = el('div', 'cr-head');
    head.appendChild(_eggArt(e));
    const t = el('div', 'cr-title');
    t.appendChild(el('strong', null, _eggName(e)));
    t.appendChild(el('span', 'cr-serial', e.test ? tr('i_test') : e.synthetic ? tr('serial_test', { n: e.serial }) : _serial(e.serial, e.edition)));
    t.appendChild(el('span', 'cr-sub muted', `${loc(e.edition.names)} · ${tr('found', { d: day(e.foundAt) })}`));
    if ((e.channel === 'progress' || e.channel === 'hidden') && e.edition.type) t.appendChild(_typeChip(e.edition.type, e.edition.rarity));   // #206 : famille, type et rareté
    head.appendChild(t);
    card.appendChild(head);
    const from = _isMined(e.from) ? _fromMined(e.from).join(' · ') : fromLine(e.from); if (from) card.appendChild(el('p', 'cr-line cr-from', `📍 ${from}`));   // #244
    if (e.firstDay) card.classList.add('is-first-day');   // #286
    if (e.holiday) { card.classList.add('is-xmas'); if (data.holiday) card.appendChild(el('p', 'cr-line cr-xmas-gift', tr('xmas_gift', { a: _hd(data.holiday.startsAt), b: _hd(data.holiday.endsAt, true) }))); }
    const inc = e.incubation;
    if (!inc) {
      card.appendChild(el('p', 'cr-line muted', tr('st_stored')));
      if (!e.canIncubate) { card.appendChild(el('p', 'cr-line cr-hint', data.building ? tr('i_public_soon') : tr('incubation_soon'))); return card; }
      if (e.test) card.appendChild(el('p', 'cr-line muted', tr('i_test_note')));
      // #168 : seuls les incubateurs compatibles avec CET œuf (événement ↔ incubateur événementiel) ; sinon lien de construction
      const fits = (data.incubators || []).filter(i => !Array.isArray(e.fits) || e.fits.includes(i.id));
      const free = fits.find(i => !i.busy);
      if (e.eggClass === 'event') card.classList.add('is-event-egg');
      if (!fits.length) {
        card.appendChild(el('p', 'cr-line cr-hint', tr(e.eggClass === 'event' ? 'need_event_inc' : 'need_incubator')));
        const go = _buildLink(e.eggClass);
        if (go) card.appendChild(go);
        return card;
      }
      if (!free) card.appendChild(el('p', 'cr-line cr-hint', tr('incubator_busy')));
      const b = el('button', 'btn btn-primary cr-btn', tr('incubate')); b.type = 'button'; b.disabled = busy || !free;
      b.addEventListener('click', () => _act('incubate', e, free ? { incubatorId: free.id } : {}));
      card.appendChild(b);
      return card;
    }
    const pct = Math.floor(inc.progress * 1000) / 10;
    const state = inc.ready ? tr('ready') : inc.cold ? tr('cold') : inc.careExpired ? (inc.speed > 0 ? tr('slowed', { p: inc.slowPct }) : tr('paused')) : tr('warm');
    card.appendChild(el('p', `cr-state${inc.ready ? ' is-ready' : inc.cold || inc.careExpired ? ' is-warn' : ''}`, state));
    const bar = el('div', 'cr-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-valuenow', String(Math.floor(pct)));
    const fill = el('span'); fill.style.width = `${Math.min(100, pct)}%`; bar.appendChild(fill);
    card.appendChild(el('p', 'cr-line', tr('progress', { p: num(pct, 1) })));
    card.appendChild(bar);
    if (!inc.ready) {
      const fuelTxt = `${tr('fuel', { f: num(inc.fuel, 1), m: num(inc.fuelMax) })}${inc.fuelRealMsLeft != null && inc.fuel > 0 ? ` · ${tr('fuel_left', { t: dur(inc.fuelRealMsLeft) })}` : ''}`;
      card.appendChild(el('p', 'cr-line', fuelTxt));
      const lastMs = (data.nowMs || Date.now()) - Date.parse(inc.lastCareAt);
      card.appendChild(el('p', 'cr-line', tr('care_last', { t: dur(lastMs) })));
      const dueMs = Date.parse(inc.careDueAt) - (data.nowMs || Date.now());
      card.appendChild(el('p', `cr-line${dueMs <= 0 ? ' is-warn' : ''}`, dueMs > 0 ? tr('care_due', { d: when(inc.careDueAt) }) : tr('care_late', { t: dur(-dueMs) })));
      card.appendChild(el('p', 'cr-line muted', tr('eta', { t: dur(inc.etaMs, true) })));
      const acts = el('div', 'cr-actions');
      const room = Math.max(0, Math.floor(inc.fuelMax - inc.fuel));
      const def = Math.min(room, data.fuelStock || 0);
      const q = el('input', 'cr-qty'); q.type = 'number'; q.min = '1'; q.max = String(Math.max(1, room)); q.step = '1'; q.inputMode = 'numeric'; q.value = String(Math.max(1, def));
      q.setAttribute('aria-label', tr('fuel_qty'));
      const fb = el('button', 'btn cr-btn', tr('add_fuel')); fb.type = 'button'; fb.disabled = busy || room < 1 || !(data.fuelStock > 0);
      fb.addEventListener('click', () => { const n = Math.floor(Number(q.value)); if (n >= 1) _act('fuel', e, { qty: n }); });
      const pb = el('button', 'btn cr-btn', tr('pet')); pb.type = 'button'; pb.disabled = busy;
      pb.addEventListener('click', () => _act('care', e));
      acts.append(q, fb, pb);
      card.appendChild(acts);
      card.appendChild(el('p', 'cr-line muted cr-stock', tr('stock', { n: num(data.fuelStock) })));
    } else {
      const hb = el('button', 'btn btn-primary cr-btn cr-hatch', tr('hatch')); hb.type = 'button'; hb.disabled = busy;
      hb.addEventListener('click', () => _act('hatch', e));
      card.appendChild(hb);
    }
    return card;
  }

  /** Numéro d'œuf : « n° 3 / 20 » (édition limitée) ou « n° 3 » (édition ouverte, #163). */
  function _serial(n, ed) { return ed && ed.cap != null ? tr('serial', { n, c: ed.cap }) : tr('serial_open', { n }); }

  function paneSpecial() {
    const box = el('div', 'mon-pane cr-pane');
    if (!data) { box.appendChild(el('p', 'mon-note', tr('loading'))); return box; }
    if (data.sandbox) box.appendChild(el('p', 'previews-badge', tr('sandbox', { k: data.rules.timeScale })));
    const mb = typeof DigModeBadge !== 'undefined' ? DigModeBadge.node(data.badge, _lang()) : null; if (mb) box.appendChild(mb);   // #139
    // #168 : les messages d'un incubateur du village (caresse, charbon…) restent dans cet incubateur
    if (flash && !flash.inc) box.appendChild(el('p', `mon-msg${flash.ok ? '' : ' is-error'}`, flash.text));
    const stLive = !!(data.starter && data.starter.live && !data.starter.found);
    if (!data.eggs.length && !stLive) box.appendChild(el('p', 'mon-note muted', tr('no_special')));   // #163 : le premier œuf n'est pas « extrêmement rare »
    // #163 (recette du 24/12) — premier œuf EN TÊTE (carte compacte), distinct de la chasse fondatrice limitée en dessous
    const st = data.starter;
    const pg = _progressCard(); if (pg) box.appendChild(pg);   // #206
    if (stLive) box.appendChild(_starterCard(st));
    const sl = _sealTile(false); if (sl) box.appendChild(sl);   // #232
    const hd = _hiddenCard(); if (hd) box.appendChild(hd);   // #225
    const dsc = data.discovery;
    if (dsc && dsc.live && Array.isArray(dsc.pool) && dsc.pool.length > 1) box.appendChild(_fossilCard(dsc));   // #177 : collection multi-types
    else if (dsc && dsc.live && dsc.materialId && dsc.edition) {   // règle de la chasse (#153) : palier, matériau(x), œufs restants
      box.appendChild(_matIcons(el('p', 'mon-note cr-hunt muted', tr(_legend(dsc) ? 'hunt_leg' : 'hunt', { d: num(dsc.minDepth), m: _matsLabel(dsc, true),
        e: loc(dsc.edition.names), r: num(dsc.edition.remaining), c: num(dsc.edition.cap) })), dsc, true));
    }
    const fh = _fromHelp(); if (fh) box.appendChild(fh);   // #244
    for (const e of data.eggs) box.appendChild(_eggCard(e));
    // Bac à sable : durées affichées en temps RÉEL (horloge accélérée ×k)
    const r = data.testRules && data.eggs.some(e => e.test) && !data.publicIncubation ? data.testRules : (data.eggs.find(e => e.rules && !e.test) || {}).rules || data.rules, k = r.timeScale || 1;
    // Règles derrière un accordion fermé (#163, UX mobile-first) : seulement quand un œuf est concerné par l'incubation
    if (data.eggs.length) box.appendChild(_fold(tr('rules_btn'), tr('rules', { f: num(r.fuelPerHour * k, 2), m: num(r.reserveMax), c: num(r.careIntervalHours / k, 2), d: dur((r.durationHours * 3_600_000) / k) }), 'cr-rules'));
    return box;
  }

  /**
   * #177 — carte compacte de la collection fossile : une ligne (types à trouver, œufs restants), une puce par TYPE (jamais le
   * nom ni l'image du {DIGLING}) avec son état — reste / obtenu / épuisé — et la règle complète derrière ⓘ (mobile-first).
   */
  function _fossilCard(dsc) {
    const card = el('article', 'cr-fossil-card');
    card.appendChild(el('strong', 'cr-fossil-title', tr('fp_title')));
    card.appendChild(el('p', 'cr-fossil-line', dsc.poolOpenForMe > 0 ? tr('fp_line', { o: num(dsc.poolOpenForMe), r: num(dsc.poolRemaining), c: num(dsc.poolCap) }) : tr('fp_done')));
    const chips = el('div', 'cr-fossil-types');
    for (const x of dsc.pool) {
      const label = x.state === 'owned' ? `✓ ${tr('fp_owned')}` : x.state === 'sold_out' ? tr('fp_sold') : `${num(x.remaining)} / ${num(x.cap)}`;
      const c = el('span', `cr-fossil-chip is-${x.state}`, `${x.type ? x.type.icon || '' : '🥚'} ${x.type ? loc(x.type.names) : loc(x.names)} · ${label}`);
      if (x.type && x.type.color) c.style.setProperty('--cr-type', x.type.color);
      chips.appendChild(c);
    }
    card.appendChild(chips);
    const k = dsc.chancePct > 0 ? Math.max(1, Math.round(100 / dsc.chancePct)) : 0;
    const n = (dsc.pool.find(x => x.cap) || {}).cap || 0;
    const help = _fold(tr('fp_help_btn'), tr('fp_help', { d: num(dsc.minDepth), m: _matsLabel(dsc, true), k: num(k), n: num(n), rage: dsc.rage ? tr('fp_rage') : '' }), 'cr-fossil-help');
    _matIcons(help.lastElementChild, dsc, true);
    card.appendChild(help);
    return card;
  }

  /**
   * #206 — paliers de profondeur : un œuf par palier, reçu (plein) ou à atteindre (estompé). `link` : raccourci vers les œufs,
   * affiché depuis la page des Diglings seulement.
   */
  function _progressCard({ link = false } = {}) {
    const p = data && data.progress;
    if (!p) return null;
    const card = el('article', 'cr-progress-card');
    const head = el('div', 'cr-pg-head');
    head.append(el('strong', null, tr('pg_title')), el('span', 'cr-pg-count', tr('pg_count', { o: num(p.owned), t: num(p.steps.length) })));
    card.appendChild(head);
    const row = el('ol', 'cr-pg-steps');
    for (const x of p.steps) {
      const li = el('li', `cr-pg-step${x.owned ? ' is-got' : ''}`);
      const label = `${tr(x.owned ? 'pg_got' : 'pg_todo', { d: num(x.depth) })}${x.type ? ` · ${loc(x.type.names)}` : ''}`;
      li.title = label; li.setAttribute('aria-label', label);
      const art = el('span', 'cr-pg-art', x.eggImage ? null : '🥚');
      if (x.eggImage) { const img = document.createElement('img'); img.src = x.eggImage; img.alt = ''; img.loading = 'lazy'; art.appendChild(img); }
      li.append(art, el('span', 'cr-pg-depth', `${num(x.depth)} m`));
      if (x.owned) li.appendChild(el('span', 'cr-pg-ok', '✓'));
      row.appendChild(li);
    }
    card.appendChild(row);
    if (link && (data.eggs || []).some(e => e.channel === 'progress') && typeof _openEggInventory === 'function') {
      const b = el('button', 'cr-pg-link', tr('pg_view')); b.type = 'button'; b.addEventListener('click', () => _openEggInventory());
      card.appendChild(b);
    }
    card.appendChild(_fold(tr('pg_help_btn'), tr('pg_help'), 'cr-pg-help'));
    return card;
  }

  /**
   * #225 — carte compacte des œufs cachés : une puce par œuf (type, rareté par la couleur du contour, trouvé ou profondeur), règle derrière ⓘ, essai
   * rapide. Jamais le nom ni l'image du {DIGLING}. `fold` (#262, bestiaire) : la liste se déplie, pour ne pas repousser la recherche et les tuiles.
   */
  let _hdOpen = false;
  function _hiddenCard({ fold = false } = {}) {
    const h = data && data.hidden;
    if (!h) return null;
    const card = el('article', 'cr-fossil-card cr-hidden-card'), head = el('div', 'cr-pg-head');
    head.append(el('strong', 'cr-fossil-title', tr('hd_title')), el('span', 'cr-pg-count', tr('pg_count', { o: num(h.owned), t: num(h.list.length) })));
    card.append(head, el('p', 'cr-fossil-line', h.owned >= h.list.length ? tr('hd_done') : tr('hd_line', { d: num(h.minDepth) })));
    let into = card;
    if (fold) {
      into = el('details', 'cr-fold cr-hd-fold'); into.open = _hdOpen; into.addEventListener('toggle', () => { _hdOpen = into.open; });
      into.appendChild(el('summary', null, tr('hd_more', { t: num(h.list.length) }))); card.appendChild(into);
    }
    for (const o of h.odds) {
      const row = el('div', 'cr-hd-row'), chips = el('div', 'cr-fossil-types');
      for (const x of h.list.filter(x => x.rarity === o.rarity)) {
        const name = x.type ? loc(x.type.names) : '', c = el('span', `cr-fossil-chip is-${x.owned ? 'owned' : 'open'}`, `${x.type ? x.type.icon || '' : '🥚'} ${name} ${x.owned ? '✓' : `${num(x.minDepth)} m`}`);
        c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${name} · ${x.owned ? tr('hd_got') : tr('hd_from', { d: num(x.minDepth) })}`); c.title = c.getAttribute('aria-label');
        if (x.type && x.type.color) c.style.setProperty('--cr-type', x.type.color);
        chips.appendChild(c);
      }
      row.append(el('span', `cr-hd-rar rar-${o.rarity}`, _rar(o.rarity)), chips);
      into.appendChild(row);
    }
    card.appendChild(_fold(tr('pg_help_btn'), tr('hd_help', { odds: _oddsText(h) }), 'cr-fossil-help'));
    return card;
  }
  const _oddsText = h => h.odds.filter(o => o.chancePct > 0).map(o => tr('hd_odds', { r: _rar(o.rarity), k: num(Math.max(1, Math.round(100 / o.chancePct))), g: num(o.guarantee) })).join(' ');

  /** #206 — filtre par provenance (Mes Diglings et Bestiaire) ; rien si une seule famille est présente. */
  const ORIGINS = ['progress', 'hidden', 'fossil', 'cave', 'event', 'other'];
  let _origin = null;   // null = tous
  function _originNav(list, of) {
    const present = ORIGINS.filter(o => list.some(x => of(x) === o));
    if (present.length < 2) { _origin = present.includes(_origin) ? _origin : null; return null; }
    if (_origin && !present.includes(_origin)) _origin = null;
    return _chips('o', present, _origin, o => { _origin = o; });
  }
  /** Puces de filtre (« Tous » + une par valeur présente), sur plusieurs lignes si besoin. `k` : préfixe des textes. */
  function _chips(k, values, current, pick) {
    const nav = el('div', 'cr-origins'); nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', tr(`${k}_aria`));
    for (const v of [null, ...values]) {
      const b = el('button', `cr-origin${current === v ? ' is-on' : ''}`, tr(`${k}_${v || 'all'}`));
      b.type = 'button'; b.setAttribute('aria-pressed', String(current === v));
      b.addEventListener('click', () => { pick(v); _redraw(); });
      nav.appendChild(b);
    }
    return nav;
  }

  // ── Résonances (#215) : apparence individuelle, jamais un bonus ────────────────
  const { LEVELS: RES, image: RES_IMG, apply: resonate } = typeof DigResonance !== 'undefined' ? DigResonance : { LEVELS: [], image: () => '', apply: n => n };
  function _resBadge(c) {
    if (!RES.includes(c.resonance)) return null;
    const b = el('span', `cr-res-badge res-${c.resonance}`), im = document.createElement('img');
    im.src = RES_IMG(c.resonance); im.alt = ''; b.append(im, tr(`rz_${c.resonance}`));
    return b;
  }
  function _resHelp() {
    const x = data && data.resonance;
    if (!x) return null;
    return _fold(tr('rz_help_btn'), tr('rz_help', { src: tr(x.caves ? 'rz_src_cave' : 'rz_src'), r: num(x.odds.rare, 4), e: num(x.odds.epique, 4), l: num(x.odds.legendaire, 4) }), 'cr-res-help');
  }

  /** Accordion fermé par défaut (aide ⓘ) : texte seul. */
  function _fold(summary, text, cls) {
    const d = el('details', `cr-fold${cls ? ` ${cls}` : ''}`);
    d.appendChild(el('summary', null, `ⓘ ${summary}`));
    d.appendChild(el('p', null, text));
    return d;
  }

  /**
   * #163 (recette du 24/12) — carte compacte du premier œuf : visuel de l'œuf publié (repli œuf CSS), compteur, barre de
   * progression et explication courte derrière ⓘ. Distincte des œufs fossiles en édition limitée.
   */
  function _starterCard(st) {
    const card = el('article', 'cr-starter-card');
    const art = _eggArt({ eggImage: st.eggImage || null });
    art.classList.add('cr-st-egg');
    card.appendChild(art);
    const body = el('div', 'cr-st-body');
    const head = el('div', 'cr-st-head');
    head.appendChild(el('strong', null, tr('st_title')));
    head.appendChild(el('span', 'cr-st-gift', tr('st_gift')));
    body.appendChild(head);
    const g = Math.max(1, st.guarantee || 1), b = Math.min(g, Math.max(0, st.blocks || 0));
    body.appendChild(el('span', 'cr-st-count', tr('st_blocks', { b: num(b), g: num(g) })));
    const bar = el('div', 'cr-bar cr-st-bar'); bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(g)); bar.setAttribute('aria-valuenow', String(b));
    bar.setAttribute('aria-label', tr('st_title'));
    const fill = el('span'); fill.style.width = `${Math.round((b / g) * 100)}%`; bar.appendChild(fill);
    body.appendChild(bar);
    body.appendChild(_fold(tr('st_help_btn'), tr('st_help', { g: num(g) }), 'cr-st-help'));
    card.appendChild(body);
    return card;
  }

  // ── Créatures ──────────────────────────────────────────────────────────────────

  /** Carte de présentation à l'éclosion (l'incubateur) ; partout ailleurs : `_sheet`. */
  function _creatureCard(c) {
    const card = el('article', `cr-card cr-creature rar-${c.rarity || 'commun'}${c.synthetic ? ' is-test' : ''}`);
    const head = el('div', 'cr-head');
    const ico = el('div', `cr-portrait variant-${c.variant}`, c.species.image ? null : (c.species.icon || '🦎'));
    if (c.species.image) { const img = document.createElement('img'); img.src = c.species.image; img.alt = ''; img.loading = 'lazy'; ico.appendChild(_alive(img, c.species.anim)); }
    ico.style.setProperty('--cr-color', c.species.color || '#d98a1f');
    ico.setAttribute('aria-hidden', 'true');
    head.appendChild(resonate(ico, c.resonance));
    const t = el('div', 'cr-title');
    t.appendChild(el('strong', null, c.nickname || loc(c.species.names)));
    // #163 — numéro public individuel (#0001) en premier, puis numéro de l'œuf dans son édition
    t.appendChild(el('span', 'cr-serial', c.test ? tr('i_test_c') : c.synthetic ? tr('serial_test', { n: c.serial })
      : `${c.publicId ? `${c.publicId} · ` : ''}${_serial(c.serial, c.edition)}`));
    t.appendChild(el('span', 'cr-sub', `${c.sex === 'm' ? tr('male') : tr('female')}${c.training || c.noXp ? '' : ` · ${tr('level', { n: c.level })}`}${c.variant !== 'normal' ? ` · ${tr('variant', { v: loc(c.variantNames) })}` : ''}`));
    const rb = _resBadge(c); if (rb) t.appendChild(rb);   // #215
    const ty = _typeOf(c.species.typeId);
    if (ty) t.appendChild(_typeChip(ty, c.species.rarity));
    if (c.species.diet) t.appendChild(_dietChip(c.species.diet));
    head.appendChild(t);
    card.appendChild(head);
    // #158 : stamina effective (récupération calculée par le serveur) quand l'exploration concerne cette créature
    const sta = c.exploration ? c.exploration.stamina : c.stamina;
    const sb = el('div', 'cr-bar cr-stamina'); const f = el('span'); f.style.width = `${Math.round((sta / Math.max(1, c.staminaMax)) * 100)}%`; sb.appendChild(f);
    card.appendChild(el('p', 'cr-line', tr('stamina', { a: num(sta), b: num(c.staminaMax) })));
    card.appendChild(sb);
    const det = el('details', 'cr-details');
    det.appendChild(el('summary', null, `${tr('stats')} · ${tr('skills')}`));
    const grid = el('dl', 'cr-stats');
    for (const k of STATS) { grid.appendChild(el('dt', null, tr(`s_${k}`))); grid.appendChild(el('dd', null, num(c.stats[k], 1))); }
    det.append(grid, _skillList(c));
    if (c.species.descriptions) det.appendChild(el('p', 'cr-line muted', loc(c.species.descriptions)));
    det.appendChild(el('p', 'cr-line muted', `${tr('born', { d: day(c.hatchedAt) })} · ${loc(c.edition.names)}`));
    card.appendChild(det);
    return card;
  }

  // ── #252 : fiche d'un Digling — grande carte, puis rubriques courtes ; blocs et transactions existants ─────────────
  const STATS = ['hp', 'atk', 'def', 'shield', 'speed'];
  const _name = c => c.nickname || loc(c.species.names);
  const _again = () => load().then(_redraw);
  let _tabSel = 'act';
  function _skillList(c) {
    const ul = el('ul', 'cr-skills'), tl = c.species.talents || {};
    for (const s of c.skills.active) ul.appendChild(el('li', null, `⚡ ${loc(s.names)} — ${tr('active')}${s.cost != null ? ` (${tr('cost_cd', { c: s.cost, s: s.cooldownS ?? 0 })})` : ''}`));
    for (const s of c.skills.passive) ul.appendChild(el('li', null, `🛡️ ${loc(s.names)} — ${tr('passive')}`));
    // Talents (#153) : préparés, actifs seulement quand le serveur le dit (« bientôt » sinon)
    for (const [k, ico] of [['production', '🟠'], ['mining', '⛏️'], ['exploration', '❄️']]) {
      const x = tl[k];
      if (x && x.names) ul.appendChild(el('li', null, `${ico} ${loc(x.names)} — ${loc(x.descriptions)}${x.active ? '' : ` (${tr('talent_soon')})`}`));
    }
    return ul;
  }
  /** Capacité réellement utilisée en combat : sceau appris et actif (#232), sinon capacité de l'espèce. */
  function _ability(c) {
    const v = data.seals, pet = v && v.creatures[c.uuid], s = pet && pet.active && v.list.find(x => x.id === pet.active), own = c.skills.active[0] || (pet && pet.native && { names: pet.native });
    if (!s && !own) return null;
    const p = el('p', 'dgs-ability'), t = el('span');
    if (s && s.image) { const im = el('img'); im.src = s.image; im.alt = ''; p.appendChild(im); } else { const i = el('span', 'dgs-ab-ico', '⚡'); i.setAttribute('aria-hidden', 'true'); p.appendChild(i); }
    t.append(el('small', null, tr('sh_ability')), el('b', null, loc(s ? s.names : own.names)));
    const how = s ? (typeof DigSeals !== 'undefined' ? DigSeals.effectText(s.effect, s.kind) : '') : own.cost != null ? tr('cost_cd', { c: own.cost, s: own.cooldownS ?? 0 }) : '';
    if (how) t.appendChild(el('span', 'muted', how));
    const more = pet && pet.slots ? [['⚔️', pet.slots.attack], ['🛡️', pet.slots.guard]].map(([ico, id]) => { const x = id && v.list.find(q => q.id === id); return x ? `${ico} ${loc(x.names)}` : null; }).filter(Boolean) : [];   // #255
    if (more.length) t.appendChild(el('span', 'muted', more.join(' · ')));
    p.appendChild(t); return p;
  }
  /** Types de ressources que ce Digling peut rapporter des lieux déjà connus, et ses bonus : ni taux, ni liste par lieu. */
  function _harvest(c) {
    const x = c.exploration; if (!x) return null;
    const ids = new Set();
    for (const z of [...x.zones, ...(x.world ? x.world.zones : [])]) for (const r of [...z.rewards, ...(z.build ? z.build.items : []), ...(z.forage ? [...z.forage.items, ...z.forage.seeds] : [])]) ids.add(r.item);
    if (!ids.size) return null;
    const d = el('details', 'dgs-harvest'), sum = el('summary'), pics = el('span', 'dgs-hv-pics'), list = [...ids];
    pics.setAttribute('aria-hidden', 'true'); for (const id of list.slice(0, 5)) pics.appendChild(_resIcon(id)); if (list.length > 5) pics.appendChild(el('small', null, `+${num(list.length - 5)}`));
    sum.append(el('b', null, tr('sh_harvest')), pics); d.appendChild(sum);
    const bonus = [c.training && _bonusText(c.training.bonus) ? `${tr('t_lvl', { l: num(c.training.level) })} : ${_bonusText(c.training.bonus)}` : '', ..._wornBags(c).map(it => `${loc(it.names)} : ${loc(it.effect)}`)].filter(Boolean);
    const ul = el('ul', 'dgs-hv-list'); for (const id of list) { const li = el('li'); li.append(_resIcon(id), el('span', null, _iname(id))); ul.appendChild(li); } d.appendChild(ul);
    if (bonus.length) d.appendChild(el('p', 'cr-line dgs-bonus', bonus.join(' · ')));
    if (data.adventures && typeof DigAdventures !== 'undefined') { const b = el('button', 'btn btn-outline cr-gear-btn dgs-places', tr('sh_places')); b.type = 'button'; b.addEventListener('click', () => DigAdventures.open(_again, c.uuid)); d.appendChild(b); }
    return d;
  }
  function _hero(c) {
    const rar = c.rarity || c.species.rarity || 'commun', ty = _typeOf(c.species.typeId), top = el('div', 'dgs-top'), ico = el('div', `cr-portrait dgs-art variant-${c.variant}`, c.species.image ? null : (c.species.icon || '🦎')), id = el('div', 'cr-title dgs-id');
    if (c.species.image) { const im = el('img'); im.src = c.species.image; im.alt = ''; ico.appendChild(_alive(im, c.species.anim)); }
    ico.style.setProperty('--cr-color', c.species.color || '#d98a1f'); ico.setAttribute('aria-hidden', 'true');
    id.append(el('strong', null, _name(c)), el('span', 'cr-serial', c.test ? tr('i_test_c') : c.synthetic ? tr('serial_test', { n: c.serial }) : c.publicId || `#${c.serial}`));
    const tags = el('span', 'dgs-tags'); if (ty) tags.appendChild(_typeChip(ty, rar)); if (c.species.diet) tags.appendChild(_dietChip(c.species.diet));
    const rb = _resBadge(c); if (rb) tags.appendChild(rb); id.appendChild(tags);
    const fav = el('button', 'dgs-fav'); fav.type = 'button';
    const paint = () => { const on = Cards.isFav(c.uuid); fav.textContent = on ? '★' : '☆'; fav.setAttribute('aria-pressed', String(on)); fav.setAttribute('aria-label', Cards.tr(on ? 'fav_del' : 'fav_add')); };
    paint(); fav.addEventListener('click', () => { Cards.toggleFav(c.uuid); paint(); });
    top.append(resonate(ico, c.resonance), id, fav); return top;
  }
  /** Activité du moment, tout en haut de la fiche : nature, temps, lieu ; au retour, le geste à faire ; puis ce qui vient d'être reçu. */
  function _now(c) {
    const s = mineState(c), n = el('span'), out = [n]; n.dataset.uuid = c.uuid; Cards.plate(n, s);
    if (s.k === 'back' || s.k === 'found') { const b = el('button', 'btn btn-primary crx-claim', tr(s.k === 'found' ? 'xa_claim' : 'x_claim')); b.type = 'button'; b.disabled = busy; b.addEventListener('click', () => _xact('claim', c)); out.push(b); }
    if (s.k === 'sick') out.push(DigClimate.care(c.health.sick, c.uuid, { end: c.health.sick.endsAt - _skew, done: r => { if (r.data && r.data.creatures) { _take(r.data.creatures); _redraw(); } else _again(); } }));   // #279
    if (flash && flash.x === c.uuid) { const r = el('div', 'dgs-report'); r.setAttribute('role', 'status'); r.append(..._report(c.exploration && c.exploration.forage)); out.push(r); }
    if (!_gTimer) _gTimer = setInterval(_gTick, 1000);
    return out;
  }
  function _trainPane(c) {
    const t = c.training; if (!t) return c.noXp ? [el('p', 'cr-line muted cr-noxp', tr('xh_never'))] : null;
    const out = [], nx = t.nextBonus, row = (a, b) => { const li = el('li'); li.append(el('span', null, a), el('b', null, b)); return li; };
    const line = nx ? tr('t_next', { l: num(nx.level), b: _bonusText(nx.bonus) }) : t.max && _bonusText(t.bonus) ? tr('t_next', { l: num(t.level), b: _bonusText(t.bonus) }) : '';
    if (line) out.push(el('p', 'cr-line', line));
    if (t.max) out.push(el('p', 'cr-line muted', tr('t_max')));
    const progs = !t.max && t.open && data.camp ? data.camp.programs : [];
    if (progs.length) { const ul = el('ul', 'dgs-progs'); for (const p of progs) ul.appendChild(row(`${loc(p.names)} · ⏱\u00a0${dur(p.minutes * 60_000)}`, `${tr('t_gain', { n: num(p.xp) })} · ${num(p.coins)}\u00a0🪙`)); out.push(el('h4', 'cr-bh', tr('sh_camp')), ul); }
    if (t.session) out.push(el('p', 'cr-line', mineState(c).text));
    if (t.open && (!t.max || t.session) && typeof DigVillage !== 'undefined' && DigVillage.goTo && DigVillage.isAllowed()) {
      const b = el('button', 'btn btn-primary cr-gear-btn cr-train-btn', tr(t.session && _trLeft(t) <= 0 ? 't_collect' : 't_go')); b.type = 'button'; b.addEventListener('click', () => _toCamp(t, c.uuid)); out.push(b);
    }
    return out;
  }
  function _actPane(c) {
    const x = c.exploration, out = [], idle = !(x && x.current) && !(_trLeft(c.training) > 0), k = mineState(c).k;
    if (k === 'sick') return [el('p', 'cr-line', DigClimate.say('later'))];   // #279
    if (k === 'fight') out.push(el('p', 'cr-line', tr('sh_busy')));
    if (idle && x && x.mode !== 'test' && data.adventures && !data.adventures.blocked && typeof DigAdventures !== 'undefined') out.push(DigAdventures.shortcut(data.adventures, c.uuid, _again));   // #188
    if (x) out.push(_exploreBlock(c));
    if (idle && x && x.world) out.push(_worldBlock(c));   // #229
    const go = !(x && x.current) && !c.test && !c.synthetic && Cards.shortcuts(_places().filter(p => ['go_caves', 'go_survival'].includes(p.k))); if (go) out.push(go);
    if (!x) out.push(el('p', 'mon-note muted', tr('soon_note')));
    return out;
  }
  function _aboutPane(c) {
    const p = (cls, t) => el('p', cls, t), out = [];
    if (c.species.descriptions) out.push(p('cr-line', loc(c.species.descriptions)));
    out.push(p('cr-line muted', `${c.sex === 'm' ? tr('male') : tr('female')}${c.variant !== 'normal' ? ` · ${tr('variant', { v: loc(c.variantNames) })}` : ''}`));
    out.push(p('cr-line muted', `${tr('born', { d: day(c.hatchedAt) })} · ${loc(c.edition.names)}`));
    const from = fromLine(c.from); if (from) out.push(p('cr-line muted cr-from', `${c.from.at ? `${tr('found', { d: when(c.from.at) })} · ` : ''}${from}`));   // #244
    if (!c.test && !c.synthetic) out.push(p('cr-line muted', _serial(c.serial, c.edition)));
    return out;
  }
  function _skillPane(c) {
    const s = data.seals && typeof DigSeals !== 'undefined' ? DigSeals.row(data.seals, c.uuid, _again) : null;   // #232
    return [...(s ? [s] : []), _skillList(c)];
  }
  /** Fiche complète ; une rubrique sans contenu pour ce Digling n'a pas d'onglet. */
  function _sheet(c) {
    const root = el('article', `cr-card cr-creature dgs rar-${c.rarity || c.species.rarity || 'commun'}${c.synthetic ? ' is-test' : ''}`), card = el('div', 'dgs-card'), side = el('div', 'dgs-side');
    if (_stale) root.appendChild(_staleNote());
    card.append(_hero(c), ..._now(c));
    if (c.training) card.appendChild(_levelRow(c)); else card.appendChild(el('p', 'cr-line', tr('level', { n: num(c.level) })));
    const sta = c.exploration ? c.exploration.stamina : c.stamina, sb = el('div', 'cr-bar cr-stamina'), f = el('span'), sl = el('div', 'dgs-sta'); f.style.width = `${Math.round((sta / Math.max(1, c.staminaMax)) * 100)}%`; sb.appendChild(f);
    sl.append(el('span', 'cr-line', tr('stamina', { a: num(sta), b: num(c.staminaMax) })), sb); card.appendChild(sl);
    if (typeof DigStats !== 'undefined') card.append(...DigStats.block(c));   // #254 : valeurs du niveau, les mêmes qu'en combat
    { const r = typeof DigClimate !== 'undefined' && DigClimate.line(c.health, data.climate); if (r) card.appendChild(r); }   // #279
    for (const n of [_ability(c), _harvest(c)]) if (n) card.appendChild(n);
    const gear = _gearRow(c), panes = [['act', '⏱️', () => _actPane(c)], ['about', '📜', () => _aboutPane(c)], ['skill', '✨', () => _skillPane(c)], ['train', '🎯', () => _trainPane(c)], ['gear', '👜', () => gear && [gear]]].map(([k, i, fn]) => [k, i, fn()]).filter(p => p[2]);
    const nav = el('div', 'dgs-tabs'), pane = el('div', 'dgs-pane'); nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', tr('tb_aria')); pane.setAttribute('role', 'tabpanel'); pane.id = 'dgs-pane';
    const show = k => {
      const cur = panes.find(p => p[0] === k) || panes[0]; _tabSel = cur[0]; pane.replaceChildren(...cur[2]); pane.dataset.tab = cur[0]; pane.setAttribute('aria-label', tr(`tb_${cur[0]}`));
      for (const b of nav.children) { const on = b.dataset.t === cur[0]; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
    };
    for (const [k, i] of panes) {
      const b = el('button', 'dgs-tab'), ic = el('span', null, i); b.type = 'button'; b.dataset.t = k; ic.setAttribute('aria-hidden', 'true'); b.append(ic, el('b', null, tr(`tb_${k}`)));
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'dgs-pane'); b.setAttribute('aria-label', tr(`tb_${k}`)); b.title = tr(`tb_${k}`); b.addEventListener('click', () => show(k)); nav.appendChild(b);
    }
    nav.addEventListener('keydown', e => {
      const i = [...nav.children].indexOf(document.activeElement), n = panes.length, to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
      if (i < 0 || to === undefined) return; e.preventDefault(); nav.children[to].focus(); show(nav.children[to].dataset.t);
    });
    show(_tabSel); side.append(nav, pane); root.append(card, side);
    return root;
  }
  // ── Galerie : accès aux données pour diglingCards.js, raccourcis, compte rendu du dernier geste ──
  const _real = () => ((data && data.creatures) || []).filter(c => data.sandbox || !(c.test || c.synthetic));
  function _staleNote() { const p = el('p', 'dgg-stale', Cards.tr('stale')), b = el('button', 'dgg-link', Cards.tr('retry')); p.setAttribute('role', 'status'); b.type = 'button'; b.addEventListener('click', _again); p.appendChild(b); return p; }
  function _galleryHost() {
    return { list: _real(), name: _name, loc, num, state: c => mineState(c), typeOf: _typeOf, mini: _mini, rar: _rar, resName: l => (RES.includes(l) ? tr(`rz_${l}`) : ''), resShort: l => tr(`rz_s_${l}`), originName: o => (TXT.fr[`o_${o}`] ? tr(`o_${o}`) : tr('o_other')),
      staText: (a, b) => tr('stamina', { a: num(a), b: num(b) }), busy: () => busy, pick: _pick, claim: c => _xact('claim', c), claimAll: _claimAll, report: _galleryReport(), stale: _stale, retry: _again };
  }
  /** Compte rendu du dernier geste fait depuis la galerie : un retour, ou tous les retours. */
  function _galleryReport() {
    if (!flash || !flash.x) return null;
    const c = flash.x !== 'all' && data.creatures.find(z => z.uuid === flash.x), all = flash.all, box = el('div', 'dgg-report'); box.setAttribute('role', 'status');
    if (c) box.appendChild(el('strong', null, _name(c)));
    box.append(..._report());
    if (all) {
      for (const l of all.levels || []) { const d = data.creatures.find(z => z.uuid === l.creatureUuid); if (d) box.appendChild(el('p', 'cr-line crx-gain is-up', Cards.tr('lvl_up', { d: _name(d), l: num(l.level) }))); }
      if (all.left) box.appendChild(el('p', 'cr-line muted', Cards.tr('left', { n: num(all.left) })));
    }
    return box;
  }
  /** Lignes du dernier résultat (butin, sacoche, niveau, XP) ; le butin n'est animé qu'une fois. */
  function _report(forage = true) {
    const f = flash, out = [], chips = !!f.loot && Object.keys(f.loot).length > 0 && (!f.test || !!forage);
    out.push(el('p', `cri-msg${f.ok ? '' : ' is-error'}`, chips && !f.all ? tr(f.test ? 'x_got_bag' : 'x_got_real') : f.text));
    if (chips) { out.push(_lootChips(f.loot, f.shown ? '' : 'is-new')); f.shown = true; }
    out.push(_sureLine(f));
    out.push(..._cartLine(f.cart, true));   // #281
    if (f.gear) out.push(..._gearLines(f.gear, true));   // #213, #256
    if (f.levelBonus) out.push(_levelLine(f.levelBonus));   // #214
    if (f.gain) { out.push(_gainLine(f.gain, !f.told)); f.told = true; }
    return out.filter(Boolean);
  }
  const _places = dot => [['go_explore', _adventureTile(), data.adventures], ['go_caves', _caveTile(), data.caves], ['go_survival', _survivalTile(), data.survival], ['go_seals', _sealTile(dot), data.seals && { image: (data.seals.list[0] || {}).image || '/assets/creatures/seals/v1/frappe_fissurante.webp' }]].map(([k, node, v]) => ({ k, node, image: v && v.image }));
  /** Ouvre une fiche depuis la galerie : la place dans la liste est gardée pour le retour. */
  function _pick(uuid) {
    const m = _mine && _mine.box.isConnected ? _mine : null, box = m ? m.box : _tab && _tab.box;
    flash = null; _tabSel = 'act';
    if (box) { Cards.state.y = _scroller(box).scrollTop; Cards.state.back = true; }
    if (m) { if (m.onPick) m.onPick(uuid); return; }
    _solo = uuid; _soloBest = bView === 'bestiary' && !!bDetail; _redraw();
    if (box) { _scroller(box).scrollTop = 0; const b = box.querySelector('.cr-bback'); if (b) b.focus({ preventScroll: true }); }
  }
  /** Retour sur la galerie : même place, même Digling au clavier. Après le dessin de l'écran hôte, qui place son propre focus. */
  function _comeBack(box) {
    const s = Cards.state; if (!s.back || !box.querySelector('.dgc')) return;
    s.back = false;
    const go = () => { if (!box.isConnected) return; _scroller(box).scrollTop = s.y; const n = [...box.querySelectorAll('.dgc')].find(b => b.dataset.uuid === s.last); if (n) n.focus({ preventScroll: true }); };
    go(); setTimeout(go, 0);
  }
  /** Redessine un écran sans perdre la place, ni le texte en cours de saisie dans la recherche. */
  function _keep(box, paint) {
    const s = box.isConnected ? _scroller(box) : null, y = s ? s.scrollTop : 0, a = document.activeElement, q = a && box.contains(a) ? a : null, typed = q && (q.classList.contains('dgg-q') || q.classList.contains('cr-bf-q')) ? [q.selectionStart, q.selectionEnd] : null, id = q && q.dataset.uuid, t = q && q.dataset.t;
    paint();
    if (s) s.scrollTop = y;
    const n = typed ? box.querySelector(q.classList.contains('cr-bf-q') ? '.cr-bf-q' : '.dgg-q') : id ? [...box.querySelectorAll('.dgc')].find(b => b.dataset.uuid === id) : t ? box.querySelector('.dgs-tab.is-on') : null;
    if (n) { n.focus({ preventScroll: true }); if (typed) try { n.setSelectionRange(...typed); } catch (_) {} }
  }
  let _gTimer = 0, _gAt = 0;
  /** Plaques d'activité visibles, chaque seconde ; seuil franchi (retour, repos fini) : UNE relecture, le serveur reste seul juge. */
  function _gTick() {
    const nodes = document.querySelectorAll('.dgg .dgc-state[data-uuid], .dgs .dgc-state[data-uuid]');
    if (!nodes.length || !data) { clearInterval(_gTimer); _gTimer = 0; return; }
    if (document.hidden || busy) return;
    const by = new Map(data.creatures.map(c => [c.uuid, c])), now = Date.now() + _skew; let due = false;
    nodes.forEach(n => { const c = by.get(n.dataset.uuid), s = c && mineState(c, now); if (!s) return; if ((s.k !== n.dataset.k && ['back', 'found', 'trained'].includes(s.k)) || s.due) due = true; if (s.text !== n.dataset.s) { n.dataset.s = s.text; Cards.plate(n, s); } });
    if (due && document.querySelector('.dgg') && Date.now() - _gAt > 10_000) { _gAt = Date.now(); _again(); }
  }
  /** Galerie et Diglings d'essai éventuels (repliés, hors du compte). */
  function _gallery() {
    const clm = typeof DigClimate !== 'undefined' && DigClimate.bar(data.climate), out = [...(clm ? [clm] : []), Cards.gallery(_galleryHost())], real = new Set(_real()), odd = data.creatures.filter(c => !real.has(c));
    if (odd.length) { const d = el('details', 'cr-fold'); d.append(el('summary', null, `${Cards.tr('trials')} · ${num(odd.length)}`), Cards.plain(odd, _galleryHost())); out.push(d); }
    if (!_gTimer) _gTimer = setInterval(_gTick, 1000);
    return out;
  }

  // ── Diglings animés (#185) ─────────────────────────────────────────────────────
  /** Illustration, animée si le catalogue le prévoit (sinon l'image fixe, inchangée). */
  function _alive(img, anim, clip) { return anim && typeof DiglingAnim !== 'undefined' ? DiglingAnim.wrap(img, anim, { clip }) : img; }
  /** Démonstration publique (Paramètres → Bêta → Essais rapides) : trajet en boucle, image fixe / repos / marche, option statique. Affichage seul. */
  const DEMO_MS = 18_000;
  function animDemo(d) {
      const c = { variant: 'normal', species: d.species }, name = loc(d.species.names);
      const pic = () => { const i = document.createElement('img'); i.src = d.species.image; i.alt = ''; return i; };
      const body = el('div', 'dga-body-box'); body.appendChild(el('b', 'dga-name', tr('an_title', { n: name })));
      const sc = _xScene(d.zone, c);
      const step = snap => {
        const on = DiglingAnim.active();
        const f = on ? (Date.now() % DEMO_MS) / DEMO_MS : 0;
        _xStage(sc, { phase: !on ? 'still' : f < TRIP.out ? 'depart' : f < TRIP.back ? 'explore' : 'return', progress: f }, snap);
        sc.classList.toggle('is-still', !on);
      };
      step(true); body.appendChild(sc);
      const tiles = el('div', 'dga-tiles');
      for (const [key, clip] of [['an_before', null], ['an_idle', 'idle'], ['an_walk', 'walk']]) {
        const f = el('figure', 'dga-tile'), st = el('span', 'dga-stage');
        st.appendChild(clip ? _alive(pic(), d.species.anim, clip) : pic());
        f.append(st, el('figcaption', null, tr(key))); tiles.appendChild(f);
      }
      body.appendChild(tiles);
      const lab = el('label', 'dga-toggle'), cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = DiglingAnim.enabled();
      cb.addEventListener('change', () => { DiglingAnim.setEnabled(cb.checked); step(true); });
      lab.append(cb, el('span', null, tr('an_toggle'))); body.appendChild(lab);
      if (DiglingAnim.reduced()) body.appendChild(el('p', 'cr-line muted', tr('an_reduced')));
      body.appendChild(el('p', 'cr-line muted dga-note', `${tr('an_note')}`));
      let last = Date.now();
      const timer = setInterval(() => {
        if (!sc.isConnected) { clearInterval(timer); return; }
        if (document.hidden || sc.hasAttribute('data-off')) return;
        const now = Date.now(); step(now - last > 3000); last = now;
      }, 1000);
      return body;
  }

  // ── Exploration (#158) : départ, trajet animé dans l'illustration de la zone, retour, butin ─────────────
  // Le serveur calcule tout (durée, stamina, butin tiré et figé au départ) ; l'affichage extrapole à la seconde.
  let _skew = 0, _xTimer = 0;
  const _xKeys = new Map();
  /** Nom localisé d'un objet rapporté : nom du catalogue de blocs du jeu (minage), sinon celui du serveur (bois). */
  function _iname(id) {
    try { const t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; if (t) return Blocks.displayName(t); } catch (_) {}
    const it = ((data && data.exploreItems) || {})[id];
    return loc(it && it.names) || id;
  }
  /** Icône d'un objet rapporté : serveur (bois, givre), sinon catalogue des blocs (anciennes ressources de mine de recette). */
  function _iicon(id) {
    const it = ((data && data.exploreItems) || {})[id];
    if (it && it.icon) return it.icon;
    try { const t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; if (t && t.icon) return t.icon; } catch (_) {}
    return '•';
  }
  function _items(loot, old = []) {
    // #158 : une ancienne ressource de mine (butin de recette d'avant le 25/12) est marquée « ancien »
    const parts = Object.entries(loot || {}).filter(([, q]) => q > 0).map(([id, q]) => `${_iicon(id)} ${_iname(id)} ×${num(q)}${old.includes(id) ? ` (${tr('x_old')})` : ''}`);
    return parts.length ? parts.join(' · ') : tr('x_nothing');
  }
  function _range(r) {
    return `${_iname(r.item)} ${r.min === r.max ? num(r.max) : `${num(r.min)}–${num(r.max)}`}`;
  }
  /** Icône d'une ressource : image servie (bois, nature), sinon image du bloc de mine (#205), sinon emoji. */
  function _resIcon(id) {
    const it = ((data && data.exploreItems) || {})[id] || {};
    if (it.image) { const im = document.createElement('img'); im.src = it.image; im.alt = ''; im.onerror = () => im.replaceWith(el('span', null, _iicon(id))); return im; }
    const s = el('span', 'crx-blk');
    try { const t = Blocks.byId(id); if (t && typeof IconLibrary !== 'undefined') { IconLibrary.render(s, t); return s; } } catch (_) {}
    s.textContent = _iicon(id);
    return s;
  }
  /** #205 — « Pierre ou Granite 1–2 » : un seul matériau de construction par sortie. */
  function _buildLine(b) {
    const line = el('span', 'crx-loot crx-build');
    for (const e of b.items) line.appendChild(_resIcon(e.item));
    const q = e => (e.min === e.max ? num(e.max) : `${num(e.min)}–${num(e.max)}`), same = b.items.every(e => q(e) === q(b.items[0]));
    const names = b.items.map(e => (same ? _iname(e.item) : `${_iname(e.item)} ${q(e)}`));
    let txt = names.join(' / ');
    try { txt = new Intl.ListFormat(document.documentElement.lang || 'fr', { type: 'disjunction' }).format(names); } catch (_) {}
    const t = el('span', null, txt);
    if (same) t.append(' ', el('span', 'crx-nb', q(b.items[0])));
    if (b.chancePct < 100) t.append(' · ', el('span', 'crx-nb', tr('x_seed', { p: num(b.chancePct) })));
    line.appendChild(t);
    return line;
  }
  /** Ressources sûres d'un lieu : garanties (bois #158, givre #168), puis un matériau de construction (#205). */
  function _sureLines(z) {
    const out = [];
    if (z.rewards.length) {
      const line = el('span', 'crx-loot crx-sure');
      for (const r of z.rewards) { const g = el('span'), ic = _resIcon(r.item); ic.classList.add('crx-res-img'); g.append(ic, el('span', null, _range(r))); line.appendChild(g); }
      out.push(line);
    }
    if (z.build) out.push(_buildLine(z.build));
    return out;
  }
  /** #188 — mêmes lignes de butin et même rapport de retour pour la fenêtre des aventures. */
  const zoneLoot = (z, x) => { const d = el('div', 'crx-info'); d.append(..._sureLines(z)); return [d, ...(z.forage ? [_forageBlock(z.forage, x)] : [])]; };
  const _sureLine = r => (r.seedSure ? el('p', 'cr-line crx-sure', tr('x_seed_sure')) : null);   // #227
  const tripReport = r => [_lootChips(r.loot, 'is-new'), _sureLine(r), ..._cartLine(r.cart, true), ...(r.gear ? _gearLines(r.gear, true) : []), r.levelBonus && _levelLine(r.levelBonus), r.gain && _gainLine(r.gain, true)].filter(Boolean);
  const errorText = code => (code && TXT.fr[`e_${code}`] ? tr(`e_${code}`) : typeof DigClimate !== 'undefined' ? DigClimate.err(code) : null);
  const _xPick = new Map();   // lieu choisi par Digling
  /** #170 — pastilles illustrées de ressources : [{ item, text, seed?, title? }] (visuel IA, repli emoji). */
  function _resChips(list, cls = '') {
    const ul = el('ul', `crx-chips${cls ? ` ${cls}` : ''}`);
    for (const x of list) {
      const it = ((data && data.exploreItems) || {})[x.item] || {};
      const li = el('li', `crx-chip rar-${x.rarity || it.rarity || 'commun'}${x.seed ? ' is-seed' : ''}`);
      li.appendChild(_resIcon(x.item));
      li.appendChild(el('span', null, `${_iname(x.item)} ${x.text}`));
      if (x.title) li.title = x.title;
      ul.appendChild(li);
    }
    return ul;
  }
  const _lootChips = (loot, cls) => _resChips(Object.entries(loot || {}).filter(([, q]) => q > 0).map(([item, q]) => ({ item, text: `×${num(q)}`, seed: /^graine_/.test(item) })), cls);
  /** #170 — butins naturels possibles d'un lieu pour CE Digling (calculés par le serveur selon le régime de l'espèce). */
  function _forageBlock(f, x) {
    const box = el('div', 'crx-forage');
    const d = loc(x.forage && x.forage.diet && x.forage.diet.names) || '—';
    const label = x.forage && x.forage.simulated ? `${d}, ${tr('x_sim')}` : d;
    if (!f.items.length && !f.seeds.length) { box.appendChild(el('span', 'crx-fo-none', tr('x_natural_none', { d: label }))); return box; }
    if (f.items.length) box.appendChild(el('span', 'crx-fo-title', tr('x_natural', { n: f.findsMin < f.finds ? `${num(f.findsMin)}–${num(f.finds)}` : num(f.finds), d: x.forage && x.forage.simulated ? ` (${label})` : '' })));
    const _pct = r => num(r.pct ?? f.seedChancePct, 2);
    const q = r => (r.min === r.max ? num(r.max) : `${num(r.min)}–${num(r.max)}`);
    box.appendChild(_resChips([...f.items.map(r => ({ item: r.item, rarity: r.rarity, text: `${q(r)}${r.pct != null ? ` · ${num(r.pct, 1)}\u00a0%` : ''}`, title: _rar(r.rarity) })),
      ...f.seeds.map(r => ({ item: r.item, rarity: r.rarity, seed: true, text: tr('x_seed', { p: _pct(r) }), title: tr('x_seed_t', { p: _pct(r) }) }))]));
    if (f.seedBonus && f.seeds.length) box.appendChild(el('span', 'crx-fo-title', tr('x_seed_lv', { p: num(f.seedChancePct, 2), b: num(f.seedBonus, 2) })));   // #227
    return box;
  }
  // ── Sacoches d'un Digling (#213, #256) : effets, charge et durées décrits par le serveur ; composants de bags.js ──
  const _gearItem = id => (data && data.gear && data.gear.items.find(i => i.id === id)) || null;
  const _wornBags = c => ((c.gear && (c.gear.slots || [c.gear.item])) || []).map(_gearItem).filter(Boolean);
  const _bonusText = bonus => Object.entries(bonus || {}).filter(([, q]) => q > 0).map(([item, q]) => `+${num(q)}\u00a0${_iname(item).toLowerCase()}`).join(' · ');
  /** Une ligne par sacoche d'une sortie : effet visé en route, bonus réellement compris dans le butin au retour. */
  const _cartLine = (cart, done) => (cart && typeof DigCart !== 'undefined' ? DigCart.line(cart, data && data.carts, _iname, done) : []);   // #281
  const _gearLines = (gear, done) => (typeof DigBags === 'undefined' ? [] : DigBags.lines(gear, data && data.gear, _iname, done));
  // ── Niveau, XP et entraînement (#214) : tout vient du serveur ──
  /** « Niveau 4 · +1 bois · +5 XP au retour » : bonus compris dans le butin et XP de la sortie, une seule ligne. */
  function _levelLine(lb, xp) {
    const parts = [...(lb && _bonusText(lb.bonus) ? [tr('t_line', { l: num(lb.level), b: _bonusText(lb.bonus) })] : []), ...(xp > 0 ? [tr('t_ret', { n: num(xp) })] : [])];
    return parts.length ? el('p', 'cr-line crx-level', parts.join(' · ')) : null;
  }
  /** Gain d'XP reçu : « +5 XP », et le niveau atteint (animation courte, une fois). */
  function _gainLine(g, fresh) {
    const p = el('p', `cr-line crx-gain${g.level > g.from ? ' is-up' : ''}${fresh ? ' is-new' : ''}`);
    p.appendChild(el('b', null, tr('t_gain', { n: num(g.xp) })));
    if (g.level > g.from) p.appendChild(el('span', null, `${tr('t_up', { l: num(g.level) })}${g.bonusUp ? ` ${_bonusText(g.bonusUp)}` : ''}`));
    return p;
  }
  const _trLeft = t => (t && t.session ? Math.max(0, t.session.endsAt - (Date.now() + _skew)) : 0);
  const _toCamp = (t, uuid) => { if (typeof DigVillage !== 'undefined' && DigVillage.goTo) DigVillage.goTo(t.buildType, uuid); };
  function _levelRow(c) {
    const t = c.training, box = el('div', 'cr-level'), head = el('div', 'cr-level-head');
    head.append(el('b', 'cr-level-n', tr('t_lvl', { l: num(t.level) })), el('span', 'cr-level-xp', t.max ? tr('t_max') : tr('t_xp', { a: num(t.into), b: num(t.need) })), _xhButton(c));
    box.appendChild(head);
    if (!t.max) {
      const bar = el('div', 'cr-bar cr-xp'), f = el('span'); f.style.width = `${Math.round((t.into / Math.max(1, t.need)) * 100)}%`;
      bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', tr('t_lvl', { l: num(t.level + 1) })); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(t.need)); bar.setAttribute('aria-valuenow', String(t.into));
      bar.appendChild(f); box.appendChild(bar);
    }
    box.appendChild(_xhPanel(c));
    return box;
  }

  // ── Historique d'XP (#222) : panneau replié sous la barre de niveau, lu à l'ouverture, une page à la fois ──
  const _xh = new Map();   // uuid → { open, xp, source, rows, meta, next, busy, err, seq } ; survit aux redessins de la fiche
  const _xhOf = c => { let s = _xh.get(c.uuid); if (!s) { s = { open: false, source: '', rows: [], meta: null, next: null, busy: false, err: false, seq: 0 }; _xh.set(c.uuid, s); } return s; };
  const _XH_ICON = { expedition: '🧺', training: '🎯', cave: '⚔️', survival: '🕳️' };
  function _xhButton(c) {
    const s = _xhOf(c), b = el('button', 'cr-xh-btn'); b.type = 'button';
    const i = el('span', null, '🕘'); i.setAttribute('aria-hidden', 'true'); b.append(i, el('span', 'cr-xh-lbl', tr('xh_btn')));
    b.setAttribute('aria-label', `${tr('xh_title')} — ${c.nickname || loc(c.species.names)}`); b.setAttribute('aria-expanded', String(s.open)); b.setAttribute('aria-controls', `cr-xh-${c.uuid}`);
    b.addEventListener('click', () => { s.open = !s.open; b.setAttribute('aria-expanded', String(s.open)); if (s.open) _xhLoad(c); else _xhPaint(c); });
    return b;
  }
  function _xhPanel(c) {
    const s = _xhOf(c), p = el('div', 'cr-xh'); p.id = `cr-xh-${c.uuid}`; p.dataset.uuid = c.uuid;
    _xhFill(p, c, s);
    if (s.open && s.xp !== c.training.xp) setTimeout(() => _xhLoad(c), 0);   // gain reçu depuis la lecture : la liste suit
    return p;
  }
  const _xhPaint = c => document.querySelectorAll(`.cr-xh[data-uuid="${c.uuid}"]`).forEach(p => _xhFill(p, c, _xhOf(c)));
  async function _xhLoad(c, more = false) {
    if (!api) return;
    const s = _xhOf(c), seq = ++s.seq, q = new URLSearchParams();
    if (more && s.next) q.set('before', s.next);
    if (s.source) q.set('source', s.source);
    s.xp = c.training ? c.training.xp : 0; s.busy = true; s.err = false; _xhPaint(c);
    let r = null;
    try { r = await api('GET', `/api/creatures/${encodeURIComponent(c.uuid)}/xp${String(q) ? `?${q}` : ''}`); } catch (_) { r = null; }
    if (seq !== s.seq) return;   // réponse dépassée (filtre changé, réouverture)
    s.busy = false; s.err = !(r && r.ok && r.data && Array.isArray(r.data.items));
    if (!s.err) { s.meta = r.data; s.next = r.data.next; s.rows = more ? [...s.rows, ...r.data.items] : r.data.items; }
    _xhPaint(c);
  }
  function _xhRow(r) {
    const li = el('li', `cr-xh-row${r.level ? ' is-up' : ''}`), pic = el('span', 'cr-xh-pic', _XH_ICON[r.source] || '✨'); pic.setAttribute('aria-hidden', 'true');
    const src = r.image || (r.source === 'training' && typeof VillageAssets !== 'undefined' ? VillageAssets.buildingUrl('training-1', 256) : null);
    if (src) { const im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; im.src = src; im.addEventListener('error', () => { pic.textContent = _XH_ICON[r.source] || '✨'; }); pic.replaceChildren(im); }
    const kind = TXT.fr[`xh_${r.source}`] ? tr(`xh_${r.source}`) : 'XP', place = [loc(r.names), loc(r.detail)].filter(Boolean).join(' · ');
    const t = el('span', 'cr-xh-txt'); t.appendChild(el('b', null, kind)); if (place) t.appendChild(el('span', null, place)); t.appendChild(el('span', 'muted', when(r.at)));
    if (r.level) t.appendChild(el('span', 'cr-xh-up', tr('xh_lvl', { l: num(r.level) })));
    if (r.capped) t.appendChild(el('span', 'muted', tr('xh_cap')));
    li.append(pic, t, el('b', 'cr-xh-n', tr('t_gain', { n: num(r.xp) })));
    return li;
  }
  function _xhFill(p, c, s) {
    p.hidden = !s.open; p.setAttribute('aria-busy', String(s.busy));
    if (!s.open) { p.replaceChildren(); return; }
    const out = [], m = s.meta, say = k => out.push(el('p', 'cr-line muted', k));
    if (typeof DigTrips !== 'undefined' && !c.test && !c.synthetic) {   // #259 : XP ou butins, même entrée
      const t = el('div', 'trp-tabs'); t.setAttribute('role', 'tablist');
      for (const k of ['xp', 'loot']) { const b = el('button', null, DigTrips.tr(`t_${k}`)), on = (s.tab || 'xp') === k; b.type = 'button'; b.dataset.k = `xh-${k}`; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(on)); b.addEventListener('click', () => { s.tab = k; _xhFill(p, c, s); const n = p.querySelector(`[data-k="xh-${k}"]`); if (n) n.focus({ preventScroll: true }); }); t.appendChild(b); }
      out.push(t); if (s.tab === 'loot') { p.setAttribute('aria-busy', 'false'); if (!p.querySelector('.trp-hist')) p.replaceChildren(...out, DigTrips.list(c.uuid)); return; }
    }
    if (m && m.max) say(tr('xh_max'));
    if (m && m.sources.length > 1) {
      const f = el('select', 'cr-xh-sel'); f.setAttribute('aria-label', tr('xh_all'));
      for (const o of [{ id: '' }, ...m.sources]) { const e = el('option', null, o.id ? `${tr(`xh_${o.id}`)} (${num(o.n)})` : tr('xh_all')); e.value = o.id; f.appendChild(e); }
      f.value = s.source; f.addEventListener('change', () => { s.source = f.value; _xhLoad(c); }); out.push(f);
    }
    if (s.rows.length) { const ul = el('ul', 'cr-xh-list'); ul.append(...s.rows.map(_xhRow)); out.push(ul); }
    else if (m && !s.busy && !s.err && !m.partial) say(tr('xh_none'));
    else if (s.busy) say('…');
    if (s.err) { say(tr('xh_err')); const b = el('button', 'btn btn-outline cr-gear-btn', tr('i_retry')); b.type = 'button'; b.addEventListener('click', () => _xhLoad(c)); out.push(b); }
    else if (s.next) { const b = el('button', 'btn btn-outline cr-gear-btn cr-xh-more', tr('xh_more')); b.type = 'button'; b.disabled = s.busy; b.addEventListener('click', () => _xhLoad(c, true)); out.push(b); }
    else if (m && m.partial && !s.busy) say(m.since ? tr('xh_since', { d: day(m.since) }) : tr('xh_partial'));
    p.replaceChildren(...out);
  }
  function _gearRow(c) {
    const g = data && data.gear, r = c.exploration && c.exploration.rules;
    const bags = !!g && !!c.gear && typeof DigBags !== 'undefined' && (g.open || _wornBags(c).length > 0), ct = data && data.carts, cart = !!ct && !!c.cart && typeof DigCart !== 'undefined';   // #281
    if (!bags && !cart) return null;
    const cur = c.exploration && c.exploration.current, away = !!cur && _xPhase(cur, Date.now() + _skew).phase !== 'back', village = typeof DigVillage !== 'undefined' && DigVillage.goTo && DigVillage.isAllowed();
    const box = el('div', 'cr-gear-box'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', tr('g_title'));
    if (bags) box.appendChild(DigBags.panel({ key: c.uuid, view: g, worn: { slots: c.gear.slots || [c.gear.item, null] }, byLoad: r && r.byLoad, away, busy, act: (slot, item) => _xact('gear', c, { slot, item }), make: village ? () => DigVillage.goTo(g.buildType) : null }));
    if (cart) box.appendChild(DigCart.panel({ view: ct, item: c.cart.item, long: c.exploration && c.exploration.long, away, busy, act: item => _xact('cart', c, { item }), make: village ? () => DigVillage.goTo(ct.buildType) : null }));
    return box;
  }
  const _XPATH = { explore: '/api/creatures/explore?compact=1', claim: '/api/creatures/explore/claim?compact=1', gear: '/api/creatures/gear?compact=1', cart: '/api/creatures/cart?compact=1' };
  function _take(v) { data = _unpack(v); _stale = false; _skew = (data.nowMs || Date.now()) - Date.now(); _loadedAt = _dataAt = Date.now(); }
  /** #252 — toutes les expéditions rentrées en un geste : le serveur récupère chaque sortie comme sur sa fiche. */
  async function _claimAll() {
    if (busy || !api) return;
    if (!_xKeys.has('all')) _xKeys.set('all', _reqId());
    busy = true; flash = null; _redraw();
    let r = null;
    try { r = await api('POST', '/api/creatures/explore/claim-all?compact=1', { requestId: _xKeys.get('all') }); } catch (_) { r = null; }
    busy = false;
    if (!r) { flash = { ok: false, text: tr('e_net'), x: 'all' }; _redraw(); return; }
    _xKeys.delete('all');
    if (r.data && r.data.creatures) _take(r.data.creatures);
    if (r.ok) { const res = r.data.result; flash = { ok: true, x: 'all', all: res, loot: res.loot, seedSure: res.seedSure, text: Cards.tr('got_all', { n: num(res.count) }) }; _recap(); try { if (typeof DigMonuments !== 'undefined' && DigMonuments.load) DigMonuments.load(); } catch (_) {} }
    else { const key = `e_${r.data && r.data.code}`; flash = { ok: false, x: 'all', text: TXT.fr[key] ? tr(key) : (r.data && r.data.error) || tr('err') }; }
    _redraw();
  }
  /** #259 — butin crédité : la fiche de retour commune remplace le compte rendu en ligne, gardé seulement si elle n'a pas pu être lue. */
  function _recap() {
    if (typeof DigTrips === 'undefined') return;
    const mine = flash;
    DigTrips.show().then(ok => { if (ok && flash === mine) { flash = null; _redraw(); } }).catch(() => {});
  }
  async function _xact(kind, c, extra = {}) {
    if (busy || !api) return;
    const k = `${kind}:${c.uuid}:${JSON.stringify(extra)}`;
    if (!_xKeys.has(k)) _xKeys.set(k, _reqId());
    busy = true; flash = null;
    let r = null;
    try { r = await api('POST', _XPATH[kind], { creatureUuid: c.uuid, requestId: _xKeys.get(k), ...extra }); }
    catch (_) { r = null; }
    busy = false;
    if (!r) { flash = { ok: false, text: tr('e_net'), x: c.uuid }; _redraw(); return; }
    _xKeys.delete(k);
    if (r.data && r.data.creatures) _take(r.data.creatures);
    if (!r.ok) {
      const key = `e_${r.data && r.data.code}`;
      flash = { ok: false, text: (kind === 'cart' && typeof DigCart !== 'undefined' && DigCart.err(r.data && r.data.code, true)) || (TXT.fr[key] ? tr(key) : errorText(r.data && r.data.code) || (r.data && r.data.error) || tr('err')), x: c.uuid };
    } else if (kind === 'claim' && r.data.result && r.data.result.adventure) {   // #188 : la découverte s'affiche dans la fenêtre des aventures
      _redraw();
      if (typeof DigAdventures !== 'undefined') DigAdventures.open(() => load().then(_redraw), c.uuid);
      return;
    } else if (kind === 'claim') {
      const res = r.data.result || {};
      flash = { ok: true, text: tr(res.test ? 'x_got_test' : 'x_got', { l: _items(res.loot) }), x: c.uuid, loot: res.loot, seedSure: res.seedSure, test: !!res.test, gear: res.gear, cart: res.cart, gain: res.gain, levelBonus: res.levelBonus };
      if (res.credited) _recap();
      // #158 : butin réel crédité → l'onglet Inventaire relit son stock (sinon il resterait celui d'avant la récupération)
      if (res.credited) try { if (typeof DigMonuments !== 'undefined' && DigMonuments.load) DigMonuments.load(); } catch (_) {}
    } else if (kind === 'explore' && typeof DigTrips !== 'undefined') DigTrips.refresh();   // #259 : prochain retour attendu
    _redraw();
  }
  function _xPhase(x, nowMs) {
    const t0 = Date.parse(x.startedAt), t1 = Date.parse(x.endsAt);
    if (nowMs >= t1) return { phase: 'back', progress: 1, leftMs: 0 };
    const f = Math.max(0, (nowMs - t0) / Math.max(1, t1 - t0));
    const { out, back } = x.trip || TRIP;
    return { phase: f < out ? 'depart' : f < back ? 'explore' : 'return', progress: f, leftMs: t1 - nowMs };
  }
  // #186 : bornes des ÉTIQUETTES du trajet (le serveur envoie les mêmes avec l'expédition) ; sans effet sur la place
  const TRIP = { out: 0.45, back: 0.55 };
  /**
   * #186 — place et sens de marche dans la scène, déduits du SEUL temps écoulé (comme la barre et le compte à rebours) :
   * aller-retour continu, sans pause. `at` 0 = point de départ, 1 = lieu exploré, atteint à la moitié du temps ;
   * `toward` = côté vers lequel il avance.
   */
  function _xPlace(progress) {
    const p = Math.max(0, Math.min(1, progress));
    return { at: p < 0.5 ? 2 * p : 2 * (1 - p), toward: p < 0.5 ? 'right' : 'left' };
  }
  /** Applique l'étape à la scène ; `snap` = sans glissement (retour sur l'onglet après une pause). */
  function _xStage(sc, p, snap) {
    const w = _xPlace(p.progress);
    sc.className = `crx-scene is-${p.phase}${sc.dataset.facing === w.toward ? '' : ' is-flip'}${snap ? ' is-snap' : ''}`;
    sc.style.setProperty('--crx-at', w.at.toFixed(5));
    const d = sc.querySelector('.dga');   // #185 : marche tant qu'il avance, repos une fois rentré ou à l'arrêt
    if (d) DiglingAnim.set(d, { clip: p.phase === 'back' || p.phase === 'still' ? 'idle' : 'walk' });
  }
  const _xPct = p => `${(p.progress * 100).toFixed(2)}%`;
  /** Animations de la scène en pause hors écran. */
  const _xSeen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(es => es.forEach(e => {
    if (!e.target.isConnected) _xSeen.unobserve(e.target); else e.target.toggleAttribute('data-off', !e.isIntersecting);
  }));
  function _xLabel(ph, zone, adv) { return tr(`${adv && ph !== 'return' ? 'xa' : 'x'}_${ph}`, { z: loc(zone && zone.names) }); }
  let _xLast = 0;
  function _xTick() {
    const nodes = document.querySelectorAll('.crx-live');
    if (!nodes.length) { clearInterval(_xTimer); _xTimer = 0; return; }
    const now = Date.now() + _skew;
    const snap = Math.abs(now - _xLast) > 3000; _xLast = now;
    let reload = false;
    nodes.forEach(n => {
      const x = { startedAt: n.dataset.start, endsAt: n.dataset.end, trip: n.dataset.trip ? JSON.parse(n.dataset.trip) : null };
      const p = _xPhase(x, now);
      if (p.phase === 'back' && n.dataset.phase !== 'back') reload = true;
      n.dataset.phase = p.phase;
      const sc = n.querySelector('.crx-scene'); if (sc) _xStage(sc, p, snap);
      const lb = n.querySelector('.crx-state'); if (lb) lb.textContent = _xLabel(p.phase, { names: JSON.parse(n.dataset.zone || '{}') }, !!n.dataset.adv);
      const lf = n.querySelector('.crx-left'); if (lf) lf.textContent = p.leftMs > 0 ? tr('x_left', { t: dur(p.leftMs) }) : '';
      const bar = n.querySelector('.crx-bar > span'); if (bar) bar.style.width = _xPct(p);
    });
    if (reload) load().then(_redraw);
  }
  let _campTimer = 0;
  /** #214 — compte à rebours d'une séance sur la fiche ; relecture du serveur à la fin. */
  function _campTick() {
    const nodes = document.querySelectorAll('.crx-camp-t');
    if (!nodes.length) { clearInterval(_campTimer); _campTimer = 0; return; }
    let over = false;
    nodes.forEach(n => { const left = Number(n.dataset.end) - (Date.now() + _skew); if (left > 0) n.textContent = tr('t_on', { t: dur(left) }); else over = true; });
    if (over) { clearInterval(_campTimer); _campTimer = 0; load().then(_redraw); }
  }
  function _xScene(zone, c) {
    const sc = el('div', 'crx-scene');
    if (zone && zone.image) sc.style.backgroundImage = `url("${zone.image}")`;
    const sp = el('div', `crx-walker variant-${c.variant}`);
    const turn = el('span', 'crx-turn', c.species.image ? null : (c.species.icon || '🦎'));   // #186 : seul le Digling se retourne
    if (c.species.image) { const img = document.createElement('img'); img.src = c.species.image; img.alt = ''; turn.appendChild(_alive(img, c.species.anim)); }
    sp.appendChild(turn);
    resonate(sp, c.resonance);
    sc.dataset.facing = c.species.facing === 'right' ? 'right' : 'left';
    if (_xSeen) _xSeen.observe(sc);
    sc.appendChild(sp);
    sc.setAttribute('aria-hidden', 'true');
    return sc;
  }
  /** #188 — même scène pour les aventures : place le Digling à `progress` (0…1) et renvoie l'étape affichée. */
  function _sceneAt(sc, progress) {
    const phase = progress >= 1 ? 'back' : progress < TRIP.out ? 'depart' : progress < TRIP.back ? 'explore' : 'return';
    _xStage(sc, { phase, progress });
    return phase;
  }
  /** Un lieu et son départ : butins sûrs, trouvailles du régime, durée et énergie. `off` = départ impossible pour l'instant. */
  function _zoneCard(c, z, rules, off, x) {
    const t = el('div', `crx-zone${z.forage ? ' has-forage' : ''}`), th = el('div', 'crx-thumb'), info = el('div', 'crx-info');
    if (z.thumb || z.image) th.style.backgroundImage = `url("${z.thumb || z.image}")`; else th.textContent = z.icon || '🧭';
    th.setAttribute('aria-hidden', 'true');
    info.append(el('strong', null, `${z.icon ? z.icon + ' ' : ''}${loc(z.names)}`), ..._sureLines(z));
    t.append(th, info);
    if (z.forage) t.appendChild(_forageBlock(z.forage, x));
    const b = el('button', 'btn btn-primary crx-go', tr('x_go', { t: rules.durationMs && typeof DigStats !== 'undefined' ? DigStats.exact(rules.durationMs) : dur(rules.durationMinutes * 60_000), c: rules.staminaCost })); b.type = 'button';
    b.setAttribute('aria-label', `${loc(z.names)} · ${b.textContent}`);
    b.disabled = busy || off || (!z.rewards.length && !!z.forage && !z.forage.items.length && !z.forage.seeds.length);   // #170 : rien à y trouver
    b.addEventListener('click', () => _xact('explore', c, { zoneId: z.id, ...(data.climate ? { climate: data.climate.key } : {}) }));
    t.appendChild(b);
    const l = x.long, v = data && data.carts;   // #281 : récolte longue, réglée dans Exploration (butin, carriole et durée dits avant l'envoi)
    if (l && v && v.open && data.adventures && x.zones.includes(z) && typeof DigAdventures !== 'undefined' && typeof DigCart !== 'undefined') {
      const g = el('button', 'btn btn-secondary crx-long', `🛒 ${DigCart.tr('long')} · ${DigStats.exact(l.durationMs)} · ⚡${num(l.staminaCost)}`); g.type = 'button'; g.disabled = busy; g.setAttribute('aria-label', `${loc(z.names)} · ${g.textContent}`);
      g.addEventListener('click', () => DigAdventures.open(_again, c.uuid, { place: z.id, long: true })); t.appendChild(g);
    }
    return t;
  }
  const _worldName = w => `${w.icon || '✨'} ${loc(w.names)}`;
  /** #229 — monde exclusif d'un Digling événementiel, sous ses expéditions ordinaires : compteur du jour du compte, lieux, XP du retour. */
  function _worldBlock(c) {
    const x = c.exploration, w = x.world, done = w.daily.used >= w.daily.max, tired = x.stamina < w.rules.staminaCost, box = el('section', 'crx is-givre'), head = el('div', 'crx-head');
    const n = el('span', 'cri-tag crx-givre-tag', `${num(w.daily.used)} / ${num(w.daily.max)}`), say = tr('x_daily', { u: num(w.daily.used), m: num(w.daily.max) });
    n.setAttribute('role', 'img'); n.setAttribute('aria-label', say); n.title = say;
    head.append(el('strong', null, _worldName(w)), n); box.appendChild(head);
    if (done) box.appendChild(el('p', 'cr-line crx-daily is-warn', tr('x_daily_done', { t: dur(w.daily.resetInMs) })));
    else if (tired) box.appendChild(el('p', 'cr-line is-warn', tr('x_tired', { t: dur(w.staminaReadyInMs) })));
    const lv = _levelLine(null, w.xp); if (lv && !done) box.appendChild(lv);
    const list = el('div', 'crx-zones'); for (const z of w.zones) list.appendChild(_zoneCard(c, z, w.rules, done || tired, x)); box.appendChild(list);
    const det = el('details', 'cri-rules'); det.append(el('summary', null, `ⓘ ${tr('x_rules')}`), el('p', 'cri-muted', tr('x_rules_givre', { d: dur(w.rules.durationMinutes * 60_000), c: w.rules.staminaCost, m: num(w.daily.max) }))); box.appendChild(det);
    return box;
  }
  function _exploreBlock(c) {
    const x = c.exploration;
    const w = x.world, gv = !!(w && x.current && w.zones.some(z => z.id === x.current.zoneId));   // #229 : sortie en cours dans son monde exclusif
    const box = el('section', `crx${x.mode === 'test' ? ' is-test' : ''}${gv ? ' is-givre' : ''}`);
    const head = el('div', 'crx-head');
    head.appendChild(el('strong', null, gv ? _worldName(w) : tr(x.current && x.current.kind === 'adventure' ? 'x_adv' : 'x_title')));
    if (x.mode === 'test') head.appendChild(el('span', 'cri-tag', tr('x_test')));
    if (!x.current || x.mode === 'test' || gv) box.appendChild(head);   // #252 : en cours, la plaque dit déjà la nature de la sortie
    const zoneOf = id => [...x.zones, ...(w ? w.zones : [])].find(z => z.id === id) || null;
    if (x.current) {
      const adv = x.current.kind === 'adventure', zone = adv ? { image: x.current.image } : zoneOf(x.current.zoneId);   // #188 : destination inconnue
      const live = el('div', 'crx-live'); if (adv) live.dataset.adv = '1';
      live.dataset.start = x.current.startedAt; live.dataset.end = x.current.endsAt; live.dataset.zone = JSON.stringify((zone && zone.names) || {});
      if (x.current.trip) live.dataset.trip = JSON.stringify(x.current.trip);
      const p = _xPhase(x.current, Date.now() + _skew);
      live.dataset.phase = p.phase;
      const sc = _xScene(zone, c); _xStage(sc, p);
      live.appendChild(sc);
      const row = el('div', 'crx-row');
      row.appendChild(el('span', 'crx-state', _xLabel(p.phase, zone, adv)));
      row.appendChild(el('span', 'crx-left', p.leftMs > 0 ? tr('x_left', { t: dur(p.leftMs) }) : ''));
      live.appendChild(row);
      const bar = el('div', 'cr-bar crx-bar'); const f = el('span'); f.style.width = _xPct(p); bar.appendChild(f); live.appendChild(bar);
      live.append(..._cartLine(x.current.cart, false), ..._gearLines(x.current.gear, false));   // #213, #256 : figé au départ ; les trouvailles restent cachées
      const lv = _levelLine(x.current.levelBonus, x.current.xp); if (lv) live.appendChild(lv);   // #214
      box.appendChild(live);
      if (p.phase !== 'back' && !_xTimer) _xTimer = setInterval(_xTick, 1000);
    } else if (_trLeft(c.training) > 0) {   // #214 : au camp, aucune sortie possible
      const s = c.training.session, p = el('p', 'cr-line crx-camp'), n = el('span', 'crx-camp-t', tr('t_on', { t: dur(_trLeft(c.training)) }));
      n.dataset.end = String(s.endsAt); p.appendChild(n); box.appendChild(p);
      const b = el('button', 'btn btn-outline crx-tocamp', tr('t_collect')); b.type = 'button'; b.addEventListener('click', () => _toCamp(c.training, c.uuid)); box.appendChild(b);
      if (!_campTimer) _campTimer = setInterval(_campTick, 1000);
    } else if (x.mode === 'world') box.appendChild(el('p', 'cr-line muted', tr('x_paused')));   // #229 : seul son monde exclusif est ouvert
    else {
      const tired = x.stamina < x.rules.staminaCost;
      if (tired) box.appendChild(el('p', 'cr-line is-warn', tr('x_tired', { t: dur(x.staminaReadyInMs) })));
      if (x.next && !(flash && flash.x === c.uuid && flash.gear)) box.append(..._gearLines(x.next.gear, false));   // #213 : une fois pour tous les lieux, pas sous le rapport qui vient de le dire
      const tn = x.mode === 'normal' && c.training;   // #214 : ce que la prochaine sortie rapportera en plus, et la séance finie qui attend
      if (tn && tn.open) { const l = _levelLine({ level: tn.level, bonus: tn.bonus }, tn.expeditionXp); if (l && !(flash && flash.x === c.uuid && flash.gain)) box.appendChild(l); }
      if (tn && tn.session) {
        const p = el('p', 'cr-line crx-camp', tr('t_done')), b = el('button', 'btn btn-outline crx-tocamp', tr('t_collect')); b.type = 'button'; b.addEventListener('click', () => _toCamp(tn, c.uuid)); box.append(p, b);
      }
      const list = el('div', 'crx-zones'), many = x.zones.length > 3 || !!w, picked = many && (zoneOf(_xPick.get(c.uuid)) || x.zones[0]);
      if (many) {   // #188 : lieux découverts en grille, un seul lieu détaillé à la fois
        const g = el('div', 'xpl-grid crx-pick');
        for (const z of x.zones) {
          const b = el('button', `xpl-tilep${z === picked ? ' is-on' : ''}`); b.type = 'button'; b.setAttribute('aria-pressed', String(z === picked));
          b.style.backgroundImage = `linear-gradient(180deg, transparent 40%, rgba(12, 15, 25, 0.9)), url("${z.thumb || z.image}")`;
          b.appendChild(el('span', null, loc(z.names))); b.addEventListener('click', () => { _xPick.set(c.uuid, z.id); flash = null; _redraw(); }); g.appendChild(b);
        }
        box.appendChild(g);
      }
      const wx = typeof DigClimate !== 'undefined' && DigClimate.time(data.climate, x.rules.durationMs, x.rules.plainMs); if (wx) list.appendChild(wx);   // #283
      for (const z of many ? [picked] : x.zones) list.appendChild(_zoneCard(c, z, x.rules, tired, x));
      box.appendChild(list);
    }
    // #158 (recette du 25/12) : « dernier butin » (même pendant une nouvelle sortie) distinct du « cumul » des recettes ;
    // les anciennes ressources de mine sont sur une ligne à part, marquées comme retirées (journal et registre inchangés).
    if (x.last && x.last.loot && x.mode !== 'test' && Object.keys(x.last.loot).length) {   // #205 : dernier butin réel, icônes de l'inventaire
      if (!(flash && flash.x === c.uuid)) {
        const l = el('div', 'crx-last'); l.append(el('span', 'cr-line muted', tr('x_last', { l: '' }).trim()), _lootChips(x.last.loot), ..._cartLine(x.last.cart, true), ..._gearLines(x.last.gear, true)); box.appendChild(l);
      }
    } else if (x.last && x.last.loot && !(flash && flash.x === c.uuid)) box.appendChild(el('p', 'cr-line muted crx-last', tr(x.mode === 'test' ? 'x_last_test' : 'x_last', { l: _items(x.last.loot, x.last.legacy || []) })));
    if (x.testLoot && Object.keys(x.testLoot).length) {
      if (x.forage) {   // #170 : inventaire de recette illustré, replié
        const inv = el('details', 'cri-rules crx-bag');
        inv.appendChild(el('summary', null, `${tr('x_bag')} · ${num(Object.keys(x.testLoot).length)}`));
        inv.appendChild(_lootChips(x.testLoot));
        box.appendChild(inv);
      } else box.appendChild(el('p', 'cr-line muted crx-testloot', tr('x_test_loot', { l: _items(x.testLoot) })));
    }
    if (x.testLootLegacy && Object.keys(x.testLootLegacy).length) box.appendChild(el('p', 'cr-line muted crx-testlegacy', tr('x_test_legacy', { l: _items(x.testLootLegacy) })));
    if (gv || x.mode === 'world') return box;   // règles : dans la section de son monde
    const det = el('details', 'cri-rules');
    det.appendChild(el('summary', null, `ⓘ ${tr('x_rules')}`));
    det.appendChild(el('p', 'cri-muted', tr('x_rules_txt', { d: dur(x.rules.durationMinutes * 60_000), c: x.rules.staminaCost, r: x.rules.staminaRegenPerHour })));
    if (x.forage) det.appendChild(el('p', 'cri-muted', tr('x_natural_txt')));
    if (x.mode === 'test') det.appendChild(el('p', 'cri-muted', tr('x_test_txt')));
    box.appendChild(det);
    return box;
  }

  // ── #163 : types, bestiaire et collection personnelle ─────────────────────────
  let bView = null, bDetail = null;   // 'mine' | 'bestiary' ; clé d'espèce ouverte dans le bestiaire
  const _typeOf = id => (id && data && Array.isArray(data.types) ? data.types.find(t => t.id === id) : null) || null;
  const _rar = r => (r ? tr(`r_${String(r).replace(/-/g, '_')}`) : '');
  /** Pastille « 🌿 Nature · Commune » (type descriptif, aucune affinité). */
  function _typeChip(t, rarity) {
    const c = el('span', `cr-type rar-${rarity || 'commun'}`, `${t.icon || ''} ${loc(t.names)}${rarity ? ` · ${_rar(rarity)}` : ''}`);
    c.style.setProperty('--cr-type', t.color || '#888');
    return c;
  }
  /** #170 — pastille du régime alimentaire de l'espèce (descriptif : ni faim, ni nourrissage). */
  function _dietChip(d) {
    const n = loc(d.names), c = el('span', 'cr-diet', `${d.icon || ''} ${n}`);
    c.title = tr('d_line', { d: n }); c.setAttribute('aria-label', c.title);
    return c;
  }
  // #153 (24/12) : plusieurs matériaux ciblés (tous les légendaires) — noms complets dans la règle, icônes seules dans le bestiaire
  // Blocs d'origine sans `names` au catalogue (émeraude, diamant…) : nom traduit du jeu, comme l'inventaire
  function _blockName(id) {
    try { const t = id && typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; return t ? Blocks.displayName(t) : null; } catch (_) { return null; }
  }
  function _legend(x) { return x.materialRarity === 'legendaire' && Array.isArray(x.materials) && x.materials.length > 1; }
  function _matsLabel(x, long) {
    const one = m => `${m.icon ? `${m.icon} ` : ''}${loc(m.names) || _blockName(m.id) || m.id || ''}`.trim();
    if (Array.isArray(x.materials) && x.materials.length > 1) return long ? x.materials.map(one).join(', ') : x.materials.map(m => m.icon || loc(m.names) || m.id).join('');
    return one({ id: x.materialId, names: x.materialNames, icon: x.materialIcon });
  }
  /**
   * #167 — dans un texte qui cite des matériaux, chaque emoji de matériau devient son illustration de bloc (même image
   * qu'au minage et dans l'inventaire, IconLibrary). Sans image : emoji d'origine, texte inchangé.
   */
  function _matIcons(node, x, named) {
    if (!x || typeof IconLibrary === 'undefined' || typeof Blocks === 'undefined') return node;
    for (const m of (Array.isArray(x.materials) && x.materials.length ? x.materials : [{ id: x.materialId, icon: x.materialIcon }])) {
      let type = null;
      try { type = m.id ? Blocks.byId(m.id) : null; } catch (_) {}
      if (!type || !m.icon) continue;
      const txt = [...node.childNodes].find(c => c.nodeType === 3 && c.data.includes(m.icon));
      if (!txt) continue;
      const i = txt.data.indexOf(m.icon), rest = txt.splitText(i), s = el('span', 'cr-mat');
      rest.data = rest.data.slice(m.icon.length);
      if (named) s.setAttribute('aria-hidden', 'true');   // le nom suit déjà l'icône
      else { s.title = _blockName(m.id) || ''; s.setAttribute('role', 'img'); s.setAttribute('aria-label', s.title); }
      IconLibrary.render(s, type);
      rest.before(s);
    }
    return node;
  }
  function _srcText(x) {
    if (x.kind === 'mining') {
      const base = tr(_legend(x) ? 'src_mining_leg' : 'src_mining', { m: _matsLabel(x, false), d: num(x.minDepth), r: num(x.remaining), c: num(x.cap) });
      // #177 : jet commun à toute la collection fossile (jamais 10 % par type)
      return x.poolSize > 1 && x.chancePct > 0 ? `${base} · ${tr('src_pool', { k: num(Math.max(1, Math.round(100 / x.chancePct))) })}` : base;
    }
    if (x.kind === 'referral') return tr('src_referral', { n: num(x.referees), d: num(x.depth) });
    if (x.kind === 'starter') return tr('src_starter');
    if (x.kind === 'progress') return tr('src_progress', { d: num(x.depth) });   // #206
    if (x.kind === 'hidden') return tr('src_hidden', { d: num(x.minDepth) });   // #225
    if (x.kind === 'ritual') return tr('src_ritual');   // #292
    if (x.kind === 'cave') return tr('src_cave', { n: num(x.level) });   // #184
    if (x.kind === 'first_day') return tr(x.live ? 'src_first_day_now' : x.next ? 'src_first_day' : 'src_first_day_off', { d: x.next ? day(`${x.next}T12:00:00Z`) : '' });   // #286
    if (x.kind === 'holiday') return tr(x.live ? 'src_holiday' : 'src_holiday_past', { a: _hd(x.startsAt), b: _hd(x.endsAt, true) });   // #168
    return '';
  }
  function _bArt(sp, cls) {
    const a = el('div', `cr-bart ${cls || ''}${sp.discovered ? '' : ' is-unknown'}`);
    a.style.setProperty('--cr-color', sp.color || '#5a6070');
    a.setAttribute('aria-hidden', 'true');
    const src = sp.discovered ? sp.image : sp.silhouette;
    if (src) { const img = document.createElement('img'); img.src = src; img.alt = ''; img.loading = 'lazy'; img.onerror = () => { img.remove(); a.textContent = sp.discovered ? (sp.icon || '🦎') : '❔'; }; a.appendChild(_alive(img, sp.discovered ? sp.anim : null)); }
    else a.textContent = sp.discovered ? (sp.icon || '🦎') : '❔';
    return a;
  }
  /**
   * #225, #262 — recherche du bestiaire, toujours visible près du compteur ; filtres (type, rareté, régime, profondeur) sous un bouton. Ils se combinent
   * entre eux et avec la provenance, et masquent les tuiles sur place : le champ garde le focus.
   * Une espèce non découverte n'est trouvée que par ce que son étiquette montre déjà (type, rareté, provenance, profondeur), jamais par son nom ni son régime.
   */
  const BF_NONE = { q: '', type: '', rarity: '', diet: '', depth: '' }, BF_DEPTHS = [100, 250, 500, 1000];
  const _bf = { open: false, ...BF_NONE };
  const _norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** Première profondeur où un œuf de l'espèce peut apparaître ; null : la source ne dépend pas de la profondeur du joueur. */
  function _bDepth(x) {
    const d = (x.sources || []).map(s => (s.kind === 'progress' ? s.depth : ['hidden', 'mining'].includes(s.kind) ? s.minDepth : NaN)).filter(Number.isFinite);
    return d.length ? Math.min(...d) : null;
  }
  const _dietKey = x => (x.discovered && x.diet ? x.diet.detail || x.diet.id : null);
  function _bMatch(x, f) {
    const words = _norm(f.q).split(/\s+/).filter(Boolean), depth = f.depth ? _bDepth(x) : null;
    const text = words.length ? _norm([x.type && loc(x.type.names), _rar(x.rarity), tr(`o_${x.origin}`), ...(x.discovered ? [loc(x.names), x.diet && loc(x.diet.names)] : [])].filter(Boolean).join(' ')) : '';
    return words.every(w => text.includes(w)) && (!f.type || (x.type && x.type.id === f.type)) && (!f.rarity || x.rarity === f.rarity)
      && (!f.diet || _dietKey(x) === f.diet) && (!f.depth || (depth !== null && depth <= Number(f.depth)));
  }
  /** `all` : tout le bestiaire (choix des listes) ; `list` et `tiles` : espèces affichées après le filtre de provenance. */
  function _bestiaryFilter(all, list, tiles, none) {
    const box = el('div', 'cr-bfilter'), bar = el('div', 'cr-bf-bar'), body = el('div', 'cr-bf-row'), RANK = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
    const uniq = pick => [...new Map(all.map(pick).filter(Boolean).map(x => [x[0], x])).values()];
    const opts = {
      type: uniq(x => x.type && [x.type.id, `${x.type.icon || ''} ${loc(x.type.names)}`.trim()]),
      rarity: uniq(x => x.rarity && [x.rarity, _rar(x.rarity)]).sort((a, b) => RANK.indexOf(a[0]) - RANK.indexOf(b[0])),
      diet: uniq(x => _dietKey(x) && [_dietKey(x), `${x.diet.icon || ''} ${loc(x.diet.names)}`.trim()]),
      depth: BF_DEPTHS.map(d => [String(d), tr('bf_upto', { d: num(d) })]),
    };
    const field = el('div', 'cr-bf-field'), q = el('input', 'cr-bf-q'), clear = el('button', 'cr-bf-x', '✕');
    q.type = 'search'; q.value = _bf.q; q.placeholder = tr('bf_ph'); q.setAttribute('aria-label', tr('bf_search')); q.maxLength = 30; q.autocomplete = 'off'; q.enterKeyHint = 'search';
    q.addEventListener('input', () => { _bf.q = q.value; apply(); });
    clear.type = 'button'; clear.setAttribute('aria-label', tr('bf_clear')); clear.title = tr('bf_clear');
    clear.addEventListener('click', () => { _bf.q = q.value = ''; apply(); q.focus(); });
    field.append(el('span', 'cr-bf-ico', '🔎'), q, clear); field.firstChild.setAttribute('aria-hidden', 'true');
    const more = el('button', 'cr-bf-more'); more.type = 'button';
    more.addEventListener('click', () => { _bf.open = !_bf.open; apply(); });
    bar.append(field, more);
    const sels = {};
    for (const [k, label] of [['type', 'bf_type'], ['rarity', 'bf_rar'], ['diet', 'bf_diet'], ['depth', 'bf_depth']]) {
      const l = el('label', 'cr-bf-l', tr(label)), sel = sels[k] = el('select');
      if (!opts[k].some(o => o[0] === _bf[k])) _bf[k] = '';
      for (const [v, t] of [['', tr('bf_all')], ...opts[k]]) { const o = el('option', null, t); o.value = v; sel.appendChild(o); }
      sel.value = _bf[k]; sel.disabled = !opts[k].length;
      sel.addEventListener('change', () => { _bf[k] = sel.value; apply(); });
      l.appendChild(sel); body.appendChild(l);
    }
    const line = el('div', 'cr-bf-line'), count = el('span'), reset = el('button', 'cr-bf-reset', tr('bf_reset')), secret = el('p', 'mon-note muted', tr('bf_secret'));
    count.setAttribute('role', 'status'); reset.type = 'button';
    reset.addEventListener('click', () => {
      Object.assign(_bf, BF_NONE);
      if (_origin) { _origin = null; _redraw(); return; }
      q.value = ''; for (const x of Object.values(sels)) x.value = ''; apply(); q.focus({ preventScroll: true });
    });
    line.append(count, reset); box.append(bar, body, line, secret);
    function apply() {
      const picked = ['type', 'rarity', 'diet', 'depth'].filter(k => _bf[k]).length, typed = !!_bf.q.trim(); let n = 0;
      list.forEach((x, i) => { const ok = _bMatch(x, _bf); tiles[i].hidden = !ok; if (ok) n++; });
      more.textContent = picked ? `${tr('bf_btn')} (${picked})` : tr('bf_btn'); more.classList.toggle('is-on', picked > 0); more.setAttribute('aria-expanded', String(_bf.open));
      body.hidden = !_bf.open; clear.hidden = !_bf.q; line.hidden = !(typed || picked); count.textContent = tr('bf_count', { n: num(n) });
      none.hidden = n > 0; secret.hidden = !(typed || _bf.diet);
    }
    apply();
    return box;
  }
  function _bestiaryGrid(b) {
    const wrap = el('div', 'cr-bwrap');
    // #163 (recette du 24/12) : espèces publiques découvertes ≠ créatures possédées (une créature de recette n'y entre pas)
    wrap.appendChild(el('p', 'cr-bcount', tr('b_count', { d: num(b.discovered), t: num(b.total) })));
    if ((data.creatures || []).some(c => c.test || c.synthetic)) wrap.appendChild(el('p', 'cr-bnote', tr('b_test_note')));
    const nav = _originNav(b.species, x => x.origin); if (nav) wrap.appendChild(nav);
    const top = nav;   // #262 : la recherche se place entre le compteur et les provenances
    if (_origin === 'progress') { const pg = _progressCard({ link: true }); if (pg) wrap.appendChild(pg); }
    if (_origin === 'hidden') { const hd = _hiddenCard({ fold: true }); if (hd) wrap.appendChild(hd); }   // #225
    const box = el('div', 'cr-bgrid');
    wrap.appendChild(box);
    if (!b.species.length) { box.appendChild(el('p', 'mon-note muted', tr('b_empty'))); return wrap; }
    // #206 : la famille Progression suit l'ordre des paliers
    const depthOf = sp => ((sp.sources || []).find(x => x.kind === 'progress') || {}).depth || 0;
    const shown = _origin ? b.species.filter(x => x.origin === _origin) : b.species;
    const ordered = _origin === 'progress' ? [...shown].sort((x, y) => depthOf(x) - depthOf(y)) : shown, tiles = [];
    for (const sp of ordered) {
      const tile = el('button', `cr-btile rar-${sp.rarity || 'commun'}${sp.discovered ? ' is-found' : ''}`);
      tile.type = 'button';
      tile.appendChild(_bArt(sp));
      tile.appendChild(el('span', 'cr-bname', sp.discovered ? loc(sp.names) : tr('b_unknown')));
      tile.appendChild(el('span', 'cr-bmeta', `${sp.type ? sp.type.icon || '' : ''} ${_rar(sp.rarity)}`.trim()));
      if (sp.eggsHeld) tile.appendChild(el('span', 'cr-bbadge', '🥚'));
      tile.setAttribute('aria-label', `${sp.discovered ? loc(sp.names) : tr('b_unknown')} · ${sp.type ? loc(sp.type.names) : ''} · ${_rar(sp.rarity)}`);
      tile.dataset.sp = sp.key;
      tile.addEventListener('click', () => { if (_mine && _mine.best) _mineGo(true, sp.key); else { bDetail = sp.key; _redraw(); } });
      box.appendChild(tile); tiles.push(tile);
    }
    const none = el('p', 'mon-note muted', tr('bf_none')); none.setAttribute('role', 'status'); none.hidden = true;
    wrap.insertBefore(_bestiaryFilter(b.species, ordered, tiles, none), top || box); wrap.appendChild(none);   // #225
    return wrap;
  }
  function _bestiaryDetail(sp) {
    const box = el('div', 'cr-bdetail');
    if (!(_mine && _mine.best)) {   // #220 : dans le village, le retour est celui de l'en-tête
      const back = el('button', 'cr-bback', tr('b_back')); back.type = 'button'; back.dataset.navBack = '';   // #163 : lien de retour Dig (plus de bouton gris natif)
      back.addEventListener('click', () => { bDetail = null; _redraw(); });
      box.appendChild(back);
    }
    const card = el('article', `cr-card cr-bsheet rar-${sp.rarity || 'commun'}`);
    const head = el('div', 'cr-head');
    head.appendChild(_bArt(sp, 'is-big'));
    const t = el('div', 'cr-title');
    t.appendChild(el('strong', null, sp.discovered ? loc(sp.names) : tr('b_unknown')));
    if (sp.type) t.appendChild(_typeChip(sp.type, sp.rarity));
    else if (sp.rarity) t.appendChild(el('span', 'cr-sub', _rar(sp.rarity)));
    if (sp.discovered && sp.diet) t.appendChild(_dietChip(sp.diet));
    head.appendChild(t);
    card.appendChild(head);
    card.appendChild(el('p', `cr-line cr-bdesc${sp.discovered ? '' : ' is-secret'}`, sp.discovered ? loc(sp.descriptions) : tr('b_secret')));
    if (sp.eggsHeld) card.appendChild(el('p', 'cr-line cr-hint', tr('b_egg_held')));
    card.appendChild(el('h4', 'cr-bh', tr('b_sources')));
    const ul = el('ul', 'cr-bsrc');
    for (const x of sp.sources || []) ul.appendChild(_matIcons(el('li', null, _srcText(x)), x.kind === 'mining' ? x : null, !_legend(x)));
    if (!(sp.sources || []).length) ul.appendChild(el('li', 'muted', tr('b_none_src')));
    card.appendChild(ul);
    box.appendChild(card);
    if (sp.discovered) {
      box.appendChild(el('h4', 'cr-bh', tr('b_mine')));
      const mine = (sp.mine || []).map(m => data.creatures.find(c => c.uuid === m.uuid)).filter(Boolean);
      if (!mine.length) box.appendChild(el('p', 'mon-note muted', tr('b_none_mine')));
      if (mine.length) box.appendChild(Cards.plain(mine, _galleryHost()));
    }
    return box;
  }
  function _viewNav(b, view) {
    const nav = el('div', 'cr-views cr-seg');   // #163 : contrôle segmenté léger (plus de 2e rangée de puces lourdes)
    nav.setAttribute('role', 'tablist');
    for (const [k, label] of [['mine', tr('v_mine', { n: num(_real().length) })], ['bestiary', tr('v_bestiary', { d: num(b.discovered), t: num(b.total) })]]) {
      const x = el('button', `cr-seg-btn${view === k ? ' is-on' : ''}`, label);
      x.type = 'button'; x.setAttribute('role', 'tab'); x.setAttribute('aria-selected', String(view === k));
      x.addEventListener('click', () => { bView = k; bDetail = null; _redraw(); });
      nav.appendChild(x);
    }
    return nav;
  }

  /** #184 — entrée des grottes sauvages ; rien si elles sont fermées pour ce compte. Au retour, stamina et résumé sont relus. */
  function _caveTile() {
    if (!data || !data.caves || typeof DigWildCave === 'undefined') return null;
    return DigWildCave.tile(data.caves, () => load().then(_redraw));
  }

  /** #245 — entrée de l'Épreuve des profondeurs ; rien si elle est fermée pour ce compte. */
  function _survivalTile() {
    if (!data || !data.survival || typeof DigSurvival === 'undefined') return null;
    return DigSurvival.tile(data.survival, () => load().then(_redraw));
  }

  /** #232 — sceaux de maîtrise ; `node` : porte le point « nouveau » (une seule entrée le porte). */
  function _sealTile(node) {
    return data && data.seals && typeof DigSeals !== 'undefined' ? DigSeals.tile(data.seals, () => load().then(_redraw), node) : null;
  }

  /** #188 — entrée des aventures de découverte ; rien si elles sont fermées pour ce compte. */
  function _adventureTile() {
    if (!data || !data.adventures || typeof DigAdventures === 'undefined') return null;
    return DigAdventures.tile(data.adventures, () => load().then(_redraw));
  }

  function paneCreatures() {
    const box = el('div', 'mon-pane cr-pane');
    if (!data) { box.appendChild(el('p', 'mon-note', tr('loading'))); return box; }
    // #192 : fiche d'UN Digling (« Voir … » après l'éclosion) ; retour vers toute la liste
    const solo = _solo && data.creatures.find(c => c.uuid === _solo);
    if (solo) {
      const back = el('button', 'cr-bback', tr('vm_back_list')); back.type = 'button'; back.dataset.navBack = '';
      if (_soloBest) back.textContent = tr('b_back');
      back.addEventListener('click', () => { _solo = null; if (!_soloBest) bView = 'mine'; flash = null; _redraw(); });
      box.append(back, _sheet(solo));
      return box;
    }
    if (data.sandbox) box.appendChild(el('p', 'previews-badge', tr('sandbox', { k: data.rules.timeScale })));
    const mb = typeof DigModeBadge !== 'undefined' ? DigModeBadge.node(data.badge, _lang()) : null; if (mb) box.appendChild(mb);   // #139
    if (flash && flash.ok && /🎉/.test(flash.text)) box.appendChild(el('p', 'mon-msg', flash.text));
    const b = data.bestiary;
    // Sans créature, le bestiaire s'ouvre d'abord (silhouettes et sources) ; sinon la collection personnelle
    const view = b ? (bView || (data.creatures.length ? 'mine' : 'bestiary')) : 'mine';
    if (b) box.appendChild(_viewNav(b, view));
    const go = Cards.shortcuts(_places(true)); if (go) box.appendChild(go);   // #252 : exploration, grottes, survie, sceaux
    if (view === 'bestiary') {
      const sp = bDetail ? b.species.find(x => x.key === bDetail) : null;
      box.appendChild(sp ? _bestiaryDetail(sp) : _bestiaryGrid(b));
      return box;
    }
    if (!data.creatures.length) box.appendChild(el('p', 'mon-note muted', tr('no_creatures')));
    if (data.creatures.length) box.append(..._gallery());
    const rh = _resHelp(); if (rh) box.appendChild(rh);
    if (data.creatures.length && !data.creatures.every(c => c.exploration)) box.appendChild(el('p', 'mon-note muted', tr('soon_note')));
    return box;
  }

  // ── #192 : onglet « 🦎 Diglings » de Collection (Mes Diglings + Bestiaire), monté dans `box` ─────────────
  let _solo = null, _soloBest = false;   // fiche affichée seule (uuid), sinon la liste ; `_soloBest` : ouverte depuis le bestiaire
  let _tab = null;    // { box, onShown }
  async function mountTab(box, { uuid = null, apiFn = null, onShown = null } = {}) {
    _stopMine(); flash = null; bDetail = null; _solo = uuid; _soloBest = false; _tabSel = 'act';
    const me = _tab = { box, onShown };
    redraw = _drawTab;
    _drawTab();
    await load(apiFn);
    if (_tab === me) _drawTab(true);
  }
  function _drawTab(loaded = false) {
    if (!_tab || !_tab.box.isConnected) return;
    const { box, onShown } = _tab;
    _keep(box, () => { box.replaceChildren(!data && loaded ? el('p', 'mon-note is-error', tr('e_net')) : paneCreatures()); });
    if (!data) return;
    _comeBack(box);
    if (data && !data.sandbox && typeof onShown === 'function') onShown();
  }
  /** Onglet quitté : rien de caché ne reste dans le DOM. */
  function unmountTab() {
    if (_tab) _tab.box.textContent = '';
    if (redraw === _drawTab) redraw = null;
    _tab = null; _solo = null;
  }
  try { I18n.onLangChange(() => _drawTab()); } catch (_) {}

  // ── Écran dédié de l'incubateur (#157) : ouvert depuis le bâtiment du village ─────────────
  // Illustration (chambre ambrée + œuf), état clair, progression, jauges chaleur / soin, actions, éclosion animée.
  // Le serveur calcule tout (hors ligne compris) ; entre deux lectures, l'affichage extrapole à la seconde.
  let _inc = null;   // { box, buildingId, at, timer, hatch }
  function _stopIncubator() { if (_inc && _inc.timer) clearInterval(_inc.timer); _inc = null; }
  async function mountIncubator(box, { buildingId = null, apiFn = null } = {}) {
    _stopIncubator();
    _cat = null; flash = null;   // #168 : jamais de message hérité d'un autre incubateur, d'un onglet ou d'une ouverture précédente
    _inc = { box, buildingId, at: Date.now(), timer: 0, hatch: null, err: false };
    box.classList.add('cri');
    box.appendChild(el('p', 'cri-muted', tr('loading')));
    const d = await load(apiFn);
    if (!_inc || _inc.box !== box) return;
    _inc.at = Date.now(); _inc.err = d === null && !!api;
    redraw = () => { if (_inc && _inc.box === box && box.isConnected) { _inc.at = Date.now(); _drawIncubator(); } };
    _drawIncubator();
    _inc.timer = setInterval(() => {
      if (!_inc || !box.isConnected) { _stopIncubator(); return; }
      _tickIncubator();
    }, 1000);
  }
  /** Œufs de CET incubateur, dans l'ordre des emplacements (#216). */
  function _incEggs() {
    if (!data) return [];
    return data.eggs.filter(e => e.incubation && (_inc.buildingId == null || e.incubation.buildingId === _inc.buildingId)).sort((a, b) => a.incubation.slot - b.incubation.slot);
  }
  const _incBld = () => (data && _inc.buildingId != null ? (data.incubators || []).find(i => i.id === _inc.buildingId) : null) || null;
  /** Œuf affiché : celui que le joueur a touché, sinon un œuf prêt, puis un œuf qui attend un geste. null = ajout ou incubateur vide. */
  function _incEgg() {
    const eggs = _incEggs(), b = _incBld();
    if (_inc.sel === 'add' && b && !b.busy) return null;
    const e = eggs.find(x => x.uuid === _inc.sel) || eggs.find(x => x.incubation.ready) || eggs.find(x => !x.incubation.heating) || eggs[0] || null;
    _inc.sel = e ? e.uuid : null;
    return e;
  }
  /** Projection locale de l'incubation `sec` secondes après la lecture du serveur (pleine vitesse tant que chaleur et soin). */
  function _project(inc, ms) {
    if (inc.ready) return { ...inc };
    const careLeft = Date.parse(inc.careDueAt) - ((data.nowMs || 0) + ms);
    const heatLeft = inc.fuelRealMsLeft == null ? Infinity : inc.fuelRealMsLeft;
    const run = inc.speed > 0 ? Math.max(0, Math.min(ms, heatLeft, Math.max(0, Date.parse(inc.careDueAt) - (data.nowMs || 0)))) : 0;
    const progressMs = Math.min(inc.durationMs, inc.progressMs + run * inc.speed * (inc.timeScale || 1));
    const fuelLeftMs = inc.fuelRealMsLeft == null ? null : Math.max(0, inc.fuelRealMsLeft - run);
    const careExpired = careLeft <= 0;
    const cold = fuelLeftMs != null && fuelLeftMs <= 0;
    const ready = progressMs >= inc.durationMs;
    return { ...inc, progressMs, progress: progressMs / inc.durationMs, fuelRealMsLeft: fuelLeftMs, careLeft, careExpired, cold, ready,
      paused: !ready && (cold || (careExpired && inc.careMode === 'pause')), etaMs: Math.max(0, (inc.durationMs - progressMs) / (inc.timeScale || 1)) };
  }
  function _tickIncubator() {
    const e = _incEgg();
    if (!_incEggs().length) return;
    const ms = Date.now() - _inc.at;
    const p = e && _project(e.incubation, ms);
    // Seuil franchi par un des œufs (froid, soin dû, prêt) : relecture serveur ; sinon simple mise à jour de l'affichage
    const was = _inc.last;
    _inc.last = _incEggs().map(x => _project(x.incubation, ms)).map(x => `${x.cold}|${x.careExpired}|${x.ready}`).join();
    if (was && was !== _inc.last) { load().then(() => { if (_inc) { _inc.at = Date.now(); _drawIncubator(); } }); return; }
    if (ms > 60_000) { load().then(() => { if (_inc) { _inc.at = Date.now(); _drawIncubator(); } }); _inc.at = Date.now(); return; }
    _fillSlots(ms);
    if (e) _fillIncubator(e, p);
  }
  function _gauge(cls, icon, label) {
    const g = el('div', `cri-gauge ${cls}`);
    const top = el('div', 'cri-g-top');
    top.appendChild(el('span', 'cri-g-ico', icon));
    top.appendChild(el('span', 'cri-g-lbl', label));
    top.appendChild(el('b', 'cri-g-val'));
    g.appendChild(top);
    const bar = el('div', 'cri-g-bar'); bar.appendChild(el('span')); g.appendChild(bar);
    return g;
  }
  /** Emplacements (#216) : une tuile par œuf (état, temps restant), une tuile par place libre. Rien à montrer pour une seule place. */
  function _slotsRow(e) {
    const b = _incBld(), eggs = _incEggs();
    if (!b || Math.max(b.capacity, eggs.length) < 2) return null;
    const row = el('div', 'cri-slots'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', `${tr('i_slots')} : ${eggs.length} / ${b.capacity}`);
    for (const x of eggs) {
      const t = el('button', `cri-slot${e && e.uuid === x.uuid ? ' is-on' : ''}`); t.type = 'button'; t.dataset.egg = x.uuid;
      t.setAttribute('aria-pressed', String(!!e && e.uuid === x.uuid));
      t.append(_eggArt(x), el('b', 'cri-slot-main'), el('span', 'cri-slot-sub'));
      t.addEventListener('click', () => { _inc.sel = x.uuid; _cat = null; flash = null; _drawIncubator(); });
      row.appendChild(t);
    }
    for (let i = eggs.length; i < b.capacity; i++) {
      const t = el('button', `cri-slot is-free${!e && i === eggs.length ? ' is-on' : ''}`); t.type = 'button';
      t.append(el('span', 'cri-slot-plus', '+'), el('span', 'cri-slot-sub', tr('i_add')));
      t.addEventListener('click', () => { _inc.sel = 'add'; _cat = null; flash = null; _drawIncubator(); });
      row.appendChild(t);
    }
    return row;
  }
  function _fillSlots(ms) {
    const eggs = _incEggs();
    _inc.box.querySelectorAll('.cri-slot[data-egg]').forEach(t => {
      const x = eggs.find(y => y.uuid === t.dataset.egg); if (!x) return;
      const p = _project(x.incubation, ms), state = p.ready ? 'ready' : p.cold ? 'cold' : p.careExpired ? 'care' : 'run';
      const main = p.ready ? '🐣' : `${Math.floor(p.progress * 100)} %`, sub = state === 'run' ? dur(p.etaMs) : tr(`i_s_${state}`);
      t.classList.toggle('is-ready', state === 'ready'); t.classList.toggle('is-wait', state === 'cold' || state === 'care');
      t.querySelector('.cri-slot-main').textContent = main; t.querySelector('.cri-slot-sub').textContent = sub;
      t.setAttribute('aria-label', `${_eggName(x)} : ${p.ready ? '' : `${main}, `}${sub}`);
    });
  }
  /** Chaleur commune de l'incubateur (#216) ; sans bâtiment connu, celle lue avec l'œuf. */
  function _heatOf(inc) {
    const b = _incBld();
    return (b && b.heat) || { fuel: inc.fuel, max: inc.fuelMax, perHour: inc.fuelPerHour * (inc.timeScale || 1), need: Infinity, active: inc.ready ? 0 : 1, msLeft: inc.fuelRealMsLeft };
  }
  function _drawIncubator() {
    const box = _inc.box;
    box.textContent = '';
    // #168 : incubateur événementiel → décor givré (dôme glacé, flocons) ; même mécanique que l'incubateur ordinaire
    const bld = _incBld();
    box.classList.toggle('is-event', !!bld && bld.eggClass === 'event');
    const e = _incEgg();
    // #168 : message affiché seulement s'il vient d'une action faite dans CET incubateur ; une caresse (ou le
    // charbon) ne s'affiche qu'avec l'œuf concerné encore présent — incubateur vide = jamais « Tu caresses l'œuf ».
    const own = !!flash && flash.inc === _inc && (!flash.pet || flash.all || (!!e && e.uuid === flash.pet)) && (!!e || !flash.egg || !!_inc.hatch);
    if (own) box.appendChild(el('p', `cri-msg${flash.ok ? '' : ' is-error'}${flash.gainMs ? ' is-cat' : ''}`, flash.text));
    if (_inc.hatch) { box.appendChild(_hatchScene(_inc.hatch)); return; }
    const slots = _slotsRow(e);
    if (slots) { box.appendChild(slots); _fillSlots(Date.now() - _inc.at); }
    if (!e) { _drawPlacement(box); return; }
    const inc = e.incubation;
    const scene = el('div', 'cri-scene');
    const dome = el('div', 'cri-dome');
    dome.appendChild(el('div', 'cri-straw'));
    const art = _eggArt(e); art.classList.add('cri-egg');
    dome.appendChild(art);
    dome.appendChild(el('div', 'cri-hearts'));
    scene.appendChild(dome);
    scene.appendChild(el('div', 'cri-embers'));
    box.appendChild(scene);
    const head = el('div', 'cri-head');
    head.appendChild(el('p', 'cri-state'));
    if (e.test) head.appendChild(el('span', 'cri-tag', tr('i_test')));
    box.appendChild(head);
    const pr = el('div', 'cri-progress');
    const bar = el('div', 'cri-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
    bar.appendChild(el('span')); pr.appendChild(bar);
    pr.appendChild(el('p', 'cri-pct'));
    box.appendChild(pr);
    if (inc.ready) {
      const hb = el('button', 'btn btn-primary cri-hatch', tr('hatch')); hb.type = 'button'; hb.disabled = busy;
      hb.addEventListener('click', () => _hatchFlow(e));
      box.appendChild(hb);
    }
    const heat = _heatOf(inc), open = _incEggs().filter(x => !x.incubation.ready);
    if (open.length) {
      const gs = el('div', `cri-gauges${inc.ready ? ' is-single' : ''}`), warm = inc.ready ? open[0] : e;   // le charbon va au bâtiment, par un œuf qui couve
      const gh = _gauge('is-heat', '🔥', tr('i_heat'));
      const stock = data.fuelStock || 0, room = Math.min(Math.max(0, Math.floor(heat.max - heat.fuel)), stock);
      const row = el('div', 'cri-g-acts');
      const b1 = el('button', 'btn cri-btn', tr('i_fuel1')); b1.type = 'button'; b1.disabled = busy || room < 1;
      b1.addEventListener('click', () => _act('fuel', warm, { qty: 1 }));
      const fill = Math.min(room, heat.need);   // jamais plus que ce qu'il reste à couver
      const b2 = el('button', 'btn cri-btn', heat.need < 1 ? tr('i_heat_enough') : tr('i_fuel_fill', { n: fill })); b2.type = 'button'; b2.disabled = busy || fill < 1;
      b2.addEventListener('click', () => _act('fuel', warm, { qty: fill }));
      row.append(b1, b2);
      gh.appendChild(row);
      gh.appendChild(el('p', 'cri-muted', `${tr('i_heat_rate', { f: num(heat.perHour, 2), a: heat.active })} · ${tr('i_stock', { n: num(stock) })}`));
      gs.appendChild(gh);
      if (!inc.ready) {
        const gc = _gauge('is-care', '🤲', tr('i_care'));
        const pb = el('button', 'btn cri-btn cri-pet', tr('pet')); pb.type = 'button'; pb.disabled = busy;
        pb.addEventListener('click', () => _act('care', e));
        const row2 = el('div', 'cri-g-acts'); row2.appendChild(pb); gc.appendChild(row2);
        gs.appendChild(gc);
      }
      box.appendChild(gs);
      if (open.length > 1) {
        const all = el('button', 'btn cri-btn cri-pet-all', tr('i_pet_all')); all.type = 'button'; all.disabled = busy;
        all.addEventListener('click', () => _act('care', warm, { all: true }));
        box.appendChild(all);
      }
      const cs = inc.ready ? null : _catalystSection(e); if (cs) box.appendChild(cs);
    }
    if (e.test) box.appendChild(el('p', 'cri-muted', tr('i_test_note')));
    box.appendChild(_rulesBox(_eggRules(e)));
    _fillIncubator(e, _project(inc, Date.now() - _inc.at));
    if (own && flash.boost === e.uuid) { scene.appendChild(el('div', 'cri-boost')); flash.boost = null; }
    if (own && flash.pet && (flash.all ? !inc.ready : flash.pet === e.uuid)) { const h = box.querySelector('.cri-hearts'); if (h) h.classList.add('is-on'); }
  }
  // ── Catalyseurs d'éclosion (#169) ───────────────────────────────────────────────
  let _cat = null;   // { egg, item } : catalyseur choisi, en attente de confirmation
  /** Tuiles des catalyseurs (effet, stock) + confirmation avec le temps restant avant → après. null = fermé ou œuf de test. */
  function _catalystSection(e) {
    const cs = data && data.catalysts;
    if (!cs || e.test) return null;
    const sec = el('section', 'cri-cats');
    sec.appendChild(el('strong', 'cri-cats-h', tr('cat_title')));
    if (_cat && (_cat.egg !== e.uuid || !cs.items.some(i => i.id === _cat.item && i.owned > 0))) _cat = null;
    if (cs.items.some(i => i.owned > 0)) {
      const row = el('div', 'cri-cats-row');
      for (const it of cs.items) {
        const on = !!_cat && _cat.item === it.id;
        const b = el('button', `cri-cat${on ? ' is-on' : ''}`); b.type = 'button'; b.dataset.cat = it.id; b.dataset.owned = String(it.owned);
        const im = document.createElement('img'); im.src = it.image; im.alt = ''; im.onerror = () => im.replaceWith(el('span', null, it.icon)); b.appendChild(im);
        b.appendChild(el('b', null, `−${num(it.minutes)} min`));
        b.appendChild(el('span', 'cri-cat-n', `×${num(it.owned)}`));
        b.setAttribute('aria-label', `${loc(it.names)} : −${num(it.minutes)} min, ${tr('cat_stock', { n: num(it.owned) })}`);
        b.setAttribute('aria-pressed', String(on));
        b.addEventListener('click', () => { _cat = on ? null : { egg: e.uuid, item: it.id }; flash = null; _redraw(); });
        row.appendChild(b);
      }
      sec.appendChild(row);
      sec.appendChild(el('p', 'cri-muted cri-cat-need', tr('cat_need')));
      if (_cat) {
        const it = cs.items.find(i => i.id === _cat.item);
        const c = el('div', 'cri-cat-ask'); c.setAttribute('role', 'group'); c.setAttribute('aria-label', loc(it.names));
        c.appendChild(el('strong', null, loc(it.names)));
        c.appendChild(el('p', 'cri-cat-eta'));
        c.appendChild(el('p', 'cri-cat-loss'));
        const acts = el('div', 'cri-g-acts');
        const go = el('button', 'btn btn-primary cri-btn cri-cat-go'); go.type = 'button';
        go.addEventListener('click', () => _act('catalyst', e, { item: it.id, minutes: it.minutes, ...(go.dataset.loss ? { acceptLoss: true } : {}) }));
        const no = el('button', 'btn cri-btn', tr('cat_cancel')); no.type = 'button'; no.disabled = busy;
        no.addEventListener('click', () => { _cat = null; _redraw(); });
        acts.append(go, no); c.appendChild(acts);
        sec.appendChild(c);
      }
    } else if (typeof DigVillage !== 'undefined' && DigVillage.goTo) {
      const b = el('button', 'btn cri-btn', tr(cs.built ? 'cat_get' : 'cat_build')); b.type = 'button';
      b.addEventListener('click', () => DigVillage.goTo(cs.buildType));
      sec.appendChild(b);
    } else return null;
    return sec;
  }
  /** Valeurs vivantes des catalyseurs : actifs seulement au chaud et caressé ; avant → après et perte recalculés chaque seconde. */
  function _fillCatalysts(p) {
    const sec = _inc.box.querySelector('.cri-cats');
    if (!sec) return;
    const usable = !p.ready && !p.cold && !p.careExpired;
    sec.querySelectorAll('.cri-cat').forEach(b => { b.disabled = busy || !usable || !(Number(b.dataset.owned) > 0); });
    const need = sec.querySelector('.cri-cat-need'); if (need) need.hidden = usable;
    const ask = sec.querySelector('.cri-cat-ask');
    if (!ask) return;
    const items = data.catalysts.items, it = items.find(i => i.id === _cat.item);
    const full = it.minutes * 60_000, after = Math.max(0, p.etaMs - full), lost = Math.max(0, full - p.etaMs);
    const eta = ask.querySelector('.cri-cat-eta');
    eta.hidden = !usable;   // froid ou sans soin : le temps est arrêté, aucun « avant → après » à promettre
    eta.textContent = tr(after > 0 ? 'cat_eta' : 'cat_eta_ready', { a: dur(p.etaMs, true), b: dur(after, true) });
    const small = lost > 0 ? items.filter(i => i.owned > 0 && i.minutes < it.minutes && i.minutes * 60_000 >= p.etaMs).sort((a, b) => a.minutes - b.minutes)[0] : null;
    const l = ask.querySelector('.cri-cat-loss');
    l.hidden = !usable || !(lost > 0);
    l.textContent = lost > 0 ? `${tr('cat_loss', { l: dur(lost) })}${small ? ` ${tr('cat_smaller', { n: loc(small.names) })}` : ''}` : '';
    const go = ask.querySelector('.cri-cat-go');
    if (lost > 0) go.dataset.loss = '1'; else delete go.dataset.loss;
    go.textContent = tr(lost > 0 ? 'cat_use_loss' : 'cat_use');
    go.disabled = busy || !usable;
  }
  /** Met à jour les valeurs vivantes (chaque seconde) sans reconstruire les boutons. */
  function _fillIncubator(e, p) {
    const box = _inc.box;
    const q = sel => box.querySelector(sel);
    const st = q('.cri-state');
    if (!st) return;
    const stateKey = p.ready ? 'ready' : p.cold ? 'cold' : p.careExpired ? (p.speed > 0 && p.careMode !== 'pause' ? 'slowed' : 'paused') : 'warm';
    st.textContent = tr(stateKey, { p: p.slowPct });
    st.className = `cri-state is-${stateKey}`;
    const sc = q('.cri-scene'); if (sc) sc.className = `cri-scene is-${stateKey}`;
    const pct = Math.min(100, Math.floor(p.progress * 1000) / 10);
    const fill = q('.cri-bar > span'); if (fill) fill.style.width = `${pct}%`;
    const bar = q('.cri-bar'); if (bar) bar.setAttribute('aria-valuenow', String(Math.floor(pct)));
    const pt = q('.cri-pct');
    if (pt) pt.textContent = p.ready ? tr('progress', { p: num(100) }) : `${tr('progress', { p: num(pct, 1) })} · ${p.paused ? tr('i_paused') : tr('i_left', { t: dur(p.etaMs, true) })}`;
    // #169 : message du catalyseur — jamais un « reste » périmé, ni affiché en pause ou une fois l'œuf prêt
    const cm = q('.cri-msg.is-cat');
    if (cm) { if (stateKey === 'warm' && flash && flash.gainMs) cm.textContent = _catMsg(flash.gainMs, p.etaMs); else cm.remove(); }
    const heat = q('.is-heat');
    if (heat) {
      const h = _heatOf(e.incubation), left = h.msLeft ? Math.max(0, h.msLeft - (Date.now() - _inc.at)) : 0;   // commune : vaut aussi quand l'œuf affiché est prêt
      const ratio = h.max && h.msLeft ? Math.max(0, Math.min(1, (h.fuel / h.max) * (left / h.msLeft))) : 0;
      const none = h.perHour > 0 && left <= 0;
      heat.querySelector('.cri-g-val').textContent = none ? tr('i_heat_none') : tr('i_heat_ok', { t: dur(left) });
      heat.querySelector('.cri-g-bar > span').style.width = `${Math.round(ratio * 100)}%`;
      heat.classList.toggle('is-low', none || ratio < 0.25);
    }
    const care = q('.is-care');
    if (care) {
      const total = (e.incubation && e.incubation.careMs ? e.incubation.careMs : _eggRules(e).careIntervalHours * 3_600_000) / (p.timeScale || 1);
      const ratio = Math.max(0, Math.min(1, p.careLeft / Math.max(1, total)));
      care.querySelector('.cri-g-val').textContent = p.careLeft > 0 ? tr('i_care_ok', { t: dur(p.careLeft) }) : tr('i_care_late');
      care.querySelector('.cri-g-bar > span').style.width = `${Math.round(ratio * 100)}%`;
      care.classList.toggle('is-low', p.careLeft <= 0 || ratio < 0.25);
    }
    _fillCatalysts(p);
  }
  /** Règles de CET œuf (#157 : paramètres normaux de l'espèce, recette = réglages de test), sinon règles communes. */
  function _eggRules(e) { return (e && e.rules) || (e && e.test && data.testRules ? data.testRules : data.rules); }
  function _rulesBox(r) {
    const k = r.timeScale || 1;
    const det = el('details', 'cri-rules');
    det.appendChild(el('summary', null, `ⓘ ${tr('i_rules')}`));
    det.appendChild(el('p', 'cri-muted', tr('i_rules_txt', { f: num(r.fuelPerHour * k, 2), m: num(r.reserveMax), h: dur((r.reserveMax / Math.max(0.0001, r.fuelPerHour)) * 3_600_000 / k),
      c: dur(r.careIntervalHours * 3_600_000 / k), d: dur((r.durationHours * 3_600_000) / k) })));
    return det;
  }
  /** Aucun œuf dans CET incubateur : œufs qu'on peut y placer, sinon état expliqué. */
  function _drawPlacement(box) {
    if (!_incEggs().length) {   // #216 : ajout à côté d'autres œufs → la liste d'abord, pas de grand dôme vide
      const scene = el('div', 'cri-scene is-empty');
      const dome = el('div', 'cri-dome'); dome.appendChild(el('div', 'cri-straw')); scene.appendChild(dome);
      box.appendChild(scene);
    }
    if (_inc.err) {
      box.appendChild(el('p', 'cri-muted', tr('e_net')));
      const b = el('button', 'btn cri-btn', tr('i_retry')); b.type = 'button';
      b.addEventListener('click', () => mountIncubator(box, { buildingId: _inc.buildingId }));
      box.appendChild(b);
      return;
    }
    const eggs = data ? data.eggs.filter(e => !e.incubation) : [];
    // #168 : dans CET incubateur, seulement les œufs de sa classe (événement / ordinaire) ; les autres sont expliqués
    const here = _inc.buildingId != null ? (data.incubators || []).find(i => i.id === _inc.buildingId) : null;
    const fitsHere = e => !here || !Array.isArray(e.fits) || e.fits.includes(here.id);
    const ok = eggs.filter(e => e.canIncubate && fitsHere(e));
    const wrong = eggs.filter(e => e.canIncubate && !fitsHere(e));
    if (!eggs.length) box.appendChild(el('p', 'cri-note', tr('i_empty')));
    for (const e of ok) {
      const row = el('div', 'cri-pick');
      row.appendChild(_eggArt(e));
      const t = el('div', 'cr-title');
      t.appendChild(el('strong', null, _eggName(e)));
      t.appendChild(el('span', 'cr-serial', e.test ? tr('i_test') : _serial(e.serial, e.edition)));
      t.appendChild(el('span', 'cr-sub muted', tr('i_dur', { t: dur(_eggRules(e).durationHours * 3_600_000 / (_eggRules(e).timeScale || 1)) })));
      row.appendChild(t);
      const b = el('button', 'btn btn-primary cri-btn', tr('i_place')); b.type = 'button'; b.disabled = busy;
      b.addEventListener('click', () => _act('incubate', e, _inc.buildingId != null ? { incubatorId: _inc.buildingId } : {}));
      row.appendChild(b);
      box.appendChild(row);
    }
    for (const e of wrong) {
      const row = el('div', 'cri-pick is-wrong');
      row.appendChild(_eggArt(e));
      const t = el('div', 'cr-title');
      t.appendChild(el('strong', null, _eggName(e)));
      t.appendChild(el('span', 'cr-sub muted', tr(e.eggClass === 'event' ? 'i_wrong_event' : 'i_wrong_ordinary')));
      row.appendChild(t);
      const go = _buildLink(e.eggClass, true);
      if (go) row.appendChild(go);
      box.appendChild(row);
    }
    if (!data || !data.publicIncubation) box.appendChild(el('p', 'cri-note', tr('i_public_soon')));
    if (data) box.appendChild(_rulesBox(ok.length ? _eggRules(ok[0]) : data.rules));
  }
  /** Éclosion : l'œuf tremble, se fissure, éclat de lumière, la créature apparaît avec sa fiche. */
  async function _hatchFlow(e) {
    if (busy) return;
    _inc.hatch = { egg: e, phase: 'shake', creature: null };
    _drawIncubator();
    const reduce = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } })();
    const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));
    const before = new Set((data.creatures || []).map(c => c.uuid));
    await Promise.all([_act('hatch', e), wait(1600)]);
    if (!_inc) return;
    const cr = (data && data.creatures || []).find(c => !before.has(c.uuid)) || null;
    if (!cr) { _inc.hatch = null; _drawIncubator(); return; }
    _inc.hatch = { egg: e, phase: 'burst', creature: cr };
    _drawIncubator();
    await wait(700);
    if (!_inc) return;
    _inc.hatch = { egg: e, phase: 'reveal', creature: cr };
    flash = null;
    _drawIncubator();
  }
  function _hatchScene(h) {
    const rz = h.creature && RES.includes(h.creature.resonance) ? h.creature.resonance : null;   // #215 : connue seulement une fois l'œuf éclos
    const wrap = el('div', `cri-hatch-scene is-${h.phase}${rz ? ` res-${rz}` : ''}`);
    const stage = el('div', 'cri-hatch-stage');
    if (h.phase !== 'reveal') { const a = _eggArt(h.egg); a.classList.add('cri-egg', 'is-hatching'); stage.appendChild(a); }
    stage.appendChild(el('div', 'cri-burst'));
    wrap.appendChild(stage);
    if (h.phase === 'reveal' && h.creature) {
      const c = h.creature;
      if (c.species && c.species.image) { const big = document.createElement('img'); big.className = `cri-reveal-img variant-${c.variant}`; big.src = c.species.image; big.alt = loc(c.species.names) || '';
        const pic = el('span', 'cri-reveal'); pic.appendChild(big); stage.appendChild(resonate(pic, rz)); }
      wrap.appendChild(el('p', 'cri-meet', tr('i_meet', { n: c.nickname || loc(c.species.names) })));
      wrap.appendChild(_creatureCard(c));
      wrap.appendChild(el('p', 'cri-muted', tr('i_sheet')));
      // #192 : fiche existante, sans chercher dans les menus ; l'éclosion est déjà faite, rien d'autre n'est envoyé
      const see = el('button', 'btn btn-primary cri-btn cri-see', tr('i_see', { n: c.nickname || loc(c.species.names) })); see.type = 'button';
      see.addEventListener('click', () => _openCreature(c.uuid));
      wrap.appendChild(see);
      const b = el('button', 'btn cri-btn cri-close', tr('i_close')); b.type = 'button';
      b.addEventListener('click', () => { if (_inc) { _inc.hatch = null; _drawIncubator(); } });
      wrap.appendChild(b);
    } else wrap.appendChild(el('p', 'cri-meet', tr('i_hatching')));
    return wrap;
  }

  /** Fiche d'un Digling : dans la Maison si le joueur est au village et l'a construite, sinon Collection → Diglings. */
  function _openCreature(uuid) {
    if (typeof DigVillage !== 'undefined' && DigVillage.openDigling && DigVillage.openDigling(uuid)) return;
    if (typeof _openCreatureSheet === 'function') _openCreatureSheet(uuid);
  }

  /**
   * #206 — fenêtre d'un œuf de progression, ou UNE fenêtre pour plusieurs (rattrapage d'un joueur déjà profond). Famille, type et
   * rareté sont dits ; le Digling reste secret jusqu'à l'éclosion.
   */
  function _progressSheet(eggs) {
    const list = [...eggs].sort((a, b) => (a.edition.depth || 0) - (b.edition.depth || 0)), one = list.length === 1 ? list[0] : null;
    const first = !(data && ((data.creatures || []).length || (data.eggs || []).some(x => x.seen && x.real)));
    const kind = e => (e.edition.type ? `${e.edition.type.icon || ''} ${loc(e.edition.type.names)}` : '');
    return { found: true, icon: '🥚', rarity: null, image: one ? one.eggImage || null : null,
      title: one ? tr('disc_title_progress') : tr('disc_title_group', { n: num(list.length) }),
      context: one ? `${loc(one.edition.names)} · ${kind(one)} · ${_rar(one.edition.rarity)}` : `${tr('o_progress')} · ${_rar(list[0].edition.rarity)}`,
      story: one ? tr(first ? 'disc_story_progress_first' : 'disc_story_progress', { d: num(one.edition.depth) }) : tr('disc_story_group'),
      ...(one ? {} : { group: list.map(e => ({ image: e.eggImage || null, label: `${num(e.edition.depth)} m`, type: kind(e) })) }) };
  }
  /** Œufs réels pas encore vus → fenêtres : une par œuf, sauf les œufs de progression, regroupés en une seule. */
  function discoveries(eggs) {
    const pg = eggs.filter(e => e.channel === 'progress' && !e.test), rest = eggs.filter(e => !pg.includes(e));
    return [...rest.map(e => ({ kind: 'egg', uuid: e.uuid, uuids: [e.uuid], ...discoverySheet(e) })),
      ...(pg.length ? [{ kind: 'egg', uuid: pg.map(e => e.uuid).sort().join('+'), uuids: pg.map(e => e.uuid), ..._progressSheet(pg) }] : [])];
  }

  /** Fiche de la fenêtre de découverte (main.js → _openItemSheet) : l'espèce reste secrète jusqu'à l'éclosion. */
  function discoverySheet(e) {
    // #157 : cadeau de parrainage et œuf expérimental ont leur propre texte (pas « détaché de la roche »)
    const ch = e.channel === 'cave' ? 'cave' : e.test ? 'test' : e.ritual ? 'rite' : e.firstDay ? 'first' : e.holiday ? 'xmas' : e.channel === 'referral' ? 'ref' : e.channel === 'starter' ? 'starter' : e.channel === 'progress' ? 'progress' : e.channel === 'hidden' ? 'hidden' : null;
    if (ch === 'progress') return _progressSheet([e]);
    return { card: ch === 'first' ? '.cr-egg-card.is-first-day' : null, festive: !!e.holiday, kicker: e.holiday ? tr('disc_kicker_xmas') : null, found: true, image: e.eggImage || null, icon: '🥚', title: tr(ch ? `disc_title_${ch}` : 'disc_title'), rarity: null,
      context: [e.test ? tr('i_test') : ch === 'hidden' && e.edition.type ? `${e.edition.type.icon || ''} ${loc(e.edition.type.names)} · ${_rar(e.edition.rarity)}` : `${loc(e.edition && e.edition.names)} · ${_serial(e.serial, e.edition)}`, ...(_isMined(e.from) ? _fromMined(e.from) : [])].join(' · '),   // #244 : bloc et profondeur
      foundText: tr('found', { d: day(e.foundAt) }),
      // #177 : œuf d'une édition fossile d'un autre type que l'ambre de Lithor → récit générique avec le TYPE (jamais l'espèce)
      story: !ch && e.edition && e.edition.type && e.edition.id !== 'fondatrice' ? tr('disc_story_fossil', { t: loc(e.edition.type.names) }) : tr(ch ? `disc_story_${ch}` : 'disc_story'), extra: [{ note: true, text: tr('disc_note') }] };
  }


  // ── #136 (GO du propriétaire du 25/12) : « Mes Diglings » depuis la maison du village ─────────────
  // Même données (/api/creatures), mêmes cartes et même bloc d'expédition que l'inventaire (#163/#158/#168) :
  // aucune logique ni aucun droit dupliqué — le serveur décide de tout (zones ouvertes, stamina, limites, butin).
  /** État affiché d'un Digling. Expédition ou aventure : le type vient du serveur (`current.kind`), jamais de la durée. */
  function mineState(c, nowMs = Date.now() + _skew) {
    const x = c && c.exploration, st = (k, icon, label, detail = '', more = {}) => ({ k, icon, label, detail, text: `${icon ? `${icon} ` : ''}${label}${detail ? ` · ${detail}` : ''}`, ...more }), own = key => tr(key).replace(/^[^\p{L}]+/u, '');
    if (!x) return st('idle', '', own('s_idle'));
    if (x.current) {
      const p = _xPhase(x.current, nowMs), end = { end: x.current.endsAt };
      if (x.current.kind === 'adventure') return p.phase === 'back' ? st('found', '🗺️', Cards.tr('found')) : st('adv', '🧭', Cards.tr('adv'), `${dur(p.leftMs)} · ${Cards.tr('place_new')}`, end);
      const z = [...(x.zones || []), ...(x.world && x.world.zones ? x.world.zones : [])].find(q => q.id === x.current.zoneId), at = z ? loc(z.names) : '';
      return p.phase === 'back' ? st('back', '🎒', Cards.tr('loot'), at) : st('away', x.current.cart ? '🛒' : '🧺', x.current.cart && typeof DigCart !== 'undefined' ? DigCart.tr('long') : Cards.tr('exp'), [dur(p.leftMs), at].filter(Boolean).join(' · '), end);
    }
    const camp = c.training && c.training.session;   // #214
    if (camp) return camp.endsAt > nowMs ? st('train', '🎯', Cards.tr('camp'), dur(camp.endsAt - nowMs)) : st('trained', '🎯', own('s_trained'));
    const pet = data && data.seals && data.seals.creatures && data.seals.creatures[c.uuid];
    if (pet && pet.busy === 'fight') return st('fight', '⚔️', Cards.tr('fight'));
    const ill = c.health && c.health.sick;   // #279
    if (ill && ill.endsAt > nowMs) return st('sick', '🤒', Cards.tr('sick'), dur(ill.endsAt - nowMs), { due: ill.endsAt - nowMs < 1000 });
    if (x.mode === 'world' && x.world.daily.used >= x.world.daily.max) return st('done', '🌙', own('s_done'));
    if (x.stamina < x.rules.staminaCost) {
      const left = Math.max(0, (x.staminaReadyInMs || 0) - (Date.now() - _loadedAt));
      return st('rest', '💤', Cards.tr('rest'), dur(left), { due: left <= 0 });
    }
    return st('ready', '✅', own('s_ready'));
  }
  /** Résumé compact pour la fiche de la maison : nombre, portraits, compteurs d'état, texte « premier œuf » si aucun. */
  function mineSummary() {
    if (!data) return null;
    const list = _real();
    const by = { away: 0, adv: 0, back: 0, found: 0, ready: 0, train: 0 };
    for (const c of list) { const k = mineState(c).k; if (k in by) by[k]++; }
    let empty = null;
    if (!list.length) {
      const st = data.starter;
      empty = (data.eggs || []).length ? tr('vm_none_egg')
        : st && st.live && !st.found ? tr('vm_none', { g: num(Math.max(1, st.guarantee || 1)) }) : tr('vm_none_short');
    }
    const parts = [];
    if (by.back) parts.push(tr('vm_back', { n: num(by.back) }));
    if (by.found) parts.push(tr('vm_found', { n: num(by.found) }));   // #252
    if (by.away) parts.push(tr('vm_away', { n: num(by.away) }));
    if (by.adv) parts.push(tr('vm_adv', { n: num(by.adv) }));
    if (by.train) parts.push(tr('vm_train', { n: num(by.train) }));   // #214
    if (by.ready) parts.push(tr('vm_ready', { n: num(by.ready) }));
    return { count: list.length, label: list.length === 1 ? tr('vm_one') : tr('vm_count', { n: num(list.length) }), states: parts, back: by.back + by.found,
      portraits: list.slice(0, 4).map(c => ({ image: c.species.image || null, icon: c.species.icon || '🦎', color: c.species.color || '#d98a1f', variant: c.variant, resonance: c.resonance })), empty };
  }
  function _mini(c) {
    const ico = el('span', `cr-portrait crm-ava variant-${c.variant}`, c.species.image ? null : (c.species.icon || '🦎'));
    if (c.species.image) { const img = document.createElement('img'); img.src = c.species.image; img.alt = ''; img.loading = 'lazy'; ico.appendChild(_alive(img, c.species.anim)); }
    ico.style.setProperty('--cr-color', c.species.color || '#d98a1f');
    ico.setAttribute('aria-hidden', 'true');
    return resonate(ico, c.resonance);
  }
  let _mine = null;   // { box, uuid, onPick, onNav, best, root, y } — `best` : bestiaire affiché (#220) ; `root` : ouvert sans passer par la liste
  function _stopMine() { if (!_mine) return; if (_mine.best) bDetail = null; _mine = null; }
  // ── #220 : bestiaire de Collection affiché dans « Mes Diglings » (maison, bulle de la carte) : liste → grille → espèce ──
  const _bestSp = () => (bDetail && data && data.bestiary && data.bestiary.species.find(x => x.key === bDetail)) || null;
  /** Niveaux ouverts au-dessus du premier écran monté (bouton Retour du téléphone). */
  function mineDepth() { return _mine && _mine.best ? (_mine.root ? 0 : 1) + (_bestSp() ? 1 : 0) : 0; }
  /** Titre et libellé de retour de l'en-tête du village ; null hors du bestiaire. */
  function mineHead() {
    if (!_mine || !_mine.best) return null;
    const sp = _bestSp(), name = tr('b_back').replace(/^[^\p{L}]+/u, '');
    return sp ? { title: sp.discovered ? loc(sp.names) : tr('b_unknown'), back: tr('b_back') } : { title: name, back: _mine.root ? null : tr('vm_back_list') };
  }
  function _scroller(n) {
    for (let p = n.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    return document.scrollingElement;
  }
  /** Change de niveau : la place dans la liste et dans la grille est gardée ; `up` : retour, le bouton d'origine reprend le focus. */
  function _mineGo(best, key, up = false) {
    const m = _mine, at = () => (!m.best ? 'list' : bDetail ? 'sp' : 'grid'), from = bDetail;
    m.y[at()] = _scroller(m.box).scrollTop;
    m.best = best; bDetail = key; flash = null;
    _drawMine();
    if (m.onNav) m.onNav();
    _scroller(m.box).scrollTop = up ? m.y[at()] || 0 : 0;
    const b = up && (best ? [...m.box.querySelectorAll('.cr-btile')].find(x => x.dataset.sp === from) : m.box.querySelector('.cr-bopen'));
    if (b) b.focus({ preventScroll: true });
  }
  /** Remonte d'un niveau dans le bestiaire ; false s'il n'y a rien à remonter. */
  function mineUp() {
    if (!mineDepth()) return false;
    _mineGo(!!_bestSp(), null, true);
    return true;
  }
  /** Bouton « 📖 Bestiaire n/t › » ; null si le serveur n'envoie pas de bestiaire. */
  function bestiaryButton(onClick) {
    const b = data && data.bestiary;
    if (!b) return null;
    const x = el('button', 'cr-bopen'); x.type = 'button';
    x.append(el('span', null, tr('v_bestiary', { d: num(b.discovered), t: num(b.total) })), el('span', 'crm-chev', '›'));
    x.addEventListener('click', onClick);
    return x;
  }
  /** Liste personnelle (ligne par Digling → fiche) ou fiche d'un Digling (carte + expédition), montée dans `box`. */
  async function mountMine(box, { uuid = null, onPick = null, onNav = null, bestiary = false, apiFn = null, reload = true } = {}) {
    _stopMine(); bDetail = null;
    _mine = { box, uuid, onPick, onNav, best: bestiary, root: bestiary, y: {} };
    box.classList.add('cr-pane', 'crm');
    redraw = () => { if (_mine && _mine.box === box && box.isConnected) _drawMine(); };
    if (data) _drawMine(); else box.appendChild(el('p', 'mon-note', tr('loading')));   // #252 : état connu affiché tout de suite, puis relu
    if (data && !reload) return;
    await load(apiFn);
    if (_mine && _mine.box === box) _drawMine();
  }
  function _drawMine() { const { box } = _mine; _keep(box, _fillMine); _comeBack(box); }
  function _fillMine() {
    const { box, uuid } = _mine;
    box.textContent = '';
    if (!data) { box.appendChild(el('p', 'mon-note is-error', tr('e_net'))); return; }
    const list = data.creatures || [];
    const c = uuid ? list.find(x => x.uuid === uuid) : null;
    if (c) { box.appendChild(_sheet(c)); return; }
    if (_mine.best && data.bestiary) { const sp = _bestSp(); box.appendChild(sp ? _bestiaryDetail(sp) : _bestiaryGrid(data.bestiary)); return; }   // #220
    const open = bestiaryButton(() => _mineGo(true, null)); if (open) box.appendChild(open);
    if (flash && flash.ok && /🎉/.test(flash.text)) box.appendChild(el('p', 'mon-msg', flash.text));
    const go = Cards.shortcuts(_places(false)); if (go) box.appendChild(go);
    if (!list.length) box.appendChild(el('p', 'mon-note crm-empty', mineSummary().empty)); else box.append(..._gallery());
  }
  /** Nom affiché d'un Digling (titre de la fiche dans le village). */
  function creatureName(uuid) { const c = data && (data.creatures || []).find(x => x.uuid === uuid); return c ? (c.nickname || loc(c.species.names)) : ''; }

  /** Le module qui héberge les onglets (inventaire) fournit sa fonction de redessin. */
  function setRedraw(fn) { redraw = typeof fn === 'function' ? fn : null; }
  function clearFlash() { flash = null; }

  return { load, reload: () => load().then(() => { if (_mine && _mine.box.isConnected) _drawMine(); _redraw(); }), mapIncubations, available, sandbox, paneSpecial, paneCreatures, mountTab, unmountTab, discoverySheet, discoveries, foundLog, fromLine, missedLogs, setRedraw, clearFlash, tr, dur, mountIncubator, stopIncubator: _stopIncubator,
    animDemo, resonate, scene: _xScene, sceneAt: _sceneAt, zoneLoot, tripReport, errorText, _xPlace, _xPhase, mineState, mineSummary, mountMine, mineDepth, mineHead, mineUp, bestiaryButton, stopMine: _stopMine, creatureName,
    _txt: TXT, _it: IT, _bMatch, _bDepth, _set: d => { data = _unpack(d); }, _project, _catMsg };
})();
if (typeof module !== 'undefined') module.exports = DigCreatures;
