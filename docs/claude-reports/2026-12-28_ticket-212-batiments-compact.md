# Ticket #212 — [P2][Village] Catalogue compact : construire / améliorer, catégories par icônes

https://github.com/ReC82/Dig/issues/212 · Session DIGORCH du 28/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `374f2bf`. En attente de ta recette. Classement : après lancement.

Déjà livré : le catalogue par catégories avec coûts et contrôle de la place (#200) → Cette session : une page beaucoup plus légère, avec une vue « Améliorer ».

### Test à faire en jeu (2 min)
1. Recharge → Village → **marteau**. Tu vois « Construire | Améliorer », puis une rangée d'icônes. Ta maison, ta Forge et tes autres bâtiments au nombre maximum ne sont plus dans Construire.
2. Touche une icône, puis un bâtiment : coût, place et bouton **Construire** apparaissent. **Construire** → **Annuler** : tu reviens au détail et rien n'est débité.
3. **Améliorer** → tu dois voir Incubateur, Forge et Atelier d'artisanat, sans la maison (déjà au maximum). Touche la Forge : sa fiche habituelle s'ouvre sur l'amélioration. **Retour** ramène à la liste, puis à la carte au même endroit.

## Ce qui a changé
- **Construire** ne montre que ce qui peut encore être bâti. Un bâtiment au nombre maximum disparaît. S'il manque de la place ou des ressources, il reste visible avec son motif, et le bouton du détail est éteint. Un bâtiment pas encore ouvert affiche « Bientôt ».
- **Améliorer** liste les bâtiments posés qui ont un prochain niveau réellement ouvert, ou des travaux en cours : niveau actuel → suivant, durée, état, compte à rebours. Un bâtiment au niveau maximum n'y est pas et reste accessible sur la carte.
- **Catégories** : cinq icônes sur une seule rangée, même en 320 px, avec le nom de la catégorie choisie dessous.
- **Lignes** : miniature, nom, taille et état court. Description, coûts, raccourci Boutique et « Agrandir le village » sont dans le détail.
- **Entrepôt et Atelier** portent « Fonction à venir ».
- **Liens directs** (« Construire l'incubateur », puits, sanctuaire…) : ils ouvrent maintenant le détail du bâtiment.
- **Italien** (préversion) : cette page est traduite. Les noms et descriptions des bâtiments, qui viennent du serveur, y sont en anglais au lieu du français.

Fichiers : `public/js/village.js`, `public/css/village.css`. **Aucun fichier serveur de jeu modifié** : coûts, durées, limites, placement et débits sont ceux du #200.

## Choix faits seul
- **Titre « Bâtiments »** : « Construire » aurait répété le bouton placé juste dessous.
- **Pas de catégories dans Améliorer** : la liste est courte.
- **La Forge s'ouvre sur sa fiche**, même si des lingots attendent dans la Fonte.
- **Monuments** : pas de catégorie ici, ils ont déjà leur bulle et leur page (#210).
- **Pas de point rouge** : Améliorer est un raccourci vers des améliorations qui existaient déjà.

## Validation
- **Tests locaux** : profil STANDARD, 68/316 fichiers, 639/639 tests verts en 1 min 44 s (arbre `37c0aa5b7dc3`). Preuve réutilisée pour develop et la mise en ligne, arbre identique. Un premier passage avait échoué sur un test de la Fonderie qui comptait les boutons du catalogue : test adapté, car l'entrée est devenue une ligne.
- **GitHub Actions** : suite complète verte sur `374f2bf` (develop) avant la mise en ligne — https://github.com/ReC82/Dig/actions/runs/52193907941
- **Version servie** : `1.0.0+374f2bf` sur les deux adresses.
- **Tests ajoutés** : 3 dans `test/village-catalog-200.test.js`. Ils couvrent le quota atteint, le manque de place ou de ressources, plusieurs exemplaires, le niveau maximum, les travaux et les textes en cinq langues.
- **Parcours navigateur** `village-catalog-200.e2e.js` : 98 contrôles verts en 390, 320 et PC, cinq langues. Il couvre aussi le double clic (un seul débit), l'annulation, la requête forcée refusée, la fin des travaux et le Retour du téléphone.
- **Autres parcours manuels** (hors CI) :
  - verts : Fonderie, Rendement, Forge, lithomancie, bandeau bêta ;
  - `keys-182` et `terrain-173` s'arrêtent aussi avec le code précédent ; `house-193` garde son échec connu depuis le #199 ;
  - `crops-171`, `well-172` et `alchemy-169` échouent, et s'arrêtaient aussi avec le code précédent. Ces essais tournaient à plusieurs sur le même serveur : je ne peux pas en conclure plus ;
  - `event-incubator-168` et `village-149` : sélecteurs adaptés, non relancés.
- Non testé sur un téléphone réel.

## Données et déploiement
- Aucune migration, aucune écriture. Copie de la base de production : empreintes identiques après démarrage, copie supprimée. En production : contrôle de la base « ok », mêmes nombres de lignes qu'avant (comptes, sauvegardes, classements, bâtiments, inventaire), aucune erreur au journal.
- Sauvegarde vérifiée : `dig-20261228-012340-pre-deploy-374f2bf.sqlite`.
- Retour du code : `f7beae1`.

## Recette UX (320 / 390 / PC, captures relues)
- **Tenus** : U1, U2 (aucun défilement latéral, mesuré), U3, U4, U5 (44 px au moins), U6 à U9, U11, U12, U15, U16.
- **U13 non tenu** : Entrepôt, Atelier, Fontaine et Parcelle cultivable gardent leur pictogramme, comme l'icône Décorations. Le ticket demandait de ne pas générer d'image sans nécessité ; elles restent à joindre au rattrapage #167.
- **U14** : pas de nouveau mécanisme, donc pas de nouvelle animation.

![Construire en 390 px](img/2026-12-28_ticket-212-construire-390.jpg) ![Améliorer en 390 px](img/2026-12-28_ticket-212-ameliorer-390.jpg) ![Détail en 320 px](img/2026-12-28_ticket-212-detail-320.jpg) ![PC](img/2026-12-28_ticket-212-pc.jpg)

## API IA
Aucun appel IA.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-28-village-batiments-compact` (nouveauté, mineure), publié après 10 min de service.
- Bientôt : rien à annoncer ni à archiver, livré dans la même session.
- Drapeaux : aucun changement.

## Décisions et suites
Aucune décision utilisateur nécessaire. Il ne reste rien à réaliser dans ce ticket.

## Nettoyage
Dossiers de session supprimés (255,8 Mo), serveurs et bases de test arrêtés et supprimés, worktree de release retiré. Aucun échec. Le worktree du ticket est retiré après l'intégration de ce rapport.
