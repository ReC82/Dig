# #276 — Des pièces plus utiles au village : premier barème ciblé

Ticket : [#276 — [P1][Économie] Rééquilibrer progressivement les coûts en pièces et créer des débouchés avancés](https://github.com/ReC82/Dig/issues/276)

## État réel

**Le code est EN LIGNE (`788e31b`, 30/12 20:14). Les nouveaux coûts, eux, ne sont PAS ENCORE ACTIFS : ils démarrent seuls le lundi 04/01/2027 à 01:00 (Bruxelles), avec #266.** Ensuite : bêta réelle, pour tous.

Déjà livré : un village dont les niveaux avancés coûtaient peu de pièces mais beaucoup de pierre et de charbon → Cette session : l'audit, un premier barème ciblé, et le prix des niveaux suivants affiché dès maintenant.

- SHA sur `develop` et `main` : `788e31b524c078b1c353522b0f65025e48c7cb9b`
- Branche : `feature/276-couts-pieces`
- Classement : **Après lancement**

## Réponse courte

1. **Une hausse générale serait une erreur.** Après ses améliorations de saison, un nouveau joueur garde environ 100 000 pièces la première semaine. Un joueur régulier en garde environ 38 millions.
2. **Ce sont surtout les matériaux qui bloquent**, pas les pièces : argile, fer, granite et pierre. C'est le cas de tous les profils la première saison.
3. **Premier barème** : 14 niveaux avancés de six bâtiments coûtent plus de pièces et moins de matériaux.
4. **Ce barème ne suffit pas à absorber les gros surplus.** Il ajoute 4,8 millions de dépenses, une seule fois. Les suites sont la maison (#258) et une décision que je te demande plus bas.

## Nouveaux coûts, à partir du 04/01

| Bâtiment, niveau | Pièces | Matériaux avant | Matériaux après |
|---|---|---|---|
| Incubateur 3 | 60 000 → 120 000 | 15 granite, 8 fer | 10 granite, 8 fer |
| Incubateur 4 | 150 000 → 450 000 | 25 charbon, 15 fer | 12 charbon, 15 fer |
| Incubateur 5 | 350 000 → 1 200 000 | 20 fer, 5 or | inchangés |
| Fonderie 3 | 60 000 → 120 000 | 15 granite, 10 fer | 10 granite, 10 fer |
| Fonderie 4 | 150 000 → 450 000 | 25 charbon, 20 fer | 12 charbon, 15 fer |
| Fonderie 5 | 350 000 → 1 200 000 | 30 fer, 5 or | 20 fer, 5 or |
| Ferme 3 | 60 000 → 120 000 | 15 grès, 15 granite | 15 grès, 10 granite |
| Ferme 4 | 150 000 → 450 000 | 20 granite, 15 fer | 12 granite, 12 fer |
| Ferme 5 | 350 000 → 1 200 000 | 20 fer, 5 or | inchangés |
| Puits 3 | 20 000 → 60 000 | 60 pierre, 4 planches | 40 pierre, 4 planches |
| Puits 4 | 50 000 → 250 000 | 80 pierre, 6 planches, 2 lingots | 45 pierre, 6 planches, 2 lingots |
| Puits 5 | 100 000 → 800 000 | 120 pierre, 8 planches, 4 lingots | 50 pierre, 8 planches, 4 lingots |
| Maroquinerie 3 | 15 000 → 60 000 | 25 granite, 20 grès, 16 bois | 15 granite, 20 grès, 16 bois |
| Artisanat 3 | 120 000 → 300 000 | 30 granite, 15 fer, 5 or | 20 granite, 15 fer, 5 or |
| **Total** | **1 985 000 → 6 780 000** | 260 pierre, 50 charbon, 120 granite, 153 fer | 135 pierre, 24 charbon, 77 granite, 135 fer |

**Rien ne change pour** : premier terrain et maison (#271), toutes les constructions, tous les niveaux 2, extensions, Forge (Puissance et Rendement), sanctuaire, améliorations de saison, boutique, gemmes et fragments. Les durées et les effets des niveaux non plus.

**Pourquoi ce plafond de 1,2 million** : les pièces repartent à zéro chaque lundi. Un prix au-dessus de ce qu'un joueur peut garder en une semaine serait infranchissable, même avec de la patience.

**Pourquoi pas la Forge, le sanctuaire et les extensions** : ils sont déjà progressifs, de 100 000 à 5 millions de pièces. Ce sont les matériaux, les fragments et le temps qui y manquent.

## Ce que disent les données réelles

Lecture seule, au 30/12 :

- Une partie détient 17,9 M de pièces (803 m) ; toutes les autres ont moins de 120 000. **L'excès ne concerne aujourd'hui qu'un joueur**, trop peu pour une statistique.
- Dépenses de pièces au village : 21 000 en S51, 2,5 M en S52 et 7,2 M en S53 (en cours). Les extensions en font l'essentiel : 8 M en tout.
- Les autres niveaux achetés pèsent très peu : 8 000 à 40 000 pièces pour l'incubateur, l'artisanat et la maroquinerie. Aucun niveau 3 de ces six bâtiments n'a encore été payé.
- Le stock commun de la Boutique (rayon Matériaux) n'a que 6 pierres : les pièces ne peuvent pas y devenir des matériaux.

## Simulation

`node tools/balance/coin-sinks-276-sim.js --runs 40` : 40 joueurs par case, 6 saisons, valeurs médianes.

**Par saison, avant → après #266 et #274**

| Joueur | Saison | Profondeur | Pièces gagnées | Pièces par heure | Pièces libres* | Pierre | Charbon |
|---|---|---|---|---|---|---|---|
| Nouveau (20 min, 4 j/7) | 1 | 305 → 311 m | 1,2 → 1,3 M | 0,92 → 0,95 M | 0,12 → 0,10 M | 78 → 217 | 29 → 84 |
| Nouveau | 6 | 416 → 433 m | 4,5 → 5,2 M | 3,4 → 3,9 M | 1,4 → 2,1 M | 100 → 338 | 38 → 137 |
| Occasionnel (30 min/j) | 1 | 574 → 607 m | 8,8 → 10,2 M | 2,5 → 2,9 M | 5,7 → 7,1 M | 136 → 478 | 49 → 184 |
| Occasionnel | 6 | 791 → 865 m | 34,7 → 46,1 M | 9,9 → 13,2 M | 31,6 → 43,0 M | 168 → 720 | 59 → 287 |
| Régulier (1 h/j, sans pub) | 1 | 981 → 1 085 m | 31,2 → 41,4 M | 2,2 → 3,0 M | 28,1 → 38,3 M | 221 → 864 | 81 → 340 |
| Régulier, sans pub | 6 | 1 471 → 1 789 m | 205 → 335 M | 14,6 → 23,9 M | 202 → 331 M | 281 → 1 532 | 104 → 618 |
| Régulier, bonus pub | 1 | 986 → 1 092 m | 43,7 → 57,2 M | 3,1 → 4,1 M | 40,6 → 54,2 M | 223 → 868 | 80 → 338 |
| Régulier, bonus pub | 6 | 1 489 → 1 804 m | 271 → 441 M | 19,3 → 31,5 M | 268 → 437 M | 282 → 1 580 | 103 → 627 |

\* Après toutes les améliorations de saison que le joueur a pu payer.

**Village, anciens coûts → nouveaux coûts**

| Joueur | Maison | Niveaux finis, saison 1 | Niveaux finis, saison 6 (sur 20) | Six bâtiments au maximum | Dépensé au village en 6 saisons | Inutilisé en 6 saisons |
|---|---|---|---|---|---|---|
| Nouveau | saison 1 | 2 → 2 | 14 → 12 | pas en 6 saisons | 4,6 → 4,7 M | 1,5 → 1,1 M |
| Occasionnel | saison 1 | 3 → 4 | 16 → 16 | pas en 6 saisons | 23,8 → 31,1 M | 118 → 110 M |
| Régulier, sans pub | saison 1 | 8 → 7 | 20 → 20 | saison 5 → 5 | 43,3 → 48,1 M | 885 → 880 M |
| Régulier, bonus pub | saison 1 | 8 → 7 | 20 → 20 | saison 5 → 5 | 43,3 → 48,1 M | 1 182 → 1 178 M |

À retenir :

- La maison reste atteinte dès la première saison par tous les profils.
- **Le nouveau joueur paie un peu** : 12 niveaux au lieu de 14 au bout de six semaines. C'est le prix de la hausse ; ses niveaux 2 ne bougent pas.
- **Le surplus du joueur régulier ne baisse que de 0,5 %.** Aucun achat unique raisonnable ne peut l'absorber.

**Limites** : les joueurs simulés sont plus assidus et plus riches que la plupart des vrais joueurs. Ventes, runes, bombes, recharges de pioche, bois, planches et lingots sont hors modèle, ainsi que le bonus de dégâts de la Forge et le Rendement (#204). La place au village n'est pas comptée non plus.

## Débouchés avancés : la suite

| Piste | Avis |
|---|---|
| **Maison niveaux 3 à 10 (#258, déjà autorisé)** | Meilleur débouché durable. Échelle conseillée en pièces : 1 / 1,5 / 2,5 / 4 / 6 / 9 / 12 / 16 M, soit 52 M. À partir de 9 M, seuls les joueurs profonds suivront : à vérifier avec le même simulateur. |
| **Livraison quotidienne de pierre et de charbon contre des pièces** | Répond directement au manque, et chaque semaine. Demande ta décision, voir plus bas. |
| Décorations de prestige en pièces seules | Sans effet compétitif, mais utilité faible. À garder pour plus tard. |
| Accélérer un chantier avec des pièces | Déconseillé : la Forge donne des dégâts, donc un avantage au classement. |

## Fonctionnement

- **Date** : réglage `village_costs_from` = `2027-01-04` (minuit UTC, soit 01:00 à Bruxelles). Le serveur vérifie au démarrage, puis chaque minute.
- **Chantier déjà payé** : il se termine au prix payé, sans supplément ni remboursement.
- **Page restée ouverte pendant le changement** : l'achat est refusé sans débit, et le nouveau prix s'affiche.
- **Réglage fait dans le panel** : jamais écrasé, ni à l'aller ni au retour.
- **Nouveau à l'écran** : sous le prochain niveau, « Niveaux suivants » se déplie et donne pièces et durée de chacun.

**Retour arrière, sans redéploiement** : panel → Config → Saisons et ligues → « Village : niveaux avancés payés surtout en pièces » = `jamais`. Les anciens coûts reviennent aussitôt. Avant le 04/01, archive aussi l'annonce programmée dans 📰 Actualités. Revenir à l'ancien code ne rend pas les anciens prix : passer d'abord par ce réglage.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 377/377 fichiers, 3001/3001 verts en 20 min 17 s sur `9769ea4`. Preuve réutilisée pour develop et la release (arbre identique `c685e9c091b0`).
- **GitHub Actions** : success sur la [branche](https://github.com/ReC82/Dig/actions/runs/52817258959), [develop](https://github.com/ReC82/Dig/actions/runs/52820810773) et [main](https://github.com/ReC82/Dig/actions/runs/52821207923).
- **Dates simulées 04/01 et 11/01** : [success](https://github.com/ReC82/Dig/actions/runs/52817256110).
- **Version servie** : `1.0.0+788e31b` sur dig.lodygames.com et dig.lodylands.com, tous deux en 200.
- **Nouveaux tests** (`test/advanced-costs-276.test.js`) : rien 1 ms avant la date, tout à l'heure dite, une seule fois ; aucune donnée de joueur modifiée ; chantier payé conservé ; panel respecté ; retour arrière exact.
- **Copie de la base de production** : 14 coûts changés sur 14, puis retour aux anciens, à l'identique. Comptes, parties, classements, bâtiments et stocks inchangés à chaque étape.
- **Navigateur** (`test/e2e/advanced-costs-276.e2e.js`) : 18 contrôles verts, 320 / 390 / PC, en quatre langues.
- **Non vérifié** : vrai téléphone ; effet réel sur les joueurs, mesurable après le 04/01.

Tester `develop` : `RATE_LIMIT=off DB_FILE=test-276.sqlite PORT=3176 node server/index.js`, puis http://127.0.0.1:3176.

## Déploiement

- Avance rapide de `main` : `a4b833c` → `788e31b`, mise en service le 30/12 à 20:14:36, sans retour arrière.
- Sauvegarde vérifiée avant déploiement : `dig-20261230-201433-pre-deploy-788e31b.sqlite`.
- Comptes, parties, classements, bâtiments, terrains et stocks identiques à la sauvegarde après le redémarrage. Base saine, aucune erreur au journal.
- Réglage lu en production : `village_costs_from` = `2027-01-04`. Incubateur 3 et Puits 3 lus à leur ancien prix (60 000 et 20 000 pièces) : rien n'a changé avant la date.

## À essayer par le propriétaire

1. **Dès maintenant, compte principal (30 s)** : Village → Puits → sous « Améliorer », touche « Niveaux suivants ». Tu vois les pièces et la durée de chaque niveau, encore à l'ancien prix.
2. **À partir du lundi 04/01 à 01:00, compte principal** : Village → Incubateur. Le niveau 3 demande 120 000 pièces, 10 granite et 8 fer, et dure 1 h.
3. **LODYNOOB, à zéro** : terrain à 1 200 pièces et maison à 2 000, comme avant.

Facultatif, après le 04/01 : Paramètres → Bêta → Essais rapides → « Puits amélioré » suit automatiquement les nouveaux prix. Aucun autre essai n'a été créé, car ta règle du 30/12 préfère le vrai jeu.

## Choix faits seul

- Commencer par quelques paliers ciblés, comme le ticket le prévoit si une hausse générale n'est pas justifiée.
- Échanger des matériaux contre des pièces plutôt que d'ajouter un coût : le joueur avancé y gagne aussi.
- Même date que #266, pour un seul changement au début de la saison.
- La fiche affiche seulement les pièces et la durée des niveaux suivants ; les matériaux restent sur le prochain niveau, pour garder l'écran court.

## Décision demandée au propriétaire

1. **Vendre chaque jour un peu de pierre et de charbon contre des pièces ?** Par exemple cinq lots par jour, de plus en plus chers, au même prix pour tous. C'est le débouché le plus utile, mais il crée des matériaux, ce que ta règle de #134 interdit (« sans création artificielle de stock »).
   - (a) Oui, après une à deux semaines de mesures avec #266 et #274 : **recommandé**.
   - (b) Oui, tout de suite.
   - (c) Non, garder seulement le stock vendu par les joueurs.

Ce choix ne bloque rien de ce qui est livré.

## Reste à faire

- Vers le 11/01 : relancer `tools/balance/deep-mining-266-watch.js` et comparer les pièces dépensées au village. Rien n'est programmé automatiquement.
- Maison niveaux 3 et plus : #258.

## Divers

- **API IA** : aucun appel IA.
- **Recette UX** : captures 320 et PC revues à l'œil ; débordement et cible de 44 px contrôlés en 320, 390 et PC. Action visible avant le détail, détail replié (U2, U15, U16 tenus). U13 et U14 sans objet : aucun nouvel élément de jeu.
- **Changelog joueur** : `2027-01-04-niveaux-avances-pieces` (mineure), programmée le 04/01 à 01:05. **Bientôt** : annonce `niveaux-avances-pieces` ajoutée, archivée par cette nouveauté.
- **Drapeaux** : aucun changé. Réglage : `village_costs_from` absent → `2027-01-04`.

## Nettoyage

**Nettoyage fin de ticket #276** : 3 élément(s) supprimé(s) (360.7 Mo) · libre 18.49 Go → 18.84 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-276-PWMpBB (1.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-276/server/data/test-trial-hub-269-4107276.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-788e31b (358.5 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-276 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré juste après l'intégration de ce rapport.
