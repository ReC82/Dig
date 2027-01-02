# Rattrapage graphique progressif (#167) — registre des cibles

Registre **durable** des visuels de jeu encore génériques (emoji, pictogramme provisoire) et de leur statut, pour des
reprises idempotentes lot par lot. Mettre à jour ce fichier à chaque lot livré.

## Méthode (rappel)

- Cible d'interface = entrée `ui:<id>` de `server/uiIcons.js` (atelier d'icônes #40/#67 : historique, retour arrière,
  coût). Jamais de second registre.
- Génération hors ligne, une image par appel, sur une base de TRAVAIL :
  `DB_FILE=$D/work.sqlite node tools/icons/generate-ui-icon.js <id>` → `art/ui-icons/<id>-<sha>.webp` +
  `art/ui-icons/provenance.json` (prompt, modèle, contrôles, coût). Au plus 2 essais par cible ; un essai remplacé est
  renommé `rejete-…` (gardé en historique).
- Au démarrage, `iconStudio.importPreparedUiIcons()` range l'image dans l'atelier (générée + validée, coût journalisé)
  et l'**applique une seule fois** si le pictogramme n'a jamais été appliqué ni ramené à l'emoji dans le panel.
  Retour arrière : panel → 🎨 Atelier d'icônes → cible → « Revenir au pictogramme d'origine » (définitif : jamais
  réappliqué au redémarrage). Désactiver l'import : `DIG_PREPARED_UI_ICONS=0`.
- Le jeu garde toujours l'emoji d'origine en repli (image absente, hors ligne, erreur de chargement).

## Statuts

Légende : ✅ IA en jeu · 🟡 proposition IA existante non appliquée · ⬜ emoji/provisoire · ⛔ hors périmètre.

### Lot 1 — cibles signalées par le propriétaire (25/12/2026)

| Cible | Avant | Après | Remarque |
|---|---|---|---|
| `ui:village` — onglet Village (barre du bas) | ⬜ 🏡 (aucun raccord atelier) | ✅ chaumière + parcelle d'herbe | cohérente avec la maison niveau 1 du village (#149) |
| `ui:runes` — icône ronde des runes près du bloc | ⬜ 🔮 (même emoji que Fragments) | ✅ pierre gravée d'une rune violette | grisée sans stock, halo violet si rune active (inchangé) ; une vignette d'actualité « runes » IA existait déjà (`public/assets/news/v1/runes-256.webp`, glyphe plus fin, moins lisible à 30 px) |
| `ui:objets_speciaux` — onglet « Objets spéciaux » de l'inventaire | ⬜ 🥚 | ✅ œuf mystère fêlé dans un nid de paille | ne montre aucune espèce (ni yeux ni griffes) ; distinct des œufs d'espèces |

### Lot 2 — Fer météorique et médailles (27/12/2026)

| Cible | Avant | Après | Remarque |
|---|---|---|---|
| Bloc `fer_meteorique` | 🟡 ☄ (image IA du 17/12 appliquée au seul BROUILLON du catalogue) | ✅ pierre métallique sombre à cratères | aucun appel : choix de l'atelier publié une fois (`blockCatalog.publishChosenImages`) |
| Blocs `cristal_ancien`, `festif_boule_neige`, `festif_paquet_cadeau`, `festif_bonnet_noel`, `festif_bouchon_champagne` | 🟡 même cas | ✅ | idem |
| `ui:medaille_argent`, `ui:medaille_bronze` | ⬜ 🥈 🥉 | ✅ même forme que l'or | 1 essai chacune |
| `ui:quete_coins100`, `ui:quete_find_gem` | ⬜ | ✅ images de `pieces` et `gemmes` | réutilisation (`reuse` de `provenance.json`), aucun appel |
| Matériaux légendaires cités dans le bestiaire et la chasse aux œufs | ⬜ emoji | ✅ image du bloc | `_matIcons` de `public/js/creatures.js` |
| Bombes (pétard, bombe de roche) | ⬜ | ⬜ **refusées par OpenAI** (`moderation_blocked`, 0 USD) | arrêt : pas de reformulation pour contourner le filtre ; charges à minerai et à gemmes non demandées. Emoji conservé ; seule voie : image fournie par le propriétaire |

