# Ticket #225 — [P2][Diglings] Bestiaire complet, une espèce par type et par rareté (lots 1 à 4, complet)

https://github.com/ReC82/Dig/issues/225 · Sessions DIGORCH des 28 et 29/12/2026

## Lot 4, le dernier — session du 29/12/2026 (nuit)

### État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `ea92dd5`. L'essai rapide reste en **TEST GRATUIT (tous)**. Classement : après lancement.

Déjà livré : 39 cases du bestiaire sur 45 → Cette session : **45 sur 45**, avec six nouvelles espèces épiques. Toutes les espèces demandées par le ticket existent et ont une source.

### Test à faire en jeu (1 min)
1. Recharge le jeu → **Collection → Inventaire → Objets spéciaux → « Œufs cachés »** : 24 œufs, dont six épiques à partir de 350 m.
2. **Collection → Diglings → Bestiaire → « Rechercher et filtrer »** → rareté « Épique » : les six nouvelles silhouettes, nom secret avant l'éclosion.

L'essai « Essayer un œuf caché (1 min) » n'a pas changé : inutile de le refaire s'il a déjà été validé.

### Les six espèces
| Digling | Type | Rareté | Régime | Dès |
|---|---|---|---|---|
| **Mossaro**, loup de mousse | Nature | Épique | **Carnivore généraliste** | 350 m |
| **Loambo**, coati de terre cuite | Terre | Épique | Omnivore | 400 m |
| **Tidalo**, tortue à récif | Eau | Épique | Omnivore | 400 m |
| **Tuskino**, morse aux défenses de glace | Glace | Épique | Piscivore | 450 m |
| **Nimbato**, pélican à nuage | Air | Épique | Piscivore | 500 m |
| **Joltelo**, cerf aux bois d'éclair | Foudre | Épique | Herbivore | 600 m |

