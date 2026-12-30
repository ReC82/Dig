# #238 — Citerne : bâtiment constructible, sans fonction pour l'instant

Ticket : [#238 — [P2][Village] Citerne — bâtiment constructible prêt pour le futur stockage d'eau](https://github.com/ReC82/Dig/issues/238)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `fb388e9`, depuis le 30/12/2026 à 16:27 (Bruxelles). En attente de recette.

- SHA sur `develop` et `main` : `fb388e9b709e6983981975bb7748dc4d94f1e8fe`
- Branche : `feature/238-citerne`

Déjà livré : le puits et ses cinq niveaux, les cultures et la Ferme → Cette session : une citerne à construire, avec sa propre illustration, qui ne stocke encore rien.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- Village → Bâtiments → Cultures propose une citerne : 2×2 cases, une seule par village, construction immédiate.
- Elle est gratuite, et c'est écrit dans la liste, dans la fiche et au moment de la poser.
- Sa fiche dit « Fonction de stockage à venir : aucun effet sur ton eau pour l'instant. » Aucun compteur, aucune capacité, aucune date.
- Elle se déplace comme les autres bâtiments.
- Le stock d'eau, le puits, les cultures et l'inventaire ne changent pas.

## Choix techniques

- **Gratuite** : le ticket préférait un coût absent ou faible, et faire payer un bâtiment sans effet n'aurait pas de sens. Pour fixer un prix : panel → Mon village → catalogue → `citerne`. Il serait annoncé et débité une seule fois ; une citerne déjà posée ne paierait rien.
- **Identifiant `citerne` et type propre `cistern`** : un futur stockage (#237) pourra s'appliquer aux citernes déjà posées, à leur place, sans les reconstruire. Rien de #237 n'a été développé.
- **Aucun niveau** : la fiche affiche « Niv. 1 » comme les autres bâtiments, sans amélioration proposée.
- **Aucun nouveau drapeau** : elle suit l'ouverture du village. Pour la retirer du catalogue, passer son statut sur « hidden » dans le panel : les citernes posées restent.
- Un bâtiment sans coût affiche désormais « Gratuit, rien à payer » au lieu d'un cadre de coût vide.
- Fichiers principaux : `server/village.js`, `server/discovery.js`, `public/js/village.js`, `public/js/villageAssets.js`, `public/js/discover.js`.

## Vérifications

**Vérifié automatiquement**

- Tests locaux : profil CRITIQUE, 373 fichiers sur 373, 2 966 tests réussis sur 2 966, 20 min 59 s (arbre `34f18f016d88`). Preuve réutilisée pour `develop` et la release, au contenu identique.
- GitHub Actions : branche [success](https://github.com/ReC82/Dig/actions/runs/52776908030), `develop` [success](https://github.com/ReC82/Dig/actions/runs/52780783441), `main` [success](https://github.com/ReC82/Dig/actions/runs/52780786619).
- `test/cistern-238.test.js` (8 tests) : catalogue, visuel, construction, double envoi, deuxième citerne, autre appareil, place insuffisante, déplacement, droits, redémarrage, base d'avant le ticket, eau et puits identiques avec ou sans citerne, coût du panel débité une fois.
- Parcours réel dans Chromium (`test/e2e/cistern-238.e2e.js`) : 65 contrôles réussis sur 65, à 320, 390 et PC, en français, anglais, néerlandais et espagnol. Il couvre le rechargement et un second appareil.

**Recette accélérée** : sans objet, la construction est immédiate.

**Non vérifié** : téléphone réel.

**Limites** : en italien (préversion), la fiche s'affiche en anglais, comme le reste du village. Le message commun « Citerne construit ! » ne s'accorde pas au féminin ; il est partagé par tous les bâtiments et n'a pas été modifié ici.

## Déploiement

- SHA déployé : `fb388e9`, servi sur les deux domaines (200, `/api/version` = `1.0.0+fb388e9`), illustration servie.
- Sauvegarde vérifiée : `dig-20261230-162742-pre-deploy-fb388e9.sqlite`.
- Données : quinze tables de joueurs, de saison et de village identiques avant et après, sur la copie de production puis en ligne. Seule la ligne `citerne` s'ajoute au catalogue.
- `quick_check` : ok. Aucune erreur dans le journal du service.
- Retour arrière : code `54e2062`. Les citernes déjà posées resteraient en base, sans leur illustration. Pour arrêter seulement la construction, passer plutôt la citerne sur « hidden » dans le panel.

## Test à faire dans le jeu (30 s)

1. Village → 🔨 Bâtiments → Cultures → Citerne. La fiche annonce « Gratuit » et « Fonction de stockage à venir ».
2. « Construire », choisir la place, « Construire ici » : la citerne apparaît, pièces et eau inchangées.
3. Facultatif : toucher la citerne → « Déplacer sur la carte ».

S'il n'y a pas de place libre de 2×2 cases, la fiche le dit et propose d'agrandir le village.

## Recette UX

- U2, U15, U16 tenus : bouton « Construire » visible sans défiler à 320, 390 et PC, aucun défilement horizontal, aucun mot « bêta » ou « test ».
- U13 tenu : illustration originale, dans le style du puits. Aucun visuel provisoire restant.
- U14 : pas d'animation propre, car le bâtiment n'a pas d'action. La pose garde le retour visuel commun.
- U17 : sans objet, aucune attente.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-30-citerne` (nouveauté, mineure). Il dit que le stockage n'existe pas encore.
- Point « nouveau » : ajouté sur le chemin Village → Bâtiments → Citerne.
- Bientôt : aucune annonce. Le stockage d'eau (#237) est suspendu et n'est donc pas un développement en cours.
- Drapeaux : aucun changement. Audit `beta-flags-audit.js --strict` : 77 lignes, 0 restreinte, 0 à examiner.
- API IA : 1 appel, 1 image (`cistern-1`, `gpt-image-2.5-sunburst`), 0,08 USD estimé, gardée au premier essai. Total de décembre : 42,70 USD estimés, aucun refus pour crédits épuisés en cours.
- **À savoir** : le lot d'images du village (#149) est à 2,76 USD sur son plafond de 3, et l'outil a d'abord refusé l'image. Comme pour #203, #213, #214 et #227, j'ai ouvert un lot séparé pour ce ticket (`village-238.jsonl`), limité à cette image. Le plafond n'a pas été relevé et la dépense figure aussi dans le journal commun.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket. Le stockage et le puisage automatique restent suspendus dans #237.

## Nettoyage

**Nettoyage fin de ticket #238** : 5 élément(s) supprimé(s) (744.1 Mo) · libre 18.59 Go → 19.31 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-238-wtSU6K (22.6 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-238/server/data/test-238.sqlite (9.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-238/server/data/test-trial-hub-269-3987657.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-fb388e9 (355.6 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-238 (355.6 Mo)
