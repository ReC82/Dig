# #240 — Six nouvelles plantes à découvrir, cultiver et utiliser

Ticket : [#240 — [P2][Agriculture] Enrichir les graines, cultures et récoltes illustrées](https://github.com/ReC82/Dig/issues/240)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous).** Version servie `a80af63`, depuis le 30/12/2026 à 22:16 (Bruxelles). En attente de recette.

- SHA sur `develop` et `main` : `a80af634a10f2b47369aa5cf0d2c7bc7168c00e0`
- Branche : `feature/240-cultures`

Déjà livré : neuf plantes cultivables, le puits, la Ferme, le champ conservé et l'engrais → Cette session : six plantes de plus, chacune avec sa graine, son lieu et un usage.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- Les Diglings peuvent rapporter **six nouvelles graines**, une par lieu d'expédition. Il n'y a toujours qu'une graine possible par sortie.
- Quatre plantes sont inventées pour Dig (cendrelle, perle des marais, prismefleur, givretille). Deux dérivent d'une plante connue (radis d'ambre, sauge de lune).
- Les plantes ordinaires donnent de l'**engrais** au composteur ; les rares donnent des **catalyseurs** à l'Atelier d'alchimie, sans gemme.
- Le choix de graine montre d'abord celles que tu as ; les autres sont repliées sous « Autres graines ». Chaque ligne dit à quoi sert la récolte.
- Une plante d'un lieu que le joueur n'a pas découvert n'apparaît nulle part : ni dans les graines, ni au composteur, ni à l'alchimie.
- Inchangés : les neuf plantes existantes, les stocks, les cultures en cours et les recettes déjà publiées.

## Les six plantes (barèmes réversibles)

| Plante | Lieu | Pousse | Eau | Récolte | Graine rendue | Usage |
|---|---|---|---|---|---|---|
| Radis d'ambre | Rives du lac | 6 h | 1 seau | 3–5 | 60 → 85 % | 2 + 1 herbes → 1 engrais, 20 min |
| Cendrelle | Lisière | 8 h | 2 | 3–5 | 60 → 85 % | 2 → 1 engrais, 10 min |
| Perle des marais | Marais lumineux | 12 h | 3 | 3–5 | 60 → 85 % | 3 + 2 herbes → 2 engrais, 30 min |
| Prismefleur (rare) | Carrière | 24 h | 3 | 2–4 | 45 → 70 % | 1 + 2 charbons → catalyseur I |
| Givretille (rare) | Hautes terres | 24 h | 3 | 2–4 | 45 → 70 % | 3 + 6 charbons → catalyseur II |
| Sauge de lune (rare) | Vallon aux lucioles | 24 h | 3 | 2–4 | 45 → 70 % | 6 + 12 charbons → catalyseur III |

- La première valeur de « graine rendue » est sans Ferme, la seconde est le maximum avec une Ferme améliorée.
- Raison : les ordinaires remplissent l'intervalle entre le blé (4 h) et les cultures longues. Les rares demandent une journée et remplacent les gemmes, pas le charbon.
- Où changer les valeurs : panel → Mon village → **Cultures** (pousse, eau, récolte, graine, recettes de compost), **Alchimie** (colonne « Recette cultivée »), et **Exploration** (chance de graine par lieu).

**Simulation** (`node tools/balance/crops-240-sim.js`) :

- Aucune graine existante n'est devenue plus rare, ni au niveau 1 ni au niveau 10 : la chance totale du lieu augmente pour faire de la place à la nouvelle.
- Chance de rapporter une graine, toutes confondues : 14,75 % à 27,25 % selon le lieu.
- Une récolte moyenne donne 2 à 2,7 engrais, ou 30 minutes de catalyseur.
- Limite : calcul sur les barèmes, pas sur l'usage réel des joueurs.

## Choix techniques

