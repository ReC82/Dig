# #275 — Potion de Dextérité : 30 s de minage sans user la réserve de pioche

Ticket : [#275 — [P2][Alchimie] Potion de dextérité](https://github.com/ReC82/Dig/issues/275)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, essai **EN LIGNE — TEST GRATUIT (tous)**. Version servie : `e0ca28b` (31/12/2026, 08:09, heure de Bruxelles).

Déjà livré : les potions de Rage et la Potion de Force, préparées à l'Atelier d'alchimie → Cette session : une cinquième potion, qui protège la réserve de la pioche pendant 30 secondes.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- **Fabrication** : Village → Atelier d'alchimie → Potions → Dextérité. 3 herbes sauvages, 2 insectes, 10 minutes. Aucune profondeur requise.
- **Utilisation** : sur l'écran Dig, bouton des potions → « Boire (30 s) ».
- **Effet** : pendant 30 secondes, un coup de pioche ne retire plus rien à la réserve. Les dégâts et la cadence ne changent pas. Une barre bleue montre le temps restant et la jauge de la pioche est entourée de bleu.
- **Réserve faible** : une seule frappe en réserve suffit pour profiter de tout l'effet.
- **Réserve vide** : le jeu refuse de boire la potion et la garde. Elle ne recharge pas la pioche. La recharge naturelle continue pendant l'effet.
- **Jamais deux effets à la fois** : une autre Dextérité, une Force ou une Rage est refusée pendant l'effet, et inversement. Potions et jauge de Rage restent intactes.
- **Jauge de Rage** : elle ne monte pas pendant l'effet. C'est la règle déjà en place depuis la Rage : seul un coup qui coûte une frappe la remplit. L'aide du panneau le dit.
- **Sans effet** sur l'Auto-Dig, les bombes, les runes, les clés et les coffres.
- Dans le panneau des potions, les règles sont maintenant repliées sous « Comment ça marche ? », pour que tous les boutons restent visibles.

## Barème de départ (réversible)

| Réglage | Valeur | Raison |
|---|---|---|
| Durée | 30 s | Demandée par le ticket |
| Recette | 3 herbes + 2 insectes | Environ 6,5 sorties d'expédition, comme la Potion de Force |
| Préparation | 10 min | Bas de la fourchette proposée (10 à 20 min) |
| Limites | 3 par lot, 5 en réserve, 6 préparées par jour | Celles des autres potions ; la limite par jour est commune |

- **Soie sauvage écartée** de la recette : il faut environ 5,5 sorties pour en trouver une seule, trop cher pour cet effet.
- **Où changer** : panel → Mon village → Alchimie → « potions de Rage, de Force et de Dextérité ». Chaque changement est enregistré dans l'historique.

**Simulation** (`node tools/balance/dexterity-potion-275-sim.js --curve 1`, réserve de base de 5 000 frappes, une frappe rendue toutes les 10 s) :

| Joueur | Coups par seconde | Frappes préservées | Part de la réserve | Recharge naturelle équivalente | Recharge équivalente en pièces |
|---|---|---|---|---|---|
| 150 m, pioche 11 | 5 | 146 | 2,9 % | 24 min | 3 702 |
| 150 m, pioche 11 | 8 | 231 | 4,6 % | 38 min | 5 856 |
| 500 m, pioche 15 | 5 | 148 | 3,0 % | 25 min | 11 522 |
| 500 m, pioche 15 | 8 | 235 | 4,7 % | 39 min | 18 295 |
| 500 m, vétéran, améliorations au maximum | 5 | 147 | 0,2 % | 7 min | 11 444 |

- **Comparaison** : la réserve préservée correspond à 1 à 5 blocs à partir de 150 m, contre 15 blocs au plus pour une Rage I. La Potion de Force ajoute 0,3 à 1,8 bloc.
- **À savoir** : la potion sert surtout quand la réserve est presque vide. Avec une réserve pleine, le gain est discret.
- Limite : ces chiffres viennent d'un calcul sur le barème, pas de parties réelles.

## Choix techniques

- `server/dexterityPotion.js` réutilise la table des effets et la transaction de la Potion de Force (`forcePotion.drinkTimed`). Débit et effet sont faits ensemble ; un envoi répété ne consomme rien de plus.
- **Correction préventive** : la Potion de Force lisait tous les effets de cette table. Elle ne lit plus que les siens, sinon la Dextérité aurait ajouté des dégâts.
- **Réserve vide** : le jeu envoie d'abord sa sauvegarde, puis le serveur recalcule la réserve avec la recharge naturelle avant d'accepter.
- **Contrôle anti-triche** : la réserve vit dans la sauvegarde du joueur, comme avant. Le jeu y déclare ses coups gratuits, et le serveur n'admet que ceux que la durée réelle d'un effet permet à la cadence maximale. Le surplus est compté comme des coups normaux et signalé dans le panel. Comme les autres contrôles de pioche, il signale sans bloquer.
- Cadence, contrôle des frappes, classement, récompenses et œufs : aucun de ces moteurs ne lit la potion (vérifié par test).
- Une seule colonne ajoutée en base (`pickaxe_charge_state.free_hits`), aucune donnée réécrite.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 390 fichiers sur 390, 3 125 tests sur 3 125 verts, 21 min 16 s (arbre `06401591d117`). Preuve réutilisée pour `develop` et pour la release, au contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52918267919), [develop](https://github.com/ReC82/Dig/actions/runs/52920975113) et [main](https://github.com/ReC82/Dig/actions/runs/52921251147), success.
- **Version réellement servie** : `1.0.0+e0ca28b` sur les deux domaines.
- **Copie de la base** : deux démarrages sur copie, 18 tables comparées identiques, contrôle d'intégrité correct, décisions appliquées une seule fois. Copies supprimées.
- **Tests ajoutés** : `test/dexterity-potion-275.test.js` (12) : échéance à la milliseconde, débit unique, second appareil, refus dans tous les sens, réserve vide, faible et rechargée, contrôle des coups déclarés, réglages, essai isolé avec comparaison de toute la base.
- **Tests existants adaptés** : `antibot`, `pickaxe-charges`, `force-potion-242` et `rage-potions-craft-228` décrivaient l'ancienne ligne de calcul ou la liste de quatre potions.
- **Navigateur** : `test/e2e/dexterity-potion-275.e2e.js` vert en 320, 390 et PC. Sur de vrais coups : 6 coups avant = 6 frappes, 20 coups pendant = 0, 5 coups après = 5, dégâts identiques. Rechargement de page, refus et réserve vide vérifiés. L'attente de 10 minutes y est avancée dans une base de test. Le parcours de la Potion de Force reste vert.
- **Non vérifié** : téléphone réel, et une potion bue par un joueur en production.

## Déploiement

- `07a98cb` → `e0ca28b`, sauvegarde vérifiée juste avant (`dig-20261231-080956-pre-deploy-e0ca28b.sqlite`).
- Après la mise en ligne : 16 tables comparées avec la sauvegarde, toutes identiques. Journal du service sans erreur, images et scripts servis.
- Retour arrière : couper le drapeau `dexterity_potion` (potions et lot en cours conservés) **avant** tout retour à une version précédente.

## Test à faire dans le jeu

1. **Collection → Diglings → Exploration** : rapporter 3 herbes (herbivore ou omnivore) et 2 insectes (carnivore ou omnivore), si tu ne les as pas déjà.
2. **Village → Atelier d'alchimie → Potions → Dextérité → Préparer** : 10 minutes.
3. **Écran Dig** : note le nombre de frappes de la pioche, puis **bouton des potions → Boire (30 s)** et mine. Le nombre ne doit plus baisser ; il peut monter de 1 toutes les 10 secondes. À la fin de la barre bleue, il baisse à nouveau.
4. Pendant l'effet, essaie de lancer une Rage ou de boire une Force : refusé, rien de perdu.

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → **Potion de Dextérité**, environ 45 secondes.

## Recette UX

Captures relues en 320, 390 et PC ; anglais, néerlandais et espagnol à 320.

- Tenus : actions visibles sans défiler dans l'atelier, aucun débordement horizontal, cinq potions sur une ligne même à 320, confirmation avant la dépense, aucun mot « bêta », illustration définitive bleue distincte des quatre autres (U13).
- Animation (U14) : apparition de la barre, contour bleu du bloc et de la réserve, dégâts en bleu clair, réduits si le téléphone demande moins d'animations.
- Corrigé pendant la relecture : l'aide du panneau des potions passait sous le menu ; elle est repliée.
- Non tenu, déjà signalé : à 320, le titre est coupé dans l'en-tête commun du village.
- File graphique : aucun placeholder.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-31-potion-de-dexterite` (nouveauté).
- Bientôt : aucune annonce, la nouveauté est active dès la livraison.
- Drapeaux : `dexterity_potion` absent → ouvert à tous ; `dexterity_trial` absent → essai gratuit pour tous. Audit après la mise en ligne : 89 lignes, une seule restreinte (exception documentée), aucune à examiner.
- API IA : 1 appel `gpt-image-2.5-sunburst`, environ 0,08 USD estimé, image gardée au premier essai. Total de décembre : 764 appels, environ 47,40 USD estimés ; crédits non épuisés.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. Le nom choisi est « Potion de Dextérité », ton nom provisoire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage

**Nettoyage fin de ticket #275** : 8 élément(s) supprimé(s) (434.0 Mo) · libre 17.66 Go → 18.08 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-275-PC7nyS (12.6 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-275/server/data/test-275.sqlite (10.0 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-275/server/data/test-275.sqlite-shm (32 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-275/server/data/test-275.sqlite-wal (0 o)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-275/server/data/test-trial-hub-269-283444.sqlite (940 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-275/server/data/test-trial-hub-269-284200.sqlite (940 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-275/server/data/test-trial-hub-269-298702.sqlite (940 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-e0ca28b (408.6 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-275 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport ; la branche est conservée.
