# Ticket #228 — Potions de Rage à l'Atelier d'alchimie

https://github.com/ReC82/Dig/issues/228 · Session DIGORCH du 29/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`83636b7`, 29/12/2026 03:38), en attente de ta recette.**

Déjà livré avant ce ticket : la Rage naturelle, l'atelier avec ses catalyseurs, et les potions en essai gratuit. Cette session : les vraies potions se fabriquent, et les carnivores rapportent des crocs et des cornes.

Classement : **Après lancement**.

## Résultat
**Butin des carnivores**
- Les Diglings carnivores généralistes trouvent des **crocs** (peu communs) et des **cornes** (rares) à la Lisière des bois. Deux lieux d'aventure en donnent plus souvent : la forêt des brumes (crocs) et les hautes terres (cornes).
- Le nombre de trouvailles par sortie ne change pas : les nouvelles entrées partagent les mêmes tirages. Une sortie rapporte donc un peu moins de viande (0,79 → 0,66 en moyenne), d'insectes, de cuir et de soie.
- Rien ne change pour les autres régimes, le bois garanti et les graines.

**Potions de Rage I, II et III**
- L'Atelier d'alchimie a deux onglets : Catalyseurs et Potions de Rage. Les catalyseurs n'ont pas changé.
- Un lot à la fois, payé au lancement, à récupérer ensuite dans l'atelier. La potion se boit sur l'écran Dig, avec les effets déjà validés : 45, 60 et 90 s.
- S'il manque une ressource, l'écran dit quels Diglings l'apportent et dans quels lieux, ou que la plante se cultive.
- Les potions ne s'achètent pas, ne se vendent pas et ne demandent aucune ressource vendue en boutique. Le panel refuse aussi les pièces, les gemmes, les graines et les matériaux de la mine.
- Règles inchangées : les blocs d'une potion comptent au classement et ne donnent jamais d'œuf fossile.

**Effet de l'ouverture à connaître** : les potions de palier déjà prévues (100, 250 et 500 m) sont maintenant remises aux joueurs qui ont atteint ces profondeurs, une fois par compte. L'ancienne mine d'essai des potions se ferme, puisque les vraies sont ouvertes.

## Test à faire en jeu (1 min)
1. Recharge le jeu, puis Village → Atelier d'alchimie → **Potions de Rage** → **Essayer les potions (1 min)**.
2. Prépare et récupère les trois potions. Attendu : I, II puis III, avec leurs ingrédients et leur durée d'effet.
3. En vrai, si tu as 6 baies et 6 herbes : prépare une potion I, récupère-la 10 minutes plus tard quand tu repasses, puis bois-la sur l'écran Dig.

## Vérifications
**Vérifié automatiquement**
- **Tests locaux** : profil CRITIQUE, 337 fichiers sur 337, 2640/2640 verts en 17 min 08 s (arbre `0b6536f172f2`). Preuve réutilisée pour develop et la version livrée, au contenu identique. Une première suite avait 3 échecs : deux listes de contrôle à compléter pour ce ticket, et un test instable décrit plus bas. Corrigés avant la suite finale.
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/52432003333 : success ; develop https://github.com/ReC82/Dig/actions/runs/52434289649 : success ; main https://github.com/ReC82/Dig/actions/runs/52434593254 : success.
- **Version servie** : `1.0.0+83636b7` sur les deux domaines ; image du croc servie.
- **Règles** (`test/rage-potions-craft-228.test.js`, 12 tests) : butin par régime et par lieu, débit et récupération uniques, renvoi et second appareil, attente à la milliseconde près, retour hors ligne, plafonds et minuit à Bruxelles, durée des trois effets, drapeau fermé, changement de saison, refus du panel, catalyseurs identiques.
- **Navigateur** (serveur de test) : 37 contrôles sans erreur sur 320, 390 et 1280 px, en quatre langues, panel compris.
- **Copie de la base réelle** : deux démarrages sains, 24 tables de joueurs identiques, chaque décision appliquée une seule fois. Même contrôle sur la production après le déploiement.

**Recette accélérée** : l'essai des potions dure 12 à 14 s, joué en entier par la session. Mêmes recettes et durées que le vrai jeu, temps divisé par 720 (3 s au moins par potion). Données isolées. Il ne fait pas boire la potion.

**À observer à l'usage, sans bloquer** : la rareté réelle des crocs et des cornes, et le nombre de potions bues par jour.

**Non vérifié** : un téléphone réel et ton propre compte.

