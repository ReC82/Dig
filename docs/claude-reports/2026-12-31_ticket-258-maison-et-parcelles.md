# Ticket #258 : maison jusqu'au niveau 10, village jusqu'à 49 parcelles

Ticket : [#258, [P0][Village] Débloquer les niveaux de maison et les nouvelles parcelles aménageables](https://github.com/ReC82/Dig/issues/258)

**EN LIGNE — BÊTA RÉELLE (tous)**. SHA servi : `611c69f`.

**État réel** : déployé en production (SHA `611c69fc4719528da8e1fbc783745331361dcbe3`, aussi sur `develop`), en attente de recette. Branche : `feature/258-maison-niveaux-parcelles`. Classement : après lancement.

Déjà livré : maison à 2 niveaux, 13 parcelles au plus, un chantier à la fois par niveau de maison → Cette session : huit niveaux de maison et 36 parcelles de plus.

## Résultat

**La cause** : rien n'était cassé. La maison n'avait que deux niveaux définis, et un réglage arrêtait le village à 13 parcelles. La carte, elle, avait déjà 49 emplacements.

| Maison | Pièces | Matériaux | Durée | Parcelles possibles | Chantiers en même temps |
|---|---|---|---|---|---|
| 1 | inchangé | inchangé | inchangé | 5 | 1 |
| 2 | 500 000 (inchangé) | 60 pierre, 40 granite, 20 fer | 2 h | 13 | 2 |
| 3 | 1 M | 40 grès, 4 planches, 3 lingots | 4 h | 17 | 3 |
| 4 | 1,5 M | 40 granite, 6 planches, 4 lingots | 6 h | 21 | 4 |
| 5 | 2,5 M | 60 grès, 8 planches, 5 lingots | 8 h | 25 | 5 |
| 6 | 4 M | 50 granite, 10 planches, 6 lingots, 5 or | 12 h | 31 | 6 |
| 7 | 6 M | 80 grès, 12 planches, 7 lingots, 8 or | 16 h | 37 | 7 |
| 8 | 9 M | 60 granite, 14 planches, 8 lingots, 8 quartz | 20 h | 41 | 8 |
| 9 | 12 M | 100 grès, 16 planches, 10 lingots, 10 quartz | 24 h | 45 | 9 |
| 10 | 16 M | 70 granite, 18 planches, 12 lingots, 15 or | 30 h | 49 | 10 |

**Nouvelles parcelles.** Les 13 premières gardent leur prix et leur durée. Chacune des suivantes demande 2 fragments, comme la 13e.

| Parcelles | Maison | Pièces | Matériaux | Durée |
|---|---|---|---|---|
| 14 à 17 | 3 | 2 M | 40 grès, 5 planches, 3 lingots | 12 h |
| 18 à 21 | 4 | 2,5 M | 40 pierre, 6 planches, 3 lingots | 12 h |
| 22 à 25 | 5 | 3 M | 45 grès, 6 planches, 4 lingots | 14 h |
| 26 à 31 | 6 | 3,5 M | 45 pierre, 7 planches, 4 lingots | 16 h |
| 32 à 37 | 7 | 4 M | 30 granite, 7 planches, 5 lingots | 18 h |
| 38 à 41 | 8 | 4,5 M | 50 grès, 8 planches, 5 lingots | 20 h |
| 42 à 45 | 9 | 5 M | 50 pierre, 8 planches, 6 lingots | 22 h |
| 46 à 49 | 10 | 6 M | 35 granite, 9 planches, 6 lingots | 24 h |

**À l'écran**

- Fiche de la maison : « Parcelles : 13 sur 13 », puis pour le niveau suivant « Parcelles possibles : 13 → 17 » et « Extensions en même temps : 2 → 3 ».
- Carte : « 13/17 parcelle(s) » et, à part, les chantiers en cours.
- Fiche d'une parcelle : possédées, en travaux et maximum. Si le niveau de la maison manque, un cadenas remplace le panneau « + ».

**Dans le panel** (Mon village → Terrain & réglages, et tableau des niveaux) : maximum, coûts, durées, niveau de maison demandé par parcelle, et une ligne qui donne le terrain possible à chaque niveau. Un niveau 11 s'ajoute avec « ＋ Niveau », sans code (30 au plus). Le panel refuse qu'une parcelle demande une maison plus basse que la précédente. Réduire un réglage n'enlève jamais une parcelle ni un niveau acquis.

## Simulation

`node tools/balance/village-house-258-sim.js --runs 40` : valeurs médianes, avec la moitié des ressources du joueur. Le reste va aux autres bâtiments.

| Joueur | Saison 2 | Saison 4 | Saison 6 | Ce qui bloque ensuite |
|---|---|---|---|---|
| Nouveau (20 min, 4 j/7) | niv. 1, 1 parcelle | niv. 1, 5 | niv. 2, 6 | pièces |
| Occasionnel (30 min/j) | niv. 1, 1 | niv. 3, 15 | niv. 5, 21 | fer |
| Régulier (1 h/j) | niv. 3, 13 | niv. 5, 25 | niv. 7, 33 | fer |

- Un joueur régulier gagne environ un niveau et 4 à 7 parcelles par semaine.
- Le fer des lingots freine, pas les pièces. Total maison 2 à 10 : 52,5 M de pièces. Total des 48 parcelles : 149,9 M et 87 fragments.
- Les débuts lents viennent de l'argile demandée par la première extension, un coût existant que je n'ai pas modifié.
- Limites : le bois des planches (expéditions) est hors modèle, et les joueurs simulés sont plus assidus que la moyenne.

## Données des joueurs

La décision ajoute des lignes à la suite des tableaux de réglages. Aucune ligne existante n'est réécrite. Terrains, bâtiments, stocks, pièces et chantiers payés ne changent pas. Une seule fois, et seulement si le panel n'a pas déjà changé ces tableaux.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 381/381 fichiers, 3039/3039 verts en 20 min 40 s (arbre `9ebba3cfe863`). Preuve réutilisée sur `develop` et sur la release, au contenu identique.
- **GitHub Actions** : succès sur la [branche `c03ffed`](https://github.com/ReC82/Dig/actions/runs/52854450625) et [develop `611c69f`](https://github.com/ReC82/Dig/actions/runs/52857833011). [main `611c69f`](https://github.com/ReC82/Dig/actions/runs/52858173843) : succès.
- **Version servie** : `1.0.0+611c69f`, sur les deux domaines.

- `test/house-levels-258.test.js` : parcours complet du niveau 1 au niveau 10 et de 1 à 49 parcelles, double envoi débité une fois, refus 1 ms avant l'heure, fin hors ligne, ressources manquantes sans débit, chantier payé avant la décision conservé, niveau 11 ajouté par réglage.
- Navigateur : `village-house-258` (38 contrôles : 390 et PC en français, 320 en EN, NL et ES), `village-parallel-233` (46, essai rapide compris) et `village-extensions-199` (31, panel compris), tous réussis.
- Copie de la base de production : décision appliquée, 18 tables joueurs identiques avant et après.
- Non vérifié : un vrai chantier de plusieurs heures en production, et un vrai téléphone.

## Déploiement

- Mis en service le 31/12/2026 à 00:01 (Bruxelles) : `6061a77` → `611c69f`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261231-000153-pre-deploy-611c69f.sqlite`.
- Après déploiement : 14 tables joueurs sur 18 identiques à la sauvegarde. Les 4 autres (parties, classement, suivi des clics, stocks) ont changé parce qu'un compte jouait à ce moment-là : pièces, profondeur et stocks ont augmenté, rien n'a baissé.
- Base saine, aucune erreur au journal. Les deux extensions déjà payées continuent, avec la même échéance.
- Audit des drapeaux (`--strict`) : 82 lignes, 0 restreinte.

**Retour arrière** : panel → Mon village → Parcelles max = 13, puis retirer les niveaux 3 à 10 de la maison. Revenir à l'ancien code seul ne ferme pas les niveaux.

## À essayer dans le jeu

1. **Village → ta maison → Améliorer au niveau 3** : 1 000 000 de pièces, 40 grès, 4 planches et 3 lingots, 4 h de travaux. Avant de payer, tu vois « Parcelles possibles : 13 → 17 ».
2. Quand la maison est finie, une fois tes 13 parcelles acquises : **touche une parcelle « + » au-delà → Aménager cette parcelle**, 2 000 000 de pièces et 12 h. Trois chantiers peuvent tourner ensemble.

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → extensions. Il va jusqu'à la maison niveau 3, au vrai barème, sans rien dépenser.

## Recette UX

Captures relues à 320, 390 et 1280 px.

- U2, U15, U16 tenus : raison et action visibles sans défiler, aucun défilement horizontal, aucun texte bêta.
- U13 : terrain, maison et matériaux illustrés. La maison garde la même image à tous les niveaux, comme le ticket le permet.
- U14 : animations de fin de chantier existantes, inchangées.

## API IA

Aucun appel IA.

## Changelog, Bientôt, drapeaux

- Changelog : `2026-12-31-maison-et-parcelles` (majeure).
- Bientôt : aucune annonce, car la nouveauté est active dès la livraison. « Ton village va grandir » parle de nouveaux bâtiments : elle reste.
- Drapeaux : aucun changé.

## Choix faits seul

- Le terrain possible dépend du niveau de maison demandé par chaque parcelle, un réglage qui existait déjà. Pas de second tableau à tenir à jour.
- Grille 7 × 7 conservée : l'agrandir déplacerait les coordonnées de tous les villages.
- Grès, granite et pierre alternent, car la pierre manque à presque tous.
- Pièces de la maison : échelle conseillée par #276.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

- Au-delà de 49 parcelles, il faudra agrandir la carte. Un niveau 11 ajouté aujourd'hui donnerait un chantier de plus, sans terrain.
- Une image de maison par palier, si tu la souhaites.

## Nettoyage

**Nettoyage fin de ticket #258** : 3 élément(s) supprimé(s) (52.6 Mo) · libre 18.43 Go → 18.48 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-258-LlpylX (41.9 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-258/server/data/test-258.sqlite (9.9 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-258/server/data/test-trial-hub-269-31502.sqlite (912 Ko)
- conservé : /home/ubuntu/dig-worktrees/ticket-258 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport ; la branche est conservée.
