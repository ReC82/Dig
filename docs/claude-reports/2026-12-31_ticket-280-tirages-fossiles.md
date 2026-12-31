# Ticket #280 — Tirages d'œufs fossiles perdus lors de sauvegardes rapprochées

- Ticket : [#280](https://github.com/ReC82/Dig/issues/280) — [P1][Minage/Diglings] Corriger les tirages d'œufs fossiles perdus lors de sauvegardes rapprochées
- **Statut : EN LIGNE — BÊTA RÉELLE (tous)** — déployé (SHA `07c2d92`), rien de particulier à essayer en jeu
- Déjà livré : œufs fossiles (10 % par bloc légendaire cassé à la main dès 250 m) → Cette session : ce tirage a lieu une fois et une seule, même quand deux sauvegardes se suivent de très près.
- Classement : **Après lancement** (aucune donnée en danger, mais des chances de gain étaient perdues).

## 1. Cause exacte

Le jeu sauvegarde après chaque coup utile. Quand deux sauvegardes arrivent à moins de 3 s d'écart, l'anti-autoclic ne juge pas encore les blocs cassés à la main : il attend la sauvegarde suivante (`processAntiCheat`, action `pending`).

Le tirage fossile (`creatures.processSave`) n'attendait pas avec lui :

1. **Sauvegarde trop proche** : le légendaire est compté comme matériau, mais son bloc manuel n'est pas encore validé. Aucun tirage, et pourtant le repère du tirage avançait.
2. **Sauvegarde suivante** : le bloc manuel est validé, mais le légendaire est déjà « vu ». Aucun tirage non plus.

Le bloc comptait bien au classement et dans l'inventaire ; seule sa chance d'œuf disparaissait. Les œufs cachés, les sceaux, les graines du verger et les salles enfouies attendaient déjà correctement. La Rage naturelle avait été corrigée dans #166.

## 2. Correction

- Tant que l'anti-autoclic n'a pas jugé les blocs déclarés, **tout le repère du tirage reste en place** (compteurs, profondeur, Rage, relevé de provenance #244). Dès la décision, le tirage a lieu une fois.
- Un bloc **refusé**, **réduit** par la cadence ou cassé **pendant un défi** est considéré comme jugé : il n'est pas gardé en réserve.
- Rien n'est gardé sous 250 m : un bloc de 249 m ne peut pas profiter d'un bloc de 250 m sauvegardé juste après.
- **Inchangés** : 10 %, seuil de 250 m, éditions, quotas, limite par joueur, exclusions, rareté des légendaires, réglages #266.
- Fichier : `server/creatures.js` (13 lignes ajoutées). **Aucune migration**, aucune donnée réécrite.

## 3. Preuve avant / après

`test/fossil-close-saves-280.test.js` rejoue la vraie chaîne du serveur (classement, anti-autoclic, badges, Rage, tirage) avec horloge et hasard contrôlés, puis deux appareils par HTTP. **Ancien code : 8 tests sur 9 échouent. Code corrigé : 9 sur 9.**

| Cas | Avant | Après |
|---|---|---|
| Légendaire sauvegardé 0 s, 0,2 s, 1 s ou 2,9 s après la sauvegarde précédente | 0 tirage | 1 tirage |
| Même cas à 3 s, 3,1 s ou 10 s | 1 | 1 |
| 3 légendaires et 2 blocs ordinaires en rafale (0,5 s) | 0 | 3 |
| Rage naturelle + légendaire à la main dans la même attente | 1 | 2 (deux blocs) |
| Même sauvegarde renvoyée plusieurs fois | aucun double | aucun double |
| Deux appareils, 4 envois simultanés (HTTP) | 0 œuf | 1 œuf ; 1 envoi accepté, 3 refusés |
| Auto-Dig, bloc fini par l'Auto-Dig, rune ou bombe, bloc sous 250 m | 0 | 0 |
| Bloc refusé par l'anti-autoclic, bloc cassé pendant un défi | 0 | 0 |
| Éditions toutes détenues | 0 | 0, rien en réserve ensuite |

Les tirages perdants sont comptés aussi : le test vérifie le nombre de tirages, pas seulement les œufs. L'œuf gagné en différé garde son bloc et sa profondeur exacts dans le journal.

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 393/393 fichiers, 3152/3152 verts en 22 min 58 s (arbre `5cd1a8c3d8cf`). Preuve réutilisée sur la release, contenu identique à la branche et à `develop`.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52941155849), [develop](https://github.com/ReC82/Dig/actions/runs/52944363793) et [main](https://github.com/ReC82/Dig/actions/runs/52944679823), success.
- **Copie de la base de production** : démarrage réussi, schéma identique, 9 tables de joueurs identiques avant et après (nombre de lignes et empreinte), copie supprimée.
- **Version servie** : `1.0.0+07c2d92` sur les deux domaines.
- **Non vérifié** : aucun légendaire cassé en production pendant la session ; le comportement est prouvé par les tests, sans chance forcée sur un compte réel.

## 5. Déploiement

- Déployé le 31/12/2026 à 11:03 (Bruxelles), version précédente `5448808`. Sauvegarde vérifiée : `dig-20261231-110354-pre-deploy-07c2d92.sqlite`.
- Après déploiement : les deux domaines répondent 200, base saine, journal du service sans erreur, données des joueurs identiques à la sauvegarde.
- SHA sur `develop` et `main` : `07c2d9210be10db1261715e364480b3adb3e449f`, branche `fix/280-tirages-fossiles`.
- Procédure de test : `NODE_ENV=test node --test test/fossil-close-saves-280.test.js` → 9 tests verts.
- Retour arrière : revenir au code `5448808` et redémarrer ; aucune donnée à reprendre.

## 6. Test à faire dans le jeu

**Rien de particulier à essayer** : la correction ne se voit pas à l'écran et un œuf reste une chance sur dix. En jouant normalement : Dig → casse à la main un bloc légendaire (émeraude, diamant…) à partir de 250 m, à n'importe quel rythme. Quand un œuf tombe, sa fenêtre s'ouvre et le journal nomme le bloc s'il est certain. L'œuf peut apparaître quelques secondes après le bloc, à la sauvegarde suivante.

Pas d'essai rapide ajouté : il ne montrerait rien de plus que les tests.

## 7. Limites

- **Passé** : les tirages déjà perdus ne sont ni comptables ni rattrapés. Le serveur n'en a gardé aucune trace fiable, et le ticket interdit une attribution rétroactive arbitraire.
- **Bloc en attente à la fin d'une saison** : s'il n'est jamais validé par le serveur, il ne donne pas de tirage.
- **Clics au-delà du seuil de cadence** : l'anti-autoclic réduit le nombre de blocs validés, donc aussi les tirages. Règle existante, non modifiée.
- **Profondeur retenue en retard sur la profondeur déclarée** : un tirage pourrait encore se perdre dans ce cas, que je n'ai pas testé. Aucun des 2 joueurs classés de la saison en cours n'a cet écart.

## 8. Repéré, non corrigé (hors ticket)

**Premier œuf (#163)** : son compteur a le même décalage. Reproduit sur une base d'essai : 30 blocs sauvegardés à 1 s d'écart, tous validés, mais **10 seulement comptés** ; à 4 s d'écart, 30 sur 30. Le premier œuf, garanti au 150e bloc compté, arrive donc plus tard que prévu pour un nouveau joueur qui casse vite. **Je recommande un ticket séparé** : la même correction s'applique.

## 9. Choix faits seul

- Attendre la décision de l'anti-autoclic plutôt qu'« aucun nouveau bloc validé » : la seconde règle, plus simple, aurait fini par donner un tirage aux blocs refusés ou cassés pendant un défi.

## 10. Rubriques du projet

- **Décision demandée** : aucune décision utilisateur nécessaire.
- **Changelog** : `2026-12-31-oeufs-fossiles-tirages` (correction, majeure). **Bientôt** : aucune annonce, c'est une correction.
- **Drapeaux** : aucun changé. **API IA** : aucun appel. **Recette UX** : sans objet, aucun écran modifié.
- **Reste à réaliser** : rien dans ce ticket.

## 11. Nettoyage

**Nettoyage fin de ticket #280** : 3 élément(s) supprimé(s) (421.1 Mo) · libre 17.49 Go → 17.90 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-280-jPBuJc (4.5 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-280/server/data/test-trial-hub-269-389804.sqlite (940 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-07c2d92 (415.7 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-280 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
