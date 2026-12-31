# #290 — [P2][DA/Village] Nuages animés et bâtiments en activité

https://github.com/ReC82/Dig/issues/290

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `db4ca12` (31/12/2026 21:33). En attente de recette. Classement : **après lancement**.

Déjà livré : carte du village sans bord, avec une brume immobile (#284) → Cette session : la brume dérive doucement, et un bâtiment qui travaille se voit sur la carte.

## À essayer dans le vrai jeu (1 à 2 min)

1. Recharge le jeu, puis **Village** → bouton **⤢** (vue globale) : la brume glisse lentement, son bord ne bouge pas.
2. Ouvre un atelier (Fonderie, Alchimie → Potions, Scierie, Puits…), lance une fabrication au coût et à la durée habituels, puis **Retour**. Zoome un peu avec **+** : l'effet est sur ce bâtiment.
3. Quand c'est fini, l'effet s'arrête et la pastille « prêt » habituelle apparaît, même sans rien toucher.

Il n'y a pas d'essai rapide séparé : l'effet apparaît dès le lancement d'une fabrication.

Preuves : [boucle animée](ticket-290/boucle.webp) (images prises à intervalle irrégulier : la vitesse exacte se juge en jeu), [avant](ticket-290/avant-1280.webp), [après](ticket-290/apres-1280-zoom.webp), [téléphone 390](ticket-290/apres-390.webp), [téléphone 320](ticket-290/apres-320-zoom.webp).

## Ce qui a changé

| Bâtiment | Effet quand il travaille |
|---|---|
| Forge, Fonderie | fumée depuis la vraie cheminée, lueur du foyer |
| Atelier d'alchimie | fumée verte du tuyau, chaudron lumineux, étincelles |
| Pharmacie | fumée claire de la cheminée |
| Atelier des arcanes, Sanctuaire | aura violette ou bleue autour du cristal, étincelles |
| Artisanat, Mécanique, Maroquinerie, Scierie | éclats ou copeaux sur l'établi, aucune fumée |
| Incubateurs | lueur douce autour de l'œuf |
| Puits | rides sur l'eau pendant qu'un seau se remplit |
| Camp d'entraînement, chantiers | un peu de poussière au sol |
| Composteur | petites lueurs vertes |

- **Vrai travail seulement** : l'effet suit l'état donné par le serveur et s'arrête à l'échéance, même hors ligne. Prêt, en pause, froid ou inactif : aucun effet. Un seul effet par bâtiment.
- **Rien n'est caché** : les calques ne reçoivent aucun clic. Pastilles et jauges restent toujours visibles. Si un bâtiment touche le nord, la fumée se couche sur son propre toit.
- **Petite taille** : sous 22 px de côté, l'effet local disparaît ; la brume continue.
- **Animation arrêtée** : onglet caché, écran d'un bâtiment, catalogue ouvert, déplacement d'un bâtiment, village quitté. Image fixe si le téléphone demande moins d'animations ou si sa batterie est faible.
- **Retour arrière dans le panel** : Config → 🎨 Affichage → **Village animé** (`village_fx`, défaut `on`), séparé des lanternes, pris en compte au prochain chargement.

Aucune règle, aucun prix ni aucune donnée de joueur ne change. Feuilles des cultures : non animées (facultatif dans le ticket).

Fichiers : `public/js/villageLife.js` (nouveau), `public/js/villageMist.js`, `public/js/village.js`, `server/gameLook.js`, `server/db.js` (réglage), `public/admin/admin.js`, `test/village-life-290.test.js`, `test/e2e/village-life-290.e2e.js`.

## Choix techniques

- **Deux calques et une seule horloge** (12 images/s au plus). La carte n'est jamais redessinée par l'animation. La brume n'est redessinée que lorsqu'elle a bougé de 0,8 px.
- **Dessin calculé, pas d'image IA ni de vidéo** : quelques taches douces réutilisées suffisent.
- **Points d'ancrage relevés sur les images actuelles** : une nouvelle image de bâtiment demande une nouvelle ligne, sinon aucun effet. Un test le vérifie.
- **Arcanes** : l'effet ne se verra que sur le compte du propriétaire, seul à avoir la magie réelle (#263).

## Vérifications

- **Tests locaux** : profil CRITIQUE (`server/db.js` touché), 404 fichiers sur 404, 3244/3244 verts en 22 min 45 s. Arbre `2ea733bc09fe`, preuve réutilisée pour develop et la release.
- **GitHub Actions** : branche : success, https://github.com/ReC82/Dig/actions/runs/53030683197 · develop : success, https://github.com/ReC82/Dig/actions/runs/53033736122 · main : success, https://github.com/ReC82/Dig/actions/runs/53034043367
- **Parcours navigateur** (serveur et base de test) : `village-life-290` 28/28 : lots réels, échéance hors ligne, réouverture, pause, rotation, zoom, mouvement réduit, onglet caché, réglage du panel, 320, 390 et PC. Parcours voisin `village-map-284` (vues) : 30/30, lancé avant le dernier réglage de cadence de la brume.
- **Fluidité** (Chromium sans carte graphique) : déplacement de la carte aussi rapide qu'avant (médiane 20 à 24 ms contre 23 à 27 ms, mesurée avant ce même réglage, qui allège encore le dessin). Au repos, avec 49 parcelles et 95 bâtiments, processeur bridé à un quart : 12 à 15 % occupé.
- **Brume** : bord fixe (variation d'opacité nulle), variation de lumière jusqu'à 17 % par endroits en 2,5 s.
- **Passage de minuit** : testé par calcul (échéance de part et d'autre de minuit).
- **Non vérifié** : téléphone réel, consommation réelle de batterie.

## Recette UX

Captures relues à 320, 390 et PC. U2, U15, U16 tenus : aucun texte ni bouton ajouté, aucun défilement. U13 : aucun nouvel objet, donc aucune image à créer. U14 tenu : retour visuel dans l'élément concerné, sans flash, mouvement réduit respecté.

## API IA

Aucun appel IA.

## Déploiement

- `95e1f0f` → `db4ca12`. Sauvegarde vérifiée : `dig-20261231-213309-pre-deploy-db4ca12.sqlite`.
- Copie de la base : empreintes identiques avant et après démarrage, un seul réglage ajouté (`village_fx` = `on`). Après la mise en ligne : mêmes empreintes que la sauvegarde, `quick_check` ok, les deux adresses répondent 200, aucune erreur au journal.
- Retour arrière : panel → Config → Affichage → Village animé → `off` ; ou code `95e1f0f`. Sans effet sur les données.
- Drapeaux : aucun changement. L'audit ne signale rien à examiner.

## Annonces

Changelog : `2026-12-31-village-anime` (nouveauté, mineure). Bientôt : rien à ajouter, la fonction est déjà active.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à faire

Rien d'obligatoire. Possible plus tard, sur demande : léger mouvement des cultures.

## Nettoyage

**Nettoyage fin de ticket #290** : 4 élément(s) supprimé(s) (575.8 Mo) · libre 16.83 Go → 17.38 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-290-w6i2wj (131.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-290/server/data/test-290.sqlite (10.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-290/server/data/test-trial-hub-269-700902.sqlite (956 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-db4ca12 (433.2 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-290 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