**À retenir** : pour un BLOC, « Appliquer » dans l'atelier n'écrit que le brouillon ; il faut ensuite publier le catalogue de blocs.

### Six blocs festifs : couverts par #223 (28/12/2026), ne pas refaire

| Bloc | Image en jeu | Remarque |
|---|---|---|
| `festif_bonhomme_neige`, `festif_pain_epices` | ✅ #223 | emoji avant ; propositions « caillou » du 17/12 écartées |
| `festif_boule_neige` | ✅ #223 | remplace l'image du 17/12, qui se lisait comme une pierre |
| `festif_paquet_cadeau`, `festif_bonnet_noel`, `festif_bouchon_champagne` | ✅ atelier 17/12 | images IA appropriées, gardées |

Sources et provenance : `art/festive-blocks/`. Un bloc dont la forme n'est PAS une pierre se génère avec `"template": "object"`
(`tools/icons/generate.js --materials`) : le gabarit des blocs ne change que la matière de la pierre de référence.

### Lot 3 — fragments, Boutique, Saison, Quotidien (29/12/2026)

| Cible | Avant | Après | Remarque |
|---|---|---|---|
| `ui:fragments` | ⬜ 🔮 | ✅ éclats de cristal violets | aussi au village (barre et recettes) ; distinct de la pierre gravée des runes |
| `ui:upgrade_block_reroll` | ⬜ 🔄 | ✅ cube de pierre et deux flèches | carte d'Amélios masquée par le panel (constat du 29/12) : image prête, visible à la réactivation |
| `ui:missions_jour` | ⬜ 🎯 | ✅ liste de missions et soleil | onglet Jour du Quotidien |
| `ui:points_recompense` | ⬜ 🏅 | ✅ jeton étoilé | onglet Récompenses de la Saison |
| `ui:pioche_entretien` | ⬜ ⛏ | ✅ pioche et pierre à aiguiser | rayon Pioche de la Boutique |
| `ui:evenements` | ⬜ 🎉 | ✅ cône à confettis | Collection → Événements |
| `ui:upgrade_fragment_shop`, `ui:coffres` | ⬜ | ✅ images de `fragments` et du coffre simple | réutilisation, aucun appel ; carte Fragments d'Amélios masquée elle aussi (`reuse` accepte `chest:<id>`) |
| Rayon Runes de la Boutique, reliques du détail du bloc, pièces et gemmes du village | ⬜ emoji | ✅ images déjà en jeu | raccord seulement |

### Cibles ajoutées par d'autres tickets

