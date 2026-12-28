# #218 — Ancienne décoration « Parcelle cultivable » retirée

- **Ticket** : [#218 — [P2][Village/Cultures] Retirer l'ancienne décoration Parcelle cultivable devenue inutile](https://github.com/ReC82/Dig/issues/218)
- **État réel** : **EN LIGNE — BÊTA RÉELLE (tous)** — déployé en production (`70ca075`, 28/12 20:30), en attente de recette.
- **Déjà livré** : vraies cultures sur parcelle libre (#171), page Bâtiments compacte (#212) → **cette session** : la fausse parcelle disparaît de « Construire » et du village, son coût est rendu.
- **Classement** : après lancement.

## Résultat

- « Parcelle cultivable » (identifiant réel `champ`) n'est plus proposée dans Construire → Décorations, ni dans les compteurs. Le serveur refuse tout achat, même si quelqu'un remet la ligne sur « active » dans le panel.
- Exemplaire déjà posé : à la première ouverture du village, il est retiré, sa place est libérée et son coût est rendu. Un message unique l'annonce : « Ancienne parcelle décorative retirée (1 500 🪙, 10 Terre meuble, 5 Argile rendus). Pour cultiver, sème sur un terrain libre. »
- Cultures, graines, puits, parcelles, extensions, autres bâtiments, prix et règles : inchangés. Le raccourci Cultures reste en place.

## Audit de la production (28/12, lecture seule)

| Contrôle | Constat |
| --- | --- |
| Exemplaires posés | **1**, dans le seul village existant (celui du propriétaire), construit le 24/12 |
| Coût payé, au journal | 1 500 pièces, 10 terre meuble, 5 argile |
| Chantier, niveau, état particulier | aucun |
| Culture sur la même parcelle | aucune (les cultures exigent une parcelle sans bâtiment) |
| Autres usages de `champ` | aucun : ni bonus, ni mission, ni badge |

## Fonctionnement et choix techniques

1. **Retrait à l'ouverture du village, pas au démarrage du serveur.** Créditer au démarrage la sauvegarde d'une partie ouverte la rendrait obsolète côté joueur, qui perdrait ses dernières secondes de minage. L'ouverture du village passe par le circuit d'achat habituel (sauvegarde envoyée d'abord, main de jeu, révision). Conséquence : l'exemplaire reste en base jusqu'à cette ouverture.
2. **Une seule transaction** pour le retrait, les matériaux, les pièces et le journal (`village_ops`, action `retire`, coût négatif). Rejeu, rechargement ou second appareil : aucun second remboursement.
3. **Montant rendu** : celui du journal de construction. Journal absent → tarif d'origine (1 500 pièces, 10 terre meuble, 5 argile). Exemplaire offert ou d'essai → retiré sans compensation.
4. **Cas ambigu** (chantier, niveau, état, culture sur la même parcelle) : laissé en place, jamais supprimé. Il n'en existe aucun en production ; je n'ai donc pas construit d'écran de retrait volontaire.
5. **Ligne du catalogue conservée mais masquée** (`RETIRED` dans `server/village.js`), pour garder nom et coût dans les journaux. Décision unique `issue218-retire-old-plot-2026-12-28`.

Fichiers : `server/village.js`, `server/villageRoutes.js` (`POST /api/village/retire`), `public/js/village.js`, tests et changelog.

## Vérifications

**Automatiques**

- `test/old-plot-218.test.js` (7 tests) : achat bloqué, village sans décoration, remboursement exact, rejeu, coût non tracé, exemplaire offert, cas ambigus, autre appareil, vue périmée, sauvegarde absente, bac à sable, vraie culture semée sur la place libérée.
- Navigateur réel, `test/e2e/old-plot-218.e2e.js` : 21 contrôles sur 21 à 320, 390 et PC.
- Copie de la base de production : empreintes de 15 tables identiques après démarrage ; retrait rejoué sur la copie : 1 exemplaire retiré, +1 500 pièces, +10 terre meuble, +5 argile, les 2 lignes de culture toujours présentes, second essai refusé.
- Tests locaux : profil CRITIQUE, 329 fichiers sur 329, 2574 tests sur 2574 verts en 16 min 23 s (arbre `7ae4ad7a399d`) ; preuve réutilisée pour `develop` et la release, au contenu identique.
- GitHub Actions : [branche](https://github.com/ReC82/Dig/actions/runs/52365815233) (suite complète), [develop](https://github.com/ReC82/Dig/actions/runs/52368748158) et [main](https://github.com/ReC82/Dig/actions/runs/52369121964) : success.

**Essai accéléré** : sans objet, l'effet est immédiat.

**Non vérifié** : téléphone réel ; le retrait sur le vrai compte aura lieu à ta prochaine ouverture du village.

## Recette UX

Captures 320, 390 et PC relues. U2 et U15 tenus : message court affiché une fois, rien de coupé, aucun défilement horizontal, actions de la carte visibles. U13 et U14 : aucun nouvel élément de jeu, aucune image nécessaire. Constat hors ticket : la Fontaine garde sur la carte son dessin générique bleu (rattrapage graphique #167).

## API IA

Aucun appel IA.

## Déploiement

- **SHA sur `develop`, sur `main` et servi** : `70ca075` (`/api/version` = `1.0.0+70ca075` sur les deux domaines). Branche : `fix/218-ancienne-parcelle`.
- **Sauvegarde vérifiée** : `dig-20261228-203027-pre-deploy-70ca075.sqlite`.
- **Après déploiement** : deux sites en 200, aucune erreur au journal, base saine, 15 tables de joueurs identiques à la copie faite juste avant. Seule la ligne du catalogue est passée à « masqué ».
- **Retour arrière** : code `a4aa678`, sans migration à défaire. La décoration resterait masquée (statut du catalogue) ; les remboursements déjà faits restent acquis et ne peuvent pas se répéter.

**Procédure de test développeur** : `node --test test/old-plot-218.test.js`, puis le parcours e2e (mode d'emploi en tête du fichier).

## Test à faire par le propriétaire (30 s)

1. Recharger le jeu → **Village**. Attendu : la tuile verte avec la pousse a disparu, le message annonce 1 500 🪙, 10 Terre meuble et 5 Argile rendus, ton champ de blé est toujours là.
2. Marteau → **Décorations**. Attendu : seulement la Fontaine.

## Changelog joueur et onglet Bientôt

Entrée `2026-12-28-ancienne-parcelle-retiree` (correction, mineure). Aucune annonce Bientôt : rien de nouveau n'est à venir sur ce sujet.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket, hors recette.

## Nettoyage (#138)

Supprimés : dossier de session (4,7 Mo), base de test (7,6 Mo), worktrees du ticket (338 Mo) et de la release, copies de la base. Conservé : la branche. Aucun échec.
