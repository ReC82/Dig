# Ticket #176 — Filtrer les bonus des souvenirs par bloc et par jour

Ticket : [#176 — [P3][UX Collections] Filtrer les bonus des souvenirs par matériau et jour de la semaine](https://github.com/ReC82/Dig/issues/176)
Session du 27/12/2026. Classement : **Après lancement**.

## État réel

**EN LIGNE — BÊTA RÉELLE (tous) — `9fb984b`, en attente de recette**

Déjà livré : résumé compact des bonus et archives par mois (#114).
Cette session : filtres par bloc et par jour dans le détail « Voir tous mes bonus ».

## Ce qui change pour le joueur

Dans Collection → Événements → « Voir tous mes bonus » :

- **Un sélecteur de bloc** : tous les blocs, une catégorie entière (Terre, Pierre, Minerai, Coffre, Gemme) ou un bloc précis du catalogue publié (Grès, Diamant…).
- **Sept boutons de jour**, du lundi au dimanche. Aujourd'hui est entouré en jaune. Toucher de nouveau le jour choisi revient à tous les jours.
- **Les deux se combinent.** Une ligne rappelle le choix (« Grès · samedi 2 janvier ») et « Tout afficher » efface les filtres.
- **Un tableau par effet** : Toujours, le jour choisi, Total.
- **Les souvenirs à l'origine des bonus**, archives comprises, avec leur mois et leurs conditions. Toucher une ligne ouvre la fiche du souvenir.

Le résumé compact n'a pas bougé. Sans filtre, le détail est le même qu'avant.

## Règles de calcul affichées

- Mêmes règles que le jeu : bonus généraux + catégorie + bloc exact, à la date de Bruxelles.
- Un jour choisi correspond à **sa prochaine date**, aujourd'hui compris. Une condition de mois ou de date est donc respectée.
- Un double ne compte pas deux fois. Un souvenir à deux effets n'a qu'une ligne par liste.
- Avec un bloc mais sans jour, aucun total général n'est affiché : additionner un bonus du lundi et un du samedi serait trompeur.
- Pour une catégorie entière, un bonus limité à un seul de ses blocs est listé à part et non compté. Aucun souvenir actuel n'est dans ce cas.
- Un souvenir non découvert n'apparaît jamais.
- Seuls les bonus des souvenirs sont comptés, pas ceux des trophées, de la Forge ou du statut Pionnier. Le détail du bloc (#174) montre déjà l'ensemble.

Choisir un jour est une simple consultation : ni l'heure du jeu, ni les bonus actifs, ni les réglages ne changent.

## Fichiers

`public/js/main.js`, `public/css/style.css`, `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js`, `test/souvenir-bonus-filters-176.test.js`, `test/e2e/souvenir-bonus-filters-176.e2e.js`, `server/content/changelog/2026-12-27-filtrer-bonus-souvenirs.json`.

Aucun fichier serveur, aucune migration, aucune donnée de joueur modifiée.

## Vérifications

- **Tests locaux** : profil STANDARD, 123/298 fichiers, 1036/1036 verts en 5 min 45 s (arbre `b2d7b57905b0`). Preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52035592485) success (Verdict STANDARD), [develop](https://github.com/ReC82/Dig/actions/runs/52036236762) success, [main](https://github.com/ReC82/Dig/actions/runs/52036480367) success.
- **Version servie** : `1.0.0+9fb984b` sur les deux domaines.

- **7 tests dédiés** : totaux comparés au moteur pour les 5 catégories, tous les blocs actifs et les 7 jours ; archives, doubles, second effet, bonus terminé, état vide, fuseau de Bruxelles, 5 langues.
- **Navigateur réel (Chromium), 28 contrôles, 3 passages verts** avec 35 souvenirs : 105 totaux identiques au moteur du jeu, partie inchangée après consultation.
- Le parcours a révélé deux défauts, corrigés : débordement du sélecteur sur téléphone et noms de catégories non traduits. Un échec intermittent venait du parcours lui-même, qui n'attendait pas le chargement des bonus.
- **Non vérifié** : téléphone réel.

Relancer les tests dédiés : `node --test test/souvenir-bonus-filters-176.test.js`.

### Recette UX

Captures relues en 320, 390 et 1280 px. Tenus : aucun débordement (3 largeurs × 5 langues), cibles d'au moins 44 px, aucun long texte, filtres seulement dans le détail, état vide expliqué, focus conservé, choix rappelé aux lecteurs d'écran.
Limite : à 320 px, il faut défiler pour voir le tableau sous les filtres. U13/U14 : aucun nouvel élément de jeu, donc ni image ni animation nécessaires.

### API IA

Aucun appel IA. L'italien a été rédigé dans la session.

## Déploiement

- Branche `feature/176-filtres-bonus-souvenirs`, SHA sur `develop` et `main` : `9fb984b`, déployé le 27/12/2026 à 02:13 (Bruxelles).
- Copie de la base : démarrage correct, empreintes identiques avant et après.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261227-021311-pre-deploy-9fb984b.sqlite`.
- Après déploiement : les deux domaines répondent 200, base `ok`, aucune erreur au journal, empreintes des joueurs identiques.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 28ba58a`, puis `sudo systemctl restart dig`. La base n'est pas concernée.

## Test à faire en jeu (2 minutes)

1. Recharge la page, puis Collection → Événements → « Voir tous mes bonus ».
2. Choisis **Grès**, puis touche **sam** : le tableau montre Toujours, Samedi et Total, et la liste donne les souvenirs liés au samedi.
3. Touche un souvenir : sa fiche s'ouvre. Ferme-la : le filtre est toujours là.
4. Touche **sam** de nouveau (tous les jours), puis « Tout afficher » : le détail complet revient.

## Annonces

- Changelog joueur : `2026-12-27-filtrer-bonus-souvenirs` (nouveauté mineure, inscrits).
- Onglet Bientôt : rien, la fonction est livrée active sans annonce préalable.
- Point rouge « nouveau » : rien, ce n'est pas une nouvelle zone du jeu.
- Aucun drapeau modifié.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien pour ce ticket, sauf ton essai.

## Nettoyage

Dossier de session supprimé (21,2 Mo), worktree de release et copie de la base supprimés, serveurs de test arrêtés, aucun échec. Le worktree du ticket est retiré après l'intégration de ce rapport ; la branche est conservée.