| Cible | Avant | Après | Remarque |
|---|---|---|---|
| `ui:duel` — raccourci « Duel » de l'écran de minage (#195, 26/12/2026) | ⬜ ⚔️ | ✅ deux mineurs face à face | 1 essai ; même pipeline et même import unique au démarrage |
| `ui:pioche_reserve`, `ui:pioche_vitesse`, `ui:pioche_recharge` — rayon Pioche de la Boutique (#208, 27/12/2026) | ⬜ 🔋 ⏱ ⚡ | ✅ pile à charges, chronomètre, pioche à l'éclair | 1 essai chacun ; même pipeline |

Les dégâts affichés sous le bloc réutilisent `upgrade_pickaxe` (#195, aucun appel).

### Pictogrammes d'interface restants (`ui:`), constat du 29/12/2026

| Cible | Décision |
|---|---|
| `cadeaux_boutique` 🎁 | ⬜ à faire, visible seulement quand la boutique de cadeaux est ouverte |
| `objectifs` 🏁, `quete_depth25` 🗺, `quete_upgrade5` 🔧 | ⛔ objectifs personnels retirés du jeu (#217, 30/12) : ne rien générer |
| `badges` 🏅 | ⛔ cible sans emplacement dans le jeu depuis la refonte du Profil |
| `info` ℹ️ | ⛔ pictogramme utilitaire, conservé |
| `saison_theme` 🏮 | ⛔ une image unique remplacerait l'emblème propre à chaque thème |
| `argent_reel` 💶, `pack_gems_5/20/60` 💎 | ⛔ tant que la monétisation est fermée |

### Autres familles

| Famille | Statut constaté | Suite proposée |
|---|---|---|
| Coffres de la boutique (`chest:`) | ✅ simple, rare, antique | — |
| Missions du jour (`mission:`) | ✅ 6 emblèmes publiés | — |
| Blocs / minerais (bibliothèque v1, #22) | ✅ tous les blocs ordinaires, 6 festifs sur 6 (#223) | — |
| Potions Rage (#166) | ✅ 3 potions + emblème | — |
| Atelier d'alchimie + catalyseurs (#169) | ✅ bâtiment `alchemy-1` + 3 catalyseurs (`public/assets/alchemy/`) | — |
| Butins naturels d'expédition (#170) | ✅ 8 ressources + 2 graines (`public/assets/creatures/resources/v1/`), destination `rives_lac` | — |
| Cultures du village (#171, recette) | ✅ 7 stades sur parcelle (`crop-*`), 2 graines, 2 récoltes, seau d'eau | lampiole mûre : sillon avant sans fleur |
| Puits (#172, recette) | ✅ bâtiment `well-1`, conduit `well-shaft`, seau vide / plein `well-bucket-*` | — |
| Citerne (#238) | ✅ bâtiment `cistern-1` (30/12) | — |
| Composteur (#239) | ✅ bâtiment `compost-1` (2×1), objet `fertilizer` (30/12) | — |
| Scierie et carriole (#281) | ✅ bâtiment `sawmill-1`, objet `harvest-cart` (31/12) | — |
| Fonderie multi-métaux et Atelier de mécanique (#287) | ✅ lingots `ingot-gold`, `ingot-silver`, `ingot-platinum`, bâtiment `mechanics-1`, pièces `part-gear`, `part-spring`, `part-axle` (31/12) | — |
| Four à charbon (#296) | ✅ objet `charcoal-kiln` : écran de la Scierie et carte (02/01) | — |
| Autel du bois (#295) | ✅ bâtiment `altar-wood-1` (1×1, 01/01) | — |
| Climats et Pharmacie (#279) | ✅ bâtiment `pharmacy-1`, trois remèdes `remedy-*`, neuf climats `climate-*` (31/12) | — |
| Fonte de la Forge (#181, recette) | ✅ fourneau `furnace-off` / `furnace-on`, lingot `ingot-iron` | — |
| Atelier d'artisanat et clés (#182, recette) | ✅ bâtiment `crafting-1`, clés `key-commun` / `key-rare` / `key-epique` | — |
| Planche de bois (#199) | ✅ `planche_bois` (assortie au bois des expéditions) ; chantier de parcelle dessiné (canvas), pictogramme 🚧 | — |
| Sanctuaire de lithomancie (#183) | ✅ bâtiment `sanctuary-1`, maître des pierres `ritual-off` / `ritual-on`, 17 pierres `affinity-*` définitives (les 5 dernières générées le 26/12 après recharge des crédits) | Rien |
| Grotte des Karstos (#184) | ✅ créature et œuf `karsto`, carte, arène et nid définitifs (`public/assets/creatures/caves/v2/`, outil `tools/creatures/generate-cave.js`, 26/12) | Rien |
| Grotte des Hexlos, niveau 2 (#184) | ✅ créature et œuf `hexlo` (`art/creatures/hexlo/`), pose en boule, carte, arène et nid définitifs (`public/assets/creatures/caves/v3/`, même outil, 28/12) | Rien |
| Créatures et œufs d'espèces | ✅ 4 espèces + œufs | ⛔ jamais d'espèce non validée |
| Village (terrain, maison, forge, incubateur) | ✅ #149/#157 ; #173 : arbres, sapin, buisson, sentier et panneau dessinés | — |
| Niveau du joueur et compétences (#160) | ✅ médaille de niveau, gourde de pioche, main experte, cristal de mana (`talent-*`, `public/assets/village/v1/`, 02/01) | Rien |
| Bombes (icône ronde + rayon de la Boutique) | ⬜ emoji ; génération refusée par OpenAI (lot 2) | image fournie par le propriétaire, sinon emoji |
| Reliques, badges | 🟡 quelques images IA (6 reliques, 3 badges) | lot ultérieur, par famille |
| Logo, contrôles utilitaires (fermer, retour, aide), photos | ⛔ hors périmètre (#41, ticket) | — |

## Prochain lot proposé (lot 4, ≤ 6 images)

1. Rayon Matériaux de la Boutique 🧱 (cible à créer) et `cadeaux_boutique`.
2. Reliques et badges encore en emoji, par petites familles.
