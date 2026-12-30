# Ticket #227 — Graines à la récolte et Ferme

https://github.com/ReC82/Dig/issues/227 · Sessions DIGORCH des 29 et 30/12/2026

## Session du 30/12/2026 : pourquoi aucune graine, et garantie au dixième retour

**EN LIGNE — BÊTA RÉELLE (tous)**. SHA servi : **`9f67e19`**. En attente de ta recette.

Déjà livré : graine parfois rendue à la récolte, Ferme à 5 niveaux, 12,5 % de chance par expédition (#253) → Cette session : contrôle de tes vraies expéditions, et une graine garantie au plus tard au dixième retour.

Classement : **Après lancement**.

### Ce que montrent tes vraies expéditions
Lecture seule de la base réelle, le 30/12 au matin. Rien n'a été modifié ni crédité.

- **Le tirage fonctionnait, sans bug.** Pour chaque retour, le butin tiré, le registre et l'inventaire sont identiques.
- **Tu as eu de la malchance, sur un taux trop bas.** 45 retours pouvaient donner une graine : 3 attendues en moyenne, 2 trouvées. Depuis la dernière, 23 retours de suite sans graine, ce qui arrive environ une fois sur quatre ou cinq à 6,25 %.
- **Tes deux graines de blé viennent de vraies expéditions**, pas d'un test ni d'un don : un Pebbo parti aux Rives du lac, puis un Tuftik au même endroit, le 28/12.
- **Pourquoi la culture s'est arrêtée** : tes deux récoltes venaient de plantations faites avant la mise en ligne de la graine rendue. Elles n'avaient donc aucune chance de la rendre.
- **Tous ces retours étaient encore à 6,25 %.** Les 12,5 % ne valent que pour les départs faits depuis le 30/12 à 00:50.

| Lieu | Retours | Graines attendues | Trouvées |
|---|---|---|---|
| Rives du lac | 22 | 1,39 | 2 |
| Lisière des bois | 22 | 1,57 | 0 |
| Marais lumineux | 1 | 0,06 | 0 |

Ne comptent pas : 7 expéditions de Niviko dans son monde, 16 sorties de l'Opalisse d'essai, les aventures.

### Ce qui change
- **Garantie** : après neuf retours sans graine, le dixième en rapporte une, ordinaire et propre au lieu.
- **Un seul compteur par compte** : tous tes Diglings le font avancer. Une graine trouvée, même rare, le remet à zéro.
- **Ton compteur est déjà à 9 sur 10**, repris de tes retours passés. Ta prochaine expédition vers un lieu à graine ordinaire en rapportera une, sauf si un autre retour en trouve une avant.
- **Les sorties déjà parties avant cette version** comptent dans la série, mais gardent leur butin d'origine.
- **Affichage** : la fiche du lieu montre la chance totale (12,5 %) et la série en cours. Sans graine, l'écran des cultures le dit aussi.
- **Panel** (Diglings → Tests admin → « Régimes et butins naturels ») : seuil réglable, 0 pour couper, et retours, graines attendues, trouvées et garanties par lieu, sans aucun nom.

Hors garantie : aventures, monde de Niviko, sorties d'essai, et les trois lieux qui n'ont qu'une graine rare (Vallon des lucioles, Ravin des racines, Hautes terres gelées). Pousse, durée des sorties, énergie, récolte, Ferme et autres butins : inchangés.

### Barème et simulation
`node tools/balance/seed-guarantee-227-sim.js`, avec la vraie règle du jeu.

| Retours | 6,25 % (avant) | 12,5 % | 12,5 % + garantie |
|---|---|---|---|
| 1 | 6 % | 13 % | 13 % |
| 5 | 28 % | 49 % | 49 % |
| 9 | 44 % | 70 % | 70 % |
| 10 | 47 % | 73 % | 100 % |
| 20 | 72 % | 93 % | 100 % |
| 200 (graines en moyenne) | 12,5 | 25,1 | 33,6 |

*Chance d'avoir au moins une graine, en partant d'une série à zéro.*

| Récoltes de blé par jour | Ferme | 6,25 % | 12,5 % | 12,5 % + garantie |
|---|---|---|---|---|
| 1 parcelle, 1 Digling niv. 1 (3 au plus) | sans | 0,50 | 0,96 | 1,28 |
| 1 parcelle, 1 Digling niv. 1 (3 au plus) | niv. 5 | 1,30 | 2,27 | 2,76 |
| 3 parcelles, 4 Diglings niv. 5 (9 au plus) | sans | 2,26 | 4,12 | 5,36 |
| 3 parcelles, 4 Diglings niv. 5 (9 au plus) | niv. 5 | 5,88 | 8,70 | 8,92 |
| 6 parcelles, 8 Diglings niv. 10 (18 au plus) | sans | 5,29 | 8,92 | 11,19 |
| 6 parcelles, 8 Diglings niv. 10 (18 au plus) | niv. 5 | 13,58 | 17,79 | 17,89 |

**À surveiller** : avec la garantie, 100 retours donnent environ 17 graines au lieu de 12,5. Avec une Ferme au maximum et plusieurs Diglings, les parcelles sont presque toujours pleines, déjà à cause des 12,5 %. J'ai gardé tes chiffres : trop peu de données réelles pour les corriger.

### Test à faire
1. Recharge, puis Collection → Diglings → Exploration → Lisière des bois. Attendu, en bas : « Graine garantie au retour de ta prochaine expédition vers ce lieu ».
2. Envoie un Digling. À son retour (moins de 30 min), récupère le butin : une graine à planter, avec la mention « Graine garantie » si elle n'a pas été tirée.
3. Sans attendre : Paramètres → Bêta → **« Essayer la graine garantie (1 min) »**. Joué en 9 secondes : cinq Diglings, un par régime, partent deux fois ; le dixième retour rapporte la graine. Rien de réel n'est utilisé.

La graine rendue à la récolte et la Ferme restent **à essayer en vrai**, faute de graine jusqu'ici.

### Vérifications
**Vérifié automatiquement**
- **Tests locaux** : profil CRITIQUE, 364 fichiers sur 364, 2896/2896 tests verts en 19 min 41 s (arbre `3c0c904f8316`), preuve réutilisée pour develop et la version livrée. Un premier passage avait un échec (2895/2896) : la liste ordonnée des décisions du propriétaire ne contenait pas encore la nouvelle ; corrigé, puis suite complète relancée.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52687935501), [develop](https://github.com/ReC82/Dig/actions/runs/52690487686) et [main](https://github.com/ReC82/Dig/actions/runs/52690763166) : success. Le tout premier [run de la branche](https://github.com/ReC82/Dig/actions/runs/52685313984) est rouge, sur une version remplacée.
- **Version servie** : `1.0.0+9f67e19` sur les deux domaines.
- **Tests ajoutés** (`test/seed-guarantee-227.test.js`, 10) : neuf échecs puis la garantie, chaque régime et Niviko en sortie ordinaire, reprise de l'historique sans crédit, ancien départ intact, quinze retours d'un coup, renvoi et second appareil, lieux et sorties exclus, panel, chances inchangées.
- **Navigateur** (serveur de test) : parcours complet sans erreur à 320, 390 et 1280 px ; anglais, néerlandais, espagnol et italien à 320 px.
- **Copie de la base réelle** : 16 tables de joueurs identiques avant et après démarrage.

**Non vérifié** : un téléphone réel et ton propre compte.

**À observer à l'usage, sans bloquer** : le rythme réel des graines sur plusieurs jours, visible dans le panel.

**Données des joueurs** : une colonne et une table ajoutées, rien de réécrit.

### Déploiement
SHA `9f67e19b4c37ccc77f51f470b6daaf05bf00cafd` sur `develop` et `main`, en production depuis le 30/12/2026 à 06:57 (`58d5122` → `9f67e19`). Sauvegarde vérifiée avant : `dig-20261230-065750-pre-deploy-9f67e19.sqlite`. Après : journal sans erreur, base saine, 16 tables de joueurs identiques à la sauvegarde.

Drapeaux : `seeds_trial` OFF → TEST gratuit pour tous. Garantie : 0 → 10 retours, d'après ton GO du 29/12. Audit : 75 lignes, aucune restriction.

**Retour arrière** : mets « Graine garantie » à 0 dans le panel. Pour le code, redéployer `58d5122` ; les graines reçues restent acquises.

### Choix faits
- **Une graine rare remet aussi le compteur à zéro** : elle se plante, et une sortie ne rapporte jamais deux graines.
- **La graine garantie est choisie au départ**, à chances égales entre les graines ordinaires du lieu.
- **Aucun bonus** de niveau ni de sacoche sur la graine garantie.

### Recette UX, API IA, annonces
- **Recette UX** : U1 partiel (la série est en bas de la fiche du lieu, avec les graines) ; U2, U4, U12, U13, U15, U16 et U17 tenus ; U14 : la graine apparaît avec l'animation du butin.
- **API IA** : aucun appel IA.
- **Changelog joueur** : `2026-12-30-graine-garantie` (nouveauté). Pas d'annonce Bientôt : livré directement.

### Décisions demandées
Aucune décision utilisateur nécessaire.

### Reste à réaliser
Rien dans ce ticket.

### Nettoyage
Dossier de session (22,2 Mo), base de test (9,4 Mo), worktree de la version livrée (352,9 Mo) et worktree du ticket supprimés après l'envoi de ce rapport. Branche conservée.

---

# Session du 29/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`fddc267`, 29/12/2026 02:40), en attente de ta recette.**

Déjà livré : rien, premier passage sur ce ticket. Cette session : les deux lots.

Classement : **Après lancement**.

## Résultat
**Lot 1, les graines** (`9088635`)
- **À la récolte**, tu récupères parfois la graine plantée, en plus de ta récolte : 60 % pour une plante ordinaire, 45 % pour une rare (lampiole, racine dorée, airelle). La chance est affichée avant de planter et sur la culture.
- **En expédition**, tous tes Diglings peuvent trouver les graines du lieu, même les carnivores : 6,25 % par sortie, +0,25 point par niveau, donc 8,5 % au niveau 10. Un seul tirage par sortie ; les autres trouvailles suivent toujours le régime.
- **Sans graine**, le jeu indique quels lieux en donnent, et avec quelle chance.

**Lot 2, la Ferme** (`fddc267`)
- **Nouveau bâtiment 2×2**, rayon Cultures, avec sa propre image. Coût : 4 000 pièces, 25 pierres, 10 argiles.
- **Cinq niveaux, +5 points chacun** : 65 % au niveau 1, 85 % au niveau 5 (70 % pour une plante rare).
- **L'écran montre, plante par plante**, la chance actuelle et celle du niveau suivant, le coût, la durée et la règle de calcul (ⓘ).
- Elle ne produit aucune graine et ne change ni la récolte, ni l'eau, ni la durée. L'ancienne parcelle décorative (#218) reste retirée.

La chance est fixée quand tu plantes : construire ou améliorer la Ferme ensuite ne change pas une culture en cours.

## Test à faire en jeu (1 min)
1. Recharge le jeu, puis Village → Bâtiments → Cultures → Ferme → **Essayer la Ferme (1 min)**.
2. Construis, améliore, plante, récolte. Attendu : 60 %, puis 65 %, puis 70 %, et une graine à replanter.
3. En vrai : ouvre une parcelle libre. Attendu : « 🌱 60 % » à côté de chaque graine.

## Vérifications
**Vérifié automatiquement**
- **Tests locaux** : profil CRITIQUE. Lot 1 : 335 fichiers sur 335, 2621/2621 verts en 18 min 32 s (arbre `4b7cd9203bcb`). Lot 2 : 336 fichiers sur 336, 2628/2628 verts en 18 min 14 s (arbre `c3c484d65ab1`). Preuves réutilisées pour develop et les versions livrées, au contenu identique.
- **GitHub Actions** : 
  - Lot 1 : branche https://github.com/ReC82/Dig/actions/runs/52421637058, develop https://github.com/ReC82/Dig/actions/runs/52424257171, main https://github.com/ReC82/Dig/actions/runs/52424717045 : success.
  - Lot 2 : branche https://github.com/ReC82/Dig/actions/runs/52423215911, develop https://github.com/ReC82/Dig/actions/runs/52426683707 : success ; main https://github.com/ReC82/Dig/actions/runs/52427010935 : success
- **Version servie** : `1.0.0+fddc267` sur les deux domaines ; image de la Ferme servie.
- **Règles** (`test/seeds-227.test.js`, `test/farm-227.test.js`) : zéro ou une graine selon un tirage imposé, renvoi et second appareil sans second tirage, chance figée, chaque régime et Niviko, plafonds, chaque niveau de Ferme, fin de chantier à la milliseconde près, drapeau fermé.
- **Navigateur** (serveur de test) : 31 contrôles sur les graines et 36 sur la Ferme, sans erreur. 320, 390 et 1280 px, quatre langues, italien pour la page Bâtiments.
- **Copie de la base réelle** : démarrage sain pour chaque lot, 16 tables de joueurs identiques avant et après. Même contrôle sur la production après chaque déploiement.

**Recette accélérée** : l'essai de la Ferme et celui des cultures durent environ 25 s. Mêmes coûts, durées et chances que le vrai jeu, temps divisé par 720. La graine y est assurée, pour ne pas te faire dépendre du hasard ; la vraie chance est écrite à côté. Données isolées.

**À observer à l'usage, sans bloquer** : le rythme réel des graines sur plusieurs jours.

**Non vérifié** : un téléphone réel et ton propre compte.

**Données des joueurs** : deux colonnes ajoutées aux cultures, rien de réécrit. Une culture plantée avant cette version ne fait pas de tirage : elle garde les règles de sa plantation.

## Valeurs choisies

| Niveau | Chance (ordinaire / rare) | Pièces | Matériaux | Durée |
|---|---|---|---|---|
| Sans Ferme | 60 % / 45 % | — | — | — |
| 1 | 65 % / 50 % | 4 000 | 25 pierres, 10 argiles | immédiat |
| 2 | 70 % / 55 % | 20 000 | 15 argiles, 10 grès | 30 min |
| 3 | 75 % / 60 % | 60 000 | 15 grès, 15 granites | 1 h |
| 4 | 80 % / 65 % | 150 000 | 20 granites, 15 fers | 2 h |
| 5 | 85 % / 70 % | 350 000 | 20 fers, 5 ors | 4 h |

Pièces et durées sont celles de l'Incubateur. Aucune graine, récolte, bois, gemme ni fragment n'est demandé.

**Simulation sur 60 jours** (blé, 3 passages par jour, `tools/balance/farm-227-sim.js`) :

| Profil | Avant | Sans Ferme | Ferme 1 | Ferme 5 |
|---|---|---|---|---|
| Récoltes par graine | 1 | 2,5 | 2,9 | 6,7 |
| 1 parcelle, 1 Digling niv. 1 (récoltes/jour, sur 3) | 0,20 | 0,51 | 0,59 | 1,27 |
| 3 parcelles, 4 Diglings niv. 5 (sur 9) | 0,91 | 2,25 | 2,60 | 5,83 |
| 6 parcelles, 8 Diglings niv. 10 (sur 18) | 2,13 | 5,26 | 5,97 | 13,66 |

La boucle tient plus longtemps sans jamais devenir autonome : une graine finit par se perdre, et une expédition relance la culture. Avec un seul Digling, les parcelles restent souvent vides, même avec la Ferme au maximum.

**Pour changer ces valeurs** : chance de base et plafond par plante dans 🏡 Mon village → 🌱 Cultures ; bonus, coûts et durées de la Ferme dans 🏡 Mon village → Niveaux & forge ; bonus de niveau des Diglings au même endroit. Une culture ou une sortie déjà lancée garde sa règle.

## Déploiement
Deux livraisons : `9088635` (02:23), puis `fddc267` (02:40), sur `develop` et `main`. Sauvegardes vérifiées : `dig-20261229-022334-pre-deploy-9088635.sqlite` et `dig-20261229-024052-pre-deploy-fddc267.sqlite`.

Drapeaux : `farm` OFF → bêta réelle pour tous, `farm_trial` OFF → test gratuit pour tous, d'après ton GO du 28/12. Un OFF dans le panel est respecté : plus de construction ni de bonus pour les nouvelles plantations, fermes et niveaux gardés.

**Pour revenir en arrière** : mets d'abord `farm` sur OFF dans le panel ; pour le code, `9088635` retire la Ferme et `365f952` retire les deux lots. Les fermes posées et les graines restent en base.

## Recette UX
- **Tenus** : U2, U4, U12, U13 (image de la Ferme), U15, U16, U17.
- **Partiel** : U1. Les chances sont visibles tout de suite, mais à 320 px le bouton d'amélioration demande de défiler.
- **U14** : la graine retrouvée apparaît avec l'animation des récoltes, coupée si l'appareil réduit les animations.
- **Corrigés avant livraison** : nom de la Ferme coupé à 320 px, noms néerlandais coupés au milieu d'un mot.

## API IA
Un appel, une image (`farm-1`, gpt-image-2.5-sunburst), 0,08 USD, gardée au premier essai. Le lot d'images du village (#149) a atteint son plafond de 3 USD : comme pour #213 et #214, j'ai ouvert un lot séparé pour ce ticket (`village-227.jsonl`). Total estimé de décembre : 37,61 USD.

## Changelog joueur
`2026-12-29-graines-recolte` et `2026-12-29-ferme` (nouveautés). Point « jamais consulté » ajouté sur la Ferme. Pas d'annonce Bientôt : livré directement.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien dans ce ticket. Les expéditions ordinaires de Niviko arrivent avec #229 ; la règle des graines l'accepte déjà.

## Nettoyage
Dossier de session (12,8 Mo), bases de test (8,7 Mo chacune), les deux worktrees du ticket et celui de la version livrée supprimés après l'envoi de ce rapport. Branches conservées.
