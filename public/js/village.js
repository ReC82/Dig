/**
 * village.js — « Mon village » (#136) : écran d'acquisition, carte plein écran, placement et déplacement.
 *
 * Invisible tant que le serveur ne l'ouvre pas à ce compte (GET /api/village → 404) : ni onglet, ni requête répétée.
 * Tout ce qui compte est décidé par le serveur (étapes, coûts, collisions, révision) ; la géométrie partagée
 * (villageGrid.js) ne sert ici qu'à l'aperçu vert/rouge.
 *
 * Mobile d'abord (portrait) : carte sur tout l'espace disponible, caméra indépendante de la grille.
 *   - un doigt : déplacer la carte ; deux doigts : zoom centré sur le geste ; tape : sélection ; appui long (~1 s,
 *     annulé si le doigt bouge ou si un second doigt arrive) sur un bâtiment : mode déplacement ;
 *   - en placement : glisser le bâtiment fantôme, taper une case, ou flèches ; Confirmer / Annuler explicites ;
 *     rien ne change sur le serveur avant la confirmation.
 * PC : la vue occupe toute la fenêtre (pas le conteneur portrait du jeu), souris (glisser), molette (zoom au
 * curseur), clic, clavier (flèches, + / −, Entrée, Échap). `touch-action: none` uniquement sur la carte.
 * Rendu à la demande (aucune boucle permanente), seules les parcelles visibles sont dessinées.
 */
const DigVillage = (() => {
  'use strict';

  const TXT = {
    fr: {
      mon_title: 'Monuments', mon_todo: 'Monuments : une action est possible', mon_stow: 'Ranger', mon_stow_ask: 'Ranger {name} ? Il reste à toi, mais son bonus s\'arrête jusqu\'à ce que tu le replaces.', ok_mon: '{name} est posé : bonus actif !', ok_stow: '{name} est rangé.', mon_here: 'Placer ici', mon_free: 'Gratuit', mon_bonus: '{b} {m} par bloc cassé à la main', e_already_placed: 'Ce monument est déjà posé.',
      inc_run: '{n} : incubation {p} %', inc_wait: '{n} : {p} %, ton œuf a besoin de toi', inc_ready: '{n} : œuf prêt à éclore', inc_eggs: '{n} œufs', inc_slots: '{n} œufs en même temps',
      nav: 'Village', title: '🏡 Mon village', back: 'Retour', loading: 'Chargement…', load_err: 'Impossible de charger ton village.', retry: 'Réessayer',
      sandbox: 'Avant-première : village de TEST (stock de test ; aucune pièce, gemme ni fragment n\'est débité).',
      acq_title: 'Ton futur terrain', acq_intro: 'Achète ton premier terrain pour fonder ton village. Il est à toi pour toujours, d\'une saison à l\'autre.',
      acq_steps: '① Acheter le terrain · ② Construire ta maison · ③ Agrandir ton village',
      recipe: 'Il te faut', progress: 'Progression : {p} %', missing: 'manque {n}', buy_land: 'Acheter le terrain',
      missing_hint: 'Il te manque encore des ressources : continue à miner !',
      coins_note: 'Les pièces viennent de la saison en cours, les matériaux de ton inventaire permanent.',
      confirm_land: 'Acheter ton terrain pour {cost} ?', confirm: 'Confirmer', cancel: 'Annuler', sending: 'Envoi…',
      r_coins: 'pièces', r_gems: 'gemmes', r_fragments: 'fragments',
      house_banner: 'Construis ta maison principale sur ton terrain pour débloquer le reste.', build_house: '🏠 Construire la maison',
      build: '🔨 Construire', catalog_title: 'Construire', soon: 'Bientôt', built_n: '{n}/{m} construits', built_u: '{n} construits',
      // #212 — page « Bâtiments » : construire / améliorer
      bp_title: 'Bâtiments', bp_build: 'Construire', bp_up: 'Améliorer', bp_can: 'Prêt à construire', bp_can_up: 'Prêt à améliorer', bp_later: 'Fonction à venir', bp_free: 'Gratuit, rien à payer', bp_none: 'Rien d\'autre à construire ici pour l\'instant.', bp_none_up: 'Aucune amélioration disponible pour l\'instant.', bp_lv: 'Niv. {a} → {b}', bp_busy: 'Un autre chantier est en cours',
      cat_tabs: 'Catégories', cat_village: 'Village', cat_eggs: 'Incubation', cat_craft: 'Artisanat', cat_crops: 'Cultures', cat_deco: 'Décorations', no_room: 'Pas assez de place', no_room_tip: 'Pas assez de place ? Agrandis ton village ou déplace un bâtiment (appui long sur la carte).', no_room_go: 'Agrandir le village', lack_res: 'Ressources manquantes', instant: '⏱ Immédiat', e_unavailable: 'Ce bâtiment n\'est plus disponible : rien n\'a été débité.', e_max_count: 'Tu as déjà atteint le maximum pour ce bâtiment : rien n\'a été débité.',
      close: 'Fermer',
      place_title: 'Placer : {name}', place_hint: 'Glisse le bâtiment, tape une case ou utilise les flèches.',
      move_title: 'Déplacer : {name}', move_hint: 'Choisis le nouvel emplacement puis confirme. Le déplacement est gratuit.',
      spot_ok: '✓ Emplacement libre', spot_collision: '✕ Occupé par un autre bâtiment', spot_not_owned: '✕ Hors de ton terrain',
      spot_house: '✕ La maison reste sur ta première parcelle', spot_out: '✕ Hors de la carte', spot_bad: '✕ Emplacement impossible',
      confirm_build: 'Construire ici', confirm_move: 'Déplacer ici',
      left: 'Gauche', up: 'Haut', down: 'Bas', right: 'Droite',
      zoom_in: 'Zoom avant', zoom_out: 'Zoom arrière', recenter: 'Recentrer sur mon terrain', overview: 'Vue globale',
      parcel_title: 'Parcelle à acheter', parcel_locked: 'Parcelle verrouillée', parcel_far: 'Achète d\'abord une parcelle voisine.',
      parcel_house: 'Construis d\'abord ta maison.', parcel_max: 'Nombre maximum de parcelles atteint.', buy_parcel: 'Acheter cette parcelle',
      confirm_parcel: 'Acheter cette parcelle pour {cost} ?', parcel_owned: 'Ta parcelle n° {i}', parcel_size: '{s}×{s} cases',
      bld_move: '↔️ Déplacer', bld_built: 'Construit le {d}',
      ok_land: 'Terrain acheté ! Construis maintenant ta maison.', ok_house: 'Maison construite ! Ton village peut grandir.', ok_build: '{name} construit !',
      ok_move: 'Bâtiment déplacé.', ok_parcel: 'Nouvelle parcelle achetée !', ok_test: '(TEST : aucune monnaie débitée)',
      old_plot: 'Ancienne parcelle décorative retirée{list}. Pour cultiver, sème sur un terrain libre.', old_plot_back: ' ({l} rendus)',
      e_missing: 'Il te manque des ressources.', e_stale: 'Ton village a changé sur un autre appareil : vue actualisée.',
      e_rate: 'Trop d\'actions d\'affilée : réessaie dans {s} s.', e_net: 'Réseau indisponible : réessaie, rien ne sera débité deux fois.', e_generic: 'Action impossible : {msg}', e_no_save: 'Joue d\'abord quelques blocs pour avoir une sauvegarde.',
      summary: '{p} parcelle(s) · {b} bâtiment(s)', map_aria: 'Carte de ton village. Flèches : se déplacer ; + et − : zoom ; Entrée : choisir.',
      test_cur: 'TEST : {cost} non débités',
      scr_back_house: '← Maison', scr_back: '← Village', scr_level: 'Niveau {n}', scr_level_max: 'Niveau {n} / {m}', scr_move: '↔️ Déplacer sur la carte',
      scr_works: '🚧 Travaux en cours : niveau {n} dans {t}', scr_works_done: '✅ Travaux terminés : mise à jour…',
      scr_next: 'Prochain niveau : {n}', scr_duration: 'Durée des travaux : {t}', scr_instant: 'Immédiat', scr_later: 'Niveaux suivants', scr_later_row: 'Niveau {n} : {c} pièces, {t}',
      scr_upgrade: '⬆️ Améliorer au niveau {n}', confirm_upgrade: 'Lancer les travaux du niveau {n} pour {cost} ?',
      scr_max: 'Niveau maximum atteint.', scr_slots: 'Un autre chantier est en cours : attends qu\'il se termine.',
      scr_offline: 'Les travaux continuent même si tu quittes le jeu.',
      scr_house_ext: 'Extensions : {n} / {m}', scr_house_ext_free: 'Extensions : {n} (pas de limite pour l\'instant)',
      scr_house_soon: 'Évolutions de la maison : bientôt.', scr_eff_ext: 'jusqu\'à {n} extension(s)',
      scr_table: 'Progression', scr_table_row: 'Niv. {l} : {e}', scr_kept: 'Tes parcelles déjà achetées restent à toi.',
      scr_no_effect: 'Ce bâtiment n\'a pas encore d\'effet de jeu.',
      al_kind: 'Recette', al_classic: 'Classique', al_natural: 'Naturelle', al_grown: 'Cultivée',   // #188, #240
      // #241 — verger
      or_title: 'Verger', or_prep: '🌳 Préparer un verger', or_prep_txt: 'Un arbre ou un buisson y restera et redonnera des fruits, encore et encore.', or_prep_go: 'Préparer le terrain', or_prep_ask: 'Préparer ce terrain pour {cost} ? Durée : {t}.', or_preparing: 'Préparation : {t}', or_ready: 'Terrain prêt à planter', or_pick: 'Choisis une graine de verger', or_sown: 'Arrose pour lancer la pousse', or_thirsty: 'Il a soif : arrose', or_growing: 'Pousse : {t}', or_fruiting: 'Fruits en pousse : {t}', or_ripe: 'Fruits mûrs !', or_harvest: '🧺 Récolter les fruits', or_got: '+{n} {item}', or_stay: 'Il reste en place : de nouveaux fruits poussent.', or_remove: 'Retirer le verger', or_remove_ask: 'Retirer « {item} » pour de bon ? La plante et la préparation du terrain sont perdues, la graine n\'est pas rendue. Ton terrain reste à toi.', or_remove_ask0: 'Retirer ce verger ? La préparation est perdue et rien n\'est remboursé. Ton terrain reste à toi.', or_removed: 'Terrain libre.', or_bush: 'Buisson', or_tree: 'Arbre', or_meta: '⏱\u00a0{t} · 💧\u00a0{w} · puis {q} toutes les {f}', or_plant_ask: 'Planter « {item} » ici ? La graine est utilisée. La plante restera sur cette parcelle.', or_planted: '{item} : planté !', or_noseed: 'Pas encore de graine de verger. Tu peux en trouver en minant à la main, à partir de {m} m : {p} % de chance par bloc ordinaire.', or_noseed0: 'Pas encore de graine de verger.', or_have: 'Graines : {l}', or_cycles: 'Récoltes : {n}', or_open: '🌳 Mon verger', or_closed: 'Le verger est fermé pour l\'instant. Rien n\'est perdu.', or_fert: 'Engrais utilisé : −{p} %', or_help: 'Une plante par parcelle, pour toujours. Elle a besoin d\'eau pour grandir, plus jamais ensuite. Un seul lot de fruits à la fois : mûr, il t\'attend sans limite de temps, et le suivant commence à ta récolte. Un engrais au plus, pendant la pousse.', e_orchard_gone: 'Ce verger a changé : vue actualisée.', e_orchard_here: 'Un verger est déjà ici. Rien n\'a été débité.', e_orchard_wait: 'Le terrain n\'est pas encore prêt.', e_orchard_changed: 'Le verger vient d\'être réglé : vérifie avant de confirmer.', e_orchard_fed: 'Il a déjà reçu son engrais.', e_orchard_grown: 'L\'engrais ne sert que pendant la pousse.', od_kicker: '🌱 Découverte !', od_title: 'Tu as découvert une graine {of} !', od_story: 'Plante-la dans un terrain préparé de ton village : elle donnera des fruits régulièrement.', od_from: 'En minant · {b}{d} m', od_from0: 'En minant · {b}vers {d} m', od_note: 'Elle t\'attend dans ton inventaire.', od_note0: 'Elle t\'attend dans ton inventaire. Il te faudra un village avec sa maison et une parcelle libre.', od_ok: 'Continuer', od_go: 'Préparer un verger', od_go0: 'Voir mon village', od_log: 'Trouvé : {item} ({b}{d} m)', od_of_eclatier: 'd\'éclatier', od_of_nebelis: 'de nébélis', al_orchard: 'Du verger', spot_orchard: '✕ Un verger occupe cette parcelle',
      cr_more: 'Autres graines ({n})', cr_use: 'Sert à : {l}', cr_use_compost: 'engrais', cr_use_catalyst: 'catalyseur', cr_use_rage: 'potion de Rage', cr_use_leather: 'sacoches',   // #240
      al_owned: 'En stock : {n}', al_minus: 'Un de moins', al_plus: 'Un de plus', al_go: 'Fabriquer ×{n}', al_off: 'Fabrication en pause. Ton stock est conservé.', al_paused: 'En pause',
      al_confirm: 'Fabriquer {n} × {item} (−{m} min chacun) pour {cost} ?', al_ok: 'C\'est prêt : {n} × {item} !',
      al_use: 'À utiliser dans l\'écran de ton incubateur, sur un œuf au chaud et caressé.', al_help: 'Comment ça marche ?',
      // #228 — potions de Rage
      po_tab_cat: 'Catalyseurs', po_tab: 'Potions', po_tabs: 'Que préparer ?', po_pick: 'Choisis une potion', po_eff: '🔥 Rage de {s} s · en stock : {n}', po_eff_force: '💪 +{x} dégâts par coup, {s} s · en stock : {n}', po_eff_dex: '🪶 {s} s sans user la pioche · en stock : {n}', po_depth: 'À préparer une fois {m} m atteints.', e_potion_depth: 'Descends encore pour préparer cette potion. Rien n\'a été débité.', po_go: 'Préparer ×{n}', po_confirm: 'Préparer {n} × {item} pour {cost} ? Durée : {t}.', po_works: 'En préparation : {t}', po_ready: 'Potion prête !', po_collect: 'Récupérer ×{n}', po_full: 'Tu as déjà {m} potions de cette sorte : bois-en une.', po_today: 'Tu as préparé tes {m} potions du jour. Reviens demain !', po_crops: 'Mes cultures', po_find: '🌲 Envoyer un Digling en chercher', po_grow: '🌱 Ouvrir mes cultures',
      po_help: 'Bois ta potion sur l\'écran Dig. Force : chaque coup de pioche fait plus de dégâts, sauf si ta pioche est émoussée. Dextérité : tes coups n\'usent pas la réserve de ta pioche. Rage : maintiens 3 s sur un bloc pour le détruire. Ces blocs comptent au classement, mais ne donnent jamais d\'œuf fossile. Un lot à la fois, il continue quand tu ne joues pas. {m} potions de chaque sorte au plus, {d} par jour. Le croc et la corne viennent des récoltes d\'un Digling carnivore, le blé de tes cultures. Une potion ne s\'achète pas.',
      e_potion_busy: 'Une potion est déjà en préparation. Rien n\'a été débité.', e_potion_empty: 'Ce lot a déjà été récupéré.', e_potion_wait: 'La potion n\'est pas encore terminée.', e_potion_full: 'Tu as déjà le maximum de potions de cette sorte. Rien n\'a été débité.', e_potion_daily: 'Tu as atteint le maximum de potions du jour. Rien n\'a été débité.',
      al_help_txt: 'Un catalyseur retire une seule fois du temps d\'incubation restant. Le coût suit exactement les minutes gagnées : un grand flacon n\'est pas plus avantageux. Ton stock reste à toi d\'une saison à l\'autre. Rien n\'est obligatoire : tous les œufs éclosent aussi sans catalyseur.',
      e_recipe_changed: 'La recette vient de changer : vérifie le nouveau coût. Rien n\'a été débité.', e_recipe_off: 'Cette recette est en pause. Rien n\'a été débité.', e_alchemy_required: 'Construis d\'abord ton Atelier d\'alchimie.',
      scr_lvl_badge: 'Niv. {n}', scr_sec_up: 'Amélioration', scr_up_soon: 'Niveau {n} — bientôt', scr_up_soon_txt: 'Coût et durée annoncés à l\'ouverture des améliorations.', scr_unlocks: 'Débloque : {e}', eff_ring: 'de nouvelles parcelles', house_grow: 'Améliore ta maison pour agrandir ton village.', go_mine: 'Aller à la mine', parcel_need_lvl: 'Améliore ta maison au niveau {n} pour débloquer cette parcelle.', parcel_need_work: 'Ta maison passe au niveau {n} : cette parcelle se débloquera à la fin des travaux.', parcel_need_near: 'Il te faudra aussi une parcelle voisine.', parcel_future: 'Cette parcelle sera disponible lors d\'une future amélioration de la maison.', parcel_go_up: '⬆️ Améliorer la maison', parcel_go_see: '🏠 Voir la maison', e_forge_busy: 'La Forge travaille déjà : attends la fin du travail en cours.', e_forge_required: 'Construis d\'abord ta Fonderie ou ta Forge.', f_intro: 'Renforce ta pioche pour un matériau : chaque niveau ajoute des dégâts à tes coups à la main sur ce matériau.', f_rules: 'Coups à la main seulement · pas l\'Auto-Dig · pas la pioche émoussée.', f_lv: 'Niv. {n} / {m}', f_next: 'Niveau {n} : +{d} dégât(s) par coup', f_go: '🔨 Forger le niveau {n}', f_works: '🔥 Forge en cours : niveau {n} dans {t}', f_busy: 'La Forge travaille déjà : {mat}.', f_max: 'Niveau maximum atteint.', f_soon: 'Améliorations de la Forge : bientôt.', ok_forge: 'La Forge est au travail !', f_tier_eff: 'ouvre les matériaux : {r}', f_locked: '🔒 Forge niveau {n}', f_locked_none: '🔒 Pas encore ouvert', rar_commun: 'communes', rar_peu_commun: 'peu communes', rar_rare: 'rares', rar_epique: 'épiques', rar_legendaire: 'légendaires', r1_commun: 'Commun', r1_peu_commun: 'Peu commun', r1_rare: 'Rare', r1_epique: 'Épique', r1_legendaire: 'Légendaire', e_forge_tier: 'Améliore d\'abord ta Forge pour ouvrir ce matériau.',
      parcel_house_lvl: 'Améliore ta maison au niveau {n} pour acheter d\'autres parcelles ({e}/{m} extensions).',
      parcel_house_lvl_max: 'Ta maison permet {m} extension(s) : tu les as déjà.',
      // #199 — aménagement d'une parcelle, planches
      pw_go: 'Aménager cette parcelle', pw_time: '⏱ Travaux : {t}', pw_confirm: 'Lancer les travaux pour {cost} ? Durée : {t}. Une fois lancés, ils ne s\'annulent pas.', pw_ok: 'Travaux lancés !', pw_title: 'Parcelle en travaux', pw_left: 'Prête dans {t}', pw_note: 'Tu pourras construire ou planter ici à la fin. Les travaux avancent même hors ligne.', pw_count: 'Aménagements en cours : {n}/{m}', pw_full: 'Tous les emplacements de travaux sont occupés ({n}/{m}).', pw_full_up: 'Améliore ta maison au niveau {n} pour lancer {n} extensions en même temps, ou attends la fin d\'un chantier.', pw_full_wait: 'Attends la fin d\'un chantier pour lancer celui-ci.', pw_full_soon: 'Ta maison passe au niveau {n} : une place s\'ouvrira à la fin de ses travaux.', land_n: '📐 Parcelles : {n} sur {m}', land_up: '📐 Parcelles possibles\u00a0:\u00a0{n}\u00a0→\u00a0{m}', land_works: ' (+{r} en travaux)', pw_slots: '🚧 Extensions en même temps : {n}', pw_slots_up: '🚧 Extensions en même temps\u00a0:\u00a0{n}\u00a0→\u00a0{m}', e_parcel_works_full: 'Tous les emplacements de travaux sont occupés. Rien n\'a été débité.', pw_near: 'La parcelle voisine est en travaux : celle-ci s\'ouvrira ensuite.', pw_done_n: 'Tes nouvelles parcelles sont prêtes !', pw_done: 'Ta nouvelle parcelle est prête !', pw_swap: 'Tu ne peux pas fabriquer ça pour l\'instant ({items}) : des matériaux bruts les remplacent.', pw_forge: '🔨 Construire la Forge', pw_make: 'Fabriquer', pw_build: 'Construire', pw_plank: '🪵 Fabriquer des planches', pw_craft: '🔨 Construire l\'Atelier d\'artisanat', pw_wood: '🌲 Envoyer un Digling chercher du bois', pl_use: 'Pour agrandir ton village', pl_go: '🪵 Fabriquer ×{n}', pl_ready: 'Planches prêtes !', e_parcel_busy: 'Cette parcelle est déjà en travaux.',
      ok_upgrade: 'Travaux lancés !', ok_upgrade_now: 'Bâtiment amélioré !',
      e_house_level: 'Améliore d\'abord ta maison pour acheter d\'autres parcelles.', e_busy: 'Des travaux sont déjà en cours.',
      e_works_full: 'Un autre chantier est en cours.', e_max_level: 'Niveau maximum atteint.', e_levels_off: 'Les améliorations ne sont pas encore ouvertes.',
      // #171 — cultures (recette)
      cr_field: 'Champ vide', cr_field_wait: 'En attente de graine', cr_clear: 'Réaffecter le terrain', cr_clear_ask: 'Retirer ce champ ? Le terrain redevient libre pour construire. Il reste à toi : rien n\'est débité ni remboursé.', cr_ok_clear: 'Terrain libre : tu peux y construire.', spot_field: '✕ Un champ vide occupe ce terrain : touche-le pour le réaffecter', e_field_gone: 'Ce terrain est déjà libre.', no_room_field: 'Tu peux aussi réaffecter un champ vide : touche-le sur la carte.', cr_open: '🌱 Cultures', cr_title: 'Mes cultures', cr_sandbox: 'Essai gratuit : graines, eau et récoltes de test', cr_free: '{n} parcelle(s) libre(s)', cr_none: 'Aucune culture. Touche une parcelle sans bâtiment pour planter.', cr_full: 'Plus de parcelle libre : déplace un bâtiment ou agrandis ton terrain.', cr_choose: 'Choisis une graine', cr_plant: 'Planter', cr_confirm: 'Planter « {item} » sur cette parcelle ? {p} % de chance de retrouver la graine à la récolte.', cr_seed_pct: '🌱 {p} % de chance de retrouver la graine', cr_seed_got: '+1 {item}', cr_seed_none: 'Pas de graine cette fois.', cr_run: '🌱 {n} / {m} retours sans graine : graine garantie au {m}e.', cr_run_next: '🌱 Prochaine récolte de ressources : graine ordinaire garantie au retour.', cr_where_pct: '🧭 Jusqu\'à {p} % de chance par sortie selon le lieu, puis jusqu\'à +{m} points selon son niveau.', cr_where_pct0: '🧭 Jusqu\'à {p} % de chance par sortie selon le lieu.', cr_meta: '⏱\u00a0{t} · 💧\u00a0{w} · 🧺\u00a0{a}–{b} · 🌱\u00a0{p}\u00a0%', cr_real: '×{s} (en vrai : {t})', cr_built: 'Un bâtiment occupe cette parcelle.', cr_covered: 'sous un bâtiment', cr_soon: 'Culture à venir', cr_paused: 'En pause', cr_noseed: 'Pas de graine', cr_sown: 'Arrose pour lancer la pousse', cr_growing: 'En pousse : {t}', cr_thirsty: 'En pause : il manque de l\'eau', cr_ripe: 'Récolte prête !', cr_next_water: 'Prochain seau dans {t}', cr_water: '💧 Arroser ({n})', cr_water_n: 'Eau : {a} / {b}', cr_harvest: '🧺 Récolter', cr_uproot: 'Déterrer', cr_uproot_confirm: 'Déterrer cette culture ? La graine et l\'eau te sont rendues, le temps de pousse est perdu.', cr_ok_plant: '{item} : c\'est planté !', cr_ok_water: 'Arrosé !', cr_ok_harvest: '+{n} {item}', cr_ok_uproot: 'Culture déterrée, graine rendue. Le champ t\'attend.', cr_help: 'Comment ça marche ?', cr_help_txt: 'Une culture occupe une parcelle entière sans bâtiment. Après la récolte, le champ reste en place pour la prochaine graine, ou tu le réaffectes. Elle pousse même hors ligne. Sans eau, elle attend : elle ne meurt jamais. Mûre, elle t\'attend aussi longtemps qu\'il faut. 🌱 indique la chance de retrouver la graine en récoltant, fixée quand tu plantes. Les autres graines viennent des récoltes des Diglings : tous peuvent en rapporter.', cr_where: 'Tu n\'as pas de graine. Envoie un Digling récolter des ressources : il en rapporte parfois une.', cr_diglings: '🥚 Voir mes Diglings', cr_find: '🧭 Trouver des graines', x_find: '🧭 Trouver : {item}', spot_crop: '✕ Une culture occupe cette parcelle', e_crop_gone: 'Cette culture n\'est plus là : vue actualisée.', e_crop_here: 'Une culture pousse déjà ici.', e_crop_changed: 'Les cultures viennent d\'être réglées : vérifie avant de planter.', e_crop_paused: 'Cette plante est en pause.', e_crop_full: 'Cette culture a assez d\'eau.', e_crop_ripe: 'C\'est mûr : récolte plutôt !', e_not_ripe: 'Ce n\'est pas encore mûr.', e_no_seed: 'Tu n\'as pas cette graine.', e_no_water: 'Il te faut un seau d\'eau.', e_parcel_built: 'Un bâtiment occupe cette parcelle.',
      // #172 — puits
      mg_closed: 'La magie est fermée pour l\'instant. Ton mana est gardé.', mg_spell: 'Sort : Brèche tellurique', mg_spell_line: 'Jusqu\'à {d} dégâts, {p} % du bloc au plus · {n} mana', mg_stock: 'Mana : {n} / {m}', mg_learn: 'Apprendre le sort', mg_learnt: 'Sort appris ! Il te faut du mana pour le lancer.', mg_brew: 'Fabriquer', mg_ask: 'Fabriquer {n} mana pour {cost} ? Durée : {t}.', mg_works: 'Le mana se concentre : {t}', mg_ready: 'Mana prêt !', mg_take: 'Récupérer {n} mana', mg_got: '+{n} mana !', mg_full: 'Ta réserve n\'a plus assez de place : lance un sort d\'abord.', mg_help: 'Un lot à la fois. Il avance même hors ligne, puis t\'attend sans limite de temps. Pour lancer le sort : écran Dig, bouton ✨ à côté du bloc, puis trace le symbole. Un sort par bloc, {s} s de recharge. Le bloc touché ne compte plus comme miné à la main.', e_arcane_required: 'Construis d\'abord ton Atelier des arcanes.', e_magic_known: 'Tu connais déjà ce sort.', e_mana_busy: 'Du mana se prépare déjà. Rien n\'a été débité.', e_mana_full: 'Ta réserve de mana est pleine. Rien n\'a été débité.', e_mana_empty: 'Ce mana a déjà été récupéré.', e_mana_wait: 'Le mana n\'est pas encore prêt.',   // #263
      cp_open: 'Composteur', cp_build: 'Construire un composteur', cp_go_to: 'Aller au composteur', cp_stock: 'En stock : {n} / {m}', cp_eff: '−{p} % du temps restant d\'une culture', cp_pick: 'Que composter ?', cp_go: 'Composter', cp_confirm: 'Composter {cost} ? Durée : {t}.', cp_works: 'Fermentation : {t}', cp_ready: 'Engrais prêt !', cp_take: 'Récupérer ×{n}', cp_got: '+{n} engrais !', cp_full: 'Tu as déjà {m} engrais : utilises-en un sur une culture.', cp_use: '🌱 Mettre de l\'engrais', cp_help: 'Un lot à la fois. Il avance même hors ligne, puis t\'attend sans limite de temps. Un engrais se met sur une culture arrosée qui pousse, et tu peux en remettre : chacun réduit le temps qu\'il reste à ce moment-là. Il ne remplace pas l\'eau et ne change ni la récolte ni la chance de graine.', cp_closed: 'Le composteur est fermé pour l\'instant.', cf_use: '🌱 Engrais ({n})', cf_ask: 'Utiliser 1 engrais ? Temps de pousse restant : {a} → {b}. (−{g}).{at}', cf_ok: 'Gagné : {t} !', cf_on: '🌱 Engrais posés : {n} · temps réduit de {p} % en tout', cf_next: 'Prochain engrais : −{g}.{at}', cf_at: ' Mûr vers {h}.', cf_make: '🌱 Faire de l\'engrais', cf_back: 'Tout l\'engrais posé te sera rendu aussi.', e_crop_soon: 'C\'est presque mûr : un engrais ne changerait rien. Rien n\'a été débité.', e_crop_dry: 'Arrose d\'abord cette culture. Rien n\'a été débité.', e_no_fertilizer: 'Tu n\'as pas d\'engrais.', e_compost_changed: 'L\'engrais vient d\'être réglé : vérifie avant de l\'utiliser.', e_compost_busy: 'Un lot fermente déjà. Rien n\'a été débité.', e_compost_empty: 'Ce lot a déjà été récupéré.', e_compost_wait: 'Le compost fermente encore.', e_compost_full: 'Tu as déjà le maximum d\'engrais. Rien n\'a été débité.', e_compost_required: 'Construis d\'abord ton composteur.',
      wl_open: 'Puits', wl_down_n: '{n} seaux se remplissent\u00a0: {t}', wl_ready_n: '{n} seaux pleins\u00a0!', wl_lower_n: 'Descendre {n} seaux', wl_raise_n: 'Récupérer ×{n}', wl_up: '🪣 Seaux par collecte\u00a0:\u00a0{n}\u00a0→\u00a0{m}', wl_works: 'Le puits reste utilisable pendant les travaux.', wl_build: 'Construire un puits', wl_go: 'Aller au puits', wl_empty: 'Le puits est libre', wl_down: 'Le seau se remplit : {t}', wl_ready: 'Seau plein !', wl_lower: 'Descendre le seau', wl_raise: 'Remonter le seau', wl_meta: '⏱ {t} · 💧 {n}', wl_stock: 'En stock : {n}', wl_ok_lower: 'Seau descendu !', wl_paused: 'Le puits est en pause. Un seau déjà descendu peut toujours être remonté.', wl_closed: 'Le puits est fermé pour l\'instant.', wl_crops: '🌱 Arroser mes cultures', wl_test: 'Essai gratuit : eau de test', wl_help_txt: 'Une collecte à la fois, d\'un seau par niveau du puits. Elle avance même hors ligne, puis t\'attend sans limite de temps. Remonte l\'eau toi-même, puis arrose tes cultures.', e_well_gone: 'Ce puits n\'est plus là : vue actualisée.', e_well_busy: 'Un seau est déjà descendu.', e_well_paused: 'Le puits est en pause.', e_well_empty: 'Ce seau a déjà été remonté : vue actualisée.', e_well_wait: 'Le seau se remplit encore.',
      // #202 — Forge compacte et écran Fonte
      fg_up: '⬆️ Améliorer la Forge', fg_now: 'Actuel', fg_lv: 'Niveau {n}', fg_time: 'Durée', fg_dmg: 'dégâts par coup', fg_can: 'amélioration possible', fg_working: 'travail en cours', fg_ttl: '{mat} : forger le niveau {n}', fg_back: '← Forge', fg_village: '🏘️ Retour au village', fg_smelt: 'Fonte', fg_smelt_sub: 'Transforme tes minerais en lingots', fy_power: 'Puissance', fy_yield: 'Rendement', fy_unit: 'par bloc', fy_spec: 'Que veux-tu améliorer ?', fy_go: 'Améliorer au niveau {n}', fy_ttl: '{mat} : rendement niveau {n}', fy_gain: 'Niveau {n} : {b} par bloc cassé à la main', fy_work: 'Rendement niveau {n} : {t}', fy_busy: 'Un rendement s\'améliore déjà : {mat}.', fy_ok: 'Amélioration lancée !', fy_max: 'Niveau maximum : {b} par bloc.', fy_help: 'Rendement : chaque bloc cassé à la main donne un peu plus de ce matériau. Les dixièmes s\'accumulent : 10 blocs à 1,1 donnent 11. L\'Auto-Dig seul, les bombes, les runes et les potions de Rage donnent toujours 1.', fg_dot: 'Point vert : tu as tout ce qu\'il faut pour améliorer ce matériau.', sm_ttl: 'Fondre {n} × {item}',
      // #181 — fonte de la Forge
      sm_out: 'Stock prêt : {n} / {m}', sm_batch: 'Lot : {n} / {m} lingots sortis', sm_full: 'Stock plein : récupère tes lingots pour relancer la fonte.', sm_wait: 'Stock plein : ce lot commencera quand tu auras récupéré tes lingots.', sm_each: '{t} par lingot', sm_total: '{t} pour le lot', fo_eff: '{n} lingots en stock, {t} par lingot', fo_place: '🔥 Placer ta Fonderie (gratuit)', fo_note: 'La fonte continue ici en attendant, rien n\'est perdu.', fo_free: '🎁 Offerte avec ta Forge', fo_go: '🔥 Aller à la Fonderie', fo_build: '🔨 Construire la Fonderie',
      sm_stock: 'Inventaire : {n}', sm_go: '🔥 Fondre ×{n}', sm_max: 'Max', sm_minus: 'Un de moins', sm_plus: 'Un de plus', sm_gives: '{n} × {item}', sm_works: 'Prochain lingot : {t}', sm_ready: 'Lingots prêts !', sm_collect: 'Récupérer ×{n}', sm_paused: 'Cette recette est en pause. Un lot déjà payé continue et se récupère normalement.', sm_help_txt: 'Un lot par ligne, payé au départ ; une ligne de plus à chaque niveau de la Fonderie. Les lingots sortent un par un, même hors ligne, et attendent sans limite de temps. Stock plein : la fonte s\'arrête sans rien perdre et repart dès que tu récupères. Les lingots ne se minent pas et ne se vendent pas.', sm_test: 'Essai gratuit : minerais et lingots de test, ton inventaire ne change pas', sm_real: '×{s} (en vrai : {t} par lingot)', e_smelt_busy: 'Le fourneau est déjà occupé.', e_smelt_empty: 'Lingots déjà récupérés : vue actualisée.', e_smelt_wait: 'Aucun lingot prêt pour l\'instant.',
      // #182 — atelier d'artisanat (clés des coffres de la mine)
      // #180 — Forge v3 de recette
      ft_tab: 'Essai gratuit', ft_real: '⛏️ Réel', ft_note: 'Essai gratuit : stock séparé, rien de réel n\'est débité ni gagné.', ft_pick: 'Choisis un matériau', ft_lv: 'Niveau de test {n} / {m}', ft_stones: 'Pierres d\'affinité : {n}', ft_next: 'Niveau {n} : +{d} dégât(s) par coup', ft_plan: 'Prévu en vrai, non débité : {cost} · {t}', ft_go: '🔨 Forger le niveau {n}', ft_confirm: 'Forger le niveau de test {n} ({mat}) avec {cost} de test ? Durée : {t}.', ft_works: '🔥 Niveau de test {n} dans {t}', ft_ready: 'Niveau {n} prêt !', ft_collect: 'Récupérer le niveau {n}', ft_prev: 'Aperçu : +{d} dégât(s) par coup à la main sur {mat}, non appliqué', ft_none: 'Aucun niveau de test', ft_refill: '🧪 Compléter mes matériaux de test', ft_okrefill: 'Matériaux de test complétés.', ft_need: 'Il manque des pierres d\'affinité : lance une incantation au Sanctuaire.', ft_sanct: '💠 Aller au Sanctuaire', ft_busy: 'La Forge de test travaille déjà sur : {mat}.', ft_bld: 'Forge de test : niveau {n} / {m}', ft_up: 'Améliorer au niveau {n}', ft_help: 'Le niveau 1 demande 1 pierre d\'affinité, le niveau 2 en demande 2, et ainsi de suite jusqu\'à 5. L\'onglet Réel garde ta vraie Forge, avec ses coûts et ses niveaux actuels.', ft_speed: 'Recette ×{s} plus rapide', e_trial_empty: 'Ce niveau a déjà été récupéré.', e_trial_wait: 'Le travail de forge n\'est pas terminé.',
      up_ttl: 'Améliorer la Forge au niveau {n}', up_gain_2: 'Débloque les matériaux peu communs', up_gain_3: 'Débloque les matériaux rares', up_gain_4: 'Débloque les matériaux épiques', up_gain_5: 'Débloque les matériaux légendaires', up_free: '🧪 Essai gratuit : rien n\'est débité. Coûts prévus en réel, comparés à ton vrai stock.', up_t_test: 'Durée de test : {t}', up_t_real: 'Prévue en réel : {t}', lv_test: '🧪 Test : niv. {n}', lv_real: 'Réel : niv. {n}',
      // #183 — sanctuaire de lithomancie
      li_tier_eff: 'ouvre les pierres {r}', li_pick: 'Choisis une pierre', li_stock: 'En stock : {n}', li_go: '✨ Lancer l\'incantation ×{n}', li_confirm: 'Lancer l\'incantation pour {n} × {item} ? Coût : {cost}. Durée : {t}.', li_works: 'Incantation : {t}', li_ready: 'Pierres prêtes !', li_collect: 'Récupérer ×{n}', li_paused: 'Cette pierre est en pause.', li_more: '🔒 À débloquer ({n})', li_need: 'Niveau {n}', li_help_txt: 'Le maître des pierres change quelques matériaux et un ingrédient en pierre d\'affinité. Chaque matériau a la sienne : aucune ne remplace une autre. On ne les trouve ni dans la mine ni en boutique, seulement ici. Une incantation à la fois ; elle continue quand tu ne joues pas et les pierres t\'attendent sans limite de temps.', li_test: 'Essai gratuit : matériaux et pierres de test', li_off: 'Le sanctuaire ouvrira bientôt.', li_free: 'Essai gratuit : niveau gratuit et accéléré (prévu : {cost})', e_incant_busy: 'Une incantation est déjà en cours. Rien n\'a été débité.', e_incant_empty: 'Ces pierres ont déjà été récupérées.', e_incant_wait: 'L\'incantation n\'est pas terminée.', e_stone_locked: 'Améliore ton sanctuaire pour cette pierre. Rien n\'a été débité.', e_sanctuary_required: 'Construis d\'abord ton Sanctuaire.',
      fm_eff: '+{n} points de chance de graine', fm_now: 'Chance de retrouver la graine à la récolte', fm_next: 'niv. {n}', fm_row: '{item} : {p} %', fm_row_next: '{item} : {p} %, puis {q} % au niveau {n}', fm_crops: 'Mes cultures', fm_max: 'maximum', fm_off: 'La Ferme est en pause : ton niveau est conservé.', fm_help: 'La Ferme ajoute {b} points à la chance de départ de chaque plante, sans dépasser son maximum (blé : {s} % au départ, {c} % au plus). Un seul tirage par récolte, une graine au plus. La chance est fixée quand tu plantes : une culture déjà semée garde la sienne. La Ferme ne change ni la récolte, ni l\'eau, ni la durée. Pendant les travaux, ton niveau actuel continue de compter.',
      tn_off: 'Le camp d\'entraînement ouvrira bientôt.', tn_site: 'Chantier : {t}', tn_pick: 'Choisis un Digling', tn_none: 'Il te faut un Digling éclos pour t\'en servir.', tn_lvl: 'Niveau {l}', tn_max: 'Niveau maximum', tn_xp: '{a} / {b} XP', tn_next: 'Niveau {l} : {b} par récolte de ressources', tn_prog: 'Choisis une séance', tn_gain: '+{n} XP', tn_after: 'Après : niveau {l}, {a} / {b} XP', tn_after_max: 'Après : niveau maximum', tn_go: 'Entraîner', tn_confirm: 'Entraîner {name} : {t}, {cost}, +{n} XP ? Il ne pourra pas partir pendant ce temps.', tn_works: 'S\'entraîne : {t}', tn_ready: 'Séance terminée !', tn_collect: 'Récupérer +{n} XP', tn_stop: 'Arrêter', tn_stop_ask: 'Arrêter la séance ? L\'XP est perdue et les pièces ne sont pas rendues.', tn_up: 'Niveau {l} atteint !', tn_away: 'En sortie : reviens à son retour.', tn_paused: 'Cette séance est en pause.', tn_help: 'Tes Diglings gagnent de l\'XP en rentrant d\'une récolte de ressources et en s\'entraînant ici, un par place ; une place de plus à chaque niveau du camp. L\'entraînement continue quand tu ne joues pas et l\'XP t\'attend sans limite de temps. Pendant la séance, ton Digling ne part ni en récolte ni en découverte, mais sa stamina remonte. Un niveau est acquis pour toujours.', e_train_required: 'Construis d\'abord ton camp d\'entraînement.', e_train_site: 'Le camp est encore en chantier.', e_train_busy: 'Le camp est déjà occupé. Rien n\'a été débité.', e_train_max: 'Ce Digling est au niveau maximum.', e_train_away: 'Ce Digling est déjà occupé ailleurs. Rien n\'a été débité.', e_train_empty: 'Cette séance est déjà terminée.', e_train_wait: 'La séance n\'est pas terminée.', e_train_ready: 'La séance est finie : récupère son XP.',
      mq_off: 'La Maroquinerie ouvrira bientôt.', mq_pick: 'Choisis une sacoche à fabriquer', mq_small: 'Petites', mq_large: 'Grandes', mq_need: '🔒 Maroquinerie niveau {n}', e_leather_locked: 'Améliore ta Maroquinerie pour ce modèle. Rien n\'a été débité.', mq_ready: 'Ta sacoche est terminée !', mq_go: 'Fabriquer', mq_collect: 'Récupérer la sacoche', mq_paused: 'Cette fabrication est en pause.', mq_wear: '🎒 Équiper un Digling', mq_find: '🌲 Envoyer un Digling en chercher', mq_help: 'Chaque Digling peut porter deux sacoches différentes : choisis-les sur sa fiche, onglet Équipement, avant son départ. Elles ne s\'usent pas et tu peux les donner à un autre quand il est rentré. Une sacoche ajoute son bonus seulement si la ressource est trouvée, et allonge un peu la récolte de ressources. Deux sacoches n\'améliorent jamais la même ressource.', e_leather_busy: 'L\'atelier est déjà occupé. Rien n\'a été débité.', e_leather_empty: 'Cette sacoche a déjà été récupérée.', e_leather_wait: 'La sacoche n\'est pas encore terminée.', e_leather_required: 'Construis d\'abord ta Maroquinerie.',
      ky_need: '🔒 Atelier niveau {n}', ky_tier_eff: 'ouvre : {k}', ky_smelt: '🔥 Fondre des lingots', e_key_locked: 'Améliore ton atelier pour cette clé. Rien n\'a été débité.', ky_opens: 'Ouvre : {chest}', ky_owned: 'Tu en as {n}', ky_go: '🗝️ Fabriquer ×{n}', ky_confirm: 'Fabriquer {n} × {item} pour {cost} ? Durée : {t}.', ky_works: 'Fabrication : {t}', ky_ready: 'Clés prêtes !', ky_collect: 'Récupérer ×{n}', ky_paused: 'Cette clé est en pause.', ky_pick: 'Choisis quoi fabriquer', ky_help_txt: 'Quand un coffre apparaît dans la mine, touche le bouton clé à côté du bloc : sa clé l\'ouvre d\'un coup. Le contenu est celui que tu aurais eu en le cassant. Un coffre ouvert avec une clé ne compte pas pour le classement et ne donne pas d\'œuf. Améliore l\'atelier pour débloquer les autres clés. Un lot à la fois, {m} clés de chaque type au plus. Tes clés restent à toi d\'une saison à l\'autre.', ky_test: 'Essai gratuit : ingrédients et clés de test, coffre non ouvert pour de vrai', ky_off: 'L\'atelier ouvrira bientôt.', e_key_busy: 'L\'atelier travaille déjà. Rien n\'a été débité.', e_key_empty: 'Ce lot a déjà été récupéré.', e_key_wait: 'Les clés ne sont pas encore prêtes.', e_key_full: 'Tu as déjà le maximum de clés de ce type. Rien n\'a été débité.', e_craft_required: 'Construis d\'abord ton Atelier d\'artisanat.',
    },
    en: {
      mon_title: 'Monuments', mon_todo: 'Monuments: something to do', mon_stow: 'Put away', mon_stow_ask: 'Put {name} away? It stays yours, but its bonus stops until you place it again.', ok_mon: '{name} is placed: bonus active!', ok_stow: '{name} is put away.', mon_here: 'Place here', mon_free: 'Free', mon_bonus: '{b} {m} per block broken by hand', e_already_placed: 'This monument is already placed.',
      inc_run: '{n}: incubation {p}%', inc_wait: '{n}: {p}%, your egg needs you', inc_ready: '{n}: egg ready to hatch', inc_eggs: '{n} eggs', inc_slots: '{n} eggs at once',
      nav: 'Village', title: '🏡 My village', back: 'Back', loading: 'Loading…', load_err: 'Couldn\'t load your village.', retry: 'Try again',
      sandbox: 'Preview: TEST village (test stock; no coins, gems or fragments are spent).',
      acq_title: 'Your future land', acq_intro: 'Buy your first plot of land to found your village. It\'s yours forever, from one season to the next.',
      acq_steps: '① Buy the land · ② Build your house · ③ Grow your village',
      recipe: 'You need', progress: 'Progress: {p}%', missing: '{n} missing', buy_land: 'Buy the land',
      missing_hint: 'You\'re still missing some resources: keep digging!',
      coins_note: 'Coins come from the current season, materials from your permanent inventory.',
      confirm_land: 'Buy your land for {cost}?', confirm: 'Confirm', cancel: 'Cancel', sending: 'Sending…',
      r_coins: 'coins', r_gems: 'gems', r_fragments: 'fragments',
      house_banner: 'Build your main house on your land to unlock everything else.', build_house: '🏠 Build the house',
      build: '🔨 Build', catalog_title: 'Build', soon: 'Coming soon', built_n: '{n}/{m} built', built_u: '{n} built',
      // #212 — page « Bâtiments » : construire / améliorer
      bp_title: 'Buildings', bp_build: 'Build', bp_up: 'Upgrades', bp_can: 'Ready to build', bp_can_up: 'Ready to upgrade', bp_later: 'Feature to come', bp_free: 'Free, nothing to pay', bp_none: 'Nothing else to build here for now.', bp_none_up: 'No upgrade available for now.', bp_lv: 'Lvl {a} → {b}', bp_busy: 'Another project is under way',
      cat_tabs: 'Categories', cat_village: 'Village', cat_eggs: 'Incubation', cat_craft: 'Crafting', cat_crops: 'Crops', cat_deco: 'Decorations', no_room: 'Not enough space', no_room_tip: 'Not enough space? Expand your village or move a building (long press on the map).', no_room_go: 'Expand the village', lack_res: 'Missing resources', instant: '⏱ Instant', e_unavailable: 'This building is no longer available: nothing was charged.', e_max_count: 'You already have the maximum for this building: nothing was charged.',
      close: 'Close',
      place_title: 'Place: {name}', place_hint: 'Drag the building, tap a tile or use the arrows.',
      move_title: 'Move: {name}', move_hint: 'Pick the new spot, then confirm. Moving is free.',
      spot_ok: '✓ Free spot', spot_collision: '✕ Taken by another building', spot_not_owned: '✕ Outside your land',
      spot_house: '✕ The house stays on your first plot', spot_out: '✕ Off the map', spot_bad: '✕ Can\'t place here',
      confirm_build: 'Build here', confirm_move: 'Move here',
      left: 'Left', up: 'Up', down: 'Down', right: 'Right',
      zoom_in: 'Zoom in', zoom_out: 'Zoom out', recenter: 'Center on my land', overview: 'Overview',
      parcel_title: 'Plot for sale', parcel_locked: 'Locked plot', parcel_far: 'Buy a neighbouring plot first.',
      parcel_house: 'Build your house first.', parcel_max: 'Maximum number of plots reached.', buy_parcel: 'Buy this plot',
      confirm_parcel: 'Buy this plot for {cost}?', parcel_owned: 'Your plot #{i}', parcel_size: '{s}×{s} tiles',
      bld_move: '↔️ Move', bld_built: 'Built on {d}',
      ok_land: 'Land bought! Now build your house.', ok_house: 'House built! Your village can grow.', ok_build: '{name} built!',
      ok_move: 'Building moved.', ok_parcel: 'New plot bought!', ok_test: '(TEST: no currency spent)',
      old_plot: 'Old decorative plot removed{list}. To grow crops, sow on free land.', old_plot_back: ' ({l} returned)',
      e_missing: 'You\'re missing some resources.', e_stale: 'Your village changed on another device: view refreshed.',
      e_rate: 'Too many actions in a row: try again in {s} s.', e_net: 'Network unavailable: try again, nothing will be charged twice.', e_generic: 'Action not possible: {msg}', e_no_save: 'Play a few blocks first so you have a save.',
      summary: '{p} plot(s) · {b} building(s)', map_aria: 'Map of your village. Arrows: move; + and −: zoom; Enter: select.',
      test_cur: 'TEST: {cost} not spent',
      scr_back_house: '← House', scr_back: '← Village', scr_level: 'Level {n}', scr_level_max: 'Level {n} / {m}', scr_move: '↔️ Move on the map',
      scr_works: '🚧 Works in progress: level {n} in {t}', scr_works_done: '✅ Works finished: updating…',
      scr_next: 'Next level: {n}', scr_duration: 'Works duration: {t}', scr_instant: 'Instant', scr_later: 'Later levels', scr_later_row: 'Level {n}: {c} coins, {t}',
      scr_upgrade: '⬆️ Upgrade to level {n}', confirm_upgrade: 'Start the level {n} works for {cost}?',
      scr_max: 'Maximum level reached.', scr_slots: 'Another construction is in progress: wait until it finishes.',
      scr_offline: 'Works keep going even when you leave the game.',
      scr_house_ext: 'Extensions: {n} / {m}', scr_house_ext_free: 'Extensions: {n} (no limit for now)',
      scr_house_soon: 'House upgrades: coming soon.', scr_eff_ext: 'up to {n} extension(s)',
      scr_table: 'Progression', scr_table_row: 'Lv. {l}: {e}', scr_kept: 'Plots you already bought stay yours.',
      scr_no_effect: 'This building has no gameplay effect yet.',
      al_kind: 'Recipe', al_classic: 'Classic', al_natural: 'Natural', al_grown: 'Grown',   // #188, #240
      // #241 — verger
      or_title: 'Orchard', or_prep: '🌳 Prepare an orchard', or_prep_txt: 'A tree or a bush will stay here and give fruit again and again.', or_prep_go: 'Prepare the land', or_prep_ask: 'Prepare this land for {cost}? Time: {t}.', or_preparing: 'Preparing: {t}', or_ready: 'Land ready for planting', or_pick: 'Choose an orchard seed', or_sown: 'Water it to start growing', or_thirsty: 'It is thirsty: water it', or_growing: 'Growing: {t}', or_fruiting: 'Fruit growing: {t}', or_ripe: 'Ripe fruit!', or_harvest: '🧺 Harvest the fruit', or_got: '+{n} {item}', or_stay: 'It stays in place: new fruit is growing.', or_remove: 'Remove the orchard', or_remove_ask: 'Remove “{item}” for good? The plant and the land preparation are lost, and the seed is not returned. The land stays yours.', or_remove_ask0: 'Remove this orchard? The preparation is lost and nothing is refunded. The land stays yours.', or_removed: 'The land is free.', or_bush: 'Bush', or_tree: 'Tree', or_meta: '⏱\u00a0{t} · 💧\u00a0{w} · then {q} every {f}', or_plant_ask: 'Plant “{item}” here? The seed is used. The plant will stay on this plot.', or_planted: '{item}: planted!', or_noseed: 'No orchard seed yet. You can find some by mining by hand, from {m} m down: {p}% chance per ordinary block.', or_noseed0: 'No orchard seed yet.', or_have: 'Seeds: {l}', or_cycles: 'Harvests: {n}', or_open: '🌳 My orchard', or_closed: 'The orchard is closed for now. Nothing is lost.', or_fert: 'Fertiliser used: −{p}%', or_help: 'One plant per plot, for good. It needs water to grow, then never again. One batch of fruit at a time: once ripe it waits for you with no time limit, and the next one starts when you harvest. One fertiliser at most, while it grows.', e_orchard_gone: 'This orchard has changed: view updated.', e_orchard_here: 'There is already an orchard here. Nothing was charged.', e_orchard_wait: 'The land is not ready yet.', e_orchard_changed: 'The orchard has just been adjusted: check before confirming.', e_orchard_fed: 'It has already had its fertiliser.', e_orchard_grown: 'Fertiliser only works while it grows.', od_kicker: '🌱 Discovery!', od_title: 'You discovered a {of} seed!', od_story: 'Plant it on prepared land in your village: it will give fruit regularly.', od_from: 'While mining · {b}{d} m', od_from0: 'While mining · {b}around {d} m', od_note: 'It is waiting in your inventory.', od_note0: 'It is waiting in your inventory. You will need a village with its house and a free plot.', od_ok: 'Continue', od_go: 'Prepare an orchard', od_go0: 'See my village', od_log: 'Found: {item} ({b}{d} m)', od_of_eclatier: 'Glintwood', od_of_nebelis: 'Nebelis', al_orchard: 'Orchard', spot_orchard: '✕ An orchard is on this plot',
      cr_more: 'Other seeds ({n})', cr_use: 'Used for: {l}', cr_use_compost: 'fertiliser', cr_use_catalyst: 'catalyst', cr_use_rage: 'Rage potion', cr_use_leather: 'satchels',   // #240
      al_owned: 'In stock: {n}', al_minus: 'One less', al_plus: 'One more', al_go: 'Craft ×{n}', al_off: 'Crafting is paused. Your stock is kept.', al_paused: 'Paused',
      al_confirm: 'Craft {n} × {item} (−{m} min each) for {cost}?', al_ok: 'Ready: {n} × {item}!',
      al_use: 'Use them on your incubator screen, on an egg that is warm and petted.', al_help: 'How does it work?',
      po_tab_cat: 'Catalysts', po_tab: 'Potions', po_tabs: 'What to prepare?', po_pick: 'Pick a potion', po_eff: '🔥 {s} s of Rage · in stock: {n}', po_eff_force: '💪 +{x} damage per hit, {s} s · in stock: {n}', po_eff_dex: '🪶 {s} s without wearing the pickaxe · in stock: {n}', po_depth: 'You can brew it once you have reached {m} m.', e_potion_depth: 'Dig deeper to brew this potion. Nothing was charged.', po_go: 'Brew ×{n}', po_confirm: 'Brew {n} × {item} for {cost}? Time: {t}.', po_works: 'Brewing: {t}', po_ready: 'Potion ready!', po_collect: 'Collect ×{n}', po_full: 'You already have {m} potions of this kind: drink one.', po_today: 'You brewed your {m} potions for today. Come back tomorrow!', po_crops: 'My crops', po_find: '🌲 Send a Digling to find some', po_grow: '🌱 Open my crops',
      po_help: 'Drink your potion on the Dig screen. Strength: every pickaxe hit deals more damage, unless your pickaxe is blunt. Dexterity: your hits do not use the pickaxe reserve. Rage: hold a block for 3 s to destroy it. These blocks count for the ranking but never give a fossil egg. One batch at a time, and it goes on while you are away. {m} potions of each kind at most, {d} per day. Fangs and horns come from the gathering trips of a carnivorous Digling, wheat from your crops. Potions cannot be bought.',
      e_potion_busy: 'A potion is already brewing. Nothing was charged.', e_potion_empty: 'This batch was already collected.', e_potion_wait: 'The potion is not finished yet.', e_potion_full: 'You already have the maximum of this potion. Nothing was charged.', e_potion_daily: 'You reached today\'s potion limit. Nothing was charged.',
      al_help_txt: 'A catalyst removes some of the remaining incubation time, once. The cost exactly follows the minutes gained: a bigger flask is no better deal. Your stock stays yours from one season to the next. Nothing is mandatory: every egg also hatches without catalysts.',
      e_recipe_changed: 'The recipe has just changed: check the new cost. Nothing was charged.', e_recipe_off: 'This recipe is paused. Nothing was charged.', e_alchemy_required: 'Build your Alchemy workshop first.',
      scr_lvl_badge: 'Lv. {n}', scr_sec_up: 'Upgrade', scr_up_soon: 'Level {n} — coming soon', scr_up_soon_txt: 'Cost and duration will be announced when upgrades open.', scr_unlocks: 'Unlocks: {e}', eff_ring: 'new plots', house_grow: 'Upgrade your house to expand your village.', go_mine: 'Go to the mine', parcel_need_lvl: 'Upgrade your house to level {n} to unlock this plot.', parcel_need_work: 'Your house is being upgraded to level {n}: this plot unlocks when the work is done.', parcel_need_near: 'You will also need a neighbouring plot.', parcel_future: 'This plot will become available with a future house upgrade.', parcel_go_up: '⬆️ Upgrade the house', parcel_go_see: '🏠 See the house', e_forge_busy: 'The Forge is already working: wait until the current job ends.', e_forge_required: 'Build your Foundry or your Forge first.', f_intro: 'Strengthen your pickaxe for one material: each level adds damage to your manual hits on that material.', f_rules: 'Manual hits only · not Auto-Dig · not a blunt pickaxe.', f_lv: 'Lv. {n} / {m}', f_next: 'Level {n}: +{d} damage per hit', f_go: '🔨 Forge level {n}', f_works: '🔥 Forging: level {n} in {t}', f_busy: 'The Forge is already working on: {mat}.', f_max: 'Maximum level reached.', f_soon: 'Forge upgrades: coming soon.', ok_forge: 'The Forge is at work!', f_tier_eff: 'opens materials: {r}', f_locked: '🔒 Forge level {n}', f_locked_none: '🔒 Not open yet', rar_commun: 'common', rar_peu_commun: 'uncommon', rar_rare: 'rare', rar_epique: 'epic', rar_legendaire: 'legendary', r1_commun: 'Common', r1_peu_commun: 'Uncommon', r1_rare: 'Rare', r1_epique: 'Epic', r1_legendaire: 'Legendary', e_forge_tier: 'Upgrade your Forge first to open this material.',
      parcel_house_lvl: 'Upgrade your house to level {n} to buy more plots ({e}/{m} extensions).',
      parcel_house_lvl_max: 'Your house allows {m} extension(s): you already have them.',
      // #199 — aménagement d'une parcelle, planches
      pw_go: 'Prepare this plot', pw_time: '⏱ Works: {t}', pw_confirm: 'Start the works for {cost}? Duration: {t}. Once started, they can\'t be cancelled.', pw_ok: 'Works started!', pw_title: 'Plot under works', pw_left: 'Ready in {t}', pw_note: 'You can build or plant here once it\'s done. Works continue even offline.', pw_count: 'Plots under works: {n}/{m}', pw_full: 'All work slots are taken ({n}/{m}).', pw_full_up: 'Upgrade your house to level {n} to run {n} extensions at once, or wait for one to finish.', pw_full_wait: 'Wait for one to finish before starting this plot.', pw_full_soon: 'Your house is moving to level {n}: a slot opens when its works are done.', land_n: '📐 Plots: {n} of {m}', land_up: '📐 Plots available:\u00a0{n}\u00a0→\u00a0{m}', land_works: ' (+{r} under works)', pw_slots: '🚧 Extensions at once: {n}', pw_slots_up: '🚧 Extensions at once:\u00a0{n}\u00a0→\u00a0{m}', e_parcel_works_full: 'All work slots are taken. Nothing was charged.', pw_near: 'The neighbouring plot is under works: this one opens afterwards.', pw_done_n: 'Your new plots are ready!', pw_done: 'Your new plot is ready!', pw_swap: 'You can\'t craft this for now ({items}): raw materials replace it.', pw_forge: '🔨 Build the Forge', pw_make: 'Craft', pw_build: 'Build', pw_plank: '🪵 Craft planks', pw_craft: '🔨 Build the Craft workshop', pw_wood: '🌲 Send a Digling to fetch wood', pl_use: 'To expand your village', pl_go: '🪵 Craft ×{n}', pl_ready: 'Planks ready!', e_parcel_busy: 'This plot is already under works.',
      ok_upgrade: 'Works started!', ok_upgrade_now: 'Building upgraded!',
      e_house_level: 'Upgrade your house first to buy more plots.', e_busy: 'Works are already in progress.',
      e_works_full: 'Another construction is in progress.', e_max_level: 'Maximum level reached.', e_levels_off: 'Upgrades aren\'t open yet.',
      // #171 — cultures (recette)
      cr_field: 'Empty field', cr_field_wait: 'Waiting for a seed', cr_clear: 'Free up this land', cr_clear_ask: 'Remove this field? The land becomes free to build on. It stays yours: nothing is charged or refunded.', cr_ok_clear: 'The land is free: you can build on it.', spot_field: '✕ An empty field is on this land: tap it to free it up', e_field_gone: 'This land is already free.', no_room_field: 'You can also free up an empty field: tap it on the map.', cr_open: '🌱 Crops', cr_title: 'My crops', cr_sandbox: 'Free trial: test seeds, water and harvests', cr_free: '{n} free plot(s)', cr_none: 'No crops yet. Tap a plot without a building to plant.', cr_full: 'No free plot left: move a building or expand your land.', cr_choose: 'Choose a seed', cr_plant: 'Plant', cr_confirm: 'Plant “{item}” on this plot? {p}% chance to get the seed back at harvest.', cr_seed_pct: '🌱 {p}% chance to get the seed back', cr_seed_got: '+1 {item}', cr_seed_none: 'No seed this time.', cr_run: '🌱 {n} / {m} returns without a seed: guaranteed on return {m}.', cr_run_next: '🌱 Next gathering trip: ordinary seed guaranteed on return.', cr_where_pct: '🧭 Up to {p}% chance per trip depending on the place, then up to +{m} points with its level.', cr_where_pct0: '🧭 Up to {p}% chance per trip depending on the place.', cr_meta: '⏱\u00a0{t} · 💧\u00a0{w} · 🧺\u00a0{a}–{b} · 🌱\u00a0{p}%', cr_real: '×{s} (real time: {t})', cr_built: 'A building stands on this plot.', cr_covered: 'under a building', cr_soon: 'Crop coming later', cr_paused: 'Paused', cr_noseed: 'No seed', cr_sown: 'Water it to start growth', cr_growing: 'Growing: {t}', cr_thirsty: 'Paused: it needs water', cr_ripe: 'Ripe: ready to harvest!', cr_next_water: 'Next bucket in {t}', cr_water: '💧 Water ({n})', cr_water_n: 'Water: {a} / {b}', cr_harvest: '🧺 Harvest', cr_uproot: 'Dig up', cr_uproot_confirm: 'Dig up this crop? You get the seed and the water back, but the growing time is lost.', cr_ok_plant: '{item}: planted!', cr_ok_water: 'Watered!', cr_ok_harvest: '+{n} {item}', cr_ok_uproot: 'Crop dug up, seed returned. The field is still there.', cr_help: 'How does it work?', cr_help_txt: 'A crop takes one whole plot without buildings. After the harvest the field stays there for the next seed, or you can free it up. It grows even while you are offline. Without water it waits: it never dies. Once ripe, it waits for you as long as needed. 🌱 shows the chance to get the seed back at harvest, set when you plant. Other seeds come from gathering trips: any of your Diglings can bring one back.', cr_where: 'You have no seeds. Send a Digling gathering: it sometimes brings one back.', cr_diglings: '🥚 See my Diglings', cr_find: '🧭 Find seeds', x_find: '🧭 Find: {item}', spot_crop: '✕ A crop is growing on this plot', e_crop_gone: 'This crop is no longer there: view refreshed.', e_crop_here: 'A crop is already growing here.', e_crop_changed: 'Crops have just been adjusted: check before planting.', e_crop_paused: 'This plant is paused.', e_crop_full: 'This crop has enough water.', e_crop_ripe: 'It is ripe: harvest it instead!', e_not_ripe: 'It is not ripe yet.', e_no_seed: 'You do not have this seed.', e_no_water: 'You need a bucket of water.', e_parcel_built: 'A building stands on this plot.',
      // #172 — puits
      mg_closed: 'Magic is closed for now. Your mana is kept.', mg_spell: 'Spell: Telluric Breach', mg_spell_line: 'Up to {d} damage, at most {p}% of the block · {n} mana', mg_stock: 'Mana: {n} / {m}', mg_learn: 'Learn the spell', mg_learnt: 'Spell learned! You need mana to cast it.', mg_brew: 'Make', mg_ask: 'Make {n} mana for {cost}? Time: {t}.', mg_works: 'The mana is gathering: {t}', mg_ready: 'Mana ready!', mg_take: 'Collect {n} mana', mg_got: '+{n} mana!', mg_full: 'Not enough room in your reserve: cast a spell first.', mg_help: 'One batch at a time. It goes on while you are offline, then waits for you with no time limit. To cast the spell: Dig screen, ✨ button next to the block, then draw the symbol. One spell per block, {s} s to recharge. The block no longer counts as mined by hand.', e_arcane_required: 'Build your Arcane workshop first.', e_magic_known: 'You already know this spell.', e_mana_busy: 'Mana is already being made. Nothing was charged.', e_mana_full: 'Your mana reserve is full. Nothing was charged.', e_mana_empty: 'This mana has already been collected.', e_mana_wait: 'The mana isn\'t ready yet.',   // #263
      cp_open: 'Compost bin', cp_build: 'Build a compost bin', cp_go_to: 'Go to the compost bin', cp_stock: 'In stock: {n} / {m}', cp_eff: '−{p}% of a crop\'s remaining time', cp_pick: 'What to compost?', cp_go: 'Compost', cp_confirm: 'Compost {cost}? Time: {t}.', cp_works: 'Composting: {t}', cp_ready: 'Fertiliser ready!', cp_take: 'Collect ×{n}', cp_got: '+{n} fertiliser!', cp_full: 'You already have {m} fertiliser: use one on a crop.', cp_use: '🌱 Use fertiliser', cp_help: 'One batch at a time. It goes on while you are away, then waits for you with no time limit. Fertiliser goes on a watered, growing crop, and you can add more: each one cuts the time left at that moment. It does not replace water and changes neither the harvest nor the seed chance.', cp_closed: 'The compost bin is closed for now.', cf_use: '🌱 Fertiliser ({n})', cf_ask: 'Use 1 fertiliser? Growing time left: {a} → {b}. (−{g}).{at}', cf_ok: 'Saved: {t}!', cf_on: '🌱 Fertiliser used: {n} · time cut by {p}% in total', cf_next: 'Next fertiliser: −{g}.{at}', cf_at: ' Ripe around {h}.', cf_make: '🌱 Make fertiliser', cf_back: 'You will get all the fertiliser back too.', e_crop_soon: 'Almost ripe: fertiliser would change nothing. Nothing was charged.', e_crop_dry: 'Water this crop first. Nothing was charged.', e_no_fertilizer: 'You have no fertiliser.', e_compost_changed: 'Fertiliser was just adjusted: check before using it.', e_compost_busy: 'A batch is already composting. Nothing was charged.', e_compost_empty: 'This batch was already collected.', e_compost_wait: 'The compost is not ready yet.', e_compost_full: 'You already have the maximum fertiliser. Nothing was charged.', e_compost_required: 'Build your compost bin first.',
      wl_open: 'Well', wl_down_n: '{n} buckets are filling: {t}', wl_ready_n: '{n} buckets full!', wl_lower_n: 'Lower {n} buckets', wl_raise_n: 'Collect ×{n}', wl_up: '🪣 Buckets per collection:\u00a0{n}\u00a0→\u00a0{m}', wl_works: 'You can keep using the well during the works.', wl_build: 'Build a well', wl_go: 'Go to the well', wl_empty: 'The well is free', wl_down: 'The bucket is filling: {t}', wl_ready: 'Bucket full!', wl_lower: 'Lower the bucket', wl_raise: 'Pull up the bucket', wl_meta: '⏱ {t} · 💧 {n}', wl_stock: 'In stock: {n}', wl_ok_lower: 'Bucket lowered!', wl_paused: 'The well is paused. A bucket already lowered can still be pulled up.', wl_closed: 'The well is closed for now.', wl_crops: '🌱 Water my crops', wl_test: 'Free trial: test water', wl_help_txt: 'One collection at a time, with one bucket per well level. It fills even while you are offline, then waits for you with no time limit. Pull the water up yourself, then water your crops.', e_well_gone: 'This well is no longer there: view refreshed.', e_well_busy: 'A bucket is already down.', e_well_paused: 'The well is paused.', e_well_empty: 'This bucket has already been pulled up: view refreshed.', e_well_wait: 'The bucket is still filling.',
      // #202 — Forge compacte et écran Fonte
      fg_up: '⬆️ Upgrade the Forge', fg_now: 'Now', fg_lv: 'Level {n}', fg_time: 'Duration', fg_dmg: 'damage per hit', fg_can: 'upgrade possible', fg_working: 'work in progress', fg_ttl: '{mat}: forge level {n}', fg_back: '← Forge', fg_village: '🏘️ Back to the village', fg_smelt: 'Smelting', fg_smelt_sub: 'Turn your ore into ingots', fy_power: 'Power', fy_yield: 'Yield', fy_unit: 'per block', fy_spec: 'What do you want to upgrade?', fy_go: 'Upgrade to level {n}', fy_ttl: '{mat}: yield level {n}', fy_gain: 'Level {n}: {b} per block broken by hand', fy_work: 'Yield level {n}: {t}', fy_busy: 'A yield is already being upgraded: {mat}.', fy_ok: 'Upgrade started!', fy_max: 'Maximum level: {b} per block.', fy_help: 'Yield: every block you break by hand gives a little more of this material. Tenths add up: 10 blocks at 1.1 give 11. Auto-Dig alone, bombs, runes and Rage potions always give 1.', fg_dot: 'Green dot: you have everything you need to upgrade this material.', sm_ttl: 'Smelt {n} × {item}',
      // #181 — fonte de la Forge
      sm_out: 'Ready stock: {n} / {m}', sm_batch: 'Batch: {n} / {m} ingots out', sm_full: 'Stock full: collect your ingots to restart smelting.', sm_wait: 'Stock full: this batch will start once you collect your ingots.', sm_each: '{t} per ingot', sm_total: '{t} for the batch', fo_eff: '{n} ingots in stock, {t} per ingot', fo_place: '🔥 Place your Foundry (free)', fo_note: 'Smelting carries on here meanwhile, nothing is lost.', fo_free: '🎁 Free with your Forge', fo_go: '🔥 Go to the Foundry', fo_build: '🔨 Build the Foundry',
      sm_stock: 'Inventory: {n}', sm_go: '🔥 Smelt ×{n}', sm_max: 'Max', sm_minus: 'One less', sm_plus: 'One more', sm_gives: '{n} × {item}', sm_works: 'Next ingot: {t}', sm_ready: 'Ingots ready!', sm_collect: 'Collect ×{n}', sm_paused: 'This recipe is paused. A batch already paid for carries on and can be collected as usual.', sm_help_txt: 'One batch per line, paid up front; one more line at each Foundry level. Ingots come out one by one, even offline, and wait with no time limit. Stock full: smelting stops without losing anything and restarts as soon as you collect. Ingots can\'t be mined or sold.', sm_test: 'Free trial: test ore and ingots, your inventory does not change', sm_real: '×{s} (for real: {t} per ingot)', e_smelt_busy: 'The furnace is already in use.', e_smelt_empty: 'Ingots already collected: view refreshed.', e_smelt_wait: 'No ingot ready yet.',
      // #182 — atelier d'artisanat (clés des coffres de la mine)
      // #180 — Forge v3 de recette
      ft_tab: 'Trial', ft_real: '⛏️ Real', ft_note: 'Free trial: test stock, nothing real is spent or gained.', ft_pick: 'Choose a material', ft_lv: 'Test level {n} / {m}', ft_stones: 'Affinity stones: {n}', ft_next: 'Level {n}: +{d} damage per hit', ft_plan: 'Planned for real, not charged: {cost} · {t}', ft_go: '🔨 Forge level {n}', ft_confirm: 'Forge test level {n} ({mat}) with {cost} from your test stock? Time: {t}.', ft_works: '🔥 Test level {n} in {t}', ft_ready: 'Level {n} is ready!', ft_collect: 'Collect level {n}', ft_prev: 'Preview: +{d} damage per manual hit on {mat}, not applied', ft_none: 'No test level yet', ft_refill: '🧪 Top up my test materials', ft_okrefill: 'Test materials topped up.', ft_need: 'You need more affinity stones: cast an incantation at the Sanctuary.', ft_sanct: '💠 Go to the Sanctuary', ft_busy: 'The test Forge is already working on: {mat}.', ft_bld: 'Test Forge: level {n} / {m}', ft_up: 'Upgrade to level {n}', ft_help: 'Level 1 takes 1 affinity stone, level 2 takes 2, and so on up to 5. The Real tab keeps your actual Forge, with its current costs and levels.', ft_speed: 'Trial runs ×{s} faster', e_trial_empty: 'This level has already been collected.', e_trial_wait: 'The forge work is not finished.',
      up_ttl: 'Upgrade the Forge to level {n}', up_gain_2: 'Unlocks uncommon materials', up_gain_3: 'Unlocks rare materials', up_gain_4: 'Unlocks epic materials', up_gain_5: 'Unlocks legendary materials', up_free: '🧪 Free trial: nothing is charged. Costs planned for real, compared with your real stock.', up_t_test: 'Test time: {t}', up_t_real: 'Planned for real: {t}', lv_test: 'Gratis proef: lv. {n}', lv_real: 'Real: lv. {n}',
      // #183 — sanctuaire de lithomancie
      li_tier_eff: 'opens {r} stones', li_pick: 'Choose a stone', li_stock: 'In stock: {n}', li_go: '✨ Cast the incantation ×{n}', li_confirm: 'Cast the incantation for {n} × {item}? Cost: {cost}. Time: {t}.', li_works: 'Incantation: {t}', li_ready: 'Stones ready!', li_collect: 'Collect ×{n}', li_paused: 'This stone is paused.', li_more: '🔒 To unlock ({n})', li_need: 'Level {n}', li_help_txt: 'The stone master turns a few materials and one ingredient into an affinity stone. Each material has its own: none can replace another. You won\'t find them in the mine or the shop, only here. One incantation at a time; it keeps going while you\'re away and the stones wait for you with no time limit.', li_test: 'Free trial: test materials and stones', li_off: 'The sanctuary will open soon.', li_free: 'Free trial: free, faster level (planned: {cost})', e_incant_busy: 'An incantation is already in progress. Nothing was charged.', e_incant_empty: 'These stones have already been collected.', e_incant_wait: 'The incantation isn\'t finished yet.', e_stone_locked: 'Upgrade your sanctuary for this stone. Nothing was charged.', e_sanctuary_required: 'Build your Sanctuary first.',
      fm_eff: '+{n} points of seed chance', fm_now: 'Chance to get the seed back at harvest', fm_next: 'lv. {n}', fm_row: '{item}: {p}%', fm_row_next: '{item}: {p}%, then {q}% at level {n}', fm_crops: 'My crops', fm_max: 'maximum', fm_off: 'The Farm is paused: your level is kept.', fm_help: 'The Farm adds {b} points to each plant\'s starting chance, up to its maximum (wheat: starts at {s}%, {c}% at most). One draw per harvest, one seed at most. The chance is set when you plant: a crop already planted keeps its own. The Farm changes neither the harvest, nor the water, nor the time. During works, your current level still counts.',
      tn_off: 'The training camp will open soon.', tn_site: 'Building: {t}', tn_pick: 'Pick a Digling', tn_none: 'You need a hatched Digling to use it.', tn_lvl: 'Level {l}', tn_max: 'Maximum level', tn_xp: '{a} / {b} XP', tn_next: 'Level {l}: {b} per gathering trip', tn_prog: 'Pick a session', tn_gain: '+{n} XP', tn_after: 'After: level {l}, {a} / {b} XP', tn_after_max: 'After: maximum level', tn_go: 'Train', tn_confirm: 'Train {name}: {t}, {cost}, +{n} XP? It cannot leave during that time.', tn_works: 'Training: {t}', tn_ready: 'Session finished!', tn_collect: 'Collect +{n} XP', tn_stop: 'Stop', tn_stop_ask: 'Stop the session? The XP is lost and the coins are not refunded.', tn_up: 'Level {l} reached!', tn_away: 'Out right now: come back when it returns.', tn_paused: 'This session is paused.', tn_help: 'Your Diglings earn XP when they come back from gathering resources and by training here, one per spot; one more spot at each camp level. Training continues while you are away, and the XP waits for you with no time limit. During a session your Digling can\'t go gathering or discovering, but its stamina recovers. A level is kept forever.', e_train_required: 'Build your training camp first.', e_train_site: 'The camp is still being built.', e_train_busy: 'The camp is already busy. Nothing was charged.', e_train_max: 'This Digling is at the maximum level.', e_train_away: 'This Digling is already busy elsewhere. Nothing was charged.', e_train_empty: 'This session is already over.', e_train_wait: 'The session isn\'t finished yet.', e_train_ready: 'The session is finished: collect its XP.',
      mq_off: 'The Leather workshop will open soon.', mq_pick: 'Pick a satchel to craft', mq_small: 'Small', mq_large: 'Large', mq_need: '🔒 Leather workshop level {n}', e_leather_locked: 'Upgrade your Leather workshop for this model. Nothing was charged.', mq_ready: 'Your satchel is finished!', mq_go: 'Craft', mq_collect: 'Collect the satchel', mq_paused: 'This recipe is paused.', mq_wear: '🎒 Equip a Digling', mq_find: '🌲 Send a Digling to find some', mq_help: 'Each Digling can wear two different satchels: choose them on its sheet, Gear tab, before it leaves. They never wear out, and you can give them to another one once it is back. A satchel only adds its bonus when the resource is found, and makes the gathering trip a little longer. Two satchels never improve the same resource.', e_leather_busy: 'The workshop is already busy. Nothing was charged.', e_leather_empty: 'This satchel has already been collected.', e_leather_wait: 'The satchel isn\'t finished yet.', e_leather_required: 'Build your Leather workshop first.',
      ky_need: '🔒 Workshop level {n}', ky_tier_eff: 'unlocks: {k}', ky_smelt: '🔥 Smelt ingots', e_key_locked: 'Upgrade your workshop for this key. Nothing was charged.', ky_opens: 'Opens: {chest}', ky_owned: 'You have {n}', ky_go: '🗝️ Craft ×{n}', ky_confirm: 'Craft {n} × {item} for {cost}? Time: {t}.', ky_works: 'Crafting: {t}', ky_ready: 'Keys ready!', ky_collect: 'Collect ×{n}', ky_paused: 'This key is paused.', ky_pick: 'Choose what to craft', ky_help_txt: 'When a chest appears in the mine, tap the key button next to the block: its key opens it in one go. You get exactly what breaking it would have given you. A chest opened with a key doesn\'t count for the ranking and gives no egg. Upgrade the workshop to unlock the other keys. One batch at a time, up to {m} keys of each type. Your keys stay yours from season to season.', ky_test: 'Free trial: test ingredients and keys, chest not really opened', ky_off: 'The workshop will open soon.', e_key_busy: 'The workshop is already busy. Nothing was charged.', e_key_empty: 'This batch has already been collected.', e_key_wait: 'The keys aren\'t ready yet.', e_key_full: 'You already have the maximum number of these keys. Nothing was charged.', e_craft_required: 'Build your Craft workshop first.',
    },
    nl: {
      mon_title: 'Monumenten', mon_todo: 'Monumenten: er is iets te doen', mon_stow: 'Opbergen', mon_stow_ask: '{name} opbergen? Het blijft van jou, maar de bonus stopt tot je het weer plaatst.', ok_mon: '{name} staat: bonus actief!', ok_stow: '{name} is opgeborgen.', mon_here: 'Hier plaatsen', mon_free: 'Gratis', mon_bonus: '{b} {m} per blok dat je met de hand breekt', e_already_placed: 'Dit monument staat er al.',
      inc_run: '{n}: broeden {p}%', inc_wait: '{n}: {p}%, je ei heeft je nodig', inc_ready: '{n}: ei klaar om uit te komen', inc_eggs: '{n} eieren', inc_slots: '{n} eieren tegelijk',
      nav: 'Dorp', title: '🏡 Mijn dorp', back: 'Terug', loading: 'Laden…', load_err: 'Je dorp kon niet geladen worden.', retry: 'Opnieuw proberen',
      sandbox: 'Voorproefje: TEST-dorp (testvoorraad; er worden geen munten, edelstenen of fragmenten uitgegeven).',
      acq_title: 'Je toekomstige grond', acq_intro: 'Koop je eerste stuk grond om je dorp te stichten. Het blijft voor altijd van jou, van seizoen tot seizoen.',
      acq_steps: '① Grond kopen · ② Je huis bouwen · ③ Je dorp uitbreiden',
      recipe: 'Je hebt nodig', progress: 'Voortgang: {p}%', missing: 'nog {n} nodig', buy_land: 'Grond kopen',
      missing_hint: 'Je mist nog grondstoffen: blijf graven!',
      coins_note: 'Munten komen uit het huidige seizoen, materialen uit je permanente inventaris.',
      confirm_land: 'Je grond kopen voor {cost}?', confirm: 'Bevestigen', cancel: 'Annuleren', sending: 'Versturen…',
      r_coins: 'munten', r_gems: 'edelstenen', r_fragments: 'fragmenten',
      house_banner: 'Bouw je hoofdhuis op je grond om de rest te ontgrendelen.', build_house: '🏠 Het huis bouwen',
      build: '🔨 Bouwen', catalog_title: 'Bouwen', soon: 'Binnenkort', built_n: '{n}/{m} gebouwd', built_u: '{n} gebouwd',
      // #212 — page « Bâtiments » : construire / améliorer
      bp_title: 'Gebouwen', bp_build: 'Bouwen', bp_up: 'Verbeteren', bp_can: 'Klaar om te bouwen', bp_can_up: 'Klaar om te verbeteren', bp_later: 'Functie volgt later', bp_free: 'Gratis, niets te betalen', bp_none: 'Hier valt nu niets meer te bouwen.', bp_none_up: 'Nu geen verbetering beschikbaar.', bp_lv: 'Niv. {a} → {b}', bp_busy: 'Er loopt al een ander werk',
      cat_tabs: 'Categorieën', cat_village: 'Dorp', cat_eggs: 'Broeden', cat_craft: 'Ambacht', cat_crops: 'Gewassen', cat_deco: 'Decoratie', no_room: 'Niet genoeg plaats', no_room_tip: 'Niet genoeg plaats? Breid je dorp uit of verplaats een gebouw (lang drukken op de kaart).', no_room_go: 'Dorp uitbreiden', lack_res: 'Te weinig grondstoffen', instant: '⏱ Meteen klaar', e_unavailable: 'Dit gebouw is niet meer beschikbaar: er is niets afgeschreven.', e_max_count: 'Je hebt al het maximum van dit gebouw: er is niets afgeschreven.',
      close: 'Sluiten',
      place_title: 'Plaatsen: {name}', place_hint: 'Sleep het gebouw, tik op een vak of gebruik de pijlen.',
      move_title: 'Verplaatsen: {name}', move_hint: 'Kies de nieuwe plek en bevestig. Verplaatsen is gratis.',
      spot_ok: '✓ Vrije plek', spot_collision: '✕ Bezet door een ander gebouw', spot_not_owned: '✕ Buiten je grond',
      spot_house: '✕ Het huis blijft op je eerste perceel', spot_out: '✕ Buiten de kaart', spot_bad: '✕ Hier kan het niet',
      confirm_build: 'Hier bouwen', confirm_move: 'Hierheen verplaatsen',
      left: 'Links', up: 'Omhoog', down: 'Omlaag', right: 'Rechts',
      zoom_in: 'Inzoomen', zoom_out: 'Uitzoomen', recenter: 'Centreren op mijn grond', overview: 'Overzicht',
      parcel_title: 'Perceel te koop', parcel_locked: 'Vergrendeld perceel', parcel_far: 'Koop eerst een aangrenzend perceel.',
      parcel_house: 'Bouw eerst je huis.', parcel_max: 'Maximum aantal percelen bereikt.', buy_parcel: 'Dit perceel kopen',
      confirm_parcel: 'Dit perceel kopen voor {cost}?', parcel_owned: 'Jouw perceel nr. {i}', parcel_size: '{s}×{s} vakken',
      bld_move: '↔️ Verplaatsen', bld_built: 'Gebouwd op {d}',
      ok_land: 'Grond gekocht! Bouw nu je huis.', ok_house: 'Huis gebouwd! Je dorp kan groeien.', ok_build: '{name} gebouwd!',
      ok_move: 'Gebouw verplaatst.', ok_parcel: 'Nieuw perceel gekocht!', ok_test: '(TEST: niets uitgegeven)',
      old_plot: 'Oude sierakker verwijderd{list}. Wil je telen, zaai dan op vrije grond.', old_plot_back: ' ({l} teruggekregen)',
      e_missing: 'Je mist grondstoffen.', e_stale: 'Je dorp is op een ander toestel gewijzigd: weergave vernieuwd.',
      e_rate: 'Te veel acties na elkaar: probeer het over {s} s opnieuw.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw, er wordt niets dubbel aangerekend.', e_generic: 'Actie niet mogelijk: {msg}', e_no_save: 'Speel eerst een paar blokken zodat je een opslag hebt.',
      summary: '{p} perceel/percelen · {b} gebouw(en)', map_aria: 'Kaart van je dorp. Pijlen: verplaatsen; + en −: zoomen; Enter: kiezen.',
      test_cur: 'TEST: {cost} niet uitgegeven',
      scr_back_house: '← Huis', scr_back: '← Dorp', scr_level: 'Niveau {n}', scr_level_max: 'Niveau {n} / {m}', scr_move: '↔️ Verplaatsen op de kaart',
      scr_works: '🚧 Werken bezig: niveau {n} over {t}', scr_works_done: '✅ Werken klaar: bijwerken…',
      scr_next: 'Volgend niveau: {n}', scr_duration: 'Duur van de werken: {t}', scr_instant: 'Meteen', scr_later: 'Volgende niveaus', scr_later_row: 'Niveau {n}: {c} munten, {t}',
      scr_upgrade: '⬆️ Verbeteren naar niveau {n}', confirm_upgrade: 'De werken voor niveau {n} starten voor {cost}?',
      scr_max: 'Maximumniveau bereikt.', scr_slots: 'Er loopt al een andere bouw: wacht tot die klaar is.',
      scr_offline: 'De werken gaan door, ook als je het spel verlaat.',
      scr_house_ext: 'Uitbreidingen: {n} / {m}', scr_house_ext_free: 'Uitbreidingen: {n} (voorlopig geen limiet)',
      scr_house_soon: 'Verbeteringen van het huis: binnenkort.', scr_eff_ext: 'tot {n} uitbreiding(en)',
      scr_table: 'Verloop', scr_table_row: 'Niv. {l}: {e}', scr_kept: 'Percelen die je al kocht, blijven van jou.',
      scr_no_effect: 'Dit gebouw heeft nog geen spelfunctie.',
      al_kind: 'Recept', al_classic: 'Klassiek', al_natural: 'Natuurlijk', al_grown: 'Gekweekt',   // #188, #240
      // #241 — verger
      or_title: 'Boomgaard', or_prep: '🌳 Boomgaard voorbereiden', or_prep_txt: 'Een boom of struik blijft hier staan en geeft steeds opnieuw vruchten.', or_prep_go: 'Grond voorbereiden', or_prep_ask: 'Deze grond voorbereiden voor {cost}? Duur: {t}.', or_preparing: 'Voorbereiding: {t}', or_ready: 'Grond klaar om te planten', or_pick: 'Kies een boomgaardzaad', or_sown: 'Geef water om de groei te starten', or_thirsty: 'Hij heeft dorst: geef water', or_growing: 'Groei: {t}', or_fruiting: 'Vruchten groeien: {t}', or_ripe: 'Rijpe vruchten!', or_harvest: '🧺 Vruchten oogsten', or_got: '+{n} {item}', or_stay: 'De plant blijft staan: er groeien nieuwe vruchten.', or_remove: 'Boomgaard weghalen', or_remove_ask: '“{item}” voorgoed weghalen? De plant en de voorbereiding gaan verloren en je krijgt het zaad niet terug. De grond blijft van jou.', or_remove_ask0: 'Deze boomgaard weghalen? De voorbereiding gaat verloren en je krijgt niets terug. De grond blijft van jou.', or_removed: 'De grond is vrij.', or_bush: 'Struik', or_tree: 'Boom', or_meta: '⏱\u00a0{t} · 💧\u00a0{w} · daarna {q} elke {f}', or_plant_ask: '“{item}” hier planten? Het zaad wordt gebruikt. De plant blijft op dit perceel.', or_planted: '{item}: geplant!', or_noseed: 'Nog geen boomgaardzaad. Je kunt het vinden door met de hand te graven, vanaf {m} m diep: {p}% kans per gewoon blok.', or_noseed0: 'Nog geen boomgaardzaad.', or_have: 'Zaden: {l}', or_cycles: 'Oogsten: {n}', or_open: '🌳 Mijn boomgaard', or_closed: 'De boomgaard is nu gesloten. Er gaat niets verloren.', or_fert: 'Meststof gebruikt: −{p}%', or_help: 'Eén plant per perceel, voorgoed. Ze heeft water nodig om te groeien, daarna nooit meer. Eén lading vruchten tegelijk: rijp blijft ze zonder tijdslimiet op je wachten, en de volgende begint als je oogst. Hoogstens één meststof, tijdens de groei.', e_orchard_gone: 'Deze boomgaard is veranderd: weergave bijgewerkt.', e_orchard_here: 'Hier staat al een boomgaard. Er is niets afgeschreven.', e_orchard_wait: 'De grond is nog niet klaar.', e_orchard_changed: 'De boomgaard is net aangepast: kijk even na voor je bevestigt.', e_orchard_fed: 'Hij heeft al meststof gekregen.', e_orchard_grown: 'Meststof werkt alleen tijdens de groei.', od_kicker: '🌱 Ontdekking!', od_title: 'Je hebt een {of} ontdekt!', od_story: 'Plant het in voorbereide grond in je dorp: het geeft regelmatig vruchten.', od_from: 'Bij het graven · {b}{d} m', od_from0: 'Bij het graven · {b}rond {d} m', od_note: 'Het wacht in je inventaris.', od_note0: 'Het wacht in je inventaris. Je hebt een dorp met een huis en een vrij perceel nodig.', od_ok: 'Verder', od_go: 'Boomgaard voorbereiden', od_go0: 'Mijn dorp bekijken', od_log: 'Gevonden: {item} ({b}{d} m)', od_of_eclatier: 'glinsterboomzaad', od_of_nebelis: 'nebeliszaad', al_orchard: 'Boomgaard', spot_orchard: '✕ Op dit perceel staat een boomgaard',
      cr_more: 'Andere zaden ({n})', cr_use: 'Voor: {l}', cr_use_compost: 'meststof', cr_use_catalyst: 'katalysator', cr_use_rage: 'woededrank', cr_use_leather: 'tassen',   // #240
      al_owned: 'In voorraad: {n}', al_minus: 'Eén minder', al_plus: 'Eén meer', al_go: 'Maak ×{n}', al_off: 'Het maken is gepauzeerd. Je voorraad blijft bewaard.', al_paused: 'Gepauzeerd',
      al_confirm: '{n} × {item} (elk −{m} min) maken voor {cost}?', al_ok: 'Klaar: {n} × {item}!',
      al_use: 'Gebruik ze in het scherm van je broedmachine, op een ei dat warm en geaaid is.', al_help: 'Hoe werkt het?',
      po_tab_cat: 'Katalysatoren', po_tab: 'Dranken', po_tabs: 'Wat wil je maken?', po_pick: 'Kies een drank', po_eff: '🔥 {s} s Woede · in voorraad: {n}', po_eff_force: '💪 +{x} schade per slag, {s} s · in voorraad: {n}', po_eff_dex: '🪶 {s} s zonder je houweel te slijten · in voorraad: {n}', po_depth: 'Te brouwen zodra je {m} m hebt bereikt.', e_potion_depth: 'Graaf dieper om deze drank te brouwen. Er is niets aangerekend.', po_go: 'Brouwen ×{n}', po_confirm: '{n} × {item} brouwen voor {cost}? Duur: {t}.', po_works: 'Wordt gebrouwen: {t}', po_ready: 'Drank klaar!', po_collect: 'Ophalen ×{n}', po_full: 'Je hebt al {m} dranken van deze soort: drink er een.', po_today: 'Je hebt je {m} dranken van vandaag gebrouwen. Kom morgen terug!', po_crops: 'Mijn gewassen', po_find: '🌲 Een Digling laten zoeken', po_grow: '🌱 Mijn gewassen openen',
      po_help: 'Drink je drank op het Dig-scherm. Kracht: elke slag doet meer schade, behalve als je houweel bot is. Behendigheid: je slagen gebruiken de reserve van je houweel niet. Woede: houd een blok 3 s ingedrukt om het te vernietigen. Die blokken tellen voor het klassement, maar geven nooit een fossiel ei. Eén partij tegelijk, ze gaat door als je niet speelt. Hoogstens {m} dranken van elke soort, {d} per dag. Slagtanden en hoorns komen van de verzameltochten van een vleesetende Digling, tarwe van je gewassen. Dranken zijn niet te koop.',
      e_potion_busy: 'Er wordt al een drank gebrouwen. Er is niets aangerekend.', e_potion_empty: 'Deze partij is al opgehaald.', e_potion_wait: 'De drank is nog niet klaar.', e_potion_full: 'Je hebt al het maximum van deze drank. Er is niets aangerekend.', e_potion_daily: 'Je hebt het maximum aan dranken van vandaag bereikt. Er is niets aangerekend.',
      al_help_txt: 'Een katalysator haalt één keer tijd van de resterende broedtijd af. De kosten volgen precies de gewonnen minuten: een grotere fles is niet voordeliger. Je voorraad blijft van jou, seizoen na seizoen. Niets is verplicht: elk ei komt ook zonder katalysator uit.',
      e_recipe_changed: 'Het recept is net gewijzigd: controleer de nieuwe kosten. Er is niets aangerekend.', e_recipe_off: 'Dit recept is gepauzeerd. Er is niets aangerekend.', e_alchemy_required: 'Bouw eerst je Alchemistenwerkplaats.',
      scr_lvl_badge: 'Niv. {n}', scr_sec_up: 'Verbetering', scr_up_soon: 'Niveau {n} — binnenkort', scr_up_soon_txt: 'Kosten en duur worden bekendgemaakt als de verbeteringen opengaan.', scr_unlocks: 'Ontgrendelt: {e}', eff_ring: 'nieuwe percelen', house_grow: 'Verbeter je huis om je dorp uit te breiden.', go_mine: 'Naar de mijn', parcel_need_lvl: 'Verbeter je huis naar niveau {n} om dit perceel te ontgrendelen.', parcel_need_work: 'Je huis gaat naar niveau {n}: dit perceel komt vrij zodra de werken klaar zijn.', parcel_need_near: 'Je hebt ook een aangrenzend perceel nodig.', parcel_future: 'Dit perceel komt beschikbaar bij een toekomstige verbetering van het huis.', parcel_go_up: '⬆️ Huis verbeteren', parcel_go_see: '🏠 Huis bekijken', e_forge_busy: 'De smidse is al bezig: wacht tot het huidige werk klaar is.', e_forge_required: 'Bouw eerst je Gieterij of je Smederij.', f_intro: 'Versterk je houweel voor één materiaal: elk niveau geeft extra schade bij je handmatige slagen op dat materiaal.', f_rules: 'Alleen handmatige slagen · niet Auto-Dig · niet met een botte houweel.', f_lv: 'Niv. {n} / {m}', f_next: 'Niveau {n}: +{d} schade per slag', f_go: '🔨 Niveau {n} smeden', f_works: '🔥 Smeden bezig: niveau {n} over {t}', f_busy: 'De smidse werkt al aan: {mat}.', f_max: 'Maximumniveau bereikt.', f_soon: 'Verbeteringen van de smidse: binnenkort.', ok_forge: 'De smidse is aan het werk!', f_tier_eff: 'opent materialen: {r}', f_locked: '🔒 Smidse niveau {n}', f_locked_none: '🔒 Nog niet open', rar_commun: 'gewone', rar_peu_commun: 'ongewone', rar_rare: 'zeldzame', rar_epique: 'epische', rar_legendaire: 'legendarische', r1_commun: 'Gewoon', r1_peu_commun: 'Ongewoon', r1_rare: 'Zeldzaam', r1_epique: 'Episch', r1_legendaire: 'Legendarisch', e_forge_tier: 'Verbeter eerst je smidse om dit materiaal te openen.',
      parcel_house_lvl: 'Verbeter je huis naar niveau {n} om meer percelen te kopen ({e}/{m} uitbreidingen).',
      parcel_house_lvl_max: 'Je huis laat {m} uitbreiding(en) toe: die heb je al.',
      // #199 — aménagement d'une parcelle, planches
      pw_go: 'Dit perceel aanleggen', pw_time: '⏱ Werken: {t}', pw_confirm: 'De werken starten voor {cost}? Duur: {t}. Eenmaal gestart kun je ze niet annuleren.', pw_ok: 'Werken gestart!', pw_title: 'Perceel in aanleg', pw_left: 'Klaar over {t}', pw_note: 'Daarna kun je hier bouwen of planten. De werken gaan ook offline door.', pw_count: 'Percelen in aanleg: {n}/{m}', pw_full: 'Alle werkplaatsen zijn bezet ({n}/{m}).', pw_full_up: 'Verbeter je huis naar niveau {n} om {n} uitbreidingen tegelijk te starten, of wacht tot er een klaar is.', pw_full_wait: 'Wacht tot er een klaar is om dit perceel te starten.', pw_full_soon: 'Je huis gaat naar niveau {n}: er komt een plaats vrij als die werken klaar zijn.', land_n: '📐 Percelen: {n} van {m}', land_up: '📐 Mogelijke percelen:\u00a0{n}\u00a0→\u00a0{m}', land_works: ' (+{r} in aanleg)', pw_slots: '🚧 Uitbreidingen tegelijk: {n}', pw_slots_up: '🚧 Uitbreidingen tegelijk:\u00a0{n}\u00a0→\u00a0{m}', e_parcel_works_full: 'Alle werkplaatsen zijn bezet. Er is niets afgerekend.', pw_near: 'Het aangrenzende perceel is in aanleg: dit komt daarna vrij.', pw_done_n: 'Je nieuwe percelen zijn klaar!', pw_done: 'Je nieuwe perceel is klaar!', pw_swap: 'Dit kun je nu niet maken ({items}): ruwe materialen vervangen het.', pw_forge: '🔨 De Smederij bouwen', pw_make: 'Maken', pw_build: 'Bouwen', pw_plank: '🪵 Planken maken', pw_craft: '🔨 De Ambachtswerkplaats bouwen', pw_wood: '🌲 Een Digling hout laten halen', pl_use: 'Om je dorp uit te breiden', pl_go: '🪵 Maken ×{n}', pl_ready: 'Planken klaar!', e_parcel_busy: 'Dit perceel is al in aanleg.',
      ok_upgrade: 'Werken gestart!', ok_upgrade_now: 'Gebouw verbeterd!',
      e_house_level: 'Verbeter eerst je huis om meer percelen te kopen.', e_busy: 'Er lopen al werken.',
      e_works_full: 'Er loopt al een andere bouw.', e_max_level: 'Maximumniveau bereikt.', e_levels_off: 'Verbeteringen zijn nog niet open.',
      // #171 — cultures (recette)
      cr_field: 'Leeg veld', cr_field_wait: 'Wacht op een zaadje', cr_clear: 'Terrein vrijmaken', cr_clear_ask: 'Dit veld weghalen? Je kunt dan op het terrein bouwen. Het blijft van jou: er wordt niets betaald of terugbetaald.', cr_ok_clear: 'Het terrein is vrij: je kunt er bouwen.', spot_field: '✕ Hier ligt een leeg veld: tik erop om het vrij te maken', e_field_gone: 'Dit terrein is al vrij.', no_room_field: 'Je kunt ook een leeg veld vrijmaken: tik erop op de kaart.', cr_open: '🌱 Gewassen', cr_title: 'Mijn gewassen', cr_sandbox: 'Gratis proef: testzaden, -water en -oogst', cr_free: '{n} vrij(e) perce(e)l(en)', cr_none: 'Nog geen gewassen. Tik op een perceel zonder gebouw om te planten.', cr_full: 'Geen vrij perceel meer: verplaats een gebouw of breid je terrein uit.', cr_choose: 'Kies een zaadje', cr_plant: 'Planten', cr_confirm: '“{item}” op dit perceel planten? {p}% kans om het zaad bij de oogst terug te krijgen.', cr_seed_pct: '🌱 {p}% kans om het zaad terug te krijgen', cr_seed_got: '+1 {item}', cr_seed_none: 'Deze keer geen zaad.', cr_run: '🌱 {n} / {m} terugkeren zonder zaadje: gegarandeerd bij terugkeer {m}.', cr_run_next: '🌱 Volgende verzameltocht: gewoon zaadje gegarandeerd bij de terugkeer.', cr_where_pct: '🧭 Tot {p}% kans per tocht naargelang de plek, daarna tot +{m} punten door zijn niveau.', cr_where_pct0: '🧭 Tot {p}% kans per tocht naargelang de plek.', cr_meta: '⏱\u00a0{t} · 💧\u00a0{w} · 🧺\u00a0{a}–{b} · 🌱\u00a0{p}%', cr_real: '×{s} (echte tijd: {t})', cr_built: 'Er staat een gebouw op dit perceel.', cr_covered: 'onder een gebouw', cr_soon: 'Gewas komt later', cr_paused: 'Gepauzeerd', cr_noseed: 'Geen zaad', cr_sown: 'Geef water om de groei te starten', cr_growing: 'Groeit: {t}', cr_thirsty: 'Gepauzeerd: heeft water nodig', cr_ripe: 'Rijp: klaar om te oogsten!', cr_next_water: 'Volgende emmer over {t}', cr_water: '💧 Water geven ({n})', cr_water_n: 'Water: {a} / {b}', cr_harvest: '🧺 Oogsten', cr_uproot: 'Uitgraven', cr_uproot_confirm: 'Dit gewas uitgraven? Je krijgt het zaad en het water terug, maar de groeitijd is verloren.', cr_ok_plant: '{item}: geplant!', cr_ok_water: 'Water gegeven!', cr_ok_harvest: '+{n} {item}', cr_ok_uproot: 'Gewas uitgegraven, zaad terug. Het veld blijft liggen.', cr_help: 'Hoe werkt het?', cr_help_txt: 'Een gewas neemt een heel perceel zonder gebouw in. Na de oogst blijft het veld liggen voor het volgende zaadje, of je maakt het vrij. Het groeit ook als je offline bent. Zonder water wacht het: het sterft nooit. Eenmaal rijp wacht het zo lang als nodig op je. 🌱 toont de kans om het zaad bij de oogst terug te krijgen, vastgelegd als je plant. Andere zaden komen van verzameltochten: al je Diglings kunnen er een meebrengen.', cr_where: 'Je hebt geen zaden. Laat een Digling grondstoffen verzamelen: soms brengt hij er een mee.', cr_diglings: '🥚 Mijn Diglings bekijken', cr_find: '🧭 Zaden zoeken', x_find: '🧭 Zoeken: {item}', spot_crop: '✕ Op dit perceel groeit een gewas', e_crop_gone: 'Dit gewas is er niet meer: weergave vernieuwd.', e_crop_here: 'Hier groeit al een gewas.', e_crop_changed: 'De gewassen zijn net aangepast: controleer voor je plant.', e_crop_paused: 'Deze plant is gepauzeerd.', e_crop_full: 'Dit gewas heeft genoeg water.', e_crop_ripe: 'Het is rijp: oogst het liever!', e_not_ripe: 'Het is nog niet rijp.', e_no_seed: 'Je hebt dit zaad niet.', e_no_water: 'Je hebt een emmer water nodig.', e_parcel_built: 'Er staat een gebouw op dit perceel.',
      // #172 — puits
      mg_closed: 'Magie is nu gesloten. Je mana blijft bewaard.', mg_spell: 'Spreuk: Aardbreuk', mg_spell_line: 'Tot {d} schade, hoogstens {p}% van het blok · {n} mana', mg_stock: 'Mana: {n} / {m}', mg_learn: 'De spreuk leren', mg_learnt: 'Spreuk geleerd! Je hebt mana nodig om ze te gebruiken.', mg_brew: 'Maken', mg_ask: '{n} mana maken voor {cost}? Duur: {t}.', mg_works: 'De mana verzamelt zich: {t}', mg_ready: 'Mana klaar!', mg_take: '{n} mana ophalen', mg_got: '+{n} mana!', mg_full: 'Te weinig plaats in je voorraad: gebruik eerst een spreuk.', mg_help: 'Eén portie tegelijk. Ze loopt door als je offline bent en wacht daarna onbeperkt op je. De spreuk gebruiken: Dig-scherm, knop ✨ naast het blok, en teken het symbool. Eén spreuk per blok, {s} s opladen. Het blok telt niet meer als met de hand gedolven.', e_arcane_required: 'Bouw eerst je Arcanewerkplaats.', e_magic_known: 'Je kent deze spreuk al.', e_mana_busy: 'Er wordt al mana gemaakt. Er is niets aangerekend.', e_mana_full: 'Je manavoorraad is vol. Er is niets aangerekend.', e_mana_empty: 'Deze mana is al opgehaald.', e_mana_wait: 'De mana is nog niet klaar.',   // #263
      cp_open: 'Compostbak', cp_build: 'Een compostbak bouwen', cp_go_to: 'Naar de compostbak', cp_stock: 'In voorraad: {n} / {m}', cp_eff: '−{p}% van de resterende tijd van een gewas', cp_pick: 'Wat wil je composteren?', cp_go: 'Composteren', cp_confirm: '{cost} composteren? Duur: {t}.', cp_works: 'Composteren: {t}', cp_ready: 'Meststof klaar!', cp_take: 'Ophalen ×{n}', cp_got: '+{n} meststof!', cp_full: 'Je hebt al {m} meststof: gebruik er een op een gewas.', cp_use: '🌱 Meststof gebruiken', cp_help: 'Eén partij tegelijk. Ze loopt door terwijl je weg bent en wacht daarna zonder tijdslimiet. Meststof gaat op een begoten gewas dat groeit, en je kunt er meer geven: elke keer daalt de tijd die dan nog overblijft. Ze vervangt geen water en verandert de oogst en de zaadkans niet.', cp_closed: 'De compostbak is voorlopig gesloten.', cf_use: '🌱 Meststof ({n})', cf_ask: '1 meststof gebruiken? Resterende groeitijd: {a} → {b}. (−{g}).{at}', cf_ok: 'Gewonnen: {t}!', cf_on: '🌱 Meststof gebruikt: {n} · in totaal {p}% minder tijd', cf_next: 'Volgende meststof: −{g}.{at}', cf_at: ' Rijp rond {h}.', cf_make: '🌱 Meststof maken', cf_back: 'Je krijgt ook alle meststof terug.', e_crop_soon: 'Bijna rijp: meststof zou niets veranderen. Er is niets aangerekend.', e_crop_dry: 'Geef dit gewas eerst water. Er is niets aangerekend.', e_no_fertilizer: 'Je hebt geen meststof.', e_compost_changed: 'De meststof is net aangepast: kijk even na voor je ze gebruikt.', e_compost_busy: 'Er composteert al een partij. Er is niets aangerekend.', e_compost_empty: 'Deze partij is al opgehaald.', e_compost_wait: 'De compost is nog niet klaar.', e_compost_full: 'Je hebt al het maximum aan meststof. Er is niets aangerekend.', e_compost_required: 'Bouw eerst je compostbak.',
      wl_open: 'Waterput', wl_down_n: '{n} emmers vullen zich: {t}', wl_ready_n: '{n} emmers vol!', wl_lower_n: '{n} emmers laten zakken', wl_raise_n: 'Ophalen ×{n}', wl_up: '🪣 Emmers per keer:\u00a0{n}\u00a0→\u00a0{m}', wl_works: 'Je kunt de waterput tijdens de werken blijven gebruiken.', wl_build: 'Bouw een waterput', wl_go: 'Naar de waterput', wl_empty: 'De waterput is vrij', wl_down: 'De emmer vult zich: {t}', wl_ready: 'Emmer vol!', wl_lower: 'Emmer laten zakken', wl_raise: 'Emmer ophalen', wl_meta: '⏱ {t} · 💧 {n}', wl_stock: 'In voorraad: {n}', wl_ok_lower: 'Emmer neergelaten!', wl_paused: 'De waterput is gepauzeerd. Een emmer die al beneden is, kun je nog ophalen.', wl_closed: 'De waterput is voorlopig gesloten.', wl_crops: '🌱 Mijn gewassen water geven', wl_test: 'Gratis proef: testwater', wl_help_txt: 'Eén keer tegelijk, met één emmer per niveau van de waterput. Het vullen gaat door als je offline bent en het water wacht daarna zonder tijdslimiet. Haal het zelf op en geef je gewassen water.', e_well_gone: 'Deze waterput is er niet meer: weergave vernieuwd.', e_well_busy: 'Er is al een emmer beneden.', e_well_paused: 'De waterput is gepauzeerd.', e_well_empty: 'Deze emmer is al opgehaald: weergave vernieuwd.', e_well_wait: 'De emmer vult zich nog.',
      // #202 — Forge compacte et écran Fonte
      fg_up: '⬆️ Smederij verbeteren', fg_now: 'Nu', fg_lv: 'Niveau {n}', fg_time: 'Duur', fg_dmg: 'schade per slag', fg_can: 'verbetering mogelijk', fg_working: 'werk bezig', fg_ttl: '{mat}: niveau {n} smeden', fg_back: '← Smederij', fg_village: '🏘️ Terug naar het dorp', fg_smelt: 'Smelten', fg_smelt_sub: 'Maak staven van je erts', fy_power: 'Kracht', fy_yield: 'Opbrengst', fy_unit: 'per blok', fy_spec: 'Wat wil je verbeteren?', fy_go: 'Verbeteren tot niveau {n}', fy_ttl: '{mat}: opbrengst niveau {n}', fy_gain: 'Niveau {n}: {b} per met de hand gebroken blok', fy_work: 'Opbrengst niveau {n}: {t}', fy_busy: 'Er wordt al een opbrengst verbeterd: {mat}.', fy_ok: 'Verbetering gestart!', fy_max: 'Hoogste niveau: {b} per blok.', fy_help: 'Opbrengst: elk blok dat je met de hand breekt, geeft iets meer van dit materiaal. Tienden tellen op: 10 blokken van 1,1 geven 11. Auto-Dig alleen, bommen, runen en Woededranken geven altijd 1.', fg_dot: 'Groene stip: je hebt alles om dit materiaal te verbeteren.', sm_ttl: '{n} × {item} smelten',
      // #181 — fonte de la Forge
      sm_out: 'Klaar: {n} / {m}', sm_batch: 'Lading: {n} / {m} staven klaar', sm_full: 'Voorraad vol: haal je staven op om verder te smelten.', sm_wait: 'Voorraad vol: deze lading begint zodra je je staven ophaalt.', sm_each: '{t} per staaf', sm_total: '{t} voor de lading', fo_eff: '{n} staven op voorraad, {t} per staaf', fo_place: '🔥 Je Gieterij plaatsen (gratis)', fo_note: 'Intussen smelt je hier gewoon verder, er gaat niets verloren.', fo_free: '🎁 Gratis bij je Smederij', fo_go: '🔥 Naar de Gieterij', fo_build: '🔨 De Gieterij bouwen',
      sm_stock: 'Inventaris: {n}', sm_go: '🔥 Smelt ×{n}', sm_max: 'Max', sm_minus: 'Eén minder', sm_plus: 'Eén meer', sm_gives: '{n} × {item}', sm_works: 'Volgende staaf: {t}', sm_ready: 'Staven klaar!', sm_collect: 'Ophalen ×{n}', sm_paused: 'Dit recept is gepauzeerd. Een betaalde lading loopt door en kun je gewoon ophalen.', sm_help_txt: 'Eén lading per lijn, vooraf betaald; één lijn meer per niveau van de Gieterij. De staven komen er één voor één uit, ook offline, en wachten onbeperkt op je. Voorraad vol: het smelten stopt zonder verlies en gaat verder zodra je ophaalt. Staven kun je niet delven of verkopen.', sm_test: 'Gratis proef: testerts en teststaven, je inventaris verandert niet', sm_real: '×{s} (in het echt: {t} per staaf)', e_smelt_busy: 'De oven is al bezig.', e_smelt_empty: 'Staven al opgehaald: weergave vernieuwd.', e_smelt_wait: 'Nog geen staaf klaar.',
      // #182 — atelier d'artisanat (clés des coffres de la mine)
      // #180 — Forge v3 de recette
      ft_tab: 'Proef', ft_real: '⛏️ Echt', ft_note: 'Gratis proef: testvoorraad, je verliest en wint niets echts.', ft_pick: 'Kies een materiaal', ft_lv: 'Testniveau {n} / {m}', ft_stones: 'Affiniteitsstenen: {n}', ft_next: 'Niveau {n}: +{d} schade per slag', ft_plan: 'Gepland in het echt, niet afgeschreven: {cost} · {t}', ft_go: '🔨 Smeed niveau {n}', ft_confirm: 'Testniveau {n} ({mat}) smeden met {cost} uit je testvoorraad? Duur: {t}.', ft_works: '🔥 Testniveau {n} over {t}', ft_ready: 'Niveau {n} is klaar!', ft_collect: 'Niveau {n} ophalen', ft_prev: 'Voorbeeld: +{d} schade per handmatige slag op {mat}, niet toegepast', ft_none: 'Nog geen testniveau', ft_refill: '🧪 Testmaterialen aanvullen', ft_okrefill: 'Testmaterialen aangevuld.', ft_need: 'Je hebt meer affiniteitsstenen nodig: start een bezwering in het Heiligdom.', ft_sanct: '💠 Naar het Heiligdom', ft_busy: 'De testsmederij werkt al aan: {mat}.', ft_bld: 'Testsmederij: niveau {n} / {m}', ft_up: 'Verbeteren naar niveau {n}', ft_help: 'Niveau 1 vraagt 1 affiniteitssteen, niveau 2 vraagt er 2, enzovoort tot 5. Het tabblad Echt toont je echte Smederij, met de huidige kosten en niveaus.', ft_speed: 'Proef ×{s} sneller', e_trial_empty: 'Dit niveau is al opgehaald.', e_trial_wait: 'Het smeedwerk is nog niet klaar.',
      up_ttl: 'Smederij verbeteren naar niveau {n}', up_gain_2: 'Ontgrendelt ongewone materialen', up_gain_3: 'Ontgrendelt zeldzame materialen', up_gain_4: 'Ontgrendelt epische materialen', up_gain_5: 'Ontgrendelt legendarische materialen', up_free: '🧪 Gratis proef: er wordt niets afgeschreven. Kosten gepland in het echt, vergeleken met je echte voorraad.', up_t_test: 'Testduur: {t}', up_t_real: 'Gepland in het echt: {t}', lv_test: 'Gratis proef: niv. {n}', lv_real: 'Echt: niv. {n}',
      // #183 — sanctuaire de lithomancie
      li_tier_eff: 'opent de {r} stenen', li_pick: 'Kies een steen', li_stock: 'Op voorraad: {n}', li_go: '✨ Start de bezwering ×{n}', li_confirm: 'De bezwering starten voor {n} × {item}? Kosten: {cost}. Duur: {t}.', li_works: 'Bezwering: {t}', li_ready: 'Stenen klaar!', li_collect: 'Ophalen ×{n}', li_paused: 'Deze steen is gepauzeerd.', li_more: '🔒 Te ontgrendelen ({n})', li_need: 'Niveau {n}', li_help_txt: 'De steenmeester maakt van enkele materialen en één ingrediënt een affiniteitssteen. Elk materiaal heeft zijn eigen steen: de ene vervangt nooit de andere. Je vindt ze niet in de mijn of de winkel, alleen hier. Eén bezwering tegelijk; ze loopt door terwijl je weg bent en de stenen blijven zonder tijdslimiet op je wachten.', li_test: 'Gratis proef: testmaterialen en -stenen', li_off: 'Het heiligdom opent binnenkort.', li_free: 'Gratis proef: gratis, sneller niveau (gepland: {cost})', e_incant_busy: 'Er loopt al een bezwering. Er is niets aangerekend.', e_incant_empty: 'Deze stenen zijn al opgehaald.', e_incant_wait: 'De bezwering is nog niet klaar.', e_stone_locked: 'Verbeter je heiligdom voor deze steen. Er is niets aangerekend.', e_sanctuary_required: 'Bouw eerst je Heiligdom.',
      fm_eff: '+{n} punten zaadkans', fm_now: 'Kans om het zaad bij de oogst terug te krijgen', fm_next: 'niv. {n}', fm_row: '{item}: {p}%', fm_row_next: '{item}: {p}%, daarna {q}% op niveau {n}', fm_crops: 'Mijn gewassen', fm_max: 'maximum', fm_off: 'De Boerderij staat op pauze: je niveau blijft bewaard.', fm_help: 'De Boerderij voegt {b} punten toe aan de startkans van elke plant, tot haar maximum (tarwe: start op {s}%, hoogstens {c}%). Eén trekking per oogst, hoogstens één zaad. De kans ligt vast wanneer je plant: een gewas dat al groeit, houdt de zijne. De Boerderij verandert niets aan de oogst, het water of de duur. Tijdens werken blijft je huidige niveau tellen.',
      tn_off: 'Het trainingskamp opent binnenkort.', tn_site: 'In aanbouw: {t}', tn_pick: 'Kies een Digling', tn_none: 'Je hebt een uitgekomen Digling nodig om het te gebruiken.', tn_lvl: 'Niveau {l}', tn_max: 'Hoogste niveau', tn_xp: '{a} / {b} XP', tn_next: 'Niveau {l}: {b} per verzameltocht', tn_prog: 'Kies een sessie', tn_gain: '+{n} XP', tn_after: 'Daarna: niveau {l}, {a} / {b} XP', tn_after_max: 'Daarna: hoogste niveau', tn_go: 'Trainen', tn_confirm: '{name} trainen: {t}, {cost}, +{n} XP? Hij kan ondertussen niet vertrekken.', tn_works: 'Traint: {t}', tn_ready: 'Sessie afgelopen!', tn_collect: '+{n} XP ophalen', tn_stop: 'Stoppen', tn_stop_ask: 'De sessie stoppen? De XP is verloren en je krijgt de munten niet terug.', tn_up: 'Niveau {l} bereikt!', tn_away: 'Nu op pad: kom terug als hij er weer is.', tn_paused: 'Deze sessie is gepauzeerd.', tn_help: 'Je Diglings krijgen XP als ze terugkomen van een verzameltocht en door hier te trainen, één per plek; één plek meer per niveau van het kamp. De training gaat door terwijl je niet speelt en de XP wacht zonder tijdslimiet op je. Tijdens een sessie kan je Digling niet gaan verzamelen of op ontdekking gaan, maar zijn uithouding herstelt wel. Een niveau blijft voor altijd.', e_train_required: 'Bouw eerst je trainingskamp.', e_train_site: 'Het kamp is nog in aanbouw.', e_train_busy: 'Het kamp is al bezet. Er is niets aangerekend.', e_train_max: 'Deze Digling heeft het hoogste niveau.', e_train_away: 'Deze Digling is elders bezig. Er is niets aangerekend.', e_train_empty: 'Deze sessie is al voorbij.', e_train_wait: 'De sessie is nog niet afgelopen.', e_train_ready: 'De sessie is afgelopen: haal de XP op.',
      mq_off: 'De Leerbewerkerij opent binnenkort.', mq_pick: 'Kies een tas om te maken', mq_small: 'Klein', mq_large: 'Groot', mq_need: '🔒 Leerbewerkerij niveau {n}', e_leather_locked: 'Verbeter je Leerbewerkerij voor dit model. Er is niets aangerekend.', mq_ready: 'Je tas is klaar!', mq_go: 'Maken', mq_collect: 'Tas ophalen', mq_paused: 'Dit recept is gepauzeerd.', mq_wear: '🎒 Een Digling uitrusten', mq_find: '🌲 Een Digling erop uitsturen', mq_help: 'Elke Digling kan twee verschillende tassen dragen: kies ze op zijn fiche, tabblad Uitrusting, voor hij vertrekt. Ze slijten niet en je kunt ze aan een ander geven zodra hij terug is. Een tas voegt haar bonus alleen toe als de grondstof gevonden is, en maakt de verzameltocht iets langer. Twee tassen verbeteren nooit dezelfde grondstof.', e_leather_busy: 'De werkplaats is al bezig. Er is niets aangerekend.', e_leather_empty: 'Deze tas is al opgehaald.', e_leather_wait: 'De tas is nog niet klaar.', e_leather_required: 'Bouw eerst je Leerbewerkerij.',
      ky_need: '🔒 Werkplaats niveau {n}', ky_tier_eff: 'ontgrendelt: {k}', ky_smelt: '🔥 Staven smelten', e_key_locked: 'Verbeter je werkplaats voor deze sleutel. Er is niets aangerekend.', ky_opens: 'Opent: {chest}', ky_owned: 'Je hebt er {n}', ky_go: '🗝️ Maak ×{n}', ky_confirm: '{n} × {item} maken voor {cost}? Duur: {t}.', ky_works: 'Aan het maken: {t}', ky_ready: 'Sleutels klaar!', ky_collect: 'Ophalen ×{n}', ky_paused: 'Deze sleutel is gepauzeerd.', ky_pick: 'Kies wat je maakt', ky_help_txt: 'Verschijnt er een kist in de mijn, tik dan op de sleutelknop naast het blok: haar sleutel opent ze in één keer. Je krijgt precies wat je ook door breken had gekregen. Een kist die je met een sleutel opent, telt niet mee voor de ranglijst en geeft geen ei. Verbeter de werkplaats om de andere sleutels te ontgrendelen. Eén lading tegelijk, hoogstens {m} sleutels van elk type. Je sleutels blijven van jou, seizoen na seizoen.', ky_test: 'Gratis proef: testingrediënten en -sleutels, kist gaat niet echt open', ky_off: 'De werkplaats opent binnenkort.', e_key_busy: 'De werkplaats is al bezig. Er is niets aangerekend.', e_key_empty: 'Deze partij is al opgehaald.', e_key_wait: 'De sleutels zijn nog niet klaar.', e_key_full: 'Je hebt al het maximum van deze sleutels. Er is niets aangerekend.', e_craft_required: 'Bouw eerst je Ambachtswerkplaats.',
    },
    es: {
      mon_title: 'Monumentos', mon_todo: 'Monumentos: hay algo que hacer', mon_stow: 'Guardar', mon_stow_ask: '¿Guardar {name}? Sigue siendo tuyo, pero su bono se detiene hasta que lo coloques de nuevo.', ok_mon: '{name} está colocado: ¡bono activo!', ok_stow: '{name} está guardado.', mon_here: 'Colocar aquí', mon_free: 'Gratis', mon_bonus: '{b} {m} por bloque roto a mano', e_already_placed: 'Este monumento ya está colocado.',
      inc_run: '{n}: incubación {p} %', inc_wait: '{n}: {p} %, tu huevo te necesita', inc_ready: '{n}: huevo listo para eclosionar', inc_eggs: '{n} huevos', inc_slots: '{n} huevos a la vez',
      nav: 'Aldea', title: '🏡 Mi aldea', back: 'Volver', loading: 'Cargando…', load_err: 'No se pudo cargar tu aldea.', retry: 'Reintentar',
      sandbox: 'Avance: aldea de PRUEBA (stock de prueba; no se gastan monedas, gemas ni fragmentos).',
      acq_title: 'Tu futuro terreno', acq_intro: 'Compra tu primer terreno para fundar tu aldea. Es tuyo para siempre, de una temporada a otra.',
      acq_steps: '① Comprar el terreno · ② Construir tu casa · ③ Ampliar tu aldea',
      recipe: 'Necesitas', progress: 'Progreso: {p} %', missing: 'faltan {n}', buy_land: 'Comprar el terreno',
      missing_hint: 'Todavía te faltan recursos: ¡sigue cavando!',
      coins_note: 'Las monedas vienen de la temporada actual; los materiales, de tu inventario permanente.',
      confirm_land: '¿Comprar tu terreno por {cost}?', confirm: 'Confirmar', cancel: 'Cancelar', sending: 'Enviando…',
      r_coins: 'monedas', r_gems: 'gemas', r_fragments: 'fragmentos',
      house_banner: 'Construye tu casa principal en tu terreno para desbloquear el resto.', build_house: '🏠 Construir la casa',
      build: '🔨 Construir', catalog_title: 'Construir', soon: 'Próximamente', built_n: '{n}/{m} construidos', built_u: '{n} construidos',
      // #212 — page « Bâtiments » : construire / améliorer
      bp_title: 'Edificios', bp_build: 'Construir', bp_up: 'Mejorar', bp_can: 'Listo para construir', bp_can_up: 'Listo para mejorar', bp_later: 'Función por venir', bp_free: 'Gratis, nada que pagar', bp_none: 'No hay nada más que construir aquí por ahora.', bp_none_up: 'No hay mejoras disponibles por ahora.', bp_lv: 'Niv. {a} → {b}', bp_busy: 'Hay otra obra en curso',
      cat_tabs: 'Categorías', cat_village: 'Aldea', cat_eggs: 'Incubación', cat_craft: 'Artesanía', cat_crops: 'Cultivos', cat_deco: 'Decoración', no_room: 'Falta espacio', no_room_tip: '¿No hay espacio suficiente? Amplía tu aldea o mueve un edificio (pulsación larga en el mapa).', no_room_go: 'Ampliar la aldea', lack_res: 'Faltan recursos', instant: '⏱ Inmediato', e_unavailable: 'Este edificio ya no está disponible: no se ha cobrado nada.', e_max_count: 'Ya tienes el máximo de este edificio: no se ha cobrado nada.',
      close: 'Cerrar',
      place_title: 'Colocar: {name}', place_hint: 'Arrastra el edificio, toca una casilla o usa las flechas.',
      move_title: 'Mover: {name}', move_hint: 'Elige el nuevo sitio y confirma. Mover es gratis.',
      spot_ok: '✓ Sitio libre', spot_collision: '✕ Ocupado por otro edificio', spot_not_owned: '✕ Fuera de tu terreno',
      spot_house: '✕ La casa se queda en tu primera parcela', spot_out: '✕ Fuera del mapa', spot_bad: '✕ No se puede colocar aquí',
      confirm_build: 'Construir aquí', confirm_move: 'Mover aquí',
      left: 'Izquierda', up: 'Arriba', down: 'Abajo', right: 'Derecha',
      zoom_in: 'Acercar', zoom_out: 'Alejar', recenter: 'Centrar en mi terreno', overview: 'Vista general',
      parcel_title: 'Parcela en venta', parcel_locked: 'Parcela bloqueada', parcel_far: 'Compra antes una parcela vecina.',
      parcel_house: 'Construye antes tu casa.', parcel_max: 'Número máximo de parcelas alcanzado.', buy_parcel: 'Comprar esta parcela',
      confirm_parcel: '¿Comprar esta parcela por {cost}?', parcel_owned: 'Tu parcela n.º {i}', parcel_size: '{s}×{s} casillas',
      bld_move: '↔️ Mover', bld_built: 'Construido el {d}',
      ok_land: '¡Terreno comprado! Ahora construye tu casa.', ok_house: '¡Casa construida! Tu aldea puede crecer.', ok_build: '¡{name} construido!',
      ok_move: 'Edificio movido.', ok_parcel: '¡Nueva parcela comprada!', ok_test: '(PRUEBA: no se gasta nada)',
      old_plot: 'Antigua parcela decorativa retirada{list}. Para cultivar, siembra en un terreno libre.', old_plot_back: ' ({l} devueltos)',
      e_missing: 'Te faltan recursos.', e_stale: 'Tu aldea cambió en otro dispositivo: vista actualizada.',
      e_rate: 'Demasiadas acciones seguidas: vuelve a intentarlo en {s} s.', e_net: 'Red no disponible: vuelve a intentarlo, nada se cobrará dos veces.', e_generic: 'Acción imposible: {msg}', e_no_save: 'Juega antes algunos bloques para tener una partida guardada.',
      summary: '{p} parcela(s) · {b} edificio(s)', map_aria: 'Mapa de tu aldea. Flechas: moverse; + y −: zoom; Intro: elegir.',
      test_cur: 'PRUEBA: {cost} no gastados',
      scr_back_house: '← Casa', scr_back: '← Aldea', scr_level: 'Nivel {n}', scr_level_max: 'Nivel {n} / {m}', scr_move: '↔️ Mover en el mapa',
      scr_works: '🚧 Obras en curso: nivel {n} en {t}', scr_works_done: '✅ Obras terminadas: actualizando…',
      scr_next: 'Siguiente nivel: {n}', scr_duration: 'Duración de las obras: {t}', scr_instant: 'Inmediato', scr_later: 'Niveles siguientes', scr_later_row: 'Nivel {n}: {c} monedas, {t}',
      scr_upgrade: '⬆️ Mejorar al nivel {n}', confirm_upgrade: '¿Iniciar las obras del nivel {n} por {cost}?',
      scr_max: 'Nivel máximo alcanzado.', scr_slots: 'Hay otra obra en curso: espera a que termine.',
      scr_offline: 'Las obras siguen aunque salgas del juego.',
      scr_house_ext: 'Ampliaciones: {n} / {m}', scr_house_ext_free: 'Ampliaciones: {n} (sin límite por ahora)',
      scr_house_soon: 'Mejoras de la casa: próximamente.', scr_eff_ext: 'hasta {n} ampliación(es)',
      scr_table: 'Progresión', scr_table_row: 'Niv. {l}: {e}', scr_kept: 'Las parcelas que ya compraste siguen siendo tuyas.',
      scr_no_effect: 'Este edificio aún no tiene efecto en el juego.',
      al_kind: 'Receta', al_classic: 'Clásica', al_natural: 'Natural', al_grown: 'Cultivada',   // #188, #240
      // #241 — verger
      or_title: 'Huerto de frutales', or_prep: '🌳 Preparar un huerto de frutales', or_prep_txt: 'Un árbol o un arbusto se quedará aquí y dará frutos una y otra vez.', or_prep_go: 'Preparar el terreno', or_prep_ask: '¿Preparar este terreno por {cost}? Duración: {t}.', or_preparing: 'Preparación: {t}', or_ready: 'Terreno listo para plantar', or_pick: 'Elige una semilla de frutal', or_sown: 'Riega para que empiece a crecer', or_thirsty: 'Tiene sed: riégalo', or_growing: 'Crecimiento: {t}', or_fruiting: 'Frutos creciendo: {t}', or_ripe: '¡Frutos maduros!', or_harvest: '🧺 Cosechar los frutos', or_got: '+{n} {item}', or_stay: 'Se queda en su sitio: crecen nuevos frutos.', or_remove: 'Quitar el frutal', or_remove_ask: '¿Quitar «{item}» para siempre? Se pierden la planta y la preparación del terreno, y la semilla no se devuelve. El terreno sigue siendo tuyo.', or_remove_ask0: '¿Quitar este huerto? Se pierde la preparación y no se devuelve nada. El terreno sigue siendo tuyo.', or_removed: 'Terreno libre.', or_bush: 'Arbusto', or_tree: 'Árbol', or_meta: '⏱\u00a0{t} · 💧\u00a0{w} · luego {q} cada {f}', or_plant_ask: '¿Plantar «{item}» aquí? Se usa la semilla. La planta se quedará en esta parcela.', or_planted: '{item}: ¡plantado!', or_noseed: 'Aún no tienes semillas de frutal. Puedes encontrarlas picando a mano, a partir de {m} m: {p} % de probabilidad por bloque normal.', or_noseed0: 'Aún no tienes semillas de frutal.', or_have: 'Semillas: {l}', or_cycles: 'Cosechas: {n}', or_open: '🌳 Mis frutales', or_closed: 'El huerto de frutales está cerrado por ahora. No se pierde nada.', or_fert: 'Abono usado: −{p} %', or_help: 'Una planta por parcela, para siempre. Necesita agua para crecer y nunca más después. Un solo lote de frutos a la vez: ya maduro, te espera sin límite de tiempo, y el siguiente empieza cuando cosechas. Un abono como máximo, mientras crece.', e_orchard_gone: 'Este huerto ha cambiado: vista actualizada.', e_orchard_here: 'Ya hay un frutal aquí. No se ha cobrado nada.', e_orchard_wait: 'El terreno aún no está listo.', e_orchard_changed: 'El huerto se acaba de ajustar: revisa antes de confirmar.', e_orchard_fed: 'Ya recibió su abono.', e_orchard_grown: 'El abono solo sirve mientras crece.', od_kicker: '🌱 ¡Descubrimiento!', od_title: '¡Has descubierto una semilla de {of}!', od_story: 'Plántala en un terreno preparado de tu aldea: dará frutos con regularidad.', od_from: 'Picando · {b}{d} m', od_from0: 'Picando · {b}hacia los {d} m', od_note: 'Te espera en tu inventario.', od_note0: 'Te espera en tu inventario. Necesitarás una aldea con su casa y una parcela libre.', od_ok: 'Continuar', od_go: 'Preparar un huerto', od_go0: 'Ver mi aldea', od_log: 'Encontrado: {item} ({b}{d} m)', od_of_eclatier: 'destellero', od_of_nebelis: 'nebelis', al_orchard: 'Del huerto', spot_orchard: '✕ Un huerto de frutales ocupa esta parcela',
      cr_more: 'Otras semillas ({n})', cr_use: 'Sirve para: {l}', cr_use_compost: 'abono', cr_use_catalyst: 'catalizador', cr_use_rage: 'poción de Furia', cr_use_leather: 'zurrones',   // #240
      al_owned: 'En reserva: {n}', al_minus: 'Uno menos', al_plus: 'Uno más', al_go: 'Fabricar ×{n}', al_off: 'Fabricación en pausa. Tu reserva se conserva.', al_paused: 'En pausa',
      al_confirm: '¿Fabricar {n} × {item} (−{m} min cada uno) por {cost}?', al_ok: '¡Listo: {n} × {item}!',
      al_use: 'Úsalos en la pantalla de tu incubadora, con un huevo caliente y acariciado.', al_help: '¿Cómo funciona?',
      po_tab_cat: 'Catalizadores', po_tab: 'Pociones', po_tabs: '¿Qué preparar?', po_pick: 'Elige una poción', po_eff: '🔥 {s} s de Furia · en reserva: {n}', po_eff_force: '💪 +{x} de daño por golpe, {s} s · en reserva: {n}', po_eff_dex: '🪶 {s} s sin gastar el pico · en reserva: {n}', po_depth: 'Podrás prepararla cuando hayas llegado a {m} m.', e_potion_depth: 'Baja más para preparar esta poción. No se ha cobrado nada.', po_go: 'Preparar ×{n}', po_confirm: '¿Preparar {n} × {item} por {cost}? Duración: {t}.', po_works: 'En preparación: {t}', po_ready: '¡Poción lista!', po_collect: 'Recoger ×{n}', po_full: 'Ya tienes {m} pociones de este tipo: bebe una.', po_today: 'Ya preparaste tus {m} pociones de hoy. ¡Vuelve mañana!', po_crops: 'Mis cultivos', po_find: '🌲 Enviar un Digling a buscar', po_grow: '🌱 Abrir mis cultivos',
      po_help: 'Bebe tu poción en la pantalla Dig. Fuerza: cada golpe hace más daño, salvo si tu pico está desafilado. Destreza: tus golpes no gastan la reserva del pico. Furia: mantén pulsado un bloque 3 s para destruirlo. Esos bloques cuentan para la clasificación, pero nunca dan un huevo fósil. Un lote a la vez, y sigue cuando no juegas. Como máximo {m} pociones de cada tipo y {d} al día. Los colmillos y cuernos vienen de las recolecciones de un Digling carnívoro, el trigo de tus cultivos. Las pociones no se compran.',
      e_potion_busy: 'Ya hay una poción en preparación. No se ha cobrado nada.', e_potion_empty: 'Este lote ya se recogió.', e_potion_wait: 'La poción aún no está lista.', e_potion_full: 'Ya tienes el máximo de esta poción. No se ha cobrado nada.', e_potion_daily: 'Has alcanzado el máximo de pociones de hoy. No se ha cobrado nada.',
      al_help_txt: 'Un catalizador quita una sola vez parte del tiempo de incubación restante. El coste sigue exactamente los minutos ganados: un frasco grande no sale más a cuenta. Tu reserva es tuya de una temporada a otra. Nada es obligatorio: todos los huevos eclosionan también sin catalizador.',
      e_recipe_changed: 'La receta acaba de cambiar: comprueba el nuevo coste. No se ha cobrado nada.', e_recipe_off: 'Esta receta está en pausa. No se ha cobrado nada.', e_alchemy_required: 'Construye primero tu Taller de alquimia.',
      scr_lvl_badge: 'Niv. {n}', scr_sec_up: 'Mejora', scr_up_soon: 'Nivel {n} — próximamente', scr_up_soon_txt: 'El coste y la duración se anunciarán cuando se abran las mejoras.', scr_unlocks: 'Desbloquea: {e}', eff_ring: 'nuevas parcelas', house_grow: 'Mejora tu casa para ampliar tu aldea.', go_mine: 'Ir a la mina', parcel_need_lvl: 'Mejora tu casa al nivel {n} para desbloquear esta parcela.', parcel_need_work: 'Tu casa está subiendo al nivel {n}: esta parcela se desbloqueará al terminar las obras.', parcel_need_near: 'También necesitarás una parcela vecina.', parcel_future: 'Esta parcela estará disponible con una futura mejora de la casa.', parcel_go_up: '⬆️ Mejorar la casa', parcel_go_see: '🏠 Ver la casa', e_forge_busy: 'La forja ya está trabajando: espera a que termine el trabajo actual.', e_forge_required: 'Construye primero tu taller de fundición o tu Forja.', f_intro: 'Refuerza tu pico para un material: cada nivel añade daño a tus golpes manuales sobre ese material.', f_rules: 'Solo golpes manuales · no el Auto-Dig · no con el pico desafilado.', f_lv: 'Niv. {n} / {m}', f_next: 'Nivel {n}: +{d} de daño por golpe', f_go: '🔨 Forjar el nivel {n}', f_works: '🔥 Forjando: nivel {n} en {t}', f_busy: 'La forja ya trabaja en: {mat}.', f_max: 'Nivel máximo alcanzado.', f_soon: 'Mejoras de la forja: próximamente.', ok_forge: '¡La forja está trabajando!', f_tier_eff: 'abre materiales: {r}', f_locked: '🔒 Forja de nivel {n}', f_locked_none: '🔒 Aún no abierto', rar_commun: 'comunes', rar_peu_commun: 'poco comunes', rar_rare: 'raras', rar_epique: 'épicas', rar_legendaire: 'legendarias', r1_commun: 'Común', r1_peu_commun: 'Poco común', r1_rare: 'Raro', r1_epique: 'Épico', r1_legendaire: 'Legendario', e_forge_tier: 'Mejora primero tu forja para abrir este material.',
      parcel_house_lvl: 'Mejora tu casa al nivel {n} para comprar más parcelas ({e}/{m} ampliaciones).',
      parcel_house_lvl_max: 'Tu casa permite {m} ampliación(es): ya las tienes.',
      // #199 — aménagement d'une parcelle, planches
      pw_go: 'Acondicionar esta parcela', pw_time: '⏱ Obras: {t}', pw_confirm: '¿Empezar las obras por {cost}? Duración: {t}. Una vez empezadas, no se pueden cancelar.', pw_ok: '¡Obras en marcha!', pw_title: 'Parcela en obras', pw_left: 'Lista en {t}', pw_note: 'Podrás construir o plantar aquí al terminar. Las obras siguen aunque no juegues.', pw_count: 'Parcelas en obras: {n}/{m}', pw_full: 'Todos los puestos de obra están ocupados ({n}/{m}).', pw_full_up: 'Mejora tu casa al nivel {n} para hacer {n} ampliaciones a la vez, o espera a que termine una.', pw_full_wait: 'Espera a que termine una para empezar esta.', pw_full_soon: 'Tu casa pasa al nivel {n}: se abrirá un puesto al terminar sus obras.', land_n: '📐 Parcelas: {n} de {m}', land_up: '📐 Parcelas posibles:\u00a0{n}\u00a0→\u00a0{m}', land_works: ' (+{r} en obras)', pw_slots: '🚧 Ampliaciones a la vez: {n}', pw_slots_up: '🚧 Ampliaciones a la vez:\u00a0{n}\u00a0→\u00a0{m}', e_parcel_works_full: 'Todos los puestos de obra están ocupados. No se ha cobrado nada.', pw_near: 'La parcela vecina está en obras: esta se abrirá después.', pw_done_n: '¡Tus nuevas parcelas están listas!', pw_done: '¡Tu nueva parcela está lista!', pw_swap: 'Ahora no puedes fabricar esto ({items}): lo sustituyen materiales en bruto.', pw_forge: '🔨 Construir la Forja', pw_make: 'Fabricar', pw_build: 'Construir', pw_plank: '🪵 Fabricar tablones', pw_craft: '🔨 Construir el Taller de artesanía', pw_wood: '🌲 Enviar un Digling a por madera', pl_use: 'Para ampliar tu aldea', pl_go: '🪵 Fabricar ×{n}', pl_ready: '¡Tablones listos!', e_parcel_busy: 'Esta parcela ya está en obras.',
      ok_upgrade: '¡Obras iniciadas!', ok_upgrade_now: '¡Edificio mejorado!',
      e_house_level: 'Mejora primero tu casa para comprar más parcelas.', e_busy: 'Ya hay obras en curso.',
      e_works_full: 'Hay otra obra en curso.', e_max_level: 'Nivel máximo alcanzado.', e_levels_off: 'Las mejoras aún no están abiertas.',
      // #171 — cultures (recette)
      cr_field: 'Campo vacío', cr_field_wait: 'Esperando una semilla', cr_clear: 'Liberar el terreno', cr_clear_ask: '¿Quitar este campo? Podrás construir en el terreno. Sigue siendo tuyo: no se cobra ni se devuelve nada.', cr_ok_clear: 'Terreno libre: ya puedes construir.', spot_field: '✕ Un campo vacío ocupa este terreno: tócalo para liberarlo', e_field_gone: 'Este terreno ya está libre.', no_room_field: 'También puedes liberar un campo vacío: tócalo en el mapa.', cr_open: '🌱 Cultivos', cr_title: 'Mis cultivos', cr_sandbox: 'Prueba gratuita: semillas, agua y cosechas de prueba', cr_free: '{n} parcela(s) libre(s)', cr_none: 'Ningún cultivo. Toca una parcela sin edificio para plantar.', cr_full: 'No quedan parcelas libres: mueve un edificio o amplía tu terreno.', cr_choose: 'Elige una semilla', cr_plant: 'Plantar', cr_confirm: '¿Plantar «{item}» en esta parcela? {p} % de probabilidad de recuperar la semilla al cosechar.', cr_seed_pct: '🌱 {p} % de probabilidad de recuperar la semilla', cr_seed_got: '+1 {item}', cr_seed_none: 'Esta vez no hay semilla.', cr_run: '🌱 {n} / {m} regresos sin semilla: garantizada en el regreso {m}.', cr_run_next: '🌱 Próxima recolección: semilla común garantizada al volver.', cr_where_pct: '🧭 Hasta {p} % de probabilidad por salida según el lugar, y luego hasta +{m} puntos según su nivel.', cr_where_pct0: '🧭 Hasta {p} % de probabilidad por salida según el lugar.', cr_meta: '⏱\u00a0{t} · 💧\u00a0{w} · 🧺\u00a0{a}–{b} · 🌱\u00a0{p}\u00a0%', cr_real: '×{s} (tiempo real: {t})', cr_built: 'Un edificio ocupa esta parcela.', cr_covered: 'bajo un edificio', cr_soon: 'Cultivo más adelante', cr_paused: 'En pausa', cr_noseed: 'Sin semilla', cr_sown: 'Riega para que empiece a crecer', cr_growing: 'Creciendo: {t}', cr_thirsty: 'En pausa: le falta agua', cr_ripe: '¡Cosecha lista!', cr_next_water: 'Próximo cubo en {t}', cr_water: '💧 Regar ({n})', cr_water_n: 'Agua: {a} / {b}', cr_harvest: '🧺 Cosechar', cr_uproot: 'Desenterrar', cr_uproot_confirm: '¿Desenterrar este cultivo? Recuperas la semilla y el agua, pero pierdes el tiempo de crecimiento.', cr_ok_plant: '{item}: ¡listo, plantado!', cr_ok_water: '¡Regado!', cr_ok_harvest: '+{n} {item}', cr_ok_uproot: 'Cultivo desenterrado, semilla devuelta. El campo sigue ahí.', cr_help: '¿Cómo funciona?', cr_help_txt: 'Un cultivo ocupa una parcela entera sin edificios. Tras la cosecha, el campo queda listo para la próxima semilla, o puedes liberarlo. Crece aunque no estés conectado. Sin agua, espera: nunca muere. Una vez maduro, te espera todo el tiempo necesario. 🌱 indica la probabilidad de recuperar la semilla al cosechar, fijada al plantar. Las demás semillas vienen de las recolecciones: todos tus Diglings pueden traerlas.', cr_where: 'No tienes semillas. Envía un Digling a recolectar recursos: a veces trae una.', cr_diglings: '🥚 Ver mis Diglings', cr_find: '🧭 Buscar semillas', x_find: '🧭 Buscar: {item}', spot_crop: '✕ Un cultivo ocupa esta parcela', e_crop_gone: 'Este cultivo ya no está: vista actualizada.', e_crop_here: 'Ya crece un cultivo aquí.', e_crop_changed: 'Los cultivos se acaban de ajustar: comprueba antes de plantar.', e_crop_paused: 'Esta planta está en pausa.', e_crop_full: 'Este cultivo tiene agua suficiente.', e_crop_ripe: 'Está maduro: ¡mejor cosecha!', e_not_ripe: 'Todavía no está maduro.', e_no_seed: 'No tienes esta semilla.', e_no_water: 'Necesitas un cubo de agua.', e_parcel_built: 'Un edificio ocupa esta parcela.',
      // #172 — puits
      mg_closed: 'La magia está cerrada por ahora. Tu maná se conserva.', mg_spell: 'Hechizo: Brecha telúrica', mg_spell_line: 'Hasta {d} de daño, como mucho el {p} % del bloque · {n} de maná', mg_stock: 'Maná: {n} / {m}', mg_learn: 'Aprender el hechizo', mg_learnt: '¡Hechizo aprendido! Necesitas maná para lanzarlo.', mg_brew: 'Fabricar', mg_ask: '¿Fabricar {n} de maná por {cost}? Duración: {t}.', mg_works: 'El maná se concentra: {t}', mg_ready: '¡Maná listo!', mg_take: 'Recoger {n} de maná', mg_got: '¡+{n} de maná!', mg_full: 'No queda sitio en tu reserva: lanza antes un hechizo.', mg_help: 'Un lote a la vez. Avanza aunque no estés conectado y luego te espera sin límite de tiempo. Para lanzar el hechizo: pantalla Dig, botón ✨ junto al bloque, y traza el símbolo. Un hechizo por bloque, {s} s de recarga. El bloque ya no cuenta como minado a mano.', e_arcane_required: 'Construye antes tu Taller arcano.', e_magic_known: 'Ya conoces este hechizo.', e_mana_busy: 'Ya se está fabricando maná. No se ha cobrado nada.', e_mana_full: 'Tu reserva de maná está llena. No se ha cobrado nada.', e_mana_empty: 'Este maná ya se ha recogido.', e_mana_wait: 'El maná aún no está listo.',   // #263
      cp_open: 'Compostera', cp_build: 'Construir una compostera', cp_go_to: 'Ir a la compostera', cp_stock: 'En reserva: {n} / {m}', cp_eff: '−{p} % del tiempo restante de un cultivo', cp_pick: '¿Qué compostar?', cp_go: 'Compostar', cp_confirm: '¿Compostar {cost}? Duración: {t}.', cp_works: 'Compostando: {t}', cp_ready: '¡Abono listo!', cp_take: 'Recoger ×{n}', cp_got: '¡+{n} de abono!', cp_full: 'Ya tienes {m} de abono: usa uno en un cultivo.', cp_use: '🌱 Usar abono', cp_help: 'Un lote a la vez. Avanza aunque no estés y luego te espera sin límite de tiempo. El abono se pone en un cultivo regado que está creciendo, y puedes poner más: cada uno reduce el tiempo que queda en ese momento. No sustituye al agua ni cambia la cosecha ni la probabilidad de semilla.', cp_closed: 'La compostera está cerrada por ahora.', cf_use: '🌱 Abono ({n})', cf_ask: '¿Usar 1 de abono? Tiempo de crecimiento restante: {a} → {b}. (−{g}).{at}', cf_ok: '¡Ganado: {t}!', cf_on: '🌱 Abonos puestos: {n} · {p} % menos de tiempo en total', cf_next: 'Próximo abono: −{g}.{at}', cf_at: ' Maduro hacia las {h}.', cf_make: '🌱 Hacer abono', cf_back: 'También recuperarás todo el abono.', e_crop_soon: 'Casi maduro: el abono no cambiaría nada. No se ha cobrado nada.', e_crop_dry: 'Riega primero este cultivo. No se ha cobrado nada.', e_no_fertilizer: 'No tienes abono.', e_compost_changed: 'El abono se acaba de ajustar: compruébalo antes de usarlo.', e_compost_busy: 'Ya hay un lote compostando. No se ha cobrado nada.', e_compost_empty: 'Este lote ya se recogió.', e_compost_wait: 'El compost aún no está listo.', e_compost_full: 'Ya tienes el máximo de abono. No se ha cobrado nada.', e_compost_required: 'Construye primero tu compostera.',
      wl_open: 'Pozo', wl_down_n: '{n} cubos se están llenando: {t}', wl_ready_n: '¡{n} cubos llenos!', wl_lower_n: 'Bajar {n} cubos', wl_raise_n: 'Recoger ×{n}', wl_up: '🪣 Cubos por recogida:\u00a0{n}\u00a0→\u00a0{m}', wl_works: 'Puedes seguir usando el pozo durante las obras.', wl_build: 'Construir un pozo', wl_go: 'Ir al pozo', wl_empty: 'El pozo está libre', wl_down: 'El cubo se está llenando: {t}', wl_ready: '¡Cubo lleno!', wl_lower: 'Bajar el cubo', wl_raise: 'Subir el cubo', wl_meta: '⏱ {t} · 💧 {n}', wl_stock: 'En reserva: {n}', wl_ok_lower: '¡Cubo bajado!', wl_paused: 'El pozo está en pausa. Un cubo ya bajado todavía se puede subir.', wl_closed: 'El pozo está cerrado por ahora.', wl_crops: '🌱 Regar mis cultivos', wl_test: 'Prueba gratuita: agua de prueba', wl_help_txt: 'Una recogida a la vez, con un cubo por nivel del pozo. Avanza aunque no estés conectado y luego te espera sin límite de tiempo. Sube el agua tú mismo y riega tus cultivos.', e_well_gone: 'Este pozo ya no está: vista actualizada.', e_well_busy: 'Ya hay un cubo abajo.', e_well_paused: 'El pozo está en pausa.', e_well_empty: 'Este cubo ya se ha subido: vista actualizada.', e_well_wait: 'El cubo todavía se está llenando.',
      // #202 — Forge compacte et écran Fonte
      fg_up: '⬆️ Mejorar la Forja', fg_now: 'Ahora', fg_lv: 'Nivel {n}', fg_time: 'Duración', fg_dmg: 'de daño por golpe', fg_can: 'mejora posible', fg_working: 'trabajo en curso', fg_ttl: '{mat}: forjar el nivel {n}', fg_back: '← Forja', fg_village: '🏘️ Volver a la aldea', fg_smelt: 'Fundición', fg_smelt_sub: 'Convierte tus minerales en lingotes', fy_power: 'Potencia', fy_yield: 'Rendimiento', fy_unit: 'por bloque', fy_spec: '¿Qué quieres mejorar?', fy_go: 'Mejorar al nivel {n}', fy_ttl: '{mat}: rendimiento nivel {n}', fy_gain: 'Nivel {n}: {b} por bloque roto a mano', fy_work: 'Rendimiento nivel {n}: {t}', fy_busy: 'Ya se está mejorando un rendimiento: {mat}.', fy_ok: '¡Mejora en marcha!', fy_max: 'Nivel máximo: {b} por bloque.', fy_help: 'Rendimiento: cada bloque que rompes a mano da un poco más de este material. Las décimas se acumulan: 10 bloques a 1,1 dan 11. El Auto-Dig solo, las bombas, las runas y las pociones de Furia siempre dan 1.', fg_dot: 'Punto verde: tienes todo lo necesario para mejorar este material.', sm_ttl: 'Fundir {n} × {item}',
      // #181 — fonte de la Forge
      sm_out: 'Listos: {n} / {m}', sm_batch: 'Lote: {n} / {m} lingotes hechos', sm_full: 'Reserva llena: recoge tus lingotes para seguir fundiendo.', sm_wait: 'Reserva llena: este lote empezará cuando recojas tus lingotes.', sm_each: '{t} por lingote', sm_total: '{t} por el lote', fo_eff: '{n} lingotes en reserva, {t} por lingote', fo_place: '🔥 Colocar tu taller de fundición (gratis)', fo_note: 'Mientras tanto sigues fundiendo aquí, no se pierde nada.', fo_free: '🎁 Gratis con tu Forja', fo_go: '🔥 Ir al taller de fundición', fo_build: '🔨 Construir el taller de fundición',
      sm_stock: 'Inventario: {n}', sm_go: '🔥 Fundir ×{n}', sm_max: 'Máx.', sm_minus: 'Uno menos', sm_plus: 'Uno más', sm_gives: '{n} × {item}', sm_works: 'Próximo lingote: {t}', sm_ready: '¡Lingotes listos!', sm_collect: 'Recoger ×{n}', sm_paused: 'Esta receta está en pausa. Un lote ya pagado continúa y se recoge con normalidad.', sm_help_txt: 'Un lote por línea, pagado al empezar; una línea más en cada nivel del taller. Los lingotes salen uno a uno, incluso sin conexión, y te esperan sin límite de tiempo. Reserva llena: la fundición se detiene sin perder nada y sigue en cuanto recoges. Los lingotes no se extraen ni se venden.', sm_test: 'Prueba gratuita: mineral y lingotes de prueba, tu inventario no cambia', sm_real: '×{s} (en real: {t} por lingote)', e_smelt_busy: 'El horno ya está ocupado.', e_smelt_empty: 'Lingotes ya recogidos: vista actualizada.', e_smelt_wait: 'Aún no hay ningún lingote listo.',
      // #182 — atelier d'artisanat (clés des coffres de la mine)
      // #180 — Forge v3 de recette
      ft_tab: 'Prueba', ft_real: '⛏️ Real', ft_note: 'Prueba gratuita: reserva de prueba, no gastas ni ganas nada real.', ft_pick: 'Elige un material', ft_lv: 'Nivel de prueba {n} / {m}', ft_stones: 'Piedras de afinidad: {n}', ft_next: 'Nivel {n}: +{d} de daño por golpe', ft_plan: 'Previsto de verdad, no cobrado: {cost} · {t}', ft_go: '🔨 Forjar el nivel {n}', ft_confirm: '¿Forjar el nivel de prueba {n} ({mat}) con {cost} de prueba? Duración: {t}.', ft_works: '🔥 Nivel de prueba {n} en {t}', ft_ready: '¡Nivel {n} listo!', ft_collect: 'Recoger el nivel {n}', ft_prev: 'Vista previa: +{d} de daño por golpe manual en {mat}, sin aplicar', ft_none: 'Aún sin nivel de prueba', ft_refill: '🧪 Completar mis materiales de prueba', ft_okrefill: 'Materiales de prueba completados.', ft_need: 'Te faltan piedras de afinidad: lanza un conjuro en el Santuario.', ft_sanct: '💠 Ir al Santuario', ft_busy: 'La forja de prueba ya trabaja en: {mat}.', ft_bld: 'Forja de prueba: nivel {n} / {m}', ft_up: 'Mejorar al nivel {n}', ft_help: 'El nivel 1 pide 1 piedra de afinidad, el nivel 2 pide 2, y así hasta 5. La pestaña Real conserva tu Forja de verdad, con sus costes y niveles actuales.', ft_speed: 'Prueba ×{s} más rápida', e_trial_empty: 'Este nivel ya se ha recogido.', e_trial_wait: 'El trabajo de forja no ha terminado.',
      up_ttl: 'Mejorar la Forja al nivel {n}', up_gain_2: 'Desbloquea materiales poco comunes', up_gain_3: 'Desbloquea materiales raros', up_gain_4: 'Desbloquea materiales épicos', up_gain_5: 'Desbloquea materiales legendarios', up_free: '🧪 Prueba gratis: no se cobra nada. Costes previstos de verdad, comparados con tu reserva real.', up_t_test: 'Duración de prueba: {t}', up_t_real: 'Prevista de verdad: {t}', lv_test: 'Prueba gratuita: niv. {n}', lv_real: 'Real: niv. {n}',
      // #183 — sanctuaire de lithomancie
      li_tier_eff: 'abre las piedras {r}', li_pick: 'Elige una piedra', li_stock: 'En reserva: {n}', li_go: '✨ Lanzar el conjuro ×{n}', li_confirm: '¿Lanzar el conjuro para {n} × {item}? Coste: {cost}. Duración: {t}.', li_works: 'Conjuro: {t}', li_ready: '¡Piedras listas!', li_collect: 'Recoger ×{n}', li_paused: 'Esta piedra está en pausa.', li_more: '🔒 Por desbloquear ({n})', li_need: 'Nivel {n}', li_help_txt: 'El maestro de las piedras convierte unos materiales y un ingrediente en una piedra de afinidad. Cada material tiene la suya: ninguna sustituye a otra. No están en la mina ni en la tienda, solo aquí. Un conjuro a la vez; continúa cuando no juegas y las piedras te esperan sin límite de tiempo.', li_test: 'Prueba gratuita: materiales y piedras de prueba', li_off: 'El santuario abrirá pronto.', li_free: 'Prueba gratuita: nivel gratis y más rápido (previsto: {cost})', e_incant_busy: 'Ya hay un conjuro en curso. No se ha cobrado nada.', e_incant_empty: 'Estas piedras ya se han recogido.', e_incant_wait: 'El conjuro aún no ha terminado.', e_stone_locked: 'Mejora tu santuario para esta piedra. No se ha cobrado nada.', e_sanctuary_required: 'Construye primero tu Santuario.',
      fm_eff: '+{n} puntos de probabilidad de semilla', fm_now: 'Probabilidad de recuperar la semilla al cosechar', fm_next: 'niv. {n}', fm_row: '{item}: {p} %', fm_row_next: '{item}: {p} %, luego {q} % en el nivel {n}', fm_crops: 'Mis cultivos', fm_max: 'máximo', fm_off: 'La Granja está en pausa: conservas tu nivel.', fm_help: 'La Granja suma {b} puntos a la probabilidad inicial de cada planta, sin pasar de su máximo (trigo: {s} % al inicio, {c} % como mucho). Un solo sorteo por cosecha, una semilla como mucho. La probabilidad se fija al plantar: un cultivo ya sembrado conserva la suya. La Granja no cambia la cosecha, ni el agua, ni la duración. Durante las obras, tu nivel actual sigue contando.',
      tn_off: 'El campo de entrenamiento abrirá pronto.', tn_site: 'En obras: {t}', tn_pick: 'Elige un Digling', tn_none: 'Necesitas un Digling eclosionado para usarlo.', tn_lvl: 'Nivel {l}', tn_max: 'Nivel máximo', tn_xp: '{a} / {b} XP', tn_next: 'Nivel {l}: {b} por recolección', tn_prog: 'Elige una sesión', tn_gain: '+{n} XP', tn_after: 'Después: nivel {l}, {a} / {b} XP', tn_after_max: 'Después: nivel máximo', tn_go: 'Entrenar', tn_confirm: '¿Entrenar a {name}: {t}, {cost}, +{n} XP? No podrá salir mientras tanto.', tn_works: 'Entrena: {t}', tn_ready: '¡Sesión terminada!', tn_collect: 'Recoger +{n} XP', tn_stop: 'Detener', tn_stop_ask: '¿Detener la sesión? La XP se pierde y no se devuelven las monedas.', tn_up: '¡Nivel {l} alcanzado!', tn_away: 'Está fuera: vuelve cuando regrese.', tn_paused: 'Esta sesión está en pausa.', tn_help: 'Tus Diglings ganan XP al volver de una recolección de recursos y entrenando aquí, uno por plaza; una plaza más en cada nivel del campo. El entrenamiento sigue aunque no juegues y la XP te espera sin límite de tiempo. Durante la sesión tu Digling no puede salir a recolectar ni a descubrir, pero su energía se recupera. Un nivel se conserva para siempre.', e_train_required: 'Construye primero tu campo de entrenamiento.', e_train_site: 'El campo sigue en obras.', e_train_busy: 'El campo ya está ocupado. No se ha cobrado nada.', e_train_max: 'Este Digling está en el nivel máximo.', e_train_away: 'Este Digling ya está ocupado en otra cosa. No se ha cobrado nada.', e_train_empty: 'Esta sesión ya ha terminado.', e_train_wait: 'La sesión aún no ha terminado.', e_train_ready: 'La sesión ha terminado: recoge su XP.',
      mq_off: 'La Marroquinería abrirá pronto.', mq_pick: 'Elige un zurrón para fabricar', mq_small: 'Pequeños', mq_large: 'Grandes', mq_need: '🔒 Marroquinería nivel {n}', e_leather_locked: 'Mejora tu Marroquinería para este modelo. No se ha cobrado nada.', mq_ready: '¡Tu zurrón está terminado!', mq_go: 'Fabricar', mq_collect: 'Recoger el zurrón', mq_paused: 'Esta receta está en pausa.', mq_wear: '🎒 Equipar a un Digling', mq_find: '🌲 Enviar a un Digling a buscarlos', mq_help: 'Cada Digling puede llevar dos zurrones distintos: elígelos en su ficha, pestaña Equipo, antes de que salga. No se desgastan y puedes dárselos a otro cuando vuelva. Un zurrón solo añade su bonus si se encuentra el recurso, y alarga un poco la recolección. Dos zurrones nunca mejoran el mismo recurso.', e_leather_busy: 'El taller ya está ocupado. No se ha cobrado nada.', e_leather_empty: 'Este zurrón ya se ha recogido.', e_leather_wait: 'El zurrón aún no está terminado.', e_leather_required: 'Construye primero tu Marroquinería.',
      ky_need: '🔒 Taller nivel {n}', ky_tier_eff: 'desbloquea: {k}', ky_smelt: '🔥 Fundir lingotes', e_key_locked: 'Mejora tu taller para esta llave. No se ha cobrado nada.', ky_opens: 'Abre: {chest}', ky_owned: 'Tienes {n}', ky_go: '🗝️ Fabricar ×{n}', ky_confirm: '¿Fabricar {n} × {item} por {cost}? Duración: {t}.', ky_works: 'Fabricando: {t}', ky_ready: '¡Llaves listas!', ky_collect: 'Recoger ×{n}', ky_paused: 'Esta llave está en pausa.', ky_pick: 'Elige qué fabricar', ky_help_txt: 'Cuando aparezca un cofre en la mina, toca el botón de llave junto al bloque: su llave lo abre de golpe. Recibes lo mismo que si lo hubieras roto. Un cofre abierto con llave no cuenta para la clasificación ni da huevos. Mejora el taller para desbloquear las demás llaves. Un lote a la vez, {m} llaves de cada tipo como máximo. Tus llaves siguen siendo tuyas de una temporada a otra.', ky_test: 'Prueba gratuita: ingredientes y llaves de prueba, el cofre no se abre de verdad', ky_off: 'El taller abrirá pronto.', e_key_busy: 'El taller ya está ocupado. No se ha cobrado nada.', e_key_empty: 'Este lote ya se ha recogido.', e_key_wait: 'Las llaves aún no están listas.', e_key_full: 'Ya tienes el máximo de estas llaves. No se ha cobrado nada.', e_craft_required: 'Construye primero tu Taller de artesanía.',
    },
    // Italien (préversion) : seulement la page « Bâtiments » (#212) ; le reste du village retombe sur l'anglais
    it: {
      bp_title: 'Edifici', bp_build: 'Costruisci', bp_up: 'Migliora', bp_can: 'Pronto da costruire', bp_can_up: 'Pronto da migliorare', bp_later: 'Funzione in arrivo', bp_free: 'Gratis, niente da pagare', bp_none: 'Per ora qui non c\'è altro da costruire.', bp_none_up: 'Nessun miglioramento disponibile per ora.', bp_lv: 'Liv. {a} → {b}', bp_busy: 'C\'è già un altro cantiere',
      build: '🔨 Costruisci', catalog_title: 'Costruisci', soon: 'Prossimamente', built_n: '{n}/{m} costruiti', built_u: '{n} costruiti', cat_tabs: 'Categorie', cat_village: 'Villaggio', cat_eggs: 'Incubazione', cat_craft: 'Artigianato', cat_crops: 'Colture', cat_deco: 'Decorazioni', cr_title: 'Le mie colture',
      no_room: 'Spazio insufficiente', no_room_tip: 'Spazio insufficiente? Amplia il villaggio o sposta un edificio (tocco prolungato sulla mappa).', no_room_go: 'Amplia il villaggio', lack_res: 'Risorse mancanti', instant: '⏱ Immediato',
    },
  };
  /** Italien (langue en aperçu) : la Maroquinerie seulement (#256) ; le reste garde l'anglais. */
  const IT = { or_title: 'Frutteto', or_prep: '🌳 Prepara un frutteto', or_prep_txt: 'Un albero o un arbusto resterà qui e darà frutti ancora e ancora.', or_prep_go: 'Prepara il terreno', or_prep_ask: 'Preparare questo terreno per {cost}? Durata: {t}.', or_preparing: 'Preparazione: {t}', or_ready: 'Terreno pronto per piantare', or_pick: 'Scegli un seme da frutteto', or_sown: 'Annaffia per far partire la crescita', or_thirsty: 'Ha sete: annaffia', or_growing: 'Crescita: {t}', or_fruiting: 'Frutti in crescita: {t}', or_ripe: 'Frutti maturi!', or_harvest: '🧺 Raccogli i frutti', or_got: '+{n} {item}', or_stay: 'Resta al suo posto: crescono nuovi frutti.', or_remove: 'Rimuovi il frutteto', or_remove_ask: 'Rimuovere «{item}» per sempre? La pianta e la preparazione del terreno vanno perse e il seme non viene restituito. Il terreno resta tuo.', or_remove_ask0: 'Rimuovere questo frutteto? La preparazione va persa e nulla viene rimborsato. Il terreno resta tuo.', or_removed: 'Terreno libero.', or_bush: 'Arbusto', or_tree: 'Albero', or_meta: '⏱\u00a0{t} · 💧\u00a0{w} · poi {q} ogni {f}', or_plant_ask: 'Piantare «{item}» qui? Il seme viene usato. La pianta resterà su questo lotto.', or_planted: '{item}: piantato!', or_noseed: 'Ancora nessun seme da frutteto. Puoi trovarne scavando a mano, da {m} m in giù: {p}% di probabilità per blocco normale.', or_noseed0: 'Ancora nessun seme da frutteto.', or_have: 'Semi: {l}', or_cycles: 'Raccolti: {n}', or_open: '🌳 Il mio frutteto', or_closed: 'Il frutteto è chiuso per ora. Nulla va perso.', or_fert: 'Fertilizzante usato: −{p}%', or_help: 'Una pianta per lotto, per sempre. Ha bisogno di acqua per crescere, poi mai più. Un solo lotto di frutti alla volta: una volta maturo ti aspetta senza limiti di tempo, e il successivo parte quando raccogli. Un fertilizzante al massimo, durante la crescita.', e_orchard_gone: 'Questo frutteto è cambiato: vista aggiornata.', e_orchard_here: 'Qui c\'è già un frutteto. Nulla è stato addebitato.', e_orchard_wait: 'Il terreno non è ancora pronto.', e_orchard_changed: 'Il frutteto è appena stato regolato: controlla prima di confermare.', e_orchard_fed: 'Ha già ricevuto il fertilizzante.', e_orchard_grown: 'Il fertilizzante serve solo durante la crescita.', od_kicker: '🌱 Scoperta!', od_title: 'Hai scoperto un seme di {of}!', od_story: 'Piantalo in un terreno preparato del tuo villaggio: darà frutti regolarmente.', od_from: 'Scavando · {b}{d} m', od_from0: 'Scavando · {b}intorno a {d} m', od_note: 'Ti aspetta nel tuo inventario.', od_note0: 'Ti aspetta nel tuo inventario. Ti serviranno un villaggio con la casa e un lotto libero.', od_ok: 'Continua', od_go: 'Prepara un frutteto', od_go0: 'Vedi il mio villaggio', od_log: 'Trovato: {item} ({b}{d} m)', od_of_eclatier: 'scintillero', od_of_nebelis: 'nebelis', al_orchard: 'Del frutteto', spot_orchard: '✕ Un frutteto occupa questo lotto',
    mg_closed: 'La magia è chiusa per ora. Il tuo mana resta.', mg_spell: 'Incantesimo: Breccia tellurica', mg_spell_line: 'Fino a {d} danni, al massimo il {p}% del blocco · {n} mana', mg_stock: 'Mana: {n} / {m}', mg_learn: 'Impara l\'incantesimo', mg_learnt: 'Incantesimo imparato! Ti serve mana per lanciarlo.', mg_brew: 'Produci', mg_ask: 'Produrre {n} mana per {cost}? Durata: {t}.', mg_works: 'Il mana si concentra: {t}', mg_ready: 'Mana pronto!', mg_take: 'Raccogli {n} mana', mg_got: '+{n} mana!', mg_full: 'Non c\'è abbastanza spazio nella riserva: lancia prima un incantesimo.', mg_help: 'Un lotto alla volta. Avanza anche offline, poi ti aspetta senza limiti di tempo. Per lanciare l\'incantesimo: schermata Dig, pulsante ✨ accanto al blocco, poi traccia il simbolo. Un incantesimo per blocco, {s} s di ricarica. Il blocco non conta più come scavato a mano.', e_arcane_required: 'Costruisci prima il tuo Laboratorio arcano.', e_magic_known: 'Conosci già questo incantesimo.', e_mana_busy: 'Il mana è già in preparazione. Nessun addebito.', e_mana_full: 'La tua riserva di mana è piena. Nessun addebito.', e_mana_empty: 'Questo mana è già stato raccolto.', e_mana_wait: 'Il mana non è ancora pronto.',   // #263
    cr_more: 'Altri semi ({n})', cr_use: 'Serve per: {l}', cr_use_compost: 'fertilizzante', cr_use_catalyst: 'catalizzatore', cr_use_rage: 'pozione di Rabbia', cr_use_leather: 'borse', al_grown: 'Coltivata', cp_open: 'Compostiera', cp_build: 'Costruisci una compostiera', cp_stock: 'In riserva: {n} / {m}', cp_eff: '−{p}% del tempo rimanente di una coltura', cp_pick: 'Cosa compostare?', cp_go: 'Composta', cp_confirm: 'Compostare {cost}? Durata: {t}.', cp_works: 'Compostaggio: {t}', cp_ready: 'Fertilizzante pronto!', cp_take: 'Ritira ×{n}', cp_got: '+{n} fertilizzante!', cp_full: 'Hai già {m} fertilizzanti: usane uno su una coltura.', cp_use: '🌱 Usa il fertilizzante', cp_help: 'Un lotto alla volta. Continua anche quando non ci sei, poi ti aspetta senza limiti di tempo. Il fertilizzante va su una coltura annaffiata che cresce, e puoi aggiungerne altro: ognuno riduce il tempo che resta in quel momento. Non sostituisce l\'acqua e non cambia né il raccolto né la probabilità di seme.', cp_closed: 'La compostiera è chiusa per ora.', cf_use: '🌱 Fertilizzante ({n})', cf_ask: 'Usare 1 fertilizzante? Tempo di crescita rimanente: {a} → {b}. (−{g}).{at}', cf_ok: 'Guadagnato: {t}!', cf_on: '🌱 Fertilizzanti usati: {n} · {p}% di tempo in meno in totale', cf_next: 'Prossimo fertilizzante: −{g}.{at}', cf_at: ' Maturo verso le {h}.', cf_make: '🌱 Fai del fertilizzante', cf_back: 'Riavrai anche tutto il fertilizzante.', e_crop_soon: 'Quasi matura: il fertilizzante non cambierebbe nulla. Nulla è stato addebitato.', e_crop_dry: 'Annaffia prima questa coltura. Nulla è stato addebitato.', e_no_fertilizer: 'Non hai fertilizzante.', e_compost_changed: 'Il fertilizzante è appena stato regolato: controlla prima di usarlo.', e_compost_busy: 'Un lotto sta già compostando. Nulla è stato addebitato.', e_compost_empty: 'Questo lotto è già stato ritirato.', e_compost_wait: 'Il compost non è ancora pronto.', e_compost_full: 'Hai già il massimo di fertilizzante. Nulla è stato addebitato.', e_compost_required: 'Costruisci prima la tua compostiera.',
    mq_off: 'La Pelletteria aprirà presto.', mq_pick: 'Scegli una borsa da creare', mq_small: 'Piccole', mq_large: 'Grandi', mq_need: '🔒 Pelletteria livello {n}', e_leather_locked: 'Migliora la tua Pelletteria per questo modello. Nulla è stato addebitato.', mq_ready: 'La tua borsa è finita!', mq_go: 'Crea', mq_collect: 'Ritira la borsa',
    mq_paused: 'Questa lavorazione è in pausa.', mq_wear: '🎒 Equipaggia un Digling', mq_find: '🌲 Manda un Digling a cercarne', e_leather_busy: 'Il laboratorio è già occupato. Nulla è stato addebitato.', e_leather_empty: 'Questa borsa è già stata ritirata.', e_leather_wait: 'La borsa non è ancora finita.', e_leather_required: 'Costruisci prima la tua Pelletteria.',
    mq_help: 'Ogni Digling può portare due borse diverse: sceglile nella sua scheda, sezione Equipaggiamento, prima della partenza. Non si consumano e puoi darle a un altro quando è tornato. Una borsa aggiunge il suo bonus solo se la risorsa viene trovata, e allunga un po\' la raccolta. Due borse non migliorano mai la stessa risorsa.' };
  // ── fin TXT

  const G = typeof VillageGrid !== 'undefined' ? VillageGrid : null;
  const A = typeof VillageAssets !== 'undefined' ? VillageAssets : null;   // visuels (#149) ; absent → dessin vectoriel
  const T = 32;                       // pixels « monde » par case
  const MOVE_TOL = 8;                 // px : au-delà, le geste est un déplacement (pas un tap ni un appui long)
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? (_lang() === 'it' ? IT[key] : undefined) ?? TXT.en[key] ?? TXT.fr[key] ?? key;
    return String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  const loc = o => (o && (o[_lang()] || (_lang() === 'it' && o.en) || o.fr || o.en)) || '';
  const num = n => Number(n || 0).toLocaleString(_lang());
  /** Solde abrégé (« 9 M ») là où le titre a besoin de la place ; arrondi en dessous, jamais au-dessus du solde. */
  const _short = n => (n < 100000 ? num(Math.floor(n)) : new Intl.NumberFormat(_lang(), { notation: 'compact', maximumFractionDigits: 1, roundingMode: 'floor' }).format(n));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (text, cls, fn, aria) => { const b = el('button', cls, text); b.type = 'button'; if (aria) { b.setAttribute('aria-label', aria); b.title = aria; } b.addEventListener('click', fn); return b; };
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
  /** Ressource fabriquée (lingot #181/#182, pierre d'affinité #183) : hors catalogue des blocs, décrit par le serveur. */
  const _refined = id => _data?.resources?.[id] || _data?.alchemy?.resources?.[id] || _data?.compost?.resources?.[id] || _data?.pharmacy?.resources?.[id] || _data?.pharmacy?.remedies.find(r => r.id === id) || _data?.sawmill?.resources[id] || _data?.sawmill?.items.find(i => i.id === id) || _data?.mechanics?.resources[id] || _data?.mechanics?.items.find(i => i.id === id) || _data?.chestKeys?.refined?.[id] || _data?.lithomancy?.items.find(i => i.id === id) || null;
  function _matName(id) {
    try { const t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; if (t) return Blocks.displayName(t); } catch (_) {}
    const r = _refined(id);
    return r ? loc(r.names) : id;
  }
  function _matIco(id) {
    const s = el('span', 'vil-ico');
    const r = _refined(id);
    if (r && r.image) { const im = el('img'); im.src = r.image; im.alt = ''; im.decoding = 'async'; s.appendChild(im); return s; }
    let t = null;
    try { t = typeof Blocks !== 'undefined' ? Blocks.byId(r ? r.material : id) : null; } catch (_) {}
    try { if (t && typeof IconLibrary !== 'undefined') IconLibrary.render(s, t); else s.textContent = (t && t.icon) || '⬜'; } catch (_) { s.textContent = '⬜'; }
    return s;
  }
  const RES_ICON = { coins: '🪙', gems: '💎', fragments: '🔮' };
  const RES_UI = { coins: 'pieces', gems: 'gemmes', fragments: 'fragments' };   // images de l'atelier (#167), emoji en repli
  /** Pictogramme d'une monnaie, à placer dans un parent passé ensuite à _decorate. */
  const _resIco = (k, cls) => { const s = el('span', cls, RES_ICON[k]); s.dataset.uiIcon = RES_UI[k]; s.setAttribute('aria-hidden', 'true'); return s; };

  // ── État ─────────────────────────────────────────────────────────────────────
  let hooks = { api: null, pay: null, wallet: () => ({ coins: 0, gems: 0, fragments: 0 }), toast: null, back: null, access: null };
  let _allowed = false, _account = null, _data = null, _root = null, _opened = false, _busy = false;
  let _confirm = null;                 // { text, run } confirmation en attente dans la feuille ; `modal: true` (#180) : en fenêtre, voir _syncModal
  let _sel = null;                     // { kind: 'building', id } | { kind: 'parcel', px, py }
  let _mode = 'view';                  // 'view' | 'place' | 'move'
  let _ghost = null;                   // { type, name, kind, w, h, x, y, buildingId?, icon, color }
  let _pending = null;                 // action en cours (même clé de requête si le réseau coupe)
  let _msg = null;                     // { text, kind }
  let _msgAt = null;                   // 'up' : message affiché dans la section Amélioration, là où le joueur a agi (#180)
  let _screen = null;                  // id du bâtiment dont l'écran dédié est ouvert (la carte reste en mémoire, cachée)
  let _scrRet = null;                  // #212 : page « Améliorer » d'où vient cet écran (son Retour y ramène) ; null = la carte
  let _crSub = null;                   // #136 (25/12) : sous-vue « Mes Diglings » de la maison — null | 'list' | 'best' (bestiaire, #220) | uuid d'un Digling
  let _crBox = null, _crLoaded = false;
  let _tick = 0;                       // minuterie du compte à rebours des travaux (écran dédié seulement)
  const _screens = {};                 // écrans métier par type de bâtiment (kind → fonction(box, b, c)) : maison ici
  let _canvas = null, _ctx = null, _stage = null, _sheet = null, _ro = null;
  const cam = { x: 0, y: 0, s: 1 };
  let _dpr = 1, _cw = 0, _ch = 0, _raf = 0, _fitted = false;

  // ── Données ──────────────────────────────────────────────────────────────────
  function _have() {
    const w = (hooks.wallet && hooks.wallet()) || {};
    return { coins: Number(w.coins) || 0, gems: Number(w.gems) || 0, fragments: Number(w.fragments) || 0, materials: (_data && _data.have && _data.have.materials) || {} };
  }
  /** Comparaison locale (monnaies du jeu, plus fraîches que le serveur ; bac à sable : matériaux seulement). */
  function _check(recipe, test) {
    if (test) return { ok: true, lines: [], progress: 1 };   // #172 : bâtiment de recette, rien n'est débité
    if (!G || !recipe) return { ok: false, lines: [], progress: 0 };
    const r = _data && _data.sandbox ? { coins: 0, gems: 0, fragments: 0, materials: recipe.materials } : recipe;
    return G.compare(r, _have());
  }
  function _costText(recipe) {
    if (!recipe) return '';
    const parts = [];
    if (recipe.coins > 0) parts.push(`${num(recipe.coins)} 🪙`);
    if (recipe.gems > 0) parts.push(`${num(recipe.gems)} 💎`);
    if (recipe.fragments > 0) parts.push(`${num(recipe.fragments)} 🔮`);
    for (const [id, q] of Object.entries(recipe.materials || {})) parts.push(`${num(q)} ${_matName(id)}`);
    return parts.join(' · ');
  }
  const _cat = id => ((_data && _data.catalog) || []).find(c => c.id === id) || _monCat(id);
  // ── Monuments (#210) : page du village (contenu : DigMonuments) et monument personnel, hors catalogue ──
  const _mons = () => (_data && _data.monuments) || null;
  const _monOf = type => { const m = /^monument_(\d+)$/.exec(String(type || '')), l = _mons(); return m && l ? l.rewards.find(r => r.monumentId === Number(m[1])) || null : null; };
  function _monCat(type) { const r = _monOf(type); return r ? { id: type, kind: 'monument', names: r.names, icon: r.icon, color: '#8a9099', w: 2, h: 2, maxLevel: 1 } : null; }
  let _monHost = null, _wantMon = null;
  function _monPage() {
    if (!_monHost) {
      _monHost = el('div', 'vil-mon-page');
      DigMonuments.render(_monHost, hooks.api, { tab: _sel.tab || 'mon', detail: _sel.mid, village: {
        house: () => !!_data && _data.stage === 'developing',
        locate: id => { _sel = null; render(); const b = (_data.buildings || []).find(x => x.id === id); if (b) { cam.x = (b.x + b.w / 2) * T; cam.y = (b.y + b.h / 2) * T; _clampCam(); _openScreen(id); } },
        place: r => _startPlace({ id: `monument_${r.monumentId}`, kind: 'monument', names: r.names, w: 2, h: 2, icon: r.icon, color: '#8a9099', monumentId: r.monumentId }),
        changed: async () => { if (await _load() && _opened) { const t = _root.querySelector('.vil-top'); if (t) t.replaceWith(_top()); } },
      } });
    }
    return _monHost;
  }
  function _monLeave() { if (_monHost) { _monHost = null; if (DigMonuments.inVillage()) DigMonuments.detach(); } }
  const _monOpen = () => _mode === 'view' && !_confirm && !!_sel && _sel.kind === 'monuments' && !!_mons() && typeof DigMonuments !== 'undefined';
  /** Lien direct (Nouveautés, avis) : page Monuments, village construit ou non. */
  function openMonuments(tab) {
    if (!_allowed) return false;
    if (_opened && _data) { if (_mode !== 'view') _cancelPlace(); if (_screen != null) _closeScreen(false); _confirm = null; _monLeave(); _sel = { kind: 'monuments', tab }; render(); return true; }
    _wantMon = { kind: 'monuments', tab };
    if (typeof switchView === 'function') switchView('village');
    return true;
  }
  function _monBubble() {
    const m = _mons(); if (!m || typeof DigMonuments === 'undefined') return null;
    const b = btn('', 'vil-bub vil-bub-mon', () => { _sel = { kind: 'monuments' }; _msg = null; render(); }, tr(m.todo ? 'mon_todo' : 'mon_title')); b.title = tr('mon_title');
    const i = el('span', 'vil-bub-i', m.icon ? null : '🗿'); i.setAttribute('aria-hidden', 'true');
    if (m.icon) { const im = el('img', 'ui-ico'); im.alt = ''; im.draggable = false; im.src = m.icon; im.addEventListener('error', () => { i.textContent = '🗿'; }, { once: true }); i.appendChild(im); }
    b.appendChild(i);
    if (m.todo) { const d = el('span', 'vil-bub-todo', '!'); d.setAttribute('aria-hidden', 'true'); b.appendChild(d); }
    b.dataset.discNode = 'vil:mon';
    return b;
  }
  // ── Raccourcis « Mes Diglings » et « Inventaire » (#193) : composants existants, montés dans une page par-dessus la carte ──
  // _sel = { kind: 'diglings', uuid? } | { kind: 'stock' } ; caméra et zoom conservés, un seul montage par page affichée.
  let _pg = null;   // { key, kind, host }
  const _noIcon = s => String(s || '').replace(/^[^\p{L}]+/u, '');
  const _access = () => (hooks.access && hooks.access()) || {};
  const _pgTitle = kind => (kind === 'diglings' ? _noIcon(DigCreatures.tr('vm_title')) : _noIcon(t('collection.tab_inventory')));
  const _pgCan = kind => (kind === 'diglings' ? !!_access().creatures && !!_C() : !!_access().inventory && typeof DigMonuments !== 'undefined');
  const _pgOpen = () => _mode === 'view' && !_confirm && _screen == null && !!_sel && (_sel.kind === 'diglings' || _sel.kind === 'stock') && _pgCan(_sel.kind);
  const _pgKey = () => (_pgOpen() ? `${_sel.kind}:${_sel.uuid || ''}` : '');
  function _pgPage() {
    if (_pg) return _pg.host;
    const { kind, uuid } = _sel, host = el('div', `vil-mon-page vil-pg-${kind}`);
    _pg = { key: _pgKey(), kind, host };
    if (kind === 'stock') DigMonuments.render(host, hooks.api, { tab: 'inv' });
    else DigCreatures.mountMine(host, { uuid: uuid || null, reload: !uuid, onNav: () => { render(); _pgFocus(); }, onPick: id => { _sel = { kind, uuid: id }; render(); _pgFocus(); } })
      .then(() => { if (_pg && _pg.host === host && typeof DigDiscover !== 'undefined') DigDiscover.visit('coll:creatures'); }).catch(() => {});
    return host;
  }
  /** Page quittée ou remplacée ; `refresh` : ventes, achats et butins faits dans la page → stocks du village relus. */
  function _pgLeave(refresh) {
    if (!_pg) return;
    const { kind } = _pg; _pg = null;
    if (kind === 'stock') DigMonuments.detach(); else DigCreatures.stopMine();
    if (refresh) _pgRefresh();
  }
  async function _pgRefresh() {
    const before = _data;
    let r = null;
    try { r = await hooks.api('GET', '/api/village'); } catch (_) { r = null; }
    if (!r || !r.ok || !_opened || _busy || _data !== before) return;   // une action partie entre-temps apporte sa propre vue
    _setData(r.data);
    if (_mode !== 'view' || _confirm || _pg) return;
    const k = /vil-bub-\w+/.exec((document.activeElement && document.activeElement.className) || '');   // clavier : la bulle garde le focus
    render();
    try { const b = k && _root.querySelector(`.${k[0]}`); if (b) b.focus({ preventScroll: true }); } catch (_) {}
  }
  const _pgFocus = () => { try { const b = _root.querySelector('.vil-top .vil-scr-back'); if (b) b.focus({ preventScroll: true }); } catch (_) {} };
  function _pgBubble(kind) {
    if (!_pgCan(kind)) return null;
    const dig = kind === 'diglings', name = _pgTitle(kind);
    const b = btn('', `vil-bub vil-bub-${kind}`, () => { _sel = { kind }; _msg = null; render(); _pgFocus(); }, name);
    const i = el('span', 'vil-bub-i', dig ? null : '🎒'); i.setAttribute('aria-hidden', 'true');
    if (dig) { const im = el('img', 'ui-ico'); im.alt = ''; im.draggable = false; im.src = DIGLING_ICON; im.addEventListener('error', () => { i.textContent = '🦎'; }, { once: true }); i.appendChild(im); }
    else i.dataset.uiIcon = 'upgrade_bag';   // sac à dos existant de l'atelier d'icônes
    b.appendChild(i);
    return b;
  }
  /** Bulle « Amis » (#247), au-dessus de la pioche : présente seulement si le serveur ouvre la fonction ; pastille = demandes et aides à voir. */
  function _friendsBubble() {
    const f = _data && _data.friends; if (!f || typeof DigFriends === 'undefined') return null;
    const n = DigFriends.todo(f), name = DigFriends.tr('title');
    const b = btn('', 'vil-bub vil-bub-friends', () => DigFriends.open({ onClose: () => { if (_opened) _pgRefresh(); } }), n ? `${name} (${n})` : name); b.title = name;
    const i = el('span', 'vil-bub-i'), im = el('img', 'ui-ico'); i.setAttribute('aria-hidden', 'true'); im.alt = ''; im.draggable = false; im.src = DigFriends.noticeIcon;
    im.addEventListener('error', () => { i.textContent = '🤝'; }, { once: true }); i.appendChild(im); b.appendChild(i);
    if (n) { const d = el('span', 'vil-bub-todo', n > 9 ? '9+' : String(n)); d.setAttribute('aria-hidden', 'true'); b.appendChild(d); }
    b.dataset.discNode = 'vil:friends';
    return b;
  }
  /** Temps gagné grâce aux amis sur un chantier en cours (#247). */
  const _helpedLine = (box, w) => { if (w && w.helpedMs > 0 && typeof DigFriends !== 'undefined') box.appendChild(el('p', 'vil-helped', `🤝 ${DigFriends.tr('got', { t: DigFriends.dur(w.helpedMs) })}`)); };
  const DIGLING_ICON = '/assets/creatures/v1/portrait-diglings-128.webp';   // Mousselin (premier Digling de tous), image existante recadrée
  /** Bulles du milieu, dans l'ordre : Diglings, Monuments (#210), Inventaire. */
  const _midBubbles = () => [_pgBubble('diglings'), _monBubble(), _pgBubble('stock')].filter(Boolean);
  const _decorate = box => { if (typeof UiIcons !== 'undefined' && UiIcons.decorate) UiIcons.decorate(box); return box; };
  /** Accès lus après l'ouverture du village (main.js) : les bulles apparaissent sans attendre une autre action. */
  function onAccess() { if (_opened && _data && _mode === 'view' && !_confirm && !_sel && _screen == null && !_busy) render(); }
  _screens.monument = (box, b) => {
    const r = _monOf(b.type); if (!r) return;
    box.appendChild(el('p', 'vil-p vil-mon-bonus', tr('mon_bonus', { b: `+${(r.cents / 100).toLocaleString(_lang(), { minimumFractionDigits: 2 })}`, m: _matName(r.item) })));
    box.appendChild(btn(tr('mon_stow'), 'vil-btn vil-mon-stow', () => {
      _msg = null;
      _pending = { path: '/api/village/monument/remove', body: { buildingId: b.id, requestId: _reqId(), expectRev: _data.rev }, pay: false, quiet: true, ok: () => tr('ok_stow', { name: loc(r.names) }) };
      _confirm = { text: tr('mon_stow_ask', { name: loc(r.names) }), run: () => _send() };
      render();
    }));
  };
  const _cfg = () => (_data && _data.config) || { parcelSize: 4, gridParcels: 7, longPressMs: 1000 };

  // Écart d'horloge appareil − serveur, mesuré À LA RÉCEPTION d'une vue (jamais à l'affichage : #182). Le trajet réseau le gonfle toujours : on garde
  // la plus petite mesure, pour qu'une réponse lente ne fasse pas remonter un compteur ; au-delà de 10 s, l'horloge de l'appareil a été réglée.
  let _skewMin = null;
  function _skewOf(now) {
    const s = Date.now() - now;
    if (_skewMin === null || s < _skewMin || s - _skewMin > 10_000) _skewMin = s;
    return _skewMin;
  }
  /** Vue reçue : écart d'horloge mémorisé une fois (tous les comptes à rebours, #171/#182). */
  function _setData(d) { _data = d; if (d) d._incAt = Date.now(); if (d) d._skew = d.now ? _skewOf(d.now) : 0; _lithoWatch(); }
  async function _load() {
    if (!hooks.api) return null;
    let r;
    try { r = await hooks.api('GET', '/api/village'); } catch (_) { r = null; }
    if (r && r.ok) { _setData(r.data); return true; }
    if (r && (r.status === 404 || r.status === 401)) { _data = null; return false; }
    return null;   // erreur réseau : on ne décide rien
  }

  /** Connexion / déconnexion : l'onglet suit la décision du serveur (invité : jamais). */
  async function onAccount(account) {
    _account = account || null;
    if (!_account) { _setAllowed(false); _data = null; return; }
    const ok = await _load();
    if (ok !== null) _setAllowed(ok);
  }
  function _setAllowed(on) {
    _allowed = !!on;
    const b = document.querySelector('.nav-btn[data-view="village"]');
    if (b) {
      b.hidden = !_allowed;
      const lab = b.querySelector('.nav-label'); if (lab) lab.textContent = tr('nav');
      b.setAttribute('aria-label', tr('title'));
    }
    const nav = document.getElementById('bottom-nav');
    if (nav) nav.classList.toggle('has-village', _allowed);
    if (!_allowed && _opened && hooks.back) hooks.back();
  }
  const isAllowed = () => _allowed;

  // ── Ouverture / fermeture ────────────────────────────────────────────────────
  let _wantCatalog = null;
  /** #168 : prochaine ouverture du village → catalogue de construction, `type` mis en avant (ex. incubateur événementiel). */
  function openCatalog(type) { _wantCatalog = typeof type === 'string' && type ? type : '*'; }
  /** #169 : va au bâtiment de ce type (son écran s'il est construit, sinon le catalogue de construction, mis en avant). */
  function goTo(type, who = null) {
    if (who) _tnWho = who;   // #252 : Digling déjà choisi au camp
    const b = _data && (_data.buildings || []).find(x => x.type === type);
    if (_opened && b) { _openScreen(b.id); return; }
    if (_opened && _data && _data.stage === 'developing') { if (_screen != null) _closeScreen(false); _sel = { kind: 'catalog', focus: type }; render(); return; }
    openCatalog(type);
    if (typeof switchView === 'function') switchView('village');
  }
  let _wantCrops = false;
  /** #267 : vue d'ensemble des cultures et du verger, le village étant ouvert ou non. */
  function goToCrops() {
    if (!_allowed) return;
    if (_opened && _data) { if (_screen != null) _closeScreen(false); _sel = { kind: 'crops' }; _msg = null; render(); return; }
    _wantCrops = true; if (typeof switchView === 'function') switchView('village');
  }
  let _wantOrchard = false;
  /** #241 : depuis la découverte d'une graine → parcelle libre et préparation du verger, sinon l'état du village. */
  function goToOrchard() { _wantOrchard = true; if (_opened && _data) { _orGo(); return; } if (typeof switchView === 'function') switchView('village'); }
  function _orGo() {
    _wantOrchard = false;
    if (!_or() || !_cr() || _data.stage !== 'developing') return;
    if (_screen != null) _closeScreen(false);
    const wait = _or().plots.find(o => _orSt(o).state === 'ready'), spot = wait || [...(_data.parcels || []).filter(p => !_cropAt(p.px, p.py) && !_orAt(p.px, p.py) && !_fieldAt(p.px, p.py) && G.parcelFree(_cfg(), _data.buildings, p)), ..._fields()][0];
    _sel = spot ? { kind: 'parcel', px: spot.px, py: spot.py } : { kind: 'crops' }; _orAsk = spot && !wait ? { px: spot.px, py: spot.py } : null; _msg = null; render();
  }
  /** #241 : fenêtre de découverte d'une graine (première de chaque espèce). */
  function seedSheet(f) {
    return { kind: 'orchard_seed', seed: f.seed, image: f.image, title: tr('od_title', { of: tr(`od_of_${f.seed.replace('graine_', '')}`) }), rarity: f.rarity, kicker: tr('od_kicker'), context: tr(f.exact ? 'od_from' : 'od_from0', { b: _seedBlock(f, ' · '), d: num(f.depth) }),
      story: tr('od_story'), note: tr(f.village ? 'od_note' : 'od_note0'), ok: tr('od_ok'), go: tr(f.village ? 'od_go' : 'od_go0') };
  }
  /** Bloc source d'une graine, seulement s'il est prouvé (#244). */
  const _seedBlock = (f, sep) => { try { const b = f.blockId && Blocks.byId(f.blockId); return b ? `${Blocks.displayName(b)}${sep}` : ''; } catch (_) { return ''; } };
  const seedLog = f => tr('od_log', { item: loc(f.names), b: _seedBlock(f, ', '), d: `${f.exact ? '' : '≈\u00a0'}${num(f.depth)}` });
  let _wantBuilding = null;
  /** #191 : écran d'UN bâtiment précis (avis « prêt à éclore »), le village étant ouvert ou non ; absent → la carte. */
  function goToBuilding(id) {
    if (!_allowed) return;
    if (_opened && _data) {
      if (_mode !== 'view') _cancelPlace();
      if (_screen != null) _closeScreen(false);
      if ((_data.buildings || []).some(b => b.id === id)) { _openScreen(id); return; }
    }
    _wantBuilding = id;
    if (typeof switchView === 'function') switchView('village');
  }
  /** #218 : ancienne « Parcelle cultivable » décorative retirée et remboursée une fois, avant le premier affichage. Échec → la carte s'ouvre, nouvel essai à la prochaine visite. */
  async function _retireOld() {
    let r = null;
    try { r = await (hooks.pay || ((p, b) => hooks.api('POST', p, b)))('/api/village/retire', { requestId: _reqId(), expectRev: _data.rev }); } catch (_) { r = null; }
    if (!r || !r.ok || !r.data) return;
    if (r.data.village) _setData(r.data.village);
    const f = r.data.result.refund, l = [...(f.coins && !r.data.sandbox ? [`${num(f.coins)} 🪙`] : []), ...Object.entries(f.materials).map(([id, q]) => `${num(q)} ${_matName(id)}`)];
    _msg = { text: tr('old_plot', { list: l.length ? tr('old_plot_back', { l: l.join(', ') }) : '' }), kind: 'ok' };
  }
  async function open() {
    _root = document.getElementById('view-village');
    if (!_root) return;
    _opened = true; _fitted = false; _mode = 'view'; _ghost = null; _sel = null; _confirm = null; _msg = null; _screen = null; _stopTick(); _incBox = null;
    document.documentElement.classList.add('vil-open');
    _root.textContent = '';
    _root.appendChild(el('p', 'vil-loading', tr('loading')));
    const ok = await _load();
    if (!_opened) return;
    if (ok === false) { _setAllowed(false); return; }
    if (ok && _data.retired) { await _retireOld(); if (!_opened) return; }
    if (ok === null && !_data) {
      _root.textContent = '';
      _root.appendChild(_top());
      const box = el('div', 'vil-acq');
      box.appendChild(el('p', 'vil-err', tr('load_err')));
      box.appendChild(btn(tr('retry'), 'vil-btn vil-btn-primary', () => open()));
      _root.appendChild(box);
      return;
    }
    // #168 : ouverture demandée depuis une fiche d'œuf (« Construire l'incubateur ») → catalogue, bâtiment mis en avant
    // #182 : déjà construit (bouton clé de la mine) → son écran
    const want = _wantCatalog, built = want && _data && (_data.buildings || []).find(x => x.type === want); _wantCatalog = null;
    if (want && !built && _data && _data.stage === 'developing') _sel = { kind: 'catalog', focus: want };
    if (_wantMon && _mons()) _sel = _wantMon;
    _wantMon = null;
    render();
    const target = built || (_wantBuilding != null && _data && (_data.buildings || []).find(x => x.id === _wantBuilding)); _wantBuilding = null;
    if (target) _openScreen(target.id);
    if (_wantOrchard) _orGo();   // #241
    if (_wantCrops) { _wantCrops = false; if (_cr()) { _sel = { kind: 'crops' }; render(); } }   // #267
  }
  function close() {
    _monLeave(); _pgLeave(false); _opened = false; _screen = null; _stopTick(); if (_cropTimer) { clearInterval(_cropTimer); _cropTimer = 0; } if (_pwTimer) { clearInterval(_pwTimer); _pwTimer = 0; } _pwFx = null; _incStop(); _cropGain = null; _cropFx = null;
    document.documentElement.classList.remove('vil-open');
    if (_ro) { try { _ro.disconnect(); } catch (_) {} _ro = null; }
    if (_raf) cancelAnimationFrame(_raf);
    _raf = 0; _lifeStop(); _lifeC = null; _canvas = null; _ctx = null; _stage = null; _sheet = null;
    if (_root) _root.textContent = '';
  }

  // ── Rendu DOM ────────────────────────────────────────────────────────────────
  function _top() {
    const bar = el('div', 'vil-top');
    // Écran d'un bâtiment : UN seul retour, vers la carte du village (caméra et zoom conservés) — jamais deux « ← »
    const sb = _screen != null && _data && (_data.buildings || []).find(x => x.id === _screen);
    if (sb) {
      const c = _cat(sb.type);
      const C = _crSub && _C();
      if (C) {
        const bh = C.mineHead(), bl = (bh && bh.back) || (['list', 'best'].includes(_crSub) ? tr('scr_back_house') : C.tr('vm_back_list'));   // #220 : bestiaire
        bar.appendChild(btn(bl, 'vil-btn vil-scr-back', () => _crBack(), bl));
        bar.appendChild(el('h2', 'vil-title vil-title-scr', (bh && bh.title) || (_crSub !== 'list' && C.creatureName(_crSub)) || C.tr('vm_title')));
      } else if (_inSmelt()) {   // #202 : la Fonte est un écran à part, son retour mène à la Forge
        bar.appendChild(btn(tr('fg_back'), 'vil-btn vil-scr-back', goUp, tr('fg_back')));
        bar.appendChild(el('h2', 'vil-title vil-title-scr', tr('fg_smelt')));
      } else {
        if (_scrRet || ['training', 'foundry', 'farm', 'mechanics', 'sawmill', 'altar'].includes(sb.kind)) bar.classList.add('is-build');   // nom long : deux lignes plutôt que coupé
        if (_scrRet) bar.appendChild(btn('←', 'vil-back vil-scr-back', () => _closeScreen(), `← ${tr('bp_up')}`));   // #212 : flèche seule, le nom du bâtiment garde la place
        else bar.appendChild(btn(tr('scr_back'), 'vil-btn vil-scr-back', () => _closeScreen(), tr('scr_back')));
        bar.appendChild(el('h2', 'vil-title vil-title-scr', c ? loc(c.names) : sb.type));
      }
    } else if (_mode === 'view' && !_confirm && _sel && _sel.kind === 'catalog') {   // #200 / #212 : page « Bâtiments » → carte ; détail d'un bâtiment → page
      const c = _sel.item && _cat(_sel.item);
      bar.classList.add('is-build');
      bar.appendChild(btn('←', 'vil-back vil-scr-back', goUp, c ? `← ${tr('bp_title')}` : tr('scr_back')));
      bar.appendChild(el('h2', 'vil-title vil-title-scr', c ? loc(c.names) : tr('bp_title')));
    } else if (_pgOpen()) {   // #193
      const bh = _sel.kind === 'diglings' ? DigCreatures.mineHead() : null;   // #220
      const bl = (bh && bh.back) || (_sel.uuid ? DigCreatures.tr('vm_back_list') : tr('scr_back'));
      bar.classList.add('is-build');
      bar.appendChild(btn('←', 'vil-back vil-scr-back', goUp, bl));
      bar.appendChild(el('h2', 'vil-title vil-title-scr', (bh && bh.title) || (_sel.uuid && DigCreatures.creatureName(_sel.uuid)) || _pgTitle(_sel.kind)));
    } else if (_monOpen()) {   // #210
      bar.classList.add('is-build');
      bar.appendChild(btn('←', 'vil-back vil-scr-back', goUp, tr('scr_back')));
      bar.appendChild(el('h2', 'vil-title vil-title-scr', tr('mon_title')));
    } else {
      bar.appendChild(btn('←', 'vil-back', () => { if (hooks.back) hooks.back(); }, tr('back')));
      bar.appendChild(el('h2', 'vil-title', tr('title')));
    }
    const res = el('div', 'vil-res');
    const w = _have();
    for (const k of sb && ['training', 'foundry', 'farm', 'mechanics', 'sawmill', 'altar'].includes(sb.kind) ? ['coins'] : ['coins', 'gems', 'fragments']) {   // camp : pièces seulement, titre lisible
      const c = el('span', 'vil-chip'); c.appendChild(_resIco(k, 'vil-chip-i'));
      c.appendChild(document.createTextNode(` ${k === 'coins' ? (bar.classList.contains('is-build') || (sb && sb.kind === 'forge') ? _short(w[k]) : num(Math.floor(w[k]))) : num(w[k])}`));
      c.title = tr(`r_${k}`);
      res.appendChild(c);
    }
    bar.appendChild(_decorate(res));
    return bar;
  }

  // ── Bouton Retour du téléphone (#196) : niveaux ouverts au-dessus de la carte, un de moins à chaque retour ──
  const _bestDepth = () => (_C() ? DigCreatures.mineDepth() : 0);   // #220 : bestiaire ouvert dans « Mes Diglings »
  function backDepth() {
    if (!_opened || !_data) return 0;
    const top = (_confirm && !_confirm.modal) || _mode !== 'view' ? 1 : 0;   // fenêtre modale : comptée d'office par main.js (role="dialog")
    if (_screen != null) return top + 1 + (_scrRet ? 1 : 0) + (_crSub ? (['list', 'best'].includes(_crSub) ? 1 : 2) + _bestDepth() : _inSmelt() ? 1 : 0);
    if (top) return top + (_mode === 'place' && _ghost && _ghost.ret ? 2 : 0);   // #212 : le placement s'annule vers le détail (page + détail dessous)
    return _sel ? 1 + (_monOpen() ? DigMonuments.depth() : (_sel.kind === 'catalog' && _sel.item) || (_sel.kind === 'diglings' && _sel.uuid) ? 1 : _sel.kind === 'diglings' ? _bestDepth() : 0) : 0;
  }
  /** Annule la confirmation ou le placement, sinon remonte d'un écran. Envoi en cours : on attend la réponse. */
  function goUp() {
    if (_busy) return;
    if (_confirm) { _confirm = null; _pending = null; render(); }
    else if (_mode !== 'view') _cancelPlace();
    else if (_screen != null) { if (_crSub) _crBack(); else if (_inSmelt()) _forgeGo('pick'); else _closeScreen(); }
    else if (_sel && _sel.kind === 'catalog' && _sel.item) { const id = _sel.item; _sel.item = null; _msg = null; render(); _catFocus(id); }
    else if (_pgOpen() && _sel.kind === 'diglings' && DigCreatures.mineUp()) return;   // #220 : espèce → bestiaire → liste
    else if (_sel && _sel.kind === 'diglings' && _sel.uuid) { _sel = { kind: 'diglings' }; render(); _pgFocus(); }
    else if (_pgOpen()) { const k = _sel.kind; _sel = null; _msg = null; render(); try { const b = _root.querySelector(`.vil-bub-${k}`); if (b) b.focus({ preventScroll: true }); } catch (_) {} }
    else if (_sel) { if (_monOpen() && DigMonuments.up()) return; _sel = null; _msg = null; render(); }
  }

  function render() { _renderView(); _syncModal(); }
  function _renderView() {
    if (typeof DigBack !== 'undefined') DigBack.sync();
    if (!_root || !_opened) return;
    if (!_data) return;
    if (_screen == null) _stopTick();   // compte à rebours de la page « Améliorer » : relancé par son propre rendu
    _catNorm();
    if (!_monOpen()) _monLeave();
    if (_pg && _pg.key !== _pgKey()) _pgLeave(!_pgOpen());   // liste ↔ fiche : même page, rien à relire
    if (_data.stage === 'none') { _screen = null; _stopTick(); _renderAcq(); return; }
    const fresh = !_stage || !_root.contains(_stage);
    if (_screen != null && !fresh && (_data.buildings || []).some(b => b.id === _screen)) { _renderScreen(); return; }
    if (_screen != null) _closeScreen(false);
    if (fresh) _buildMap();
    else { const t = _root.querySelector('.vil-top'); if (t) t.replaceWith(_top()); }
    _renderOverlay();
    _renderSheet();
    if (fresh) _fitOwned(); else _draw();
    _cropLive(); _incLive(); _pwLive();
  }

  /** #253 — ressource qu'un lieu connu rapporte (liste du serveur) : le bouton ouvre Exploration sur les lieux où elle se trouve. */
  const _canFind = id => typeof DigAdventures !== 'undefined' && !!_data.findable && (id === 'seeds' ? _data.findable.some(x => /^graine_/.test(x)) : _data.findable.includes(id));
  function _findBtn(id, label = tr('x_find', { item: _matName(id) }), cls = 'vil-btn vil-btn-small vil-find-go') {
    const b = btn(label, cls, () => DigAdventures.open(async () => { if (_opened && await _load()) render(); }, null, { item: id })); b.dataset.find = id; b.disabled = _busy; return b;
  }
  /** `stock` : autre réserve que l'inventaire affiché (#181 : fonte, minerais de test ou réels) — sans raccourci d'achat. `noBuy` : même inventaire, sans raccourci. */
  function _recipeBox(recipe, stock, noBuy) {
    const chk = stock ? G.compare(recipe, { coins: 0, gems: 0, fragments: 0, materials: stock }) : _check(recipe);
    const box = el('div', 'vil-recipe');
    const list = el('ul', 'vil-lines');
    for (const l of chk.lines) {
      const li = el('li', `vil-line${l.missing > 0 ? ' is-missing' : ' is-ok'}`);
      if (l.res === 'material') { li.dataset.mat = l.id; li.appendChild(_matIco(l.id)); } else li.appendChild(_resIco(l.res, 'vil-ico'));
      li.appendChild(el('span', 'vil-line-name', l.res === 'material' ? _matName(l.id) : tr(`r_${l.res}`)));
      li.appendChild(el('span', 'vil-line-qty', `${num(Math.floor(l.have))} / ${num(l.need)}`));
      const st = el('span', 'vil-line-state', l.missing > 0 ? '✕' : '✓');
      if (l.missing > 0) st.appendChild(el('span', 'vil-line-lack', ` ${tr('missing', { n: num(Math.ceil(l.missing)) })}`));
      li.appendChild(st);
      // #134 : raccourci vers la boutique communautaire (stock, prix et confirmation dans la Boutique) ; jamais pour une ressource fabriquée
      const buy = !stock && !noBuy && l.res === 'material' && !_refined(l.id) && l.missing > 0 && !_data.sandbox && typeof DigMatShop !== 'undefined' ? DigMatShop.shortcut(l.id, l.missing, 'village') : null;
      if (buy) { li.classList.add('has-buy'); li.appendChild(buy); }
      list.appendChild(li);
    }
    box.appendChild(_decorate(list));
    if (_data.sandbox && recipe && (recipe.coins || recipe.gems || recipe.fragments)) {
      box.appendChild(el('p', 'vil-muted', tr('test_cur', { cost: _costText({ coins: recipe.coins, gems: recipe.gems, fragments: recipe.fragments }) })));
    }
    const pct = Math.floor(chk.progress * 100);
    const bar = el('div', 'vil-prog');
    bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-valuenow', String(pct));
    const fill = el('span', 'vil-prog-fill'); fill.style.width = `${pct}%`;
    bar.appendChild(fill);
    box.appendChild(bar);
    box.appendChild(el('p', 'vil-prog-txt', tr('progress', { p: pct })));
    if (!noBuy && !_data.sandbox && _data.stage === 'developing') { const row = el('div', 'vil-find');   // #271 : avant la maison, pas encore de Digling à envoyer — la mine suffit
      for (const l of chk.lines) if (l.missing > 0 && l.res === 'material' && _canFind(l.id)) row.appendChild(_findBtn(l.id)); if (row.childElementCount) box.appendChild(row); }
    return { box, ok: chk.ok };
  }

  function _msgEl() {
    if (!_msg) return null;
    const p = el('p', `vil-msg vil-msg-${_msg.kind || 'info'}`, _msg.text);
    p.setAttribute('role', _msg.kind === 'err' ? 'alert' : 'status');
    return p;
  }

  function _confirmBox() {
    const box = el('div', 'vil-confirm');
    box.setAttribute('role', 'group');
    box.appendChild(el('p', 'vil-confirm-txt', _confirm.text));
    const row = el('div', 'vil-row');
    const ok = btn(_busy ? tr('sending') : tr('confirm'), 'vil-btn vil-btn-primary', () => _confirm && _confirm.run());
    ok.disabled = _busy;
    row.appendChild(ok);
    row.appendChild(btn(tr('cancel'), 'vil-btn', () => { _confirm = null; _pending = null; render(); }));
    box.appendChild(row);
    setTimeout(() => { try { ok.focus(); } catch (_) {} }, 0);
    return box;
  }

  /**
   * Confirmation en fenêtre (#180 ; toute la Forge et la Fonte depuis #202) : posée sur l'écran sans le déplacer ni changer son défilement. Annuler, fond, Échap et
   * Retour du téléphone ferment sans action. `test` : essai gratuit, le stock réel est montré mais ne bloque jamais.
   */
  function _syncModal() {
    if (!_root) return;
    const old = _root.querySelector('.vil-modal'), c = _opened && _confirm && _confirm.modal ? _confirm : null;
    if (!c) {
      if (!old) return;
      old.remove();
      const back = _root.querySelector(`${old._for.back || '.vil-up-go'}:not([disabled])`) || _root.querySelector('.vil-bscreen');
      if (back) { if (back.tagName !== 'BUTTON') back.tabIndex = -1; try { back.focus({ preventScroll: true }); } catch (_) {} }
      return;
    }
    const opening = !old || old._for !== c, top = old ? old.firstChild.scrollTop : 0, onCancel = !!old && old.contains(document.activeElement) && document.activeElement.classList.contains('vil-modal-no');
    if (opening) c.at = Date.now();
    const settled = () => Date.now() - c.at > 350;   // 2e tap d'un double tap sur « Améliorer » : ni validation ni fermeture
    const cancel = () => { if (_busy || _confirm !== c) return; _confirm = null; _pending = null; _msg = null; render(); };
    const wrap = el('div', 'vil-modal'), sheet = el('div', `vil-modal-sheet${opening ? ' is-in' : ''}`);
    wrap._for = c; wrap.id = 'vil-modal';
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'vil-modal-title');
    const h = el('h3', 'vil-modal-title', c.title); h.id = 'vil-modal-title';
    sheet.appendChild(h);
    if (c.gain) sheet.appendChild(el('p', 'vil-modal-gain', `${c.icon || '🔓'} ${c.gain}`));
    const { box, ok } = _upCost(c.recipe, c.test, c.stock);
    sheet.appendChild(box);
    if (c.note) sheet.appendChild(el('p', 'vil-muted', c.note));
    if (c.info) sheet.appendChild(el('p', 'vil-muted', c.info));   // #295 : précision sans bloquer la confirmation
    const times = el('p', 'vil-modal-times');
    for (const t of c.times) times.appendChild(el('span', null, `⏱ ${t}`));
    sheet.appendChild(times);
    const m = _msgEl(); if (m) sheet.appendChild(m);
    const row = el('div', 'vil-row');
    const no = btn(tr('cancel'), 'vil-btn vil-modal-no', () => { if (settled()) cancel(); });
    const yes = btn(_busy ? tr('sending') : tr('confirm'), 'vil-btn vil-btn-primary vil-modal-yes', () => { if (settled() && !_busy && _confirm === c) c.run(); });
    no.disabled = _busy; yes.disabled = _busy || !ok || !!c.note;   // `note` : raison d'attendre (autre chantier)
    row.append(no, yes); sheet.appendChild(row); wrap.appendChild(sheet);
    wrap.addEventListener('mousedown', e => { if (!e.target.closest('button')) e.preventDefault(); });   // le focus reste dans la fenêtre (Échap, Tab)
    wrap.addEventListener('click', e => { if (e.target === wrap && settled()) cancel(); });
    // Raccourci « Acheter » d'une ressource manquante : la fenêtre se ferme d'abord, la Boutique s'ouvre à sa place
    wrap.addEventListener('click', e => { if (e.target.closest('.matshop-shortcut')) cancel(); }, true);
    wrap.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      else if (e.key === 'Tab') {   // focus gardé dans la fenêtre
        const f = [...sheet.querySelectorAll('button')].filter(x => !x.disabled), i = f.indexOf(document.activeElement);
        e.preventDefault();
        if (f.length) f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
    });
    if (old) old.replaceWith(wrap); else _root.appendChild(wrap);
    sheet.scrollTop = top; sheet.tabIndex = -1;
    try { (_busy ? sheet : onCancel || yes.disabled ? no : yes).focus({ preventScroll: true }); } catch (_) {}
  }
  /** Coût d'une amélioration de la Forge en lignes de recette : même rendu dans la section et dans la fenêtre. */
  function _upCost(recipe, test, stock) {
    const { box, ok } = _recipeBox(recipe, stock || null, test);
    box.classList.add('vil-recipe-compact', 'vil-up-cost');
    if (test) box.prepend(el('p', 'vil-up-free', tr('up_free')));
    return { box, ok: ok || !!test };
  }
  const _upGain = tier => (tier >= 2 && tier <= 5 ? tr(`up_gain_${tier}`) : '');

  /** #271 : il manque des ressources → bouton d'achat éteint et, à côté, le chemin vers la mine (jamais d'achat de matériaux imposé). */
  function _mineRow(off) {
    const row = el('div', 'vil-row vil-start-row');
    row.append(off, btn(`⛏ ${tr('go_mine')}`, 'vil-btn vil-start-mine', () => { if (hooks.mine) hooks.mine(); }));
    return row;
  }

  function _renderAcq() {
    _stage = null; _canvas = null; _sheet = null;
    _root.textContent = '';
    _root.appendChild(_top());
    if (_monOpen() || _pgOpen()) { const pg = el('div', 'vil-acq vil-acq-mon'); pg.appendChild(_monOpen() ? _monPage() : _pgPage()); _root.appendChild(pg); return; }   // #210, #193 : ne demande pas de village
    const box = el('div', 'vil-acq');
    if (_data.sandbox) box.appendChild(el('p', 'vil-sandbox', tr('sandbox')));
    const art = el('img', 'vil-acq-art'); art.src = '/assets/village/v1/house-1-256.webp'; art.alt = ''; art.decoding = 'async'; box.appendChild(art);   // #271 : la maison à venir
    box.appendChild(el('h3', 'vil-h', tr('acq_title')));
    box.appendChild(el('p', 'vil-p', tr('acq_intro')));
    box.appendChild(el('h4', 'vil-h4', tr('recipe')));
    const recipe = _data.land && _data.land.recipe;
    const { box: rb, ok } = _recipeBox(recipe);
    box.appendChild(rb);
    const m = _msgEl(); if (m) box.appendChild(m);
    if (_confirm) box.appendChild(_confirmBox());
    else {
      const b = btn(tr('buy_land'), 'vil-btn vil-btn-primary vil-btn-wide', () => {
        _msg = null;
        _pending = { path: '/api/village/land', body: { requestId: _reqId() }, pay: true, ok: () => tr('ok_land') };
        _confirm = { text: tr('confirm_land', { cost: _costText(recipe) }), run: () => _send() };
        render();
      });
      b.disabled = !ok;
      if (!ok) { const why = el('p', 'vil-acq-why', tr('missing_hint')); why.id = 'vil-acq-why'; b.setAttribute('aria-describedby', why.id); box.appendChild(why); }   // #269 : la raison, juste avant le bouton éteint
      if (ok) box.appendChild(b); else box.appendChild(_mineRow(b));
    }
    box.append(el('p', 'vil-muted', tr('coins_note')), el('p', 'vil-steps', tr('acq_steps')));   // la suite après l'action : le bouton reste visible sans défiler (#269)
    _root.appendChild(box);
    const mid = _midBubbles(); if (mid.length && !_confirm) { const d = el('div', 'vil-dock-acq'); d.append(...mid); _root.appendChild(_decorate(d)); if (typeof DigDiscover !== 'undefined') DigDiscover.render(); }
  }

  function _buildMap() {
    _root.textContent = '';
    _root.appendChild(_top());
    _stage = el('div', 'vil-stage');
    _canvas = el('canvas', 'vil-canvas');
    _canvas.tabIndex = 0;
    _canvas.setAttribute('role', 'application');
    _canvas.setAttribute('aria-label', tr('map_aria'));
    _stage.appendChild(_canvas);
    _lifeMount();
    const ctrl = el('div', 'vil-ctrl');
    ctrl.appendChild(btn('+', 'vil-cbtn', () => _zoomAt(1.25), tr('zoom_in')));
    ctrl.appendChild(btn('−', 'vil-cbtn', () => _zoomAt(0.8), tr('zoom_out')));
    ctrl.appendChild(btn('⌖', 'vil-cbtn', () => _fitOwned(), tr('recenter')));
    ctrl.appendChild(btn('⤢', 'vil-cbtn', () => _fitWorld(), tr('overview')));
    _stage.appendChild(ctrl);
    const over = el('div', 'vil-over');
    _stage.appendChild(over);
    _sheet = el('div', 'vil-sheet');
    _sheet.setAttribute('aria-live', 'polite');
    _stage.appendChild(_sheet);
    _root.appendChild(_stage);
    _ctx = _canvas.getContext('2d');
    try { _ctx.imageSmoothingQuality = 'high'; } catch (_) {}
    if (A) A.onReady(() => _draw());                 // une texture arrive : un seul redessin (rendu à la demande)
    _bindGestures();
    if (typeof ResizeObserver !== 'undefined') { _ro = new ResizeObserver(() => _resize()); _ro.observe(_stage); }
    else window.addEventListener('resize', _resize);
    _resize();
  }

  function _renderOverlay() {
    const over = _stage && _stage.querySelector('.vil-over');
    if (!over) return;
    over.textContent = '';
    if (_data.sandbox) over.appendChild(el('p', 'vil-sandbox', tr('sandbox')));
    if (_mode === 'view') {
      const v = _data.stage === 'developing' && _data.climate;
      if (v && typeof DigClimate !== 'undefined') {   // #283 : climat du jour, à un tap de la carte
        const b = btn('', 'vil-sky', () => { _sel = _sel && _sel.kind === 'climate' ? null : { kind: 'climate' }; _msg = null; render(); }, `${DigClimate.say('title')} : ${loc(v.today.names)}`), im = el('img');
        im.src = v.today.image; im.alt = ''; im.onerror = () => im.replaceWith(v.today.icon); b.appendChild(im); over.appendChild(b);
      }
      over.appendChild(el('p', 'vil-summary', tr('summary', { p: _data.house && _data.house.lands ? `${_data.parcels.length}/${_data.house.lands.max}` : _data.parcels.length, b: _data.buildings.length })));
      for (const b of _data.buildings) {   // #191 : même information que les jauges du canevas, pour les lecteurs d'écran
        const st = _incOf(b); if (st.state === 'empty') continue;
        const c = _cat(b.type);
        over.appendChild(el('p', 'sr-only vil-inc-sr', tr(`inc_${st.state}`, { n: c ? loc(c.names) : b.type, p: Math.floor(st.progress * 100) }) + (st.count > 1 ? ` (${tr('inc_eggs', { n: st.count })})` : '')));
      }
      const works = _pws();   // #233 : compteur discret, et l'avancement de chaque chantier pour les lecteurs d'écran
      if (works.length) over.appendChild(el('p', 'vil-summary vil-pw-count', `🚧 ${tr('pw_count', { n: works.length, m: _data.house ? _data.house.works.max : works.length })}`));
      for (const w of works) over.appendChild(el('p', 'sr-only vil-pw-sr', `${tr('pw_title')} : ${Math.floor(_pwState(w).progress * 100)} %`));
    }
  }

  let _sheetAt = '';
  function _renderSheet() {
    if (!_sheet) return;
    if (_pg && _sheet.contains(_pg.host)) return;   // page déjà affichée : défilement et saisie conservés
    const at = _sel ? `${_sel.kind} ${_sel.px},${_sel.py}` : ''; if (at !== _sheetAt) { _sheetAt = at; _sheet.scrollTop = 0; }   // #219 : une autre feuille s'ouvre en haut, sans le défilement de la précédente
    _sheet.textContent = '';
    _sheet.classList.remove('is-dock', 'is-catalog', 'is-start');
    const m = _msgEl();
    if (_mode === 'place' || _mode === 'move') { _sheetPlace(m); return; }
    if (m) _sheet.appendChild(m);
    if (_confirm) { _sheet.appendChild(_confirmBox()); return; }
    if (_monOpen()) { _sheet.classList.add('is-catalog'); const pg = el('div', 'vil-cat-page'); pg.appendChild(_monPage()); _sheet.appendChild(pg); return; }
    if (_pgOpen()) { _sheet.classList.add('is-catalog'); const pg = el('div', 'vil-cat-page'); pg.appendChild(_pgPage()); _sheet.appendChild(pg); return; }
    if (_sel && _sel.kind === 'catalog') { _sheetCatalog(); return; }
    if (_sel && _sel.kind === 'building') { _sheetBuilding(); return; }
    if (_sel && _sel.kind === 'parcel') { _sheetParcel(); return; }
    if (_sel && _sel.kind === 'crops') { _sheetCrops(); return; }
    if (_sel && _sel.kind === 'climate') { _sheetClimate(); return; }   // #283
    if (_data.stage === 'house_required') {
      _sheet.classList.add('is-start');
      if (!m) _sheet.appendChild(el('p', 'vil-p', tr('house_banner')));   // « Terrain acheté ! Construis maintenant ta maison » dit déjà la même chose
      const house = (_data.catalog || []).find(c => c.kind === 'house' && c.status === 'active');
      if (house) {   // #271 : le coût se lit avant de placer ; insuffisant → bouton éteint, raison, retour à la mine
        const { box: rb, ok } = _recipeBox(house.recipe), b = btn(tr('build_house'), 'vil-btn vil-btn-primary vil-btn-wide', () => _startPlace(house));
        rb.classList.add('vil-recipe-compact', 'vil-up-cost'); _sheet.appendChild(rb);
        b.disabled = !ok;
        if (ok) _sheet.appendChild(b);
        else { const why = el('p', 'vil-acq-why', tr('missing_hint')); why.id = 'vil-house-why'; b.setAttribute('aria-describedby', why.id); _sheet.append(why, _mineRow(b)); }
      }
      const mid = _midBubbles(); if (mid.length) { const d = el('div', 'vil-dock-mid'); d.append(...mid); _sheet.appendChild(_decorate(d)); }
      return;
    }
    _renderDock();
    if (typeof DigDiscover !== 'undefined') DigDiscover.render();
  }
  /** #193 — raccourcis de la carte en bulles sans texte : pioche à gauche (mine), Diglings, Monuments, Inventaire, marteau à droite (Construire), cultures au-dessus du marteau. */
  function _renderDock() {
    _sheet.classList.add('is-dock');
    const dock = el('div', 'vil-dock'), right = el('div', 'vil-dock-r');
    const bubble = (uiIcon, emoji, label, cls, go) => {
      const b = btn('', `vil-bub ${cls}`, go, label); b.title = label;
      const i = el('span', 'vil-bub-i', emoji); i.setAttribute('aria-hidden', 'true');
      if (uiIcon) i.dataset.uiIcon = uiIcon;
      b.appendChild(i);
      return b;
    };
    const pick = kind => () => { _sel = { kind }; _msg = null; render(); };
    const mine = bubble('creuser', '⛏', tr('go_mine'), 'vil-bub-mine', () => { if (hooks.mine) hooks.mine(); }), friends = _friendsBubble();
    if (friends) { const lc = el('div', 'vil-dock-r vil-dock-l'); lc.append(friends, mine); dock.appendChild(lc); } else dock.appendChild(mine);   // #247
    dock.append(..._midBubbles());   // Diglings, Monuments (#210, au centre), Inventaire
    if (_data.crops && _data.stage === 'developing') {
      const cb = bubble(null, '🌱', tr('cr_title'), 'vil-crops-open', pick('crops'));
      if (A) {   // visuel de culture existant ; repli : pictogramme
        const im = el('img', 'ui-ico'), ic = cb.firstChild; im.alt = ''; im.draggable = false; im.src = A.buildingUrl(A.cropFile('ble', 'ripe'), 256);
        im.addEventListener('error', () => { ic.textContent = '🌱'; }, { once: true });
        ic.replaceChildren(im);
      }
      cb.dataset.discNode = 'vil:crops';   // #164
      right.appendChild(cb);
    }
    const bb = bubble('construire', '🔨', tr('catalog_title'), 'vil-bub-build', pick('catalog'));
    bb.dataset.discNode = 'vil:build';   // point « nouveau » (#164) : Forge, Incubateur…
    right.appendChild(bb);
    dock.appendChild(right);
    _sheet.appendChild(dock);
    _decorate(dock);
  }

  function _sheetHead(title, onClose) {
    const h = el('div', 'vil-sheet-head');
    h.appendChild(el('h3', 'vil-h', title));
    h.appendChild(btn('✕', 'vil-x', onClose || (() => { _sel = null; _msg = null; render(); }), tr('close')));
    return h;
  }

  /** #139 / #211 : « Essai gratuit » si le serveur déclare l'atelier isolé, rien pour une progression réelle. */
  function _modeBadge(host, key) {
    const n = key && _data.modes && typeof DigModeBadge !== 'undefined' ? DigModeBadge.node(_data.modes[key], _lang()) : null;
    if (n) host.appendChild(n);
  }
  // ── Catalogue de construction (#200) : une page par-dessus la carte (caméra conservée), un onglet par catégorie non vide ──
  const CAT_TABS = ['village', 'eggs', 'craft', 'crops', 'deco'];
  /** Catégorie par type de bâtiment (les cultures se plantent sur une parcelle libre). Reste → Village. */
  const CAT_OF = { incubator: 'eggs', forge: 'craft', foundry: 'craft', alchemy: 'craft', crafting: 'craft', leather: 'craft', training: 'eggs', sanctuary: 'craft', well: 'crops', farm: 'crops', cistern: 'crops', compost: 'crops', arcane: 'craft', sawmill: 'craft', mechanics: 'craft', altar: 'craft', pharmacy: 'eggs', decoration: 'deco' };
  const _freeText = c => (c.kind === 'sawmill' ? DigCart.tr('saw_gift') : tr('fo_free'));   // bâtiment offert à qui avait l'ancien atelier
  const _catTab = c => CAT_OF[c.kind] || 'village';
  /** Ce qui empêche de construire `c` : soon | max, sinon la place ET les ressources, chacune dite séparément. La place est calculée par le serveur. */
  function _blockers(c) {
    if (c.maxCount > 0 && c.built >= c.maxCount) return ['max'];
    if (c.status !== 'active' || c.kind === 'house') return ['soon'];
    return [...(c.need ? ['need'] : []), ...(c.room === false ? ['room'] : []), ...(_check(c.recipe, c.test).ok ? [] : ['res'])];
  }
  /** #212 : dans « Construire », seulement ce dont un exemplaire de plus est possible — manquer de place ou de ressources ne cache jamais rien. */
  const _buildable = c => { const w = _blockers(c)[0]; return w === 'soon' ? c.kind !== 'house' && !c.built : w !== 'max'; };
  /** « Améliorer » : bâtiments posés en travaux ou avec un prochain niveau réellement ouvert ; niveau maximum → carte seulement. */
  const _upgradable = () => ((_data && _data.buildings) || []).filter(b => b.work || b.next);
  const _onUps = () => _mode === 'view' && !!_sel && _sel.kind === 'catalog' && _sel.mode === 'up';
  /** Bâtiments posables qui n'ont encore aucune fonction (le dire dans la liste, #211). */
  const NO_USE = ['storage', 'workshop', 'cistern'];
  /** Recette vide (#238) : dit « gratuit » au lieu d'un encadré de coût sans ligne. */
  const _noCost = r => !!r && !(r.coins > 0 || r.gems > 0 || r.fragments > 0) && !Object.keys(r.materials || {}).length;
  /** Sélection remise d'aplomb avant l'affichage : bâtiment visé → son détail, détail devenu impossible → la liste. */
  function _catNorm() {
    if (!_sel || _sel.kind !== 'catalog') return;
    const f = _sel.focus && _cat(_sel.focus);
    if (f) { _sel.tab = _catTab(f); _sel.item = f.id; }
    delete _sel.focus;
    if (_sel.item) { const c = _cat(_sel.item); if (!c || !_buildable(c)) _sel.item = null; }
    _sel.mode = _sel.mode || 'build';
  }
  /** Retour d'un détail ou d'un écran : le clavier reprend sur la ligne quittée. */
  function _catFocus(id) { try { const r = _sheet && [..._sheet.querySelectorAll('.vil-cat-item')].find(x => x.dataset.type === String(id) || x.dataset.id === String(id)); if (r) r.firstChild.focus({ preventScroll: true }); } catch (_) {} }
  function _catArt(c, level = 1) {
    const art = A ? A.buildingAsset({ type: c.id, kind: c.kind, level }) : null, ico = el('span', 'vil-cat-ico', c.icon || '🏗️');
    ico.setAttribute('aria-hidden', 'true');
    if (A) ico.style.backgroundImage = `url("${A.terrainUrl('grass', 128)}")`;
    if (!art) return ico;
    const im = el('img', 'vil-cat-img'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = A.buildingUrl(art.file, 256); if (art.fit === 'wide') im.classList.add('is-wide');
    im.addEventListener('error', () => { im.remove(); ico.classList.remove('has-img'); }, { once: true });
    ico.classList.add('has-img'); ico.appendChild(im);
    return ico;
  }
  /** Ligne compacte : miniature, nom et taille, puis états courts. Toute la ligne se touche. */
  function _catRow(type, art, name, size, states, go, cls = '') {
    const li = el('li', 'vil-cat-item'), b = btn('', `vil-cat-row ${cls}`, go), info = el('span', 'vil-cat-info'), n = el('strong', null, name), st = el('span', 'vil-cat-why'), chev = el('span', 'vil-dig-chev', '›');
    li.dataset.type = type; chev.setAttribute('aria-hidden', 'true');
    if (size) n.appendChild(el('span', 'vil-cat-size', ` · ${size}`));
    for (const x of states) st.appendChild(x.nodeType ? x : el('span', `is-${x[0]}`, x[1]));
    info.append(n, st); b.append(art, info, chev); li.appendChild(b);
    return li;
  }
  const _needText = c => DigAltar.tr('need', { b: loc((_cat(c.need) || {}).names) || c.need });   // #295 : atelier à construire avant
  const _whyText = (w, c) => (w === 'need' ? `🔒 ${_needText(c)}` : w === 'room' ? `📐 ${tr('no_room')}` : w === 'res' ? `✕ ${tr('lack_res')}` : tr('soon'));
  const _builtText = c => (c.maxCount > 0 ? tr('built_n', { n: c.built, m: c.maxCount }) : tr('built_u', { n: c.built }));
  function _catItem(c) {
    const why = _blockers(c), st = why.length ? why.map(w => [w, _whyText(w, c)]) : [['ok', `✓ ${tr('bp_can')}`]];
    if (c.free) st.unshift(['ok', _freeText(c)]);   // #203
    else if (c.status === 'active' && _noCost(c.recipe)) st.push(['ok', tr('bp_free')]);   // #238
    if (c.status === 'active' && (c.built || c.maxCount !== 1)) st.push(['n', _builtText(c)]);
    if (NO_USE.includes(c.kind)) st.push(['later', tr('bp_later')]);
    return _catRow(c.id, _catArt(c), loc(c.names), `${c.w}×${c.h}`, st, () => { _sel.item = c.id; _msg = null; render(); try { _root.querySelector('.vil-scr-back').focus({ preventScroll: true }); } catch (_) {} });
  }
  /** Détail : rôle, coût ligne par ligne, motifs, puis « Construire » → placement sur la carte (rien n'est débité avant). */
  function _catDetail(c) {
    const why = _blockers(c), soon = why[0] === 'soon', box = el('div', 'vil-cat-detail'), head = el('div', 'vil-cat-head'), info = el('div', 'vil-cat-info');
    box.dataset.type = c.id;
    info.appendChild(el('span', 'vil-cat-n', [`${c.w}×${c.h}`, ...(c.status === 'active' && c.maxCount !== 1 ? [_builtText(c)] : [])].join(' · ')));
    if (loc(c.descriptions)) info.appendChild(el('span', 'vil-desc', loc(c.descriptions)));
    head.append(_catArt(c), info); box.appendChild(head);
    if (soon) { box.appendChild(el('p', 'vil-cat-state', tr('soon'))); return box; }
    if (why.includes('room')) {
      const tip = el('div', 'vil-cat-tip'); tip.appendChild(el('p', null, `📐 ${tr('no_room_tip')}`));
      if (_fields().length) tip.appendChild(el('p', null, tr('no_room_field')));   // #235
      if (_growAt()) tip.appendChild(btn(tr('no_room_go'), 'vil-btn vil-btn-small vil-cat-grow', _goGrow));
      box.appendChild(tip);
    }
    if (c.free || _noCost(c.recipe)) box.appendChild(el('p', 'vil-fo-free', c.free ? _freeText(c) : tr('bp_free')));   // #203, #238
    else { const { box: cost } = _upCost(c.recipe, c.test); cost.classList.add('vil-cat-cost'); box.appendChild(cost); }
    const foot = el('div', 'vil-cat-foot'), st = el('p', 'vil-cat-why'); st.id = `vil-why-${c.id}`;
    for (const w of why) st.appendChild(el('span', `is-${w}`, _whyText(w, c)));
    if (!why.length) st.appendChild(el('span', 'is-time', c.buildSec > 0 ? `⏱ ${_dur(c.buildSec).replace(/ 00 s$/, '')}` : tr('instant')));
    const go = btn(tr('build'), 'vil-btn vil-btn-primary vil-cat-go', () => _startPlace(c));
    go.disabled = why.length > 0; go.setAttribute('aria-describedby', st.id);
    foot.append(st, go); box.appendChild(foot);
    return box;
  }
  /** Bâtiment posé à améliorer : niveau actuel → suivant et état ; la fiche du bâtiment garde coût, durée et confirmation. */
  function _upItem(b) {
    const c = _cat(b.type) || { id: b.type, kind: b.kind, icon: '🏗️', names: {} }, nx = b.next, st = [['lv', tr('bp_lv', { a: b.level, b: b.work ? b.work.target : nx.level })]];
    if (b.work) { const w = _countdown(b.work, t => `🚧 ${t}`); w.setAttribute('aria-live', 'off'); st.push(w); }
    else {
      st.push(['time', nx.durationSec > 0 ? `⏱ ${_dur(nx.durationSec)}` : tr('instant')]);
      st.push(nx.needHouse ? ['res', DigSlots.tr('need_s', { n: nx.needHouse })] : nx.slotsFull ? ['busy', `🚧 ${tr('bp_busy')}`] : nx.free || _check(nx.recipe).ok ? ['ok', `✓ ${tr('bp_can_up')}`] : ['res', _whyText('res')]);
    }
    const li = _catRow(b.type, _catArt(c, b.level), loc(c.names) || b.type, '', st, () => _openScreen(b.id, { kind: 'catalog', mode: 'up', tab: _sel.tab }), 'vil-cat-up');
    li.dataset.id = b.id;
    return li;
  }
  /** Plus de place : montre la parcelle suivante sur la carte (à aménager, sinon en travaux, sinon niveau de maison) — rien n'est acheté. */
  const _growAt = () => (_data.buyable || [])[0] || _pws()[0] || (_data.lockedParcels || [])[0] || null;
  function _goGrow() { const p = _growAt(); _sel = p ? { kind: 'parcel', px: p.px, py: p.py } : null; _msg = null; render(); _fitOwned(); }
  /** Petite icône de catégorie : visuel existant, sinon pictogramme. */
  const CAT_ICO = { village: ['house-1', '🏠'], eggs: ['incubator-1', '🥚'], craft: ['crafting-1', '🛠️'], crops: ['crop-ble-ripe', '🌱'], deco: [null, '⛲'] };
  function _catTabBtn(k, on, go) {
    const [file, emoji] = CAT_ICO[k], b = btn('', `vil-cat-tab${on ? ' is-on' : ''}`, go, tr(`cat_${k}`)), i = el('span', 'vil-cat-tab-i', emoji);
    i.setAttribute('aria-hidden', 'true');
    if (A && file) { const im = el('img'); im.alt = ''; im.draggable = false; im.src = A.buildingUrl(file, 256); im.addEventListener('error', () => { i.textContent = emoji; }, { once: true }); i.replaceChildren(im); }
    b.appendChild(i);
    return b;
  }
  const _catScroll = { tab: null };   // dernière catégorie, et défilement par liste
  function _sheetCatalog() {
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:build');   // #164 : catalogue consulté
    _sheet.classList.add('is-catalog');
    const page = el('div', 'vil-cat-page'), m = _sheet.querySelector('.vil-msg'); page.id = 'vil-cat-page';
    if (m) page.appendChild(m);
    if (_sel.item) { page.appendChild(_catDetail(_cat(_sel.item))); _sheet.appendChild(page); return; }
    const up = _sel.mode === 'up', all = (_data.catalog || []).filter(_buildable), inTab = k => all.filter(c => _catTab(c) === k);
    // Construire / Améliorer
    const modes = el('div', 'vil-cat-modes'); modes.setAttribute('role', 'group'); modes.setAttribute('aria-label', tr('bp_title'));
    for (const k of ['build', 'up']) {
      const b = btn(tr(`bp_${k}`), `vil-cat-mode${_sel.mode === k ? ' is-on' : ''}`, () => { _sel = { kind: 'catalog', mode: k, tab: _sel.tab }; _msg = null; render(); const x = _sheet.querySelector('.vil-cat-mode.is-on'); if (x) x.focus(); });
      b.dataset.mode = k; b.setAttribute('aria-pressed', String(_sel.mode === k)); modes.appendChild(b);
    }
    _sheet.appendChild(modes);
    const list = el('ul', 'vil-cat');
    let key = 'up';
    if (up) for (const b of _upgradable()) list.appendChild(_upItem(b));
    else {
      const more = { crops: _data.crops }, tabs = CAT_TABS.filter(k => inTab(k).length || more[k]);
      if (!tabs.includes(_sel.tab)) _sel.tab = tabs.includes(_catScroll.tab) ? _catScroll.tab : tabs[0];
      const tab = _sel.tab, show = k => { _sel = { kind: 'catalog', mode: 'build', tab: k }; _msg = null; render(); const b = _sheet.querySelector('.vil-cat-tab.is-on'); if (b) b.focus(); };
      key = _catScroll.tab = tab;
      if (tabs.length) {
        const nav = el('div', 'vil-cat-tabs'); nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', tr('cat_tabs'));
        for (const k of tabs) {
          const b = _catTabBtn(k, k === tab, () => show(k));
          b.dataset.tab = k; b.id = `vil-cat-tab-${k}`; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === tab)); b.setAttribute('aria-controls', 'vil-cat-page'); b.tabIndex = k === tab ? 0 : -1;
          nav.appendChild(b);
        }
        nav.addEventListener('keydown', e => {
          const i = tabs.indexOf(tab), to = { ArrowRight: i + 1, ArrowLeft: i - 1 + tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
          if (to != null) { e.preventDefault(); show(tabs[to % tabs.length]); }
        });
        page.setAttribute('role', 'tabpanel'); page.setAttribute('aria-labelledby', `vil-cat-tab-${tab}`);
        _sheet.append(nav, el('h3', 'vil-cat-name', tr(`cat_${tab}`)));
      }
      for (const c of inTab(tab)) list.appendChild(_catItem(c));
      if (tab === 'crops' && _data.crops) list.prepend(_catRow('crops', _catTabBtn('crops', false).firstChild, tr('cr_title'), '', [], () => { _sel = { kind: 'crops' }; _msg = null; render(); }, 'vil-cat-crops'));
    }
    page.appendChild(list.childElementCount ? list : el('p', 'vil-muted vil-cat-empty', tr(up ? 'bp_none_up' : 'bp_none')));
    _sheet.appendChild(page);
    page.scrollTop = _catScroll[key] || 0;   // le nouveau rendu (stock, chantier fini) ou un retour ne fait pas remonter la liste
    page.addEventListener('scroll', () => { _catScroll[key] = page.scrollTop; }, { passive: true });
  }

  function _sheetBuilding() {
    const b = _data.buildings.find(x => x.id === _sel.id);
    if (!b) { _sel = null; _renderSheet(); return; }
    const c = _cat(b.type);
    _sheet.appendChild(_sheetHead(`${(c && c.icon) || '🏗️'} ${c ? loc(c.names) : b.type}`));
    if (c && loc(c.descriptions)) _sheet.appendChild(el('p', 'vil-desc', loc(c.descriptions)));
    let d = b.builtAt;
    try { d = new Date(`${String(b.builtAt).replace(' ', 'T')}Z`).toLocaleDateString(_lang(), { day: 'numeric', month: 'long' }); } catch (_) {}
    _sheet.appendChild(el('p', 'vil-muted', tr('bld_built', { d })));
    const row = el('div', 'vil-row');
    row.appendChild(btn(tr('bld_move'), 'vil-btn vil-btn-primary', () => _startMove(b)));
    _sheet.appendChild(row);
  }

  /**
   * #193 — pourquoi cette parcelle n'est pas achetable, d'après les règles du serveur (jamais une condition inventée) :
   * niveau de maison existant → ce niveau ; aucun niveau ne l'ouvre encore → future amélioration, sans bouton ;
   * maximum atteint ; sinon il manque seulement une parcelle voisine. `near` : la voisine manque AUSSI.
   */
  function _parcelLock(px, py) {
    if (_data.stage !== 'developing') return { why: 'parcel_house' };
    const h = _data.house, gp = _cfg().gridParcels, max = h ? h.maxRing : null;
    const ring = G.ringOf(G.originOf(_data.parcels, gp), px, py);
    if (max != null && ring > max) {
      const b = _data.buildings.find(x => x.id === h.buildingId) || {};
      const row = (b.table || []).find(r => r.level > h.level && ((r.effects || {}).maxRing ?? -1) >= ring);
      if (!row) return { why: 'parcel_future' };
      if (!_data.nextParcel) return { why: 'parcel_max' };
      return { why: b.work && b.work.target >= row.level ? 'parcel_need_work' : 'parcel_need_lvl', level: row.level, near: !G.isAdjacent(_data.parcels, px, py, gp) };
    }
    return { why: !_data.nextParcel ? 'parcel_max' : G.isAdjacent(_pws(), px, py, gp) ? 'pw_near' : 'parcel_far' };   // #233 : la voisine est déjà en travaux
  }
  // ── Aménagement de parcelles (#199, plusieurs à la fois #233) : payé au lancement, attribué par le serveur à l'échéance ──
  const _pws = () => (_data && _data.parcelWorks) || [];
  const _pwAt = (px, py) => _pws().find(w => w.px === px && w.py === py) || null;
  const _pwState = w => { const left = w.endsAt - _srvNow(); return { left, progress: Math.max(0, Math.min(1, 1 - left / Math.max(1, w.endsAt - w.startedAt))) }; };
  /** Ressource fabriquée manquante → son atelier (ou sa construction), dans sa ligne de coût. */
  function _craftLinks(box, recipe, crafted) {
    const own = (_data.have && _data.have.materials) || {}, rows = [...box.querySelectorAll('.vil-line[data-mat]')];
    return crafted.filter(c => (own[c.item] || 0) < (recipe.materials[c.item] || 0)).map(c => {
      const ingot = c.item === 'lingot_fer';
      const b = btn(`${c.built ? (ingot ? '🔥' : '🪵') : '🔨'} ${tr(c.built ? 'pw_make' : 'pw_build')}`, 'vil-btn vil-to-craft', () => {
        if (!ingot) { if (c.type === 'scierie') { _swItem = c.item; _swGo = 'saw'; } else _kyItem = c.item; _kyQty = _swQty = 1; }
        if (ingot && c.built) _goSmelt(); else goTo(c.type);
      }, tr(ingot ? (c.built ? 'ky_smelt' : c.type === 'fonderie' ? 'fo_build' : 'pw_forge') : c.built ? 'pw_plank' : 'pw_craft'));
      if (c.type === 'scierie' && !c.built) b.setAttribute('aria-label', DigCart.tr('saw_build'));   // #281
      const li = rows.find(r => r.dataset.mat === c.item);
      if (li) { li.classList.add('has-buy'); li.appendChild(b); }
      return b;
    });
  }
  function _pwFill(n) {
    const w = _pwAt(...n.dataset.pw.split(',').map(Number)); if (!w) return;
    const st = _pwState(w);
    n.querySelector('.vil-works-txt').textContent = st.left > 0 ? tr('pw_left', { t: _dur(Math.ceil(st.left / 1000)) }) : tr('scr_works_done');
    n.querySelector('.vil-works-fill').style.width = `${st.progress * 100}%`;
  }
  function _sheetWork(w) {
    _sheet.appendChild(_sheetHead(`🚧 ${tr('pw_title')}`));
    const n = el('p', 'vil-works'), bar = el('span', 'vil-works-bar'); n.dataset.pw = `${w.px},${w.py}`; n.setAttribute('role', 'status'); n.setAttribute('aria-live', 'off');
    bar.appendChild(el('span', 'vil-works-fill')); n.append(el('span', 'vil-works-txt'), bar);
    _pwFill(n); _sheet.appendChild(n); _helpedLine(_sheet, w);
    _sheet.appendChild(el('p', 'vil-muted', tr('pw_note')));
  }
  /** Terrain (#258) : parcelles acquises et en travaux, sur le maximum du niveau actuel de la maison. */
  function _landText() { const l = _data.house && _data.house.lands; return l ? tr('land_n', { n: l.owned, m: l.max }) + (l.reserved ? tr('land_works', { r: l.reserved }) : '') : ''; }
  let _pwTimer = 0, _pwSeen = '', _pwAsked = { k: '', t: 0 };
  /** Carte ouverte et chantiers en cours : comptes à rebours, carte redessinée quand une jauge ou un temps bouge, UNE relecture par échéance (le serveur conclut). */
  function _pwLive() {
    if (!_opened || _screen != null || !_pws().length) { if (_pwTimer) { clearInterval(_pwTimer); _pwTimer = 0; } return; }
    if (_pwTimer) return;
    _pwTimer = setInterval(async () => {
      if (!_opened || _screen != null || !_pws().length || !_stage) { clearInterval(_pwTimer); _pwTimer = 0; return; }
      if (document.visibilityState === 'hidden') return;
      const works = _pws(), seen = works.map(w => { const st = _pwState(w); return `${Math.floor(st.progress * 200)} ${_pwLeft(st.left)}`; }).join();
      if (_sheet) for (const n of _sheet.querySelectorAll('[data-pw]')) _pwFill(n);
      if (seen !== _pwSeen) { _pwSeen = seen; _draw(); }
      const due = works.filter(w => _pwState(w).left <= -400), up = _data.house && _data.buildings.find(x => x.id === _data.house.buildingId && x.work && x.work.endsAt - _srvNow() <= -400);   // maison finie : une place s'ouvre
      if (up) due.push(up);
      const k = due.map(w => `${w.px ?? 'm'},${w.py ?? w.work.target}`).join(' ');
      if (!due.length || _busy || _confirm || _mode !== 'view' || (_pwAsked.k === k && Date.now() - _pwAsked.t < 10_000)) return;
      _pwAsked = { k, t: Date.now() };
      const ok = await _load();
      if (!ok || !_opened || _screen != null || _busy || _confirm || _mode !== 'view') return;
      const got = works.filter(w => !_pwAt(w.px, w.py) && _data.parcels.some(p => p.px === w.px && p.py === w.py));
      if (got.length) { _msg = { text: tr(got.length > 1 ? 'pw_done_n' : 'pw_done'), kind: 'ok' }; _pwFx = { at: got, t0: performance.now() }; }
      render();
    }, 1000);
  }
  /** Temps restant court, sur la parcelle : « 5 h 12 », « 14 min », « 40 s ». */
  function _pwLeft(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000)), m = Math.ceil(sec / 60);
    return sec < 60 ? `${sec} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
  }
  let _pwFx = null;   // parcelles qui viennent d'être terminées : éclat doux, une fois
  function _drawPwFx(ctx, P, lw) {
    if (!_pwFx) return;
    const t = (performance.now() - _pwFx.t0) / 1100;
    if (t >= 1 || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)) { _pwFx = null; return; }
    const m = P * 0.5 * (1 - Math.min(1, t * 1.6)), z = P - 2 * m;
    ctx.globalAlpha = 1 - t; ctx.fillStyle = 'rgba(255,226,140,0.30)'; ctx.strokeStyle = '#ffe28c'; ctx.lineWidth = 3 * lw;
    for (const p of _pwFx.at) { ctx.fillRect(p.px * P + m, p.py * P + m, z, z); ctx.strokeRect(p.px * P + m, p.py * P + m, z, z); }
    ctx.globalAlpha = 1;
    requestAnimationFrame(() => _draw());
  }
  /** Chantier : terre retournée, quatre piquets, corde tendue et jauge. */
  function _drawWork(ctx, w, P) {
    const x = w.px * P, y = w.py * P, a = P * 0.12, w2 = P * 0.045, pts = [[x + a, y + a], [x + P - a, y + a], [x + P - a, y + P - a], [x + a, y + P - a]];
    ctx.fillStyle = 'rgba(122,86,48,0.62)'; ctx.fillRect(x + a, y + a, P - 2 * a, P - 2 * a);
    ctx.strokeStyle = 'rgba(70,46,22,0.45)'; ctx.lineWidth = P * 0.02; ctx.beginPath();
    for (let i = 1; i < 6; i++) { const ly = y + a + (P - 2 * a) * i / 6; ctx.moveTo(x + a * 1.6, ly); ctx.lineTo(x + P - a * 1.6, ly); }
    ctx.stroke();
    ctx.strokeStyle = '#f1dfb0'; ctx.lineWidth = P * 0.016; ctx.beginPath();
    pts.forEach(([px, py], i) => { const [nx, ny] = pts[(i + 1) % 4]; ctx.moveTo(px, py - w2 * 1.4); ctx.quadraticCurveTo((px + nx) / 2, (py + ny) / 2 - w2 * 0.4, nx, ny - w2 * 1.4); });
    ctx.stroke();
    for (const [px, py] of pts) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(px, py + w2 * 0.8, w2 * 1.1, w2 * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7d5830'; ctx.fillRect(px - w2 / 2, py - w2 * 2.4, w2, w2 * 3.2);
      ctx.fillStyle = '#d9552f'; ctx.fillRect(px - w2 / 2, py - w2 * 2.4, w2, w2 * 0.9);
    }
    const st = _pwState(w), size = P * cam.s, timed = size > 52;   // #233 : chaque parcelle porte son propre temps, dès qu'il est lisible
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (size > 34) { const fs = Math.min(P * 0.26, 30 / cam.s); ctx.font = `${fs}px sans-serif`; ctx.fillStyle = '#ffffff'; ctx.fillText('🚧', x + P / 2, y + P * (timed ? 0.36 : 0.47)); }
    if (timed) {
      const txt = _pwLeft(st.left), fs = Math.max(11, Math.min(16, size * 0.17)) / cam.s; ctx.font = `700 ${fs}px sans-serif`;
      const tw = Math.min(P * 0.94, ctx.measureText(txt).width + fs * 0.8), ty = y + P * 0.66;
      ctx.fillStyle = 'rgba(10,16,12,0.80)'; ctx.fillRect(x + (P - tw) / 2, ty - fs * 0.72, tw, fs * 1.44);
      ctx.fillStyle = '#ffe28c'; ctx.fillText(txt, x + P / 2, ty, P * 0.9);
    }
    _drawGauge(ctx, x, y, P, P, { state: 'run', progress: st.progress });
  }
  function _sheetParcel() {
    const { px, py } = _sel;
    const site = _pwAt(px, py); if (site) { _sheetWork(site); return; }
    const own = _data.parcels.find(p => p.px === px && p.py === py);
    const s = _cfg().parcelSize;
    if (own) {
      if (_data.crops && _data.stage === 'developing') { _sheetPlot(px, py, own); return; }
      _sheet.appendChild(_sheetHead(tr('parcel_owned', { i: own.ordinal + 1 })));
      _sheet.appendChild(el('p', 'vil-muted', tr('parcel_size', { s })));
      return;
    }
    const buyable = (_data.buyable || []).some(p => p.px === px && p.py === py);
    _sheet.appendChild(_sheetHead(buyable ? tr('parcel_title') : tr('parcel_locked')));
    const np = _data.nextParcel, works = buyable && np.durationSec > 0;
    if (!works) _sheet.appendChild(el('p', 'vil-muted', tr('parcel_size', { s })));
    if (!buyable) {
      const lk = _parcelLock(px, py), h = _data.house;
      _sheet.appendChild(el('p', 'vil-p', tr(lk.why, { n: lk.level })));
      if (lk.near) _sheet.appendChild(el('p', 'vil-muted', tr('parcel_need_near')));
      if (lk.level && h) _sheet.appendChild(btn(tr(lk.why === 'parcel_need_lvl' ? 'parcel_go_up' : 'parcel_go_see'), 'vil-btn vil-btn-wide vil-parcel-house', () => _openScreen(h.buildingId)));
      return;
    }
    const recipe = np.recipe, why = np.blocked && np.blocked.reason;
    const { box, ok } = _recipeBox(recipe);
    if (works) {   // #199 : travaux — recette compacte, durée, seule condition non remplie
      box.classList.add('vil-recipe-compact', 'vil-pw-box');
      _sheet.querySelector('.vil-sheet-head .vil-h').appendChild(el('span', 'vil-pw-time', tr('pw_time', { t: _crDur(np.durationSec) })));
    }
    _sheet.appendChild(box);
    if (np.replaced && np.replaced.length) _sheet.appendChild(el('p', 'vil-muted', tr('pw_swap', { items: np.replaced.map(_matName).join(', ') })));
    if (works && _data.house) _sheet.appendChild(el('p', 'vil-muted vil-land-n', _landText()));
    if (why === 'house_level') {
      _sheet.appendChild(el('p', 'vil-p vil-pw-why', tr('parcel_need_lvl', { n: np.blocked.needLevel })));
      if (_data.house) _sheet.appendChild(btn(tr('parcel_go_up'), 'vil-btn vil-btn-wide vil-parcel-house', () => _openScreen(_data.house.buildingId)));
      return;
    }
    if (why === 'parcel_works_full') {   // #233 : autant de chantiers que le niveau de la maison ; le coût reste affiché, avec ce qui manque
      const n = np.blocked, w = (_data.buildings.find(x => x.id === _data.house.buildingId) || {}).work, soon = w && w.target > n.active;
      _sheet.appendChild(el('p', 'vil-p vil-pw-why', tr('pw_full', { n: n.active, m: n.max })));
      _sheet.appendChild(el('p', 'vil-muted', soon ? tr('pw_full_soon', { n: w.target }) : n.needLevel ? tr('pw_full_up', { n: n.needLevel }) : tr('pw_full_wait')));
      if (soon || n.needLevel) _sheet.appendChild(btn(tr(soon ? 'parcel_go_see' : 'parcel_go_up'), 'vil-btn vil-btn-wide vil-parcel-house', () => _openScreen(_data.house.buildingId)));
      return;
    }
    const b = btn(tr(works ? 'pw_go' : 'buy_parcel'), 'vil-btn vil-btn-primary vil-btn-wide vil-parcel-go', () => {
      _msg = null;
      _pending = { path: '/api/village/parcel', body: { px, py, version: np.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, keepSel: works, ok: () => tr(works ? 'pw_ok' : 'ok_parcel') };
      _confirm = { text: works ? tr('pw_confirm', { cost: _costText(recipe), t: _crDur(np.durationSec) }) : tr('confirm_parcel', { cost: _costText(recipe) }), run: () => _send() };
      render();
    });
    b.disabled = !ok;
    const go = _craftLinks(box, recipe, np.crafted || []);
    _sheet.appendChild(b);
    if (!ok && !go.length) _sheet.appendChild(el('p', 'vil-muted', tr('missing_hint')));   // #193 : achetable, il manque seulement des ressources
  }

  function _spot() {
    if (!_ghost || !G) return { ok: false, reason: 'bad_coords', blocked: [] };
    return G.checkBuild(_cfg(), _data, { x: _ghost.x, y: _ghost.y, w: _ghost.w, h: _ghost.h, kind: _ghost.kind, ignoreId: _ghost.buildingId ?? null }, _cropRects());
  }
  const SPOT_TXT = { collision: 'spot_collision', not_owned: 'spot_not_owned', house_first_parcel: 'spot_house', out_of_world: 'spot_out', crop: 'spot_crop', field: 'spot_field', orchard: 'spot_orchard' };

  function _sheetPlace(m) {
    const moving = _mode === 'move';
    _sheet.appendChild(_sheetHead(tr(moving ? 'move_title' : 'place_title', { name: moving ? _ghost.name : `${_ghost.name} · ${_ghost.w}×${_ghost.h}` }), _cancelPlace));
    _sheet.appendChild(el('p', 'vil-muted', tr(moving ? 'move_hint' : 'place_hint')));
    const sp = _spot();
    const st = el('p', `vil-spot ${sp.ok ? 'is-ok' : 'is-bad'}`, sp.ok ? tr('spot_ok') : tr(SPOT_TXT[sp.reason] || 'spot_bad'));
    st.setAttribute('role', 'status');
    _sheet.appendChild(st);
    if (m) _sheet.appendChild(m);
    if (!moving) {
      const c = _cat(_ghost.type);
      _sheet.querySelector('.vil-sheet-head .vil-h').appendChild(el('span', 'vil-pw-time', tr(_ghost.monumentId || (c && (c.free || _noCost(c.recipe))) ? 'mon_free' : 'instant')));
      if (c && c.recipe && !c.free && !_noCost(c.recipe)) _sheet.append(_upCost(c.recipe, c.test).box);
    }
    const pad = el('div', 'vil-pad');
    pad.appendChild(btn('←', 'vil-cbtn', () => _nudge(-1, 0), tr('left')));
    pad.appendChild(btn('↑', 'vil-cbtn', () => _nudge(0, -1), tr('up')));
    pad.appendChild(btn('↓', 'vil-cbtn', () => _nudge(0, 1), tr('down')));
    pad.appendChild(btn('→', 'vil-cbtn', () => _nudge(1, 0), tr('right')));
    _sheet.appendChild(pad);
    const row = el('div', 'vil-row vil-place-go');
    const c = _cat(_ghost.type);
    const afford = moving || !c || !c.recipe || _check(c.recipe, c.test).ok;
    const ok = btn(_busy ? tr('sending') : tr(moving ? 'confirm_move' : _ghost.monumentId ? 'mon_here' : 'confirm_build'), 'vil-btn vil-btn-primary', () => _confirmPlace());
    ok.disabled = _busy || !sp.ok || !afford;
    row.appendChild(ok);
    row.appendChild(btn(tr('cancel'), 'vil-btn', _cancelPlace));
    _sheet.appendChild(row);
  }

  // ── Cultures (#171) ───────────────────────────────────────────────
  // Une culture = une parcelle entière sans bâtiment. L'état affiché vient de VillageGrid.cropState (même calcul que le
  // serveur, qui décide seul) ; `_cropLive` rafraîchit compte à rebours et stade sans requête.
  const _cr = () => (_data && _data.crops) || null;
  const _srvNow = () => Date.now() - ((_data && _data._skew) || 0);
  const _cropAt = (px, py) => { const c = _cr(); return c ? c.plots.find(p => p.px === px && p.py === py) || null : null; };
  const _fields = () => (_cr() && _cr().fields) || [];   // #235 : champs vides, en attente de graine
  const _fieldAt = (px, py) => _fields().some(f => f.px === px && f.py === py);
  const _cropRects = () => { const c = _cr(), at = p => G.parcelRect(p, _cfg().parcelSize); return G ? [...(c ? [...c.plots.map(at), ..._fields().map(f => ({ ...at(f), empty: true }))] : []), ...(_or() ? _or().plots.map(o => ({ ...at(o), orchard: true })) : [])] : []; };
  const _crItem = id => (_cr() && _cr().items[id]) || { id, icon: '🌱', names: {} };
  const _crStock = id => (_cr() && _cr().stock[id]) || 0;
  const _crPlant = id => _cr().plants.find(p => p.id === id) || null;
  function _crImg(id, cls = '') {
    const it = _crItem(id);
    const im = el('img', `vil-crop-ico ${cls}`.trim());
    im.src = it.image || ''; im.alt = ''; im.decoding = 'async';
    im.addEventListener('error', () => im.replaceWith(el('span', 'vil-crop-ico', it.icon)), { once: true });
    return im;
  }
  function _crText(st) {
    return st.state === 'growing' ? tr('cr_growing', { t: _dur(Math.ceil(st.leftMs / 1000)) }) : tr(`cr_${st.state}`);
  }
  const _crDur = sec => (sec >= 3600 && sec % 3600 === 0 ? `${sec / 3600} h` : _dur(sec)).replace(/ 00( s)?$/, '');   // « 8 min », « 4 h » : pas de zéros inutiles
  let _cropTimer = 0, _cropSig = '', _cropGain = null, _cropFx = null;
  const _crSig = () => (_cr() ? _cr().plots.map(p => { const s = G.cropState(p, _srvNow()); return `${p.id}:${s.state}:${s.stage}`; })
    .concat(_cr().well.buckets.map(w => `w${w.id}:${G.wellState(w, _srvNow()).state}`)).join() : '') + (_or() ? _or().plots.map(o => `o${o.id}:${_orSt(o).state}`).join() : '');
  /** Minuterie unique (1 s) tant que la carte est visible et qu'une culture pousse ou qu'un seau se remplit ; changement de stade → redessin. */
  function _cropLive() {
    const on = _opened && _screen == null && _cr() && (_cr().plots.some(p => G.cropState(p, _srvNow()).state === 'growing')
      || _cr().well.buckets.some(w => G.wellState(w, _srvNow()).state === 'down') || (_or() && _or().plots.some(o => _orSt(o).nextMs > 0)));
    if (!on) { if (_cropTimer) { clearInterval(_cropTimer); _cropTimer = 0; } return; }
    _cropSig = _crSig();
    if (_cropTimer) return;
    _cropTimer = setInterval(() => {
      if (!_opened || !_cr() || !_stage) { clearInterval(_cropTimer); _cropTimer = 0; return; }
      const sig = _crSig();
      if (sig !== _cropSig) { _cropSig = sig; if (!_busy && _mode === 'view' && !_confirm) render(); else _draw(); return; }
      if (_sheet) for (const n of _sheet.querySelectorAll('[data-crop]')) {
        const p = _cr().plots.find(x => String(x.id) === n.dataset.crop);
        if (p) _crFill(n, G.cropState(p, _srvNow()));
      }
      if (_sheet && _or()) for (const n of _sheet.querySelectorAll('[data-orch]')) { const o = _or().plots.find(x => String(x.id) === n.dataset.orch); if (o) _orFill(n, o); }   // #241
      if (_sheet && _data.compost) for (const n of _sheet.querySelectorAll('[data-fert]')) {   // #239 : gain du prochain engrais, à jour
        const p = _cr().plots.find(x => String(x.id) === n.dataset.fert);
        if (p) n.textContent = tr('cf_next', _fertNext(p));
      }
    }, 1000);
  }
  // ── Incubateurs sur la carte (#191) ─────────────────────────────────────────────────────────────
  // État reçu avec le village (ou, plus frais, avec l'écran de l'incubateur), extrapolé sans requête. Relecture seulement à une
  // transition (froid, soin dû, fin prévue), au retour dans l'onglet et toutes les 2 min (autre appareil) ; « prêt » = serveur seul.
  const INC_TICK = 2000, INC_RESYNC = 120_000, INC_MIN_GAP = 15_000;
  let _incTimer = 0, _incSigLast = '', _incAsked = 0;
  function _incOf(b) {
    if (!G || !_data || b.kind !== 'incubator') return { state: 'empty', progress: 0, due: false, count: 0 };
    return G.incGroup((_data.incubations || []).filter(i => i.buildingId === b.id), Date.now() - _data._incAt);
  }
  const _incAll = () => (_data && _data.buildings || []).map(_incOf).filter(s => s.state !== 'empty');
  const _incSig = () => _incAll().map(s => `${s.state}:${s.count}:${Math.floor(s.progress * 100)}`).join();
  function _incStop() { if (_incTimer) { clearInterval(_incTimer); _incTimer = 0; } }
  /** Au retour de l'écran de l'incubateur : ses données (caresse, charbon, éclosion) remplacent celles de la carte si plus fraîches. */
  function _incAdopt() {
    const l = _data && !_data.sandbox && typeof DigCreatures !== 'undefined' && DigCreatures.mapIncubations ? DigCreatures.mapIncubations() : null;
    if (l && l.at > _data._incAt) { _data.incubations = l.list; _data._incAt = l.at; }
  }
  async function _incSync() {
    if (!_opened || _screen != null || !_data || !hooks.api || Date.now() - _incAsked < INC_MIN_GAP) return;
    _incAsked = Date.now();
    let r = null;
    try { r = await hooks.api('GET', '/api/village'); } catch (_) { r = null; }
    if (!r || !r.ok || !_data || !_opened) return;
    if (_incAsked > _data._incAt) { _data.incubations = r.data.incubations || []; _data._incAt = Date.now(); }   // le reste de la vue suit ses propres chargements
    if (_screen == null) { _renderOverlay(); _draw(); }
  }
  function _incLive() {
    if (!_opened || _screen != null || !(_data.buildings || []).some(b => b.kind === 'incubator')) { _incStop(); return; }
    _incSigLast = _incSig();
    if (_incTimer) return;
    _incTimer = setInterval(() => {
      if (!_opened || _screen != null || !_data || !_stage) { _incStop(); return; }
      if (document.visibilityState === 'hidden') return;
      if (_incAll().some(s => s.due) || Date.now() - _data._incAt > INC_RESYNC) _incSync();
      const sig = _incSig();
      if (sig !== _incSigLast) { _incSigLast = sig; _renderOverlay(); _draw(); }
    }, INC_TICK);
  }
  /**
   * Jauge d'état d'un bâtiment (générique) : barre au bas de l'EMPRISE et pastille dans un coin, tailles bornées en pixels
   * d'écran — lisible à tout zoom, jamais sur un voisin. `st` = { state: 'run' | 'wait' | 'ready', progress }.
   */
  function _drawGauge(ctx, x, y, w, h, st, left) {
    const px = 1 / cam.s, side = Math.min(w, h), sp = side * cam.s;
    if (sp < 12) return;
    const color = st.state === 'ready' ? '#4cd964' : st.state === 'wait' ? '#ffb020' : '#ffd54a';
    if (sp >= 20) {
      const bw = w * 0.76, bh = Math.max(4, Math.min(8, sp * 0.07)) * px, bx = x + (w - bw) / 2, by = y + h - bh - Math.max(2, Math.min(6, sp * 0.04)) * px;
      _badges.push([bx - 1.5 * px, by - 1.5 * px, bw + 3 * px, bh + 3 * px]);
      ctx.fillStyle = 'rgba(10,16,12,0.88)'; ctx.fillRect(bx - 1.5 * px, by - 1.5 * px, bw + 3 * px, bh + 3 * px);
      ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = color; ctx.fillRect(bx, by, bw * Math.max(0, Math.min(1, st.progress)), bh);
    }
    if (st.state === 'run') return;
    const r = Math.max(5, Math.min(13, sp * 0.15)) * px, cx = left ? x + r * 1.25 : x + w - r * 1.25, cy = y + r * 1.25;
    _badges.push([cx, cy, r * 1.12]);
    ctx.fillStyle = st.state === 'ready' ? '#1f8f3a' : 'rgba(14,22,16,0.92)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = st.state === 'ready' ? '#ffffff' : color; ctx.lineWidth = r * 0.16; ctx.stroke();
    ctx.strokeStyle = st.state === 'ready' ? '#ffffff' : color; ctx.lineWidth = r * 0.28;
    ctx.beginPath();
    if (st.state === 'ready') { ctx.moveTo(cx - r * 0.45, cy + r * 0.02); ctx.lineTo(cx - r * 0.12, cy + r * 0.36); ctx.lineTo(cx + r * 0.46, cy - r * 0.34); }
    else { ctx.moveTo(cx, cy - r * 0.55); ctx.lineTo(cx, cy + r * 0.12); ctx.moveTo(cx, cy + r * 0.36); ctx.lineTo(cx, cy + r * 0.58); }
    ctx.stroke();
  }
  /** Bloc d'état réutilisé (fiche, liste) : texte, barre et prochain seau. */
  function _crFill(n, st) {
    n.querySelector('.vil-crop-state').textContent = _crText(st);
    n.querySelector('.vil-prog-fill').style.width = `${Math.floor(st.progress * 100)}%`;
    const p = _cr().plots.find(x => String(x.id) === n.dataset.crop);
    const nw = n.querySelector('.vil-crop-next');
    if (nw) nw.textContent = p && st.state === 'growing' && p.waterGiven < p.waterNeeded ? tr('cr_next_water', { t: _dur(Math.ceil(st.nextMs / 1000)) }) : '';
  }
  function _crStatus(p, next) {
    const st = G.cropState(p, _srvNow());
    const n = el('div', `vil-crop-st is-${st.state}`); n.dataset.crop = String(p.id);
    n.appendChild(el('span', 'vil-crop-state'));
    const bar = el('div', 'vil-prog'); bar.appendChild(el('span', 'vil-prog-fill')); n.appendChild(bar);
    if (next) n.appendChild(el('span', 'vil-muted vil-crop-next'));
    _crFill(n, st);
    return n;
  }
  function _crSend(path, body, ok, done, px, py) {
    _msg = null;
    _pending = { path: `/api/village/crop/${path}`, body: { ...body, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepSel: true, ok: () => ok, done: d => {
      if (px != null) _cropFx = { px, py, t0: performance.now() };
      if (done) done(d);
    } };
  }
  function _crHelp() {
    const h = el('details', 'vil-alch-help');
    h.appendChild(el('summary', null, `ⓘ ${tr('cr_help')}`));
    h.appendChild(el('p', 'vil-muted', tr('cr_help_txt')));
    return h;
  }
  let _crMore = false;   // « Autres graines » déplié
  /** Aucune graine : dit d'où elles viennent et mène aux Diglings (maison du village). */
  function _seedTip() {
    const box = el('div', 'vil-crop-tip'), house = (_data.buildings || []).find(b => b.kind === 'house');
    box.appendChild(el('p', 'vil-p', tr('cr_where')));
    const st = _cr().seedTrip;   // #227
    if (st) box.appendChild(el('p', 'vil-muted', tr(st.levelMax > 0 ? 'cr_where_pct' : 'cr_where_pct0', { p: num(st.pct), m: num(st.levelMax) })));
    if (st && st.series) box.appendChild(el('p', 'vil-muted', tr(st.series.n + 1 >= st.series.max ? 'cr_run_next' : 'cr_run', { n: num(st.series.n), m: num(st.series.max) })));
    if (_canFind('seeds')) box.appendChild(_findBtn('seeds', tr('cr_find'), 'vil-btn vil-btn-primary vil-btn-wide'));
    else if (house) box.appendChild(btn(tr('cr_diglings'), 'vil-btn vil-btn-primary vil-btn-wide', () => { _openScreen(house.id); _crOpen('list'); }));
    return box;
  }
  // ── Verger (#241) : une plante permanente par parcelle ; tout vient du serveur, l'état est calculé par VillageGrid.orchardState ──
  const _or = () => (_data && _data.orchard) || null;
  const _orAt = (px, py) => (_or() && _or().plots.find(o => o.px === px && o.py === py)) || null;
  const _orSt = o => G.orchardState(o, _srvNow());
  const _orPlant = id => (_or() && _or().plants.find(p => p.id === id)) || null;
  let _orAsk = null, _orGain = null;   // parcelle dont on regarde la préparation ; fruits tout juste récoltés (montrés une fois)
  function _orImg(id, cls = '') {
    const it = _or().items[id] || { icon: '🌳' }, im = el('img', `vil-crop-ico ${cls}`.trim()); im.src = it.image || ''; im.alt = ''; im.decoding = 'async';
    im.addEventListener('error', () => im.replaceWith(el('span', 'vil-crop-ico', it.icon)), { once: true }); return im;
  }
  function _orFill(n, o) {
    const st = _orSt(o); n.className = `vil-crop-st is-${st.state}`;
    n.querySelector('.vil-crop-state').textContent = tr(`or_${st.state}`, { t: _dur(Math.ceil(st.leftMs / 1000)) });
    const bar = n.querySelector('.vil-prog'); bar.hidden = st.state === 'ready'; bar.firstChild.style.width = `${Math.floor(st.progress * 100)}%`;
  }
  function _orStatus(o) {
    const n = el('div'), bar = el('div', 'vil-prog'); n.dataset.orch = String(o.id); bar.appendChild(el('span', 'vil-prog-fill')); n.append(el('span', 'vil-crop-state'), bar); _orFill(n, o); return n;
  }
  function _orSend(path, body, ok, done, px, py) {
    _crSend('', body, ok, done, px, py); _pending.path = `/api/village/orchard/${path}`;
  }
  const _orMeta = p => tr('or_meta', { t: _crDur(p.growMs / 1000).replace(/ /g, '\u00a0'), w: num(p.water), q: p.min === p.max ? num(p.min) : `${num(p.min)}–${num(p.max)}`, f: _crDur(p.fruitMs / 1000).replace(/ /g, '\u00a0') });
  const _orUses = p => ((p.uses || []).length ? tr('cr_use', { l: p.uses.map(u => tr(`cr_use_${u}`)).join(', ') }) : '');
  function _orHelp() { const h = el('details', 'vil-alch-help'); h.append(el('summary', null, `ⓘ ${tr('cr_help')}`), el('p', 'vil-muted', tr('or_help'))); return h; }
  function _orNoSeed(O) { return el('p', 'vil-muted vil-or-noseed', O.drop ? tr('or_noseed', { m: num(O.drop.minDepth), p: num(O.drop.chancePct) }) : tr('or_noseed0')); }
  /** Fiche d'une parcelle de verger : préparation, choix de la graine, pousse, fruits. */
  function _sheetOrchard(o) {
    const O = _or(), p = _orPlant(o.plant), st = _orSt(o), px = o.px, py = o.py;
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:orchard');
    if (_orGain) {
      const g = _orGain, box = el('div', 'vil-crop-gain'); _orGain = null; box.setAttribute('role', 'status');
      box.append(_orImg(g.item, 'is-new'), el('b', null, tr('or_got', { n: num(g.qty), item: loc((O.items[g.item] || {}).names) }))); _sheet.append(box, el('p', 'vil-muted vil-crop-seed', tr('or_stay')));
    }
    _sheet.append(_sheetHead(p ? loc(p.names) : tr('or_title')), _orStatus(o));
    if (O.closed) { _sheet.appendChild(el('p', 'vil-p', tr('or_closed'))); return; }
    const row = el('div', 'vil-row vil-crop-acts'), act = (label, cls, run, off) => { const b = btn(label, `vil-btn ${cls}`, run); b.disabled = _busy || !!off; row.appendChild(b); };
    if (st.state === 'ripe') act(tr('or_harvest'), 'vil-btn-primary vil-or-harvest', () => { _orSend('harvest', { orchardId: o.id }, '', d => { _orGain = d.result; _msg = null; }, px, py); _send(); });
    if (st.state === 'ready') {
      const own = O.plants.filter(x => x.seeds > 0);
      _sheet.appendChild(own.length ? el('p', 'vil-muted', tr('or_pick')) : _orNoSeed(O));
      const list = el('ul', 'vil-cat vil-crop-list');
      for (const x of own) {
        const li = el('li', 'vil-cat-item'), info = el('div', 'vil-cat-info'), name = loc(x.names);
        info.append(el('strong', null, `${name} ×${num(x.seeds)}`), el('span', 'vil-cost', `${tr(`or_${x.kind}`)} · ${_orMeta(x)}`), el('span', 'vil-muted vil-crop-use', _orUses(x)));
        if (x.family) info.children[1].before(el('span', 'vil-muted vil-crop-fam', `${x.family.icon} ${loc(x.family.names)}`));
        const wx = _sky(x.growMs, x.plainGrowMs); if (wx) info.appendChild(wx);   // #283
        const b = btn(tr(x.enabled ? 'cr_plant' : 'cr_paused'), 'vil-btn vil-btn-small vil-btn-primary vil-or-plant', () => {
          _orSend('plant', { orchardId: o.id, plant: x.id, version: O.version, ..._skyKey() }, tr('or_planted', { item: name }), null, px, py);
          _confirm = { text: tr('or_plant_ask', { item: name }), run: () => _send() }; render();
        }, `${tr('cr_plant')} — ${name}`);
        b.disabled = !x.enabled || _busy; li.append(_orImg(x.seed), info, b); list.appendChild(li);
      }
      _sheet.appendChild(list);
    }
    const water = _cr() ? _crStock(_cr().water) : 0, dry = p && !st.adult && o.waterGiven < o.waterNeeded;
    if (dry && water > 0) act(tr('cr_water', { n: num(water) }), 'vil-btn-primary', () => { _orSend('water', { orchardId: o.id }, tr('cr_ok_water'), null, px, py); _send(); });
    else if (dry && _cr()) row.appendChild(_wellBtn('vil-btn vil-btn-primary'));
    const C = _data.compost;
    if (C && C.owned > 0 && st.state === 'growing' && !st.adult && !o.boostPct) {   // un engrais au plus, pendant la pousse
      const next = _fertNext(G.orchardYoung(o));
      if (next.useful) act(tr('cf_use', { n: num(C.owned) }), 'vil-fert-use', () => {
        _orSend('fertilize', { orchardId: o.id, version: C.version }, '', d => { _msg = { text: `🌱 ${tr('cf_ok', { t: _exact(d.result.beforeMs - d.result.afterMs) })}`, kind: 'ok' }; }, px, py);
        _confirm = { text: tr('cf_ask', _fertNext(G.orchardYoung(o))), run: () => _send() }; render();
      });
    }
    if (st.state !== 'ripe') act(tr('or_remove'), 'vil-or-remove', () => {
      _orSend('remove', { orchardId: o.id }, tr('or_removed')); _confirm = { text: p ? tr('or_remove_ask', { item: loc(p.names) }) : tr('or_remove_ask0'), run: () => _send() }; render();
    });
    if (row.children.length) _sheet.appendChild(row);
    if (st.state === 'ripe') { const wx = _sky(o.nextFruitMs, o.plainFruitMs, 'fx_next'); if (wx) _sheet.appendChild(wx); }   // #283
    if (p) {
      const notes = [!st.adult && tr('cr_water_n', { a: o.waterGiven, b: o.waterNeeded }), !st.adult && o.boostPct && tr('or_fert', { p: num(o.boostPct) }), o.cycles > 0 && tr('or_cycles', { n: num(o.cycles) }), _orUses(p)].filter(Boolean);
      _sheet.appendChild(el('p', 'vil-muted', notes.join(' · ')));
    }
    _sheet.appendChild(_orHelp());
  }
  /** Préparation d'une parcelle libre ou d'un champ vide : ce que ça donne, coût, durée. Rien n'est débité avant la confirmation. */
  function _sheetPrepare(px, py) {
    const O = _or(), own = O.plants.filter(p => p.seeds > 0), t = _crDur(O.prepMs / 1000);
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:orchard');
    _sheet.append(_sheetHead(tr('or_title')), el('p', 'vil-p', tr('or_prep_txt')));
    _sheet.appendChild(own.length ? el('p', 'vil-muted', tr('or_have', { l: own.map(p => `${loc(p.names)} ×${num(p.seeds)}`).join(', ') })) : _orNoSeed(O));
    const { box, ok } = _recipeBox(O.recipe); box.classList.add('vil-recipe-compact'); _sheet.append(box, el('p', 'vil-smelt-gives', `⏱\u00a0${t.replace(/ /g, '\u00a0')}`));
    const go = btn(tr('or_prep_go'), 'vil-btn vil-btn-primary vil-btn-wide vil-or-go', () => {
      _orSend('prepare', { px, py, version: O.version }, '', () => { _orAsk = null; }, px, py);
      _confirm = { text: tr('or_prep_ask', { cost: _costText(O.recipe), t }), run: () => _send() }; render();
    });
    go.disabled = !ok || _busy; _sheet.append(go, btn(tr('cancel'), 'vil-btn vil-btn-wide', () => { _orAsk = null; _msg = null; render(); }), _orHelp());
  }
  /** Bouton « Préparer un verger » d'une parcelle ; mis en avant quand une graine attend. */
  function _orBtn(px, py) {
    const O = _or(); if (!O || O.closed) return null;
    const seed = O.plants.some(p => p.seeds > 0) && !O.plots.some(o => _orSt(o).state === 'ready');
    const b = btn(tr('or_prep'), `vil-btn vil-btn-wide vil-or-prep${seed ? ' vil-btn-primary' : ''}`, () => { _orAsk = { px, py }; _msg = null; render(); });
    b.dataset.discNode = 'vil:orchard'; b.disabled = _busy; return b;
  }
  /** Fiche d'une parcelle possédée : culture en cours, choix d'une graine, ou bâtiment présent. */
  function _sheetPlot(px, py, own) {
    const crop = _cropAt(px, py), C = _cr(), orch = _orAt(px, py);
    if (orch) { _orAsk = null; _sheetOrchard(orch); return; }   // #241
    if (_orAsk && (_orAsk.px !== px || _orAsk.py !== py || !_or() || _or().closed || crop)) _orAsk = null;
    if (_orAsk) { _sheetPrepare(px, py); return; }
    if (_cropGain) {                                     // récolte : objet gagné affiché une seule fois, animé
      const g = _cropGain; _cropGain = null;
      const box = el('div', 'vil-crop-gain'); box.setAttribute('role', 'status');
      box.appendChild(_crImg(g.item, 'is-new'));
      box.appendChild(el('b', null, tr('cr_ok_harvest', { n: num(g.qty), item: loc(_crItem(g.item).names) })));
      _sheet.textContent = ''; _sheet.appendChild(box);
      if (g.seed) {   // #227 : graine retrouvée, ou non
        const s = el('div', g.seedQty ? 'vil-crop-gain vil-crop-seed' : 'vil-muted vil-crop-seed'); s.setAttribute('role', 'status');
        if (g.seedQty) s.append(_crImg(g.seed, 'is-new'), el('b', null, tr('cr_seed_got', { item: loc(_crItem(g.seed).names) }))); else s.textContent = tr('cr_seed_none');
        _sheet.appendChild(s);
      }
    }
    if (crop) {
      const p = _crPlant(crop.plant), st = G.cropState(crop, _srvNow());
      _sheet.appendChild(_sheetHead(p ? loc(p.names) : crop.plant));
      _sheet.appendChild(_crStatus(crop, true));
      const row = el('div', 'vil-row vil-crop-acts');
      if (st.state === 'ripe') {
        const b = btn(tr('cr_harvest'), 'vil-btn vil-btn-primary', () => { _crSend('harvest', { cropId: crop.id }, '', d => { _cropGain = d.result; _msg = null; }, px, py); _send(); });
        b.disabled = _busy; row.appendChild(b);
      } else {
        if (crop.waterGiven < crop.waterNeeded) {
          const n = _crStock(C.water);
          const b = btn(tr('cr_water', { n: num(n) }), 'vil-btn vil-btn-primary', () => { _crSend('water', { cropId: crop.id }, tr('cr_ok_water'), null, px, py); _send(); });
          b.disabled = _busy || n < 1; row.appendChild(b);
        }
        const u = btn(tr('cr_uproot'), 'vil-btn', () => {
          _crSend('uproot', { cropId: crop.id }, tr('cr_ok_uproot'));
          _confirm = { text: `${tr('cr_uproot_confirm')}${crop.boostPct ? ` ${tr('cf_back')}` : ''}`, run: () => _send() }; render();
        });
        u.disabled = _busy; row.appendChild(u);
      }
      const fert = _crFertilizer(crop, st, px, py); if (fert && fert.act) row.prepend(fert.act);   // #239
      const dry = st.state !== 'ripe' && crop.waterGiven < crop.waterNeeded && _crStock(C.water) < 1;
      if (dry) row.prepend(_wellBtn('vil-btn vil-btn-primary'));
      _sheet.appendChild(row);
      if (crop.waterNeeded > 0) _sheet.appendChild(el('p', 'vil-muted', `${tr('cr_water_n', { a: crop.waterGiven, b: crop.waterNeeded })}${dry ? ` · ${tr('e_no_water')}` : ''}`));
      if (fert && fert.note) _sheet.appendChild(fert.note);
      if (crop.seedPct != null) _sheet.appendChild(el('p', 'vil-muted', tr('cr_seed_pct', { p: num(crop.seedPct) })));   // #227
      return;
    }
    const field = _fieldAt(px, py);
    _sheet.appendChild(_sheetHead(tr(field ? 'cr_field' : 'parcel_owned', { i: own.ordinal + 1 })));
    if (!G.parcelFree(_cfg(), _data.buildings, { px, py })) { _sheet.appendChild(el('p', 'vil-p', tr('cr_built'))); return; }
    const toOrch = _orBtn(px, py), first = toOrch && toOrch.classList.contains('vil-btn-primary'); if (first) _sheet.appendChild(toOrch);   // #241
    _sheet.appendChild(el('p', 'vil-muted', tr('cr_choose')));
    const list = el('ul', 'vil-cat vil-crop-list'), rest = el('ul', 'vil-cat vil-crop-list'), some = C.plants.some(p => _crStock(p.seed) > 0);
    for (const p of C.plants) {
      const n = _crStock(p.seed), name = loc(_crItem(p.seed).names);
      const li = el('li', `vil-cat-item${n < 1 ? ' is-empty' : ''}`);
      li.appendChild(_crImg(p.seed));
      const info = el('div', 'vil-cat-info');
      info.appendChild(el('strong', null, `${name} ×${num(n)}`));
      if (p.family) info.appendChild(el('span', 'vil-muted vil-crop-fam', `${p.family.icon} ${loc(p.family.names)}`));   // #283
      info.appendChild(el('span', 'vil-cost', tr('cr_meta', { t: _crDur(p.durationMs / 1000), w: num(p.water), a: num(p.min), b: num(p.max), p: num(p.chancePct) })));
      const wx = _sky(p.durationMs, p.plainMs); if (wx) info.appendChild(wx);
      if (C.speed > 1) info.appendChild(el('span', 'vil-muted', tr('cr_real', { s: num(C.speed), t: _crDur(p.minutes * 60) })));
      if ((p.uses || []).length) info.appendChild(el('span', 'vil-muted vil-crop-use', tr('cr_use', { l: p.uses.map(u => tr(`cr_use_${u}`)).join(', ') })));   // #240
      if (n < 1 && p.sources.length) info.appendChild(el('span', 'vil-muted vil-crop-src', `🧭 ${p.sources.map(loc).join(' · ')}`));   // où trouver cette graine (#170)
      li.appendChild(info);
      const b = btn(!p.enabled ? tr('cr_paused') : n < 1 ? tr('cr_noseed') : tr('cr_plant'), 'vil-btn vil-btn-small', () => {
        _crSend('plant', { px, py, plant: p.id, version: C.version, ..._skyKey() }, tr('cr_ok_plant', { item: loc(p.names) }), null, px, py);
        _confirm = { text: tr('cr_confirm', { item: name, p: num(p.chancePct) }), run: () => _send() }; render();
      }, `${tr('cr_plant')} — ${name}`);
      b.disabled = !p.enabled || n < 1 || _busy;
      li.appendChild(b);
      (some && n < 1 ? rest : list).appendChild(li);
    }
    if (!some && C.plants.some(p => p.sources.length)) _sheet.appendChild(_seedTip());   // en tête : rien à planter
    _sheet.appendChild(list);
    if (rest.children.length) {   // #240 : graines possédées en vue, le reste du catalogue à un tap
      const more = el('details', 'vil-crop-more'); more.open = _crMore; more.addEventListener('toggle', () => { _crMore = more.open; });
      more.append(el('summary', null, tr('cr_more', { n: num(rest.children.length) })), rest); _sheet.appendChild(more);
    }
    if (toOrch && !first) _sheet.appendChild(toOrch);
    if (field) {   // #235 : rendre le terrain constructible, sur demande et après confirmation
      const b = btn(tr('cr_clear'), 'vil-btn vil-btn-wide vil-field-clear', () => {
        _crSend('clear', { px, py }, tr('cr_ok_clear'));
        _confirm = { text: tr('cr_clear_ask'), run: () => _send() }; render();
      });
      b.disabled = _busy; _sheet.appendChild(b);
    }
    _sheet.appendChild(_crHelp());
  }
  /** #283 — durée du climat du jour face à la durée normale (null : aucun effet), et climat des durées affichées, joint au lancement. */
  const _sky = (ms, plain, key) => (typeof DigClimate === 'undefined' || !ms ? null : DigClimate.time(_data.climate, ms, plain, key));
  const _skyKey = () => (_data.climate ? { climate: _data.climate.key } : {});
  /** Climat du jour, ouvert depuis la carte. */
  function _sheetClimate() {
    if (!_data.climate || typeof DigClimate === 'undefined') { _sel = null; _renderSheet(); return; }
    const bar = DigClimate.bar(_data.climate); bar.open = true; _sheet.append(_sheetHead(DigClimate.say('title')), bar);
  }
  /** Vue d'ensemble : stock, cultures en cours (même sous un bâtiment), champs vides, parcelles libres. */
  function _sheetCrops() {
    const C = _cr();
    if (!C) { _sel = null; _renderSheet(); return; }
    _sheet.appendChild(_sheetHead(tr('cr_title')));
    _modeBadge(_sheet, 'crops');
    const bar = typeof DigClimate !== 'undefined' && DigClimate.bar(_data.climate); if (bar) _sheet.appendChild(bar);   // #283
    if (C.test) _sheet.appendChild(el('p', 'vil-muted vil-crop-test', tr('cr_sandbox')));
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:crops');   // #164 : écran consulté
    const chips = el('div', 'vil-crop-chips');
    for (const id of Object.keys(C.items)) {
      const n = _crStock(id);
      if (!n && id !== C.water) continue;
      const planned = C.items[id] && /^graine_/.test(id) && !C.plants.some(p => p.seed === id);
      const c = el('span', 'vil-chip vil-crop-chip'); c.title = `${loc(_crItem(id).names)}${planned ? ` — ${tr('cr_soon')}` : ''}`;
      c.setAttribute('aria-label', `${c.title} : ${n}`); c.setAttribute('role', 'img');
      c.appendChild(_crImg(id)); c.appendChild(el('b', null, num(n)));
      chips.appendChild(c);
    }
    _sheet.appendChild(chips);
    for (const p of C.plots) {
      const pl = _crPlant(p.plant), covered = !G.parcelFree(_cfg(), _data.buildings, p);
      const b = btn('', 'vil-crop-row', () => { _sel = { kind: 'parcel', px: p.px, py: p.py }; _msg = null; render(); }, loc(pl && pl.names));
      b.appendChild(_crImg(p.harvest));
      const t = el('span', 'vil-crop-row-txt');
      t.appendChild(el('b', null, `${loc(pl && pl.names)}${covered ? ` (${tr('cr_covered')})` : ''}`));
      t.appendChild(_crStatus(p));
      b.appendChild(t); b.appendChild(el('span', 'vil-dig-chev', '›'));
      _sheet.appendChild(b);
    }
    for (const f of _fields()) {   // #235
      const b = btn('', 'vil-crop-row vil-field-row', () => { _sel = { kind: 'parcel', px: f.px, py: f.py }; _msg = null; render(); }, `${tr('cr_field')} — ${tr('cr_field_wait')}`);
      const im = el('img', 'vil-crop-ico'), t = el('span', 'vil-crop-row-txt'); im.src = A.buildingUrl(A.FIELD_FILE, 256); im.alt = ''; im.decoding = 'async';
      t.append(el('b', null, tr('cr_field')), el('span', 'vil-crop-state', tr('cr_field_wait')));
      b.append(im, t, el('span', 'vil-dig-chev', '›'));
      _sheet.appendChild(b);
    }
    for (const o of _or() ? _or().plots : []) {   // #241
      const p = _orPlant(o.plant), name = p ? loc(p.names) : tr('or_title'), im = el('img', 'vil-crop-ico'), t = el('span', 'vil-crop-row-txt');
      const b = btn('', 'vil-crop-row vil-or-row', () => { _sel = { kind: 'parcel', px: o.px, py: o.py }; _msg = null; render(); }, name);
      im.src = A.buildingUrl(A.orchardFile(o.plant, _orSt(o).stage), 256); im.alt = ''; im.decoding = 'async';
      t.append(el('b', null, name), _orStatus(o)); b.append(im, t, el('span', 'vil-dig-chev', '›')); _sheet.appendChild(b);
    }
    if (_wellBuilding() || _cat(C.well.type)) _sheet.appendChild(_wellRow());
    if (_data.compost && (_compostB() || _cat(_data.compost.type))) _sheet.appendChild(_compostRow());   // #239
    const free = _data.parcels.filter(p => !_cropAt(p.px, p.py) && !_orAt(p.px, p.py) && !_fieldAt(p.px, p.py) && G.parcelFree(_cfg(), _data.buildings, p));
    if (!C.plots.length && !_fields().length && free.length) _sheet.appendChild(el('p', 'vil-p', tr('cr_none')));
    if (free.length) _sheet.appendChild(btn(`${tr('cr_plant')} · ${tr('cr_free', { n: num(free.length) })}`, 'vil-btn vil-btn-primary vil-btn-wide', () => { _sel = { kind: 'parcel', px: free[0].px, py: free[0].py }; _msg = null; render(); }));
    else if (!_fields().length) _sheet.appendChild(el('p', 'vil-muted', tr('cr_full')));
    const spot = [...free, ..._fields()][0], prep = spot && _or() && _or().plants.some(p => p.seeds > 0) ? _orBtn(spot.px, spot.py) : null;   // #241 : une graine de verger attend
    if (prep) { prep.addEventListener('click', () => { _sel = { kind: 'parcel', px: spot.px, py: spot.py }; }, true); prep.classList.remove('vil-btn-primary'); _sheet.appendChild(prep); }
    _sheet.appendChild(_crHelp());
  }
  // ── Puits (#172, #236) : un seul cycle, de 1 à 5 seaux selon le niveau, descendus puis remontés à la main ; le serveur décide, l'état vient de VillageGrid.wellState ──
  const _wellBuilding = () => (_data.buildings || []).find(b => b.kind === 'well') || null;
  const _bucket = id => (_cr() && _cr().well.buckets.find(w => w.buildingId === id)) || null;
  const _wellN = (k, n, v) => tr(n > 1 ? `${k}_n` : k, { n: num(n), ...v });
  const _wellText = (st, n) => (st.state === 'empty' ? tr('wl_empty') : _wellN(`wl_${st.state}`, n, { t: _dur(Math.ceil(st.leftMs / 1000)) }));
  function _toWell() { const b = _wellBuilding(); goTo(b ? b.type : _cr().well.type); }
  const _wellBtn = cls => btn(`🪣 ${tr(_wellBuilding() ? 'wl_go' : 'wl_build')}`, `${cls} vil-well-go`, _toWell);
  /** Ligne « Puits » de la vue Cultures : état du seau, ou construction. */
  function _wellRow() {
    const w = _wellBuilding(), bk = w && _bucket(w.id), b = btn('', 'vil-crop-row vil-well-row', _toWell, tr('wl_open'));
    const im = el('img', 'vil-crop-ico'); im.src = A.buildingUrl('well-1', 256); im.alt = ''; im.decoding = 'async';
    const t = el('span', 'vil-crop-row-txt');
    t.appendChild(el('b', null, tr('wl_open')));
    t.appendChild(el('span', 'vil-crop-state', w ? _wellText(G.wellState(bk, _srvNow()), bk ? bk.qty : 1) : tr('wl_build')));
    b.append(im, t, el('span', 'vil-dig-chev', '›'));
    return b;
  }
  // ── Composteur et engrais (#239) : un lot à la fois, puis un engrais par culture ; tout vient du serveur ──
  const _compostB = () => (_data.buildings || []).find(b => b.kind === 'compost') || null;
  const _compostReady = () => { const j = _data && _data.compost && _data.compost.job; return !!j && j.endsAt <= _srvNow(); };
  function _toCompost() { const b = _compostB(); goTo(b ? b.type : _data.compost.type); }
  function _fertImg(cls = '') { const it = _data.compost.item, im = el('img', `vil-crop-ico ${cls}`.trim()); im.src = it.image; im.alt = ''; im.decoding = 'async'; im.addEventListener('error', () => im.replaceWith(el('span', 'vil-crop-ico', it.icon)), { once: true }); return im; }
  /** Ligne « Composteur » de la vue Cultures : stock, lot en cours, ou construction. */
  function _compostRow() {
    const C = _data.compost, b = btn('', 'vil-crop-row vil-compost-row', _toCompost, tr('cp_open')), t = el('span', 'vil-crop-row-txt');
    const state = !_compostB() ? tr('cp_build') : _compostReady() ? tr('cp_ready') : C.job ? tr('cp_works', { t: _dur(_secLeft(C.job)) }) : tr('cp_stock', { n: num(C.owned), m: num(C.maxOwned) });
    t.append(el('b', null, tr('cp_open')), el('span', 'vil-crop-state', state));
    b.append(_fertImg(), t, el('span', 'vil-dig-chev', '›'));
    return b;
  }
  /** « 2 h 33 min 36 s » : durée exacte, sans unité nulle ni coupure de ligne. */
  function _exact(ms) {
    const s = Math.ceil(ms / 1000), p = [[Math.floor(s / 3600), 'h'], [Math.floor(s % 3600 / 60), 'min'], [s % 60, 's']].filter(x => x[0]).map(x => x.join(' '));
    return (p.join(' ') || '0 s').replace(/ /g, '\u00a0');
  }
  /** Effet du prochain engrais, au moment de l'appel. Heure de maturité seulement si l'eau versée suffit jusqu'au bout. */
  function _fertNext(crop) {
    const f = G.fertilized(crop, _data.compost.boostPct, _srvNow());
    const at = crop.waterGiven >= crop.waterNeeded && f.afterMs < 86_400_000 ? tr('cf_at', { h: new Date(Date.now() + f.afterMs).toLocaleTimeString(_lang(), { hour: '2-digit', minute: '2-digit' }) }) : '';
    return { ...f, a: _exact(f.beforeMs), b: _exact(f.afterMs), g: _exact(f.beforeMs - f.afterMs), at };
  }
  /** Engrais sur la fiche d'une culture : déjà posés (rappel), prochain (bouton et gain) ou à fabriquer. Rien pendant la soif ni à maturité. */
  function _crFertilizer(crop, st, px, py) {
    const C = _data.compost, on = crop.boostPct && st.state !== 'ripe' ? el('p', 'vil-muted vil-fert-on', tr('cf_on', { n: num(crop.boostCount || 1), p: num(Math.round(crop.boostPct * 10) / 10) })) : null;
    if (!C || st.state !== 'growing' || !(_compostB() || C.owned > 0)) return { note: on };
    if (C.owned < 1) { const b = btn(tr('cf_make'), 'vil-btn vil-fert-make', _toCompost); b.disabled = _busy; return { act: b, note: on }; }
    const next = _fertNext(crop); if (!next.useful) return { note: on };
    const note = el('div'), gain = el('p', 'vil-muted vil-fert-next', tr('cf_next', next)); gain.dataset.fert = String(crop.id); if (on) note.appendChild(on); note.appendChild(gain);
    const use = btn(tr('cf_use', { n: num(C.owned) }), 'vil-btn vil-btn-primary vil-fert-use', () => {
      _crSend('fertilize', { cropId: crop.id, version: C.version }, '', d => { _msg = { text: `🌱 ${tr('cf_ok', { t: _exact(d.result.beforeMs - d.result.afterMs) })}`, kind: 'ok' }; }, px, py);
      _confirm = { text: tr('cf_ask', _fertNext(crop)), run: () => _send() }; render();
    });
    use.disabled = _busy;
    return { act: use, note };
  }
  let _cpRecipe = null, _cpGot = 0;   // recette choisie ; engrais tout juste récupéré (animation, une fois)
  _screens.compost = box => {
    const C = _data.compost;
    if (!C) { box.appendChild(el('p', 'vil-soon-note', tr('cp_closed'))); return; }
    const job = C.job, ready = _compostReady(), lock = _busy || !!_confirm, got = _cpGot, name = loc(C.item.names); _cpGot = 0;
    const info = el('div', 'vil-fert-info'), txt = el('div', 'vil-fert-txt');
    txt.append(el('b', null, name), el('span', 'vil-muted', tr('cp_stock', { n: num(C.owned), m: num(C.maxOwned) })), el('span', null, `⏱ ${tr('cp_eff', { p: num(C.boostPct) })}`));
    info.append(_fertImg(got ? 'is-new' : ''), txt); box.appendChild(info);
    if (got) { const p = el('p', 'vil-smelt-gives vil-smelt-ready', tr('cp_got', { n: num(got) })); p.setAttribute('role', 'status'); box.appendChild(p); }
    if (ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', tr('cp_ready')); p.setAttribute('role', 'status'); box.appendChild(p);
      const go = btn(tr('cp_take', { n: num(job.qty) }), 'vil-btn vil-btn-primary vil-btn-wide vil-cp-act', () => {
        _msg = null;
        _pending = { path: '/api/village/compost/collect', body: { batchId: job.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: d => { _cpGot = d.result.qty; } };
        _send();
      });
      go.disabled = _busy; box.appendChild(go);
    } else if (job) box.appendChild(_countdown(job, t => `×${num(job.qty)} · ${tr('cp_works', { t })}`));
    else _compostForm(box, C, name, lock);
    if (C.owned > 0 && _cr() && _cr().plots.some(p => _fertNext(p).useful)) {
      const f = btn(tr('cp_use'), 'vil-btn vil-btn-wide vil-cp-use', () => { _closeScreen(false); _sel = { kind: 'crops' }; _msg = null; render(); }); f.disabled = lock; box.appendChild(f);
    }
    const h = el('details', 'vil-alch-help');
    h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', tr('cp_help'))); box.appendChild(h);
  };
  function _compostForm(box, C, name, lock) {
    const open = C.recipes.filter(r => r.enabled);
    if (!open.length) { box.appendChild(el('p', 'vil-muted', tr('al_paused'))); return; }
    const can = r => Object.entries(r.materials).every(([k, q]) => (_data.have.materials[k] || 0) >= q), r = open.find(x => x.id === _cpRecipe) || open.find(can) || open[0];
    if (open.length > 1) {
      const row = el('div', 'vil-row vil-alch-kind'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('cp_pick'));
      for (const x of open) { const b = btn(loc(x.names), `vil-btn${x.id === r.id ? ' is-on' : ''}`, () => { _cpRecipe = x.id; _msg = null; render(); }); b.setAttribute('aria-pressed', String(x.id === r.id)); b.disabled = lock; row.appendChild(b); }
      box.appendChild(row);
    }
    const cost = { coins: 0, gems: 0, fragments: 0, materials: r.materials }, time = _crDur(r.minutes * 60), { box: rb, ok } = _recipeBox(cost, _data.have.materials);
    rb.classList.add('vil-recipe-compact'); box.appendChild(rb);
    if (C.owned + r.output > C.maxOwned) { box.appendChild(el('p', 'vil-muted vil-po-full', tr('cp_full', { m: num(C.owned) }))); return; }
    box.appendChild(el('p', 'vil-smelt-gives', `→ ${num(r.output)} × ${name} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}`));
    const go = btn(tr('cp_go'), 'vil-btn vil-btn-primary vil-btn-wide vil-cp-act', () => {
      _msg = null;
      _pending = { path: '/api/village/compost/start', body: { recipe: r.id, version: C.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '' };
      _confirm = { text: tr('cp_confirm', { cost: _costText(cost), t: time }), run: () => _send() }; render();
    });
    go.disabled = !ok || lock; box.appendChild(go);
    _lackSources(box, C.sources, r.materials, lock);
  }
  // ── Pharmacie (#279) : trois remèdes, un à la fois ; le soin se fait depuis la fiche du malade ──
  const _remedyReady = () => { const j = _data && _data.pharmacy && _data.pharmacy.job; return !!j && j.endsAt <= _srvNow(); };
  let _phPick = null, _phGot = null;   // remède choisi ; { id, qty } tout juste récupéré (animation, une fois)
  _screens.pharmacy = box => {
    const P = _data.pharmacy, t = DigClimate.say;
    if (!P) { box.appendChild(el('p', 'vil-soon-note', t('p_closed'))); return; }
    const job = P.job, ready = _remedyReady(), lock = _busy || !!_confirm, got = _phGot, by = id => P.remedies.find(r => r.id === id), sick = P.remedies.reduce((n, r) => n + r.sick, 0); _phGot = null;
    const can = r => r.enabled && r.owned + r.output <= P.maxOwned && Object.entries(r.materials).every(([k, q]) => (_data.have.materials[k] || 0) >= q);
    const sel = by(job ? job.remedy : _phPick) || P.remedies.find(r => r.sick > r.owned) || P.remedies.find(can) || P.remedies[0];
    if (got) { const p = el('p', 'vil-smelt-gives vil-smelt-ready', t('p_got', { n: num(got.qty), r: loc(by(got.id).names) })); p.setAttribute('role', 'status'); box.appendChild(p); }
    const act = () => {
      if (ready) {
        const p = el('p', 'vil-smelt-gives vil-smelt-ready', t('p_ready')); p.setAttribute('role', 'status'); box.appendChild(p);
        const go = btn(t('p_take', { n: num(job.qty) }), 'vil-btn vil-btn-primary vil-btn-wide vil-ph-act', () => {
          _msg = null; _pending = { path: '/api/village/pharmacy/collect', body: { batchId: job.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: d => { _phGot = { id: d.result.remedy, qty: d.result.qty }; } }; _send();
        });
        go.disabled = _busy; box.appendChild(go); return;
      }
      if (job) { box.appendChild(_countdown(job, x => `${loc(sel.names)} · ${t('p_works', { t: x })}`)); return; }
      if (!sel.enabled) { box.appendChild(el('p', 'vil-muted', t('p_off'))); return; }
      if (sel.owned + sel.output > P.maxOwned) { box.appendChild(el('p', 'vil-muted', t('p_full', { m: num(sel.owned) }))); return; }
      const cost = { coins: 0, gems: 0, fragments: 0, materials: sel.materials }, time = _crDur(sel.minutes * 60), { box: rb, ok } = _recipeBox(cost, _data.have.materials); rb.classList.add('vil-recipe-compact'); box.appendChild(rb);
      const go = btn(`${t('p_go')} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}`, 'vil-btn vil-btn-primary vil-btn-wide vil-ph-act', () => {
        _msg = null; _pending = { path: '/api/village/pharmacy/start', body: { remedy: sel.id, version: P.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '' };
        _confirm = { text: t('p_ask', { r: loc(sel.names), cost: _costText(cost), t: time }), run: () => _send() }; render();
      });
      go.disabled = !ok || lock; box.appendChild(go); _lackSources(box, P.sources, sel.materials, lock);
    };
    const list = el('div', 'vil-ph-list'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', t('p_pick'));
    for (const r of P.remedies) {
      const b = btn('', `vil-ph${r === sel ? ' is-on' : ''}${got && got.id === r.id ? ' is-new' : ''}`, () => { _phPick = r.id; _msg = null; render(); }), im = el('img'), x = el('span', 'vil-ph-txt'); im.src = r.image; im.alt = '';
      x.append(el('b', null, loc(r.names)), el('small', null, `${t('p_treats')} : ${r.treats.map(c => `${c.type.icon || ''}\u00a0${loc(c.type.names)}`).join(', ')}`), el('small', r.sick ? 'is-sick' : null, [t('p_stock', { n: num(r.owned), m: num(P.maxOwned) }), r.sick ? `🤒 ${t('p_sick', { n: num(r.sick) })}` : ''].filter(Boolean).join(' · ')));
      b.append(im, x); b.setAttribute('aria-pressed', String(r === sel)); b.disabled = lock || !!job; list.appendChild(b);
    }
    box.appendChild(list); act();
    if (sick) _toDiglings(box, 'ph_mine', lock, t('p_mine')); else if (!job) box.appendChild(el('p', 'vil-muted', t('p_all')));
    const bar = DigClimate.bar(P.climate); if (bar) box.appendChild(bar);
    const h = el('details', 'vil-alch-help'); h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', t('p_help'))); box.appendChild(h);
  };
  // ── Atelier des arcanes (#263) : apprendre le sort, fabriquer du mana ; tout vient du serveur ──
  const _manaReady = () => { const j = _data && _data.magic && _data.magic.job; return !!j && j.endsAt <= _srvNow(); };
  /** Main experte (#160) : durée réelle d'une commande, en secondes, et sa mention. */
  const _craftS = (minutes, n, pct) => PlayerLevel.craftMs(minutes * 60_000 * n, pct || 0) / 1000;
  const _handTag = pct => (pct > 0 ? ` (${DigSkills.craftTag(pct)})` : '');
  let _manaGot = 0, _learnt = false;   // animation jouée une fois après la réponse du serveur
  _screens.arcane = box => {
    const M = _data.magic;
    if (!M) { box.appendChild(el('p', 'vil-soon-note', tr('mg_closed'))); return; }
    const lock = _busy || !!_confirm, ready = _manaReady(), got = _manaGot, fresh = _learnt; _manaGot = 0; _learnt = false;
    const send = (path, body, done) => { _msg = null; _pending = { path: `/api/village/magic/${path}`, body: { ...body, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: d => { done(d); if (typeof DigMagic !== 'undefined') DigMagic.load(); } }; };
    const info = el('div', 'vil-fert-info'), im = el('img', `vil-crop-ico${got || fresh ? ' is-new' : ''}`), txt = el('div', 'vil-fert-txt'); im.alt = ''; im.decoding = 'async'; im.src = M.learned ? M.images.mana : M.images.fragment;
    txt.append(el('b', null, M.learned ? tr('mg_stock', { n: num(M.mana), m: num(M.capacity) }) : tr('mg_spell')), el('span', 'vil-muted', tr('mg_spell_line', { d: num(M.spell.damage), p: num(M.spell.capPct), n: num(M.spell.mana) }))); info.append(im, txt); box.appendChild(info);
    const status = text => { const p = el('p', 'vil-smelt-gives vil-smelt-ready', text); p.setAttribute('role', 'status'); box.appendChild(p); };
    if (!M.learned) { const b = btn(tr('mg_learn'), 'vil-btn vil-btn-primary vil-btn-wide vil-mg-act', () => { send('learn', {}, () => { _learnt = true; }); _send(); }); b.disabled = lock; box.appendChild(b); }
    else {
      if (fresh) status(tr('mg_learnt'));
      if (got) status(tr('mg_got', { n: num(got) }));
      if (ready) { status(tr('mg_ready')); const b = btn(tr('mg_take', { n: num(M.job.qty) }), 'vil-btn vil-btn-primary vil-btn-wide vil-mg-act', () => { send('collect', { batchId: M.job.id }, d => { _manaGot = d.result.qty; }); _send(); }); b.disabled = _busy; box.appendChild(b); }
      else if (M.job) box.appendChild(_countdown(M.job, t => `+${num(M.job.qty)} · ${tr('mg_works', { t })}`));
      else if (M.mana + M.lot > M.capacity) box.appendChild(el('p', 'vil-muted vil-po-full', tr('mg_full')));
      else {
        const time = _crDur(M.minutes * 60), { box: rb, ok } = _recipeBox(M.cost); rb.classList.add('vil-recipe-compact');
        const b = btn(tr('mg_brew'), 'vil-btn vil-btn-primary vil-btn-wide vil-mg-act', () => { send('start', { version: M.version }, () => {}); _confirm = { text: tr('mg_ask', { cost: _costText(M.cost), n: num(M.lot), t: time }), run: () => _send() }; render(); });
        b.disabled = !ok || lock; box.append(rb, el('p', 'vil-smelt-gives', `→ +${num(M.lot)} mana · ⏱\u00a0${time.replace(/ /g, '\u00a0')}`), b);
      }
    }
    const h = el('details', 'vil-alch-help'); h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', tr('mg_help', { s: num(M.spell.cooldownSec) }))); box.appendChild(h);
  };
  let _wellFx = null;   // 'lower' | 'raise' : mouvement du seau joué une fois, après la réponse du serveur
  /** Écran du puits : conduit illustré, seau sur sa corde, état, action unique. */
  _screens.well = (box, b) => {
    const C = _cr();
    if (!C) { box.appendChild(el('p', 'vil-soon-note', tr('wl_closed'))); return; }
    const W = C.well, bk = _bucket(b.id), fx = _wellFx; _wellFx = null;
    const st = G.wellState(bk, _srvNow()), n = fx ? fx.qty : bk ? bk.qty : W.qty;   // cycle lancé : sa quantité figée, pas celle du niveau
    const scene = el('div', `vil-well is-${st.state}${fx ? ` fx-${fx.kind}` : ''}`);
    scene.style.backgroundImage = `url("${A.buildingUrl('well-shaft', 768)}")`;
    const line = el('div', `vil-well-line n${n}`);   // une corde et un seau par unité récoltée
    for (let i = 0; i < n; i++) {
      const rope = el('span', 'vil-well-rope'), pic = el('img', 'vil-well-bucket'); pic.alt = ''; pic.decoding = 'async';
      pic.src = A.buildingUrl(st.state === 'ready' || (fx && fx.kind === 'raise') ? 'well-bucket-full' : 'well-bucket-empty', 256);
      rope.appendChild(pic); line.appendChild(rope);
    }
    scene.appendChild(line); scene.appendChild(el('span', 'vil-well-water'));
    if (fx && fx.kind === 'raise') { const g = el('b', 'vil-well-gain', `+${num(fx.qty)} 💧`); g.setAttribute('role', 'status'); scene.appendChild(g); }
    box.appendChild(scene);
    const info = el('div', `vil-well-info is-${st.state}`);
    const txt = el('b', 'vil-crop-state', _wellText(st, n)); txt.setAttribute('aria-live', st.state === 'down' ? 'off' : 'polite'); info.appendChild(txt);
    const own = el('span', 'vil-chip vil-crop-chip'); own.appendChild(_crImg(C.water)); own.appendChild(el('b', null, tr('wl_stock', { n: num(_crStock(C.water)) }))); info.appendChild(own);
    box.appendChild(info);
    if (st.state === 'down') {
      const bar = el('div', 'vil-prog'), fill = el('span', 'vil-prog-fill'); bar.appendChild(fill); box.appendChild(bar);
      const upd = () => {
        const s = G.wellState(bk, _srvNow());
        if (s.state !== 'down') { if (!_busy) setTimeout(() => { if (_opened && _screen === b.id && !_busy) render(); }, 0); return _busy; }
        txt.textContent = _wellText(s, n); fill.style.width = `${s.progress * 100}%`;
        return true;
      };
      upd(); _tickers.push(upd); _startTick();
    } else {
      const up = st.state === 'ready';
      const go = btn(up ? _wellN('wl_raise', bk.qty) : `${_wellN('wl_lower', W.qty)} · ${W.qty > 1 ? `⏱ ${_crDur(W.durationMs / 1000)}` : tr('wl_meta', { t: _crDur(W.durationMs / 1000), n: num(W.qty) })}`, 'vil-btn vil-btn-primary vil-btn-wide vil-well-act', () => {
        _msg = null;
        _pending = { path: `/api/village/well/${up ? 'raise' : 'lower'}`, body: { buildingId: b.id, ...(up ? {} : _skyKey()), requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
          ok: () => '', done: d => { _wellFx = { kind: up ? 'raise' : 'lower', qty: d.result.qty }; } };
        _send();
      });
      go.disabled = _busy || (!up && !W.enabled);
      const wx = up ? null : _sky(W.durationMs, W.plainMs); if (wx) box.appendChild(wx);   // #283
      box.appendChild(go);
    }
    if (!W.enabled) box.appendChild(el('p', 'vil-muted', tr('wl_paused')));
    if (C.plots.some(p => p.waterGiven < p.waterNeeded) && _crStock(C.water) > 0) {
      box.appendChild(btn(tr('wl_crops'), 'vil-btn vil-btn-wide', () => { _closeScreen(false); _sel = { kind: 'crops' }; render(); _resize(); }));
    }
    const h = el('details', 'vil-alch-help');
    h.appendChild(el('summary', null, `ⓘ ${tr('cr_help')}`));
    h.appendChild(el('p', 'vil-muted', tr('wl_help_txt')));
    if (C.test) h.appendChild(el('p', 'vil-muted', `${tr('wl_test')}${C.speed > 1 ? ` · ${tr('cr_real', { s: num(C.speed), t: _crDur(W.minutes * 60) })}` : ''}`));
    box.appendChild(h);
  };
  /** Dessin d'un champ vide (#235, `p` sans plante) ou d'une culture : carré de terre + plante du stade, pastille 💧 (soif) ou 🧺 (mûre), petit rebond après une action. */
  function _drawCrop(ctx, p, P, lw) {
    const or = p.readyMs != null, st = or ? _orSt(p) : p.plant ? G.cropState(p, _srvNow()) : null;   // #241 : verger, même dessin
    const x = p.px * P, y = p.py * P, file = !A ? null : or ? A.orchardFile(p.plant, st.stage) : st ? A.cropFile(p.plant, st.stage) : A.FIELD_FILE;
    const want = A ? A.pickSize(A.BUILDING_SIZES, P * cam.s * _dpr) : 0;
    const im = file ? (A.image(A.buildingUrl(file, want)) || A.BUILDING_SIZES.map(z => (z === want ? null : A.image(A.buildingUrl(file, z)))).find(Boolean)) : null;
    let k = 1;
    if (_cropFx && _cropFx.px === p.px && _cropFx.py === p.py) {
      const t = (performance.now() - _cropFx.t0) / 520;
      if (t >= 1 || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)) _cropFx = null;
      else { k = 1 + Math.sin(t * Math.PI) * 0.07; requestAnimationFrame(() => _draw()); }
    }
    const tall = or && st.adult && A.ORCHARD_TALL.includes(p.plant);   // arbre adulte : sa terre garde la taille des autres, le feuillage dépasse
    if (im && tall) { const s = P * 1.2 * k; ctx.drawImage(im, x + (P - s) / 2, y + P * 0.895 - s * 0.934, s, s); }
    else if (im) { const s = P * k; ctx.drawImage(im, x + (P - s) / 2, y + (P - s) / 2, s, s); }
    else {
      ctx.fillStyle = '#5b3a22'; ctx.fillRect(x + P * 0.06, y + P * 0.06, P * 0.88, P * 0.88);
      ctx.font = `${P * 0.4}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (st) ctx.fillText(or ? '🌳' : st.stage === 'sown' ? '🌱' : _crItem(p.harvest).icon, x + P / 2, y + P / 2);
    }
    if (!st) return;
    if (or) {
      if (st.state === 'preparing') _drawGauge(ctx, x, y, P, P, { state: 'run', progress: st.progress });
      const m = { ripe: '🧺', ready: '🌱', sown: '💧', thirsty: '💧' }[st.state]; if (m) _mark(ctx, m, x + P, y, P, m === '🧺' ? '#ffd54a' : m === '💧' ? '#8fd3ff' : '#b7e08a', lw);
      return;
    }
    const mark = st.state === 'ripe' ? '🧺' : st.state === 'growing' ? null : '💧';
    if (mark) _mark(ctx, mark, x + P, y, P, st.state === 'ripe' ? '#ffd54a' : '#8fd3ff', lw);
  }
  /** Pastille d'action attendue, dans le coin haut droit (x, y) d'une emprise de côté `side`. */
  function _mark(ctx, mark, x, y, side, color, lw) {
    if (side * cam.s < 28) return;
    const r = Math.min(side * 0.16, 15 / cam.s), cx = x - r * 1.25, cy = y + r * 1.25;
    _badges.push([cx, cy, r * 1.12]);
    ctx.fillStyle = 'rgba(14,22,16,0.88)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2 * lw; ctx.stroke();
    ctx.font = `${r * 1.15}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
    ctx.fillText(mark, cx, cy + r * 0.08);
  }

  // ── Écran dédié d'un bâtiment (#136, 18/12) ─────────────────────────────────
  // Infrastructure commune : en-tête, niveau, travaux, amélioration, déplacement. Le contenu MÉTIER vient de
  // `_screens[kind]` (maison ici ; incubateur, forge, ferme… plus tard, chacun son écran et son état).
  // La carte n'est pas détruite : elle est cachée, sa caméra et son zoom sont retrouvés tels quels au retour.
  function _stopTick() { if (_tick) { clearInterval(_tick); _tick = 0; } _tickers = []; }
  function _openScreen(id, ret = null) {
    _alTab = null; DigSlots.reset(); _tnMany = null;   // #228, #297
    _swTab = _swGo; _swGo = null;   // #296
    _scrRet = ret; _screen = id; _sel = null; _msg = null; _confirm = null; _pending = null; _crReset(); _crLoaded = false; _forgeTab = _data && _data.forgeTrial && !(_smeltReady() && !_trialReady()) ? 'trial' : _smeltReady() && !ret && !_foundryB() ? 'smelt' : 'pick'; _smQty = 1;
    render();
    try { const b = _data && (_data.buildings || []).find(x => x.id === id); if (b && typeof DigDiscover !== 'undefined') DigDiscover.visit(`vil:b:${b.type}`); } catch (_) {}
    try { const s = _root && _root.querySelector('.vil-bscreen'); if (s) { s.scrollTop = 0; const b = s.querySelector('.vil-scr-back'); if (b) b.focus(); const u = ret && s.querySelector('.vil-up-sec'); if (u) u.scrollIntoView({ block: 'nearest' }); } } catch (_) {}   // #212 : depuis « Améliorer », la section voulue est à l'écran
  }
  function _closeScreen(redraw = true) {
    const ret = _scrRet, from = _screen; _scrRet = null;
    _alQty = {}; _incBox = null; try { if (typeof DigCreatures !== 'undefined' && DigCreatures.stopIncubator) DigCreatures.stopIncubator(); } catch (_) {}
    _screen = null; _confirm = null; _pending = null; _msg = null; _stopTick(); _crReset(); _incAdopt();
    const s = _root && _root.querySelector('.vil-bscreen');
    if (s) s.remove();
    if (_stage) _stage.hidden = false;
    if (redraw && ret) { _sel = ret; render(); _resize(); _catFocus(from); return; }
    if (redraw) { render(); _resize(); try { _canvas && _canvas.focus({ preventScroll: true }); } catch (_) {} }
  }
  function _dur(sec) {
    sec = Math.max(0, Math.round(sec));
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
    if (d) return `${d} j ${h} h`.replace(' 0 h', '');
    if (h) return `${h} h ${String(m).padStart(2, '0')}`;
    return m ? `${m} min ${String(x).padStart(2, '0')} s` : `${x} s`;
  }
  function _effText(kind, eff) {
    if (!eff) return '';
    if (kind === 'house' && Number.isFinite(eff.maxRing)) return tr('eff_ring');
    if (kind === 'incubator' && Number.isFinite(eff.slots)) return tr('inc_slots', { n: eff.slots });   // #216
    if (kind === 'sanctuary' && Number.isFinite(eff.tier)) return tr('li_tier_eff', { r: _rarPl(eff.tier) });
    if (kind === 'crafting' && Number.isFinite(eff.tier)) {   // #182 : la clé ouverte par ce niveau
      const k = _data.chestKeys && _data.chestKeys.items.find(i => i.tier === eff.tier);
      return k ? tr('ky_tier_eff', { k: loc(k.names) }) : '';
    }
    if (kind === 'leather' && Number.isFinite(eff.tier)) {   // #256 : les modèles ouverts par ce palier
      const l = _data.leather ? _data.leather.items.filter(i => i.tier === eff.tier) : [];
      return l.length ? tr('ky_tier_eff', { k: l.map(i => loc(i.names)).join(', ') }) : '';
    }
    if ((kind === 'training' || kind === 'sawmill') && Number.isFinite(eff.slots)) return eff.slots > 1 ? DigSlots.tr(`e_${kind}`, { n: num(eff.slots) }) : DigSlots.tr('e_one');   // #297
    if (kind === 'foundry' && Number.isFinite(eff.stock)) {   // #203 : mêmes règles que le serveur (au plus 20 % de temps gagné)
      const it = _data.smelting && _data.smelting.recipes[0], m = it ? Math.max(it.minutes * 0.8, it.minutes - (eff.savedMin || 0)) : 0;
      return m ? `${eff.slots > 1 ? `${DigSlots.tr('e_foundry', { n: num(eff.slots) })} · ` : ''}${tr('fo_eff', { n: num(eff.stock), t: _each(m * 60) })}` : '';
    }
    if (kind === 'farm' && Number.isFinite(eff.seedBonus)) return tr('fm_eff', { n: num(eff.seedBonus) });   // #227
    if (kind === 'forge' && Number.isFinite(eff.tier)) return tr('f_tier_eff', { r: _rarPl(eff.tier) });
    return '';
  }
  // Forge #180 : palier n (1 commun … 5 légendaire) → libellés de rareté
  const RAR = ['commun', 'peu_commun', 'rare', 'epique', 'legendaire'];
  const _rarKey = t => RAR[Math.max(1, Math.min(5, Number(t) || 1)) - 1];
  const _rarPl = t => tr(`rar_${_rarKey(t)}`);
  const _rar1 = t => tr(`r1_${_rarKey(t)}`);
  let _forgeFilter = 'all';            // filtre de rareté de l'écran Forge (#180) : 'all' | 1…5
  /** Section titrée (composant commun) : renvoie le conteneur de contenu. */
  function _section(parent, title, cls = '') {
    const sec = el('section', `vil-sec ${cls}`.trim());
    if (title) sec.appendChild(el('h4', 'vil-sec-h', title));
    parent.appendChild(sec);
    return sec;
  }
  /** Maison (#193) : « Mes Diglings » juste sous le visuel ; terrain et parcelles se lisent sur la carte. */
  _screens.house = (box) => { _diglingsSection(box); };
  // ── « Mes Diglings » depuis la maison (#136, GO du propriétaire du 25/12) ─────────────────────────
  // Entrée compacte (nombre, portraits, états) → liste personnelle → fiche + expédition, sans quitter le village.
  // Tout le contenu vient de DigCreatures (mêmes données, cartes et actions que l'inventaire) : rien n'est dupliqué ici.
  const _C = () => (typeof DigCreatures !== 'undefined' && DigCreatures.mountMine ? DigCreatures : null);
  function _crReset() { _crSub = null; _crBox = null; try { const C = _C(); if (C) C.stopMine(); } catch (_) {} }
  function _diglingsSection(box) {
    const C = _C();
    if (!C) return;
    const sec = _section(box, C.tr('vm_title'), 'vil-sec-dig');
    const fill = () => {
      sec.querySelectorAll('.vil-dig').forEach(n => n.remove());
      const s = C.mineSummary();
      if (!s) { sec.appendChild(el('p', 'vil-muted vil-dig', C.tr('loading'))); return; }
      const best = C.bestiaryButton(() => _crOpen('best')); if (best) best.classList.add('vil-dig');   // #220 : utile aussi sans aucun Digling
      if (!s.count) { sec.appendChild(el('p', 'vil-muted vil-dig vil-dig-empty', s.empty)); if (best) sec.appendChild(best); return; }
      const b = btn('', `vil-dig vil-dig-tile${s.back ? ' has-loot' : ''}`, () => _crOpen('list'), `${C.tr('vm_open')} — ${s.label}${s.states.length ? ` · ${s.states.join(' · ')}` : ''}`);
      const pics = el('span', 'vil-dig-pics');
      for (const p of s.portraits) {
        const a = el('span', `cr-portrait vil-dig-ava variant-${p.variant}`, p.image ? null : p.icon);
        a.style.setProperty('--cr-color', p.color);
        if (p.image) { const im = el('img'); im.src = p.image; im.alt = ''; im.loading = 'lazy'; a.appendChild(im); }
        pics.appendChild(C.resonate(a, p.resonance));   // #215
      }
      b.appendChild(pics);
      const t = el('span', 'vil-dig-txt');
      t.appendChild(el('b', null, s.label));
      if (s.states.length) t.appendChild(el('span', 'vil-dig-states', s.states.join(' · ')));
      b.appendChild(t);
      b.appendChild(el('span', 'vil-dig-chev', '›'));
      sec.appendChild(b); if (best) sec.appendChild(best);
    };
    fill();
    // Relecture serveur à chaque ouverture de la maison (états, stamina, butin) ; l'entrée se remplit ensuite
    if (!_crLoaded) { _crLoaded = true; C.load().then(() => { if (sec.isConnected) fill(); }).catch(() => {}); }
  }
  /** Ouvre la liste ('list') ou la fiche d'un Digling (uuid) dans l'écran de la maison ; la carte reste intacte. */
  function _crOpen(sub) {
    _crSub = sub; _crBox = null; _msg = null; _confirm = null;
    render();
    try { const s = _root && _root.querySelector('.vil-bscreen'); if (s) { s.scrollTop = 0; const b = s.querySelector('.vil-scr-back'); if (b) b.focus(); } } catch (_) {}
  }
  /** #192 — fiche d'un Digling depuis un autre écran du village (éclosion) ; false si aucune maison construite. */
  function openDigling(uuid) {
    const h = _opened && _data && (_data.buildings || []).find(b => b.kind === 'house');
    if (!h || !_C()) return false;
    if (_screen != null) _closeScreen(false);
    _openScreen(h.id);
    _crOpen(uuid);
    return true;
  }
  /** Retour : fiche → liste → maison (jamais vers la Collection ni l'Inventaire). */
  function _crBack() {
    if (_C() && _C().mineUp()) return;   // #220 : espèce → bestiaire → liste
    const best = _crSub === 'best';
    if (_crSub && _crSub !== 'list' && !best) { _crOpen('list'); return; }
    _crReset(); _crLoaded = true;
    render();
    try { const s = _root && _root.querySelector('.vil-bscreen'); if (s) { const b = s.querySelector(best ? '.vil-sec-dig .cr-bopen' : '.vil-sec-dig .vil-dig-tile') || s.querySelector('.vil-scr-back'); if (b) b.focus(); } } catch (_) {}
  }
  function _renderDiglings(scr) {
    const C = _C();
    if (!C) { _crReset(); return false; }
    if (!_crBox || _crBox.dataset.sub !== String(_crSub)) {
      _crBox = el('div', 'vil-diglings'); _crBox.dataset.sub = String(_crSub);
      scr.appendChild(_crBox);
      C.mountMine(_crBox, { uuid: ['list', 'best'].includes(_crSub) ? null : _crSub, bestiary: _crSub === 'best', onPick: uuid => _crOpen(uuid), onNav: () => { render(); _pgFocus(); }, reload: _crSub === 'list' });
    } else scr.appendChild(_crBox);
    return true;
  }
  /**
   * Forge (#136, compacte depuis #202) : en-tête (niveau, amélioration en fenêtre), entrée de la Fonte, tuiles des
   * matériaux, puis UNE fiche — celle du matériau choisi. La Fonte (#181) est un écran à part du même bâtiment.
   */
  let _forgeTab = 'pick';              // vue affichée : 'pick' (Forge) | 'smelt' (Fonte) | 'trial' (#180, recette)
  let _fgSpec = 'power';               // spécialité affichée : 'power' (dégâts) | 'yield' (#204, quantité par bloc)
  let _fgTrack = null, _fgSeen = null; // matériau choisi ; niveaux au rendu précédent (animation d'un niveau acquis, une fois)
  const _inSmelt = () => _screen != null && _onSmelt() && !!_data && (_data.buildings || []).some(x => x.id === _screen && x.kind === 'forge');
  /** Passe de la Forge à la Fonte et retour : haut de l'écran, focus sur le bouton Retour. */
  function _forgeGo(tab) {
    if (_busy || _forgeTab === tab) return;
    _forgeTab = tab; _msg = null; _confirm = null; _pending = null; render();
    const s = _root && _root.querySelector('.vil-bscreen'), b = _root && _root.querySelector('.vil-scr-back');
    if (s) s.scrollTop = 0;
    if (b) try { b.focus({ preventScroll: true }); } catch (_) {}
  }
  _screens.forge = (box, b, c) => {
    const f = _data.forge;
    if (!f) { box.appendChild(el('p', 'vil-muted', tr('scr_no_effect'))); return; }
    if (_onSmelt()) {
      if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:smelt');
      _smeltScreen(box, _data.smelting); return;
    }
    if (_data.forgeTrial) {   // recette #180 (dormante) : essai et réel séparés
      const tabs = el('div', 'vil-tabs');
      for (const [id, label] of [['trial', tr('ft_tab')], ['pick', tr('ft_real')]]) {
        const t = btn(label, `vil-tab${_forgeTab === id ? ' is-on' : ''}`, () => _forgeGo(id));
        if (_forgeTab === id) t.setAttribute('aria-current', 'true');
        tabs.appendChild(t);
      }
      box.appendChild(tabs);
      if (_onTrial()) { _trialScreen(box, _data.forgeTrial); return; }
    }
    _fgHead(box, b, c);
    if (_data.smelting) { _fgSmeltLink(box, _data.smelting); _foPlace(box, false); }
    if (!f.open) box.appendChild(el('p', 'vil-soon-note', tr('f_soon')));
    // Accessibles d'abord, puis verrouillés par niveau de Forge requis
    const rank = t => (t.locked ? 10 + (t.locked.needLevel || 99) : 0), tracks = [...f.tracks].sort((x, y) => rank(x) - rank(y) || x.tier - y.tier);
    const tk = tracks.find(t => t.id === _fgTrack) || tracks.find(t => t.work) || tracks[0];
    if (tk) {
      _fgTiles(box, f, tracks, tk);
      _fgCard(box, f, tk, b);
    }
    const h = el('details', 'vil-alch-help');
    h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', tr('f_intro')), el('p', 'vil-muted', tr('f_rules')), el('p', 'vil-muted', tr('fg_dot')));
    if (_data.yields) h.appendChild(el('p', 'vil-muted', tr('fy_help')));
    box.appendChild(h);
  };
  /** En-tête : petit visuel, niveau (écrit une seule fois), amélioration du bâtiment ou travaux en cours. */
  function _fgHead(box, b, c) {
    const head = el('div', 'vil-fg-head vil-up-sec'), row = el('div', 'vil-fg-top'), art = _heroArt(b, c), info = el('div', 'vil-fg-info'), lv = art.querySelector('.vil-hero-lv');
    if (lv) lv.remove();
    info.appendChild(el('span', 'vil-scr-level', b.maxLevel > 1 ? tr('scr_level_max', { n: b.level, m: b.maxLevel }) : tr('scr_lvl_badge', { n: b.level })));
    if (b.levelsOn && !b.work) {
      if (b.next) { info.appendChild(_fgUpBtn(b, 'vil-up-go')); if (b.next.needHouse) info.appendChild(el('span', 'vil-need-house', DigSlots.tr('need', { n: b.next.needHouse }))); }   // #297
      else info.appendChild(el('span', 'vil-muted', tr('scr_max')));
    }
    row.append(art, info); head.appendChild(row);
    if (b.work) { head.appendChild(_countdown(b.work, t => tr('scr_works', { n: b.work.target, t }))); _helpedLine(head, b.work); }
    box.appendChild(head);
  }
  /** Bouton « Améliorer la Forge » : toujours ouvrable, la fenêtre montre coût, durée, déblocage et ce qui manque. */
  function _fgUpBtn(b, cls) {
    const nx = b.next, go = btn(tr('fg_up'), `vil-btn ${cls}`, () => {
      const instant = !(nx.durationSec > 0);
      _msg = null;
      _pending = { path: '/api/village/upgrade', body: { buildingId: b.id, requestId: _reqId(), expectRev: _data.rev, version: nx.version }, pay: true, keepScreen: true, quiet: true, at: 'up', ok: () => tr(instant ? 'ok_upgrade_now' : 'ok_upgrade') };
      _confirm = { modal: true, back: `.${cls}`, test: !!nx.free, title: tr('up_ttl', { n: nx.level }), gain: _upGain(nx.effects && nx.effects.tier), recipe: nx.recipe, note: nx.needHouse ? DigSlots.tr('need', { n: nx.needHouse }) : nx.slotsFull ? tr('scr_slots') : '',
        times: [tr('scr_duration', { t: instant ? tr('scr_instant') : _dur(nx.durationSec) })], run: () => _send() };
      render();
    });
    go.disabled = _busy;
    return go;
  }
  // ── Fonderie (#203) : même écran de fonte que la Forge, à son propre bâtiment ──
  const _foundryB = () => ((_data && _data.buildings) || []).find(b => b.kind === 'foundry') || null;
  /** Écran de la fonte : la Fonderie, sinon la Forge ; rien de construit → la fiche du bâtiment à construire. */
  function _goSmelt() {
    const f = _foundryB(), g = ((_data && _data.buildings) || []).find(b => b.kind === 'forge');
    if (f) { _openScreen(f.id); return; }
    if (g) { goTo(g.type); _forgeTab = 'smelt'; render(); return; }
    const c = (_data.catalog || []).find(x => x.kind === 'foundry' && x.status === 'active');
    goTo(c ? c.id : 'forge');
  }
  /** Droit de pose gratuit : bouton vers la fiche du catalogue (place libre ou non, tout y est dit). */
  function _foPlace(box, note = true) {
    const c = (_data.catalog || []).find(x => x.kind === 'foundry' && x.free);
    if (!c) return;
    const b = btn(tr('fo_place'), 'vil-btn vil-btn-wide vil-fo-place', () => goTo(c.id)); b.disabled = _busy;
    box.appendChild(b); if (note) box.appendChild(el('p', 'vil-muted vil-fo-note', tr('fo_note')));
  }
  _screens.foundry = box => {
    if (!_data.smelting) { box.appendChild(el('p', 'vil-muted', tr('scr_no_effect'))); return; }
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:smelt');
    _smeltScreen(box, _data.smelting);
  };
  /** Entrée de la Fonte : état du lot visible sans l'ouvrir. */
  function _fgSmeltLink(box, sm) {
    const go = btn('', `vil-fg-smelt${_smeltReady() ? ' is-ready' : ''}`, () => (_foundryB() ? _goSmelt() : _forgeGo('smelt'))), txt = el('span', 'vil-fg-smelt-txt'), st = el('span', 'vil-fg-smelt-st'), pic = el('img'), job = DigSlots.soonest(sm, _srvNow());
    pic.alt = ''; pic.decoding = 'async'; pic.src = A.buildingUrl(job && !job.paused ? 'furnace-on' : 'furnace-off', 256);
    go.dataset.discNode = 'vil:smelt';   // #164 : point « nouveau »
    const upd = () => {
      if (_smeltReady()) { st.textContent = sm.out.total ? tr('sm_out', { n: num(sm.out.total), m: num(sm.cap) }) : tr('sm_ready'); go.classList.add('is-ready'); return false; }
      if (!job) { st.textContent = tr('fg_smelt_sub'); return false; }
      st.textContent = tr('sm_works', { t: _dur(_secLeft(job)) });
      return true;
    };
    if (upd()) { _tickers.push(upd); _startTick(); }
    txt.append(el('b', null, tr('fg_smelt')), st);
    go.append(pic, txt, el('span', 'vil-fg-arrow', '›'));
    go.disabled = _busy;
    box.appendChild(go);
    if (typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);
  }
  /** Rendement réel de ce matériau (#204) ; null si fermé ou si le matériau n'en a pas. */
  const _yieldOf = id => (_data.yields && _data.yields.materials.find(m => m.id === id)) || null;
  /** Récolte par bloc : l'unité de base plus le bonus en centièmes. */
  const _perBlock = bonus => ((100 + bonus) / 100).toLocaleString(_lang(), { maximumFractionDigits: 2 });
  const _canPower = (f, t) => !!t.next && !!f.built && f.busy < f.slots && _check(t.next.recipe).ok;
  const _canYield = (f, t) => { const y = _yieldOf(t.id); return !!(y && y.next) && !t.locked && !!f.built && !_data.yields.busy && _check(y.next.recipe).ok; };
  function _fgTiles(box, f, tracks, tk) {
    const grid = el('div', 'vil-stones vil-fg-tiles'), seen = _fgSeen;
    grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', tr('ft_pick'));
    for (const t of tracks) {
      const on = t.id === tk.id, y = _yieldOf(t.id), work = t.work || (y && y.work), can = _canPower(f, t) || _canYield(f, t), need = t.locked && t.locked.needLevel;
      const lv = tr('f_lv', { n: t.level, m: t.maxLevel || '?' }), state = t.locked ? (need ? tr('f_locked', { n: need }) : tr('f_locked_none')) : `${lv}${y ? `, ${tr('fy_yield')} ${y.level} / ${y.maxLevel}` : ''}${work ? `, ${tr('fg_working')}` : can ? `, ${tr('fg_can')}` : ''}`;
      const b = btn('', `vil-key vil-stone vil-fg-tile is-${_rarKey(t.tier)}${on ? ' is-on' : ''}${t.locked ? ' is-locked' : ''}${work ? ' is-working' : ''}${can ? ' is-can' : ''}${seen && seen[t.id] < t.level + (y ? y.level : 0) ? ' is-new' : ''}`,
        () => { _fgTrack = t.id; _msg = null; render(); }, `${_matName(t.material)} — ${state}`);
      b.setAttribute('aria-pressed', String(on)); b.disabled = _busy; b.dataset.track = t.id;
      b.append(_matIco(t.material), el('b', 'vil-key-n', t.locked ? `🔒${need || ''}` : `${t.level}/${t.maxLevel || '?'}`));
      if (work) b.appendChild(el('span', 'vil-fg-work', '🔨'));
      grid.appendChild(b);
    }
    _fgSeen = Object.fromEntries(tracks.map(t => [t.id, t.level + ((_yieldOf(t.id) || {}).level || 0)]));   // Puissance ou Rendement gagné
    box.appendChild(grid);
  }
  /** Fiche du matériau choisi. Avec Rendement (#204) : deux choix, Puissance ou Rendement, chacun son niveau, son coût et son travail. */
  function _fgCard(box, f, tk, b) {
    const y = tk.locked ? null : _yieldOf(tk.id), onYield = !!y && _fgSpec === 'yield';
    const card = el('div', `vil-branch vil-fg-card${(onYield ? y.work : tk.work) ? ' is-working' : ''}`), head = el('div', 'vil-branch-head'), nm = el('div', 'vil-branch-name');
    nm.append(el('b', null, _matName(tk.material)));
    if (!y) nm.appendChild(el('span', 'vil-scr-level', tr('f_lv', { n: tk.level, m: tk.maxLevel || '?' })));   // sinon : niveaux sur les deux choix
    head.append(_matIco(tk.material), nm);
    if (f.tiers) head.appendChild(el('span', `vil-rar vil-rar-${_rarKey(tk.tier)}`, _rar1(tk.tier)));
    card.appendChild(head);
    if (tk.locked) {
      card.appendChild(el('p', 'vil-key-lock', tk.locked.needLevel ? tr('f_locked', { n: tk.locked.needLevel }) : tr('f_locked_none')));
      if (tk.locked.needLevel && b.levelsOn && b.next && !b.work) { const up = _fgUpBtn(b, 'vil-fg-unlock'); up.classList.add('vil-btn-wide', 'vil-btn-primary'); card.appendChild(up); }
    } else {
      if (y) _fgSpecs(card, f, tk, y);
      if (onYield) _fgYield(card, f, tk, y); else _fgPower(card, f, tk);
    }
    box.appendChild(card);
    if (onYield && typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:yield');
    else if (y && typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);
  }
  function _fgSpecs(card, f, tk, y) {
    const row = el('div', 'vil-fg-specs'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('fy_spec'));
    for (const [id, x, can] of [['power', tk, _canPower(f, tk)], ['yield', y, _canYield(f, tk)]]) {
      const on = _fgSpec === id, b = btn('', `vil-tab vil-fg-spec${on ? ' is-on' : ''}${can ? ' is-can' : ''}`, () => { _fgSpec = id; _msg = null; render(); const n = _root && _root.querySelector(`[data-spec="${id}"]`); if (n) try { n.focus({ preventScroll: true }); } catch (_) {} },
        `${tr(`fy_${id}`)} — ${tr('f_lv', { n: x.level, m: x.maxLevel || '?' })}${x.work ? `, ${tr('fg_working')}` : can ? `, ${tr('fg_can')}` : ''}`);
      b.dataset.spec = id; b.setAttribute('aria-pressed', String(on)); b.disabled = _busy;
      if (id === 'yield') b.dataset.discNode = 'vil:yield';
      b.append(el('b', null, tr(`fy_${id}`)), el('span', null, `${x.work ? '🔨 ' : ''}${x.level}/${x.maxLevel || '?'}`));
      row.appendChild(b);
    }
    card.appendChild(row);
  }
  /** Chiffres d'une spécialité : [libellé, valeur, unité]. */
  function _fgStats(card, list) {
    const stats = el('div', 'vil-fg-stats');
    for (const [label, value, unit] of list) { const s = el('div', 'vil-fg-stat'); s.append(el('span', null, label), el('b', null, value)); if (unit) s.appendChild(el('small', null, unit)); stats.appendChild(s); }
    card.appendChild(stats);
  }
  /** Pierres d'affinité manquantes → chemin direct vers le Sanctuaire (ou sa construction). */
  function _fgSanct(card, recipe, material) {
    const li = _data.lithomancy, st = li && li.items.find(i => i.material === material), need = st && recipe.materials[st.id];
    if (!need || li.test || st.owned >= need) return;
    const s = btn(tr('ft_sanct'), 'vil-btn vil-btn-wide vil-to-sanct', () => { _liItem = st.id; goTo('sanctuaire'); }, tr('ft_need'));
    s.disabled = _busy; card.appendChild(s);
  }
  function _fgYield(card, f, tk, y) {
    const nx = y.next, u = tr('fy_unit'), busy = _data.yields.busy;
    if (y.work) card.appendChild(_countdown(y.work, t => tr('fy_work', { n: y.work.target, t })));   // avant les chiffres : visible sans défiler à 320 px
    _fgStats(card, [[tr('fg_now'), _perBlock(y.bonus), u], ...(nx ? [[tr('fg_lv', { n: nx.level }), _perBlock(nx.bonus), u], [tr('fg_time'), _dur(nx.durationSec)]] : []), ...(y.work ? [[tr('fg_lv', { n: y.work.target }), _perBlock(y.workBonus), u]] : [])]);
    if (y.work) return;
    if (!nx) { card.appendChild(el('p', 'vil-muted', tr('fy_max', { b: _perBlock(y.bonus) }))); return; }
    const { box: rb, ok } = _recipeBox(nx.recipe);
    rb.classList.add('vil-recipe-compact', 'vil-up-cost'); card.appendChild(rb);
    if (busy) card.appendChild(el('p', 'vil-muted', tr('fy_busy', { mat: _matName(busy) })));
    _fgSanct(card, nx.recipe, tk.material);
    const go = btn(tr('fy_go', { n: nx.level }), 'vil-btn vil-btn-primary vil-btn-wide vil-fg-go', () => {
      _msg = null;
      _pending = { path: '/api/village/yield', body: { material: y.id, level: nx.level, version: _data.yields.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, keepScreen: true, quiet: true, at: 'card', ok: () => tr('fy_ok') };
      _confirm = { modal: true, back: '.vil-fg-go', icon: '⚒️', title: tr('fy_ttl', { n: nx.level, mat: _matName(tk.material) }), gain: tr('fy_gain', { n: nx.level, b: _perBlock(nx.bonus) }), recipe: nx.recipe,
        times: [tr('scr_duration', { t: _dur(nx.durationSec) })], run: () => _send() };
      render();
    });
    go.disabled = !ok || !!busy || _busy || !f.built;
    card.appendChild(go);
  }
  function _fgPower(card, f, tk) {
    const nx = tk.next, u = tr('fg_dmg'), aim = tk.work && (tk.table || []).find(r => r.level === tk.work.target);
    if (tk.work) card.appendChild(_countdown(tk.work, t => tr('f_works', { n: tk.work.target, t })));
    _fgStats(card, [[tr('fg_now'), `+${num(tk.damage)}`, u], ...(nx ? [[tr('fg_lv', { n: nx.level }), `+${num(nx.damage)}`, u], [tr('fg_time'), _dur(nx.durationSec)]] : []), ...(aim ? [[tr('fg_lv', { n: aim.level }), `+${num(aim.damage)}`, u]] : [])]);
    if (tk.work) return;
    if (!nx) { if (f.open && tk.level > 0 && tk.level >= tk.maxLevel) card.appendChild(el('p', 'vil-muted', tr('f_max'))); return; }
    const { box: rb, ok } = _recipeBox(nx.recipe);
    rb.classList.add('vil-recipe-compact', 'vil-up-cost');
    card.appendChild(rb);
    const other = f.busy >= f.slots && f.tracks.find(t => t.work);
    if (other) card.appendChild(el('p', 'vil-muted', tr('f_busy', { mat: _matName(other.material) })));
    _fgSanct(card, nx.recipe, tk.material);
    const go = btn(tr('f_go', { n: nx.level }), 'vil-btn vil-btn-primary vil-btn-wide vil-fg-go', () => {
      _msg = null;
      _pending = { path: '/api/village/forge', body: { track: tk.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, keepScreen: true, quiet: true, at: 'card', ok: () => tr('ok_forge') };
      _confirm = { modal: true, back: '.vil-fg-go', icon: '⛏️', title: tr('fg_ttl', { n: nx.level, mat: _matName(tk.material) }), gain: tr('f_next', { n: nx.level, d: num(nx.damage) }), recipe: nx.recipe,
        times: [tr('scr_duration', { t: _dur(nx.durationSec) })], run: () => _send() };
      render();
    });
    go.disabled = !ok || f.busy >= f.slots || _busy || !f.built;
    card.appendChild(go);
  }
  // ── Forge v3 de recette (#180) : pierres d'affinité de TEST, niveaux de TEST ; rien de réel, tout vient du serveur ──
  const _onTrial = () => _forgeTab === 'trial' && !!_data.forgeTrial;
  const _trialReady = () => { const f = _data && _data.forgeTrial; return !!f && f.tracks.some(t => t.work && t.work.endsAt <= _srvNow()); };
  let _ftTrack = 'pierre', _ftFx = null;   // branche choisie ; branche dont le niveau vient d'être récupéré (animation, une fois)
  function _trialScreen(box, f) {
    const fx = _ftFx; _ftFx = null;
    const job = f.tracks.find(t => t.work), open = f.tracks.filter(t => !t.locked), lock = _busy || !!_confirm;
    const tk = open.find(t => t.id === _ftTrack) || open[0], mat = _matName(tk.material);
    const send = (path, body, x = {}) => { _msg = null; _pending = { path: `/api/village/forge-trial/${path}`, body: { ...body, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', ...x }; };
    box.appendChild(el('p', 'vil-soon-note', tr('ft_note')));
    const grid = el('div', 'vil-stones'); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', tr('ft_pick'));
    for (const t of open) {
      const on = t.id === tk.id;
      const b = btn('', `vil-key vil-stone${on ? ' is-on' : ''}${fx === t.id ? ' is-new' : ''}`, () => { _ftTrack = t.id; _msg = null; render(); }, `${_matName(t.material)} — ${tr('ft_lv', { n: t.level, m: t.maxLevel })}`);
      b.setAttribute('aria-pressed', String(on)); b.disabled = lock;
      b.append(_matIco(t.stone), el('b', 'vil-key-n', `${t.level}/${t.maxLevel}`));
      grid.appendChild(b);
    }
    box.appendChild(grid);
    const ready = tk.work && tk.work.endsAt <= _srvNow();
    const card = el('div', `vil-branch vil-trial${tk.work ? ' is-working' : ''}`), info = el('div', 'vil-smelt-info');
    info.append(el('b', null, `${mat} · ${tr('ft_lv', { n: tk.level, m: tk.maxLevel })}`), el('span', 'vil-muted', tr('ft_stones', { n: num(f.stock[tk.stone]) })));
    card.append(info, el('p', tk.damage ? 'vil-branch-now' : 'vil-muted', tk.damage ? tr('ft_prev', { d: num(tk.damage), mat }) : tr('ft_none')));
    if (ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', tr('ft_ready', { n: tk.work.target })); p.setAttribute('role', 'status'); card.appendChild(p);
      const go = btn(tr('ft_collect', { n: tk.work.target }), 'vil-btn vil-btn-primary vil-btn-wide vil-trial-act', () => { send('collect', { track: tk.id }, { done: () => { _ftFx = tk.id; } }); _send(); });
      go.disabled = lock; card.appendChild(go);
    } else if (tk.work) card.appendChild(_countdown(tk.work, t => tr('ft_works', { n: tk.work.target, t })));
    else if (tk.next) {
      const nx = tk.next, cost = { coins: 0, gems: 0, fragments: 0, materials: nx.recipe.materials }, { box: rb, ok } = _recipeBox(cost, f.stock, true), t = _dur(nx.ms / 1000);
      rb.classList.add('vil-recipe-compact');
      card.append(el('p', 'vil-branch-next', `${tr('ft_next', { n: nx.level, d: num(nx.damage) })} · ⏱\u00a0${t.replace(/ /g, '\u00a0')}`), rb);
      const go = btn(tr('ft_go', { n: nx.level }), 'vil-btn vil-btn-primary vil-btn-wide vil-trial-act', () => {
        send('start', { track: tk.id, level: nx.level });
        _confirm = { text: tr('ft_confirm', { n: nx.level, mat, cost: _costText(cost), t }), run: () => _send() };
        render();
      });
      go.disabled = !ok || !!job || lock; card.appendChild(go);
      if (job) card.appendChild(el('p', 'vil-muted', tr('ft_busy', { mat: _matName(job.material) })));
      else if ((f.stock[tk.stone] || 0) < nx.recipe.materials[tk.stone]) {
        card.appendChild(el('p', 'vil-muted', tr('ft_need')));
        const s = btn(tr('ft_sanct'), 'vil-btn vil-btn-wide', () => { _liItem = tk.stone; goTo('sanctuaire'); }); s.disabled = lock; card.appendChild(s);
      }
      card.appendChild(el('p', 'vil-muted', tr('ft_plan', { cost: _costText({ coins: nx.recipe.coins, fragments: nx.recipe.fragments }), t: _dur(nx.realSec) })));
    } else card.appendChild(el('p', 'vil-muted', tr('f_max')));
    box.appendChild(card);
    if (f.refill) {
      const b = btn(tr('ft_refill'), 'vil-btn vil-btn-wide vil-trial-refill', () => { send('refill', {}, { ok: () => tr('ft_okrefill') }); _send(); });
      b.disabled = lock; box.appendChild(b);
    }
    // Bâtiment de TEST : ses paliers ouvrent les raretés ; le vrai bâtiment ne change pas
    const bl = f.building, sec = _section(box, tr('ft_bld', { n: bl.level, m: bl.maxLevel }), 'vil-trial-bld vil-up-sec');
    if (bl.work) sec.appendChild(_countdown(bl.work, t => tr('scr_works', { n: bl.work.target, t })));
    else if (bl.next) {
      const nx = bl.next, t = _dur(nx.ms / 1000), gain = _upGain(nx.tier);
      sec.append(el('p', 'vil-branch-next', `${tr('scr_next', { n: nx.level })} — ${gain} · ⏱\u00a0${t.replace(/ /g, '\u00a0')}`), _upCost(nx.recipe, true).box);
      const go = btn(tr('ft_up', { n: nx.level }), 'vil-btn vil-btn-wide vil-up-go', () => {
        send('upgrade', {}, { at: 'up' });
        _confirm = { modal: true, test: true, title: tr('up_ttl', { n: nx.level }), gain, recipe: nx.recipe, times: [tr('up_t_test', { t }), tr('up_t_real', { t: _dur(nx.realSec) })], run: () => _send() };
        render();
      });
      go.disabled = lock; sec.appendChild(go);
    } else sec.appendChild(el('p', 'vil-muted', tr('scr_max')));
    const locked = f.tracks.filter(t => t.locked);
    if (locked.length) {
      const d = el('details', 'vil-alch-help'), list = el('div', 'vil-locked-list');
      d.appendChild(el('summary', null, tr('li_more', { n: num(locked.length) })));
      for (const lv of [...new Set(locked.map(t => t.locked.needLevel))].sort((a, b) => (a || 99) - (b || 99))) {
        const row = el('div', 'vil-locked-row'), mats = el('span', 'vil-locked-mats');
        row.appendChild(el('b', 'vil-locked-h', lv ? tr('f_locked', { n: lv }) : tr('f_locked_none')));
        for (const t of locked.filter(x => x.locked.needLevel === lv)) { const m = el('span', 'vil-locked-mat'); m.append(_matIco(t.material), el('span', null, _matName(t.material))); mats.appendChild(m); }
        row.appendChild(mats); list.appendChild(row);
      }
      d.appendChild(list); box.appendChild(d);
    }
    const h = el('details', 'vil-alch-help');
    h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', tr('ft_help')), el('p', 'vil-muted', tr('ft_speed', { s: num(f.speed) })));
    box.appendChild(h);
  }
  // ── Fonte (#181, production unitaire #203) : un lot à la fois, un lingot par intervalle dans le stock prêt ; tout vient du serveur ──
  const _onSmelt = () => _forgeTab === 'smelt' && !!_data.smelting;
  /** Au moins un lingot à prendre (le serveur le confirme à la relecture). */
  const _smeltReady = () => { const s = _data && _data.smelting; return !!s && ((s.out && s.out.total > 0) || DigSlots.ready(s, _srvNow()).length > 0); };
  /** Commandes communes des cases d'emplacement (#297). */
  const _slotUi = art => ({ el, btn, num, now: _srvNow, dur: s => (s < 60 ? _dur(s) : _each(Math.ceil(s / 60) * 60)), lock: _busy || !!_confirm, art, pick: () => { _msg = null; render(); }, tick: f => { _tickers.push(f); _startTick(); } });
  const _each = sec => _dur(sec).replace(/ 00( s)?$/, '');
  /** Durée d'un lingot commencé maintenant : niveau de la Fonderie, niveau 1 sans elle. */
  const _smUnit = (sm, it) => { if (it.nowMs) return it.nowMs; const l = (sm.levels || []).find(x => x.level === sm.level); return l ? l.unitMs : it.unitMs; };
  let _smItem = null;                  // métal choisi (#287)
  let _smQty = 1, _smFx = null;        // quantité choisie ; 'light' | 'gain' : animation jouée une fois après la réponse
  function _smeltScreen(box, sm) {
    const { slot, job } = DigSlots.current('foundry', sm, _srvNow()), n = sm.out.total, full = n >= sm.cap, on = DigSlots.jobs(sm).some(j => !j.paused), fx = _smFx; _smFx = null;
    const it = (job && sm.recipes.find(r => r.id === job.recipe)) || sm.recipes.find(r => r.id === _smItem) || sm.recipes[0], name = loc(it.names);
    const scene = el('div', `vil-smelt${n ? ' is-ready' : ''}${on ? ' is-melting' : ''}${fx === 'light' ? ' fx-light' : ''}`);
    const pic = el('img', 'vil-smelt-pic'); pic.alt = ''; pic.decoding = 'async'; pic.src = A.buildingUrl(on ? 'furnace-on' : 'furnace-off', 768);
    scene.appendChild(pic);
    if (_foundryB()) scene.appendChild(el('span', 'vil-hero-lv', tr('scr_lvl_badge', { n: num(sm.level) })));
    if (n || fx === 'gain') {
      const out = el('div', `vil-smelt-out${fx === 'gain' ? ' fx-gain' : ''}`);
      for (const [id, q] of Object.entries(fx === 'gain' ? _smGain : sm.out.items)) {   // un métal par image (#287)
        const im = el('img'); im.src = (sm.recipes.find(r => r.id === id) || it).image; im.alt = ''; im.decoding = 'async';
        out.append(im, el('b', null, `${fx === 'gain' ? '+' : '×'}${num(q)}`));
      }
      scene.appendChild(out);
    }
    box.appendChild(scene);
    const info = el('div', 'vil-smelt-info');
    const label = el('b', n ? 'vil-smelt-ready' : null, tr('sm_out', { n: num(n), m: num(sm.cap) })); label.setAttribute('role', 'status');
    info.append(label, el('span', 'vil-muted', sm.recipes.length > 1 ? name : tr('sm_stock', { n: num(sm.stock[it.id]) })));
    box.appendChild(info);
    if (n) {
      const go = btn(tr('sm_collect', { n: num(n) }), 'vil-btn vil-btn-primary vil-btn-wide vil-smelt-take', () => {
        _msg = null;
        _pending = { path: '/api/village/smelt/collect', body: { requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
          ok: () => '', done: d => { _smGain = d.result.items || { [d.result.item]: d.result.qty }; _smFx = 'gain'; } };
        _send();
      });
      go.disabled = _busy;
      box.appendChild(go);
      const metals = Object.entries(sm.out.items);
      if (metals.length > 1) {   // #297 : un seul métal à la fois, si tu veux
        const r1 = el('div', 'vil-row vil-smelt-ones');
        for (const [id, q] of metals) {
          const m = sm.recipes.find(x => x.id === id) || it, b = btn('', 'vil-btn vil-smelt-one', () => {
            _msg = null; _pending = { path: '/api/village/smelt/collect', body: { item: id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: d => { _smGain = { [d.result.item]: d.result.qty }; _smFx = 'gain'; } }; _send();
          }, `${tr('sm_collect', { n: num(q) })} ${loc(m.names)}`), im = el('img');
          im.src = m.image; im.alt = ''; b.append(im, el('span', null, `×${num(q)}`)); b.disabled = _busy; b.dataset.metal = id; r1.appendChild(b);
        }
        box.appendChild(r1);
      }
    }
    DigSlots.grid(box, 'foundry', sm, _slotUi(j => { const r = sm.recipes.find(x => x.id === j.recipe) || it; return { src: r.image, n: `${num(j.made)}/${num(j.qty)}`, name: loc(r.names) }; }));   // #297
    if (sm.recipes.length > 1) box.appendChild(_smMetals(sm, it, job));
    if (job) {
      if (job.paused) { const p = el('p', 'vil-smelt-full', tr('sm_full')); p.setAttribute('role', 'status'); box.appendChild(p); }
      else box.appendChild(_countdown(job, t => tr('sm_works', { t })));
      box.appendChild(el('p', 'vil-muted vil-smelt-batch', tr('sm_batch', { n: num(job.made), m: num(job.qty) })));
    } else if (it.locked) { const p = el('p', 'vil-key-lock', DigMech.tr('lock', { n: num(it.needLevel) })); p.setAttribute('role', 'status'); box.appendChild(p);   // recette et stock visibles, l'amélioration est juste en dessous
      const { box: rb } = _recipeBox({ coins: 0, gems: 0, fragments: 0, materials: it.materials }, sm.stock); rb.classList.add('vil-recipe-compact'); box.append(rb, el('p', 'vil-smelt-gives', `→ ${tr('sm_gives', { n: 1, item: name })} · ⏱ ${tr('sm_each', { t: _each(_smUnit(sm, it) / 1000) })}`)); }
    else if (it.enabled) _smeltForm(box, sm, it, name, full, slot);
    if (!it.enabled) box.appendChild(el('p', 'vil-muted', tr('sm_paused')));
    if (!_foundryB()) _foPlace(box);
    const h = el('details', 'vil-alch-help');
    h.appendChild(el('summary', null, `ⓘ ${tr('al_help')}`));
    h.appendChild(el('p', 'vil-muted', tr('sm_help_txt')));
    if (sm.test) h.appendChild(el('p', 'vil-muted', `${tr('sm_test')}${sm.speed > 1 ? ` · ${tr('sm_real', { s: num(sm.speed), t: _dur(it.minutes * 60) })}` : ''}`));
    box.appendChild(h);
  }
  let _smGain = {};
  /** Métal à fondre (#287) : une case par recette, avec ce que tu possèdes déjà ; figé pendant un lot. */
  function _smMetals(sm, it, job) {
    const row = el('div', 'vil-keys has-4 vil-metals'), lock = _busy || !!_confirm || !!job; row.setAttribute('role', 'group'); row.setAttribute('aria-label', DigMech.tr('metal'));
    for (const r of sm.recipes) {
      const own = DigMech.tr('own', { i: loc(r.names), n: num(sm.stock[r.id]) }), b = btn('', `vil-key${r === it ? ' is-on' : ''}${r.locked ? ' is-locked' : ''}`, () => { _smItem = r.id; _smQty = 1; _msg = null; render(); }, r.locked ? `${own}. ${DigMech.tr('lock', { n: num(r.needLevel) })}` : own), im = el('img');
      b.setAttribute('aria-pressed', String(r === it)); b.disabled = lock; b.dataset.metal = r.id; im.src = r.image; im.alt = ''; im.decoding = 'async'; b.append(im, el('b', 'vil-key-n', num(sm.stock[r.id]))); row.appendChild(b);
    }
    return row;
  }
  /** Choix de la quantité : ingrédients et durée du lot, lancement confirmé. */
  function _smeltForm(box, sm, it, name, full, slot) {
    const can = Math.min(sm.maxQty, ...Object.entries(it.materials).map(([m, q]) => Math.floor((sm.stock[m] || 0) / q)));
    const n = _smQty = Math.max(1, Math.min(sm.maxQty, _smQty));
    const cost = _timesRecipe({ coins: 0, gems: 0, fragments: 0, materials: it.materials }, n), unit = _smUnit(sm, it), times = [tr('sm_each', { t: _each(unit / 1000) }), ...(n > 1 ? [tr('sm_total', { t: _each(unit * n / 1000) })] : [])];
    const { box: rb, ok } = _recipeBox(cost, sm.stock);
    rb.classList.add('vil-recipe-compact');
    box.appendChild(rb);
    box.appendChild(el('p', 'vil-smelt-gives', `→ ${tr('sm_gives', { n: num(n), item: name })} · ⏱ ${times.join(' · ')}`));
    if (full) box.appendChild(el('p', 'vil-smelt-full', tr('sm_wait')));
    const row = el('div', 'vil-row vil-alch-row'), lock = _busy || !!_confirm;
    const step = (txt, to, aria, off) => { const b = btn(txt, 'vil-btn vil-alch-step', () => { _smQty = to; _msg = null; render(); }, aria); b.disabled = off || lock; return b; };
    const go = btn(tr('sm_go', { n: num(n) }), 'vil-btn vil-btn-primary vil-alch-go vil-smelt-act', () => {
      _msg = null;
      _pending = { path: '/api/village/smelt/start', body: { recipe: it.id, qty: n, version: sm.version, requestId: _reqId(), expectRev: _data.rev, slot }, pay: true, quiet: true, keepScreen: true,
        ok: () => '', done: () => { DigSlots.reset('foundry'); _smQty = 1; _smFx = 'light'; } };
      _confirm = { modal: true, back: '.vil-smelt-act', title: tr('sm_ttl', { n: num(n), item: name }), recipe: cost, stock: sm.stock, times, run: () => _send() };
      render();
    });
    go.disabled = !ok || lock;
    row.append(step('−', n - 1, tr('sm_minus'), n <= 1), step('+', n + 1, tr('sm_plus'), n >= sm.maxQty), step(tr('sm_max'), Math.max(1, can), null, can <= 1 || n === can), go);
    row.children[2].classList.add('vil-smelt-max');
    box.appendChild(row);
  }
  // ── Atelier d'artisanat (#182) : une clé par coffre de la mine, un lot à la fois, tout vient du serveur ──
  const _keysReady = () => { const j = _data && _data.chestKeys && _data.chestKeys.job; return !!j && j.endsAt <= _srvNow(); };
  const _keyLock = k => (k.needLevel ? tr('ky_need', { n: k.needLevel }) : tr('soon'));
  let _kyItem = null, _kyQty = 1, _kyNew = null;   // clé choisie, quantité ; clé qui vient d'être récupérée (animation, une fois)
  _screens.crafting = (box) => {
    const ck = _data.chestKeys;
    if (!ck) { box.appendChild(el('p', 'vil-soon-note', tr('ky_off'))); return; }
    const job = ck.job, ready = _keysReady(), fresh = _kyNew; _kyNew = null;
    if (job) _kyItem = job.item;
    if (ck.moved) {   // #281 : les planches sont parties, le chemin est donné ici
      const p = el('div', 'vil-moved'), b = btn(ck.moved.built ? DigCart.tr('to_shop') : DigCart.tr('saw_build'), 'vil-btn vil-btn-wide vil-to-saw', () => { _swItem = 'planche_bois'; goTo(ck.moved.type); });
      b.disabled = _busy || !!_confirm; p.append(el('p', 'vil-muted', DigCart.tr('saw_moved')), b); box.appendChild(p);
    }
    const all = [...ck.items, ...(ck.planks || [])], it = all.find(i => i.id === _kyItem) || all[0], plank = !it.blockId, name = loc(it.names), lock = _busy || !!_confirm;
    const row = el('div', `vil-keys${all.length > 3 ? ' has-4' : ''}`); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('ky_pick'));
    for (const k of all) {
      const on = k.id === it.id;
      const b = btn('', `vil-key rarity-${k.rarity}${on ? ' is-on' : ''}${fresh === k.id ? ' is-new' : ''}`, () => { _kyItem = k.id; _kyQty = 1; _msg = null; render(); }, `${loc(k.names)} — ${k.locked ? `${_keyLock(k)}, ` : ''}${tr('ky_owned', { n: num(k.owned) })}`);
      if (k.locked) b.classList.add('is-locked');
      b.setAttribute('aria-pressed', String(on)); b.disabled = lock || !!job;
      const im = el('img'); im.src = k.image; im.alt = ''; im.decoding = 'async';
      b.append(im, el('b', 'vil-key-n', k.locked && !k.owned ? '🔒' : num(k.owned)));
      row.appendChild(b);
    }
    box.appendChild(row);
    const info = el('div', 'vil-smelt-info');
    let chest = it.blockId; try { chest = Blocks.displayName(Blocks.byId(it.blockId)); } catch (_) {}
    info.append(el('b', null, name), el('span', 'vil-muted', plank ? tr('pl_use') : tr('ky_opens', { chest })));
    box.appendChild(info);
    if (ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', tr(plank ? 'pl_ready' : 'ky_ready')); p.setAttribute('role', 'status'); box.appendChild(p);
      const go = btn(tr('ky_collect', { n: num(job.qty) }), 'vil-btn vil-btn-primary vil-btn-wide vil-key-act', () => {
        _msg = null;
        _pending = { path: '/api/village/keys/collect', body: { craftId: job.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
          ok: () => '', done: d => { _kyNew = d.result.item; if (typeof DigKeys !== 'undefined') DigKeys.load(); } };
        _send();
      });
      go.disabled = _busy;
      box.appendChild(go);
    } else if (job) box.appendChild(_countdown(job, t => `×${num(job.qty)} · ${tr('ky_works', { t })}`));
    else if (!it.enabled) box.appendChild(el('p', 'vil-muted', tr('ky_paused')));
    else if (it.locked) {   // recette visible, sans bouton : l'amélioration de l'atelier est juste en dessous
      box.appendChild(el('p', 'vil-key-lock', _keyLock(it)));
      const { box: rb } = _recipeBox({ coins: 0, gems: 0, fragments: 0, materials: it.materials }, ck.stock);
      rb.classList.add('vil-recipe-compact'); box.appendChild(rb);
    } else _keyForm(box, ck, it, name, lock);
    const h = el('details', 'vil-alch-help');
    h.appendChild(el('summary', null, `ⓘ ${tr('al_help')}`));
    h.appendChild(el('p', 'vil-muted', tr('ky_help_txt', { m: num(ck.maxOwned) })));
    if (ck.test) h.appendChild(el('p', 'vil-muted', `${tr('ky_test')}${ck.speed > 1 ? ` · ${tr('sm_real', { s: num(ck.speed), t: _dur(it.minutes * 60) })}` : ''}`));
    box.appendChild(h);
  };
  function _keyForm(box, ck, it, name, lock) {
    const plank = !it.blockId, max = Math.max(1, Math.min(ck.maxQty, plank ? ck.maxQty : ck.maxOwned - it.owned)), n = _kyQty = Math.max(1, Math.min(max, _kyQty));
    const cost = _timesRecipe({ coins: 0, gems: 0, fragments: 0, materials: it.materials }, n), time = _dur(it.unitMs * n / 1000);
    const { box: rb, ok } = _recipeBox(cost, ck.stock);
    rb.classList.add('vil-recipe-compact');
    box.appendChild(rb);
    const full = !plank && it.owned >= ck.maxOwned;
    box.appendChild(el('p', full ? 'vil-muted' : 'vil-smelt-gives', full ? tr('e_key_full') : `→ ${num(n)} × ${name} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}`));
    const row = el('div', 'vil-row vil-alch-row');
    const step = (txt, to, aria, off) => { const b = btn(txt, 'vil-btn vil-alch-step', () => { _kyQty = to; _msg = null; render(); }, aria); b.disabled = off || lock; return b; };
    const go = btn(tr(plank ? 'pl_go' : 'ky_go', { n: num(n) }), 'vil-btn vil-btn-primary vil-alch-go vil-key-act', () => {
      _msg = null;
      _pending = { path: '/api/village/keys/start', body: { item: it.id, qty: n, version: ck.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
        ok: () => '', done: () => { _kyQty = 1; } };
      _confirm = { text: tr('ky_confirm', { n: num(n), item: name, cost: _costText(cost), t: time }), run: () => _send() };
      render();
    });
    go.disabled = !ok || full || lock;
    row.append(step('−', n - 1, tr('sm_minus'), n <= 1), step('+', n + 1, tr('sm_plus'), n >= max), go);
    box.appendChild(row);
    // Lingots manquants : chemin direct vers le fourneau de la Forge (ou sa construction)
    const need = !plank && Object.keys(cost.materials).some(m => ck.refined[m] && (ck.stock[m] || 0) < cost.materials[m]);
    if (need && !full && _data.smelting) {
      const f = btn(tr('ky_smelt'), 'vil-btn vil-btn-wide vil-to-smelt', _goSmelt);
      f.disabled = lock; box.appendChild(f);
    }
    // #199 : bois manquant → les expéditions des Diglings, depuis la maison
    const house = plank && !ok && (_data.buildings || []).find(b => b.kind === 'house');
    if (house) { const f = btn(tr('pw_wood'), 'vil-btn vil-btn-wide vil-to-wood', () => { _openScreen(house.id); _crOpen('list'); }); f.disabled = lock; box.appendChild(f); }
  }
  // ── Scierie (#281) : planches et carriole, une fabrication par poste (#297) ; tout vient du serveur ──
  const _sawReady = () => !!_data && DigSlots.ready(_data.sawmill, _srvNow()).length > 0;
  let _swItem = null, _swQty = 1, _swNew = null;   // produit choisi, quantité ; produit tout juste récupéré (animation, une fois)
  _screens.sawmill = box => {
    const S = _data.sawmill, T = DigCart.tr;
    if (_data.charcoal) {   // #296 : deux files dans la même Scierie, chacune avec son état
      if (!S) { _ovenScreen(box, _data.charcoal); return; }
      _swTab ??= _ovenReady() && !_sawReady() ? 'oven' : 'saw'; _sawTabs(box);
      if (_swTab === 'oven') { _ovenScreen(box, _data.charcoal); return; }
    }
    if (!S) { box.appendChild(el('p', 'vil-soon-note', T('saw_off'))); return; }
    const { slot, job } = DigSlots.current('sawmill', S, _srvNow()), ready = DigSlots.isReady(job, _srvNow()), done = DigSlots.ready(S, _srvNow()), fresh = _swNew, lock = _busy || !!_confirm; _swNew = null; if (job) _swItem = job.item;
    DigSlots.grid(box, 'sawmill', S, _slotUi(j => { const k = S.items.find(i => i.id === j.item) || S.items[0]; return { src: k.image, n: `×${num(j.qty)}`, name: loc(k.names) }; }));   // #297
    if (done.length > 1) {
      const all = btn(DigSlots.tr('take_all', { n: num(done.length) }), 'vil-btn vil-btn-primary vil-btn-wide vil-take-all', () => { _msg = null; _pending = { path: '/api/village/sawmill/collect', body: { all: true, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: d => { _swNew = d.result.item; DigSlots.reset('sawmill'); } }; _send(); });
      all.disabled = _busy; box.appendChild(all);
    }
    const it = S.items.find(i => i.id === _swItem) || S.items[0], name = loc(it.names), row = el('div', `vil-saw${DigSlots.total(S) > 1 ? ' has-slots' : ''}`); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('ky_pick'));
    for (const k of S.items) {
      const on = k === it, b = btn('', `vil-key${on ? ' is-on' : ''}${fresh === k.id ? ' is-new' : ''}`, () => { _swItem = k.id; _swQty = 1; _msg = null; render(); }, `${loc(k.names)} — ${tr('ky_owned', { n: num(k.owned) })}`), im = el('img');
      b.setAttribute('aria-pressed', String(on)); b.disabled = lock || !!job; b.dataset.saw = k.id; im.src = k.image; im.alt = ''; im.decoding = 'async'; b.append(im, el('b', 'vil-key-n', num(k.owned))); row.appendChild(b);
    }
    const info = el('div', 'vil-smelt-info'), l = it.long; info.append(el('b', null, name), el('span', 'vil-muted', it.plank ? tr('pl_use') : T('saw_cart'))); box.append(row, info);
    if (l) box.appendChild(el('p', 'vil-saw-long', `${T('long')} : ⏱\u00a0${_crDur(l.durationMinutes * 60).replace(/ /g, '\u00a0')} · ⚡${num(l.staminaCost)} · ${T('times', { n: num(l.rounds) }).replace(/ /g, '\u00a0')}`));
    if (ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', it.plank ? tr('pl_ready') : T('saw_ready_c')), go = btn(tr('ky_collect', { n: num(job.qty) }), 'vil-btn vil-btn-primary vil-btn-wide vil-saw-act', () => {
        _msg = null; _pending = { path: '/api/village/sawmill/collect', body: { craftId: job.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: d => { _swNew = d.result.item; } }; _send();
      });
      p.setAttribute('role', 'status'); go.disabled = _busy; box.append(p, go);
    } else if (job) { box.appendChild(_countdown(job, t => `×${num(job.qty)} · ${tr('ky_works', { t })}`)); _altarBox(box, 'sawmill', job, lock); }   // #295
    else if (!it.enabled) box.appendChild(el('p', 'vil-muted', T('paused')));
    else {
      const n = _swQty = Math.max(1, Math.min(it.maxQty, _swQty)), cost = _timesRecipe({ coins: it.coins, gems: 0, fragments: 0, materials: it.materials }, n), time = _crDur(_craftS(it.minutes, n, it.pct)), { box: rb, ok } = _recipeBox(cost); rb.classList.add('vil-recipe-compact');
      const go = btn(it.plank ? tr('pl_go', { n: num(n) }) : `${T('saw_go')} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}`, `vil-btn vil-btn-primary vil-saw-act${it.maxQty > 1 ? ' vil-alch-go' : ' vil-btn-wide'}`, () => {
        _msg = null; _pending = { path: '/api/village/sawmill/start', body: { item: it.id, qty: n, slot, version: S.version, ...(it.pct === undefined ? {} : { pct: it.pct }), requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: () => { _swQty = 1; DigSlots.reset('sawmill'); } };
        _confirm = { text: tr('ky_confirm', { n: num(n), item: name, cost: _costText(cost), t: time }), run: () => _send() }; render();
      });
      go.disabled = !ok || lock; box.appendChild(rb); if (it.maxQty > 1) box.appendChild(el('p', 'vil-smelt-gives', `→ ${num(n)} × ${name} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}${_handTag(it.pct)}`));
      if (it.maxQty > 1) {
        const step = (txt, to, aria, off) => { const b = btn(txt, 'vil-btn vil-alch-step', () => { _swQty = to; _msg = null; render(); }, aria); b.disabled = off || lock; return b; }, r = el('div', 'vil-row vil-alch-row');
        r.append(step('−', n - 1, tr('sm_minus'), n <= 1), step('+', n + 1, tr('sm_plus'), n >= it.maxQty), go); box.appendChild(r);
      } else box.appendChild(go);
      const less = id => (_data.have.materials[id] || 0) < (cost.materials[id] || 0), way = (txt, cls, fn) => { const b = btn(txt, `vil-btn vil-btn-wide ${cls}`, fn); b.disabled = lock; box.appendChild(b); };
      if (less('planche_bois')) way(tr('pw_plank'), 'vil-to-plank', () => { _swItem = 'planche_bois'; _swQty = Math.min(S.items[0].maxQty, Math.max(1, cost.materials.planche_bois - (_data.have.materials.planche_bois || 0))); _msg = null; render(); });
      if (less('lingot_fer') && _data.smelting) way(tr('ky_smelt'), 'vil-to-smelt', _goSmelt);
      if (less('bois')) _toDiglings(box, 'pw_wood', lock);
    }
    if (!it.plank && it.owned && !job) _toDiglings(box, 'sw_long', lock, T('saw_send'));
    const h = el('details', 'vil-alch-help'); h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', T('saw_help')), ...(l ? ['once', 'h3', 'h4'].map(k => el('p', 'vil-muted', T(k))) : [])); box.appendChild(h);
  };
  // ── Four à charbon (#296) : page de la Scierie, file à part ; le charbon sort un par un et se récupère quand on veut ──
  let _swTab = null, _swGo = null, _ovQty = null, _ovNew = false;   // page ouverte, page demandée par un raccourci, quantité choisie ; charbon tout juste récupéré (animation, une fois)
  const _ovenReady = () => { const j = _data && _data.charcoal && _data.charcoal.job; return !!j && j.endsAt <= _srvNow(); };
  function _sawTabs(box) {
    const T = DigCharcoal.tr, g = el('div', 'vil-row vil-alch-kind vil-alch-tabs vil-saw-tabs'), made = []; g.setAttribute('role', 'group'); g.setAttribute('aria-label', T('tabs'));
    for (const [k, icon, name, get] of [['saw', '🪚', T('tab_saw'), () => DigSlots.ready(_data.sawmill, _srvNow())[0] || DigSlots.soonest(_data.sawmill, _srvNow())], ['oven', '🔥', T('tab'), () => _data.charcoal.job]]) {
      const b = btn('', `vil-btn${_swTab === k ? ' is-on' : ''}`, () => { _swTab = k; _msg = null; render(); }), st = el('span', 'vil-saw-st'); st.setAttribute('aria-hidden', 'true');
      b.append(el('span', null, `${icon} ${name}`), st); b.setAttribute('aria-pressed', String(_swTab === k)); b.dataset.tab = k; b.disabled = _busy || !!_confirm; if (k === 'oven') b.dataset.discNode = 'vil:oven';   // #164
      g.appendChild(b); made.push({ b, st, name, get });
    }
    const upd = () => {   // ⏳ en cours, ✓ prêt : le travail de l'autre page reste visible
      let run = false;
      for (const m of made) { const j = m.get(), s = !j ? '' : j.endsAt > _srvNow() ? 'running' : 'ready'; if (s === 'running') run = true; m.st.textContent = s && (s === 'ready' ? '✓' : '⏳'); m.b.setAttribute('aria-label', s ? `${m.name} — ${T(s)}` : m.name); }
      return run;
    };
    if (upd()) { _tickers.push(upd); _startTick(); }
    box.appendChild(g); if (typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);
  }
  function _ovenScreen(box, C) {
    const T = DigCharcoal.tr, job = C.job, lock = _busy || !!_confirm, name = _matName(C.item), nb = s => s.replace(/ /g, '\u00a0'), lit = !!job && job.endsAt > _srvNow();
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:oven');
    const head = el('div', 'vil-oven'), im = el('img', `vil-oven-img${lit ? ' is-lit' : ''}${_ovNew ? ' is-new' : ''}`), info = el('div', 'vil-oven-txt'); _ovNew = false; im.src = DigCharcoal.IMG; im.alt = ''; im.decoding = 'async';
    info.append(el('b', null, T('have', { n: num(C.owned) })), el('span', 'vil-muted', T('use'))); head.append(im, info); box.appendChild(head);
    if (job) {
      const p = el('p', 'vil-smelt-gives vil-oven-out'), go = btn('', 'vil-btn vil-btn-primary vil-btn-wide vil-oven-take', () => {
        _msg = null; _pending = { path: '/api/village/charcoal/collect', body: { batchId: job.id, taken: job.taken, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: () => { _ovNew = true; } }; _send();
      });
      p.setAttribute('role', 'status'); let shown = '';
      const upd = () => {
        const now = _srvNow(), d = DigCharcoal.done(job, now), n = d - job.taken, left = nb(_dur(Math.ceil((job.endsAt - (job.qty - d - 1) * job.unitMs - now) / 1000)));
        const txt = d >= job.qty ? T('all') : d ? `${T('out', { a: num(d), n: num(job.qty) })} · ${T('next', { t: left })}` : T('none', { t: left });
        if (txt !== shown) p.textContent = shown = txt;
        go.hidden = n < 1; go.disabled = _busy; go.textContent = T('take', { n: num(n) }); return d < job.qty;
      };
      if (upd()) { _tickers.push(upd); _startTick(); }
      box.append(p, go); if (lit) { box.appendChild(_countdown(job, t => `×${num(job.qty)} · ${tr('ky_works', { t: nb(t) })}`)); if (C.open) _altarBox(box, 'charcoal', job, lock); }
    } else if (!C.open || !C.enabled) box.appendChild(el('p', 'vil-muted', T('off')));
    else {
      const wood = _data.have.materials.bois || 0, picks = DigCharcoal.picks(C.maxQty, wood, C.materials.bois), n = _ovQty = Math.max(1, Math.min(C.maxQty, _ovQty ?? Math.min(5, picks[picks.length - 1])));
      const cost = _timesRecipe({ coins: 0, gems: 0, fragments: 0, materials: C.materials }, n), time = _crDur(C.minutes * 60 * n), { box: rb, ok } = _recipeBox(cost); rb.classList.add('vil-recipe-compact');
      const set = (txt, to, cls, aria, off) => { const b = btn(txt, cls, () => { _ovQty = to; _msg = null; render(); }, aria); b.disabled = lock || !!off; return b; };
      const row = el('div', 'vil-oven-picks'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', T('pick'));
      if (picks.length > 1) { for (const q of picks) { const top = q === picks[picks.length - 1], b = set(top ? `${T('max')} ${num(q)}` : `×${num(q)}`, q, `vil-btn${q === n ? ' is-on' : ''}`); b.setAttribute('aria-pressed', String(q === n)); b.dataset.pick = String(q); row.appendChild(b); } }
      const go = btn(T('go', { n: num(n) }), 'vil-btn vil-btn-primary vil-alch-go vil-oven-go', () => {
        _msg = null; _pending = { path: '/api/village/charcoal/start', body: { qty: n, version: C.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: () => { _ovQty = null; } };
        _confirm = { text: tr('ky_confirm', { n: num(n), item: name, cost: _costText(cost), t: time }), run: () => _send() }; render();
      }), steps = el('div', 'vil-row vil-alch-row');
      go.disabled = !ok || lock; steps.append(set('−', n - 1, 'vil-btn vil-alch-step', tr('sm_minus'), n <= 1), set('+', n + 1, 'vil-btn vil-alch-step', tr('sm_plus'), n >= C.maxQty), go);
      box.append(rb, el('p', 'vil-smelt-gives', `→ ${num(n)} × ${name} · ⏱\u00a0${nb(time)}`)); if (row.childNodes.length) box.appendChild(row); box.appendChild(steps);
      if (!ok) _toDiglings(box, 'pw_wood', lock);
    }
    if (C.past.length) { const d = el('details', 'vil-alch-help'), ul = el('ul', 'vil-altar-past'); for (const x of C.past) ul.appendChild(el('li', null, T('past_l', { n: num(x.qty), b: num(x.bois) }))); d.append(el('summary', null, T('past')), ul); box.appendChild(d); }
    const h = el('details', 'vil-alch-help'); h.append(el('summary', null, `ⓘ ${T('rules')}`), ...['h1', 'h2', 'h3'].map(k => el('p', 'vil-muted', T(k)))); box.appendChild(h);
  }
  // ── Autels des artisans (#295) : raccourcir en pièces le lot en cours d'un atelier ; prix recalculé chaque seconde, décidé par le serveur ──
  let _alFx = null;   // { trade, savedMs } : accélération tout juste faite (retour visuel, une fois)
  const _altarOf = trade => ((_data && _data.altars && _data.altars.items) || []).find(a => (a.trades || [a.trade]).includes(trade)) || null;
  const _jobsOf = trade => DigSlots.jobs(trade === 'sawmill' ? _data.sawmill : trade === 'charcoal' ? _data.charcoal : null);
  /** Temps gagné, toujours juste : « 24 min 30 s ». */
  const _savedText = ms => _dur(Math.ceil(ms / 1000));
  function _altarBox(box, trade, job, lock) {
    const a = _altarOf(trade), T = DigAltar.tr; if (!a || !a.open) return;
    if (!a.items[job.item]) { box.appendChild(el('p', 'vil-muted', T('not'))); return; }
    const sec = el('section', `vil-altar${_alFx && _alFx.trade === trade && _alFx.id === job.id ? ' is-boosted' : ''}`), row = el('div', 'vil-altar-row'), im = el('img', 'vil-altar-ico'), head = el('h4', 'vil-altar-h'), made = []; _alFx = null;
    im.src = A.buildingUrl(A.buildingAsset({ type: a.id, level: 1 }).file, 256); im.alt = ''; im.decoding = 'async'; head.append(im, el('span', null, T('title'))); sec.append(head, row);
    for (const mode of DigAltar.MODES) {
      const b = btn('', `vil-btn vil-altar-go${mode === 'finish' ? ' vil-btn-primary' : ''}`, () => {
        const q = DigAltar.quote(a, job.endsAt - _srvNow(), mode); if (!q) return;
        _msg = null; _pending = { path: '/api/village/altar/boost', body: { altar: a.id, trade, craftId: job.id, endsAt: job.endsAt, version: _data.altars.version, mode, max: q.price, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
          ok: d => T('done', { t: _savedText(d.result.savedMs) }), done: () => { _alFx = { trade, id: job.id }; } };
        _confirm = { modal: true, back: `.vil-altar-go[data-mode="${mode}"][data-trade="${trade}"][data-job="${job.id}"]`, icon: '⏩', title: T(`ask_${mode}`), gain: T('gain', { t: _savedText(q.savedMs) }), recipe: { coins: q.price, gems: 0, fragments: 0, materials: {} }, info: T('most'), times: [], run: () => _send() }; render();
      }), name = el('b', null, T(mode)), price = el('span', 'vil-altar-price'), save = el('span', 'vil-altar-save');
      b.dataset.mode = mode; b.dataset.trade = trade; b.dataset.job = job.id; b.append(name, price, save); row.appendChild(b); made.push({ mode, b, price, save });
    }
    const upd = () => {
      const left = job.endsAt - _srvNow();
      for (const m of made) {
        const q = DigAltar.quote(a, left, m.mode), poor = !!q && (_data.have.coins || 0) < q.price;
        m.b.hidden = !q; if (!q) continue;
        m.b.disabled = lock || poor; m.price.textContent = `🪙 ${num(q.price)}`; m.save.textContent = poor ? T('lack') : T('saves', { t: _savedText(q.savedMs) });
      }
      if (left <= 0) sec.hidden = true;
      return left > 0;
    };
    if (upd()) { _tickers.push(upd); _startTick(); }
    box.appendChild(sec);
  }
  _screens.altar = (box, b) => {
    const a = ((_data.altars && _data.altars.items) || []).find(x => x.id === b.type), T = DigAltar.tr;
    if (!a || !a.open) { box.appendChild(el('p', 'vil-soon-note', T('off'))); return; }
    const jobs = (a.trades || [a.trade]).flatMap(t => _jobsOf(t).map(j => [t, j])).filter(([, j]) => j && j.endsAt > _srvNow()), lock = _busy || !!_confirm, item = id => loc((_refined(id) || {}).names) || _matName(id);
    box.appendChild(el('p', 'vil-altar-rule', `🪙 ${T('rule', { a: num(a.flat), b: num(a.perMinute) })}`));
    for (const [t, job] of jobs) { box.append(el('b', 'vil-altar-job', `${num(job.qty)} × ${item(job.item)}`), _countdown(job, x => tr('ky_works', { t: x }))); _altarBox(box, t, job, lock); }
    if (!jobs.length) box.appendChild(el('p', 'vil-muted', T('idle')));
    const go = btn(T('go'), 'vil-btn vil-btn-wide vil-altar-shop', () => goTo(a.workshop)); go.disabled = lock; box.appendChild(go);
    if (a.past.length) {
      const d = el('details', 'vil-alch-help'), ul = el('ul', 'vil-altar-past'); for (const p of a.past) ul.appendChild(el('li', null, `${num(p.qty)} × ${item(p.item)} · −${_savedText(p.savedMs)} · 🪙\u00a0${num(p.price)}`));
      d.append(el('summary', null, T('past')), ul); box.appendChild(d);
    }
    const h = el('details', 'vil-alch-help'); h.append(el('summary', null, `ⓘ ${T('rules')}`), ...['h1', 'h2', 'h3'].map(k => el('p', 'vil-muted', T(k)))); box.appendChild(h);
  };
  // ── Atelier de mécanique (#287) : trois pièces, une fabrication à la fois ; tout vient du serveur ──
  const _mechReady = () => { const j = _data && _data.mechanics && _data.mechanics.job; return !!j && j.endsAt <= _srvNow(); };
  let _meItem = null, _meQty = 1, _meNew = null;   // pièce choisie, quantité ; pièce tout juste récupérée (animation, une fois)
  _screens.mechanics = box => {
    const S = _data.mechanics, T = DigMech.tr;
    if (!S) { box.appendChild(el('p', 'vil-soon-note', T('off'))); return; }
    const job = S.job, ready = _mechReady(), fresh = _meNew, lock = _busy || !!_confirm; _meNew = null; if (job) _meItem = job.item;
    const it = S.items.find(i => i.id === _meItem) || S.items[0], name = loc(it.names), row = el('div', 'vil-keys'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('ky_pick'));
    for (const k of S.items) {
      const b = btn('', `vil-key${k === it ? ' is-on' : ''}${fresh === k.id ? ' is-new' : ''}`, () => { _meItem = k.id; _meQty = 1; _msg = null; render(); }, T('own', { i: loc(k.names), n: num(k.owned) })), im = el('img');
      b.setAttribute('aria-pressed', String(k === it)); b.disabled = lock || !!job; b.dataset.part = k.id; im.src = k.image; im.alt = ''; im.decoding = 'async'; b.append(im, el('b', 'vil-key-n', num(k.owned))); row.appendChild(b);
    }
    const info = el('div', 'vil-smelt-info'); info.append(el('b', null, name), el('span', 'vil-muted', T('later'))); box.append(row, info);
    if (ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', T('ready')), go = btn(tr('ky_collect', { n: num(job.qty) }), 'vil-btn vil-btn-primary vil-btn-wide vil-mech-act', () => {
        _msg = null; _pending = { path: '/api/village/mechanics/collect', body: { craftId: job.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: d => { _meNew = d.result.item; } }; _send();
      });
      p.setAttribute('role', 'status'); go.disabled = _busy; box.append(p, go);
    } else if (job) box.appendChild(_countdown(job, t => `×${num(job.qty)} · ${tr('ky_works', { t })}`));
    else if (!it.enabled) box.appendChild(el('p', 'vil-muted', T('paused')));
    else {
      const n = _meQty = Math.max(1, Math.min(S.maxQty, _meQty)), cost = _timesRecipe({ coins: it.coins, gems: 0, fragments: 0, materials: it.materials }, n), time = _crDur(_craftS(it.minutes, n, S.pct)), { box: rb, ok } = _recipeBox(cost); rb.classList.add('vil-recipe-compact');
      const go = btn(T('go', { n: num(n) }), 'vil-btn vil-btn-primary vil-alch-go vil-mech-act', () => {
        _msg = null; _pending = { path: '/api/village/mechanics/start', body: { item: it.id, qty: n, version: S.version, ...(S.pct === undefined ? {} : { pct: S.pct }), requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: () => { _meQty = 1; } };
        _confirm = { text: tr('ky_confirm', { n: num(n), item: name, cost: _costText(cost), t: time }), run: () => _send() }; render();
      });
      go.disabled = !ok || lock; box.append(rb, el('p', 'vil-smelt-gives', `→ ${num(n)} × ${name} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}${_handTag(S.pct)}`));
      const step = (txt, to, aria, off) => { const b = btn(txt, 'vil-btn vil-alch-step', () => { _meQty = to; _msg = null; render(); }, aria); b.disabled = off || lock; return b; }, r = el('div', 'vil-row vil-alch-row');
      r.append(step('−', n - 1, tr('sm_minus'), n <= 1), step('+', n + 1, tr('sm_plus'), n >= S.maxQty), go); box.appendChild(r);
      // Lingot manquant : la Fonderie s'ouvre sur ce métal
      for (const x of (_data.smelting && _data.smelting.recipes) || []) if ((_data.have.materials[x.id] || 0) < (cost.materials[x.id] || 0)) {
        const b = btn(T('smelt', { i: loc(x.names) }), 'vil-btn vil-btn-wide vil-to-smelt', () => { _smItem = x.id; _smQty = 1; _goSmelt(); }); b.dataset.metal = x.id; b.disabled = lock; box.appendChild(b);
      }
    }
    const h = el('details', 'vil-alch-help'); h.append(el('summary', null, `ⓘ ${T('rules')}`), el('p', 'vil-muted', T('h1')), el('p', 'vil-muted', T('h2'))); box.appendChild(h);
  };
  // ── Maroquinerie (#213) : une pièce à la fois, tout vient du serveur ; la sacoche se met sur la fiche d'un Digling ──
  const _satchelReady = () => { const j = _data && _data.leather && _data.leather.job; return !!j && j.endsAt <= _srvNow(); };
  const _bonusText = bonus => Object.entries(bonus || {}).filter(([, q]) => q > 0).map(([id, q]) => `+${num(q)}\u00a0${_matName(id).toLowerCase()}`).join(' · ');
  let _mqItem = null, _mqNew = null;   // objet choisi ; objet qui vient d'être récupéré (animation, une fois)
  _screens.leather = (box) => {
    const mq = _data.leather;
    if (!mq) { box.appendChild(el('p', 'vil-soon-note', tr('mq_off'))); return; }
    const job = mq.job, ready = _satchelReady(), fresh = _mqNew, lock = _busy || !!_confirm; _mqNew = null;
    if (job) _mqItem = job.item;
    const it = mq.items.find(i => i.id === _mqItem) || mq.items[0], name = loc(it.names);
    for (const size of ['small', 'large']) {
      const row = el('div', 'vil-keys vil-bags'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', `${tr('mq_pick')} — ${tr(`mq_${size}`)}`);
      for (const k of mq.items.filter(i => i.size === size)) {
        const on = k.id === it.id;
        const b = btn('', `vil-key${on ? ' is-on' : ''}${fresh === k.id ? ' is-new' : ''}${k.locked ? ' is-locked' : ''}`, () => { _mqItem = k.id; _msg = null; render(); }, `${loc(k.names)} — ${loc(k.effect)} — ${k.locked && k.needLevel ? tr('mq_need', { n: num(k.needLevel) }) : tr('ky_owned', { n: num(k.owned) })}`);
        b.setAttribute('aria-pressed', String(on)); b.disabled = lock || !!job; b.dataset.bag = k.id;
        const im = el('img'); im.src = k.image; im.alt = ''; im.decoding = 'async';
        b.append(im, el('b', 'vil-key-n', k.locked ? '🔒' : num(k.owned)));
        row.appendChild(b);
      }
      box.append(el('p', 'vil-bags-h', tr(`mq_${size}`)), row);
    }
    const info = el('div', 'vil-smelt-info');
    info.append(el('b', null, name), el('span', 'vil-muted', typeof DigBags !== 'undefined' ? DigBags.sub(it) : loc(it.effect)));
    box.appendChild(info);
    if (ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', tr('mq_ready')); p.setAttribute('role', 'status'); box.appendChild(p);
      const go = btn(tr('mq_collect'), 'vil-btn vil-btn-primary vil-btn-wide vil-mq-act', () => {
        _msg = null;
        _pending = { path: '/api/village/leather/collect', body: { craftId: job.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
          ok: () => '', done: d => { _mqNew = d.result.item; } };
        _send();
      });
      go.disabled = _busy; box.appendChild(go);
    } else if (job) box.appendChild(_countdown(job, t => tr('ky_works', { t })));
    else if (!it.enabled) box.appendChild(el('p', 'vil-muted', tr('mq_paused')));
    else if (it.locked) {   // recette visible, sans bouton : l'amélioration est juste en dessous
      box.appendChild(el('p', 'vil-key-lock', it.needLevel ? tr('mq_need', { n: num(it.needLevel) }) : tr('soon')));
      const { box: rb } = _recipeBox({ coins: 0, gems: 0, fragments: 0, materials: it.materials }, _data.have.materials); rb.classList.add('vil-recipe-compact'); box.appendChild(rb);
    } else {
      const cost = { coins: 0, gems: 0, fragments: 0, materials: it.materials }, time = _dur(it.minutes * 60).replace(/ 00 s$/, '');
      const { box: rb, ok } = _recipeBox(cost, _data.have.materials);
      rb.classList.add('vil-recipe-compact'); box.appendChild(rb);
      const go = btn(`${tr('mq_go')} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}`, 'vil-btn vil-btn-primary vil-btn-wide vil-mq-act', () => {
        _msg = null;
        _pending = { path: '/api/village/leather/start', body: { item: it.id, version: mq.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '' };
        _confirm = { text: tr('ky_confirm', { n: 1, item: name, cost: _costText(cost), t: time }), run: () => _send() };
        render();
      });
      go.disabled = !ok || lock; box.appendChild(go);
      if (!ok) {
        // Où trouver ce qui manque : lieux ouverts à ce joueur et régimes qui en rapportent, d'après le serveur
        for (const [id, q] of Object.entries(it.materials)) {
          const at = (_data.have.materials[id] || 0) < q ? ((mq.sources || {})[id] || []).slice(0, 2) : [];
          if (at.length) box.appendChild(el('p', 'vil-muted vil-mq-src', `${_matName(id)} : ${at.map(z => `${loc(z.names)}${z.all ? '' : ` · ${z.diets.map(d => `${d.icon} ${loc(d.names)}`).join(', ')}`}`).join(' / ')}`));
        }
        if (!Object.entries(it.materials).some(([id, q]) => (_data.have.materials[id] || 0) < q && _canFind(id))) _toDiglings(box, 'mq_find', lock);
      }
    }
    if (it.owned && !ready) _toDiglings(box, 'mq_wear', lock);
    const h = el('details', 'vil-alch-help');
    h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', tr('mq_help')));
    box.appendChild(h);
  };
  /** Raccourci vers « Mes Diglings » de la maison (matériaux à aller chercher, sacoche à mettre). */
  function _toDiglings(box, key, off, label = tr(key)) {
    const house = (_data.buildings || []).find(b => b.kind === 'house');
    if (!house) return;
    const f = btn(label, `vil-btn vil-btn-wide vil-to-${key.slice(3)}`, () => { _openScreen(house.id); _crOpen('list'); });
    f.disabled = off; box.appendChild(f);
  }
  // ── Camp d'entraînement (#214) : un Digling par place (#297), tout vient du serveur (XP, niveaux, coût, fin de séance) ──
  const _trainReady = () => !!_data && DigSlots.ready(_data.training, _srvNow()).length > 0;
  let _tnMany = null;   // #297 : Diglings choisis ensemble ; null = un seul
  let _tnWho = null, _tnProg = null, _tnGain = null;   // Digling et séance choisis ; gain qui vient d'être récupéré (animation, une fois)
  const _tnTime = p => _dur(p.minutes * 60).replace(/ 00( s| min)?$/, '').replace(/ /g, '\u00a0');
  function _tnBar(p) {
    const box = el('div', 'vil-tn-lv'), head = el('div', 'vil-tn-head');
    head.append(el('b', null, tr('tn_lvl', { l: num(p.level) })), el('span', null, p.max ? tr('tn_max') : tr('tn_xp', { a: num(p.into), b: num(p.need) })));
    box.appendChild(head);
    if (!p.max) { const bar = el('span', 'vil-works-bar vil-tn-bar'), f = el('span', 'vil-works-fill'); f.style.width = `${Math.round(100 * p.into / Math.max(1, p.need))}%`; bar.appendChild(f); box.appendChild(bar); }
    const nx = p.nextBonus || (_bonusText(p.bonus) ? { level: p.level, bonus: p.bonus } : null);
    if (nx) box.appendChild(el('span', 'vil-muted', tr('tn_next', { l: num(nx.level), b: _bonusText(nx.bonus) })));
    return box;
  }
  /** Ferme (#227) : chance de graine de chaque plante, aujourd'hui et au niveau suivant. Les taux viennent du serveur ; le suivant suit la même règle. */
  _screens.farm = (box, b) => {
    const C = _cr();
    if (!C) { box.appendChild(el('p', 'vil-soon-note', tr('wl_closed'))); return; }
    const at = b.next ? { level: b.next.level, effects: b.next.effects } : b.work ? (b.table || []).find(r => r.level === b.work.target) : null;
    const after = at && at.effects ? at.effects.seedBonus : null, off = !C.farmBonus && b.effects && b.effects.seedBonus > 0;
    if (off) box.appendChild(el('p', 'vil-soon-note', tr('fm_off')));
    const sec = _section(box, tr('fm_now'), 'vil-farm'), list = el('ul', 'vil-farm-list');
    for (const p of C.plants) {
      const li = el('li', 'vil-farm-row'), name = loc(p.names), next = after == null || off ? null : Math.min(p.seedCap, p.seedPct + after), up = next != null && next > p.chancePct;
      li.setAttribute('aria-label', up ? tr('fm_row_next', { item: name, p: num(p.chancePct), q: num(next), n: at.level }) : tr('fm_row', { item: name, p: num(p.chancePct) }));
      const val = el('span', 'vil-farm-val'); val.append(el('b', null, `${num(p.chancePct)} %`));
      if (up) val.appendChild(el('span', 'vil-farm-next', `→ ${num(next)} %`));
      else if (p.chancePct >= p.seedCap) val.classList.add('is-max'), val.appendChild(el('span', 'vil-farm-next is-max', tr('fm_max')));
      li.append(_crImg(p.seed), el('span', 'vil-farm-name', name), val);
      list.appendChild(li);
    }
    sec.appendChild(list);
    box.appendChild(btn(tr('fm_crops'), 'vil-btn vil-btn-primary vil-btn-wide vil-farm-crops', () => { _closeScreen(false); _sel = { kind: 'crops' }; _msg = null; render(); }));
    const ref = C.plants[0], h = el('details', 'vil-alch-help');
    h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', tr('fm_help', { b: num((b.effects && b.effects.seedBonus) || 0), s: num(ref.seedPct), c: num(ref.seedCap) })));
    box.appendChild(h);
  };
  _screens.training = (box) => {
    const t = _data.training;
    if (!t) { box.appendChild(el('p', 'vil-soon-note', tr('tn_off'))); return; }
    const help = () => { const h = el('details', 'vil-alch-help'); h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', tr('tn_help'))); box.appendChild(h); };
    if (t.site) { box.appendChild(_countdown(t.site, x => tr('tn_site', { t: x }))); help(); return; }
    if (!t.diglings.length) { box.appendChild(el('p', 'vil-muted', tr('tn_none'))); help(); return; }
    const { slot, job } = DigSlots.current('training', t, _srvNow()), ready = DigSlots.isReady(job, _srvNow()), done = DigSlots.ready(t, _srvNow()), free = DigSlots.freeSlots(t), here = u => DigSlots.jobs(t).find(j => j.creatureUuid === u), several = DigSlots.total(t) > 1, lock = _busy || !!_confirm, gain = _tnGain; _tnGain = null;
    DigSlots.grid(box, 'training', t, _slotUi(j => { const x = t.diglings.find(y => y.uuid === j.creatureUuid) || {}; return { src: x.image || A.buildingUrl('training-1', 256), n: '', name: loc(x.names) }; }));   // #297
    if (job) _tnWho = job.creatureUuid; else if (several && here(_tnWho) && !(gain && gain.uuid === _tnWho)) _tnWho = null;
    const d = t.diglings.find(x => x.uuid === _tnWho) || t.diglings.find(x => x.state === 'free') || t.diglings.find(x => !here(x.uuid)) || t.diglings[0]; _tnWho = d.uuid;
    if (_tnMany) _tnMany = job || free.length < 2 ? null : _tnMany.filter(u => t.diglings.some(x => x.uuid === u && x.state === 'free')).slice(0, free.length);
    const row = el('div', 'vil-tn-who'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('tn_pick'));
    for (const x of t.diglings) {
      const on = _tnMany ? _tnMany.includes(x.uuid) : x.uuid === d.uuid, at = here(x.uuid);
      if (several && job && !on) continue;   // #297 : la place choisie montre son Digling seulement
      const b = btn('', `vil-key vil-tn-pic${on ? ' is-on' : ''}${['away', 'sick'].includes(x.state) || (several && !job && at) ? ' is-away' : ''}${gain && gain.uuid === x.uuid ? ' is-new' : ''}`, () => {
        _msg = null;
        if (!_tnMany) { _tnWho = x.uuid; if (several && at) DigSlots.choose('training', at.slot); }   // déjà au camp : sa place s'ouvre
        else if (on) _tnMany = _tnMany.filter(u => u !== x.uuid); else if (_tnMany.length < free.length) _tnMany.push(x.uuid);
        render();
      }, `${loc(x.names)} — ${tr('tn_lvl', { l: num(x.progress.level) })}`);
      b.setAttribute('aria-pressed', String(on)); b.disabled = lock || !!job || (!!_tnMany && (x.state !== 'free' || (!on && _tnMany.length >= free.length)));
      if (x.image) { const im = el('img'); im.src = x.image; im.alt = ''; im.decoding = 'async'; b.appendChild(im); } else b.appendChild(el('span', 'vil-tn-ico', x.icon || '🦎'));
      b.appendChild(el('b', 'vil-key-n', num(x.progress.level))); row.appendChild(b);
    }
    box.appendChild(row);
    if (several && !job && free.length > 1 && t.diglings.filter(x => x.state === 'free').length > 1) {   // #297 : même séance pour plusieurs
      const b = btn(_tnMany ? DigSlots.tr('many_on', { n: num(_tnMany.length), m: num(free.length) }) : DigSlots.tr('many', { n: num(free.length) }), `vil-btn vil-btn-wide vil-tn-many${_tnMany ? ' is-on' : ''}`, () => { _tnMany = _tnMany ? null : d.state === 'free' ? [d.uuid] : []; _msg = null; render(); });
      b.setAttribute('aria-pressed', String(!!_tnMany)); b.disabled = lock; box.appendChild(b);
    }
    if (!_tnMany) box.append(el('b', 'vil-tn-name', loc(d.names)), _tnBar(d.progress));
    if (gain) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready vil-tn-gain', gain.many ? gain.many : [tr('tn_gain', { n: num(gain.xp) }), ...(gain.level > gain.from ? [tr('tn_up', { l: num(gain.level) })] : [])].join(' · ')); p.setAttribute('role', 'status'); box.appendChild(p);
    }
    const send = (path, body, done) => { _msg = null; _pending = { path: `/api/village/training/${path}`, body: { ...body, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done }; };
    if (done.length > 1) {
      const all = btn(DigSlots.tr('take_all', { n: num(done.length) }), 'vil-btn vil-btn-primary vil-btn-wide vil-take-all', () => {
        send('collect', { all: true }, r => {
          const L = r.result.sessions || [{ creatureUuid: r.result.creatureUuid, gain: r.result.gain }], up = L.filter(x => x.gain && x.gain.level > x.gain.from).map(x => `${loc((t.diglings.find(y => y.uuid === x.creatureUuid) || {}).names)} : ${tr('tn_up', { l: num(x.gain.level) })}`);
          _tnGain = { uuid: L[0].creatureUuid, many: [DigSlots.tr('many_got', { n: num(L.length), x: num(L.reduce((a, x) => a + ((x.gain && x.gain.xp) || 0), 0)) }), ...up].join(' · ') }; DigSlots.reset('training'); try { if (_C()) _C().load(); } catch (_) {}
        }); _send(); });
      all.disabled = _busy; box.appendChild(all);
    }
    if (job && ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', tr('tn_ready')); p.setAttribute('role', 'status'); box.appendChild(p);
      const go = btn(tr('tn_collect', { n: num(job.gain) }), 'vil-btn vil-btn-primary vil-btn-wide vil-tn-act', () => {
        send('collect', { sessionId: job.id }, r => { const g = r.result.gain; if (g) _tnGain = { ...g, uuid: r.result.creatureUuid }; try { if (_C()) _C().load(); } catch (_) {} }); _send(); });
      go.disabled = _busy; box.appendChild(go);
    } else if (job) {
      box.appendChild(_countdown(job, x => `${tr('tn_works', { t: x })} · ${tr('tn_gain', { n: num(job.gain) })}`));
      const s = btn(tr('tn_stop'), 'vil-btn vil-tn-stop', () => { send('stop', { sessionId: job.id }); _confirm = { text: tr('tn_stop_ask'), run: () => _send() }; render(); });
      s.disabled = lock; box.appendChild(s);
    } else if (!_tnMany && d.state === 'sick') box.appendChild(el('p', 'vil-muted', DigClimate.err('sick')));   // #279
    else if (!_tnMany && d.state === 'away') box.appendChild(el('p', 'vil-muted', tr('tn_away')));
    else if (_tnMany || d.state !== 'max') {
      const progs = t.programs.filter(p => p.enabled);
      if (!progs.length) { box.appendChild(el('p', 'vil-muted', tr('tn_paused'))); help(); return; }
      const team = _tnMany ? _tnMany.map(u => t.diglings.find(x => x.uuid === u)) : [d], k = team.length, sum = id => team.reduce((n, x) => n + x.plans[id].gain, 0), p = progs.find(x => x.id === _tnProg) || progs[0], plan = d.plans[p.id], a = plan && plan.after, cost = { coins: p.coins * Math.max(1, k), gems: 0, fragments: 0, materials: {} };
      const pr = el('div', 'vil-tn-progs'); pr.setAttribute('role', 'group'); pr.setAttribute('aria-label', tr('tn_prog'));
      for (const x of progs) {
        const b = btn('', `vil-tn-prog${x.id === p.id ? ' is-on' : ''}`, () => { _tnProg = x.id; _msg = null; render(); }, `${loc(x.names)} : ${_tnTime(x)}, ${tr('tn_gain', { n: num(sum(x.id)) })}`);
        b.append(el('b', null, _tnTime(x)), el('span', null, tr('tn_gain', { n: num(sum(x.id)) }))); b.setAttribute('aria-pressed', String(x.id === p.id)); b.disabled = lock; pr.appendChild(b);
      }
      box.appendChild(pr); if (!_tnMany) box.appendChild(el('p', 'vil-tn-after', a.max ? tr('tn_after_max') : tr('tn_after', { l: num(a.level), a: num(a.into), b: num(a.need) })));
      const { box: rb, ok } = _recipeBox(cost);
      rb.classList.add('vil-recipe-compact'); box.appendChild(rb);
      const go = btn(`${_tnMany ? DigSlots.tr('many_go', { n: num(k) }) : tr('tn_go')} · ⏱\u00a0${_tnTime(p)}`, 'vil-btn vil-btn-primary vil-btn-wide vil-tn-act', () => {
        send('start', { ...(_tnMany ? { creatureUuids: [..._tnMany] } : { creatureUuid: d.uuid, slot }), program: p.id, version: t.version }, () => { DigSlots.reset('training'); _tnMany = null; try { if (_C()) _C().load(); } catch (_) {} });
        _confirm = { text: _tnMany ? DigSlots.tr('many_ask', { n: num(k), t: _tnTime(p), cost: _costText(cost), x: num(sum(p.id)) }) : tr('tn_confirm', { name: loc(d.names), t: _tnTime(p), cost: _costText(cost), n: num(plan.gain) }), run: () => _send() }; render();
      });
      go.disabled = !ok || lock || !k; box.appendChild(go);
    }
    help();
  };
  // ── Sanctuaire de lithomancie (#183) : une pierre d'affinité par matériau, une incantation à la fois, tout vient du serveur ──
  const _lithoReady = () => { const j = _data && _data.lithomancy && _data.lithomancy.job; return !!j && j.endsAt <= _srvNow(); };
  let _liItem = null, _liQty = 1, _liFx = null, _liTimer = 0;   // pierre choisie, quantité ; { cast } ou { item, qty } : animation jouée une fois
  /** Carte : la pastille « prêt » apparaît à l'échéance même sans nouvelle requête. */
  function _lithoWatch() {
    clearTimeout(_liTimer);
    const j = _data && _data.lithomancy && _data.lithomancy.job, ft = _data && _data.forgeTrial && _data.forgeTrial.tracks.find(t => t.work);
    const tn = _data && _data.training, jobs = v => (v ? v.jobs || [v.job] : []);   // #214, #297 : sans DigSlots, pas encore chargé à la première réponse
    const left = Math.min(...[j, ft && ft.work, ...jobs(tn), ...jobs(_data && _data.sawmill), tn && tn.site].map(w => (w ? w.endsAt - _srvNow() : 0)).filter(n => n > 0));
    if (left > 0 && left < 864e5) _liTimer = setTimeout(() => { if (_opened && _screen == null) _draw(); }, left + 300);
  }
  _screens.sanctuary = (box, b) => {
    const li = _data.lithomancy;
    if (!li) { box.appendChild(el('p', 'vil-soon-note', tr('li_off'))); return; }
    const job = li.job, ready = _lithoReady(), fx = _liFx; _liFx = null;
    if (job) _liItem = job.item;
    const openItems = li.items.filter(i => !i.locked), it = (job && li.items.find(i => i.id === job.item)) || openItems.find(i => i.id === _liItem) || openItems[0], lock = _busy || !!_confirm;
    if (!it) return;
    const name = loc(it.names), gain = fx && fx.item ? li.items.find(i => i.id === fx.item) : null;
    const scene = el('div', `vil-smelt vil-lith${job ? (ready ? ' is-ready' : ' is-casting') : ''}${fx && fx.cast ? ' fx-cast' : ''}`);
    const pic = el('img', 'vil-smelt-pic'); pic.alt = ''; pic.decoding = 'async'; pic.src = A.buildingUrl(job && !ready ? 'ritual-on' : 'ritual-off', 768);
    scene.append(pic, el('span', 'vil-hero-lv', tr('scr_lvl_badge', { n: b.level })));
    if (ready || gain) {
      const out = el('div', `vil-smelt-out${gain ? ' fx-gain' : ''}`), o = gain || it, ic = _matIco(o.id);
      ic.classList.add('vil-lith-ico');
      out.append(ic, el('b', null, `${gain ? '+' : '×'}${num(gain ? fx.qty : job.qty)}`));
      scene.appendChild(out);
    }
    box.appendChild(scene);
    const tile = (k, off) => {
      const on = k.id === it.id;
      const t = btn('', `vil-key vil-stone${on ? ' is-on' : ''}`, () => { _liItem = k.id; _liQty = 1; _msg = null; render(); }, `${loc(k.names)} — ${tr('li_stock', { n: num(k.owned) })}`);
      t.setAttribute('aria-pressed', String(on)); t.disabled = off;
      t.append(_matIco(k.id), el('b', 'vil-key-n', num(k.owned)));
      return t;
    };
    const grid = el('div', 'vil-stones'); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', tr('li_pick'));
    for (const k of openItems) grid.appendChild(tile(k, lock || !!job));
    box.appendChild(grid);
    const info = el('div', 'vil-smelt-info');
    info.append(el('b', null, name), el('span', 'vil-muted', tr('li_stock', { n: num(it.owned) })));
    box.appendChild(info);
    if (ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', tr('li_ready')); p.setAttribute('role', 'status'); box.appendChild(p);
      const go = btn(tr('li_collect', { n: num(job.qty) }), 'vil-btn vil-btn-primary vil-btn-wide vil-lith-act', () => {
        _msg = null;
        _pending = { path: '/api/village/incant/collect', body: { incantId: job.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
          ok: () => '', done: d => { _liFx = { item: d.result.item, qty: d.result.qty }; } };
        _send();
      });
      go.disabled = _busy;
      box.appendChild(go);
    } else if (job) box.appendChild(_countdown(job, t => `×${num(job.qty)} · ${tr('li_works', { t })}`));
    else if (!it.enabled) box.appendChild(el('p', 'vil-muted', tr('li_paused')));
    else _lithoForm(box, li, it, name, lock);
    const locked = li.items.filter(i => i.locked);
    if (locked.length) {
      const d = el('details', 'vil-alch-help');
      d.appendChild(el('summary', null, tr('li_more', { n: num(locked.length) })));
      const list = el('div', 'vil-locked-list');
      for (const lv of [...new Set(locked.map(i => i.needLevel))].sort((x, y) => (x || 99) - (y || 99))) {
        const row = el('div', 'vil-locked-row'), mats = el('span', 'vil-locked-mats');
        row.appendChild(el('b', 'vil-locked-h', lv ? tr('li_need', { n: lv }) : tr('soon')));
        for (const k of locked.filter(i => i.needLevel === lv)) {
          const m = el('span', 'vil-locked-mat');
          m.append(_matIco(k.id), el('span', null, _matName(k.material)));
          mats.appendChild(m);
        }
        row.appendChild(mats); list.appendChild(row);
      }
      d.appendChild(list); box.appendChild(d);
    }
    const h = el('details', 'vil-alch-help');
    h.appendChild(el('summary', null, `ⓘ ${tr('al_help')}`));
    h.appendChild(el('p', 'vil-muted', tr('li_help_txt')));
    if (li.test) h.appendChild(el('p', 'vil-muted', `${tr('li_test')}${li.speed > 1 && it.minutes ? ` · ${tr('sm_real', { s: num(li.speed), t: _dur(it.minutes * 60) })}` : ''}`));
    box.appendChild(h);
  };
  function _lithoForm(box, li, it, name, lock) {
    const n = _liQty = Math.max(1, Math.min(li.maxQty, _liQty));
    const cost = _timesRecipe({ coins: 0, gems: 0, fragments: 0, materials: it.materials }, n), time = _dur(it.unitMs * n / 1000);
    const { box: rb, ok } = _recipeBox(cost, li.stock);
    rb.classList.add('vil-recipe-compact');
    box.appendChild(rb);
    box.appendChild(el('p', 'vil-smelt-gives', `→ ${num(n)} × ${name} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}`));
    const row = el('div', 'vil-row vil-alch-row');
    const step = (txt, to, aria, off) => { const s = btn(txt, 'vil-btn vil-alch-step', () => { _liQty = to; _msg = null; render(); }, aria); s.disabled = off || lock; return s; };
    const go = btn(tr('li_go', { n: num(n) }), 'vil-btn vil-btn-primary vil-alch-go vil-lith-act', () => {
      _msg = null;
      _pending = { path: '/api/village/incant/start', body: { item: it.id, qty: n, version: li.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
        ok: () => '', done: () => { _liQty = 1; _liFx = { cast: true }; } };
      _confirm = { text: tr('li_confirm', { n: num(n), item: name, cost: _costText(cost), t: time }), run: () => _send() };
      render();
    });
    go.disabled = !ok || lock;
    row.append(step('−', n - 1, tr('sm_minus'), n <= 1), step('+', n + 1, tr('sm_plus'), n >= li.maxQty), go);
    box.appendChild(row);
  }
  /**
   * Incubateur (#157) : écran dédié fourni par DigCreatures (œuf, chaleur au charbon de l'inventaire, soins, éclosion).
   * Monté une fois par ouverture de l'écran ; les re-rendus du village réutilisent le même conteneur (minuterie unique).
   */
  let _incBox = null;
  _screens.incubator = (box, b) => {
    if (typeof DigCreatures === 'undefined' || !DigCreatures.mountIncubator) { box.appendChild(el('p', 'vil-muted', tr('scr_no_effect'))); return; }
    if (_incBox && _incBox.dataset.bid === String(b.id) && _incBox.dataset.lv === String(b.level)) { box.appendChild(_incBox); return; }
    _incBox = el('div', 'vil-incubator'); _incBox.dataset.bid = String(b.id); _incBox.dataset.lv = String(b.level);   // #216 : niveau gagné → emplacement affiché
    box.appendChild(_incBox);
    DigCreatures.mountIncubator(_incBox, { buildingId: b.id });
  };
  /**
   * Atelier d'alchimie (#169) : une carte par catalyseur (effet exact, stock, coût de la quantité choisie), fabrication
   * confirmée. Tout est vérifié et débité par le serveur ; `version` = recette affichée (refus sans débit si elle a changé).
   */
  let _alQty = {}, _alKind = {}, _alDone = null;      // quantités choisies ; catalyseur qui vient d'être fabriqué (animation, une fois)
  _screens.alchemy = (box) => {
    const al = _data.alchemy;
    if (!al) { box.appendChild(el('p', 'vil-soon-note', tr('al_off'))); return; }
    if (al.potions) {   // #228 : deux produits, un seul atelier ; une potion en cours ouvre son onglet
      if (_alTab == null) _alTab = al.potions.job ? 'potions' : 'catalysts';
      const g = el('div', 'vil-row vil-alch-kind vil-alch-tabs'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', tr('po_tabs'));
      for (const [k, t] of [['catalysts', 'po_tab_cat'], ['potions', 'po_tab']]) {
        const b = btn(tr(t), `vil-btn${_alTab === k ? ' is-on' : ''}`, () => { _alTab = k; _msg = null; render(); });
        b.setAttribute('aria-pressed', String(_alTab === k)); b.dataset.tab = k; b.disabled = _busy || !!_confirm;
        if (k === 'potions') b.dataset.discNode = 'vil:potions';   // #164
        g.appendChild(b);
      }
      box.appendChild(g);
      if (typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);
      if (_alTab === 'potions') { _potionScreen(box, al.potions); return; }
    }
    box.appendChild(el('p', 'vil-muted', tr('al_use')));
    for (const it of al.items) {
      const name = loc(it.names);
      const card = el('div', 'vil-branch vil-alch');
      const head = el('div', 'vil-branch-head');
      const img = el('img', `vil-alch-img${_alDone === it.id ? ' is-new' : ''}`);
      img.src = it.image; img.alt = ''; img.decoding = 'async';
      img.addEventListener('error', () => img.replaceWith(el('span', 'vil-alch-img', it.icon)), { once: true });
      head.appendChild(img);
      const nm = el('div', 'vil-alch-name');
      nm.appendChild(el('b', null, name));
      nm.appendChild(el('span', 'vil-alch-min', `⏱ −${num(it.minutes)} min`));
      nm.appendChild(el('span', 'vil-muted vil-alch-own', tr('al_owned', { n: num(it.owned) })));
      head.appendChild(nm);
      card.appendChild(head);
      if (!it.enabled) { card.appendChild(el('p', 'vil-muted', tr('al_paused'))); box.appendChild(card); continue; }
      const n = Math.max(1, Math.min(al.maxCraft, _alQty[it.id] || 1));
      const kinds = ['classic', ...['natural', 'grown', 'orchard'].filter(k => it[k])], kind = kinds.includes(_alKind[it.id]) ? _alKind[it.id] : 'classic';
      if (kinds.length > 1) {   // #188, #240 : ingrédients d'aventure ou plante du village connus → au choix, même catalyseur
        const g = el('div', 'vil-row vil-alch-kind'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', `${tr('al_kind')} — ${name}`);
        for (const v of kinds) { const b = btn(tr(`al_${v}`), `vil-btn${kind === v ? ' is-on' : ''}`, () => { _alKind[it.id] = v; _msg = null; render(); }); b.setAttribute('aria-pressed', String(kind === v)); b.disabled = _busy || !!_confirm; g.appendChild(b); }
        card.appendChild(g);
      }
      const cost = _timesRecipe(kind === 'classic' ? it.recipe : it[kind], n);
      const { box: rb, ok } = _recipeBox(cost);
      rb.classList.add('vil-recipe-compact');
      card.appendChild(rb);
      const row = el('div', 'vil-row vil-alch-row');
      const step = d => () => { _alQty[it.id] = n + d; _msg = null; render(); };
      const less = btn('−', 'vil-btn vil-alch-step', step(-1), `${tr('al_minus')} — ${name}`); less.disabled = n <= 1 || _busy || !!_confirm;
      const more = btn('+', 'vil-btn vil-alch-step', step(1), `${tr('al_plus')} — ${name}`); more.disabled = n >= al.maxCraft || _busy || !!_confirm;
      const go = btn(tr('al_go', { n: num(n) }), 'vil-btn vil-btn-primary vil-alch-go', () => {
        _msg = null;
        _pending = { path: '/api/village/alchemy', body: { item: it.id, qty: n, ...(kind === 'classic' ? {} : { [kind]: true }), version: al.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, keepScreen: true, quiet: true,
          ok: () => tr('al_ok', { n: num(n), item: name }), done: () => { _alQty[it.id] = 1; _alDone = it.id; } };
        _confirm = { text: tr('al_confirm', { n: num(n), item: name, m: num(it.minutes), cost: _costText(cost) }), run: () => _send() };
        render();
      });
      go.disabled = !ok || _busy || !!_confirm;
      row.append(less, more, go);
      card.appendChild(row);
      box.appendChild(card);
    }
    _alDone = null;
    const help = el('details', 'vil-alch-help');
    help.appendChild(el('summary', null, `ⓘ ${tr('al_help')}`));
    help.appendChild(el('p', 'vil-muted', tr('al_help_txt')));
    box.appendChild(help);
  };
  // ── Potions de Rage (#228) : un lot à la fois, tout vient du serveur ; la potion se boit sur l'écran Dig ──
  const _potionReady = () => { const j = _data && _data.alchemy && _data.alchemy.potions && _data.alchemy.potions.job; return !!j && j.endsAt <= _srvNow(); };
  let _alTab = null, _poItem = null, _poQty = 1, _poNew = null;   // onglet ; potion et quantité choisies ; potion qui vient d'être récupérée (animation, une fois)
  function _potionScreen(box, po) {
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:potions');
    const job = po.job, ready = _potionReady(), fresh = _poNew, lock = _busy || !!_confirm; _poNew = null;
    if (job) _poItem = job.item;
    const it = po.items.find(i => i.id === _poItem) || po.items[0], name = loc(it.names);
    const row = el('div', `vil-keys vil-potions${po.items.length > 3 ? ` has-${po.items.length}` : ''}`); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('po_pick'));
    for (const k of po.items) {
      const on = k.id === it.id;
      const b = btn('', `vil-key${on ? ' is-on' : ''}${fresh === k.id ? ' is-new' : ''}`, () => { _poItem = k.id; _poQty = 1; _msg = null; render(); }, `${loc(k.names)} — ${tr('ky_owned', { n: num(k.owned) })}`);
      b.setAttribute('aria-pressed', String(on)); b.disabled = lock || !!job;
      const im = el('img'); im.src = k.image; im.alt = ''; im.decoding = 'async';
      b.append(im, el('b', 'vil-key-n', num(k.owned)));
      row.appendChild(b);
    }
    box.appendChild(row);
    const info = el('div', 'vil-smelt-info');
    info.append(el('b', null, name), el('span', 'vil-muted', tr(it.damage ? 'po_eff_force' : it.id === 'dexterity' ? 'po_eff_dex' : 'po_eff', { x: num(it.damage || 0), s: num(it.secs), n: num(it.owned) })));
    box.appendChild(info);
    if (ready) {
      const p = el('p', 'vil-smelt-gives vil-smelt-ready', tr('po_ready')); p.setAttribute('role', 'status'); box.appendChild(p);
      const go = btn(tr('po_collect', { n: num(job.qty) }), 'vil-btn vil-btn-primary vil-btn-wide vil-po-act', () => {
        _msg = null;
        _pending = { path: '/api/village/potions/collect', body: { craftId: job.id, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true,
          ok: () => '', done: d => { _poNew = d.result.item; if (typeof DigRage !== 'undefined') DigRage.load().catch(() => {}); } };   // bouton des potions de l'écran Dig
        _send();
      });
      go.disabled = _busy; box.appendChild(go);
    } else if (job) box.appendChild(_countdown(job, t => `×${num(job.qty)} · ${tr('po_works', { t })}`));
    else if (!it.enabled) box.appendChild(el('p', 'vil-muted', tr('al_paused')));
    else if (it.locked) box.appendChild(el('p', 'vil-muted vil-po-full', `🔒 ${tr('po_depth', { m: num(it.minDepth) })}`));   // #242
    else _potionForm(box, po, it, name, lock);
    const h = el('details', 'vil-alch-help');
    h.append(el('summary', null, `ⓘ ${tr('al_help')}`), el('p', 'vil-muted', tr('po_help', { m: num(po.maxOwned), d: num(po.dailyMax) })));
    box.appendChild(h);
  }
  function _potionForm(box, po, it, name, lock) {
    const room = Math.min(po.maxOwned - it.owned, po.dailyMax - po.today), max = Math.max(1, Math.min(po.maxQty, room)), n = _poQty = Math.max(1, Math.min(max, _poQty));
    const cost = _timesRecipe({ coins: 0, gems: 0, fragments: 0, materials: it.materials }, n), time = _dur(it.minutes * 60 * n).replace(/ 00 s$/, '');
    const { box: rb, ok } = _recipeBox(cost, _data.have.materials);
    rb.classList.add('vil-recipe-compact'); box.appendChild(rb);
    if (room < 1) { box.appendChild(el('p', 'vil-muted vil-po-full', it.owned >= po.maxOwned ? tr('po_full', { m: num(po.maxOwned) }) : tr('po_today', { m: num(po.dailyMax) }))); return; }
    box.appendChild(el('p', 'vil-smelt-gives', `→ ${num(n)} × ${name} · ⏱\u00a0${time.replace(/ /g, '\u00a0')}`));
    const row = el('div', 'vil-row vil-alch-row');
    const step = (txt, to, aria, off) => { const b = btn(txt, 'vil-btn vil-alch-step', () => { _poQty = to; _msg = null; render(); }, aria); b.disabled = off || lock; return b; };
    const go = btn(tr('po_go', { n: num(n) }), 'vil-btn vil-btn-primary vil-alch-go vil-po-act', () => {
      _msg = null;
      _pending = { path: '/api/village/potions/start', body: { item: it.id, qty: n, version: po.version, requestId: _reqId(), expectRev: _data.rev }, pay: true, quiet: true, keepScreen: true, ok: () => '', done: () => { _poQty = 1; } };
      _confirm = { text: tr('po_confirm', { n: num(n), item: name, cost: _costText(cost), t: time }), run: () => _send() };
      render();
    });
    go.disabled = !ok || lock;
    row.append(step('−', n - 1, tr('al_minus'), n <= 1), step('+', n + 1, tr('al_plus'), n >= max), go);
    box.appendChild(row);
    _lackSources(box, po.sources, cost.materials, lock);
  }
  /** Ce qui manque : où le trouver, d'après les vraies tables et les lieux ouverts à ce joueur (potions #228, compost #239). */
  function _lackSources(box, sources, materials, lock) {
    let trip = false, grow = false;
    for (const [id, q] of Object.entries(materials)) {
      const src = sources[id]; if (!src || (_data.have.materials[id] || 0) >= q) continue;
      const diets = new Map(src.places.flatMap(z => z.diets).map(d => [d.id, `${d.icon} ${loc(d.names)}`])), parts = [];
      if (src.places.length) { if (!_canFind(id)) trip = true; parts.push(...(src.places.some(z => z.all) ? [] : [[...diets.values()].join(', ')]), src.places.slice(0, 3).map(z => loc(z.names)).join(', ')); }
      else if (src.crops) { grow = true; parts.push(`🌱 ${tr('po_crops')}`); }
      if (parts.length) box.appendChild(el('p', 'vil-muted vil-mq-src', `${_matName(id)} : ${parts.join(' · ')}`));
    }
    if (trip) _toDiglings(box, 'po_find', lock);
    if (grow && _data.crops) { const f = btn(tr('po_grow'), 'vil-btn vil-btn-wide vil-to-grow', () => { _closeScreen(false); _sel = { kind: 'crops' }; _msg = null; render(); }); f.disabled = lock; box.appendChild(f); }
  }
  const _timesRecipe = (r, n) => ({ coins: r.coins * n, gems: r.gems * n, fragments: r.fragments * n, materials: Object.fromEntries(Object.entries(r.materials || {}).map(([k, q]) => [k, q * n])) });
  /** Secondes restantes d'après l'échéance du serveur : la même valeur quel que soit le moment où l'écran est rouvert (#182). */
  const _secLeft = work => Math.ceil((work.endsAt - _srvNow()) / 1000);
  /** Compte à rebours de travaux (bâtiment ou forge) : relit la vue à la fin, le serveur conclut lui-même. */
  function _countdown(work, fmt) {
    const p = el('p', 'vil-works');
    p.setAttribute('role', 'status');
    const total = Math.max(1, (work.endsAt - (work.startedAt || work.endsAt - 1000)) / 1000);
    const bar = el('span', 'vil-works-bar'); const fill = el('span', 'vil-works-fill'); bar.appendChild(fill);
    const txt = el('span', 'vil-works-txt');
    p.appendChild(txt); p.appendChild(bar);
    const upd = () => {
      const left = _secLeft(work);
      fill.style.width = `${Math.max(0, Math.min(100, 100 - (left / total) * 100))}%`;
      if (left <= 0) {
        txt.textContent = tr('scr_works_done');
        setTimeout(async () => { if (_opened && (_screen != null || _onUps()) && await _load()) render(); }, 1200);
        return false;
      }
      txt.textContent = fmt(_dur(left));
      return true;
    };
    if (upd()) _tickers.push(upd);
    _startTick();
    return p;
  }
  function _startTick() {
    if (!_tick && _tickers.length) _tick = setInterval(() => { _tickers = _tickers.filter(f => f()); if (!_tickers.length) _stopTick(); }, 1000);
  }
  let _tickers = [];
  const _assetOf = b => { const r = A && _monOf(b.type); return r ? (r.image ? { url: r.image, fit: 'bottom' } : null) : A && A.buildingAsset ? A.buildingAsset(b) : null; };   // #210
  /** Visuel du bâtiment : image #149 (VillageAssets) sur un fond de terrain ; sinon l'icône du catalogue. */
  function _heroArt(b, c) {
    const art = el('div', 'vil-hero-art');
    const asset = _assetOf(b);
    if (A && A.terrainUrl) art.style.backgroundImage = `url("${A.terrainUrl('grass', 128)}")`;
    if (asset) {
      const img = el('img', `vil-hero-img${asset.fit === 'wide' ? ' is-wide' : ''}`);
      img.alt = c ? loc(c.names) : b.type;
      img.decoding = 'async';
      img.src = asset.url ? asset.url.big : A.buildingUrl(asset.file, 768);
      img.addEventListener('error', () => { img.replaceWith(el('span', 'vil-hero-emoji', (c && c.icon) || '🏗️')); });
      art.appendChild(img);
    } else art.appendChild(el('span', 'vil-hero-emoji', (c && c.icon) || '🏗️'));
    if (b.kind === 'monument') return art;   // #210 : pas de niveau
    const badge = el('span', 'vil-hero-lv', tr('scr_lvl_badge', { n: b.level }));
    art.appendChild(badge);
    // #180 : onglet Recette de la Forge — niveau de test et niveau réel nommés, jamais confondus
    if (b.kind === 'forge' && _onTrial()) {
      badge.textContent = tr('lv_test', { n: _data.forgeTrial.building.level });
      art.appendChild(el('span', 'vil-hero-lv vil-hero-lv-real', tr('lv_real', { n: b.level })));
    }
    return art;
  }
  function _renderScreen() {
    const b = (_data.buildings || []).find(x => x.id === _screen);
    const c = b && _cat(b.type);
    if (_stage) _stage.hidden = true;
    const t = _root.querySelector('.vil-top'); if (t) t.replaceWith(_top());
    let scr = _root.querySelector('.vil-bscreen');
    const keepScroll = scr ? scr.scrollTop : 0;
    // #180 : la section où le joueur vient d'agir garde sa place à l'écran, même si un ancien message disparaît au-dessus d'elle
    const upTop = () => { const u = ((_confirm && _confirm.modal) || _msgAt === 'up') && scr.querySelector('.vil-up-sec'); return u ? u.getBoundingClientRect().top : null; }, top0 = scr ? upTop() : null;
    if (!scr) {
      scr = el('section', 'vil-bscreen'); scr.setAttribute('role', 'region'); _root.appendChild(scr);
      scr.addEventListener('keydown', e => { if (e.key === 'Escape' && !_confirm) { e.preventDefault(); goUp(); } });
    }
    _stopTick();
    scr.textContent = '';
    scr.setAttribute('aria-label', c ? loc(c.names) : b.type);
    // #136 (25/12) : sous-vue « Mes Diglings » de la maison (liste ou fiche), à la place du contenu de la maison
    if (_crSub && b.kind === 'house' && _renderDiglings(scr)) { scr.scrollTop = keepScroll; return; }
    if (_crSub) _crReset();
    // ① Visuel + niveau actuel + description
    // Incubateur (#157) : sa chambre illustrée est l'écran principal → visuel réduit, règles dans son ⓘ (pas de description)
    const hero = el('div', b.kind === 'incubator' || (b.kind === 'crafting' && _data.chestKeys) || (b.kind === 'leather' && _data.leather) || (b.kind === 'training' && _data.training) || (b.kind === 'compost' && _data.compost) || (b.kind === 'sawmill' && _data.sawmill) || (b.kind === 'mechanics' && _data.mechanics) || b.kind === 'altar' || (b.kind === 'pharmacy' && _data.pharmacy) || (b.kind === 'arcane' && _data.magic) || (['well', 'farm'].includes(b.kind) && _cr()) || ['forge', 'foundry', 'cistern'].includes(b.kind) ? 'vil-hero vil-hero-compact' : 'vil-hero');
    const art = _heroArt(b, c);
    if (b.kind === 'house' && b.maxLevel > 1) { const lv = art.querySelector('.vil-hero-lv'); if (lv) lv.remove(); }   // #193 : niveau écrit une seule fois, dessous
    hero.appendChild(art);
    const cap = el('div', 'vil-hero-cap');
    // Niveau déjà sur le visuel : ici seulement la progression « n / max » quand le bâtiment a plusieurs niveaux
    if (b.maxLevel > 1 && !(b.kind === 'forge' && _onTrial())) cap.appendChild(el('span', 'vil-scr-level', tr('scr_level_max', { n: b.level, m: b.maxLevel })));
    if (b.kind === 'house') { if (b.next) cap.appendChild(el('p', 'vil-desc', tr('house_grow'))); if (_data.house) cap.append(el('p', 'vil-desc vil-pw-slots', tr('pw_slots', { n: _data.house.works.max })), el('p', 'vil-desc vil-land-n', _landText())); }   // #193, #233, #258
    else if (c && loc(c.descriptions) && b.kind !== 'incubator' && !(b.kind === 'forge' && _onTrial())) cap.appendChild(el('p', 'vil-desc', loc(c.descriptions)));
    hero.appendChild(cap);
    if (!(b.kind === 'forge' && !_onTrial()) && !(b.kind === 'sanctuary' && _data.lithomancy) && !(b.kind === 'foundry' && _data.smelting) && !(b.kind === 'alchemy' && _data.alchemy && _data.alchemy.potions)) scr.appendChild(hero);   // #181/#202/#228 : ces ateliers montrent d'abord leurs produits
    const m = _confirm && _confirm.modal ? null : _msgEl(); if (m) scr.appendChild(m);
    if (_confirm && !_confirm.modal) scr.appendChild(_confirmBox());
    _modeBadge(scr, { sanctuary: 'lithomancy', alchemy: 'alchemy', crafting: 'chest_keys', leather: 'leather', training: 'training', well: 'crops', farm: 'farm', compost: 'compost', sawmill: 'sawmill', mechanics: 'mechanics', pharmacy: 'climates', altar: 'altars', foundry: 'smelting', forge: _onSmelt() ? 'smelting' : null }[b.kind]);
    // ② Contenu métier du type (maison, forge… : chacun le sien)
    const body = el('div', 'vil-scr-body');
    const fn = _screens[b.kind];
    if (fn) { try { fn(body, b, c); } catch (_) {} } else if (!c || !loc(c.descriptions)) body.appendChild(el('p', 'vil-muted', tr('scr_no_effect')));   // #211 : la description le dit déjà
    scr.appendChild(body);
    // ③ Amélioration (commune) : travaux, prochain niveau, ou emplacement « bientôt » sans bouton
    if (b.kind !== 'forge') _screenLevels(scr, b, c);   // #202 : niveau de la Forge dans son en-tête, coût en fenêtre
    if (m && _msgAt) { const at = scr.querySelector(_msgAt === 'up' ? '.vil-up-sec' : '.vil-fg-card'); if (at) at.appendChild(m); }   // rien ne s'insère au-dessus : l'écran ne bouge pas
    // ④ Actions secondaires
    const foot = el('div', 'vil-row vil-scr-foot');
    if (_inSmelt()) {   // la Fonte n'est pas un bâtiment : ni déplacement ni date
      foot.appendChild(btn(tr('fg_village'), 'vil-btn', () => { _scrRet = null; _closeScreen(); }));
      scr.appendChild(foot); scr.scrollTop = keepScroll; return;
    }
    foot.appendChild(btn(tr('scr_move'), 'vil-btn', () => { _closeScreen(false); _startMove(b); }));
    scr.appendChild(foot);
    let d = b.builtAt;
    try { d = new Date(`${String(b.builtAt).replace(' ', 'T')}Z`).toLocaleDateString(_lang(), { day: 'numeric', month: 'long' }); } catch (_) {}
    scr.appendChild(el('p', 'vil-muted', tr('bld_built', { d })));
    scr.scrollTop = keepScroll;
    const top1 = top0 == null ? null : upTop();
    if (top1 != null) scr.scrollTop += top1 - top0;
  }
  /** Partie commune « niveau / travaux / amélioration » (tous les types qui ont des niveaux actifs). */
  function _screenLevels(scr, b, c) {
    if (b.work) {
      const sec = _section(scr, tr('scr_sec_up'), 'vil-up-sec');
      sec.appendChild(_countdown(b.work, t => tr('scr_works', { n: b.work.target, t }))); _helpedLine(sec, b.work);
      sec.appendChild(el('p', 'vil-muted', tr('scr_offline')));
      if (b.kind === 'well') sec.appendChild(el('p', 'vil-muted', tr('wl_works')));   // #236
      return;
    }
    if (!b.levelsOn) {
      // Emplacement réservé : ce que débloquera le prochain niveau (règle validée), SANS coût, durée ni bouton
      if (b.upcoming) {
        const sec = _section(scr, tr('scr_sec_up'), 'is-soon');
        sec.appendChild(el('p', 'vil-soon-title', `🔒 ${tr('scr_up_soon', { n: b.upcoming.level })}`));
        const e = _effText(b.kind, b.upcoming.effects);
        if (e) sec.appendChild(el('p', 'vil-p', tr('scr_unlocks', { e })));
        sec.appendChild(el('p', 'vil-muted', tr('scr_up_soon_txt')));
      }
      return;
    }
    if (!b.next) { scr.appendChild(el('p', 'vil-muted', tr('scr_max'))); return; }
    const nx = b.next;
    const card = _section(scr, tr('scr_sec_up'), 'vil-next vil-up-sec');
    const eff = _effText(b.kind, nx.effects);
    card.appendChild(el('h4', 'vil-h4', `${tr('scr_next', { n: nx.level })}${eff && !['training', 'sawmill', 'foundry'].includes(b.kind) ? ` — ${eff}` : ''}`));
    card.appendChild(el('p', 'vil-muted', tr('scr_duration', { t: nx.durationSec > 0 ? _dur(nx.durationSec) : tr('scr_instant') })));
    const sl = ['training', 'sawmill', 'foundry'].includes(b.kind) ? DigSlots.gains(b.kind, b.effects, nx.effects, num, e => { const it = _data.smelting && _data.smelting.recipes[0]; return it ? _each(Math.max(it.minutes * 0.8, it.minutes - (e.savedMin || 0)) * 60) : ''; }) : [];   // #297 : avant → après
    if (sl.length) {
      const dl = el('dl', 'vil-gains'); for (const [k, x, y] of sl) { const d = el('div'), v = el('dd'); v.append(el('span', null, x), el('span', 'vil-gains-to', ' → '), el('b', null, y)); d.append(el('dt', null, k), v); dl.appendChild(d); }
      card.appendChild(dl);
    }
    const { box, ok: enough } = _recipeBox(nx.recipe), ok = enough || !!nx.free;
    card.appendChild(nx.free ? el('p', 'vil-muted', tr('li_free', { cost: _costText(nx.recipe) })) : box);   // #183 : bâtiment de recette, rien n'est débité
    if (b.kind === 'house') card.insertBefore(el('p', 'vil-p vil-pw-slots-up', tr('pw_slots_up', { n: b.level, m: nx.level })), card.children[2] || null);   // #233 : l'intérêt du niveau suivant
    if (b.kind === 'house') {   // #258 : terrain gagné ; rien si ce niveau n'en ajoute pas
      const at = n => ((b.table || []).find(r => r.level === n) || {}).lands, n = _data.house && _data.house.lands ? _data.house.lands.max : at(b.level), m = at(nx.level);
      if (m > n) card.insertBefore(el('p', 'vil-p vil-land-up', tr('land_up', { n, m })), card.children[3] || null);
    }
    if (b.kind === 'well' && b.effects) card.insertBefore(el('p', 'vil-p vil-well-up', tr('wl_up', { n: num(b.effects.buckets), m: num(nx.effects.buckets) })), card.children[2] || null);   // #236
    if (nx.needHouse) {   // #297 : la maison d'abord, chemin direct
      const house = (_data.buildings || []).find(x => x.kind === 'house'); card.appendChild(el('p', 'vil-need-house', DigSlots.tr('need', { n: nx.needHouse })));
      if (house) { const h = btn(DigSlots.tr('go_house'), 'vil-btn vil-btn-wide vil-to-house', () => _openScreen(house.id, { kind: 'building', id: b.id })); h.disabled = _busy; card.appendChild(h); }
    }
    if (nx.slotsFull) card.appendChild(el('p', 'vil-muted', tr('scr_slots')));
    if (!nx.needHouse && (!_confirm || _confirm.modal)) {
      const go = btn(tr('scr_upgrade', { n: nx.level }), 'vil-btn vil-btn-primary vil-btn-wide vil-up-go', () => {
        _msg = null;
        const instant = !(nx.durationSec > 0);
        _pending = { path: '/api/village/upgrade', body: { buildingId: b.id, requestId: _reqId(), expectRev: _data.rev, version: nx.version }, pay: true, keepScreen: true,
          ok: () => tr(instant ? 'ok_upgrade_now' : 'ok_upgrade') };
        _confirm = { text: nx.free ? `${tr('scr_upgrade', { n: nx.level })} — ${tr('li_free', { cost: _costText(nx.recipe) })}` : tr('confirm_upgrade', { n: nx.level, cost: _costText(nx.recipe) }), run: () => _send() };
        render();
      });
      go.disabled = !ok || !!nx.slotsFull || _busy;
      card.appendChild(go);
      if (!ok) card.appendChild(el('p', 'vil-muted', tr('missing_hint')));
    }
    // #276 : prix en pièces des niveaux d'après, pour s'organiser avant la fin de la saison
    const later = (b.table || []).filter(r => r.level > nx.level);
    if (later.length) {
      const d = el('details', 'vil-later'), ul = el('ul', 'vil-later-list'); d.appendChild(el('summary', null, tr('scr_later')));
      for (const r of later) ul.appendChild(el('li', 'vil-muted', tr('scr_later_row', { n: r.level, c: num(r.coins), t: r.durationSec > 0 ? _dur(r.durationSec) : tr('scr_instant') })));
      d.appendChild(ul); card.appendChild(d);
    }
  }

  // ── Placement / déplacement ─────────────────────────────────────────────────
  function _startPlace(c) {
    const cfg = _cfg();
    let spot = null;
    if (c.kind === 'house') {
      const f = _data.parcels.find(p => p.ordinal === 0) || cfg.firstParcel;
      spot = { x: f.px * cfg.parcelSize + Math.floor((cfg.parcelSize - c.w) / 2), y: f.py * cfg.parcelSize + Math.floor((cfg.parcelSize - c.h) / 2) };
    } else spot = G ? G.firstFreeSpot(cfg, _data, { w: c.w, h: c.h, kind: c.kind }, _cropRects()) : null;
    if (!spot) { _msg = { text: tr('no_room'), kind: 'err' }; render(); return; }   // #200 : aucun emplacement → pas de placement
    _ghost = { type: c.id, name: loc(c.names), kind: c.kind, w: c.w, h: c.h, icon: c.icon, color: c.color, monumentId: c.monumentId,
      x: spot.x, y: spot.y, ret: _sel && _sel.kind === 'catalog' ? { sel: { ..._sel }, cam: { ...cam } } : null };
    _mode = 'place'; _sel = null; _msg = null; _confirm = null;
    _focusGhost();
    render();
  }
  function _startMove(b) {
    const c = _cat(b.type);
    _ghost = { type: b.type, name: c ? loc(c.names) : b.type, kind: b.kind, w: b.w, h: b.h, icon: c && c.icon, color: c && c.color, x: b.x, y: b.y, buildingId: b.id, from: { x: b.x, y: b.y } };
    _mode = 'move'; _sel = null; _msg = null; _confirm = null;
    try { if (navigator.vibrate) navigator.vibrate(30); } catch (_) {}
    render();
  }
  /** Annuler : rien n'est débité ; un placement parti du catalogue revient à son détail, cadrage de la carte rendu (#212). */
  function _cancelPlace() {
    const r = _mode === 'place' && _ghost ? _ghost.ret : null;
    _mode = 'view'; _ghost = null; _msg = null; _pending = null;
    if (r) { _sel = r.sel; Object.assign(cam, r.cam); _clampCam(); }
    render();
  }
  /** Position du bâtiment tenu, gardée dans le paysage visible (cases). */
  function _inLand(x, y) {
    const w = _land().near;
    return { x: Math.max(w.x0 / T, Math.min(w.x1 / T - _ghost.w, x)), y: Math.max(w.y0 / T, Math.min(w.y1 / T - _ghost.h, y)) };
  }
  function _nudge(dx, dy) {
    if (!_ghost) return;
    Object.assign(_ghost, _inLand(_ghost.x + dx, _ghost.y + dy));
    _renderSheet(); _draw();
  }
  function _focusGhost() {
    if (!_ghost) return;
    const cx = (_ghost.x + _ghost.w / 2) * T, cy = (_ghost.y + _ghost.h / 2) * T;
    const sx = (cx - cam.x) * cam.s + _cw / 2, sy = (cy - cam.y) * cam.s + _ch / 2;
    if (sx < 40 || sy < 40 || sx > _cw - 40 || sy > _ch * 0.36) { cam.x = cx; cam.y = cy + (_ch * 0.27) / cam.s; _clampCam(); }
  }
  function _confirmPlace() {
    if (!_ghost || _busy) return;
    if (_mode === 'move') {
      _pending = { path: '/api/village/move', body: { buildingId: _ghost.buildingId, x: _ghost.x, y: _ghost.y, requestId: _reqId(), expectRev: _data.rev }, pay: false, ok: () => tr('ok_move') };
    } else if (_ghost.monumentId) {
      const name = _ghost.name;
      _pending = { path: '/api/village/monument/place', body: { monumentId: _ghost.monumentId, x: _ghost.x, y: _ghost.y, requestId: _reqId(), expectRev: _data.rev }, pay: false, quiet: true, ok: () => tr('ok_mon', { name }) };
    } else {
      const c = _cat(_ghost.type);
      const name = _ghost.name;
      _pending = { path: '/api/village/build', body: { type: _ghost.type, x: _ghost.x, y: _ghost.y, requestId: _reqId(), expectRev: _data.rev, ...(c && c.free ? { free: true } : {}) }, pay: true,
        ok: () => (c && c.kind === 'house' ? tr('ok_house') : tr('ok_build', { name })) };
    }
    _send();
  }

  /** Envoie l'action en attente (la même clé de requête est réutilisée si le réseau coupe : jamais deux débits). */
  async function _send() {
    if (!_pending || _busy) return;
    const p = _pending;
    _msg = _confirm && _confirm.modal ? null : _msg; _msgAt = p.at || null;
    _busy = true; render();
    let r = null;
    try { r = p.pay && hooks.pay ? await hooks.pay(p.path, p.body) : await hooks.api('POST', p.path, p.body); } catch (_) { r = null; }
    _busy = false;
    if (!r || (!r.ok && !r.status)) { _msg = { text: tr('e_net'), kind: 'err' }; render(); return; }
    if (r.handled) { _pending = null; _confirm = null; render(); return; }
    const d = r.data || {};
    if (d.village) _setData(d.village);
    if (r.ok) {
      _pending = null; _confirm = null; _mode = 'view'; _ghost = null; if (!p.keepSel) _sel = null;
      if (!p.keepScreen) _screen = null;
      const said = p.ok(d);
      _msg = said ? { text: `${said}${d.sandbox ? ` ${tr('ok_test')}` : ''}`, kind: 'ok' } : null;
      if (p.done && !d.duplicate) p.done(d);
      if (hooks.toast && !d.duplicate && !p.quiet) try { hooks.toast('🏡', p.ok(), 'success', p.path === '/api/village/move' ? 'village_move' : undefined); } catch (_) {}
      render();
      return;
    }
    // #168 : plafond anti-rafale (429) — rien n'a été débité ; la confirmation reste ouverte avec la même clé de
    // requête, le joueur réessaie après le délai indiqué (message traduit, plus de « Action impossible : … »).
    if (r.status === 429) {
      _msg = { text: tr('e_rate', { s: Math.max(1, Math.round(Number(d.retryAfter) || 60)) }), kind: 'err' };
      render();
      return;
    }
    _pending = null; _confirm = null;
    const code = d.code;
    if (code === 'max_count' || code === 'unavailable') { _mode = 'view'; _ghost = null; _msg = { text: tr(`e_${code}`), kind: 'err' }; }
    else if (code === 'stale') { _mode = 'view'; _ghost = null; _msg = { text: tr('e_stale'), kind: 'err' }; }
    else if (code === 'missing') _msg = { text: tr('e_missing'), kind: 'err' };
    else if (code === 'no_save') _msg = { text: tr('e_no_save'), kind: 'err' };
    else if (code === 'max_parcels') _msg = { text: tr('parcel_max'), kind: 'err' };
    else if (['already_placed', 'house_level', 'parcel_busy', 'parcel_works_full', 'busy', 'works_full', 'max_level', 'levels_off', 'forge_busy', 'forge_required', 'forge_tier', 'recipe_changed', 'recipe_off', 'alchemy_required',
      'arcane_required', 'magic_known', 'mana_busy', 'mana_full', 'mana_empty', 'mana_wait', 'orchard_gone', 'orchard_here', 'orchard_wait', 'orchard_changed', 'orchard_fed', 'orchard_grown', 'crop_gone', 'crop_soon', 'crop_dry', 'no_fertilizer', 'compost_changed', 'compost_busy', 'compost_empty', 'compost_wait', 'compost_full', 'compost_required', 'field_gone', 'crop_here', 'crop_changed', 'crop_paused', 'crop_full', 'crop_ripe', 'not_ripe', 'no_seed', 'no_water', 'parcel_built', 'well_gone', 'well_busy', 'well_paused', 'well_empty', 'well_wait', 'smelt_busy', 'smelt_empty', 'smelt_wait', 'key_locked', 'key_busy', 'key_empty', 'key_wait', 'key_full', 'craft_required', 'train_required', 'train_site', 'train_busy', 'train_max', 'train_away', 'train_empty', 'train_wait', 'train_ready', 'incant_busy', 'incant_empty', 'incant_wait', 'stone_locked', 'sanctuary_required', 'trial_empty', 'trial_wait', 'potion_busy', 'potion_empty', 'potion_wait', 'potion_full', 'potion_daily', 'potion_depth'].includes(code)) _msg = { text: tr(`e_${code}`), kind: 'err' };
    else if (/^(sawmill_|plank_moved$)/.test(code)) _msg = { text: DigCart.err(code) || d.error, kind: 'err' };   // #281
    else if (DigSlots.err(code)) _msg = { text: DigSlots.err(code), kind: 'err' };   // #297
    else if (/^charcoal_/.test(code)) _msg = { text: DigCharcoal.err(code) || d.error, kind: 'err' };   // #296
    else if (/^(mechanics_|smelt_level$)/.test(code)) _msg = { text: DigMech.err(code) || d.error, kind: 'err' };   // #287
    else if (/^altar_/.test(code)) _msg = { text: DigAltar.err(code) || d.error, kind: 'err' };   // #295
    else if (/^(pharmacy_|train_sick$|climate_changed$)/.test(code)) _msg = { text: DigClimate.err(code) || d.error, kind: 'err' };   // #279
    else if (SPOT_TXT[code]) _msg = { text: tr(SPOT_TXT[code]), kind: 'err' };
    else _msg = { text: tr('e_generic', { msg: d.error || r.status }), kind: 'err' };
    if (r.status === 404 && code === 'preview_off') { _setAllowed(false); return; }
    render();
  }

  // ── Caméra ───────────────────────────────────────────────────────────────────
  /**
   * Paysage autour du terrain (#284) : parcelles à dessiner, rectangle visible (px) et brume. Recalculé seulement quand le terrain change ; les
   * coordonnées restent celles du serveur, donc la caméra ne bouge pas quand la carte s'étend.
   */
  let _landMemo = null;
  function _land() {
    const ps = _data ? [..._data.parcels, ..._pws()] : [], cfg = _cfg(), P = cfg.parcelSize * T, key = `${P}|${ps.map(p => `${p.px},${p.py}`).join(' ')}`;
    if (_landMemo && _landMemo.key === key) return _landMemo;
    const cells = G.surroundings(ps, cfg.gridParcels, VillageMist.ROWS), all = [...cells.values()], box = n => { const b = G.bounds(all.filter(c => c.d <= n)); return { x0: b.x0 * P, y0: b.y0 * P, x1: b.x1 * P, y1: b.y1 * P }; };
    const mist = VillageMist.mask(cells, G.bounds); mist.img = VillageMist.image(mist);
    return (_landMemo = { key, cells, list: all.sort((a, b) => a.py - b.py || a.px - b.px), near: box(1), far: box(2), mist });
  }
  function _minScale() { const w = _land().far; return Math.max(0.02, Math.min(_cw / (w.x1 - w.x0), _ch / (w.y1 - w.y0)) * 0.85); }
  const MAX_SCALE = 4;
  function _clampCam() {
    const w = _land().near;
    cam.s = Math.max(_minScale(), Math.min(MAX_SCALE, cam.s));
    cam.x = Math.max(w.x0, Math.min(w.x1, cam.x));
    cam.y = Math.max(w.y0, Math.min(w.y1, cam.y));
  }
  function _fitRect(x0, y0, x1, y1) {
    const sheetH = _sheet && !_sheet.classList.contains('is-dock') ? Math.min(_sheet.offsetHeight || 0, _ch * 0.5) : 0;
    const availH = Math.max(80, _ch - sheetH - 20);
    cam.s = Math.min((_cw - 24) / (x1 - x0), availH / (y1 - y0));
    cam.x = (x0 + x1) / 2;
    cam.y = (y0 + y1) / 2 + (sheetH / 2) / Math.max(cam.s, 0.01);
    _clampCam(); _draw();
  }
  function _fitOwned() {
    if (!_data || !_data.parcels.length) { _fitWorld(); return; }
    const s = _cfg().parcelSize * T;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of _data.parcels) { x0 = Math.min(x0, p.px * s); y0 = Math.min(y0, p.py * s); x1 = Math.max(x1, (p.px + 1) * s); y1 = Math.max(y1, (p.py + 1) * s); }
    const pad = s * 0.6;
    _fitRect(x0 - pad, y0 - pad, x1 + pad, y1 + pad);
  }
  function _fitWorld() { const w = _land().far; _fitRect(w.x0, w.y0, w.x1, w.y1); }
  function _zoomAt(f, sx = _cw / 2, sy = _ch / 2) {
    const wx = (sx - _cw / 2) / cam.s + cam.x, wy = (sy - _ch / 2) / cam.s + cam.y;
    cam.s = Math.max(_minScale(), Math.min(MAX_SCALE, cam.s * f));
    cam.x = wx - (sx - _cw / 2) / cam.s; cam.y = wy - (sy - _ch / 2) / cam.s;
    _clampCam(); _draw();
  }
  function _screenToWorld(sx, sy) { return { x: (sx - _cw / 2) / cam.s + cam.x, y: (sy - _ch / 2) / cam.s + cam.y }; }
  function _screenToTile(sx, sy) { const w = _screenToWorld(sx, sy); return { x: Math.floor(w.x / T), y: Math.floor(w.y / T) }; }
  function _resize() {
    if (!_canvas || !_stage) return;
    const r = _stage.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;   // carte cachée (écran d'un bâtiment) : caméra et zoom conservés tels quels
    _dpr = Math.min(2, window.devicePixelRatio || 1);
    _cw = Math.max(1, Math.round(r.width)); _ch = Math.max(1, Math.round(r.height));
    _canvas.width = Math.round(_cw * _dpr); _canvas.height = Math.round(_ch * _dpr);
    _canvas.style.width = `${_cw}px`; _canvas.style.height = `${_ch}px`;
    if (!_fitted) { _fitted = true; _fitOwned(); } else { _clampCam(); _draw(); }
  }

  // ── Gestes : tap / glisser / pincer / appui long / molette / clavier ──────
  function _bindGestures() {
    const c = _canvas;
    const pts = new Map();
    let g = null;   // { type: 'pending'|'pan'|'pinch'|'drag', ... }
    let lpTimer = 0;
    const pos = e => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const cancelLp = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; } };
    const onGhost = p => { if (!_ghost) return false; const t = _screenToTile(p.x, p.y); return t.x >= _ghost.x && t.x < _ghost.x + _ghost.w && t.y >= _ghost.y && t.y < _ghost.y + _ghost.h; };

    c.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
      const p = pos(e);
      pts.set(e.pointerId, p);
      if (pts.size === 2) {
        cancelLp();
        const [a, b] = [...pts.values()];
        g = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        return;
      }
      if (pts.size > 2) return;
      const ghostHit = (_mode === 'place' || _mode === 'move') && onGhost(p);
      g = { type: 'pending', sx: p.x, sy: p.y, lx: p.x, ly: p.y, t: Date.now(), ghost: ghostHit, long: false };
      if (ghostHit) { const t = _screenToTile(p.x, p.y); g.offX = t.x - _ghost.x; g.offY = t.y - _ghost.y; }
      if (_mode === 'view') {
        const hit = _hitBuilding(p);
        if (hit) {
          lpTimer = setTimeout(() => { lpTimer = 0; if (g && g.type === 'pending') { g.long = true; _startMove(hit); } }, _cfg().longPressMs || 1000);
        }
      }
    });
    c.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const p = pos(e);
      pts.set(e.pointerId, p);
      if (!g) return;
      if (g.type === 'pinch' && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        cam.x -= (mx - g.mx) / cam.s; cam.y -= (my - g.my) / cam.s;
        g.mx = mx; g.my = my;
        _zoomAt(d / g.d, mx, my);
        g.d = d;
        return;
      }
      if (g.type === 'pending' && Math.hypot(p.x - g.sx, p.y - g.sy) > MOVE_TOL) { cancelLp(); g.type = g.ghost ? 'drag' : 'pan'; }
      if (g.type === 'pan') { cam.x -= (p.x - g.lx) / cam.s; cam.y -= (p.y - g.ly) / cam.s; _clampCam(); _draw(); }
      if (g.type === 'drag' && _ghost) {
        const t = _screenToTile(p.x, p.y);
        const { x: nx, y: ny } = _inLand(t.x - g.offX, t.y - g.offY);
        if (nx !== _ghost.x || ny !== _ghost.y) { _ghost.x = nx; _ghost.y = ny; _renderSheet(); _draw(); }
      }
      g.lx = p.x; g.ly = p.y;
    });
    const end = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      cancelLp();
      if (g && g.type === 'pinch') { if (pts.size === 0) g = null; else g = { type: 'pan-after-pinch' }; return; }
      if (g && g.type === 'pending' && !g.long && e.type === 'pointerup' && Date.now() - g.t < 900) _tap(pos(e));
      if (pts.size === 0) g = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('lostpointercapture', e => { if (pts.has(e.pointerId)) end(e); });
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => {
      e.preventDefault();
      const p = pos(e);
      _zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), p.x, p.y);
    }, { passive: false });
    c.addEventListener('keydown', e => {
      const k = e.key;
      const step = 2 * T / cam.s;
      if (_mode !== 'view' && _ghost) {
        if (k === 'ArrowLeft') _nudge(-1, 0); else if (k === 'ArrowRight') _nudge(1, 0);
        else if (k === 'ArrowUp') _nudge(0, -1); else if (k === 'ArrowDown') _nudge(0, 1);
        else if (k === 'Enter') _confirmPlace(); else if (k === 'Escape') _cancelPlace(); else if (k === '+' || k === '=') _zoomAt(1.25); else if (k === '-') _zoomAt(0.8); else return;
        e.preventDefault(); return;
      }
      if (k === 'ArrowLeft') cam.x -= step; else if (k === 'ArrowRight') cam.x += step;
      else if (k === 'ArrowUp') cam.y -= step; else if (k === 'ArrowDown') cam.y += step;
      else if (k === '+' || k === '=') { _zoomAt(1.25); e.preventDefault(); return; } else if (k === '-') { _zoomAt(0.8); e.preventDefault(); return; }
      else if (k === 'Enter') { _tap({ x: _cw / 2, y: _ch / 2 }); e.preventDefault(); return; }
      else if (k === 'Escape' && _sel) { _sel = null; render(); e.preventDefault(); return; }
      else return;
      e.preventDefault(); _clampCam(); _draw();
    });
  }

  function _hitBuilding(p) {
    const t = _screenToTile(p.x, p.y);
    return (_data.buildings || []).find(b => t.x >= b.x && t.x < b.x + b.w && t.y >= b.y && t.y < b.y + b.h) || null;
  }
  function _tap(p) {
    if (_mode === 'place' || _mode === 'move') {
      const t = _screenToTile(p.x, p.y);
      Object.assign(_ghost, _inLand(t.x - Math.floor(_ghost.w / 2), t.y - Math.floor(_ghost.h / 2)));
      _renderSheet(); _draw();
      return;
    }
    if (_confirm) return;
    const b = _hitBuilding(p);
    _msg = null;
    if (b) { _openScreen(b.id); return; }
    const t = _screenToTile(p.x, p.y);
    const s = _cfg().parcelSize, px = Math.floor(t.x / s), py = Math.floor(t.y / s), c = _land().cells.get(`${px},${py}`);
    if (!c || c.d > 1) { _sel = null; render(); return; }   // #284 : sous la brume, rien à toucher
    _sel = { kind: 'parcel', px, py };
    render();
  }

  // ── Dessin (à la demande) ────────────────────────────────────────────────────
  let _paintMs = 0;                   // durée du dernier dessin (contrôle de performance, #149)
  function _draw() {
    if (!_ctx || _raf) return;
    _raf = requestAnimationFrame(() => { _raf = 0; const t0 = performance.now(); _paint(); _paintMs = performance.now() - t0; });
  }
  function _shade(hex, f) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = m ? parseInt(m[1], 16) : 0x888888;
    const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
    return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  }
  function _paint() {
    const ctx = _ctx;
    if (!ctx || !_data) return;
    const cfg = _cfg(), s = cfg.parcelSize, P = s * T, land = _land();
    ctx.setTransform(_dpr, 0, 0, _dpr, 0, 0);
    ctx.fillStyle = VillageMist.BASE;
    ctx.fillRect(0, 0, _cw, _ch);
    ctx.setTransform(_dpr * cam.s, 0, 0, _dpr * cam.s, _dpr * (_cw / 2 - cam.x * cam.s), _dpr * (_ch / 2 - cam.y * cam.s));
    const v0 = _screenToWorld(0, 0), v1 = _screenToWorld(_cw, _ch);
    const own = G ? G.ownedSet(_data.parcels) : new Set();
    const buy = new Set((_data.buyable || []).map(p => `${p.px},${p.py}`)), site = new Set(_pws().map(p => `${p.px},${p.py}`));   // #199, #233 : parcelles en travaux
    const placing = _mode !== 'view', lvl = _data.nextParcel && _data.nextParcel.blocked && _data.nextParcel.blocked.reason === 'house_level';   // #258 : terrain possible épuisé à ce niveau de maison
    const lw = 1 / cam.s;
    const x0 = Math.floor(v0.x / P), x1 = Math.floor(v1.x / P), y0 = Math.floor(v0.y / P), y1 = Math.floor(v1.y / P);
    const seen = land.list.filter(c => c.px >= x0 && c.px <= x1 && c.py >= y0 && c.py <= y1);   // parcelles à l'écran seulement
    const each = fn => { for (const c of seen) fn(`${c.px},${c.py}`, c.px * P, c.py * P, c.px, c.py); };
    // 1. sol : même texture partout (#149) ; hors du village, prairie à peine assombrie (achetable) ou sous-bois (indisponible)
    const veil = { buy: new Path2D(), wild: new Path2D() };   // un seul tracé par état : aucun fil clair entre deux parcelles
    let textured = true;
    _woodsUntil = performance.now() + 5;
    const woods = new Set();   // #284 : parcelles de forêt déjà dessinées d'un bloc (sol, sous-bois et arbres)
    each((k, x, y, px, py) => {
      const wild = !own.has(k) && !buy.has(k) && !site.has(k);
      if (wild && _woodTile(ctx, k, x, y, px, py, P, s)) { woods.add(k); return; }
      textured = _terrain(ctx, x, y, P, s) && textured;
      if (!own.has(k)) veil[buy.has(k) || site.has(k) ? 'buy' : 'wild'].rect(x, y, P, P);
    });
    if (!textured) { ctx.fillStyle = '#639b43'; each((k, x, y) => woods.has(k) || ctx.fillRect(x, y, P + lw, P + lw)); }   // images absentes : aplat
    ctx.fillStyle = 'rgba(14,34,16,0.34)'; ctx.fill(veil.buy);
    ctx.fillStyle = 'rgba(8,22,12,0.66)'; ctx.fill(veil.wild);
    // 2. bois des parcelles indisponibles, avec un cadenas discret là où seule la maison bloque (règle du serveur)
    const gate = new Set((_data.lockedParcels || []).map(p => `${p.px},${p.py}`));
    each((k, x, y, px, py) => {
      if (own.has(k) || buy.has(k) || site.has(k)) return;
      if (A && !woods.has(k)) for (const t of A.woodAt(px, py, s)) _sprite(ctx, t.kind, x + t.x * T, y + t.y * T, t.w * T);
      if (gate.has(k) && P * cam.s > 36) _padlock(ctx, x + P / 2, y + P / 2, Math.min(P * 0.13, 13 / cam.s));
    });
    _badges = [];
    if (!_lifeC || _mode !== 'view') VillageMist.draw(ctx, land.mist, P, cam, _cw, _ch, _lifeT);   // #284 : sur la forêt lointaine, sous tout le reste ; en vue simple, calque animé (#290)
    // 3. lisière du village : un seul sentier de terre autour des parcelles réunies, aucun cadre entre elles
    _edge(ctx, own, P, s);
    // 4. repères : coins des parcelles, panneau « à acheter », grille seulement en placement ou sur la parcelle touchée
    each((k, x, y, px, py) => {
      const mine = own.has(k), selHere = _sel && _sel.kind === 'parcel' && _sel.px === px && _sel.py === py;
      if (mine) _corners(ctx, x, y, P, P * 0.09, 'rgba(24,48,14,0.42)', 1.5 * lw);
      else if (buy.has(k)) {
        _corners(ctx, x, y, P, P * 0.16, 'rgba(255,226,140,0.80)', 2 * lw);
        if (lvl) { if (P * cam.s > 36) _padlock(ctx, x + P / 2, y + P / 2, Math.min(P * 0.13, 13 / cam.s)); }
        else if (P * cam.s > 24) _sign(ctx, x + P / 2, y + P / 2, P * 0.30);
      }
      if ((mine && placing) || selHere) {
        ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = lw;
        ctx.beginPath();
        for (let i = 1; i < s; i++) { ctx.moveTo(x + i * T, y); ctx.lineTo(x + i * T, y + P); ctx.moveTo(x, y + i * T); ctx.lineTo(x + P, y + i * T); }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(20,40,10,0.55)'; ctx.lineWidth = 2 * lw; ctx.strokeRect(x + lw, y + lw, P - 2 * lw, P - 2 * lw);
      }
      if (selHere) { ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 3 * lw; ctx.strokeRect(x + 2 * lw, y + 2 * lw, P - 4 * lw, P - 4 * lw); }
    });
    for (const w of _pws()) _drawWork(ctx, w, P);
    _drawPwFx(ctx, P, lw);
    if (_cr() && G) for (const p of [..._fields(), ..._cr().plots]) _drawCrop(ctx, p, P, lw);   // #171 : sous les bâtiments
    if (_or() && G) for (const o of [..._or().plots].sort((a, b) => a.py - b.py)) _drawCrop(ctx, o, P, lw);   // #241
    for (const b of _data.buildings || []) {
      const c = _cat(b.type);
      const movingThis = _ghost && _ghost.buildingId === b.id;
      ctx.globalAlpha = movingThis ? 0.3 : 1;
      _drawBuilding(ctx, b, b.x * T, b.y * T, b.w * T, b.h * T, (c && c.color) || '#888888', (c && c.icon) || '🏗️', _sel && _sel.kind === 'building' && _sel.id === b.id, lw);
      if (b.work && T * cam.s >= 8) {                     // chantier en cours : petit panneau 🚧 dans le coin
        const fs = Math.min(T * 0.9, 18 / cam.s);
        ctx.font = `${fs}px sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
        ctx.fillText('🚧', (b.x + b.w) * T - 2 / cam.s, b.y * T + 2 / cam.s);
        _badges.push([(b.x + b.w) * T - 2 / cam.s - fs * 1.3, b.y * T, fs * 1.3 + 2 / cam.s, fs * 1.2]);
      }
      const inc = _incOf(b);   // #191
      if (inc.state !== 'empty') _drawGauge(ctx, b.x * T, b.y * T, b.w * T, b.h * T, inc, !!b.work);
      if (b.kind === 'well' && _bucket(b.id) && G.wellState(_bucket(b.id), _srvNow()).state === 'ready') _mark(ctx, '💧', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #172
      if (b.kind === 'arcane' && _manaReady()) _mark(ctx, '✨', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #263 : mana prêt
      if (b.kind === 'pharmacy' && _remedyReady()) _mark(ctx, '🌿', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #279 : remède prêt
      if (b.kind === 'compost' && _compostReady()) _mark(ctx, '🌱', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #239 : engrais prêt
      const smelter = b.kind === (_foundryB() ? 'foundry' : 'forge');   // #203
      if (smelter && _smeltReady()) _mark(ctx, '🔥', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #181 : lingots prêts
      else if (b.kind === 'forge' && _trialReady()) _mark(ctx, '🧪', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #180 : niveau de recette prêt
      else if (smelter && _data.smelting && typeof DigDiscover !== 'undefined' && DigDiscover.pending().includes('smelting')) _mark(ctx, '🔥', (b.x + b.w) * T, b.y * T, b.w * T, '#ff5252', lw);   // #164 : fonte jamais ouverte
      if (b.kind === 'crafting' && _keysReady()) _mark(ctx, (_data.chestKeys.planks || []).some(i => i.id === _data.chestKeys.job.item) ? '🪵' : '🗝️', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #182 : clés prêtes
      if (b.kind === 'sawmill' && _sawReady()) _mark(ctx, DigSlots.ready(_data.sawmill, _srvNow())[0].item === 'planche_bois' ? '🪵' : '🛒', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #281
      else if (b.kind === 'sawmill' && _ovenReady()) _mark(ctx, '🔥', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #296 : charbon prêt
      else if (b.kind === 'sawmill' && _data.charcoal && typeof DigDiscover !== 'undefined' && DigDiscover.pending().includes('charcoal')) _mark(ctx, '🔥', (b.x + b.w) * T, b.y * T, b.w * T, '#ff5252', lw);   // #164 : four jamais ouvert
      if (b.kind === 'mechanics' && _mechReady()) _mark(ctx, '⚙️', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #287
      if (b.kind === 'leather' && _satchelReady()) _mark(ctx, '👜', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #213 : sacoche terminée
      if (b.kind === 'alchemy' && _potionReady()) _mark(ctx, '🧪', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #228 : potion prête
      else if (b.kind === 'alchemy' && _data.alchemy && _data.alchemy.potions && typeof DigDiscover !== 'undefined' && DigDiscover.pending().includes('rage_potions')) _mark(ctx, '🧪', (b.x + b.w) * T, b.y * T, b.w * T, '#ff5252', lw);   // #164 : jamais consulté
      if (b.kind === 'training' && _data.training) {   // #214 : chantier, puis séance terminée
        if (_data.training.site && _data.training.site.endsAt > _srvNow()) _mark(ctx, '🚧', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);
        else if (_trainReady()) _mark(ctx, '⭐', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);
      }
      if (b.kind === 'sanctuary' && _lithoReady()) _mark(ctx, '💠', (b.x + b.w) * T, b.y * T, b.w * T, '#ffd54a', lw);   // #183 : pierres prêtes
      ctx.globalAlpha = 1;
    }
    _lifePaint();   // #290 : calques animés, à la même caméra que la carte
    if (_ghost) {
      const sp = _spot();
      const x = _ghost.x * T, y = _ghost.y * T, w = _ghost.w * T, h = _ghost.h * T;
      ctx.globalAlpha = 0.75;
      const gb = _ghost.buildingId ? (_data.buildings || []).find(b => b.id === _ghost.buildingId) : null;
      _drawBuilding(ctx, { type: _ghost.type, kind: _ghost.kind, level: gb ? gb.level : 1 }, x, y, w, h, _ghost.color || '#888888', _ghost.icon || '🏗️', false, lw);
      ctx.globalAlpha = 1;
      ctx.fillStyle = sp.ok ? 'rgba(60,220,90,0.28)' : 'rgba(240,60,60,0.30)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = sp.ok ? '#3cdc5a' : '#ff4d4d';
      ctx.lineWidth = 3 * lw;
      if (!sp.ok) ctx.setLineDash([8 * lw, 5 * lw]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
      // cases fautives : croix (indication non chromatique)
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * lw;
      for (const t of sp.blocked || []) {
        const bx = t.x * T, by = t.y * T, m = T * 0.25;
        ctx.beginPath(); ctx.moveTo(bx + m, by + m); ctx.lineTo(bx + T - m, by + T - m); ctx.moveTo(bx + T - m, by + m); ctx.lineTo(bx + m, by + T - m); ctx.stroke();
      }
      ctx.font = `bold ${Math.max(14 / cam.s, T * 0.6)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3 * lw;
      const tx = x + w - T * 0.4, ty = y + T * 0.4, mark = sp.ok ? '✓' : '✕';
      ctx.strokeText(mark, tx, ty); ctx.fillText(mark, tx, ty);
    }
  }
  // ── Visuels (#149) : sol texturé et images de bâtiments, avec retour au dessin vectoriel ────────
  /** Peint le sol d'une parcelle avec les textures (morceaux de A.CHUNK cases). Rend false si les images ne sont pas prêtes. */
  function _terrain(ctx, x, y, P, s) {
    if (!A) return false;
    const C = A.CHUNK * T, n = Math.ceil(s / A.CHUNK);
    const want = A.pickSize(A.TERRAIN_SIZES, C * cam.s * _dpr);
    const imgs = {};
    for (const t of A.TERRAIN) {
      const im = A.image(A.terrainUrl(t.id, want)) || A.TERRAIN_SIZES.map(z => (z === want ? null : A.image(A.terrainUrl(t.id, z)))).find(Boolean);
      if (!im) return false;                           // tout ou rien : jamais de sol à moitié texturé
      imgs[t.id] = im;
    }
    const ov = 0.6 / (cam.s * _dpr);                   // léger recouvrement : pas de fil clair entre deux tuiles
    const c0x = Math.floor(x / C), c0y = Math.floor(y / C);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      ctx.drawImage(imgs[A.terrainAt(c0x + i, c0y + j)], x + i * C, y + j * C, C + ov, C + ov);
    }
    return true;
  }
  /**
   * Parcelle de forêt gardée en image (#284) : le décor entoure tout le village, redessiner chaque arbre à chaque geste coûterait trop sur un téléphone.
   * Une taille à la fois ; false (dessin direct) tant que les images manquent, ou de très près : il n'y a alors que quelques parcelles à l'écran.
   */
  let _woods = { size: 0, map: new Map(), prev: new Map() }, _woodsUntil = 0;
  function _woodTile(ctx, k, x, y, px, py, P, s) {
    const dev = P * cam.s * _dpr, size = [32, 64, 128, 256].find(z => z >= dev);
    if (!A || !size) return false;
    if (_woods.size !== size) _woods = { size, map: new Map(), prev: _woods.map.size ? _woods.map : _woods.prev };
    let c = _woods.map.get(k);
    if (!c && performance.now() > _woodsUntil) {   // budget de ce dessin épuisé : image du zoom précédent, la suite au prochain dessin
      _draw(); c = _woods.prev.get(k);
      if (!c) return false;
    }
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'), z = size / P, real = { s: cam.s, dpr: _dpr };
      g.setTransform(z, 0, 0, z, -x * z, -y * z); g.imageSmoothingQuality = 'high';
      let ok;
      cam.s = z; _dpr = 1;   // choix des textures à la taille de cette image
      try {
        ok = _terrain(g, x, y, P, s);
        g.fillStyle = 'rgba(8,22,12,0.66)'; g.fillRect(x, y, P, P);
        for (const t of A.woodAt(px, py, s)) ok = _sprite(g, t.kind, x + t.x * T, y + t.y * T, t.w * T) && ok;
      } finally { cam.s = real.s; _dpr = real.dpr; }
      if (!ok) return false;
      _woods.map.set(k, c); _woods.prev.delete(k);
    }
    const ov = 0.6 / (cam.s * _dpr);
    const q = ctx.imageSmoothingQuality; ctx.imageSmoothingQuality = 'low';   // image déjà à la bonne taille : le filtre lent n'apporterait rien
    ctx.drawImage(c, x, y, P + ov, P + ov); ctx.imageSmoothingQuality = q;
    return true;
  }
  // ── Terrain naturel (#173) : décor seulement, aucune règle ; les zones tactiles restent les parcelles de la grille ──
  /** Élément naturel posé sur son pied (x, y), `w` de large ; false si son image n'est pas (encore) là. */
  function _sprite(ctx, kind, x, y, w) {
    if (!A) return false;
    const f = A.NATURE[kind].file, want = A.pickSize(A.NATURE_SIZES, w * cam.s * _dpr);
    const im = A.image(A.buildingUrl(f, want)) || A.NATURE_SIZES.map(z => (z === want ? null : A.image(A.buildingUrl(f, z)))).find(Boolean);
    if (!im) return false;
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath(); ctx.ellipse(x, y - w * 0.05, w * 0.36, w * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(im, x - w / 2, y - w, w, w);
    return true;
  }
  /** Sentier de terre irrégulier le long des côtés du village qui touchent l'extérieur (ondulation fixe par coordonnées). */
  function _edge(ctx, own, P, s) {
    const path = new Path2D(), h2 = A ? A.hash2 : () => 0;
    const wob = (gx, gy) => ((h2(gx + 101, gy + 57) % 100) / 100 - 0.5) * T * 0.30;
    // sommets nuls aux coins des parcelles : les côtés voisins se rejoignent exactement
    const side = (gx, gy, dx, dy) => {
      let ox = gx * T, oy = gy * T; path.moveTo(ox, oy);
      for (let i = 1; i <= s; i++) {
        const o = i === s ? 0 : wob(gx + dx * i, gy + dy * i), nx = (gx + dx * i) * T + dy * o, ny = (gy + dy * i) * T + dx * o;
        path.quadraticCurveTo((ox + nx) / 2 + dy * o * 0.6, (oy + ny) / 2 + dx * o * 0.6, nx, ny); ox = nx; oy = ny;
      }
    };
    for (const k of own) {
      const [px, py] = k.split(',').map(Number), gx = px * s, gy = py * s;
      if (!own.has(`${px},${py - 1}`)) side(gx, gy, 1, 0);
      if (!own.has(`${px},${py + 1}`)) side(gx, gy + s, 1, 0);
      if (!own.has(`${px - 1},${py}`)) side(gx, gy, 0, 1);
      if (!own.has(`${px + 1},${py}`)) side(gx + s, gy, 0, 1);
    }
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [w, c] of [[0.42, 'rgba(38,52,20,0.34)'], [0.28, '#7b5a35'], [0.15, '#a37c4c']]) { ctx.lineWidth = T * w; ctx.strokeStyle = c; ctx.stroke(path); }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }
  /** Quatre équerres aux coins d'une parcelle : la limite se lit sans cadre complet. */
  function _corners(ctx, x, y, P, len, color, lw) {
    const m = P * 0.05, a = x + m, b = y + m, c = x + P - m, d = y + P - m;
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath();
    for (const [cx, cy, sx, sy] of [[a, b, 1, 1], [c, b, -1, 1], [a, d, 1, -1], [c, d, -1, -1]]) { ctx.moveTo(cx + sx * len, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * len); }
    ctx.stroke();
  }
  /** Panneau de bois « + » d'une parcelle achetable, centré en (x, y), `w` de large. */
  function _sign(ctx, x, y, w) {
    const h = w * 0.62, l = x - w / 2, t = y - h * 0.72, r = w * 0.17, cy = t + h / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.26)'; ctx.beginPath(); ctx.ellipse(x, y + h * 0.78, w * 0.34, w * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5f4022'; ctx.fillRect(x - w * 0.07, t + h * 0.8, w * 0.07, h * 0.72);
    ctx.fillStyle = '#7d5830'; ctx.fillRect(x, t + h * 0.8, w * 0.07, h * 0.72);
    ctx.fillStyle = '#5f4022'; ctx.fillRect(l, t, w, h);                                       // tranche
    ctx.fillStyle = '#b98850'; ctx.fillRect(l + w * 0.04, t + w * 0.04, w * 0.92, h / 2 - w * 0.05);   // deux planches
    ctx.fillStyle = '#a67642'; ctx.fillRect(l + w * 0.04, cy + w * 0.01, w * 0.92, h / 2 - w * 0.05);
    ctx.lineCap = 'round';
    for (const [c, k] of [['#4a2f16', 0.15], ['#fff4d6', 0.095]]) { ctx.strokeStyle = c; ctx.lineWidth = w * k; ctx.beginPath(); ctx.moveTo(x - r, cy); ctx.lineTo(x + r, cy); ctx.moveTo(x, cy - r); ctx.lineTo(x, cy + r); ctx.stroke(); }
    ctx.lineCap = 'butt';
  }
  /** Petit cadenas dessiné (parcelle voisine que seule la maison bloque). */
  function _padlock(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(10,18,12,0.78)'; ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e9dcb8'; ctx.lineWidth = r * 0.24; ctx.beginPath(); ctx.arc(x, y - r * 0.18, r * 0.42, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#e9dcb8'; ctx.fillRect(x - r * 0.62, y - r * 0.16, r * 1.24, r * 0.9);
  }
  /** Carré occupé par le visuel d'un bâtiment dans son emprise. #239 : objet large et bas (2×1), posé sur le bord sud de son emprise. */
  function _artBox(asset, x, y, w, h) {
    const m = Math.min(w, h) * 0.03, side = (asset.fit === 'wide' ? w : Math.min(w, h)) - 2 * m;
    return { x: x + (w - side) / 2, y: asset.fit !== 'center' && asset.fit ? y + h - m - side : y + (h - side) / 2, side };
  }
  // ── Vie du village (#290) : brume mobile et bâtiments au travail, sur deux calques sans clic posés sur la carte ──
  // Une seule horloge (VillageLife.FPS images/s), arrêtée quand rien ne bouge à l'écran, onglet caché, écran ou catalogue ouvert, placement en cours,
  // mouvement réduit, batterie faible ou réglage `village_fx` coupé. La carte, elle, n'est jamais redessinée par l'animation.
  const L = typeof VillageLife !== 'undefined' ? VillageLife : null;
  let _lifeC = null, _lifeT = 0, _lifeAt = 0, _lifeTimer = 0, _lifeRaf = 0, _lifeSig = '', _lifeMist = false, _lifeOld = 0, _lifeList = [], _badges = [], _lifeMs = 0;
  const _rootHas = c => document.documentElement.classList.contains(c);
  const _lifeOff = () => _rootHas('village-still');                                           // panel : ni mouvement ni effet
  const _lifeStill = () => _lifeOff() || _rootHas('low-power') || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function _lifeMount() {
    _lifeStop(); _lifeC = null;
    if (!L) return;
    const layer = c => { const n = el('canvas', `vil-life ${c}`); n.setAttribute('aria-hidden', 'true'); _stage.appendChild(n); return n; };
    _lifeC = { mist: layer('vil-life-mist'), fx: layer('vil-life-fx') };
  }
  function _lifeStop() { clearTimeout(_lifeTimer); if (_lifeRaf) cancelAnimationFrame(_lifeRaf); _lifeTimer = _lifeRaf = 0; }
  /** Qui travaille à cet instant : comparé à chaque image, sans requête ; une fin redessine la carte (effet retiré, pastille « prêt » posée). */
  const _lifeModes = () => (_data.buildings || []).map(b => L.active(_data, b, _srvNow(), b.kind === 'incubator' ? _incOf(b) : null));
  /** Après chaque dessin de la carte : bâtiments à animer, calques remis à la caméra, horloge relancée si besoin. */
  function _lifePaint() {
    if (!_lifeC) return;
    const on = _mode === 'view'; _lifeC.mist.hidden = _lifeC.fx.hidden = !on;
    if (!on) { _lifeStop(); return; }
    const P = _cfg().parcelSize * T, land = _land(), v0 = _screenToWorld(0, 0), v1 = _screenToWorld(_cw, _ch), modes = _lifeModes();
    _lifeSig = modes.join();
    _lifeMist = false;
    for (let y = Math.floor(v0.y / P); y <= Math.floor(v1.y / P) && !_lifeMist; y++) for (let x = Math.floor(v0.x / P); x <= Math.floor(v1.x / P); x++) { const c = land.cells.get(`${x},${y}`); if (!c || c.d > 0) { _lifeMist = true; break; } }
    const all = _data.buildings || [], taken = [...all, ..._cropRects()];
    _lifeList = _lifeOff() ? [] : all.map((b, i) => {
      const asset = modes[i] && _assetOf(b), fx = asset && L.fxOf(modes[i], asset.file);
      if (!fx) return null;
      const x = b.x * T, y = b.y * T, w = b.w * T, h = b.h * T, a = _artBox(asset, x, y, w, h), top = L.RISE * T;
      if (a.side * cam.s < L.MIN_PX || x > v1.x || x + w < v0.x || y - top > v1.y || y + h < v0.y) return null;
      let gap = a.y - y;                                   // vide au-dessus du visuel, dans sa propre emprise
      if (!taken.some(o => o !== b && o.x < b.x + b.w && o.x + o.w > b.x && o.y < b.y && o.y + o.h > b.y - L.RISE)) gap += top;
      return { fx, x: a.x, y: a.y, side: a.side, seed: b.id * 37 + 11, up: gap / a.side, clip: [x, a.y - gap, w, y + h - a.y + gap] };
    }).filter(Boolean).slice(0, L.MAX);
    _lifeFrame();
    if (!_lifeTimer && !_lifeRaf) { _lifeAt = 0; _lifeNext(); }
  }
  function _lifeFrame(mist = true) {
    const t0 = performance.now(), c = _lifeC;
    const step = VillageMist.DRIFT * _cfg().parcelSize * T * cam.s * (_lifeT - _lifeOld);   // brume : redessinée seulement quand elle a bougé de 0,8 px à l'écran
    if (_lifeMist && (mist || step >= 0.8) && (_lifeOld = _lifeT) >= 0) VillageMist.draw(null, _land().mist, _cfg().parcelSize * T, cam, _cw, _ch, _lifeT, c.mist);
    if (c.mist.hidden === _lifeMist) c.mist.hidden = !_lifeMist;
    c.fx.hidden = !_lifeList.length;
    if (_lifeList.length) {
      const w = Math.round(_cw * _dpr), h = Math.round(_ch * _dpr), g = c.fx.getContext('2d');
      if (c.fx.width !== w || c.fx.height !== h) { c.fx.width = w; c.fx.height = h; }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      g.setTransform(_dpr * cam.s, 0, 0, _dpr * cam.s, _dpr * (_cw / 2 - cam.x * cam.s), _dpr * (_ch / 2 - cam.y * cam.s));
      L.draw(g, _lifeList, _badges, _lifeStill() ? 1.3 : _lifeT, cam.s);   // mouvement réduit : une pose fixe et lisible
    }
    _lifeMs = performance.now() - t0;
  }
  const _lifeBusy = () => !!_lifeC && _opened && !!_data && _screen == null && _mode === 'view' && !document.hidden && !(_sheet && _sheet.classList.contains('is-catalog'));
  /** Prochaine image. Mouvement réduit : aucune animation, seulement une relecture de l'état par seconde tant qu'un bâtiment travaille. */
  function _lifeNext() {
    _lifeTimer = 0;
    const still = _lifeStill(), work = /job|works/.test(_lifeSig);
    if (!_lifeBusy() || !(work || (!still && _lifeMist))) return;
    const moving = !still && (_lifeMist || _lifeList.length);
    _lifeTimer = setTimeout(() => {
      _lifeTimer = 0;
      _lifeRaf = requestAnimationFrame(() => {
        _lifeRaf = 0;
        if (!_lifeBusy()) return;
        if (_lifeModes().join() !== _lifeSig) { _draw(); return; }   // début ou fin d'activité : la carte entière est à jour
        if (moving) { const n = performance.now(); if (_lifeAt) _lifeT += Math.min(0.25, (n - _lifeAt) / 1000); _lifeAt = n; _lifeFrame(false); }
        _lifeNext();
      });
    }, moving ? 1000 / L.FPS - 8 : 1000);
  }
  /** Bâtiment : image du catalogue de visuels si disponible (emprise inchangée, sans pictogramme), sinon dessin vectoriel. */
  function _drawBuilding(ctx, b, x, y, w, h, color, icon, selected, lw) {
    const asset = _assetOf(b);
    const want = asset && !asset.url ? A.pickSize(A.BUILDING_SIZES, Math.max(w, h) * cam.s * _dpr) : 0;
    const im = asset ? asset.url ? A.image(Math.max(w, h) * cam.s * _dpr > 320 ? asset.url.big : asset.url.thumb) || A.image(asset.url.thumb) : (A.image(A.buildingUrl(asset.file, want)) || A.BUILDING_SIZES.map(z => (z === want ? null : A.image(A.buildingUrl(asset.file, z)))).find(Boolean)) : null;
    if (!im) { _building(ctx, x, y, w, h, color, icon, selected, lw); return; }
    const m = Math.min(w, h) * 0.03;
    // emprise au sol : cadre net en placement (l'emprise exacte compte), sinon terre tassée aux bords fondus ; puis ombre de contact
    if (_mode !== 'view') { ctx.fillStyle = 'rgba(70,48,24,0.22)'; ctx.fillRect(x + m, y + m, w - 2 * m, h - 2 * m); }
    else {
      ctx.save(); ctx.translate(x + w / 2, y + h * 0.62); ctx.scale(w * 0.5, h * 0.38);
      const pad = ctx.createRadialGradient(0, 0, 0.35, 0, 0, 1);
      pad.addColorStop(0, 'rgba(112,80,44,0.55)'); pad.addColorStop(0.7, 'rgba(112,80,44,0.34)'); pad.addColorStop(1, 'rgba(112,80,44,0)');
      ctx.fillStyle = pad; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h - m * 2.2, w * 0.42, h * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    const art = _artBox(asset, x, y, w, h); ctx.drawImage(im, art.x, art.y, art.side, art.side);
    const kiln = b.kind === 'sawmill' && _data.charcoal && L ? A.image(A.buildingUrl('charcoal-kiln', 256)) : null;   // #296 : four posé devant la Scierie
    if (kiln) { const [kx, ky, ks] = L.KILN; ctx.drawImage(kiln, art.x + kx * art.side, art.y + ky * art.side, ks * art.side, ks * art.side); }
    if (selected) { ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 3 * lw; ctx.strokeRect(x + m, y + m, w - 2 * m, h - 2 * m); }
  }
  /** Bâtiment « low poly » : socle + toit à quatre pans (quatre triangles ombrés) + pictogramme. */
  function _building(ctx, x, y, w, h, color, icon, selected, lw) {
    const m = Math.min(w, h) * 0.06;
    x += m; y += m; w -= 2 * m; h -= 2 * m;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x + m * 0.8, y + m * 1.2, w, h);
    const tri = (pts, f) => { ctx.fillStyle = _shade(color, f); ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); };
    let r1, r2;   // extrémités du faîtage, le long du grand côté
    if (w >= h) {
      r1 = [x + h / 2, y + h / 2]; r2 = [x + w - h / 2, y + h / 2];
      tri([x, y, x + w, y, ...r2, ...r1], 1.25);                 // pan nord (éclairé)
      tri([x, y + h, ...r1, ...r2, x + w, y + h], 0.55);         // pan sud (ombre)
      tri([x, y, ...r1, x, y + h], 1.0);                         // pan ouest
      tri([x + w, y, x + w, y + h, ...r2], 0.72);                // pan est
    } else {
      r1 = [x + w / 2, y + w / 2]; r2 = [x + w / 2, y + h - w / 2];
      tri([x, y, x + w, y, ...r1], 1.25);
      tri([x, y + h, x + w, y + h, ...r2], 0.55);
      tri([x, y, ...r1, ...r2, x, y + h], 1.0);
      tri([x + w, y, x + w, y + h, ...r2, ...r1], 0.72);
    }
    ctx.strokeStyle = _shade(color, 1.45); ctx.lineWidth = 2 * lw;
    const hips = w >= h ? [[x, y, r1], [x, y + h, r1], [x + w, y, r2], [x + w, y + h, r2]] : [[x, y, r1], [x + w, y, r1], [x, y + h, r2], [x + w, y + h, r2]];
    ctx.beginPath(); ctx.moveTo(...r1); ctx.lineTo(...r2);
    for (const [hx, hy, r] of hips) { ctx.moveTo(hx, hy); ctx.lineTo(...r); }
    ctx.stroke();
    ctx.strokeStyle = selected ? '#ffd54a' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = (selected ? 3 : 1.2) * lw;
    ctx.strokeRect(x, y, w, h);
    const fs = Math.min(w, h) * 0.42;
    if (fs * cam.s >= 9) {
      ctx.font = `${fs}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(icon, x + w / 2, y + h / 2 + fs * 0.05);
    }
  }

  function init(h) {
    hooks = { ...hooks, ...(h || {}) };
    try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && _opened && _incAll().length) _incSync(); if (document.visibilityState === 'visible' && _opened) _draw(); }); matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => _draw()); } catch (_) {}   // #191 : reprise
    try { if (typeof I18n !== 'undefined' && I18n.onLangChange) I18n.onLangChange(() => { _setAllowed(_allowed); if (_opened) render(); }); } catch (_) {}
  }

  /** Après une sauvegarde ou un achat ailleurs : rafraîchir les compteurs affichés si le village est ouvert. */
  function refreshWallet() { if (_opened && !_busy) { const t = _root && _root.querySelector('.vil-top'); if (t) t.replaceWith(_top()); } }

  /** Butin récolté depuis la fiche de retour (#259) : stocks et bulles relus si le village est affiché. */
  async function reload() { if (_opened && !_busy && await _load()) render(); }

  return { reload, init, onAccount, onAccess, open, openCatalog, openMonuments, goTo, goToOrchard, goToCrops, seedSheet, seedLog, goToBuilding, openDigling, close, isAllowed, backDepth, goUp, refreshWallet, _test: { TXT, tr, receive: _setData, secLeft: _secLeft, keysReady: _keysReady, catTab: _catTab, blockers: (d, id) => { const k = _data; _data = d; try { return _blockers(_cat(id)); } finally { _data = k; } }, listed: d => { const k = _data; _data = d; try { return { build: d.catalog.filter(_buildable).map(c => c.id), up: _upgradable().map(b => b.type) }; } finally { _data = k; } }, lock: (d, px, py) => { const k = _data; _data = d; try { return _parcelLock(px, py); } finally { _data = k; } }, cam: () => ({ ...cam }), land: () => _land(), mode: () => _mode, screen: () => _screen, openScreen: id => _openScreen(id), ghost: () => (_ghost ? { ..._ghost } : null), paintMs: () => _paintMs, life: () => ({ t: _lifeT, on: !!(_lifeTimer || _lifeRaf), mist: _lifeMist, ms: _lifeMs, badges: _badges.length, list: _lifeList.map(e => ({ kinds: Object.keys(e.fx).join(), up: e.up, clip: e.clip })), modes: _data ? _lifeModes() : [] }), incs: () => (_data ? _data.buildings.map(b => ({ id: b.id, type: b.type, ..._incOf(b) })).filter(s => s.state !== 'empty') : []), sel: () => (_sel ? { ..._sel } : null) } };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = DigVillage;
