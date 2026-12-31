# Ticket #284 : la carte du village s'étend avec le village

Ticket : [#284, [P1][Village/Carte] Étendre dynamiquement la forêt et les parcelles autour du village](https://github.com/ReC82/Dig/issues/284)

**EN LIGNE — BÊTA RÉELLE (tous)**. SHA servi : `65f9db8`.

**État réel** : déployé en production (SHA `65f9db8e4ec8c284010350f911039abfef4bfedc`, aussi sur `develop`), en attente de recette. Branche : `feature/284-carte-extensible`. Classement : après lancement.

Déjà livré : 49 parcelles possibles (#258), sur une carte fixe de 7 × 7 → Cette session : la carte n'a plus de bord, la forêt précède toujours tes parcelles, et des nuages remplacent le vide noir.

## Ce qui bloquait vraiment

Ce n'était pas seulement un effet de zoom. Le serveur limitait la carte à 7 parcelles sur 7, avec ton terrain au centre : trois parcelles au plus dans chaque direction.

- Dès la maison niveau 6, tes règles permettent une parcelle à distance 4. Tout droit vers le nord, le sud, l'est ou l'ouest, le serveur l'aurait refusée.
- Au niveau 3, les parcelles les plus au nord auraient touché le bord noir.
- Les 49 parcelles tenaient, mais seulement en remplissant le carré, coins compris.

## Résultat

- **Aménager plus loin** : la carte continue dans les quatre directions. Coûts, durées, niveaux de maison et parcelles voisines obligatoires : inchangés.
- **Forêt en avance** : une rangée complète de forêt, coins compris, entoure toujours les parcelles que tu peux aménager ou qui portent un cadenas. Une deuxième se fond dans les nuages. Le décor s'étend dès le lancement des travaux.
- **Nuages** : une nappe peinte dans le style du village remplit tout l'écran, même au zoom minimum. Elle est immobile. Elle ne couvre jamais une parcelle utile, un cadenas, un bâtiment ou une culture.
- **Rien ne bouge** : mêmes positions pour la maison, les bâtiments, les cultures et les chantiers. La vue n'est pas recentrée quand la carte grandit.
- Toucher les nuages ne fait rien. Toucher la première rangée de forêt explique toujours ce qu'il manque.

## Limites

- La carte s'arrête à 24 parcelles de la maison dans chaque direction. C'est plus que tout ce que le panel permet (14 de distance, 225 parcelles).
- Le maximum en jeu reste 49 parcelles. Au-delà, il suffit d'un réglage du panel : essayé à 61 en test, pas activé.
- Non vérifié : un vrai téléphone, et une vraie extension de plusieurs heures en production.

## Données des joueurs

Aucune migration et aucune donnée réécrite. Les nouvelles parcelles au nord et à l'ouest ont des coordonnées négatives, que la base accepte déjà.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 396/396 fichiers, 3175/3175 verts en 22 min 10 s (arbre `06b4e64fd2dc`). Preuve réutilisée sur `develop` et sur la release, au contenu identique.
- **GitHub Actions** : succès sur la [branche `6bfd7c6`](https://github.com/ReC82/Dig/actions/runs/52972379240), sur [develop `65f9db8`](https://github.com/ReC82/Dig/actions/runs/52975593339) et sur [main `65f9db8`](https://github.com/ReC82/Dig/actions/runs/52975901395).
- **Version servie** : `1.0.0+65f9db8`, sur les deux domaines.
- **Copie de la base de production** : 18 tables joueurs et village identiques avant et après démarrage.

- `test/village-map-284.test.js` : dans les quatre directions, aménager au-delà de l'ancien bord, construire, déplacer, cultiver ; double envoi débité une fois ; deuxième appareil en retard refusé ; refus 1 ms avant l'heure ; 17 à 49 parcelles atteignables même en privilégiant un seul côté ; 61 parcelles par réglage ; ancienne partie intacte au redémarrage.
- Navigateur, parcours `village-map-284` : 60 contrôles réussis à 320, 390, 430, 820 et 1280 px. Il couvre une partie à 11/13 comme sur ta capture, 49 parcelles, une ligne de 25, les bords et les angles, le zoom minimum et deux appareils.
- Parcours existants `village-house-258` et `village-parallel-233` : réussis.
- Temps de dessin, mesuré sur PC sans carte graphique : 3 à 9 ms sur les tailles téléphone, 4 à 13 ms sur PC. L'ancienne carte prenait 1 à 4 ms.
- Deux anciens parcours ne vont pas au bout. `village-terrain-173` cherche un bouton retiré du catalogue, et échoue pareil sur l'ancien code. `village-149` cherche un navigateur absent de cette machine. Je ne les ai pas réparés.

## Déploiement

- Mis en service le 31/12/2026 à 14:47 (Bruxelles) : `b13c60b` → `65f9db8`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261231-144740-pre-deploy-65f9db8.sqlite`.
- Après déploiement : les 18 tables contrôlées sont identiques à la sauvegarde, base saine, aucune erreur au journal.
- Audit des drapeaux (`--strict`) : 93 lignes, 1 restreinte, déjà documentée (la magie du mineur, #263).

**Retour arrière** : revenir au code `b13c60b`. Si un joueur a déjà aménagé au-delà de l'ancien bord, ses parcelles et bâtiments restent en base, mais l'ancienne carte ne les afficherait pas : mieux vaut alors corriger que revenir en arrière.

## À essayer dans le jeu

1. **Village → bouton ⤢ (tout voir)** : ton village entouré de forêt, puis de nuages. Fais glisser la carte vers le haut et vers le bas : aucun bord noir.
2. **Quand ta maison est au niveau 3**, tes 13 premières parcelles acquises : touche une parcelle « + » tout en haut → **Aménager cette parcelle** (2 000 000 de pièces, 40 grès, 5 planches, 3 lingots, 2 fragments, 12 h). Dès le lancement, la forêt s'étend au-dessus.

## Recette UX

Captures relues à 320, 390 et 1280 px.

- U2, U15, U16 tenus : aucun texte ajouté, commandes lisibles sur les nuages, aucun défilement horizontal.
- U13 tenu : nuages peints dans le style du terrain, aucun visuel provisoire.
- U14 : décor immobile, donc rien à couper pour « réduire les animations ».

## API IA

Un appel, `gpt-image-2.5-flare`, environ 0,07 USD : la texture de nuages. Journal du lot : `village-284`. Aucun refus de crédit en cours.

## Changelog, Bientôt, drapeaux

- Changelog : `2026-12-31-carte-du-village` (mineure).
- Bientôt : aucune annonce, l'évolution est active dès la livraison.
- Drapeaux : aucun changé.

## Choix faits seul

- Coordonnées négatives plutôt qu'une carte agrandie et recentrée : agrandir aurait déplacé tous les villages.
- Deux rangées de forêt visibles, dont une dans la brume : assez pour voir venir la suite, sans charger le téléphone.
- Image de nuages plutôt que nuages calculés : mes deux essais calculés ressemblaient à des bulles, puis à de l'eau.
- Dans le panel, « Grille » s'appelle maintenant « Repère de départ » : ce réglage, verrouillé, ne limite plus la carte.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien pour ce ticket.

## Nettoyage

**Nettoyage fin de ticket #284** : 2 élément(s) supprimé(s) (161.3 Mo) · libre 17.57 Go → 17.73 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-284-vsAO5C (160.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-284/server/data/test-trial-hub-269-501759.sqlite (940 Ko)
- conservé : /home/ubuntu/dig-worktrees/ticket-284 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport ; la branche est conservée.
