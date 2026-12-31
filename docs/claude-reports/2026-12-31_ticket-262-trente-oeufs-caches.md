# Ticket #262 — [P2][Diglings] 30 œufs cachés, recherche du bestiaire et galerie privée

https://github.com/ReC82/Dig/issues/262 · Session DIGORCH du 31/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `f0834be`. L'essai rapide « œuf caché » reste en **TEST GRATUIT (tous)**. Classement : après lancement.

Déjà livré : 24 œufs cachés et une recherche repliée en bas du bestiaire → Cette session : **30 œufs cachés**, une recherche toujours visible en haut, et une galerie privée plus complète.

## Test à faire en jeu (2 min, gratuit)
1. **Collection → Diglings → Bestiaire** : le champ « Rechercher » est juste sous le compteur. Tape « feu » : seules les espèces de Feu restent. ✕ efface.
2. **Filtres** → Rareté « Épique » → puis la provenance **Cachés** : neuf silhouettes, une par type. « Tout afficher » remet tout.
3. **https://dig.lodygames.com/galerie** (connecté avec ton compte) → **Œuf caché** → Filtres → Tri « Dernières publiées » : les six nouveaux Diglings et leurs œufs arrivent en premier. Touche une fiche pour ses statistiques.

Pour en trouver un en réel : casser à la main des blocs ordinaires, dès 200 m. Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → œuf caché (inchangé).

## Les six espèces
Leurs noms sont secrets avant l'éclosion et ce dépôt est public. Ils sont dans la galerie et dans l'annexe privée jointe à l'e-mail.

| Type | Rareté | Régime | Dès | Incubation |
|---|---|---|---|---|
| Foudre | Peu commun | Piscivore | 200 m | 12 h |
| Eau | Rare | **Carnivore généraliste** | 300 m | 18 h |
| Air | Rare | Insectivore | 350 m | 18 h |
| Cristal | Épique | Insectivore | 400 m | 24 h |
| Roche | Épique | Herbivore | 450 m | 24 h |
| Feu | Épique | **Carnivore généraliste** | 550 m | 24 h |

- **Pourquoi celles-ci** : les trois épiques demandés comblent la rangée cachée, qui a maintenant un épique permanent par type. Eau, Air et Foudre faisaient partie des types les moins fournis (cinq espèces chacun). L'Eau n'avait aucun carnivore généraliste, l'Air aucun insectivore, la Foudre aucun piscivore. De même, le Feu n'avait aucun carnivore généraliste et le Cristal aucun insectivore.
- **Viande, cuir, croc et corne** : les deux carnivores généralistes y ont accès en expédition ; c'est contrôlé par un test.
- **Noms** : uniques sur tout le catalogue, six finales différentes, aucune en -o. Une recherche web par nom, sans collision trouvée ; ce n'est pas une recherche de marque. Un septième nom a été écarté, trop proche d'un dragon de dessin animé.

## Chances : inchangées
| Rareté | Chance par bloc | Garanti au plus tard | Espèces avant → après |
|---|---|---|---|
| Peu commun | 1 % | 200e bloc | 9 → 10 |
| Rare | 0,3 % | 600e bloc | 9 → 11 |
| Épique | 0,1 % | 2 000e bloc | 6 → 9 |

Le jeu tire d'abord la rareté, puis une espèce au hasard parmi celles qui restent à trouver. Ajouter des espèces ne donne donc pas plus d'œufs par bloc : à graine égale, 300 000 tirages donnent exactement le même nombre d'œufs avec 24 ou 30 espèces.

- **Conséquence** : compléter la collection prend plus longtemps. À 150 blocs par semaine (400 joueurs simulés, profondeur supposée atteinte) : les 10 peu communs en douze semaines environ, 11 rares et 4 épiques sur 9 en six mois.
- **Un joueur qui avait déjà tous les œufs d'une rareté** peut de nouveau en trouver.
- Fossiles, progression, événements, quotas et œufs déjà trouvés : rien n'a changé. Aucun œuf offert.
- Réglages : panel → 🥚 Diglings → 🌱 Premier œuf & types.

## Recherche du bestiaire
- Champ toujours visible entre le compteur et les provenances, résultats en direct, sans tenir compte des majuscules ni des accents.
- Se combine avec type, rareté, régime, profondeur et provenance. Nombre de résultats affiché, message si rien ne correspond, un bouton pour tout réinitialiser.
- **Espèce non découverte** : trouvable seulement par ce que sa tuile ou sa fiche montre déjà (type, rareté, provenance, profondeur). Chercher son nom ou son régime ne donne aucun indice.
- La carte « Œufs cachés » est repliée dans le bestiaire (163 px) ; un tap montre les 30. Dans l'inventaire, elle reste ouverte.
- Même écran depuis le village (Mes Diglings → Bestiaire).