- Les tables de butin sont enregistrées en production : les graines y sont ajoutées par une décision appliquée une seule fois au démarrage (`issue240-new-seeds-2026-12-30`). Une graine déjà présente n'est pas réécrite.
- Les identifiants des plantes sont stables. Aucune table ni colonne ajoutée à la base.
- Pas d'essai rapide dédié : l'essai « Puits et cultures » montre déjà le même cycle, et ces essais sont facultatifs depuis le 30/12 (#219).
- Les arbres et buissons permanents restent dans #241.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 379 fichiers sur 379, 3018/3018 verts en 20 min 23 s (arbre `e19662044a64`). Preuve réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52837922778), [develop](https://github.com/ReC82/Dig/actions/runs/52841300695) et [main](https://github.com/ReC82/Dig/actions/runs/52841653304), tous « success ».
- **Version servie** : `1.0.0+a80af63` sur les deux domaines.
- **Tests ajoutés** (`test/new-crops-240.test.js`) : cycle complet de la graine à la replantation, deux appareils, coûts exacts des recettes, probabilités des graines existantes, lieux inconnus jamais dévoilés.
- **Navigateur** (`test/e2e/new-crops-240.e2e.js`) : 42 contrôles verts en 320, 390 et PC, en cinq langues. Les graines, bâtiments et récoltes de ce parcours sont posés directement dans une base de test.
- La relecture des captures a révélé trois défauts que les tests ne voyaient pas, corrigés avant la livraison : un sillon vide sur six champs, un ingrédient sans image au composteur, un « % » seul à la ligne.
- **Non vérifié** : téléphone réel, et une vraie expédition rapportant une de ces graines en production.

## Déploiement

- Répétition sur une copie de la vraie base : démarrage correct, graines ajoutées dans les six lieux, neuf tables identiques (comptes, sauvegardes, classements, saisons, ligues, clics, cultures, inventaire, expéditions), copie supprimée.
- Sauvegarde : `~/backups/dig/dig-20261230-221627-pre-deploy-a80af63.sqlite`.
- Après la mise en ligne : deux domaines en 200, `quick_check` ok, les neuf mêmes tables identiques à la sauvegarde, aucune erreur dans le journal, décision appliquée une fois.
- Retour arrière : version précédente `020bd64`. Elle ignore les nouvelles graines, mais les chances relevées des six lieux restent enregistrées : les remettre dans le panel (12,5 % ; 6,25 % pour les Hautes terres et le Vallon). Les récoltes déjà obtenues resteraient en stock, sans usage.

## Test à faire dans le jeu

1. Collection → Diglings → **Exploration** → Lisière ou Rives du lac. Durée et énergie habituelles, affichées avant le départ. La graine n'est pas certaine à chaque sortie ; les graines comptent dans la garantie du 10ᵉ retour.
2. Village → un champ vide → **Planter** : la nouvelle graine est en tête, avec « Sert à : engrais ».
3. Arrose : 1 seau pour le radis (6 h), 2 pour la cendrelle (8 h). Récolte ensuite 3 à 5 plantes.
4. Village → **Composteur** → « Cendrelle » ou « Radis d'ambre » : la récolte devient de l'engrais.

Attendu : trois dessins différents pour le champ (semé, en pousse, mûr), et la bonne image pour la graine, la récolte et l'ingrédient.

Visible tout de suite, sans attendre : un champ vide → Planter → « Autres graines ».

## Recette UX

Captures relues en 320, 390 et PC ; en 320 pour l'anglais, le néerlandais, l'espagnol et l'italien.

- Tenus : action principale visible, aucun débordement horizontal, graines non possédées repliées, chiffres jamais séparés de leur unité, aucun mot « bêta », lieux inconnus non dévoilés, illustrations définitives (U13).
- Animation (U14) : aucune ajoutée ; la récolte garde son animation existante.
- Non tenu, déjà signalé : sur téléphone, le titre est coupé dans l'en-tête commun du village.
- File graphique : aucun placeholder.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-30-six-nouvelles-plantes` (nouveauté, majeure).
- Bientôt : aucune annonce, la nouveauté est active dès la livraison.
- Drapeaux : aucun changé. Audit `beta-flags-audit.js --strict` : 80 lignes avant et après, 0 restreinte, 0 à examiner.
- API IA : 27 appels `gpt-image-2.5-sunburst`, environ 2,20 USD estimés : 24 images gardées, 3 premiers essais remplacés. Deux essais au plus par image. Total de décembre : 45,07 USD estimés, crédits non épuisés.
- Retouche sans IA : sur six champs, le dernier sillon était vide ; il reprend l'image du sillon voisin (`tools/village/fill-last-row.js`).

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage

**Nettoyage fin de ticket #240** : 3 élément(s) supprimé(s) (469.3 Mo) · libre 18.17 Go → 18.62 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-240-19IoCY (79.5 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-240/server/data/test-trial-hub-269-4172951.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-a80af63 (388.9 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-240 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- worktree du ticket supprimé après intégration de ce rapport