- **Chances** : 0,1 % par bloc, garanti au 2 000e bloc éligible, comme prévu au lot 1. Mêmes blocs, mêmes exclusions, un œuf par espèce et par compte. Réglables dans le panel (🥚 Diglings → 🌱 Premier œuf & types).
- **Incubation** : 24 h et 24 charbons, avec un soin toutes les 12 h (réglable dans la fiche de l'espèce).
- **Profondeurs** : entre 350 et 600 m, car les meilleurs joueurs ont fini leurs dernières semaines entre 439 et 880 m.
- **Rythme** (simulation de 400 joueurs, 150 blocs à la main par semaine, profondeur supposée atteinte) : le premier épique après environ six semaines en moyenne, 4 sur 6 en six mois, presque tous en un an.
- **Statistiques** : entre 167 et 171 points au total, sous la moyenne des légendaires.
- **Noms** : inventés, identiques dans toutes les langues. Une recherche web par nom, sans collision trouvée ; ce n'est pas une recherche de marque déposée. « Ampero », envisagé pour le cerf, a été écarté : c'est une marque de matériel de guitare.

![Les six Diglings et leurs œufs](img/2026-12-29_ticket-225-lot4.jpg)

### Couverture : 45 cases sur 45
Les neuf types ont au moins une espèce commune, peu commune, rare, épique et légendaire.

**Une limite à connaître** : la case Cristal épique ne tient que par l'espèce de Noël, Niviko, et son œuf n'est distribué que jusqu'au 31/12. Le panel la compte comme remplie, mais on ne pourra plus l'obtenir ensuite hors événement. Un épique Cristal permanent demanderait une septième espèce, au-delà des six par lot prévues par le ticket (question ci-dessous).

Les légendaires restent les fossiles en édition limitée : quotas et tirage inchangés.

### Validation
- **Tests locaux** : profil CRITIQUE, 333/333 fichiers, **2 606/2 606 verts**, 18 min 14 s (arbre `6948fcaa6c5d`). Preuve réutilisée pour `develop` et la mise en ligne, arbre identique.
- **GitHub Actions** : branche, success (https://github.com/ReC82/Dig/actions/runs/52412226855) ; `develop` au SHA livré, success (https://github.com/ReC82/Dig/actions/runs/52414892529) ; `main`, success (https://github.com/ReC82/Dig/actions/runs/52415271128).
- **Version servie** : `1.0.0+ea92dd5` sur les deux adresses.
- **Nouveau test** : aucun épique avant 350 m, garantie exacte au 2 000e bloc réellement tiré, nom secret. Précision : quand une sauvegarde donne un œuf, les blocs suivants de cette même sauvegarde ne sont pas comptés (comportement en place depuis le lot 1, quelques blocs au plus en jeu normal).
- **Parcours navigateur** : 79 contrôles sur 79, en 320 (FR, ES), 390 (NL), PC (EN), et panel en 390 et PC.
- **Recette rapide** : l'essai de l'œuf caché, rejoué dans ce parcours (moins de 90 s). Il fait trouver Delvo (lot 1) ; le mécanisme est le même pour les nouvelles espèces.
- **À observer à l'usage, sans bloquer** : un premier vrai œuf épique et son éclosion de 24 h.
- **Non testé** : téléphone réel.

### Déploiement
- Mise en ligne le 29/12 à 01:15. Sauvegarde vérifiée : `dig-20261229-011513-pre-deploy-ea92dd5.sqlite`.
- **Données** : comptes, sauvegardes, classements, saisons, œufs, Diglings, incubations, expéditions et inventaires identiques avant et après sur la copie. Même comparaison sur la base réelle après la mise en ligne : identiques aussi. Seules les six espèces, leurs éditions et leurs images s'ajoutent.
- **Couverture sur la copie de production** : 45 / 45.
- **Retour arrière** : `b348fc7`, démarré sur la copie déjà migrée, données inchangées. En cas de souci, l'interrupteur du panel suffit.
- Branche : `feature/225-bestiaire-complet`.

### Recette UX (captures relues : 320 FR et ES, 390 NL ; PC et panel contrôlés automatiquement)
- **Tenus** : quatre langues, aucun défilement horizontal, boutons d'au moins 44 px, illustrations définitives (U13), découverte volontaire (U14), essai court (U17). Aucun visuel provisoire.
- **Réserve** : la carte passe de 435 à **524 px** de haut avec 24 œufs. À 320 px, il faut défiler pour la voir en entier et pour atteindre l'essai.

### API IA
12 appels `gpt-image-2.5-sunburst`, 12 images gardées (6 Diglings, 6 œufs), aucune refaite : **0,94 USD** estimés. Provenance dans `art/creatures/<espèce>/provenance.json`.

### Changelog, Bientôt, drapeaux
- Changelog : `2026-12-29-oeufs-caches-lot-4` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien, le lot est livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : aucun changement ; audit : 0 restriction, 0 à examiner.

### Question facultative (ne bloque rien)
1. Ajouter un Digling **épique Cristal permanent**, pour que cette case reste accessible après Noël ? Recommandation : oui, un seul Digling de plus sous les blocs ordinaires, mêmes chances.

### Reste à faire
Rien dans le ticket, sauf réponse positive à la question. Hors ticket : trois fichiers de tests de calendrier échoueront le 1er janvier (détail au lot 3), ticket court proposé ; retrait des Opalisse d'essai (#230) ; accès direct au bestiaire (#220).

### Stockage
**Nettoyage fin de ticket #225** : 2 élément(s) supprimé(s) (356.9 Mo) · libre 20.32 Go → 20.67 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-225-6kpIE2 (23.9 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-ea92dd5 (333.1 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-225 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- supprimés aussi : copies de la base et worktree de retour arrière ; worktree `ticket-225` retiré après intégration

---

## Lot 3 — session du 29/12/2026 (nuit)

### État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `b348fc7`. L'essai rapide reste en **TEST GRATUIT (tous)**. Classement : après lancement.

Déjà livré : 34 cases du bestiaire sur 45 → Cette session : **39 sur 45**, avec cinq nouvelles espèces rares trouvables. Il reste **6 cases**, toutes épiques, en un dernier lot.

### Test à faire en jeu (1 min)
1. Recharge le jeu → **Collection → Inventaire → Objets spéciaux → « Œufs cachés »** : 18 œufs, neuf peu communs et neuf rares.
2. **Collection → Diglings → Bestiaire → « Rechercher et filtrer »** → rareté « Rare » : neuf silhouettes, une par type, nom secret avant l'éclosion.

L'essai « Essayer un œuf caché (1 min) » n'a pas changé : inutile de le refaire s'il a déjà été validé.

### Les cinq espèces
| Digling | Type | Rareté | Régime | Dès |
|---|---|---|---|---|
| **Dustik**, oryctérope | Terre | Rare | Insectivore | 250 m |
| **Kindlo**, dromadaire à bosse de braise | Feu | Rare | Herbivore | 300 m |
| **Swirlo**, grue à huppe en spirale | Air | Rare | Omnivore | 300 m |
| **Berglo**, ourson polaire | Glace | Rare | **Carnivore généraliste** | 350 m |
| **Boltaro**, guépard d'orage | Foudre | Rare | **Carnivore généraliste** | 400 m |

- **Chances inchangées** : rare 0,3 % par bloc, garanti au 600e. Mêmes blocs, mêmes exclusions, un œuf par espèce et par compte.
- **Incubation** : 18 h et 18 charbons, comme les autres rares (réglable dans la fiche de l'espèce).
- **Rythme** (simulation de 400 joueurs, 150 blocs à la main par semaine, profondeur supposée atteinte) : environ 2 rares sur 9 en quatre semaines, 6 en douze semaines, tous en six mois.
- **Noms** : inventés, identiques dans toutes les langues. Une recherche web par nom, sans collision trouvée ; ce n'est pas une recherche de marque déposée.

![Les cinq Diglings et leurs œufs](img/2026-12-29_ticket-225-lot3.jpg)

### Couverture : 39 cases sur 45
| Type | Commun | Peu commun | Rare | Épique | Légendaire |
|---|---|---|---|---|---|
| Roche | ✅ | ✅ | ✅ | ✅ | ✅ |
| Feu | ✅ | ✅ | ✅ **Kindlo** | ✅ | ✅ |
| Nature | ✅ | ✅ | ✅ | à créer | ✅ |
| Eau | ✅ | ✅ | ✅ | à créer | ✅ |
| Cristal | ✅ | ✅ | ✅ | ✅ (événements) | ✅ |
| Terre | ✅ | ✅ | ✅ **Dustik** | à créer | ✅ |
| Glace | ✅ | ✅ | ✅ **Berglo** | à créer | ✅ |
| Foudre | ✅ | ✅ | ✅ **Boltaro** | à créer | ✅ |
| Air | ✅ | ✅ | ✅ **Swirlo** | à créer | ✅ |

Suite : **lot 4**, épique Nature, Eau, Terre, Glace, Foudre, Air. Aucune décision nécessaire.

### Un test cassé par le calendrier, corrigé
Le premier passage GitHub Actions était rouge (https://github.com/ReC82/Dig/actions/runs/52405375299). La cause ne venait pas du lot : dans `test/monthly-events-proposals.test.js`, un événement fictif de trois jours débordait sur janvier dès le 29/12 à minuit. `develop` échouait de la même façon. L'événement fictif est maintenant retiré avant le contrôle ; aucune vérification n'est supprimée. **Le jeu et l'événement de janvier n'étaient pas touchés.**

**À prévoir avant le 1er janvier** : en simulant cette date sur les tests de calendrier, trois fichiers échouent encore : `test/monthly-events-proposals.test.js`, `test/monthly-events.test.js` et `test/festive-103.test.js`. Ces échecs bloqueraient les mises en ligne et ouvriraient l'alerte de nuit. Ils ne sont pas corrigés ici ; je propose un ticket court dédié. Seuls les tests de calendrier ont été simulés, pas toute la suite.

### Validation
- **Tests locaux** : profil CRITIQUE, 333/333 fichiers, **2 605/2 605 verts**, 16 min 49 s (arbre `00279118487c`). Preuve réutilisée pour `develop` et la mise en ligne, arbre identique.
- **GitHub Actions** : branche, success après la correction ci-dessus (https://github.com/ReC82/Dig/actions/runs/52407048245) ; `develop` au SHA livré, success (https://github.com/ReC82/Dig/actions/runs/52409653591) ; `main`, success (https://github.com/ReC82/Dig/actions/runs/52410032998).
- **Version servie** : `1.0.0+b348fc7` sur les deux adresses.
- **Parcours navigateur** : 79 contrôles sur 79, en 320 (FR, ES), 390 (NL), PC (EN), et panel en 390 et PC.
- **Test du lot suivant** généralisé : il vérifie toujours le dernier lot ajouté.
- **Recette rapide** : l'essai de l'œuf caché, rejoué dans ce parcours. Il fait trouver Delvo (lot 1) ; le mécanisme est le même pour les nouvelles espèces.
- **À observer à l'usage, sans bloquer** : un premier vrai œuf rare et son éclosion de 18 h.
- **Non testé** : téléphone réel.

### Déploiement
- Mise en ligne le 29/12 à 00:38. Sauvegarde vérifiée : `dig-20261229-003851-pre-deploy-b348fc7.sqlite`.
- La première poussée vers `main` a échoué sur une erreur interne de GitHub ; la même avance rapide, relancée sans rien forcer, est passée.
- **Données** : comptes, sauvegardes, classements, saisons, œufs, Diglings, incubations, expéditions, inventaires et anciennes espèces identiques avant et après, sur la copie puis sur la base réelle. Seules les cinq espèces et leurs éditions s'ajoutent.
- **Retour arrière** : `7641be3`, démarré sur la copie déjà migrée, données inchangées. En cas de souci, l'interrupteur du panel suffit.
- Branche : `feature/225-bestiaire-complet`.

### Recette UX (captures relues : 320, 390, PC)
- **Tenus** : quatre langues, aucun défilement horizontal, boutons d'au moins 44 px, illustrations définitives (U13), découverte volontaire (U14), essai court (U17). Aucun visuel provisoire.
- La carte passe de 366 à **435 px** de haut avec 18 œufs, sur deux colonnes.
- **Réserve inchangée** : à 320 px il faut défiler pour atteindre « Œufs cachés ».

### API IA
10 appels `gpt-image-2.5-sunburst`, 10 images gardées (5 Diglings, 5 œufs), aucune refaite : **0,78 USD** estimés. Provenance dans `art/creatures/<espèce>/provenance.json`.

### Changelog, Bientôt, drapeaux
- Changelog : `2026-12-29-oeufs-caches-lot-3` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien, le lot est livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : aucun changement.

### Stockage
**Nettoyage fin de ticket #225** : 1 élément supprimé (25,9 Mo) · libre 20,67 Go → 20,69 Go · conservés 1 · échecs 0
- supprimé : dossier de session ; copie de la base et worktree de mise en ligne supprimés aussi
- conservé : worktree `ticket-225`, réutilisé pour le lot 4

---

## Lot 2 — session du 28/12/2026 au soir

### État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `7641be3`. L'essai rapide reste en **TEST GRATUIT (tous)**. Classement : après lancement.

Déjà livré : 28 cases du bestiaire sur 45 → Cette session : **34 sur 45**, avec six nouvelles espèces trouvables. Il reste **11 cases**, en deux lots.

### Test à faire en jeu (1 min)
1. Recharge le jeu → **Collection → Inventaire → Objets spéciaux → « Œufs cachés »** : 13 œufs, neuf peu communs et quatre rares.
2. **Collection → Diglings → Bestiaire → « Rechercher et filtrer »** → rareté « Rare » : quatre silhouettes cachées (Roche, Nature, Eau, Cristal), nom secret avant l'éclosion.

L'essai « Essayer un œuf caché (1 min) » n'a pas changé : inutile de le refaire s'il a déjà été validé.

### Les six espèces
| Digling | Type | Rareté | Régime | Dès |
|---|---|---|---|---|
| **Flurro**, bœuf musqué des neiges | Glace | Peu commun | Herbivore | 150 m |
| **Zinglo**, tarsier à queue de cuivre | Foudre | Peu commun | Insectivore | 200 m |
| **Beryllo**, bernard-l'ermite en géode | Cristal | Peu commun | Omnivore | 250 m |
| **Ruggo**, lionceau des cavernes | Roche | Rare | **Carnivore généraliste** | 250 m |
| **Maplo**, panda roux d'érable | Nature | Rare | Herbivore | 300 m |
| **Plungo**, martin-pêcheur | Eau | Rare | Piscivore | 300 m |

- **Peu communs** : les neuf types sont maintenant couverts. Beryllo donne aussi au Cristal une espèce peu commune disponible toute l'année.
- **Chances inchangées** : peu commun 1 % par bloc, garanti au 200e ; rare 0,3 %, garanti au 600e. Mêmes blocs, mêmes exclusions, un œuf par espèce et par compte.
- **Incubation** : 12 h pour un peu commun, 18 h et 18 charbons pour un rare, avec un soin toutes les 12 h (réglable dans la fiche de l'espèce). Opalisse garde ses 24 h.
- **Rythme** (simulation de 400 joueurs, 150 blocs à la main par semaine) : environ 6 peu communs sur 9 et 2 rares sur 4 en quatre semaines ; tout le lot en douze semaines environ. La simulation suppose que la profondeur requise est atteinte.
- **Noms** : inventés, identiques dans toutes les langues. Une recherche web par nom, sans collision trouvée ; ce n'est pas une recherche de marque déposée.

![Les six Diglings et leurs œufs](img/2026-12-28_ticket-225-lot2.jpg)

### Couverture : 34 cases sur 45
| Type | Commun | Peu commun | Rare | Épique | Légendaire |
|---|---|---|---|---|---|
| Roche | ✅ | ✅ | ✅ **Ruggo** | ✅ | ✅ |
| Feu | ✅ | ✅ | à créer | ✅ | ✅ |
| Nature | ✅ | ✅ | ✅ **Maplo** | à créer | ✅ |
| Eau | ✅ | ✅ | ✅ **Plungo** | à créer | ✅ |
| Cristal | ✅ | ✅ **Beryllo** | ✅ | ✅ (événements) | ✅ |
| Terre | ✅ | ✅ | à créer | à créer | ✅ |
| Glace | ✅ | ✅ **Flurro** | à créer | à créer | ✅ |
| Foudre | ✅ | ✅ **Zinglo** | à créer | à créer | ✅ |
| Air | ✅ | ✅ | à créer | à créer | ✅ |

Suite : **lot 3**, rare Feu, Terre, Glace, Foudre, Air ; **lot 4**, épique Nature, Eau, Terre, Glace, Foudre, Air. Aucune décision nécessaire.

### Validation
- **Tests locaux** : profil CRITIQUE, 333/333 fichiers, **2 605/2 605 verts**, 18 min 03 s (arbre `f2dbdb8022c7`). Preuve réutilisée pour `develop` et la mise en ligne, arbre identique.
- **GitHub Actions** : branche, success (https://github.com/ReC82/Dig/actions/runs/52400385765) ; `develop` au SHA livré, success (https://github.com/ReC82/Dig/actions/runs/52403199554) ; `main`, success (https://github.com/ReC82/Dig/actions/runs/52403508150).
- **Version servie** : `1.0.0+7641be3` sur les deux adresses.
- **Nouveau test** : un lot s'ouvre seul sur une base où le lot précédent est déjà en ligne, sans modifier les œufs trouvés ni rouvrir un réglage coupé au panel.
- **Parcours navigateur** : 79 contrôles sur 79, en 320 (FR, ES), 390 (NL), PC (EN), et panel en 390 et PC. Deux passages avaient d'abord échoué à l'étape du butin : le script cliquait avant la réponse du serveur sur une machine chargée. Il attend maintenant le départ réel ; le jeu n'était pas en cause.
- **Recette rapide** : l'essai de l'œuf caché, joué en 40 s au plus. Il fait trouver Delvo (lot 1) : le mécanisme est le même pour les nouvelles espèces.
- **À observer à l'usage, sans bloquer** : un premier vrai œuf rare et son éclosion de 18 h.
- **Non testé** : téléphone réel.

### Déploiement
- Mise en ligne le 28/12 à 23:55. Sauvegarde vérifiée : `dig-20261228-235555-pre-deploy-7641be3.sqlite`.
- **Données** : comptes, sauvegardes, classements, saisons, œufs, Diglings, incubations, expéditions, inventaires et anciennes espèces identiques avant et après, sur la copie puis sur la base réelle. Seules les six espèces et leurs éditions s'ajoutent.
- **Couverture sur la copie de production** : 34 / 45.
- **Retour arrière** : `dc071f3`, démarré sur la copie déjà migrée, base inchangée. En cas de souci, l'interrupteur du panel suffit.
- Branche : `feature/225-bestiaire-complet`.

### Recette UX (captures relues : 320, 390, PC)
- **Corrigé pendant la relecture** : avec 13 œufs, la carte n'affichait qu'une étiquette par ligne sur téléphone. Elle passe à deux colonnes : **366 px de haut au lieu de 528** (espagnol, le plus long). « Naturaleza 100 m » tient à 320 px ; le nom complet reste lu par les lecteurs d'écran.
- **Corrigé aussi** : dans l'essai, le message vert débordait de la fenêtre pendant 0,2 s à son apparition.
- **Tenus** : quatre langues, aucun défilement horizontal, boutons d'au moins 44 px, illustrations définitives (U13), découverte volontaire (U14), essai court (U17). Aucun visuel provisoire.
- **Réserves inchangées** : à 320 px il faut défiler pour atteindre « Œufs cachés », et le filtre de rareté affiche « Peu commun » au ras de sa flèche.

![Carte en français et en espagnol, filtres, en 320 px](img/2026-12-28_ticket-225-lot2-ecrans-320.jpg)

### API IA
13 appels `gpt-image-2.5-sunburst` : 12 images gardées (6 Diglings, 6 œufs), **0,94 USD** estimés. La première image de Maplo a été refusée par le contrôle de transparence et refaite une fois ; cet appel a probablement été facturé aussi, environ 0,08 USD. Provenance dans `art/creatures/<espèce>/provenance.json`.

### Changelog, Bientôt, drapeaux
- Changelog : `2026-12-28-oeufs-caches-lot-2` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien, le lot est livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : aucun changement. Un lot n'allume jamais les œufs cachés si le panel les a coupés (test ajouté).

### Stockage
**Nettoyage fin de ticket #225** : 1 élément supprimé (17,2 Mo) · libre 20,70 Go → 20,72 Go · conservés 1 · échecs 0
- supprimé : dossier de session ; copie de la base et worktree de mise en ligne supprimés aussi
- conservé : worktree `ticket-225`, réutilisé pour le lot 3

---

# Lot 1 (historique)

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `dc071f3`. L'essai rapide qui l'accompagne est en **TEST GRATUIT (tous)**. Classement : après lancement.

Déjà livré : 21 cases du bestiaire sur 45 réellement couvertes → Cette session : **28 sur 45**, avec six espèces peu communes et Opalisse, désormais découvrable. Il reste **17 cases**, en trois lots.

### Test à faire en jeu (2 min)
1. Recharge le jeu → **Collection → Inventaire → Objets spéciaux → « Œufs cachés »** : sept œufs, dont Opalisse (Cristal, rare, dès 250 m).
2. Touche **« Essayer un œuf caché (1 min) »** : casse 50 blocs à la fois jusqu'à trouver l'œuf, couve-le (30 s), puis envoie le Digling en expédition.
3. **Collection → Diglings → Bestiaire → « Rechercher et filtrer »** : choisis un type et une rareté.

L'essai utilise les vraies chances et la vraie garantie : l'œuf arrive au plus tard au 200e bloc.

## Couverture : 28 cases sur 45
| Type | Commun | Peu commun | Rare | Épique | Légendaire |
|---|---|---|---|---|---|
| Roche | ✅ | ✅ **Kraggo** | à créer | ✅ Karsto | ✅ |
| Feu | ✅ | ✅ **Sootik** | à créer | ✅ Hexlo, Taupyre | ✅ |
| Nature | ✅ | ✅ **Thornik** | à créer | à créer | ✅ |
| Eau | ✅ | ✅ **Marsho** | à créer | à créer | ✅ |
| Cristal | ✅ | à créer | ✅ **Opalisse** | ✅ Niviko, Givrelutin (événements) | ✅ |
| Terre | ✅ | ✅ **Delvo** | à créer | à créer | ✅ |
| Glace | ✅ | à créer | à créer | à créer | ✅ |
| Foudre | ✅ | à créer | à créer | à créer | ✅ |
| Air | ✅ | ✅ **Hushlo** | à créer | à créer | ✅ |

La case Cristal épique ne tient que par des œufs d'événement : elle est comptée comme couverte, mais on ne peut pas l'obtenir toute l'année.

La même grille est dans le panel : 🥚 Diglings → 🌱 Premier œuf & types → « Couverture du bestiaire », avec source, régime et disponibilité de chaque espèce et un filtre sur les cases vides.

## Les espèces de ce lot
| Digling | Type | Régime | Dès |
|---|---|---|---|
| **Kraggo**, bouquetin de roche | Roche | Herbivore | 100 m |
| **Thornik**, hérisson de ronces | Nature | Insectivore | 100 m |
| **Marsho**, capybara des marais | Eau | Herbivore | 150 m |
| **Delvo**, blaireau fouisseur | Terre | **Carnivore généraliste** | 150 m |
| **Sootik**, raton de suie | Feu | Omnivore | 200 m |
| **Hushlo**, chouette du vent | Air | **Carnivore généraliste** | 200 m |
| **Opalisse**, pangolin d'opale | Cristal (rare) | inchangé | 250 m |

- **Carnivores généralistes** : trois sources accessibles avec Sleeto (#224).
- **Opalisse** : nom, image, statistiques et compétences conservés. Seule la phrase « elle ne se trouve nulle part en jeu » disparaît de sa description. Les spécimens de test existants ne sont ni convertis ni comptés ; leur retrait relève de #230.
- **Noms** : inventés, identiques dans toutes les langues. Une recherche web par nom, sans collision trouvée ; « Paddlo » et « Burrik » ont été écartés. Ce n'est pas une recherche de marque déposée.

![Les six Diglings et leurs œufs](img/2026-12-28_ticket-225-lot1.jpg)

## Comment on les trouve
Un **bloc ordinaire cassé à la main** peut cacher un œuf. Un par espèce et par compte, permanent, sans quota mondial.

| Rareté | Chance par bloc | Garantie |
|---|---|---|
| Peu commun | 1 % | 200 blocs |
| Rare | 0,3 % | 600 blocs |
| Épique (prochains lots) | 0,1 % | 2 000 blocs |

- **Garantie** : un compteur par rareté, remis à zéro à chaque œuf de cette rareté.
- **Pourquoi ces chiffres** : simulation de 400 joueurs. Au rythme actuel d'un joueur régulier (150 blocs à la main par semaine), 5 à 6 des six peu communs arrivent en quatre semaines. Quand les 45 cases seront remplies, il aura tous les peu communs, environ 6 rares sur 9 et 2 épiques sur 6 en douze semaines.
- **Changer** : panel → 🥚 Diglings → 🌱 Premier œuf & types → « Œufs cachés », chances, garanties et interrupteur.
- **Exclus** : Auto-Dig, bombes, coups de Rage, runes et potions, et les blocs légendaires du tirage fossile. Ceux-ci gardent leur seul tirage à 10 %.
- **Pas de rétroactivité** : le compte démarre à la première sauvegarde après la mise en ligne. Un bloc ne compte qu'une fois, même après un rechargement ou sur un second appareil.
- **Secret** : avant l'éclosion, ni l'écran ni les réponses du serveur ne nomment le Digling. Les tests ont trouvé une fuite dans les identifiants techniques ; elle a été corrigée avant la mise en ligne.
- **Incubation** : 12 h et 12 charbons pour les six nouvelles espèces.

**Effet à surveiller** : à terme, un compte pourra posséder 24 Diglings de plus, donc lancer plus d'expéditions en parallèle. Les gains par expédition ne changent pas. À observer avant les lots rares et épiques.

## Prochains lots
| Lot | Cases | Reste après |
|---|---|---|
| 2 | Peu commun Glace, Foudre, Cristal ; rare Roche, Nature, Eau | 11 |
| 3 | Rare Feu, Terre, Glace, Foudre, Air | 6 |
| 4 | Épique Nature, Eau, Terre, Glace, Foudre, Air | 0 |

Aucune décision n'est nécessaire pour continuer. Le mécanisme est prêt : un lot ajoute des espèces, leurs images et une ligne de publication.

## Vérifié automatiquement, recette rapide, reste à observer
- **Automatique** : chance et garantie exactes, un seul œuf par espèce, blocs exclus, vérification anti-triche en attente sans perte, invités exclus, OFF du panel respecté, incubation réelle, secret avant éclosion.
- **Recette rapide** : l'essai ci-dessus, moins de 40 s dans le parcours automatique. Aucune table réelle modifiée.
- **À observer à l'usage, sans bloquer** : ton premier vrai œuf caché et son éclosion de 12 h.

## Validation
- **Tests locaux** : profil CRITIQUE, 333/333 fichiers, 2 604 tests verts, 16 min 40 s (arbre `a4abd806ae9a`). Preuve réutilisée pour `develop` et la mise en ligne, arbre identique.
- **GitHub Actions** : vert sur la branche (https://github.com/ReC82/Dig/actions/runs/52394689350) et sur `develop` au SHA livré (https://github.com/ReC82/Dig/actions/runs/52394697943). Vert aussi sur `main` (https://github.com/ReC82/Dig/actions/runs/52395466762).
- **Version servie** : `1.0.0+dc071f3`, les deux adresses répondent.
- **Nouveaux tests** : `test/hidden-eggs-225.test.js` (8), un essai de plus dans `test/activity-trials-219.test.js`.
- **Parcours navigateur** : `test/e2e/hidden-eggs-225.e2e.js`, vert en 320 (FR), 390 (NL, ES), PC (EN) et panel en 390 et PC.
- **Non testé** : téléphone réel.

## Déploiement
- Mise en ligne le 28/12 à 23:05. Sauvegarde vérifiée : `dig-20261228-230535-pre-deploy-dc071f3.sqlite`. Base réelle identique avant et après sur les 12 tables contrôlées, seules les sept nouvelles éditions s'ajoutent.
- Copie de la base de production : comptes, sauvegardes, classements, œufs, Diglings, incubations et inventaires identiques après démarrage ; anciennes espèces et éditions inchangées. Copie supprimée.
- Retour du code : `48bf71c`. Le code précédent a démarré sur la copie contenant déjà les nouvelles espèces, sans erreur ni perte. En cas de souci, l'interrupteur du panel suffit : il arrête les tirages, les œufs déjà trouvés restent.
- Branche : `feature/225-bestiaire-complet`.
- Rejouer : `node --test test/hidden-eggs-225.test.js` ; simulation : `node tools/creatures/sim-hidden-225.js`.

## Recette UX (captures relues : 320, 390, PC)
Critères concernés tenus : filtres repliés par défaut, boutons d'au moins 44 px, quatre langues, aucun défilement horizontal, illustrations définitives (U13), fenêtre de découverte volontaire (#163, U14), essai court (U17). Corrigé pendant la relecture : le sélecteur de rareté coupait son texte à 320 px. Aucun visuel provisoire.

Réserve : à 320 px, « Œufs cachés » demande de défiler, car la carte vient après les œufs de progression.

![Fenêtre, carte, essai et filtres en 320 px](img/2026-12-28_ticket-225-ecrans-320.jpg)

## API IA
14 appels `gpt-image-2.5-sunburst` : 12 images gardées (6 Diglings, 6 œufs), **0,94 USD** estimés. Deux images refusées par le contrôle de transparence ont été refaites une fois ; ces deux appels ont probablement été facturés aussi, environ 0,16 USD. Provenance dans `art/creatures/<espèce>/provenance.json`.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-28-oeufs-caches` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien, ce lot est livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : `creatures:hidden` passe de OFF à ON pour tous les inscrits ; `hidden_trial` ajouté, TEST gratuit pour tous.

## Stockage
**Nettoyage fin de ticket #225** : 1 élément supprimé (237,0 Mo) · libre 20,52 Go → 20,75 Go · conservés 1 · échecs 0
- supprimé : dossier de session, copies de la base comprises
- supprimé aussi : worktree de mise en ligne
- conservé : worktree `ticket-225`, réutilisé pour le lot 2
