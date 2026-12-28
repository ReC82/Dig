# Ticket #225 — [P2][Diglings] Bestiaire complet, une espèce par type et par rareté (lots 1 et 2)

https://github.com/ReC82/Dig/issues/225 · Session DIGORCH du 28/12/2026

## Lot 2 — session du 28/12/2026 au soir

### État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `@SHA@`. L'essai rapide reste en **TEST GRATUIT (tous)**. Classement : après lancement.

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
@VALID@

### Déploiement
@DEPLOY@

### Recette UX (captures relues : 320, 390, PC)
@UX@

### API IA
@IA@

### Changelog, Bientôt, drapeaux
- Changelog : `2026-12-28-oeufs-caches-lot-2` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien, le lot est livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : aucun changement. Un lot n'allume jamais les œufs cachés si le panel les a coupés (test ajouté).

### Stockage
@STOCK@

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
