# #242 — Potion de Force : +5 dégâts par coup manuel pendant 30 s

Ticket : [#242 — [P2][Alchimie] Potion de Force](https://github.com/ReC82/Dig/issues/242)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous).** Version servie `2ef74c0`, depuis le 31/12/2026 à 01:11 (Bruxelles). En attente de recette.

- SHA sur `develop` et `main` : `2ef74c0b3ffd900fb20feb6c37addeee9b32ebc1`
- Branche : `feature/242-potion-force`

Déjà livré : les potions de Rage I, II et III, fabriquées à l'Atelier d'alchimie → Cette session : une quatrième potion, qui renforce les coups de pioche au lieu de lancer une Rage.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- **Fabrication** : Village → Atelier d'alchimie → Potions → Force. 4 herbes sauvages, 2 viandes sauvages, 10 minutes. Il faut avoir atteint 150 m une fois, même lors d'une saison passée.
- **Utilisation** : sur l'écran Dig, bouton des potions → « Boire (+5, 30 s) ».
- **Effet** : chaque coup manuel fait 5 dégâts de plus pendant 30 secondes. Une barre verte montre les dégâts réellement appliqués et le temps restant.
- **Sans effet** sur l'Auto-Dig, les bombes, les clés, les runes et les destructions de Rage. Une pioche émoussée fait toujours 1 dégât ; le jeu refuse alors de boire la potion, pour ne pas la gâcher.
- **Jamais deux effets à la fois** : une seconde Force, ou une Rage pendant une Force (et l'inverse), est refusée. La potion et la jauge de Rage restent intactes.

## Barème de départ (réversible)

| Réglage | Valeur | Raison |
|---|---|---|
| Dégâts ajoutés | +5 | Avec +3, un joueur à 500 m gagnait environ 0,3 bloc par potion : presque invisible |
| Durée | 30 s | Demandée par le ticket |
| Recette | 4 herbes + 2 viandes | Environ 3,5 sorties d'herbivore et 3 de carnivore |
| Préparation | 10 min | Comme la Rage I |
| Profondeur pour préparer | 150 m atteints une fois | Plus tôt, l'effet triplerait la vitesse d'un débutant |
| Limites | 3 par lot, 5 en réserve, 6 préparées par jour | Celles des potions de Rage ; la limite par jour est commune |

- **Croc retiré de la recette** proposée dans le ticket : il faut environ 5,5 sorties pour en trouver un, et la Rage II, bien plus forte, en demande déjà un.
- **Où changer** : panel → Mon village → Alchimie → « potions de Rage et de Force ».

**Simulation** (`node tools/balance/force-potion-242-sim.js`, 1 500 essais par ligne, 5 coups par seconde) — blocs gagnés en 30 secondes :

| Joueur | +3 | +5 |
|---|---|---|
| Débutant, 10 m, pioche 1 | +7,7 | +10,6 |
| 150 m, pioche 11 | +0,8 (24 %) | +1,2 (38 %) |
| 500 m, pioche 15 | +0,3 | +0,4 |
| 500 m, vétéran | +0,2 (10–12 %) | +0,4 à 0,5 (17–20 %) |
| 900 m, vétéran | +0,2 | +0,3 |

- **Classement** : à partir de 150 m, une potion donne au plus 1,8 bloc de plus (8 coups par seconde), soit 11 blocs par jour avec six potions. Les potions de Rage peuvent en donner jusqu'à 180 par jour.
- **Exception à connaître** : un ancien joueur qui recommence une saison près de la surface gagne 8 à 13 blocs par potion. C'est moins que les 15 d'une Rage I, donc je n'ai pas ajouté de condition au moment de boire.
- Limite : ces chiffres viennent d'un calcul sur le barème, pas de parties réelles.

## Choix techniques

- `server/forcePotion.js` : la valeur et l'heure de fin sont fixées par le serveur au moment de boire, dans une table en ajout seul. Débit et effet sont faits ensemble ; un envoi répété ne consomme rien de plus.
- Le bonus s'ajoute au résultat du calcul normal, il n'est jamais multiplié.
- **Anti-triche** : la limite de dégâts acceptée par le serveur monte de 5 par coup, seulement pour une période où une potion a servi (plus 2 minutes de marge pour les envois tardifs). Cadence et contrôle des frappes inchangés.
- Moteur de Rage : un seul ajout, le refus pendant une Force. Durées, jauge et récompenses inchangées.
- Fabrication, stock et limites réutilisent ceux des potions de Rage.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 382/382 fichiers, 3050/3050 tests verts en 20 min 41 s (arbre `52e63c3fa0c3`). Preuve réutilisée pour `develop` et la version livrée, au contenu identique. Une première exécution avait un échec : la nouvelle table n'était pas inscrite dans la liste relue pour la remise à zéro du compte de test (#270). Corrigé, puis suite complète relancée.
- **GitHub Actions** : succès sur [la branche](https://github.com/ReC82/Dig/actions/runs/52864945783), [`develop`](https://github.com/ReC82/Dig/actions/runs/52867893508) et [`main`](https://github.com/ReC82/Dig/actions/runs/52868211058).
- **Version servie** : `1.0.0+2ef74c0` sur les deux domaines.
- **Tests ajoutés** : `test/force-potion-242.test.js` (11) : échéance à la milliseconde, débit unique, second appareil, refus dans les deux sens sans rien perdre, profondeur, limites, anti-triche, réglages. L'essai rapide est contrôlé avec comparaison de toute la base.
- **Tests existants adaptés** : `antibot` et `rage-potions-craft-228` décrivaient l'ancienne ligne de calcul et la liste des trois potions.
- **Navigateur** : `test/e2e/force-potion-242.e2e.js` vert en 320, 390 et PC : +5 exact mesuré sur de vrais coups, rechargement de page, retour à la normale après 30 s. Le parcours des potions de Rage reste vert. L'attente de 10 minutes y est avancée dans une base de test.
- **Non vérifié** : téléphone réel, et une potion bue par un joueur en production.

## Déploiement

- Répétition sur une copie de la vraie base, e-mails et notifications coupés : deux démarrages corrects, 15 tables de joueurs identiques, deux décisions appliquées une seule fois, `quick_check` ok. Copie supprimée.
- Sauvegarde : `~/backups/dig/dig-20261231-011105-pre-deploy-2ef74c0.sqlite`.
- Après mise en ligne : 14 tables de joueurs identiques à la sauvegarde (comptes, parties, classements, potions, stocks, Rage, village…), aucune erreur au journal, page, scripts et image servis sur les deux domaines.
- Retour arrière : couper le drapeau `force_potion` (potions et lot en cours conservés) **avant** tout retour à une version précédente.

## Test à faire dans le jeu

1. **Collection → Diglings → Exploration** : rapporter 4 herbes (herbivore) et 2 viandes (carnivore), si tu ne les as pas déjà.
2. **Village → Atelier d'alchimie → Potions → Force → Préparer** : 10 minutes.
3. **Écran Dig → bouton des potions → Boire (+5, 30 s)** : les dégâts affichés montent de 5, la barre verte descend, puis tout revient à la normale.
4. Pendant l'effet, essaie de lancer une Rage : elle doit être refusée, jauge intacte.

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → **Potion de Force**, environ 40 secondes.

## Recette UX

Captures relues en 320, 390 et PC ; anglais, néerlandais et espagnol à 320.

- Tenus : action visible sans défiler, aucun débordement horizontal, quatre potions sur une ligne, règles repliées, confirmation avant la dépense, aucun mot « bêta », illustration définitive distincte des potions de Rage (U13).
- Animation (U14) : apparition de la barre, contour vert du bloc et dégâts en vert, réduits si le téléphone demande moins d'animations.
- Corrigé pendant la relecture : la ligne « Pioche » restait à l'ancienne valeur après un rechargement, et le panneau passait sous le menu à 320.
- Non tenu, déjà signalé : à 320, le titre est coupé dans l'en-tête commun du village.
- File graphique : aucun placeholder.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-31-potion-de-force` (nouveauté).
- Bientôt : aucune annonce, la nouveauté est active dès la livraison.
- Drapeaux : `force_potion` absent → ouvert à tous ; `force_trial` absent → essai gratuit pour tous. Audit refait après la mise en ligne : 84 lignes, 0 restreinte, 0 à examiner.
- API IA : 1 appel `gpt-image-2.5-sunburst`, environ 0,08 USD estimé, image gardée au premier essai. Total de décembre : 46,05 USD estimés, crédits non épuisés.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket. La potion de dextérité est un ticket séparé (#275).

## Nettoyage

**Nettoyage fin de ticket #242** : 5 élément(s) supprimé(s) (416.7 Mo) · libre 18.05 Go → 18.45 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-242-8k6Svj (13.2 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-242/server/data/test-trial-hub-269-40542.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-242/server/data/test-trial-hub-269-56478.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-242/server/data/test-trial-hub-269-69608.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-2ef74c0 (400.8 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-242 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
