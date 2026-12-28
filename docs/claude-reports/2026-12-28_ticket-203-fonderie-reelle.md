# Ticket #203 — [P2][Village] Fonderie indépendante : ouverte en réel, lingots un par un

https://github.com/ReC82/Dig/issues/203 · Session DIGORCH du 28/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `88b31f9`. En attente de ta recette. Classement : après lancement.

Déjà livré : la vraie fonte dans la Forge, et un essai gratuit de Fonderie → Cette session : **la vraie Fonderie**, offerte à qui a une Forge, avec des lingots récupérables un par un, un stock prêt et 5 niveaux.

### Test à faire en jeu (2 min, puis 15 min d'attente)
1. Village → marteau → **Artisanat** → **Fonderie** : « Offerte avec ta Forge ». Construire → choisis la place → « Construire ici » : rien n'est débité.
2. Touche la Fonderie : ton lot éventuel est toujours là. Lance un lot de 4.
3. Reviens après 15 min : « Stock prêt : 1 / 5 » → **Récupérer** 1 lingot. Le suivant continue.

Tu n'es pas obligé de la poser : la Forge garde la fonte tant que la Fonderie n'est pas construite.

![Fonderie prête, pose gratuite, stock prêt, village plein, amélioration](img/ticket-203-fonderie-reelle.webp)

## Ce qui change pour les joueurs
- **Avec une Forge** (actuelle ou future) : une seule Fonderie 2×2 gratuite, sans date limite. Une pose annulée ou refusée ne consomme pas le droit.
- **Village plein** : la fonte reste ouverte dans la Forge ; la fiche propose d'agrandir ou de déplacer un bâtiment.
- **Sans Forge** : 3 000 pièces + 20 pierres + 10 charbons, sans lingot. Construire une Forge ensuite ne donne pas de seconde Fonderie.
- **Une seule file de fonte par compte**, ouverte depuis la Forge ou la Fonderie : aucun lot doublé ni perdu.
- **Lingots un par un** : pour un lot de 4, un lingot à 15, 30, 45 et 60 min. Récupérer n'interrompt pas le suivant.
- **Stock plein** : la fonte s'arrête sans rien perdre, et sans accumuler de temps. Elle repart quand tu récupères.

## Niveaux

| Niveau | Stock prêt | Temps par lingot | Coût | Travaux |
|---|---|---|---|---|
| 1 | 5 | 15 min | à la pose | immédiat |
| 2 | 8 | 15 min | 20 000 pièces, 10 granites, 15 charbons | 30 min |
| 3 | 12 | 14 min | 60 000 pièces, 15 granites, 10 fers | 1 h |
| 4 | 16 | 13 min | 150 000 pièces, 25 charbons, 20 fers | 2 h |
| 5 | 20 | 12 min | 350 000 pièces, 30 fers, 5 ors | 4 h |

Stocks et temps : ta demande. **Coûts et travaux : choisis par la session**, alignés sur l'Incubateur, sans lingot pour éviter un blocage. Réglables dans le panel : 🏡 Mon village → Niveaux & forge → `fonderie` (chaque version est conservée). Une amélioration s'applique au lingot suivant, jamais à celui en cours. La fonte continue pendant les travaux.

## Lots lancés avant la mise à jour
- Un lot en cours garde son échéance et ses lingots, puis se récupère comme avant.
- Contrôle sur une copie de la production, avec un **vrai lot en cours** : Fonderie gratuite visible, posée sans débit, lot et échéance identiques avant et après la pose. Le droit gratuit est visible pour le compte qui a une Forge, et l'essai de pose a été fait seulement sur la copie.

## Choix faits seul
- Le bouton « Essai accéléré » reste disponible : il sert à voir la file en quelques secondes, sans ressource réelle.
- Une seule notification de téléphone par lot, quand la fonte s'arrête (lot fini ou stock plein), pas une par lingot.
- Les missions de la semaine liées à la fonte acceptent la Forge **ou** la Fonderie.
- Point rouge « nouveau » sur la Fonderie (#164).

## Validation
- **Tests locaux** : profil CRITIQUE, 324/324 fichiers, 2 538/2 538 tests verts, 15 min 59 s (arbre `dd0ca45fa91f`). Preuve réutilisée pour develop et la mise en ligne. Un premier passage avait un échec : la liste des bâtiments d'un test ne connaissait pas la Fonderie ; corrigé, puis suite complète relancée.
- **GitHub Actions** : success sur la branche ([bec9861](https://github.com/ReC82/Dig/actions/runs/52315425886)), develop ([88b31f9](https://github.com/ReC82/Dig/actions/runs/52318292223)) et main ([88b31f9](https://github.com/ReC82/Dig/actions/runs/52318718728)).
- **Version servie** : `1.0.0+88b31f9` sur les deux adresses.
- **Nouveaux tests** : `test/foundry-203.test.js` (14), dont stock plein, un mois d'absence, deux appareils, renvois, lots anciens, migration rejouée, retour arrière.
- **Navigateur** (390, 320, PC, quatre langues) : Fonderie réelle 32/32, essai 31/31, fonte 50/50, clés 46/46, compteur à la réouverture 22/22, Forge sans échec.
- Non testé sur un téléphone réel.

## Données et retour arrière
- Une table ajoutée (`village_smelt_output`, le stock prêt) et des colonnes sur les lots. Rien n'est supprimé ni réécrit.
- Avant et après la mise en ligne : comptes, sauvegardes, classements, villages, lots de fonte et inventaires identiques.
- Sauvegarde vérifiée : `dig-20261228-154727-pre-deploy-88b31f9.sqlite`.
- **Fermer sans perte (à préférer)** : panel → Avant-premières → `foundry_building` → OFF. Plus de nouvelle pose ; Fonderies, stocks et lots continuent.
- **Retour du code** à `7844f1e` : seulement en urgence. Un verrou en base empêche l'ancien code de donner deux fois des lingots déjà récupérés, mais il ne connaît pas le stock prêt : ces lingots, et le reste d'un lot déjà entamé, restent enregistrés et redeviennent accessibles au retour de la version actuelle.
- Drapeaux : `foundry_building` absent → **public** ; `foundry` (essai accéléré) inchangé. Audit : 40 lignes, 0 restriction, 0 à examiner.

## Recette UX (captures 320 / 390 / PC relues)
- **Tenus** : état, stock, temps et action visibles sans défiler ; coût et effet du niveau avant l'achat ; règles derrière ⓘ ; aucun défilement horizontal ; rien de coupé en quatre langues ; aucun mot « bêta » ou « test » dans l'écran réel.
- **U13** : illustration propre à la Fonderie. **U14** : allumage, métal en fusion et gain, neutralisés si le téléphone réduit les animations.

## API IA
1 image (`gpt-image-2.5-sunburst`, qualité haute), environ 0,08 USD, réussie au premier essai, dans un lot séparé comme prévu dans ton GO.

## Changelog joueur
`2026-12-28-fonderie-village` (nouveauté majeure), publié après 10 min de service stable. Aucune annonce Bientôt n'existait pour la Fonderie.

## Reste à faire
Ta recette. Aucun blocage, aucune décision demandée.

## Nettoyage (#138)
**Nettoyage fin de ticket #203** : 2 élément(s) supprimé(s) (359.2 Mo) · libre 21.12 Go → 21.46 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-203-PFrcvh (47.2 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-203 (312.0 Mo)
- supprimé aussi : worktree de livraison `release-88b31f9` et copies de la base de production
