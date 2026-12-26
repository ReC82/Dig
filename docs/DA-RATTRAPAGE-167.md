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

### Pictogrammes d'interface restants (`ui:`), constat du 25/12/2026 sur la production

⬜ sans image appliquée (26) : `medaille_argent` 🥈, `medaille_bronze` 🥉 (la médaille d'or est IA → série à
compléter en priorité, même forme), `upgrade_fragment_shop` 🔮, `upgrade_block_reroll` 🔄, `quete_depth25` 🗺,
`quete_coins100` 💰, `quete_find_gem` 💎, `quete_upgrade5` 🔧, `info` ℹ️, `saison_theme` 🏮, `points_recompense` 🏅,
`cadeaux_boutique` 🎁, `coffres` 📦, `argent_reel` 💶 (⛔ tant que la monétisation est fermée), `pack_gems_5/20/60` 💎
(⛔ idem), `pioche_entretien` ⛏, `pioche_reserve` 🔋, `pioche_vitesse` ⏱, `pioche_recharge` ⚡, `fragments` 🔮,
`objectifs` 🎯, `missions_jour` 🎯, `badges` 🏅, `evenements` 🎉.

Réutilisation possible avant tout appel : `quete_coins100` ← image IA de `pieces` ; `quete_find_gem` ← `gemmes` ;
`coffres` ← coffre simple (`chest:simple`) — via « Réutiliser » de l'atelier (aucun coût).

### Autres familles

| Famille | Statut constaté | Suite proposée |
|---|---|---|
| Coffres de la boutique (`chest:`) | ✅ simple, rare, antique | — |
| Missions du jour (`mission:`) | ✅ 6 emblèmes publiés | — |
| Blocs / minerais (bibliothèque v1, #22) | ✅ 12 blocs appliqués dans l'atelier | vérifier les blocs festifs/nouveaux au prochain lot |
| Potions Rage (#166) | ✅ 3 potions + emblème | — |
| Atelier d'alchimie + catalyseurs (#169) | ✅ bâtiment `alchemy-1` + 3 catalyseurs (`public/assets/alchemy/`) | — |
| Butins naturels d'expédition (#170) | ✅ 8 ressources + 2 graines (`public/assets/creatures/resources/v1/`), destination `rives_lac` | — |
| Cultures du village (#171, recette) | ✅ 7 stades sur parcelle (`crop-*`), 2 graines, 2 récoltes, seau d'eau | lampiole mûre : sillon avant sans fleur |
| Puits (#172, recette) | ✅ bâtiment `well-1`, conduit `well-shaft`, seau vide / plein `well-bucket-*` | — |
| Fonte de la Forge (#181, recette) | ✅ fourneau `furnace-off` / `furnace-on`, lingot `ingot-iron` | — |
| Atelier d'artisanat et clés (#182, recette) | ✅ bâtiment `crafting-1`, clés `key-commun` / `key-rare` / `key-epique` | — |
| Sanctuaire de lithomancie (#183, recette) | ✅ bâtiment `sanctuary-1`, maître des pierres `ritual-off` / `ritual-on`, 12 pierres `affinity-*` définitives | **File graphique** : 5 pierres provisoires (`amethyste`, `emeraude`, `diamant`, `fer_meteorique`, `cristal_ancien`), teintées localement depuis une pierre voisine le 26/12 (crédits image épuisés) — à générer avec `tools/village/generate-asset.js` (prompts prêts) puis `process-assets.js --litho --only <id>` |
| Grotte des Karstos (#184, recette) | 🟡 5 dessins vectoriels maison provisoires (`tools/creatures/draw-cave-placeholders.js`), crédits image épuisés le 26/12 | **File graphique** : créature et œuf `karsto` (consignes prêtes dans `server/wildCaveData.js`, outil `generate-visual.js`), puis `calcaire` (3:2, entrée à gauche, nid à droite), `arene` (16:9, sol dégagé), `nid` (3:2) : mêmes noms de fichiers dans `public/assets/creatures/caves/v1/` |
| Créatures et œufs d'espèces | ✅ 4 espèces + œufs | ⛔ jamais d'espèce non validée |
| Village (terrain, maison, forge, incubateur) | ✅ #149/#157 | — |
| Bombes (icône ronde + rayon de la Boutique) | ⬜ emoji 💣 et emoji propre à chaque bombe | lot 2 : une illustration par bombe existante |
| Reliques, badges | 🟡 quelques images IA (6 reliques, 3 badges) | lot ultérieur, par famille |
| Logo, contrôles utilitaires (fermer, retour, aide), photos | ⛔ hors périmètre (#41, ticket) | — |

## Prochain lot proposé (lot 2, ≤ 6 images)

1. `medaille_argent`, `medaille_bronze` (compléter la série de l'or).
2. Bombes : une icône par bombe existante (à raccorder comme les runes, repli emoji).
3. Réutilisations sans coût : `quete_coins100`, `quete_find_gem`, `coffres`.
