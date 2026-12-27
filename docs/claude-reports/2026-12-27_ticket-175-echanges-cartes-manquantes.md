# Ticket #175 — Échanges : cartes manquantes d'abord, publication compacte

Ticket : [#175 — [P3][UX Échanges] Parcours de publication compact, cartes manquantes et bascule cartes possédées](https://github.com/ReC82/Dig/issues/175)
Session du 27/12/2026. Classement : **Après lancement**.

## État réel

**EN LIGNE — BÊTA RÉELLE (tous) — `28ba58a`, en attente de recette**

Déjà livré : échanges publics et privés (#93), fiches-cartes et raccourci « Échanger un double » (#137).
Cette session : cartes manquantes proposées en premier, bascule corrigée, saisie d'une offre raccourcie.

## Cause réelle de la liste vide

Audit en lecture seule de la base de production, le 27/12/2026 :

- La liste ne contenait que les cartes **possédées par le demandeur** ou dont **un double existait déjà quelque part**.
- Il n'existe que **4 exemplaires supplémentaires** dans tout le jeu, et ils sont **tous sur ton compte**. La liste se réduisait donc à tes propres cartes.
- Il te manque pourtant **24 cartes parues** : 3 de décembre (28/31) et 21 de novembre (9/30).

| Situation | Constat |
|---|---|
| Aucune carte manquante | Non, 24 manquent |
| Aucune carte manquante en circulation | **Oui, c'est la cause** |
| Aucun double chez un partenaire | Oui aussi, personne d'autre n'a de double |
| Bug de filtre | Non pour la liste. Oui pour le bouton « Voir aussi… », qui ne changeait jamais de libellé |

Le serveur acceptait déjà une demande sans double disponible. Seule la liste proposée était trop étroite.

## Avant / après

| | Avant | Après |
|---|---|---|
| Cartes recherchées | Liste vide | Toutes les cartes manquantes des mois commencés, en premier et seules par défaut |
| Aucun double disponible | « Aucune autre carte en circulation » | « Aucun joueur n'a de double de ces cartes pour l'instant. Ton offre attendra 48 h. » |
| Double disponible chez un joueur | Non indiqué | « ✅ Double disponible », en tête de liste |
| Cartes possédées | Bouton en bas, libellé fixe | Une bascule en tête : « Afficher / Masquer les cartes que j'ai (n) » |
| Carte donnée | Grand bloc, puis de nouveau dans la liste | Une ligne avec « Modifier » |
| Confirmation | Au bout de la longue liste | La liste se replie, puis aperçu « Tu donnes ⇄ Tu reçois » et bouton visible sans défiler |

- Le même parcours sert à l'offre publique, à la proposition privée et à la contre-proposition.
- En privé, seuls les doubles réellement échangeables du partenaire apparaissent.
- Masquer les cartes possédées ne retire jamais la carte déjà choisie : elle reste affichée.
- Un filtre par mois et une recherche (numéro, rareté, nom) apparaissent quand la liste dépasse 8 cartes.
- Bandeau « Carte choisie » réduit à une ligne ; « ‹ Collection » passe à côté des quotas ; les noms ne sont plus coupés.

### Cartes jamais trouvées : identité masquée

Une carte manquante montre **son numéro, sa rareté et son mois**, jamais son nom, son image ni son histoire. L'identifiant technique, qui contient souvent le nom, est remplacé par une référence opaque. Le masquage s'applique aussi à « Envoyées » et à la carte demandée dans l'offre d'un autre joueur.

Jamais proposées ni acceptées : cartes d'un mois à venir (janvier compris), brouillons, cartes retirées jamais obtenues.

**Limite voulue** : une carte **offerte** par un autre joueur garde son nom et son image, comme avant. Il faut voir ce qu'on reçoit avant d'accepter.

### Fichiers

`server/souvenirInventory.js`, `public/js/trades.js`, `public/css/trades.css`, `test/trades-compact-175.test.js`, `test/souvenir-trades-public-offers-93.test.js`, `test/e2e/trades-compact-175.e2e.js`, `server/content/changelog/2026-12-27-echanges-cartes-manquantes.json`.

## Livraison

- Branche `feature/175-echanges-compact` (`76701dd`), `develop` et `main` : `28ba58af2c4a623ff888bdc59c9894000e73397a`.
- Déployé le 27/12/2026 à 01:54 (Bruxelles). Version servie sur les deux domaines : `1.0.0+28ba58a`.
- Sauvegarde vérifiée : `dig-20261227-015357-pre-deploy-28ba58a.sqlite`.
- Copie de la base de production : démarrage sain, empreintes identiques. Sur cette copie, ton compte voit 24 cartes manquantes (3 + 21), toutes masquées.
- Après déploiement : empreintes identiques à celles relevées avant, `quick_check` ok, aucune erreur au journal.
- Retour arrière : `5f73af9`, code seul, aucune donnée à reprendre.

![Cartes manquantes, 390 px](img/2026-12-27_ticket-175-manquantes-390.png)
![Aperçu et confirmation, 320 px](img/2026-12-27_ticket-175-apercu-320.png)

(Captures d'un serveur de test, comptes fictifs.)

## Vérifications

- **Tests locaux** : profil CRITIQUE, 297/297 fichiers, 2275/2275 verts en 14 min 48 s (arbre `f2f8a2d64204`). Preuve réutilisée pour develop et la release.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52032478464) success, [develop](https://github.com/ReC82/Dig/actions/runs/52034150921) success, [main](https://github.com/ReC82/Dig/actions/runs/52034394153) success.
- **Version servie** : `1.0.0+28ba58a`.

- Parcours navigateur réel : **48/48** à 320, 390 et 1280 px. Il couvre le compte avec cartes manquantes, le compte complet, la bascule dans les deux sens, le choix manuel et depuis la grille, la publication, l'annulation, le bouton Retour, les 4 langues, et **un échange public conclu entre deux comptes de test**.
- Tests serveur : double réservé ou joueur suspendu non « disponible », mois à venir, brouillon, carte retirée et référence inventée refusés, rien de réservé après un refus. L'acceptation simultanée par deux joueurs reste couverte par le test #93.
- **Non vérifié** : téléphone réel, échange conclu entre deux vrais comptes en production, choix depuis la fiche d'une carte (même code que la grille, non rejoué dans ce parcours).

Rejouer : `node --test test/trades-compact-175.test.js`, puis l'en-tête de `test/e2e/trades-compact-175.e2e.js`.

## Données des joueurs

Aucune migration, table, colonne ni réglage modifié. Rareté, bonus, tirages, quotas, durée de 48 h, réservation et protection du dernier exemplaire sont inchangés. Ton offre en cours (Pull contre Képi) n'a pas été touchée par cette session ; elle expire d'elle-même le 27/12 à 15:24.

## Test à faire dans le jeu (2 min)

1. Recharger la page, puis Collection → 🔄 Échanges → « ＋ Publier une offre ».
2. Choisir un double : 24 cartes « Carte n° … » doivent apparaître.
3. Toucher « Afficher les cartes que j'ai » : le libellé devient « Masquer… ».
4. Choisir une carte : l'aperçu et « Publier l'offre » sont visibles sans défiler. « Annuler » ne publie rien.

## Recette UX

- Tenus : U1 à U4, U6 à U9, U11, U12 (captures réelles 320 / 390 / PC).
- **U5 non tenu partout** : le bouton de confirmation fait 44 px, mais « Modifier », la bascule et les filtres font 32 à 36 px, comme les autres boutons de l'onglet.
- U10 et U13 : aucun nouvel élément de jeu, dos de carte existant réutilisé. U14 : repli de la liste et aperçu, sans animation ajoutée.

## API IA

Aucun appel IA.

## Changelog et Bientôt

- Changelog : `2026-12-27-echanges-cartes-manquantes` (correction, mineure, inscrits).
- Bientôt : aucune annonce, les échanges sont déjà actifs. Drapeaux : aucun changement.

## Choix faits seul

- **Toutes** les cartes manquantes sont masquées, même celles qui circulent : une seule règle, la plus prudente.
- Le numéro est affiché sur ces cartes, comme le ticket l'autorise ; sans lui, deux cartes de même rareté seraient impossibles à distinguer.
- La phrase de confirmation ne répète plus les noms, déjà visibles dans l'aperçu : elle dit seulement que le double est réservé et pour combien de temps.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à faire

Ta recette en jeu. Rien d'autre dans ce ticket.

## Nettoyage de fin de ticket

2 éléments supprimés (291,8 Mo) : dossier de session (9,4 Mo) et worktree du ticket (282,4 Mo). Worktree de release supprimé après le déploiement. Conservés 0, échecs 0. Branche conservée.