![Recherche et filtres, 320, 390 et PC](img/2026-12-31_ticket-262-bestiaire.jpg)

## Galerie privée
- Les six espèces et leurs œufs y apparaissent seuls, lus dans le vrai catalogue.
- Ajouts : statistiques, compétences, variante, incubation et profondeur dans chaque fiche ; date du dernier changement du bestiaire ; tris « Profondeur » et « Dernières publiées » ; recherche aussi par rareté, provenance et compétence ; provenance « Grotte » au lieu de « Autre ».
- Accès : toujours ton seul compte. Refus vérifié pour un anonyme (401) et un autre compte (404). Catalogue des bâtiments inchangé et contrôlé.

## Validation
- **Tests locaux** : profil CRITIQUE, 387/387 fichiers, **3 095/3 095 verts**, 21 min 15 s (arbre `a4ad038a88e3`). Preuve réutilisée pour `develop` et la mise en ligne, arbre identique.
- **GitHub Actions** : branche, success (https://github.com/ReC82/Dig/actions/runs/52898258546) ; `develop` au SHA livré, success (https://github.com/ReC82/Dig/actions/runs/52900993114) ; `main`, success (https://github.com/ReC82/Dig/actions/runs/52901267903).
- **Version servie** : `1.0.0+f0834be` sur les deux adresses.
- **Nouveaux tests** : 30 œufs distincts, 9 épiques, les 24 anciens figés (identifiant, espèce, profondeur), chances globales égales, recherche combinée et secret des espèces inconnues, galerie.
- **Parcours navigateur** : jeu 115 contrôles sur 115 (320 FR et ES, 390 NL, PC EN, panel) ; galerie 54 sur 54 (320, 390, PC). Deux passages précédents avaient échoué pour des raisons de test : deux parcours lancés ensemble sur cette petite machine, un mot espagnol mal accordé dans le test, un verrou de la base de test.
- **À observer à l'usage, sans bloquer** : un premier vrai œuf parmi les six, et son éclosion.
- **Non testé** : téléphone réel.

## Déploiement
- Mise en ligne le 31/12 à 05:26. SHA sur `develop` : `f0834be`, branche `feature/262-oeufs-caches-lot5`. Sauvegarde vérifiée : `dig-20261231-052636-pre-deploy-f0834be.sqlite`.
- **Données** : comptes, sauvegardes, classements, saisons, œufs, Diglings, incubations, expéditions, inventaires, anciennes espèces et éditions identiques avant et après, sur la copie puis sur la base réelle. Seules les six espèces et leurs éditions s'ajoutent. Bestiaire : 53 espèces.
- **Retour arrière** : l'interrupteur « Œufs cachés » du panel suffit pour arrêter le tirage ; le code précédent est `ef44cfc`. Ce retour a été essayé : `ef44cfc` démarre sur une copie de la base déjà ouverte à 30 œufs, données inchangées.

## Recette UX (captures relues : 320, 390, PC)
- **Tenus** : actions visibles sans défiler, aucun défilement horizontal dans le jeu, cibles de 44 px, quatre langues plus l'italien, illustrations définitives (U13), découverte volontaire (U14), aucun badge bêta.
- **Réserve** : dans la galerie privée, les rangées de puces défilent encore horizontalement, comme avant.

## API IA
12 appels `gpt-image-2.5-sunburst`, 12 images gardées (6 Diglings, 6 œufs), aucune refaite : **0,94 USD** estimés. Provenance dans `art/creatures/<espèce>/provenance.json`. Aucun placeholder.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-31-trente-oeufs-caches` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien, tout est livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : aucun changement. Audit après livraison : 30 éditions ouvertes à tous, 0 restriction, 0 à examiner.

## Choix faits seul
- Profondeurs placées à l'intérieur des plages existantes, pour que la chance globale à chaque profondeur ne bouge pas.
- Deux espèces peuvent désormais partager une même case type × rareté ; leur identifiant reste neutre, il ne dit pas le nom.
- Filtre de profondeur en quatre paliers (100, 250, 500, 1 000 m).

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à faire
Rien dans le ticket.

## Stockage
**Nettoyage fin de ticket #262** : 2 élément(s) supprimé(s) (67.5 Mo) · libre 18.19 Go → 18.25 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-262-Wb3sWH (66.6 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-262/server/data/test-trial-hub-269-208211.sqlite (940 Ko)
- conservé : /home/ubuntu/dig-worktrees/ticket-262 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- supprimés aussi : worktrees de mise en ligne et de retour arrière, copies de la base ; worktree `ticket-262` retiré après intégration
