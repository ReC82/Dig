# #241 — Verger magique : un arbre et un buisson permanents

Ticket : [#241 — [P2][Agriculture] Verger magique](https://github.com/ReC82/Dig/issues/241)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous).** Version servie `6061a77`, depuis le 30/12/2026 à 23:16 (Bruxelles). En attente de recette.

- SHA sur `develop` et `main` : `6061a77dda43ab83f3b93e4b5a46760f72060a01`
- Branche : `feature/241-verger`

Déjà livré : cultures annuelles, puits, Ferme, engrais, six plantes magiques → Cette session : un verger permanent, avec des graines que l'on ne trouve qu'en minant.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- **Graines** : chaque bloc ordinaire fini à la main, dès 50 m, a une petite chance de donner une graine d'arbre ou de buisson. Rien d'autre n'en donne : ni expédition, ni boutique, ni Auto-Dig, bombe, rune, Rage ou bloc légendaire.
- **Découverte** : la première graine de chaque espèce ouvre une fenêtre illustrée, avec un bouton vers la préparation du terrain. Les suivantes ajoutent seulement une ligne au journal.
- **Terrain** : une parcelle libre, ou un champ vide, devient un verger. On le prépare, puis il attend une graine.
- **Plante permanente** : elle demande de l'eau pour grandir, plus jamais ensuite. Elle redonne des fruits après chaque récolte. Mûrs, ils attendent sans limite de temps, et un seul lot pousse à la fois.
- **Fruits utiles** : la nébélique donne de l'engrais au Composteur, le fruit d'éclat remplace les gemmes des catalyseurs à l'Atelier d'alchimie. Les recettes existantes ne changent pas.
- **Retrait** : volontaire et confirmé. La plante est perdue, le terrain reste au joueur.

## Barème de départ (réversible)

| | Nébélis (buisson) | Éclatier (arbre) |
|---|---|---|
| Part des graines trouvées | 60 % | 40 % |
| Eau, une seule fois | 1 seau | 2 seaux |
| Croissance | 6 h | 12 h |
| Entre deux récoltes | 4 h | 8 h |
| Récolte | 1 ou 2 nébéliques | 1 ou 2 fruits d'éclat |
| Usage | 3 + 1 herbes → 2 engrais, 20 min | 2 + 2 charbons → catalyseur I (6 + 6 pour le II, 12 + 12 pour le III) |

- **Terrain** : 250 pièces et 5 terre meuble, 30 minutes. Une dépense d'entrée légère, la rareté venant de la graine.
- **Chance de graine** : 0,2 % par bloc, la valeur proposée dans le ticket.
- **Ajout de ma part** : la toute première graine d'un compte arrive au plus tard au 500ᵉ bloc éligible, une seule fois. Sans elle, un joueur peu actif pourrait attendre des mois. Le ticket ne la demandait pas ; `0` la désactive.
- **Engrais** : un seul, pendant la croissance de départ, jamais sur les fruits.
- **Où changer** : panel → Mon village → Cultures → 🌳 Verger. Recettes : cartes Composteur et Alchimie.

**Simulation** (`node tools/balance/orchard-241-sim.js`, 4 000 joueurs simulés sur 26 semaines, garantie comprise) :

| Blocs éligibles par semaine | Première graine (médiane) | Graines en 12 semaines | Les deux espèces en 12 semaines |
|---|---|---|---|
| 50 | 6,9 semaines | 1,6 | 23 % |
| 100 | 3,5 semaines | 2,8 | 56 % |
| 230 | 1,5 semaine | 6,0 | 89 % |
| 800 | moins d'une demi-semaine | 19,5 | 100 % |

- Avec deux visites par jour, un Nébélis donne environ 2 engrais par jour et un Éclatier environ 15 minutes de catalyseur.
- Limite : ce sont des calculs sur le barème. Les joueurs actuels finissent souvent entre 50 et 230 blocs manuels par semaine ; le rythme réel est à observer.

## Choix techniques

- Module `server/orchard.js`, trois tables de joueur et une table de réglages, en ajout seul. Durées, eau et rendement sont figés à la plantation.
- Les graines ont leur propre compteur de blocs : aucun autre tirage (œufs, sceaux, coffres) n'est lu ni modifié. Aucun rattrapage sur les blocs déjà minés.
- Une parcelle de verger reste réservée même si la fonction est coupée : rien ne peut être construit ou semé dessus.
- Les fruits sont déjà classés comme végétaux pour un futur nourrissage, sans effet aujourd'hui.
- **Non inclus** : notification sur téléphone quand les fruits sont mûrs, points de mission ou de confrérie pour ces récoltes, vergers visibles chez un ami.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 380/380 fichiers, 3032/3032 tests verts en 21 min 34 s (arbre `189a68b8e617`). Preuve réutilisée pour `develop` et la version livrée, au contenu identique. Une première exécution avait un échec, corrigé avant celle-ci (voir GitHub Actions).
- **GitHub Actions** : succès sur [la branche](https://github.com/ReC82/Dig/actions/runs/52850351686), [`develop`](https://github.com/ReC82/Dig/actions/runs/52850355639) et [`main`](https://github.com/ReC82/Dig/actions/runs/52851203960). Un commit intermédiaire (`f4424db`) était [rouge](https://github.com/ReC82/Dig/actions/runs/52845499569) : deux tableaux du panel partageaient le même cadre défilant (`admin-domains-162`). Corrigé dans `6bf3be5`.
- **Version servie** : `1.0.0+6061a77` sur les deux domaines.
- **Tests ajoutés** : `test/orchard-241.test.js` (13) : chance exacte, sources refusées, garantie unique, doublons, échéances à la milliseconde, longue absence, deux appareils, parcelle occupée, retrait, recettes. L'essai rapide est contrôlé avec comparaison de toute la base.
- **Navigateur** : `test/e2e/orchard-241.e2e.js`, 57 contrôles verts en 320, 390 et PC, en cinq langues. Les graines et les temps d'attente y sont posés directement dans une base de test.
- **Panel** : lecture et enregistrement de la carte Verger vérifiés dans le navigateur.
- **Non vérifié** : téléphone réel, et une vraie graine trouvée en minant en production.

## Déploiement

- Répétition sur une copie de la vraie base : démarrage correct, douze tables de joueurs identiques, deux décisions appliquées une seule fois, `quick_check` ok. Copie supprimée.
- Sauvegarde : `~/backups/dig/dig-20261230-231609-pre-deploy-6061a77.sqlite`.
- Après mise en ligne : ces douze tables sont identiques à la sauvegarde (comptes, parties, classements, saisons, cultures, stocks, bâtiments, parcelles, œufs…), aucune erreur au journal, pages et images servies sur les deux domaines.
- Retour arrière : couper le drapeau `orchard` (arbres et parcelles conservés). Ne pas revenir à la version précédente `a80af63` seule : elle ignore les vergers et laisserait construire dessus.

## Test à faire dans le jeu

1. **Mine** : mine à la main des blocs ordinaires sous 50 m. La première graine peut prendre plusieurs centaines de blocs ; elle ouvre une fenêtre « Tu as découvert une graine… ».
2. **Village → une parcelle libre → 🌳 Préparer un verger** : 250 pièces, 5 terre meuble, 30 minutes. Possible dès maintenant, même sans graine.
3. Plante la graine, puis arrose : 1 seau pour le Nébélis (6 h), 2 pour l'Éclatier (12 h).
4. Récolte quand le panier apparaît sur la carte. La plante doit rester en place et refaire des fruits.
5. **Composteur** (Nébélique) ou **Atelier d'alchimie → Du verger** (Fruit d'éclat).

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → **Verger**, un peu plus d'une minute, deux récoltes comprises.

## Recette UX

Captures relues en 320, 390 et PC ; fiche du verger relue aussi en anglais, néerlandais, espagnol et italien à 320.

- Tenus : action principale visible, aucun débordement horizontal, règles repliées sous « Comment ça marche ? », rien de débité avant confirmation, aucun mot « bêta », illustrations définitives (U13).
- Animation (U14) : rebond de la parcelle après une action et apparition du fruit récolté, coupés si le téléphone demande moins d'animations.
- Non tenu, déjà signalé : à 320, le titre est coupé dans l'en-tête commun du village.
- File graphique : aucun placeholder.

## Noms

Éclatier / Glintwood / Glinsterboom / Destellero / Scintillero, et Nébélis (Nebelis hors du français). La recherche web n'a trouvé aucun jeu ni marque portant « Nebelis », « Éclatier » ou « Glintwood » ; elle reste sommaire, et les noms néerlandais, espagnol et italien n'ont pas été recherchés. Le ticket demandait des noms localisés pour l'arbre.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-31-verger-magique` (nouveauté, majeure).
- Bientôt : aucune annonce, la nouveauté est active dès la livraison.
- Drapeaux : `orchard` absent → ouvert à tous ; `orchard_trial` absent → essai gratuit pour tous. Audit strict refait après la mise en ligne : 82 lignes, 0 restreinte, 0 à examiner.
- API IA : 11 appels `gpt-image-2.5-sunburst`, environ 0,90 USD estimé, 11 images gardées au premier essai. Le lot a son propre plafond de 3 USD, comme les précédents. Total de décembre : 45,96 USD estimés, crédits non épuisés.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage

**Nettoyage fin de ticket #241** : 4 élément(s) supprimé(s) (480.8 Mo) · libre 18.06 Go → 18.52 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-241-IB8sy9 (78.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-241/server/data/test-trial-hub-269-4183269.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-241/server/data/test-trial-hub-269-7559.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-6061a77 (400.6 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-241 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
