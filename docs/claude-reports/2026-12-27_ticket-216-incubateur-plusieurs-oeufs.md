# Ticket #216 — [P1][Village/Diglings] Incubateur universel multi-emplacements et durées d'éclosion raisonnables

https://github.com/ReC82/Dig/issues/216 · Session DIGORCH du 27/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `20eff9f` (27/12 18:35). En attente de ta recette. Classement : après lancement.

Déjà livré : un incubateur pour un seul œuf, jusqu'à 7 jours d'attente → Cette session : le même bâtiment accueille 2 à 6 œufs à la fois, et aucun œuf ne demande plus de 24 h.

### Test à faire en jeu (3 min, puis 2 h d'attente)
1. Recharge le jeu, puis Village → Incubateur. Ton œuf de 7 jours est toujours là, et affiche maintenant moins de 24 h.
2. Touche **« Ajouter un œuf »**, puis place ton œuf **Roche** (2 h).
3. Touche **« Remplir »** une fois : la chaleur sert aux deux œufs. Puis **« Caresser tous les œufs »**.
4. Reviens 2 h plus tard : l'œuf Roche indique « Prêt ! ». Fais-le éclore, l'autre continue. Cette éclosion vaut aussi pour la recette de #206.

## Coûts par niveau
| Niveau | Œufs en même temps | Pièces | Matériaux | Travaux |
|---|---|---|---|---|
| 1 (construction, inchangé) | 2 | 3 000 | 20 pierre, 10 charbon | aucun changement |
| 2 | 3 | 20 000 | 10 granite, 15 charbon | 30 min |
| 3 | 4 | 60 000 | 15 granite, 8 minerai de fer | 1 h |
| 4 | 5 | 150 000 | 25 charbon, 15 minerai de fer | 2 h |
| 5 | 6 | 350 000 | 20 minerai de fer, 5 minerai d'or | 4 h |

- Aucune gemme, aucun fragment, pas de pierre au-delà de la construction.
- Pendant les travaux, les œufs continuent d'incuber et le bâtiment reste au même endroit.
- Ce barème est mon choix. Il se règle dans le panel, page Village, niveaux de l'incubateur.

## Effet sur l'œuf de 7 jours
Un seul œuf en cours était concerné dans tout le jeu, le tien.

| | Avant | Après |
|---|---|---|
| Durée totale | 168 h | 24 h |
| Avancement acquis | 2 h 38 | 2 h 38 |
| Chaleur en réserve | 21,4 charbons | 21,4 charbons |
| Dernière caresse | inchangée | inchangée |

- **Fin prévue** : le 28/12 vers 15:20, si l'œuf reste au chaud.
- **Charbon** : la réserve s'arrête environ 16 secondes trop tôt pour cet œuf seul. Il faut donc ajouter 1 charbon, ce que « Remplir » fait à l'étape 3.
- Rien n'a été débité ni éclos d'office.

