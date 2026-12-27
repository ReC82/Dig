# Ticket #206 — [P1][Découverte Diglings] Six œufs communs garantis aux paliers de profondeur 50–1 000 m

https://github.com/ReC82/Dig/issues/206 · Session DIGORCH du 27/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `a2b8a39`. En attente de ta recette. Classement : après lancement.

Déjà livré : premier œuf Mousselin, œufs fossiles, incubation et expéditions → Cette session : six nouveaux œufs garantis par la profondeur, avec leur objectif sur l'écran de minage.

### Test à faire en jeu (3 min)
1. Recharge le jeu avec ton compte. **Une seule fenêtre** annonce tes 5 œufs (50, 100, 200, 400 et 750 m).
2. Touche **« Voir mes œufs »** : le sixième palier, 1 000 m, apparaît grisé.
3. Retour au minage : la pastille « Œuf 1 000 m » est à gauche du bloc. Touche-la pour lire l'explication.
4. Collection → Diglings → Bestiaire → **Progression** : six silhouettes, noms cachés.
5. Fais incuber l'œuf Roche : il éclot en 2 h.

## Les six espèces
Toutes sont communes, nouvelles, et portent le même nom dans toutes les langues.

| Palier | Digling | Type | Régime | Incubation | Charbon total |
|---|---|---|---|---|---|
| 50 m | **Pebbo** | Roche | Omnivore | 2 h | 2 |
| 100 m | **Tuftik** | Nature | Herbivore | 4 h | 4 |
| 200 m | **Embrik** | Feu | Carnivore, insectivore | 6 h | 6 |
| 400 m | **Ripplo** | Eau | Carnivore, piscivore | 8 h | 8 |
| 750 m | **Clayto** | Terre | Herbivore | 12 h | 12 |
| 1 000 m | **Glinto** | Cristal | Omnivore | 24 h | 24 |

- **Noms** : inventés, courts, sans accent. Trois recherches web n'ont trouvé aucun jeu ni créature connue portant ces noms ; ce n'est pas une recherche de marque déposée.
- **Règle durable** : ton principe de noms internationaux est écrit dans `CLAUDE.md` et s'applique aux prochaines espèces.
- **Durées** : réglables par espèce dans le panel (🥚 Diglings → Espèces & visuels). Une incubation en cours garde sa durée de départ.

## Ce qui a changé
- **Garantie** : un œuf par palier et par compte, à vie, quel que soit le bloc. Plusieurs paliers franchis d'un coup donnent tous leurs œufs.
- **Profondeur** : seule celle validée par le serveur compte. Une profondeur seulement déclarée par le navigateur ne donne rien. Le record est gardé à part et ne baisse jamais, même à la nouvelle saison.
- **Joueurs actuels** : rattrapage à la prochaine connexion ou sauvegarde. Sur la copie de la base, 6 comptes sur 8 reçoivent 17 œufs au total ; les deux autres n'ont pas encore atteint 50 m.
- **Exclus** : invités et essais gratuits. Une vérification anti-triche en attente reporte l'œuf sans le perdre.
- **Écran de minage** : petite pastille avec l'œuf, la profondeur et une barre. Elle dit « 1er œuf » au débutant et disparaît après 1 000 m.
- **Fenêtre de découverte** : type et rareté affichés, Digling secret. Le premier œuf explique qu'il éclot en Digling qui explore pour le village.
- **Collection** : carte des six paliers dans Objets spéciaux, et filtre Progression / Fossiles / Événements / Autres pour les Diglings et le bestiaire.
- **Panel** : interrupteur et suivi par palier dans 🥚 Diglings → 🌱 Premier œuf & types. L'éteindre ne fait perdre aucun œuf : le rattrapage reprend au retour.

## Incubateur : prix baissé pour qu'un joueur de 50 m puisse s'en servir
L'ancien demandait 12 000 pièces, 2 fragments, 10 quartz et 10 obsidienne. Or le quartz commence à 150 m et l'obsidienne à 200 m : le premier œuf serait resté inutilisable.

