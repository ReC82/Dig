# Ticket #233 : plusieurs extensions de parcelles en même temps

Ticket : [#233, [P2][Village] Autoriser plusieurs extensions de parcelles simultanées](https://github.com/ReC82/Dig/issues/233)

> **Version actuelle : `0e50f27` (30/12/2026).** Le nombre d'extensions en même temps suit maintenant le niveau de la maison : voir la mise à jour en fin de rapport. La suite ci-dessous décrit la première livraison, du 29/12.

**EN LIGNE — BÊTA RÉELLE (tous)** pour les extensions, **EN LIGNE — TEST GRATUIT (tous)** pour l'essai rapide. SHA servi : `73bf009`.

**État réel** : déployé en production (SHA `73bf0099de8cd0a2e4c786271b5f8c601b4fc4e2`), en attente de recette. Classement : après lancement.

Déjà livré : extensions avec prix par rang et durée (#199), une seule à la fois → Cette session : plusieurs en même temps, chacune avec son prix et son compte à rebours.

## Résultat

- Une parcelle libre reste aménageable pendant d'autres travaux. Il n'y a ni file d'attente, ni nouvelle limite, ni monnaie, ni accélération.
- Chaque lancement paie le rang suivant. Le rang compte les parcelles acquises et celles en travaux.
- Les limites restent la position, le niveau de la maison, les 13 parcelles au plus et les ressources.
- Une parcelle en travaux n'est ni constructible ni cultivable, et n'ouvre pas encore ses voisines.
- Sur la carte, chaque parcelle en travaux porte son temps et sa jauge. Un compteur affiche « 2 aménagements en cours ».
- Une parcelle bloquée donne la vraie raison. Le message « une seule à la fois » a disparu.
- Barèmes, durées et niveaux de #199 : inchangés.

### Exemple : 6 parcelles, maison niveau 2

| Extension | Pièces | Fragments | Matériaux | Durée |
|---|---|---|---|---|
| 6e (déjà en cours) | 800 000 | 1 | 30 pierre, 3 planches, 2 lingots | 6 h |
| 7e, lancée en parallèle | 1 200 000 | 2 | 35 pierre, 4 planches, 2 lingots | 8 h |
| 8e, lancée en parallèle | 2 000 000 | 2 | 40 pierre, 5 planches, 3 lingots | 12 h |

Dans le parcours navigateur, avec un chantier de 6 h déjà avancé : « Prête dans 3 h 41 » pour le premier et « Prête dans 8 h 00 » pour le second, échéance du premier inchangée.

## Données des joueurs

- L'ancienne table n'accepte qu'un chantier par compte. Elle n'est ni modifiée ni vidée : le chantier de 6 h déjà payé garde sa ligne, son prix et son échéance.
- Les chantiers suivants vont dans une table ajoutée, `village_parcel_works_more`. Une vue, `village_parcel_sites`, réunit les deux.
- Retour arrière du code : le premier chantier continue. Les suivants restent en base, invisibles, et se terminent au redéploiement.
- Limite de ce retour arrière : si un joueur rachète pendant ce temps une parcelle déjà payée, elle n'est attribuée qu'une fois. Le cas est noté au journal (`alreadyOwned`), à compenser à la main.

## Vérifications

**Tests locaux** : profil CRITIQUE, 340/340 fichiers, 2664/2664 tests verts en 18 min 07 s (arbre `d7f6c0e60a57`). Preuve réutilisée sur `develop` et sur la release, au contenu identique.

**GitHub Actions** : succès sur les trois envois. [Branche `0d08f62`](https://github.com/ReC82/Dig/actions/runs/52458021152), [develop `73bf009`](https://github.com/ReC82/Dig/actions/runs/52460120750), [main `73bf009`](https://github.com/ReC82/Dig/actions/runs/52460158753).

**Version servie** : `1.0.0+73bf009`

- Vérifié automatiquement (`test/parcels-parallel-233.test.js`) :
  - chantier de l'ancienne version conservé, puis deux autres en parallèle ;
  - fin dans les deux ordres, au même prix ; refus 1 ms avant l'échéance ; fin hors ligne ; une seule attribution ;
  - même parcelle sur deux appareils, prix périmé, double envoi : un seul débit ;
  - refus sans débit : ressources, position, maison, 13 parcelles ;
  - construction et culture impossibles pendant les travaux.
- Navigateur : `village-parallel-233.e2e.js` (29 contrôles) et `village-extensions-199.e2e.js` (30 contrôles), tous réussis.
- Non vérifié : la fin d'un vrai chantier de plusieurs heures en production, à observer à l'usage.

## Déploiement

- Déployé le 29/12/2026 à 06:55 (Bruxelles) : `1092548` → `73bf009`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261229-065514-pre-deploy-73bf009.sqlite`.
- Copie de la base de production : démarrage correct, 14 tables joueurs et village identiques avant et après.
- Production après déploiement : mêmes 14 tables identiques, `quick_check` = ok, les deux domaines répondent 200, aucune erreur au journal.

Retour arrière : `git -C /home/ubuntu/Dig reset --keep 1092548`, puis redémarrage de `dig`. La base n'est jamais restaurée.

## Test à faire dans le jeu

1. **Réel**, si tu as les ressources : Mon village → touche une parcelle avec le panneau « + » → « Aménager cette parcelle », puis recommence sur une autre. Attendu : deux parcelles avec chacune son temps, et le prix du rang suivant pour la seconde.
   Ton chantier de 6 h était déjà fini avant cette livraison (28/12 à 23:31, heure de Bruxelles). Sa parcelle t'est attribuée à l'ouverture du village.
2. **Essai rapide, environ 40 s** : la même fiche → « Essayer plusieurs extensions (1 min) ». Lance trois parcelles. Attendu : trois comptes à rebours, une 4e refusée faute de ressources, puis « Tes 3 parcelles sont prêtes ! ». Rien de réel n'est utilisé.

Avec les barèmes actuels, l'essai se termine dans l'ordre des lancements. L'ordre inverse est couvert par les tests automatiques.

## Recette UX

Captures relues à 320, 390 et 1280 px.

- U2, U15, U16 : pas de texte bêta ajouté, pas de défilement horizontal, action visible sans défiler.
- U13 : terrain, maison, planche et lingot illustrés. Le panneau 🚧 des chantiers reste un emoji, comme depuis #199.
- U14 : éclat unique sur les parcelles terminées, absent si les animations sont réduites.
- U17 : essai joué en 31 s au navigateur.
- Défaut trouvé et corrigé sur capture : le lingot et la planche s'affichaient sans nom ni image dans l'essai.

## API IA

Aucun appel IA.

## Changelog, Bientôt, drapeaux

- Changelog : `2026-12-29-extensions-simultanees`, publié 10 minutes après la mise en service.
- Bientôt : aucune annonce n'existait, et la fonction est active dès la livraison.
- Drapeaux : `parcels_trial` passe de OFF à TEST pour tous. Les vraies extensions suivent toujours le drapeau `village`, inchangé. Audit `beta-flags-audit.js --strict` : 53 lignes, 0 restreinte, avant comme après.

## Choix techniques

- Table ajoutée plutôt que migration : aucune ligne payée n'est déplacée.
- Un terrain plein sans atelier garde l'équivalent en matériaux bruts de #199 : une parcelle en travaux ne compte pas comme place libre.
- L'essai utilise les mêmes règles de rang, de prix et de position que le vrai jeu.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage

Dossier de session supprimé (24,3 Mo), worktree de release retiré, base de test supprimée, aucun échec. Le worktree du ticket est retiré après l'intégration de ce rapport ; la branche est conservée.

---

# Mise à jour du 30/12/2026 : chantiers en même temps = niveau de la maison

**EN LIGNE — BÊTA RÉELLE (tous)** pour la règle, **EN LIGNE — TEST GRATUIT (tous)** pour l'essai rapide. SHA servi : `0e50f27`.

**État réel** : déployé en production (SHA `0e50f2732b7b38606aa668af7821350a8b8bb3bc`), en attente de recette. Classement : après lancement.

Déjà livré : plusieurs extensions en même temps, sans limite de nombre → Cette session : le nombre suit le niveau acquis de la maison, comme demandé dans la description le 29/12.

## Résultat

- Maison niveau 1 : un aménagement à la fois. Niveau 2 : deux. Niveau 3 : trois, et ainsi de suite. La formule n'a pas de maximum.
- Seul le niveau **terminé** compte. À la fin des travaux de la maison, la nouvelle place s'ouvre sans recharger la page.
- La fin d'un aménagement libère sa place à l'heure exacte du serveur.
- Des chantiers lancés avant la règle, au-delà de la limite, vont jusqu'au bout. Aucun nouveau départ n'est possible tant qu'une place manque. Aucun compte n'est dans ce cas en production.
- Prix, durées, rangs, positions et 13 parcelles au plus : inchangés. Cultures, fabrications et améliorations de bâtiments ne prennent pas de place.

À l'écran :

- carte : « Aménagements en cours : 1/2 » ;
- parcelle libre quand tout est pris : le coût reste visible, puis « Tous les emplacements de travaux sont occupés (1/1) » et le bouton « Améliorer la maison » si un niveau suivant existe, sinon « Attends la fin d'un chantier » ;
- fiche de la maison : « Extensions en même temps : 1 », et « 1 → 2 » dans l'amélioration.

**Limite actuelle** : la maison s'arrête au niveau 2 en jeu, donc deux chantiers au plus. Les niveaux suivants relèvent de #258 et ouvriront leurs places sans modifier cette règle.

## Procédure de test

`node --test test/parcels-parallel-233.test.js test/activity-trials-219.test.js`, puis `test/e2e/village-parallel-233.e2e.js` sur un serveur de test. Attendu : tout vert.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 370/370 fichiers, 2944/2944 tests verts en 19 min 40 s (arbre `2a547bc8ca69`). Preuve réutilisée sur `develop` et sur la release, au contenu identique.
- **GitHub Actions** : succès sur les trois envois. [Branche `e250f3a`](https://github.com/ReC82/Dig/actions/runs/52758207305), [develop `0e50f27`](https://github.com/ReC82/Dig/actions/runs/52761554892), [main `0e50f27`](https://github.com/ReC82/Dig/actions/runs/52761958326).
- **Version servie** : `1.0.0+0e50f27`
- Vérifié automatiquement : niveaux 1 à 4 avec refus du chantier de trop sans débit ; refus 1 ms avant la fin, acceptation à l'heure ; niveau futur non compté ; chantiers au-delà de la limite conservés à l'identique ; deux appareils sur la dernière place, un seul débit.
- Navigateur : parcours #233 (quatre comptes ; 320, 390 et PC ; FR, EN, NL, ES) et parcours #199 (30 contrôles), réussis. Au premier passage de #233, deux contrôles d'affichage avaient échoué : l'un est corrigé, l'autre était un défaut antérieur (voir Recette UX). Les parcours à 320 px ont été rejoués ; ceux à 390 et PC datent d'avant ces retouches d'affichage.
- Non vérifié : un vrai chantier de plusieurs heures en production, à observer à l'usage.

## Déploiement

- Déployé le 30/12/2026 à 14:40 (Bruxelles) : `eff860b` → `0e50f27`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261230-144054-pre-deploy-0e50f27.sqlite`.
- Copie de la base de production : démarrage correct, 15 tables joueurs et village identiques avant et après.
- Production après déploiement : mêmes 15 tables identiques à la sauvegarde, `quick_check` = ok, les deux domaines répondent 200, aucune erreur au journal. Aucune migration.

Retour arrière : `git -C /home/ubuntu/Dig reset --keep eff860b`, puis redémarrage de `dig`. La base n'est jamais restaurée ; la limite disparaît simplement.

## Test à faire dans le jeu

**Essai rapide, environ 1 min** : Profil → Paramètres → Bêta → Essais rapides → « Plusieurs extensions ».

1. Aménage une parcelle : « 1/1 », la suivante est refusée.
2. Améliore la maison au niveau 2 : deux chantiers possibles.
3. Améliore-la au niveau 3 : trois chantiers, trois temps différents.
4. Continue jusqu'à « Tes 6 parcelles sont prêtes ! ». Rien de réel n'est utilisé.

**Réel, si tu as les ressources** : ta maison est au niveau 2. Lance deux extensions ; la troisième doit afficher « occupés (2/2) ».

## Recette UX

Captures relues à 320, 390 et 1280 px.

- U2, U15, U16 : action visible sans défiler, pas de défilement horizontal, aucun mot « bêta » ajouté.
- U13, U14 : visuels existants réutilisés ; le panneau 🚧 reste un emoji depuis #199. Aucune nouvelle animation.
- U17 : essai joué en 64 s au navigateur.
- Corrigé : bouton de l'essai sous l'écran à 320 px en néerlandais.
- Défaut antérieur, non corrigé ici : à 320 px, les noms « Granite » et « Minerai de fer » sont coupés dans le coût d'amélioration de la maison. À reprendre avec #258.

## API IA

Aucun appel IA.

## Changelog, Bientôt, drapeaux

- Changelog : `2026-12-30-extensions-niveau-maison`.
- Bientôt : aucune annonce, la règle est active dès la livraison.
- Drapeaux : aucun changement.

## Choix techniques

- La limite est contrôlée dans la transaction qui débite : deux appareils ne peuvent pas prendre la même place.
- Le niveau de maison exigé par le rang passe avant le manque de place : le joueur voit d'abord la raison qui durera.
- L'essai prépare un niveau 3 avec le coût et la durée du niveau 2, car le vrai niveau 3 n'existe pas encore. Ses attentes durent 12 à 30 s, pour laisser le temps de voir un refus.
- Un essai commencé avant cette version repart du début.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket. Les niveaux de maison au-delà de 2 sont dans #258.

## Nettoyage

Dossier de session et bases de test supprimés (42,6 Mo), worktree de release retiré, aucun échec. Le worktree du ticket est retiré après l'intégration de ce rapport ; la branche est conservée.
