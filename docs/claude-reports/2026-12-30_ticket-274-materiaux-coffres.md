# #274 — Coffres de la mine : un lot de pierre ou de charbon en plus

Ticket : [#274 — [P1][Coffres/Économie] Ajouter des matériaux communs aux coffres — priorité pierre et charbon](https://github.com/ReC82/Dig/issues/274)

## État réel

**Lots de matériaux des coffres : EN LIGNE — BÊTA RÉELLE (tous). Essai rapide : EN LIGNE — TEST GRATUIT (tous).** Version servie `c324866`, depuis le 30/12/2026 à 18:29 (Bruxelles). En attente de recette.

- SHA sur `develop` et `main` : `c324866e0a7b206961c5a897c03c91a1a153bc2b`

- Branche : `feature/274-materiaux-coffres`

Déjà livré : pièces, fragments, boosts, et parfois une bombe ou une rune dans les coffres de la mine → Cette session : chaque coffre de la mine donne en plus un lot de pierre ou de charbon.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- Vieille caisse, Coffre en bois et Coffre en fer donnent leur récompense habituelle **et** un lot de matériaux, versé dans l'inventaire permanent.
- La fenêtre d'ouverture montre chaque matériau, son image et la quantité exacte.
- Boutique → Coffres → un coffre de la mine : chances et quantités des lots, et « Mes derniers coffres » (les 10 derniers).
- Les autres chances n'ont pas changé. Les coffres de la Boutique non plus.

| Coffre | Lot (un seul par coffre) | Moyenne par coffre |
|---|---|---|
| Vieille caisse | 65 % : 3–6 pierres · 35 % : 2–4 charbons | 2,93 pierres + 1,05 charbon |
| Coffre en bois | 60 % : 5–10 pierres · 40 % : 3–6 charbons | 4,50 pierres + 1,80 charbon |
| Coffre en fer | 40 % : 8–14 pierres · 30 % : 5–8 charbons · 30 % : 6–10 pierres et 3–5 charbons | 6,80 pierres + 3,15 charbons |

### Selon la façon d'ouvrir

| Situation | Lot |
|---|---|
| À la main ou avec une clé | même contenu, mêmes quantités |
| Auto-Dig, jeu ouvert | même lot |
| Auto-Dig hors ligne | aucun : il n'ouvre pas de coffre |
| Pendant une Rage | même lot, annoncé en bref, fenêtre après la Rage |
| Joueur sans compte | aucun : il n'a pas d'inventaire |

## Équilibre

Simulation : `node tools/balance/chest-materials-274-sim.js`. Débutant : pioche 9, Chance 4. Ancien : 23,6 dégâts, Chance 12.

| Profil, profondeur | Coffres pour 100 blocs | Pierre pour 100 blocs | Charbon pour 100 blocs | Pierre des lots par heure* | Charbon des lots par heure* |
|---|---|---|---|---|---|
| Débutant, 30 m | 9,5 | 32,2 → 75,8 | 11,8 → 29,9 | 485 · 485 | 201 · 201 |
| Débutant, 500 m | 6,8 | 23,3 → 54,8 | 8,5 → 21,6 | 18 · 21 | 7 · 9 |
| Ancien, 30 m | 12,8 | 31,0 → 92,6 | 11,4 → 37,2 | 1 805 · 1 805 | 756 · 756 |
| Ancien, 500 m | 8,6 | 20,8 → 62,1 | 7,6 → 24,9 | 84 · 100 | 35 · 42 |
| Ancien, 900 m | 8,4 | 20,3 → 60,4 | 7,4 → 24,3 | 43 · 57 | 18 · 24 |

\* Points de vie actuels · points de vie proposés dans #266 (toujours en essai seulement).

- **Pour 100 blocs, la pierre est à peu près multipliée par 2 à 3 et le charbon par 2 à 3,3**, selon la profondeur et la Chance.
- **Besoins** : sur les 7 derniers jours, les joueurs ont dépensé plus de pierre au village (928) qu'ils n'en ont miné (377, plus 206 hors ligne). Le charbon part au village (148) et dans les incubateurs (159), pour 164 minés. Le manque signalé est réel.
- **Exemple** : à 200 blocs par jour vers 500 m, les lots apportent environ 83 pierres et 35 charbons par jour.
- **Revente** : elle reste limitée par le plafond existant de 50 000 pièces par jour. Un débutant peut l'atteindre plus vite qu'avant.
- **Clés** : pas de boucle rentable créée par la clé. Elle ouvre un coffre qui aurait donné le même lot à la main.
- **Rendement de la Forge (#204)** : il ne multiplie pas les lots. Le Sac, Trésors et les boosts non plus.

À surveiller : près de la surface, un joueur avancé casse très vite et reçoit beaucoup de lots. Si la pierre devient trop abondante, il suffit de baisser les quantités dans le panel.

## Régler ou couper

Panel → Coffres & drops → fiche d'un coffre de la mine → « Lot de matériaux, en plus », puis Publier. Pour couper : retirer toutes les lignes des trois coffres et publier. Un réglage fait dans le panel n'est jamais écrasé au redémarrage.

## Choix techniques

- **Tirage séparé** : ajouter le lot ne change aucun autre résultat.
- **Le serveur décide** : il rejoue le tirage et ignore toute quantité envoyée par le navigateur.
- **Une seule fois par coffre** : même avec deux appareils, un rechargement ou une coupure réseau. Jamais plus de lots que de coffres validés par le serveur ; un coffre pas encore validé attend dans la sauvegarde.
- **Pas de grès ni de granite au départ** : la priorité demandée est la pierre et le charbon. Le panel permet de les ajouter.
- **Journal** : il ne garde que les gains remarquables (#189). La liste complète des coffres est donc dans « Mes derniers coffres ».
- Base : une table ajoutée (`mine_chest_lots`), rien de modifié ni de supprimé.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 375 fichiers sur 375, 2986/2986 verts en 19 min 54 s (arbre `549b811363f6`). Preuve réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52801741825), [develop](https://github.com/ReC82/Dig/actions/runs/52801747731) et [main](https://github.com/ReC82/Dig/actions/runs/52802790246), tous « success ».
- **Version servie** : `1.0.0+c324866` sur les deux domaines.
- **Nouveaux tests** (`test/chest-materials-274.test.js`) : autres chances inchangées, même lot dans le jeu et sur le serveur, crédit unique, refus, réglages et retour arrière du panel, essai sans effet réel.
- **Navigateur** (`test/e2e/chest-materials-274.e2e.js`) : 37 contrôles verts en 320, 390 et PC : main, clé, Auto-Dig, Rage, réseau coupé puis rechargement, chances, historique, essai, panel. Contrôle supplémentaire en 768 et en italien, vert.
- **Limite de ce parcours** : les blocs y sont détruits par script, et le compteur de coffres validés est avancé dans la base de test. Le passage par de vrais clics n'est donc pas rejoué de bout en bout.
- **Non vérifié** : téléphone réel. Au contrôle qui a suivi la mise en ligne, aucun joueur n'avait encore reçu de lot.

**Incident de session, sans conséquence** : la première suite complète avait 2 échecs, dus à ce ticket. J'ai fusionné dans mon `develop` local avant de lire ce résultat. J'ai arrêté la commande avant tout envoi, annulé la fusion locale, corrigé, puis tout relancé. Rien de rouge n'a été publié.

Tester `develop` : `DB_FILE=test-274.sqlite PORT=3174 node server/index.js`, puis http://127.0.0.1:3174.

## Déploiement

- Répétition sur une copie de la vraie base : démarrage correct, huit tables sensibles identiques. La version 5 des récompenses est égale à la version 4, plus les lots. Copie supprimée.
- Sauvegarde : `~/backups/dig/dig-20261230-182930-pre-deploy-c324866.sqlite`.
- Après la mise en ligne : deux domaines en 200, `quick_check` ok, huit tables identiques à la sauvegarde, aucune erreur dans le journal.
- Retour arrière : retirer les lots dans le panel ; ou version précédente `e7ae735`, qui ignore les lots. Les matériaux déjà reçus restent acquis.

## Test à faire dans le jeu

**Essai rapide (1 min)** : Paramètres → Bêta → « Essais rapides » → **Coffres de la mine**.

1. Choisis un coffre et frappe-le trois fois.
2. Ouvre le suivant avec une clé.
3. Recommence avec les deux autres coffres.
4. Attendu : chaque ouverture donne la récompense habituelle, plus de la pierre ou du charbon.

L'essai utilise les vraies chances. Il n'utilise et ne donne rien de réel, et les clés y sont prêtées.

**À l'usage, sans bloquer le ticket** : casser un vrai coffre, puis voir la pierre ou le charbon arriver dans l'inventaire.

## Recette UX

Captures relues en 320, 390 et PC, en français. Débordement contrôlé automatiquement en 320 pour l'anglais, le néerlandais, l'espagnol et l'italien, et en 768.

- Tenus : gains visibles sans défiler, aucun débordement horizontal (U2, U15), règles repliées, aucun mot « bêta » dans ces écrans (U16), images existantes de la pierre et du charbon réutilisées (U13).
- Animation (U14) : celle de la fenêtre de coffre existante, sans ajout.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-30-materiaux-coffres-mine` (nouveauté, majeure).
- Point « nouveau » : aucun, ce n'est pas une nouvelle zone du jeu.
- Bientôt : aucune annonce, car la fonction est livrée active dans la même session. Aucune annonce existante à remplacer.
- Drapeaux : `chests_trial` absent → essai gratuit pour tous. Audit `beta-flags-audit.js --strict` : 0 restreinte, 0 à examiner.
- API IA : aucun appel IA.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage

**Nettoyage fin de ticket #274** : 7 élément(s) supprimé(s) (363.5 Mo) · libre 18.88 Go → 19.23 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-274-9S9Vs1 (1.5 Mo)
- supprimé : dossier de session /tmp/dig-session-274-G6RU7O (4 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-274/server/data/test-trial-hub-269-4018973.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-274/server/data/test-trial-hub-269-4020241.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-274/server/data/test-trial-hub-269-4035078.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-274/server/data/test-trial-hub-269-4049901.sqlite (912 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-274 (358.4 Mo)
- supprimé auparavant : worktree de release `release-c324866`