Il coûte maintenant **3 000 pièces, 20 pierre et 10 charbon**, comme l'incubateur événementiel. Le charbon se trouve dès 8 m.

- Il faut toujours le terrain (5 000 pièces, 40 pierre, 25 grès, 10 charbon) et la maison (8 000 pièces, 60 pierre, 30 granite, 15 fer). Tous ces matériaux existent avant 50 m, mais cela demande encore un peu de minage.
- Un seul compte avait déjà payé l'ancien prix, le tien. Je n'ai fait aucun remboursement.
- Pour revenir en arrière : panel Village → catalogue → Incubateur.

## Validation
- **Tests locaux** : profil CRITIQUE, 304/304 fichiers, 2 321 tests verts, 15 min 07 s (arbre `3b718e138cb2`). Preuve réutilisée pour develop et la mise en ligne, arbre identique.
- **GitHub Actions** : vert sur `a2b8a39` — https://github.com/ReC82/Dig/actions/runs/52134583995
- **Version servie** : `1.0.0+a2b8a39` sur les deux adresses.
- **Nouveaux tests** : `test/progress-eggs-206.test.js` (10) couvre 49 → 50 m, chaque palier, les sauts, les anciens comptes, la nouvelle saison, les répétitions, la triche, les quotas fossiles intacts, l'incubation, l'éclosion et le départ en expédition.
- **Parcours navigateur** : `test/e2e/progress-eggs-206.e2e.js`, vert en 320 (FR), 390 (NL, ES) et PC (EN).
- **Non testé** : téléphone réel ; nouvel encadré du panel non relu en capture.

## Données et retour arrière
- Une petite table ajoutée (record de profondeur), aucune donnée existante modifiée par la migration. Copie de la base de production : empreintes identiques après démarrage, copie supprimée.
- Sauvegarde vérifiée : `dig-20261227-170804-pre-deploy-a2b8a39.sqlite`. Retour du code : `708de30`, essayé avec succès sur la copie contenant déjà les nouveaux œufs. Le plus simple en cas de souci reste l'interrupteur du panel.

## Recette UX (captures relues)
Tenus : actions visibles, pastille sans chevauchement avec Duel, bombe ou rune, explication derrière un toucher, boutons d'au moins 44 px, quatre langues sans débordement, animations réduites respectées, illustrations définitives (U13) et fenêtre animée existante (U14).

Corrigés pendant la revue : la fenêtre à plusieurs œufs recouvrait son titre en 320 px, et la pastille touchait la bombe.

Reste : un badge gagné au même moment peut s'afficher quelques secondes par-dessus la fenêtre de l'œuf. Ce comportement existait déjà.

![Pastille en 320 px](img/2026-12-27_ticket-206-objectif-320.jpg) ![Fenêtre groupée en 320 px](img/2026-12-27_ticket-206-groupe-320.jpg) ![Paliers en 390 px](img/2026-12-27_ticket-206-oeufs-390.jpg) ![Bestiaire sur PC](img/2026-12-27_ticket-206-bestiaire-pc.jpg)

## API IA
- 12 images (6 Diglings, 6 œufs), `gpt-image-2.5-sunburst`, un seul essai chacune : **0,94 USD** estimés. Provenance dans `art/creatures/<espèce>/provenance.json`.
- Traduction italienne de 6 textes, `gpt-6-luna` : moins de 0,001 USD.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-27-oeufs-progression` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien à annoncer ni à archiver, livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : `creatures:progress` ajouté, ouvert à tous (32 → 33 lignes, 0 restreinte).

## Décisions et suites
Aucune décision nécessaire.

## Stockage
**Nettoyage fin de ticket #206** : 2 élément(s) supprimé(s) (314.4 Mo) · libre 22.07 Go → 22.37 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-206-PJkxBY (27.7 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-206 (286.8 Mo)
- supprimé juste avant : worktree de release a2b8a39 (286 Mo) et copie de la base
