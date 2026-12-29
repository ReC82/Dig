# Ticket #226 — Inventaire : minage, fabrication, expéditions et cultures

https://github.com/ReC82/Dig/issues/226 · Session DIGORCH du 29/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`365f952`, 29/12/2026 01:48), en attente de ta recette.**

Déjà livré : rien, premier passage sur ce ticket. Cette session : le ticket entier.

Classement : **Après lancement**.

## Résultat
**Collection → Inventaire** (et la même page ouverte depuis le village) :
- **Cinq icônes sur une rangée** : Tout (par défaut), Minage, Fabrication, Expéditions, Cultures. Le nom du filtre choisi s'affiche juste dessous.
- **Sous chaque objet, sa provenance** : un pictogramme et un mot, par exemple « Minage » et « Expéditions » pour la pierre.
- **Un objet à plusieurs provenances** a une seule ligne dans Tout et apparaît dans chaque filtre concerné, avec sa quantité totale. Une phrase le rappelle sous la liste. Le jeu ne prétend pas savoir combien d'unités viennent de chaque source.
- **Clés et sacoches** apparaissent maintenant dans l'inventaire, sous Fabrication. Elles sont rangées à part dans le jeu, donc affichées en lecture seule : ni vente ni don. Une sacoche portée par un Digling porte la mention « en usage ».
- **Seau d'eau** : provenance « Puits », visible dans Tout seulement. Un objet sans provenance connue afficherait « Autre » et resterait dans Tout.
- **Liste à jour sans recharger** : si l'inventaire est ouvert pendant que tu gagnes quelque chose, il se met à jour après la sauvegarde suivante (20 s au moins entre deux lectures). Filtre et recherche sont gardés.
- **Écran allégé** : la phrase générale sur la vente passe sous la liste ; le plafond du jour n'apparaît que si un objet affiché peut se vendre.

Quantités, prix, recettes et Objets spéciaux : inchangés.

## Test à faire en jeu (1 min)
1. Recharge le jeu, puis Collection → Inventaire. Attendu : cinq icônes, et une provenance sous chaque objet.
2. Touche la pioche, puis le Digling. Attendu : la pierre est dans les deux, avec la même quantité.
3. Touche l'atelier (icône du milieu). Attendu : tes lingots, planches, clés et sacoches.

## Vérifications
- **Tests locaux** : profil CRITIQUE (un fichier serveur des expéditions est touché), 334 fichiers sur 334, 2613/2613 verts en 16 min 58 s (arbre `b824d73c8845`). Preuve réutilisée pour develop et la version livrée, au contenu identique.
- **GitHub Actions** : branche `8f5a6eb` success, https://github.com/ReC82/Dig/actions/runs/52417151465 ; develop `365f952` success, https://github.com/ReC82/Dig/actions/runs/52419550579 ; main `365f952` success, https://github.com/ReC82/Dig/actions/runs/52419925452.
- **Version servie** : `1.0.0+365f952` sur les deux domaines.
- **Nouveaux tests** (`test/inventory-origins-226.test.js`) : classement réel, aucune ressource du catalogue sans provenance, réglages du panel, aucune écriture, objet inconnu conservé, cinq langues.
- **Navigateur** (`test/e2e/inventory-origins-226.e2e.js`, serveur de test) : 390, 320 et 1280 px, cinq langues, vente de 5 charbons (35 → 30), recherche, état vide, clavier, page du village, aucune erreur.
- **Copie de la base réelle** : démarrage sain, empreintes identiques, et chacun des 34 objets possédés par les joueurs a une provenance connue (aucun « Autre »).
- **Gains du parcours** : la clé, le lingot, le blé et le bois ont été ajoutés directement dans la base de test, pas obtenus en jouant. Fabrication, récolte et expéditions sont couvertes par leurs propres tests, inclus dans la suite.
- **Non vérifié** : un téléphone réel et ton propre compte.

**Données des joueurs** : aucune table, migration ni écriture ajoutée. Comptes, sauvegardes, classements, inventaires, clés et sacoches sont identiques avant et après le déploiement.

## Déploiement
SHA `365f952`, sur `develop` et `main` (branche `feature/226-inventaire-origines`). Sauvegarde vérifiée : `dig-20261229-014844-pre-deploy-365f952.sqlite`. Retour arrière : `ea92dd5`, sans effet sur les données. Aucun drapeau changé.

## Recette UX
- **Tenus** : U2, U4 et U16 (pas de défilement horizontal ni de texte coupé), U5 pour les filtres (44 px au moins), U12, U13 (images existantes du jeu), U15.
- **Partiel** : à 320 px, la liste commence vers le bas de l'écran (U1). La barre du haut et les onglets existants prennent la place ; le bouton « Vendre » reste sous 44 px, comme avant.
- **U14** : pas d'animation, ce n'est pas un mécanisme de jeu. **U17** : sans objet, aucune attente.
- Un défaut a été trouvé sur les captures et corrigé avant livraison : libellés superposés dans les boutons sur PC.

## API IA
Aucun appel IA, aucune image créée.

## Changelog joueur
`2026-12-29-inventaire-provenances` (nouveauté mineure). Pas d'annonce Bientôt : livré directement.

## Choix faits seul
- **Provenance déduite des tables du jeu** (blocs, lieux, cultures, ateliers), jamais des noms : un nouveau lieu ou une nouvelle culture se classe seul. Un nouvel atelier se déclare en une ligne.
- **Graines** : Expéditions seulement, car c'est leur seule source aujourd'hui (#227 pourra ajouter la récolte).
- **Boutique, missions et runes** ne sont pas citées comme provenance : elles donnent des objets déjà classés ailleurs.
- **Filtre remis sur Tout au rechargement du jeu**, pour qu'aucun objet ne semble avoir disparu.
- **« objets »** remplace « matériaux » dans le total, puisque les clés et sacoches y sont comptées.

## Fichiers
`server/resourceOrigins.js` (nouveau) ; déclarations dans `smelting`, `lithomancy`, `chestKeys`, `leather`, `crops`, `creatureExplore` ; `server/monuments.js` ; `public/js/monuments.js`, `public/js/main.js`, `public/css/monuments.css`.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien. Hors ticket : en italien, le reste de l'écran Inventaire est encore en anglais (tri, vente), comme avant.

## Nettoyage
Dossier de session (4,1 Mo), base de test (8,7 Mo) et worktrees du ticket et de la version livrée supprimés. Aucun échec. Branche conservée.
