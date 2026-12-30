# #236 — Puits évolutif : de 1 à 5 seaux par collecte

Ticket : [#236 — [P2][Village] Puits évolutif — récolter de 1 à 5 seaux par cycle manuel](https://github.com/ReC82/Dig/issues/236)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `54e2062`, depuis le 30/12/2026 à 15:56 (Bruxelles). Essai rapide : **EN LIGNE — TEST GRATUIT (tous)**. En attente de recette.

- SHA sur `develop` et `main` : `54e20624a4925cb38d8c108a7915ba8df06d0cb9`
- Branche : `feature/236-puits-evolutif`

Déjà livré : le puits manuel, un seau toutes les 30 minutes → Cette session : cinq niveaux, un seau de plus par niveau et par collecte, sans attendre plus longtemps.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- Le puits passe du niveau 1 au niveau 5. Au niveau 5, une seule collecte de 30 minutes rapporte 5 seaux.
- Tout reste manuel : le joueur descend les seaux, attend, puis les récupère. Rien n'est produit sans lui, et une seule collecte tourne à la fois. Les seaux prêts attendent sans limite de temps.
- L'écran montre autant de seaux que la collecte en rapporte, « Descendre 5 seaux · 30 min », puis « Récupérer ×5 ».
- Le puits reste utilisable pendant ses travaux. Une collecte déjà lancée garde sa quantité et son heure de fin, même si le niveau monte entre-temps.
- Les puits existants sont au niveau 1. L'eau en stock et la collecte en cours ne changent pas.

## Coûts et durées

| Niveau | Seaux par collecte | Pièces | Matériaux | Travaux |
|---|---|---|---|---|
| 1 | 1 | construction inchangée (5 000) | 40 pierre, 15 argile | immédiat |
| 2 | 2 | 8 000 | 40 pierre, 10 argile | 30 min |
| 3 | 3 | 20 000 | 60 pierre, 4 planches | 1 h |
| 4 | 4 | 50 000 | 80 pierre, 6 planches, 2 lingots de fer | 2 h |
| 5 | 5 | 100 000 | 120 pierre, 8 planches, 4 lingots de fer | 4 h |

Total du niveau 1 au niveau 5 : 178 000 pièces, 300 pierre, 10 argile, 18 planches, 6 lingots de fer et 7 h 30 de travaux.

Raisons : le niveau 2 ne demande que les matériaux de la construction, donc aucun atelier n'est nécessaire pour la première amélioration. Les pièces restent sous le barème de la Ferme (580 000 du niveau 1 au niveau 5), car l'eau n'est qu'un moyen. Ni gemme, ni fragment, ni ressource d'événement. Les travaux utilisent la place de chantier commune aux bâtiments, comme avant.

Pour changer ces valeurs : panel → Mon village → niveaux du Puits. Les seaux sont bornés de 1 à 5. La durée d'une collecte et l'ouverture du puits restent dans Cultures et puits. L'ancien réglage « Seaux d'eau par remontée » a été retiré, car il aurait fait double emploi ; il n'avait jamais été modifié en production.

## Choix techniques

- `server/village.js` : table de niveaux du puits et effet `buckets`, dans le moteur commun des bâtiments (paiement, chantier hors ligne, double envoi, deux appareils). Aucun nouveau moteur, aucune nouvelle table.
- `server/well.js` : la quantité vient du niveau acquis et elle est figée à la descente.
- `server/crops.js`, panel : réglage global de quantité retiré.
- `public/js/village.js`, `public/css/village.css` : un seau et une corde par unité, libellés, effet actuel et suivant.
- `server/activityTrials.js`, `public/js/activityTrials.js`, `public/js/trialHub.js`, `server/previews.js` : essai rapide `well_trial`.
- Une capacité de tampon (#237) pourra s'ajouter comme un nouvel effet de niveau. Rien n'en a été développé : ni citerne, ni automatisation.

## Vérifications

**Vérifié automatiquement**

- Tests locaux : profil CRITIQUE, 372 fichiers sur 372, 2 958 tests réussis sur 2 958, 19 min 44 s (arbre `53da86650234`). Preuve réutilisée pour `develop` et la release, au contenu identique.
- GitHub Actions : branche [success](https://github.com/ReC82/Dig/actions/runs/52774109337), `develop` [success](https://github.com/ReC82/Dig/actions/runs/52774115749), `main` [success](https://github.com/ReC82/Dig/actions/runs/52775174395).

- `test/well-levels-236.test.js` (7 tests) : 1 à 5 seaux, coût exact débité une seule fois, refus 1 ms avant l'heure et acceptation à l'heure, niveau atteint hors ligne, collecte figée pendant les travaux, double envoi, refus depuis un autre appareil, deux champs arrosés avec une collecte, limites du panel, reprise d'une base d'avant le ticket.
- Parcours réel dans Chromium (`test/e2e/well-levels-236.e2e.js`) : 74 contrôles réussis, à 320, 390 et PC, avec le français, l'anglais, le néerlandais et l'espagnol.

**Recette accélérée** : Paramètres → Bêta → Essais rapides → « Puits amélioré ». Le parcours complet du niveau 1 au niveau 5 a duré 44 s dans Chromium. Données isolées : ni pièce, ni matériau, ni eau réels.

**À observer à l'usage**, sans bloquer le ticket : les vraies durées de travaux et l'équilibre des coûts.

**Non vérifié** : téléphone réel.

## Déploiement

- SHA déployé : `54e2062`, servi sur les deux domaines (200, `/api/version` = `1.0.0+54e2062`).
- Sauvegarde vérifiée : `dig-20261230-155657-pre-deploy-54e2062.sqlite`.
- Copie de la base de production : démarrage correct, douze tables de joueurs et de village identiques avant et après. Après la mise en ligne, elles sont aussi identiques à la sauvegarde. La collecte en cours a gardé son seau.
- `quick_check` : ok. Aucune erreur dans le journal du service.
- Retour arrière : code `3f6d87e`. Un niveau déjà payé resterait en base, mais l'ancien code ne donnerait qu'un seau par collecte. Pour arrêter seulement les améliorations, passer plutôt les niveaux du Puits sur « off » dans le panel : les niveaux acquis gardent leur effet.

## Test à faire dans le jeu (1 min)

1. Profil → Paramètres → Bêta → Essais rapides → « Puits amélioré ».
2. Toucher « Améliorer au niveau 2 », puis « Descendre ×1 » sans attendre : cette collecte rapporte 1 seau.
3. Une fois le niveau 2 atteint, « Descendre ×2 » puis « Récupérer ×2 » : l'eau d'essai augmente de 2.
4. Facultatif, pour de vrai : Village → Puits → le prochain niveau, son coût et « Améliorer au niveau 2 ».

## Recette UX

- U2, U15, U16 tenus : aucun mot « bêta » ou « test » sur l'écran du puits, action visible sans défiler, aucun défilement horizontal à 320, 390 et PC.
- U13 tenu : illustrations originales existantes du puits et des seaux, réutilisées. Le bâtiment garde le même dessin à tous les niveaux.
- U14 tenu : les seaux descendent, se balancent et remontent ensemble ; ces mouvements sont coupés avec `prefers-reduced-motion`.
- U17 tenu : essai de moins de 3 minutes, joué par la session.
- Écart antérieur au ticket : à 320 px, le titre « Puits » est abrégé dans le bandeau commun des bâtiments quand le solde de pièces est long. Non corrigé ici, car ce bandeau est commun à tous les bâtiments.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-30-puits-evolutif` (nouveauté, mineure).
- Bientôt : aucune annonce, car la fonctionnalité est livrée active dans la même session.
- Drapeaux : `well_trial` passe de OFF à TEST pour tous. Le vrai puits suit toujours `crops`, inchangé (public). Audit `beta-flags-audit.js --strict` : 77 lignes, 0 restreinte, 0 à examiner.
- API IA : aucun appel IA.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket. La citerne est dans #238 ; l'automatisation reste suspendue dans #237.

## Nettoyage

**Nettoyage fin de ticket #236** : 6 élément(s) supprimé(s) (737.7 Mo) · libre 18.63 Go → 19.35 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-236-3NPfOe (18.1 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-236/server/data/test-236.sqlite (9.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-236/server/data/test-trial-hub-269-3953517.sqlite (916 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-236/server/data/test-trial-hub-269-3967458.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-54e2062 (354.2 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-236 (354.2 Mo)