**Données des joueurs** : deux tables ajoutées, rien de réécrit. Les potions gagnées avant l'essai gratuit ont été conservées et sont de nouveau utilisables.

## Valeurs choisies

| Potion | Effet | Recette | Préparation | Sorties nécessaires (moyenne) |
|---|---|---|---|---|
| I | 45 s, 15 blocs au plus | 6 baies, 6 herbes | 10 min | 7 |
| II | 60 s, 20 blocs au plus | 4 baies, 6 herbes, 2 viandes, 1 croc | 20 min | 14 |
| III | 90 s, 30 blocs au plus | 8 herbes, 4 viandes, 1 corne, 3 blés | 40 min | 23, plus une récolte de blé |

Une sortie dure 30 min. La potion I se fait avec un herbivore ou un omnivore, sans carnivore ni culture.

**Limites** : 3 potions par lot, 5 possédées par sorte, 6 lancées par jour. Une potion de palier n'est jamais refusée.

**Simulation sur 40 jours** (`tools/balance/rage-potions-228-sim.js`), en potions par jour :

| Profil | I | II | III | Blocs gagnés par jour, au plus |
|---|---|---|---|---|
| Débutant : 1 herbivore, 3 passages | 0,5 | 0 | 0 | 8 |
| Régulier : 2 herbivores, 1 carnivore, 4 passages, 1 blé | 0,5 | 0,7 | 0,2 | 28 |
| Assidu : 8 Diglings, 8 passages, 3 blés | 0 | 3,0 | 2,2 | 127 |
| Extrême : 16 Diglings, 24 passages, 6 blés | 0 | 0,1 | 5,9 | 179 |

Le plafond absolu est de 180 blocs fabriqués par jour. Une réserve pleine représente 325 blocs, soit 16 min de Rage. Ces blocs comptent au classement : c'est la raison des limites.

**Pour changer ces valeurs** : panel → 🏡 Mon village → ⚗️ Alchimie → « Potions de Rage » (recettes, minutes, limites, pause par potion). Les crocs et les cornes se règlent dans les tables de trouvailles des expéditions. Un lot lancé garde son coût et sa durée.

## Déploiement
`83636b7` à 03:38, sur `develop` et `main`. Sauvegarde vérifiée : `dig-20261229-033808-pre-deploy-83636b7.sqlite`.

Drapeaux : `rage_potions` test gratuit → bêta réelle pour tous, `potion_trial` OFF → test gratuit pour tous, d'après ton GO du 28/12. Un OFF dans le panel est respecté.

**Pour revenir en arrière** : mets `rage_potions` sur OFF dans le panel. Fabrication et utilisation s'arrêtent, lots et potions sont gardés. Pour le code : `fddc267`, après ce OFF.

## Recette UX
- **Tenus** : U1 (bouton visible sans défiler à 320 × 640, dans les quatre langues), U2, U4, U12, U13 (images du croc et de la corne), U15, U16, U17.
- **U14** : la potion récupérée apparaît avec une courte animation, coupée si l'appareil réduit les animations.
- **Corrigé avant livraison** : à 320 px, le bouton passait sous l'écran. La grande image de l'atelier laisse la place aux produits, sur les deux onglets.
- **Partiel** : à 320 px, le titre « Atelier d'alchimie » est abrégé dans l'en-tête, comme pour les autres bâtiments au nom long.

## API IA
Deux appels, deux images (croc et corne, gpt-image-2.5-sunburst), 0,16 USD, gardées au premier essai. Total estimé de décembre : 37,77 USD.

## Changelog joueur
`2026-12-29-potions-rage-atelier` et `2026-12-29-crocs-et-cornes` (nouveautés). Point « jamais consulté » ajouté sur l'onglet des potions. Pas d'annonce Bientôt : livré directement.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien dans ce ticket. Repéré en passant :
- Deux tests échouaient au hasard depuis #227, quand une graine sortait : la boucle des cultures (#171, 5 fois sur 8 sur `develop`) et les expéditions (#170, environ une fois sur vingt). Corrigés ici : le tirage est fixé dans ces deux cas. Le jeu n'était pas en cause.
- Les messages d'erreur de la Maroquinerie (#213) ne sont pas traduits dans le jeu. Non corrigé.

## Nettoyage
Dossier de session (16,7 Mo, bases de test comprises), worktree du ticket et worktree de la version livrée (335 Mo) supprimés après l'envoi de ce rapport. Branche conservée.
