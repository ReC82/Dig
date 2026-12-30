# Ticket #256 : deux sacoches par Digling

**EN LIGNE — BÊTA RÉELLE (tous)** ; essai rapide **EN LIGNE — TEST GRATUIT (tous)**. SHA servi : **`c8b6bea`**

Déjà livré : une maroquinerie et une seule sacoche, +1 bois (#213) → Cette session : deux emplacements par Digling, onze nouveaux modèles, une charge qui allonge la sortie et deux niveaux de maroquinerie en plus.

## 1. Ticket

[#256, [P1][Maroquinerie/Diglings] Deux sacoches équipables](https://github.com/ReC82/Dig/issues/256). GO écrit du propriétaire du 29/12/2026.

## 2. État réel avant

- Un seul modèle, un seul emplacement, seulement du bois.
- La maroquinerie n'avait qu'un niveau.
- La formule de durée de #254 prévoyait une charge, qui valait toujours 0.

## 3. Ce que le joueur voit

- **Maroquinerie** : douze modèles illustrés, en Petites et Grandes. Un modèle fermé dit le niveau d'atelier demandé.
- **Fiche d'un Digling → Équipement** : deux emplacements. Avant de confirmer : effet, nouvelle durée, ancienne durée, charge, et un avertissement si les deux sacoches visent la même ressource.
- **Choix d'une destination** : les sacoches portées, leur charge et la durée exacte sont affichées pour chaque Digling.
- **Retour** : une ligne par sacoche, avec ce qu'elle a ajouté ou « sans effet cette fois ».
- **Conservé** : la sacoche existante (même objet, même propriétaire, emplacement 1), sa recette et les fabrications commencées.

## 4. SHA et procédure de test

SHA intégré à `develop` : `c8b6bea5991a2dd52d996fc75ef9ed17e643ca12`. Branche `feature/256-deux-sacoches`. Tests : `node scripts/validate.js`. Parcours navigateur : `test/e2e/bags-256.e2e.js`. Simulation : `node tools/balance/bags-256-sim.js`.

Fichiers principaux : `server/leather.js` (modèles et bonus), `server/creatureExplore.js` (départ et retour), `server/village.js` (niveaux), `server/bagsTrial.js`, `public/js/bags.js`, `public/admin/leather-admin.js`.

## 5. Barème en ligne

| Modèle | Niveau | Fabrication | Recette | Effet | Durée |
|---|---|---|---|---|---|
| Sacoche de récolte (#213) | 1 | 20 min | 6 bois, 3 roseaux | +1 bois | +2 % |
| Filet d'insectes | 1 | 20 min | 5 bois, 4 roseaux | +1 insecte trouvé | +3 % |
| Sacoche du cueilleur | 1 | 20 min | 6 bois, 4 roseaux | +1 plante trouvée | +3 % |
| Sacoche de pêche | 1 | 20 min | 5 bois, 5 roseaux | +1 poisson | +3 % |
| Poche à graines | 2 | 30 min | 5 bois, 3 roseaux, 1 soie | 25 % : une seconde graine identique | +3 % |
| Sacoche de tisserand | 2 | 30 min | 4 bois, 3 roseaux, 2 soies | +1 soie | +3 % |
| Sac de trappeur | 2 | 30 min | 6 bois, 2 roseaux, 2 cuirs | +1 cuir ou viande | +4 % |
| Sacoche de carrier | 2 | 30 min | 6 bois, 15 pierres, 2 cuirs | +1 matériau de construction | +4 % |
| Grande besace à bois | 3 | 45 min | 14 bois, 5 roseaux, 2 cuirs | +2 bois | +6 % |
| Grand sac de récolte | 3 | 45 min | 8 bois, 5 roseaux, 3 cuirs, 4 planches | +2 d'une trouvaille (hors chasse et graines) | +6 % |
| Grand sac de trappeur | 3 | 45 min | 8 bois, 4 cuirs, 2 soies | +2 cuir ou viande | +6 % |
| Grand sac de carrier | 3 | 45 min | 30 pierres, 3 cuirs, 2 lingots de fer | +2 matériau de construction | +6 % |

**Niveaux de la maroquinerie** : niveau 2, 8 000 pièces, 40 pierres, 10 bois, 30 min ; niveau 3, 15 000 pièces, 25 granites, 20 grès, 16 bois, 60 min.

**Règles** : le butin est tiré comme avant. La sacoche ajoute ensuite son bonus à une ressource visée réellement trouvée. Deux sacoches ne comptent jamais sur la même ressource, et la chance de trouver une graine ne change pas. La charge totale est plafonnée à 12 %. Rien ne change pour les aventures, les sorties événementielles, l'entraînement, les combats, l'énergie et l'XP.

**Durée** : 30 min × (1 + charge) / (1 + vitesse), jamais sous 25 min. Exemple avec un Digling à +5 % de vitesse : 28 min 34 s sans sacoche, 32 min avec deux grandes. À +20 % : 25 min, puis 28 min.

### Effet mesuré

Par heure et par Digling, repos compris, 20 000 sorties simulées par ligne :

| Destination, régime | Sans sacoche | Une petite adaptée | Une grande adaptée | Deux grandes, ressources différentes | Deux sur le bois | Sacoche inadaptée |
|---|---|---|---|---|---|---|
| Lisière, omnivore | 6,4 unités | +15 % (bois) | +28 % (bois) | +55 % | +27 % | −1 à −3 % |
| Rives du lac, herbivore | 6,2 | +15 % (bois) | +29 % (bois) | +56 % | +28 % | −1 à −3 % |
| Forêt des brumes, carnivore | 6,1 | +10 % (chasse) | +22 % (chasse) | +50 % | +29 % | −1 à −3 % |

- **Deux grandes sacoches, 8 sorties par jour** : 1 Digling +32 unités par jour (base 50), 5 : +159, 20 : +634, 200 : +6 345. Équiper 200 Diglings demande 400 objets fabriqués un par un.
- **Agriculture** : la Poche à graines ajoute environ une graine toutes les 65 sorties. Elle reste modeste, comme demandé.
- **Alchimie** : +0,7 plante par heure et par Digling avec la Sacoche du cueilleur, sur une base de 1,4.
- **Cuir** : 0,29 par heure en forêt pour un carnivore, 0,50 avec le Sac de trappeur, 0,71 avec le grand.
- **Accès** : médiane de 6 à 11 sorties pour une sacoche de niveau 1, 7 à 11 au niveau 2, 10 à 22 au niveau 3, sans compter la fabrication des planches et lingots.

**Pour changer une valeur** : panel → 🏡 Mon village → Niveaux & forge → Maroquinerie. Recette, durée, quantité, chance, charge, niveau et ouverture par modèle, plafond total, avec « Aperçu » avant d'enregistrer. Bornes vérifiées par le serveur, journal gardé. Un réglage ne touche ni les objets possédés ni les sorties parties.

## 6. Contrôles et limites

### Vérifié automatiquement

- **Tests locaux** : profil CRITIQUE, 360/360 fichiers, 2857/2857 tests verts en 18 min 55 s (arbre `237f0d0ffcd4`). Preuve réutilisée pour `develop` et la release, même contenu.
- **GitHub Actions** : succès sur la [branche](https://github.com/ReC82/Dig/actions/runs/52659974888), [develop](https://github.com/ReC82/Dig/actions/runs/52662425865) et [main](https://github.com/ReC82/Dig/actions/runs/52662731023).
- **Version servie** : `1.0.0+c8b6bea` sur `dig.lodygames.com` et `dig.lodylands.com`.
- **Tests ajoutés (12)**, `test/bags-256.test.js` : sacoche et sorties d'avant intactes, troisième sacoche et doublon refusés par le serveur et par la base, niveaux d'atelier, rôle de chaque modèle, aucun bonus sans ressource trouvée, une seule récupération, chance de graine inchangée, durées exactes, réglages et aperçu, essai isolé.
- **Navigateur** (serveur de test) : 75/75 contrôles à 320 px en français, 390 px en espagnol, PC en italien au clavier, essai à 320 px en néerlandais, plus le panel.
- **200 Diglings avec deux sacoches** : la page des Diglings se calcule en 0,2 à 0,6 s, 0,2 à 0,7 s avant, sur une machine partagée. Pas de ralentissement net.

### Recette accélérée (#219)

Paramètres → Bêta → « Essayer les deux sacoches ». Fabriquer une sacoche en 3 s, en mettre deux sur un Digling prêté, lire la durée réelle, partir 3 s et comparer le butin. Moins d'une minute. Mêmes règles que le vrai jeu ; rien de réel n'est utilisé ni gagné. Ouvert à tous, même sans village. Le butin de l'essai est tiré au hasard : une sacoche peut être « sans effet cette fois ».

### Recette UX

- **Tenus** : essentiel visible à 320, 390 et PC, rien de coupé ni de défilement horizontal, règles repliées, aucun mot de développement ajouté, boutons d'au moins 44 px, noms accessibles, clavier (U1–U12, U15–U17).
- **U13 (visuels)** : onze illustrations originales, une par nouveau modèle, vérifiées en petit et en grand. Aucun placeholder.
- **U14 (animations)** : le butin rapporté apparaît avec l'animation existante ; aucune nouvelle animation pour mettre une sacoche.

### Limites

- **Italien** : les textes des sacoches sont traduits ; le reste de l'écran de la maroquinerie garde des lignes en anglais, comme avant.
- **Ancien encart d'essai** : « Essayer la sacoche (1 min) » reste dans la maroquinerie. #269 le déplace dans Paramètres → Bêta.
- Pas testé sur un vrai téléphone.

### À observer à l'usage, sans bloquer

Les modèles réellement portés, et les stocks de bois et de pierre des joueurs qui ont beaucoup de Diglings.

## 7. Déploiement et essai du propriétaire

En production depuis le 30/12/2026 à 03:25 (Bruxelles), `d057923 → c8b6bea`. Sauvegarde vérifiée avant : `dig-20261230-032553-pre-deploy-c8b6bea.sqlite`. Répétition préalable sur une copie de la base : empreintes identiques, copie supprimée. Après : journal sans erreur, base saine ; comptes, sauvegardes, classements, sacoches, fabrications, Diglings, expéditions, inventaires et bâtiments identiques à la sauvegarde. La page d'accueil s'ouvre sans erreur sur téléphone et PC. Les écrans connectés ont été vérifiés sur le serveur de test, pas avec un compte réel.

**Migration** : règles de la table des sacoches élargies au second emplacement, aucune ligne de joueur réécrite.

**Retour arrière** : d'abord dans le panel, quantité et charge à 0 ou modèle fermé, sans retirer d'objet. Puis le code `d057923` si besoin : les sacoches restent en base. Ne pas restaurer la base.

**Essai (2 min)**

1. Paramètres → Bêta → « Essayer les deux sacoches » → Fabriquer → Récupérer.
2. Emplacement 1 : Sacoche du cueilleur. Emplacement 2 : Poche à graines. La durée passe de 29 min 08 à 30 min 52.
3. Pars, puis lis une ligne par sacoche au retour.
4. En vrai : Collection → Diglings → un Digling → Équipement → Emplacement 2 → Choisir. Pour en fabriquer : Village → Maroquinerie.

**Classement** : Après lancement.

## 8. Choix faits seul

- **Bonus après le tirage** : une sacoche inadaptée ne donne rien et allonge la sortie. Le choix de la destination compte donc.
- **Deux sacoches qui se recoupent** : la plus grande choisit d'abord, l'autre prend une autre ressource trouvée si elle le peut.
- **Niveaux 2 et 3 de la maroquinerie** : coûts alignés sur les autres bâtiments, réglables dans le panel (onglet Niveaux).
- **Changelog** : `2026-12-30-deux-sacoches` (nouveauté). **Bientôt** : aucune annonce n'existait, livraison directe. **Point rouge** : aucun, ce n'est pas une nouvelle zone.
- **Drapeaux** : `bags_trial` créé, ouvert en essai gratuit pour tous. `leather` reste ouvert à tous. Aucune fonction restreinte avant comme après.

### API IA

12 appels `gpt-image-2.5-flare`, 0,85 USD estimés : onze images et un second essai pour le Filet d'insectes (halo gris). Aucun échec.

## 9. Décisions demandées

Aucune décision utilisateur nécessaire.

## 10. Reste à faire

- Rien pour #256. #269 déplacera l'ancien encart d'essai.

**Nettoyage de fin de ticket** : dossier de session (26,0 Mo), worktree de release (349,8 Mo) et worktree du ticket (346 Mo) supprimés ; branche conservée ; aucun échec.