## Ce qui a changé
- **Emplacements** : une tuile par œuf (avancement, temps restant, froid, à caresser, prêt), une tuile « Ajouter un œuf » par place libre. Chaque œuf a son propre état et éclot séparément.
- **Chaleur commune** : 1 charbon par heure et par œuf au chaud pour les œufs actuels. Un incubateur vide ou un œuf prêt ne brûle rien. La chaleur qui reste après une éclosion sert aux œufs suivants.
- **Soins** : « Caresser tous les œufs » apparaît à partir de deux œufs, la caresse individuelle reste.
- **Carte du village** : la jauge résume tous les œufs, avec ✓ dès qu'un œuf est prêt.
- **Durées** : 24 h au plus pour tous les œufs ordinaires, 48 h au plus pour les espèces d'événement, réglables par espèce dans le panel. Les œufs de progression (2 à 24 h) et les durées déjà plus courtes n'ont pas bougé. La durée ne dit rien de la rareté.
- **13 espèces ramenées à 24 h** : les 8 fossiles et Lithor (7 jours), Taupyre (5 jours), Karsto (4 jours), Opalisse (3 jours), Mousselin (2 jours). Aucune n'utilise l'exception de 48 h.
- **Incubateur événementiel** : toujours une place, mêmes règles d'accès, chaleur séparée.
- **Notifications (#209)** : chaque œuf a déjà son avis « prêt » dans la cloche, réutilisable tel quel. Rien n'a été activé.
- **Non développé** : les incubateurs spécialisés (+25 %).

## Validation
- **Tests locaux** : profil CRITIQUE, 306/306 fichiers, 2339/2339 verts en 15 min 16 s, arbre `00ecf3a335a7`. Preuve réutilisée pour develop et la release.
  - Une première exécution avait 2 échecs dans le test d'exploration #158 : il rechargeait un incubateur encore chaud. J'ai adapté sa préparation, puis relancé toute la suite.
  - Six fichiers de test existants ont été ajustés aux nouvelles durées et à la chaleur commune.
- **Nouveaux tests** : deux œufs en parallèle, places pleines, double envoi, chaleur partagée, pause et retour après absence, catalyseurs, éclosions répétées, niveaux 1 à 5, migration.
- **Navigateur** : parcours #216 34/34 et parcours de la jauge #191 26/26, sans erreur JavaScript.
- **GitHub Actions** : branche `1c3ea21` [success](https://github.com/ReC82/Dig/actions/runs/52143808048), develop `20eff9f` [success](https://github.com/ReC82/Dig/actions/runs/52145743116).
- **Version servie** : `1.0.0+20eff9f` sur les deux domaines.
- **Non fait** : essai sur un téléphone réel. Les parcours navigateur #157 et #168 n'ont pas pu se lancer, car ils demandent un navigateur absent de la machine ; leurs règles sont couvertes par les tests serveur.

## Données et retour arrière
- Une colonne et une table ajoutées, un index élargi, rien de supprimé.
- Copie de la base de production puis production elle-même : comptes, sauvegardes, classements, saisons, ligues, clics, œufs, Diglings, inventaires et bâtiments identiques avant et après.
- Sauvegarde vérifiée avant la bascule : `dig-20261227-183557-pre-deploy-20eff9f`.
- **Retour arrière** : version `8b47d9e`. Son démarrage sur la base déjà migrée a été essayé, données identiques. Les durées resteraient à 24 h.

## Recette UX (captures relues)
- **Tenus** : aucun débordement ni texte coupé dans l'écran de l'incubateur en 320, 390 et PC, quatre langues, règles derrière ⓘ, tuiles en grille sans défilement horizontal (U15, U16), aucune étiquette BÊTA ou TEST, images d'œufs définitives (U13), animations existantes conservées (U14).
- **Corrigé pendant la revue** : un halo carré autour des œufs dans les tuiles.
- **Partiel (U2)** : en 320 px, les boutons de chaleur et de soins demandent un petit défilement.
- **Existait déjà** : en 320 px, le titre de l'écran est réduit à une lettre quand le solde de pièces est très long. C'est l'en-tête commun du village, hors de ce ticket.
- Les niveaux 2 à 5 gardent l'image du niveau 1.

![Deux œufs en 390 px](img/2026-12-27_ticket-216-deux-oeufs-390.jpg) ![Deux œufs en 320 px](img/2026-12-27_ticket-216-deux-oeufs-320.jpg) ![Ajouter un œuf](img/2026-12-27_ticket-216-ajout-390.jpg) ![Œuf prêt](img/2026-12-27_ticket-216-pret-390.jpg) ![Niveau 2 sur PC](img/2026-12-27_ticket-216-niveau-2-pc.jpg)

## API IA
Aucun appel IA. Relevé `ai-usage.js` du mois : 541 appels, 30,30 USD estimés, aucun refus de crédit en cours.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-27-incubateur-plusieurs-oeufs` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : aucune annonce correspondante, livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : inchangés (33 lignes, 0 restreinte).

## Décisions et suites
Aucune décision utilisateur nécessaire.

- Les délais de caresse n'ont pas changé. Lithor et les fossiles acceptent 48 h sans caresse, donc une seule suffit pour 24 h d'incubation. Réglable par espèce si tu veux plus de présence.
- #206 reste en attente de recette jusqu'à ton essai d'éclosion.

## Stockage
**Nettoyage fin de ticket #216** : 3 élément(s) supprimé(s) (333.6 Mo) · libre 21.70 Go → 22.03 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-216-w (40.0 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-216/server/data/e2e-216.sqlite (6.8 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-20eff9f (286.9 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-216 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- supprimés avant : copie de la base de production et worktree d'essai du retour arrière
- supprimé après l'intégration de ce rapport : worktree du ticket (branche conservée)
